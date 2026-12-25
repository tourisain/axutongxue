/* 网站留言
 * - 顶部「网站留言」按钮打开弹窗，可选择「公开留言」或「私密留言」
 * - 公开留言：提交后所有人可在「公开留言」标签页看到
 * - 私密留言：仅站长在后台「网站留言管理」可见，前台不展示
 * - 客户端限速：公开、私密各自 60 秒内仅允许提交一次；服务端同样按类型限速（每分钟各 1 条）
 * - 所有渲染内容经转义，避免 XSS
 */
(function (global) {
  'use strict';

  var API = 'api/message.php';
  var COOLDOWN = 60000;        // 提交冷却（毫秒），按「公开/私密」各自计时
  var LIMIT_TEXT = 1000;
  var LIMIT_NICK = 20;

  var modal = null;
  var paneWrite = null;
  var panePublic = null;
  var listEl = null;
  var statusEl = null;
  var submitBtn = null;
  var nickEl = null;
  var textEl = null;
  var tabBtns = [];
  var loading = false;
  var lastSubmit = { public: 0, private: 0 };   // 按类型分别记录上次提交时间
  var publicLoaded = false;
  var publicCount = 0;

  // 服务端错误码 → 用户可读提示（避免直接暴露接口细节）
  var ERR_TEXT = {
    rate_limited: '一分钟内「公开留言」与「私密留言」各只能提交一条，请稍后再试',
    too_many_links: '留言中的链接过多，已被安全策略拦截',
    payload_too_large: '留言内容过长，请精简后再提交',
    empty_text: '请输入留言内容',
    invalid_json: '提交内容格式有误，请重试',
    write_failed: '服务器繁忙，请稍后再试'
  };

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = (s == null ? '' : String(s));
    return d.innerHTML;
  }

  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var now = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    var head = (d.getFullYear() !== now.getFullYear()) ? (d.getFullYear() + '-') : '';
    return head + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function setStatus(txt, ok) {
    if (!statusEl) return;
    statusEl.textContent = txt || '';
    statusEl.className = 'axu-msg-status' + (txt ? (ok ? ' is-ok' : ' is-err') : '');
  }

  // —— 构建弹窗（仅一次）——
  function build() {
    if (modal) return;
    modal = document.createElement('div');
    modal.className = 'axu-msg-modal';
    modal.id = 'axuMsgModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '网站留言');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML =
      '<div class="axu-msg-box">' +
        '<button type="button" class="axu-msg-close" aria-label="关闭">×</button>' +
        '<h3 class="axu-msg-title">网站留言</h3>' +
        '<p class="axu-msg-sub">欢迎留言建议或反馈。公开留言所有人可见，私密留言仅站长可见；请勿发布广告或违规内容。</p>' +
        '<div class="axu-msg-tabs">' +
          '<button type="button" data-tab="write" class="active">写留言</button>' +
          '<button type="button" data-tab="public">公开留言 <b class="axu-msg-count">0</b></button>' +
        '</div>' +
        '<div class="axu-msg-pane" data-pane="write">' +
          '<div class="axu-msg-types">' +
            '<label class="axu-msg-type"><input type="radio" name="axuMsgType" value="public" checked><span class="axu-msg-type-t">公开留言<em>所有人可见</em></span></label>' +
            '<label class="axu-msg-type"><input type="radio" name="axuMsgType" value="private"><span class="axu-msg-type-t">私密留言<em>仅站长可见</em></span></label>' +
          '</div>' +
          '<input type="text" class="axu-msg-nick" maxlength="' + LIMIT_NICK + '" placeholder="昵称（可选，最多 ' + LIMIT_NICK + ' 字）" autocomplete="off">' +
          '<textarea class="axu-msg-text" maxlength="' + LIMIT_TEXT + '" rows="5" placeholder="请输入留言内容（最多 ' + LIMIT_TEXT + ' 字）"></textarea>' +
          '<div class="axu-msg-foot">' +
            '<span class="axu-msg-status"></span>' +
            '<button type="button" class="axu-msg-submit">提交留言</button>' +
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
    nickEl = modal.querySelector('.axu-msg-nick');
    textEl = modal.querySelector('.axu-msg-text');

    modal.querySelector('.axu-msg-close').addEventListener('click', close);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    submitBtn.addEventListener('click', submit);
    textEl.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit();
    });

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
    setTimeout(function () { try { textEl.focus(); } catch (e) {} }, 60);
  }

  function renderList(items) {
    if (!items.length) {
      listEl.innerHTML = '<p class="axu-msg-empty">还没有公开留言，欢迎来占个沙发～</p>';
      return;
    }
    listEl.innerHTML = items.map(function (it) {
      var nick = it.nick ? esc(it.nick) : '匿名访客';
      // 管理员回复：站长回复块，昵称固定为「站长」
      var reply = '';
      if (it.reply && it.reply.text) {
        var rn = it.reply.nick ? esc(it.reply.nick) : '站长';
        reply = '<div class="axu-msg-item-reply">' +
          '<span class="axu-msg-item-nick">' + rn + '</span>' +
          '<span class="axu-msg-item-time">' + esc(fmtTime(it.reply.ts)) + '</span>' +
          '<div class="axu-msg-item-c">' + esc(it.reply.text) + '</div>' +
        '</div>';
      }
      return '<div class="axu-msg-item">' +
        '<div class="axu-msg-item-h"><span class="axu-msg-item-nick">' + nick + '</span>' +
        '<span class="axu-msg-item-time">' + esc(fmtTime(it.ts)) + '</span></div>' +
        '<div class="axu-msg-item-c">' + esc(it.text || '') + '</div>' +
        reply +
      '</div>';
    }).join('');
  }

  function loadPublic(force) {
    build();
    if (publicLoaded && !force) return;
    listEl.innerHTML = '<p class="axu-msg-empty">加载中...</p>';
    fetch(API + '?action=list&scope=public', { method: 'GET' })
      .then(function (r) {
        if (r.status === 429) throw new Error(ERR_TEXT.rate_limited);
        return r.json();
      })
      .then(function (d) {
        var items = (d && Array.isArray(d.items)) ? d.items : [];
        publicCount = (d && d.total) || items.length;
        publicLoaded = true;
        var c = modal.querySelector('.axu-msg-count');
        if (c) c.textContent = publicCount;
        renderList(items);
      })
      .catch(function (e) {
        listEl.innerHTML = '<p class="axu-msg-empty">' +
          esc((e && e.message) || '留言加载失败，请稍后重试') + '</p>';
      });
  }

  function submit() {
    if (loading) return;
    var typeEl = modal.querySelector('input[name="axuMsgType"]:checked');
    var isPrivate = (typeEl ? typeEl.value : 'public') === 'private';
    var kind = isPrivate ? 'private' : 'public';

    var now = Date.now();
    if (now - lastSubmit[kind] < COOLDOWN) {
      var wait = Math.ceil((COOLDOWN - (now - lastSubmit[kind])) / 1000);
      setStatus((isPrivate ? '私密留言' : '公开留言') + '一分钟内只能提交一条，请 ' + wait + ' 秒后再试', false);
      return;
    }
    var text = (textEl.value || '').trim();
    if (!text) { setStatus('请输入留言内容', false); textEl.focus(); return; }
    if (text.length > LIMIT_TEXT) { setStatus('留言内容过长（最多 ' + LIMIT_TEXT + ' 字）', false); return; }

    var payload = {
      text: text,
      nick: (nickEl.value || '').trim(),
      priv: isPrivate,
      url: location.origin + location.pathname
    };

    loading = true;
    submitBtn.disabled = true;
    setStatus('正在提交...', true);

    fetch(API + '?action=submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = JSON.parse(String(t).replace(/^\uFEFF/, '').trim()); } catch (e) {}
        var code = (d && d.error) || '';
        if (r.status === 429) {
          lastSubmit[kind] = Date.now();   // 服务端限速：同步开启本地冷却，避免继续冲击
          setStatus(ERR_TEXT.rate_limited, false);
          return;
        }
        if (!r.ok || !d || d.ok !== true) {
          setStatus(ERR_TEXT[code] || ('提交失败（' + (code || ('HTTP ' + r.status)) + '），请稍后重试'), false);
          return;
        }
        lastSubmit[kind] = Date.now();
        textEl.value = '';
        setStatus(isPrivate ? '私密留言已提交，仅站长可见，感谢反馈！' : '公开留言已提交，感谢反馈！', true);
        publicLoaded = false;
        if (!isPrivate) loadPublic(true);
      });
    }).catch(function () {
      setStatus('网络异常，留言未提交，请稍后重试', false);
    }).then(function () {
      loading = false;
      submitBtn.disabled = false;
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('is-open')) close();
  });

  global.AxuMsg = { open: open, close: close };
})(typeof window !== 'undefined' ? window : globalThis);
