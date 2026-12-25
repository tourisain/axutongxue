/* 站内即时搜索（跨全部资源）
 * - 复用 nav-manager 缓存的导航树（window.__axuNavTree），避免重复请求
 * - 命令面板式：Ctrl+K / 斜杠 / 顶部“搜索储物间”唤起
 * - 实时中文子串 + 模糊(subsequence)匹配于 名称/目录路径/备注/英文
 * - 键盘 ↑↓ 选择、Enter 打开、Esc 关闭，支持 popup/confirm 型资源
 * - 不记录搜索历史（不写入 localStorage，打开时显示使用提示）
 * - 搜索到资源后【在页面中查找】可一键进入原有页内高亮模式
 */
(function (global) {
  'use strict';

  // 不记录搜索历史：清除旧版本遗留的本地历史
  try { localStorage.removeItem('axu_rs_recent'); } catch (e) {}

  var MAX = 24;
  var INDEX = null;
  var idxP = null;    // 索引构建 promise 缓存，避免并发重复请求
  var active = -1;
  var items = [];        // 当前渲染结果
  var panel = null, listEl = null, inputEl = null, footerEl = null, emptyEl = null;
  var dl = 0, qseq = 0;  // 输入防抖定时器 与 异步竞态令牌
  var lastQ = '', lastNames = ''; // 上次渲染的查询与结果名合集，用于跳过不变的 DOM 重建
  var ht = 0, hoverIdx = null;    // hover 节流时间戳 与 鼠标悬停项（供回车打开）

  function $(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function normalize(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }
  function isSubseq(q, s) {
    var i = 0, j = 0, ql = q.length, sl = s.length;
    while (i < ql && j < sl) { if (q.charCodeAt(i) === s.charCodeAt(j)) { i++; } j++; }
    return i === ql;
  }
  // 高亮片段（精确子串）
  function hl(full, q) {
    var n = String(full == null ? '' : full);
    if (!q) return esc(n);
    var idx = n.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return esc(n);
    return esc(n.slice(0, idx)) + '<mark>' + esc(n.slice(idx, idx + q.length)) + '</mark>' + esc(n.slice(idx + q.length));
  }

  // 扁平化导航树
  function flatten(nodes, cats) {
    var out = [];
    (nodes || []).forEach(function (n) {
      if (!n || typeof n !== 'object') return;
      var t = n.t || 'text';
      if (t === 'folder') {
        out = out.concat(flatten(n.children, cats.concat([n.text])));
      } else {
        var name = n.text || '';
        var cat = cats.slice(-2).join(' / ');           // 只取最近两级目录，少占位
        var notes = typeof n.notes === 'string' ? n.notes : '';
        var title = typeof n.title === 'string' ? n.title : '';
        out.push({
          name: name,
          cat: cat,
          href: typeof n.href === 'string' ? n.href : '',
          popup: typeof n.popup === 'string' ? n.popup : '',
          confirm: typeof n.confirm === 'string' ? n.confirm : '',
          notes: notes,
          title: title,
          // 预计算小写/去空白字段，避免每次击键重算导致卡顿
          name_n: normalize(name),
          cat_n: normalize(cat),
          notes_n: normalize(notes),
          title_n: normalize(title)
        });
      }
    });
    return out;
  }

  // 确保索引已构建（缓存 in-flight promise，防并发重复请求）
  function ensureIndex() {
    if (INDEX) return Promise.resolve(INDEX);
    if (global.__axuNavTree && global.__axuNavTree.length) {
      INDEX = flatten(global.__axuNavTree, []);
      return Promise.resolve(INDEX);
    }
    if (!idxP) {
      idxP = fetch('api/nav.php?action=get')
        .then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) {
          var s = String(t).replace(/^\uFEFF/, '').trim();
          if (s.charAt(0) !== '{') throw 0;
          var d = JSON.parse(s);
          var tree = d && Array.isArray(d.tree) ? d.tree : [];
          INDEX = flatten(tree, []);
          global.__axuNavTree = tree;
          return INDEX;
        });
    }
    return idxP;
  }

  // 打分排序（使用预计算的小写字段，nq 为已归一化查询词）
  function score(it, nq) {
    var nn = it.name_n, cn = it.cat_n, no = it.notes_n, tn = it.title_n;
    var sc = 0;
    if (nn === nq) sc += 2000;                          // 完全一致
    else if (nn.indexOf(nq) === 0) sc += 1500;          // 前缀
    else if (nn.indexOf(nq) > 0) sc += 1200 + Math.max(0, 200 - nn.indexOf(nq)); // 子串越靠前越高
    else if (isSubseq(nq, nn)) sc += 700;              // 名称模糊
    if (isSubseq(nq, cn)) sc += 350;                   // 目录路径模糊
    if (cn.indexOf(nq) > -1 && nn.indexOf(nq) < 0) sc += 150;
    if (no.indexOf(nq) > -1) sc += 120;                // 备注子串
    if (tn.indexOf(nq) > -1) sc += 60;                 // 标题子串
    // 多字段任意一处精确命中或名称模糊命中才纳入，否则剔除（避免噪声）
    return (nn.indexOf(nq) > -1 || cn.indexOf(nq) > -1 || no.indexOf(nq) > -1 || tn.indexOf(nq) > -1 || isSubseq(nq, nn)) ? sc : -1;
  }

  function search(q) {
    var nq = normalize(q);
    if (!nq) return [];
    var res = [];
    for (var i = 0; i < INDEX.length; i++) {
      var s = score(INDEX[i], nq);
      if (s > 0) res.push({ it: INDEX[i], s: s });
    }
    res.sort(function (a, b) { return b.s - a.s; });
    return res.slice(0, MAX).map(function (x) { return x.it; });
  }

  function openIt(it) {
    if (it.popup) {
      if (typeof global.displayContent === 'function') { global.displayContent(it.popup); }
    } else if (it.confirm) {
      if (global.confirm(it.confirm)) { location.href = it.href; }
    } else if (it.href) {
      location.href = it.href;
    }
  }

  // 单行 HTML
  function rowHTML(it, q) {
    var cat = it.cat ? '<span class="rs-cat">' + esc(it.cat) + '</span>' : '';
    var note = it.notes ? '<span class="rs-note">' + esc(it.notes.length > 40 ? it.notes.slice(0, 40) + '…' : it.notes) + '</span>' : '';
    var openable = it.href || it.popup ? '<span class="rs-go">→</span>' : '';
    return '<div class="rs-t">' + hl(it.name, (q || '').trim()) + openable + '</div>' +
      '<div class="rs-meta">' + cat + note + '</div>';
  }

  // 增量更新：复用已有行节点，仅对内容变化的行重建 innerHTML；
  // 未变的行节点原样保留（不销毁→不重排→滚动/布局连续），从根上消掉整表闪跳。
  function syncRows(list, q) {
    var n = list.length;
    var child = listEl.firstChild, i = 0;
    while (child && i < n) {
      var html = rowHTML(list[i], q);
      if (child.dataset.sig !== html) {     // 行内容变化时才写，未变则零开销
        child.dataset.sig = html;
        child.innerHTML = html;
      }
      child.setAttribute('data-i', String(i));
      child.classList.toggle('is-active', i === active);
      child = child.nextSibling;
      i++;
    }
    while (child) { var d = child.nextSibling; listEl.removeChild(child); child = d; } // 移除多余行
    while (i < n) {                          // 末尾缺失的行补上
      var div = document.createElement('div');
      div.className = 'rs-item';
      div.setAttribute('data-i', String(i));
      var h = rowHTML(list[i], q);
      div.dataset.sig = h;
      div.innerHTML = h;
      if (i === active) div.classList.add('is-active');
      listEl.appendChild(div);
      i++;
    }
  }

  function render(list, q) {
    items = list;
    active = list.length ? 0 : -1;
    if (!list.length) {
      listEl.innerHTML = '';
      emptyEl.style.display = 'block';
      footerEl.textContent = '未找到匹配资源';
      return;
    }
    // 结果名合集若与上次完全一致则跳过重建，仅复位高亮（避免重排）
    var joined = list.map(function (x) { return x.name; }).join('\u0001');
    if (joined === lastNames && q === lastQ) {
      syncActive(0);
      footerEl.textContent = list.length + ' 条结果 · ↑↓ 选择 · Enter 打开 · Esc 关闭';
      return;
    }
    lastNames = joined;
    lastQ = q || '';
    hoverIdx = null;
    if (listEl) listEl.classList.remove('mouse'); // 新结果回到键盘高亮基线
    emptyEl.style.display = 'none';
    syncRows(list, q);
    footerEl.textContent = list.length + ' 条结果 · ↑↓ 选择 · Enter 打开 · Esc 关闭';
  }

  function syncActive(i) {
    active = Math.max(0, Math.min(items.length - 1, i == null ? 0 : i));
    var nodes = listEl.children;
    for (var k = 0; k < nodes.length; k++) nodes[k].classList.toggle('is-active', k === active);
  }

  // 空输入提示（不记录搜索历史，仅显示使用说明）
  function showHint() {
    items = [];
    active = -1;
    lastQ = '';
    lastNames = '';
    hoverIdx = null;
    if (listEl) { listEl.classList.remove('mouse'); listEl.innerHTML = ''; }
    emptyEl.style.display = 'none';
    footerEl.textContent = '输入关键词即可即时搜索（支持模糊匹配名称、目录、备注）';
  }

  // 一级：最快匹配（仅名称子串，遇到满 MAX 即提前返回，不排序）——用于输入即刻反馈
  function quick(q) {
    var nq = normalize(q), cap = Math.min(MAX, 24), out = [];
    for (var i = 0; i < INDEX.length && out.length < cap; i++) {
      if (INDEX[i].name_n.indexOf(nq) > -1) out.push(INDEX[i]);
    }
    return out;
  }

  function onInput() {
    var q = inputEl.value.trim();
    clearTimeout(dl);
    if (!q) { ++qseq; showHint(); return; }
    var token = ++qseq;               // 作废旧输入
    var val = q;
    // 一级：即刻反馈（名称子串，亚毫秒）
    ensureIndex().then(function () {
      if (token !== qseq) return;
      render(quick(val), val);
    });
    // 二级：100ms 后全量模糊精修排序
    dl = setTimeout(function () {
      if (token !== qseq) return;     // 期间又有新输入，交给新的即时通道
      runSearch(val, token);
    }, 100);
  }

  function runSearch(q, token) {
    ensureIndex().then(function () {
      if (token !== qseq) return;     // 丢弃陈旧结果，防串台
      render(search(q), q);
    }).catch(function () {
      if (token !== qseq) return;
      listEl.innerHTML = '';
      emptyEl.style.display = 'block';
      footerEl.textContent = '数据加载失败，请稍后重试';
    });
  }

  function setActive(i, scroll) {
    i = Math.max(0, Math.min(items.length - 1, i));
    if (i === active) return;       // 未变化不做任何 DOM 操作
    active = i;
    var nodes = listEl.children;
    if (nodes[active]) { nodes[active].classList.add('is-active'); }
    if (nodes[active - 1]) nodes[active - 1].classList.remove('is-active');
    if (nodes[active + 1]) nodes[active + 1].classList.remove('is-active');
    if (scroll) ensureVisible();
  }

  // 仅当不在可视区时才滚动（比 scrollIntoView 更轻，避免每键强制布局）
  function ensureVisible() {
    var el = listEl.children[active];
    if (!el) return;
    var lr = listEl.getBoundingClientRect();
    var er = el.getBoundingClientRect();
    if (er.top < lr.top) listEl.scrollTop += er.top - lr.top - 6;
    else if (er.bottom > lr.bottom) listEl.scrollTop += er.bottom - lr.bottom + 6;
  }

  function commit() {
    var q = inputEl.value.trim();
    var idx = hoverIdx != null ? hoverIdx : (active >= 0 ? active : 0);
    var it = items[idx];
    if (it && q) { openIt(it); }
    else if (q) { submitQuery(q); }
    close();
  }

  function submitQuery(q) {
    // 无精确结果时：回退到页内查找或打开搜索结果列表
    if (typeof global.show === 'function') { global.show(); }
    var inp = document.getElementById('fwtext');
    if (inp) { inp.value = q; if (typeof global.findit === 'function') global.findit(1); }
  }

  function open() {
    ensureIndex().catch(function () {});
    clearTimeout(dl);
    if (!panel) build();
    panel.classList.add('is-open');
    document.body.classList.add('rs-open');
    ++qseq; // 作废上次可能未完成的结果，避免串台
    hoverIdx = null;
    if (listEl) listEl.classList.remove('mouse');
    inputEl.value = '';
    showHint();
    setTimeout(function () { inputEl.focus(); }, 10);
  }
  function close() {
    clearTimeout(dl);
    ++qseq;
    if (panel) panel.classList.remove('is-open');
    document.body.classList.remove('rs-open');
  }
  function toggle() {
    if (panel && panel.classList.contains('is-open')) close();
    else open();
  }

  function build() {
    panel = document.createElement('div');
    panel.id = 'rs-panel';
    panel.className = 'rs-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.innerHTML =
      '<div class="rs-box">' +
      '<input id="rs-input" class="rs-input" type="search" autocomplete="off" spellcheck="false" ' +
      'enterkeyhint="open" placeholder="搜索全部资源（名称/目录/备注）…" aria-label="搜索全部资源">' +
      '<div class="rs-empty" id="rs-empty">正在加载资源…</div>' +
      '<div class="rs-list" id="rs-list"></div>' +
      '<div class="rs-footer" id="rs-footer"></div>' +
      '</div>';
    document.body.appendChild(panel);

    listEl = $('rs-list');
    inputEl = $('rs-input');
    footerEl = $('rs-footer');
    emptyEl = $('rs-empty');

    inputEl.addEventListener('input', onInput);
    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (items.length) commit(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!items.length) return;
        // 切回键盘模式，高亮交由 .is-active
        hoverIdx = null; listEl.classList.remove('mouse');
        setActive(e.key === 'ArrowDown' ? active + 1 : active - 1, true);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });

    // 鼠标高亮完全交给 CSS :hover，JS 只记录悬停项（供回车打开），不在每次移动改 DOM
    listEl.addEventListener('mousemove', function (e) {
      var now = Date.now();
      if (now - ht < 60) return;      // 节流：只更新变量，开销趋近于零
      ht = now;
      listEl.classList.add('mouse');  // 隐藏键盘高亮，避免与 :hover 一起显示
      var node = e.target.closest ? e.target.closest('.rs-item') : null;
      hoverIdx = node && node.getAttribute('data-i') != null ? +node.getAttribute('data-i') : null;
    });
    listEl.addEventListener('mouseleave', function () { hoverIdx = null; listEl.classList.remove('mouse'); });
    listEl.addEventListener('click', function (e) {
      var node = e.target.closest ? e.target.closest('.rs-item') : null;
      if (!node) return;
      var it = items[+node.getAttribute('data-i')];
      if (it) { openIt(it); close(); }
    });

    panel.addEventListener('click', function (e) { if (e.target === panel) close(); });
  }

  // —— 全局快捷键 ——
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    var typing = (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable));
    if (e.key === 'Escape' && panel && panel.classList.contains('is-open')) { close(); return; }
    // Ctrl+K
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); toggle(); return; }
    // 斜杠（非输入态）
    if (e.key === '/' && !typing && !(e.ctrlKey || e.metaKey || e.altKey)) { e.preventDefault(); open(); return; }
    // Ctrl+F 打开面板（替代页内高亮，仍需页内查找时可用面板内入口）
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); open(); return; }
  });

  global.ResourceSearch = { open: open, close: close, toggle: toggle, refresh: function () { INDEX = null; idxP = null; } };
})(typeof window !== 'undefined' ? window : globalThis);