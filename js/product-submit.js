/* 提交产品
 * - 顶部「提交产品」按钮打开弹窗，可填写产品名称 / 网址 / 简介 / 联系方式
 * - 提交后进入后台审核（status=pending），站长在 stats.html「产品提交审核」通过后，
 *   才会出现在「已收录产品」列表里（GET api/product.php?action=list&scope=public）
 * - 按需构建弹窗与拉取列表：页面加载时不发任何请求，不影响首页加载速度
 * - 所有渲染内容经转义；客户端 60 秒冷却 + 服务端每分钟 3 次限速
 */
(function (global) {
  'use strict';

  var API = 'api/product.php';
  var COOLDOWN = 60000;
  var LIMIT_NAME = 60, LIMIT_DESC = 200, LIMIT_CONTACT = 80, LIMIT_URL = 300;

  var modal = null, paneWrite = null, panePublic = null, listEl = null;
  var statusEl = null, submitBtn = null;
  var nameEl = null, urlEl = null, descEl = null, contactEl = null;
  var tabBtns = [];
  var loading = false;
  var lastSubmit = 0;
  var listLoaded = false;

  var ERR_TEXT = {
    rate_limited: '提交过于频繁，请一分钟后再试',
    payload_too_large: '内容过长，请精简后再提交',
    empty_name: '请填写产品名称',
    invalid_url: '网址需以 http:// 或 https:// 开头',
    forbidden_origin: '请求来源校验失败，请刷新页面后重试',
    storage_limit_reached: '提交数量已达上限，请稍后再试',
    write_failed: '服务器繁忙，请稍后再试'
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setStatus(txt, ok) {
    if (!statusEl) return;
    statusEl.textContent = txt || '';
    statusEl.className = 'axu-msg-status' + (txt ? (ok ? ' is-ok' : ' is-err') : '');
  }

  function build() {
    if (modal) return;
    modal = document.createElement('div');
    modal.className = 'axu-msg-modal';
    modal.id = 'axuProductModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '提交产品');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML =
      '<div class="axu-msg-box">' +
        '<button type="button" class="axu-msg-close" aria-label="关闭">×</button>' +
        '<h3 class="axu-msg-title">提交产品</h3>' +
        '<p class="axu-msg-sub">欢迎提交你发现或自己做的产品。提交后由站长审核，通过后会展示在「已收录产品」里；请填写真实有效的名称和网址。</p>' +
        '<div class="axu-msg-tabs">' +
          '<button type="button" data-tab="write" class="active">提交产品</button>' +
          '<button type="button" data-tab="public">已收录产品 <b class="axu-msg-count">0</b></button>' +
        '</div>' +
        '<div class="axu-msg-pane" data-pane="write">' +
          '<input type="text" class="axu-msg-nick" id="axuProdName" maxlength="' + LIMIT_NAME + '" placeholder="产品名称（必填，最多 ' + LIMIT_NAME + ' 字）" autocomplete="off">' +
          '<input type="text" class="axu-msg-nick" id="axuProdUrl" maxlength="' + LIMIT_URL + '" placeholder="产品网址（必填，http:// 或 https:// 开头）" autocomplete="off" spellcheck="false" inputmode="url">' +
          '<textarea class="axu-msg-text" id="axuProdDesc" maxlength="' + LIMIT_DESC + '" rows="3" placeholder="一句话简介（选填，最多 ' + LIMIT_DESC + ' 字）"></textarea>' +
          '<input type="text" class="axu-msg-nick" id="axuProdContact" maxlength="' + LIMIT_CONTACT + '" placeholder="联系方式（选填，邮箱/微信等，仅站长可见）" autocomplete="off">' +
          '<div class="axu-msg-foot">' +
            '<span class="axu-msg-status"></span>' +
            '<button type="button" class="axu-msg-submit">提交审核</button>' +
          '</div>' +
        '</div>' +
        '<div class="axu-msg-pane axu-msg-pane--list hidden" data-pane="public">' +
          '<div class="axu-msg-list"><p class="axu-msg-empty">加载中...</p></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    paneWrite = modal.querySelector('[data-pane="write"]');
    panePublic = modal.querySelector('[data-pane="public"]');
    listEl = modal.querySelector('.axu-msg-list');
    statusEl = modal.querySelector('.axu-msg-status');
    submitBtn = modal.querySelector('.axu-msg-submit');
    nameEl = modal.querySelector('#axuProdName');
    urlEl = modal.querySelector('#axuProdUrl');
    descEl = modal.querySelector('#axuProdDesc');
    contactEl = modal.querySelector('#axuProdContact');

    modal.querySelector('.axu-msg-close').addEventListener('click', close);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    submitBtn.addEventListener('click', submit);

    tabBtns = [].slice.call(modal.querySelectorAll('.axu-msg-tabs button'));
    modal.querySelector('.axu-msg-tabs').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-tab]') : null;
      if (!b) return;
      switchTab(b.getAttribute('data-tab'));
    });
  }

  function switchTab(tab) {
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].classList.toggle('active', tabBtns[i].getAttribute('data-tab') === tab);
    }
    paneWrite.classList.toggle('hidden', tab !== 'write');
    panePublic.classList.toggle('hidden', tab !== 'public');
    if (tab === 'public') loadPublic();
  }

  function close() {
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('axu-msg-open');
  }

  function open() {
    build();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('axu-msg-open');
    setStatus('');
    switchTab('write');
    setTimeout(function () { try { nameEl.focus(); } catch (e) {} }, 60);
  }

  function renderList(items) {
    if (!items.length) {
      listEl.innerHTML = '<p class="axu-msg-empty">还没有通过审核的产品，欢迎来提交第一个～</p>';
      return;
    }
    listEl.innerHTML = items.map(function (it) {
      var url = /^https?:\/\//i.test(it.url || '') ? it.url : '';
      var name = esc(it.name || '');
      var head = url
        ? '<a class="axu-msg-item-nick" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer nofollow">' + name + '</a>'
        : '<span class="axu-msg-item-nick">' + name + '</span>';
      return '<div class="axu-msg-item">' +
        '<div class="axu-msg-item-h">' + head + '</div>' +
        (it.desc ? '<div class="axu-msg-item-c">' + esc(it.desc) + '</div>' : '') +
        (url ? '<div class="axu-prod-meta">' + esc(url.replace(/^https?:\/\//i, '').replace(/\/$/, '').slice(0, 80)) + '</div>' : '') +
      '</div>';
    }).join('');
  }

  function loadPublic(force) {
    build();
    if (listLoaded && !force) return;
    listEl.innerHTML = '<p class="axu-msg-empty">加载中...</p>';
    fetch(API + '?action=list&scope=public', { method: 'GET' })
      .then(function (r) {
        return r.text().then(function (t) {
          var d = null;
          try { d = JSON.parse(String(t).replace(/^\uFEFF/, '').trim()); } catch (e) {}
          if (r.status === 429) throw new Error('请求过于频繁，请稍后再试');
          if (!r.ok || !d) throw new Error((d && d.error) || ('HTTP ' + r.status));
          return d;
        });
      })
      .then(function (d) {
        var items = (d && Array.isArray(d.items)) ? d.items : [];
        listLoaded = true;
        var c = modal.querySelector('.axu-msg-count');
        if (c) c.textContent = (d && d.total) || items.length;
        renderList(items);
      })
      .catch(function (e) {
        listEl.innerHTML = '<p class="axu-msg-empty">' + esc((e && e.message) || '加载失败，请稍后重试') + '</p>';
      });
  }

  function submit() {
    if (loading) return;
    var now = Date.now();
    if (now - lastSubmit < COOLDOWN) {
      var wait = Math.ceil((COOLDOWN - (now - lastSubmit)) / 1000);
      setStatus('一分钟内只能提交一次，请 ' + wait + ' 秒后再试', false);
      return;
    }
    var name = (nameEl.value || '').trim();
    var url = (urlEl.value || '').trim();
    if (!name) { setStatus('请填写产品名称', false); nameEl.focus(); return; }
    if (!/^https?:\/\//i.test(url)) { setStatus('网址需以 http:// 或 https:// 开头', false); urlEl.focus(); return; }

    loading = true;
    submitBtn.disabled = true;
    setStatus('正在提交...', true);

    fetch(API + '?action=submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name,
        url: url,
        desc: (descEl.value || '').trim(),
        contact: (contactEl.value || '').trim()
      })
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = JSON.parse(String(t).replace(/^\uFEFF/, '').trim()); } catch (e) {}
        var code = (d && d.error) || '';
        if (r.status === 429) {
          lastSubmit = Date.now();
          setStatus(ERR_TEXT[code] || ERR_TEXT.rate_limited, false);
          return;
        }
        if (!r.ok || !d || d.ok !== true) {
          setStatus(ERR_TEXT[code] || ('提交失败（' + (code || ('HTTP ' + r.status)) + '），请稍后重试'), false);
          return;
        }
        lastSubmit = Date.now();
        nameEl.value = ''; urlEl.value = ''; descEl.value = ''; contactEl.value = '';
        setStatus('已提交，等待站长审核；通过后会显示在「已收录产品」中', true);
      });
    }).catch(function () {
      setStatus('网络异常，提交未成功，请稍后重试', false);
    }).then(function () {
      loading = false;
      submitBtn.disabled = false;
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('is-open')) close();
  });

  global.AxuProduct = { open: open, close: close };
})(typeof window !== 'undefined' ? window : globalThis);
