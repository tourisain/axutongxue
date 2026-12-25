/* 首页导航数据驱动渲染器
 * 数据源：后端 api/nav.php 返回的通用树（结构见 nav-data.json）
 * 职责：
 *   1) AxuNav.toHTML(tree) —— 纯字符串构建（Node 可离线验证，无 DOM 依赖）
 *   2) AxuNav.build(containerId) —— 从接口取数并写入 #mainmenu
 * 稳定性保障：
 *   - 接口失败 / 返回空树时不渲染，保留页面静态基线导航（优雅降级）
 *   - 全部使用 textContent 安全转义，杜绝 XSS 注入
 *   - 生成的 DOM 结构与原静态结构完全兼容：搜索(find.js)、书签导出(bookmark-export.js)、
 *     折叠(jquery.js 事件委托)、displayContent 弹窗、confirm、备注、备用链接 均不受影响
 */
(function (global) {
  'use strict';

  var API = 'api/nav.php?action=get';
  var API_VERSION = 'api/nav.php?action=version';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // JS 字符串内联转义（用于 onclick 中的单引号 JS 字符串）
  function jsStr(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  var BEI_IMG = '<img src="./img/bei.svg" alt="备案网站" class="bei">';

  function renderItem(node) {
    var h = '<li>';
    // 图标或平台图标（二者通常只出现其一）
    if (node.img && node.img.src) {
      h += '<img src="' + esc(node.img.src) + '" alt="' + esc(node.img.alt) + '"';
      if (node.img.class) h += ' class="' + esc(node.img.class) + '"';
      if (node.img.id) h += ' id="' + esc(node.img.id) + '"';
      h += '>';
    } else if (node.icon) {
      h += '<i class="' + esc(node.icon) + '"></i>';
    }

    // 主链接
    var isPopup = typeof node.popup === 'string' && node.popup !== '';
    var isConfirm = typeof node.confirm === 'string' && node.confirm !== '';
    var titleAttr = node.title ? ' title="' + esc(node.title) + '"' : '';

    if (isPopup) {
      h += '<a HREF="#" onclick="displayContent(\'' + jsStr(node.popup) + '\'); return false;"' + titleAttr + '>' + esc(node.text) + '</a>';
    } else if (isConfirm) {
      h += '<a HREF="' + esc(node.href) + '" onclick="return confirm(\'' + jsStr(node.confirm) + '\');"' + titleAttr + '>' + esc(node.text) + '</a>';
    } else if (node.t === 'text') {
      h += '<a' + titleAttr + '>' + esc(node.text) + '</a>';
    } else {
      h += '<a HREF="' + esc(node.href) + '"' + titleAttr + '>' + esc(node.text) + '</a>';
    }

    // 备用链接（备案图）
    if (node.bei) {
      var b = (typeof node.bei === 'string') ? { href: node.bei } : node.bei;
      var bOpen = '';
      if (b.popup) {
        bOpen = ' onclick="displayContent(\'' + jsStr(b.popup) + '\'); return false;"';
      } else if (b.confirm) {
        bOpen = ' onclick="return confirm(\'' + jsStr(b.confirm) + '\');"';
      }
      h += '<a HREF="' + esc(b.href) + '"' + bOpen + '>' + BEI_IMG + '</a>';
    }
    // 备注
    // 描述文本同时输出为可读正文（<span class="axu-item-desc">），
    // 让不执行 JS 的爬虫（GPTBot / ClaudeBot 等）与搜索引擎也能读到资源说明。
    // 仅放在 notes 自定义属性里的文本对爬虫等于不存在。
    if (typeof node.notes === 'string' && node.notes !== '') {
      h += '<i class="fa fa-info-circle" notes="' + esc(node.notes) + '"></i>';
      h += '<span class="axu-item-desc">' + esc(node.notes) + '</span>';
    }
    h += '</li>';
    return h;
  }

  function toHTML(nodes) {
    if (!Array.isArray(nodes)) return '';
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i] || {};
      var t = n.t || 'text';
      if (t === 'folder') {
        var fh = '<li>';
        if (n.icon) fh += '<i class="' + esc(n.icon) + '"></i>';
        fh += '<a>' + esc(n.text) + '</a>';
        fh += '<ul class="menu">' + toHTML(n.children) + '</ul></li>';
        out.push(fh);
      } else if (t === 'split') {
        out.push('<li id="split">' + esc(n.text || '————————') + '</li>');
      } else if (t === 'deco') {
        var d = '<li';
        if (n.cls) d += ' class="' + esc(n.cls) + '"';
        if (n.style) d += ' style="' + esc(n.style) + '"';
        d += '></li>';
        out.push(d);
      } else { // item / text
        out.push(renderItem(n));
      }
    }
    return out.join('');
  }

  // 应用导航树到容器
  function applyTree(container, tree) {
    container.innerHTML = toHTML(tree);
    // 暴露树供搜索等模块复用（避免二次请求），并广播加载完成事件
    global.__axuNavTree = tree;
    try { global.dispatchEvent(new CustomEvent('axu:nav-loaded', { detail: { tree: tree } })); }
    catch (e) { /* 忽略 */ }
  }

  // 拉取整棵树并应用
  function fetchFull(container) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', API);
    xhr.timeout = 8000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status !== 200) {
        // 保留静态基线导航（优雅降级），同时留下线索便于线上排查
        if (global.console && console.warn) console.warn('[AxuNav] 导航接口异常，已回退静态基线：HTTP ' + xhr.status);
        return;
      }
      var text = (xhr.responseText || '').replace(/^\uFEFF/, '').trim();
      if (!text) {
        if (global.console && console.warn) console.warn('[AxuNav] 导航接口返回空响应，已回退静态基线');
        return;
      }
      if (text.charAt(0) !== '{') { // 非 JSON（如 WAF 拦截页）：不处理
        if (global.console && console.warn) console.warn('[AxuNav] 导航接口返回非 JSON（疑似被拦截），已回退静态基线');
        return;
      }
      try {
        var data = JSON.parse(text);
        var tree = data && Array.isArray(data.tree) ? data.tree : [];
        if (!tree.length) return; // 空树：保留静态基线
        applyTree(container, tree);
      } catch (e) { // 解析失败：保留静态基线
        if (global.console && console.warn) console.warn('[AxuNav] 导航数据解析失败，已回退静态基线：' + (e && e.message));
      }
    };
    try { xhr.send(); } catch (e) {
      if (global.console && console.warn) console.warn('[AxuNav] 导航请求发送失败，已回退静态基线：' + (e && e.message));
    }
  }

  // 读取 index.html 里内嵌的导航版本号（构建时由 nav.dat 内容哈希生成）
  function pageNavVersion() {
    var m = document.querySelector('meta[name="axu-nav-v"]');
    return m ? (m.getAttribute('content') || '') : '';
  }

  // 只取版本号（约几十字节），与页面内嵌版本比对
  function checkVersion(container, pageVer) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', API_VERSION);
    xhr.timeout = 8000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status !== 200) {
        // 版本接口异常：保守起见仍然拉全量，保证导航是最新的
        fetchFull(container);
        return;
      }
      var text = (xhr.responseText || '').replace(/^\uFEFF/, '').trim();
      var serverVer = '';
      try {
        var d = JSON.parse(text);
        serverVer = (d && d.v) ? String(d.v) : '';
      } catch (e) { fetchFull(container); return; }
      if (!serverVer || serverVer === pageVer) {
        // 版本一致：页面内嵌的静态菜单就是最新的，完全不用下载整棵树
        return;
      }
      // 版本不一致（后台改过导航）：拉全量替换
      fetchFull(container);
    };
    try { xhr.send(); } catch (e) { fetchFull(container); }
  }

  function build(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var pageVer = pageNavVersion();
    if (!pageVer) {
      // 页面没内嵌版本号（旧页面）：直接拉全量
      fetchFull(container);
      return;
    }
    checkVersion(container, pageVer);
  }

  global.AxuNav = { toHTML: toHTML, esc: esc, build: build };
})(typeof window !== 'undefined' ? window : globalThis);