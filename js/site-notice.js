/* 网站公告前台展示模块
 *
 * 行为：进入站点时展示管理员发布的公告，仅可通过公告内的按钮关闭；
 *       在关闭之前，页面内容被模糊遮罩覆盖，只能看到大致轮廓。
 *
 * 稳定性（极其重要）：
 *   - 本模块任何异常、接口失败或超时，都只会"移除遮罩放行"，绝不把访客挡在门外；
 *   - 只有确认拿到「已启用且内容非空」的公告时才会真正锁定页面；
 *   - 不依赖任何第三方库与外部网络，纯原生 DOM。
 *
 * 安全：
 *   - 公告内容一律以纯文本渲染（textContent），不拼接 innerHTML，从根上杜绝 XSS；
 *   - 正文中自动识别的链接只允许 http/https 协议，并带 rel="noopener noreferrer nofollow"。
 *
 * 兼容：
 *   - 元素命名刻意避开 ad / ads / banner / popup / sponsor / overlay 等广告类关键词，
 *     降低被拦截类浏览器扩展误伤（误屏蔽）的概率。
 */
(function (window, document) {
  'use strict';

  if (window.__axuNtInited) return;
  window.__axuNtInited = true;

  var API = 'api/notice.php?action=get';
  var SEEN_KEY = 'axu_nt_seen';   // 记录本次会话已看过的公告版本号
  var CACHE_KEY = 'axu_nt_cache'; // 每个用户本地缓存的公告正文（命中即秒开，不再等接口）
  var REV_KEY = 'axu_nt_rev';     // 本次会话上次后台校验的时间戳，避免频繁打接口
  var REV_MIN_MS = 300000;        // 后台静默校验的最小间隔（5 分钟内不重复请求）
  var ROOT_ID = 'axuNt';
  var STYLE_ID = 'axuNtStyle';
  var LOCK_CLASS = 'axu-nt-lock'; // 加在 <html> 上，锁定页面滚动
  var WAIT_MS = 8000;             // 接口最长等待，超时立即放行
  var CSS = '';                   // 自带样式，见下方 injectStyle()

  var root = null;
  var card = null;
  var titleEl = null;
  var bodyEl = null;
  var okBtn = null;
  var hintEl = null;
  var waitTimer = null;
  var currentVersion = 0;

  // 公告「已读」记录永久保存在 localStorage：确认过一次后，之后所有会话都不再弹出。
  // （原先存在 sessionStorage，导致每开一个新的浏览器会话就又被弹一次）
  // 读取时兼容旧的 sessionStorage 记录，避免本次会话已确认过的用户再次被弹。
  function seenVersion() {
    try {
      var v = localStorage.getItem(SEEN_KEY);
      if (v) return v;
    } catch (e) {}
    try { return sessionStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; }
  }
  function markSeen(v) {
    try { localStorage.setItem(SEEN_KEY, String(v)); } catch (e) {}
    try { sessionStorage.setItem(SEEN_KEY, String(v)); } catch (e) {}
  }
  function forgetSeen() {
    try { localStorage.removeItem(SEEN_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SEEN_KEY); } catch (e) {}
  }

  // 每个用户本地缓存公告正文：下次进入直接命中，无需等接口，也就不必铺遮罩锁滚动，
  // 页面可立即正常滑动；接口只作为后台静默校验。
  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return null;
      return d;
    } catch (e) { return null; }
  }
  function writeCache(v, title, body) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ v: v, t: title || '', b: body || '' }));
    } catch (e) {}
  }
  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
  }
  function lastRev() {
    try { return parseInt(sessionStorage.getItem(REV_KEY), 10) || 0; } catch (e) { return 0; }
  }
  function markRev() {
    try { sessionStorage.setItem(REV_KEY, String(Date.now())); } catch (e) {}
  }

  // 自带样式：公告遮罩在 <head> 阶段就必须成形，因此不依赖任何外部样式表；
  // 关键属性加 !important，防止被通用型规则或扩展注入的样式隐藏。
  CSS = [
    'html.axu-nt-lock,html.axu-nt-lock body{overflow:hidden !important;overscroll-behavior:none !important}',
    '#axuNt{position:fixed !important;inset:0 !important;z-index:2147483000 !important;display:flex !important;',
    'align-items:center;justify-content:center;box-sizing:border-box;padding:20px;visibility:visible !important;opacity:1 !important}',
    '#axuNt .axu-nt__veil{position:absolute;inset:0;background:rgba(255,255,255,.72)}',
    // 全屏 backdrop-filter 是重负载：仅在实际展示公告（--ready）时才叠加模糊，
    // 等待接口(boot)阶段只垫半透明底，避免在动画背景上整屏重采样导致卡顿/滞后。
    '#axuNt.axu-nt--ready .axu-nt__veil{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '#axuNt .axu-nt__hint{position:relative;font-size:13px;color:#666}',
    '#axuNt .axu-nt__card{position:relative;display:none;flex-direction:column;box-sizing:border-box;',
    'width:min(560px,94vw);max-height:84vh;padding:26px 26px 22px;background:#fff;border:1px solid #e6e6e6;',
    'border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.18)}',
    '#axuNt:not(.axu-nt--boot) .axu-nt__card{display:flex !important}',
    '#axuNt:not(.axu-nt--boot) .axu-nt__hint{display:none}',
    '#axuNt .axu-nt__head{margin-bottom:12px}',
    '#axuNt .axu-nt__tag{display:inline-block;margin-bottom:8px;padding:2px 10px;border:1px solid #e0e0e0;',
    'border-radius:999px;font-size:11px;letter-spacing:.08em;color:#888}',
    '#axuNt .axu-nt__title{margin:0;font-size:19px;font-weight:600;line-height:1.45;color:#1a1a1a}',
    '#axuNt .axu-nt__body{flex:1 1 auto;overflow:auto;font-size:14.5px;line-height:1.85;color:#333;',
    'white-space:pre-wrap;word-break:break-word}',
    '#axuNt .axu-nt__link{color:#07c160;text-decoration:underline;word-break:break-all}',
    '#axuNt .axu-nt__foot{flex:0 0 auto;display:flex;justify-content:flex-end;margin-top:20px}',
    '#axuNt .axu-nt__ok{border:0;border-radius:8px;background:#111;color:#fff;padding:11px 26px;font-family:inherit;',
    'font-size:14.5px;line-height:1.2;cursor:pointer}',
    '#axuNt .axu-nt__ok:hover{background:#333}',
    '#axuNt .axu-nt__ok:focus-visible{outline:2px solid #07c160;outline-offset:2px}',
    'html.dark-mode #axuNt .axu-nt__veil{background:rgba(0,0,0,.66)}',
    'html.dark-mode #axuNt .axu-nt__card{background:#2f3335;border-color:#3a3e40;box-shadow:0 18px 50px rgba(0,0,0,.5)}',
    'html.dark-mode #axuNt .axu-nt__title{color:#eee}',
    'html.dark-mode #axuNt .axu-nt__body{color:#ddd}',
    'html.dark-mode #axuNt .axu-nt__tag{color:#999;border-color:#3a3e40}',
    'html.dark-mode #axuNt .axu-nt__hint{color:#999}',
    'html.dark-mode #axuNt .axu-nt__ok{background:#e8e8e8;color:#111}',
    'html.dark-mode #axuNt .axu-nt__ok:hover{background:#fff}'
  ].join('');

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    try {
      var s = document.createElement('style');
      s.id = STYLE_ID;
      s.appendChild(document.createTextNode(CSS));
      (document.head || document.documentElement).appendChild(s);
    } catch (e) {}
  }

  // 锁滚动：用类名驱动（脚本在 <head> 执行时 <body> 尚未存在，类名方案同样生效）
  function lockPage() {
    try { document.documentElement.classList.add(LOCK_CLASS); } catch (e) {}
  }

  function unlockPage() {
    try { document.documentElement.classList.remove(LOCK_CLASS); } catch (e) {}
  }

  // 纯文本 → 节点（自动把 http(s) 链接变成可点链接，避免任何 innerHTML 拼接）
  function fillBody(el, text) {
    el.textContent = '';
    var re = /https?:\/\/[^\s]+/g;
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      var a = document.createElement('a');
      a.className = 'axu-nt__link';
      a.textContent = m[0];
      try {
        a.href = m[0];
        a.target = '_blank';
        a.rel = 'noopener noreferrer nofollow';
      } catch (e) { /* 非法 URL 时退化为纯文本 */ }
      el.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  function build() {
    var el = document.createElement('div');
    el.id = ROOT_ID;
    el.className = 'axu-nt axu-nt--boot';

    var veil = document.createElement('div');
    veil.className = 'axu-nt__veil';
    el.appendChild(veil);

    var hint = document.createElement('div');
    hint.className = 'axu-nt__hint';
    hint.textContent = '载入中…';
    el.appendChild(hint);
    hintEl = hint;

    var box = document.createElement('div');
    box.className = 'axu-nt__card';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', '网站公告');

    var head = document.createElement('div');
    head.className = 'axu-nt__head';
    var tag = document.createElement('span');
    tag.className = 'axu-nt__tag';
    tag.textContent = '网站公告';
    var t = document.createElement('h2');
    t.className = 'axu-nt__title';
    head.appendChild(tag);
    head.appendChild(t);
    titleEl = t;

    var body = document.createElement('div');
    body.className = 'axu-nt__body';
    bodyEl = body;

    var foot = document.createElement('div');
    foot.className = 'axu-nt__foot';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'axu-nt__ok';
    btn.textContent = '我已知晓，进入网站';
    btn.addEventListener('click', onClose);
    foot.appendChild(btn);
    okBtn = btn;

    box.appendChild(head);
    box.appendChild(body);
    box.appendChild(foot);
    el.appendChild(box);
    card = box;

    // 挂到 <html> 上，保证在 <head> 阶段执行也能立即生效
    (document.documentElement || document.body).appendChild(el);
    lockPage();
    return el;
  }

  function ensureRoot() {
    if (root && root.parentNode) return root;
    injectStyle();
    root = build();
    return root;
  }

  function showNotice(n) {
    ensureRoot();
    currentVersion = n.version;
    titleEl.textContent = n.title || '';
    if (n.title) titleEl.style.display = '';
    else titleEl.style.display = 'none';
    fillBody(bodyEl, n.body || '');
    if (hintEl) hintEl.style.display = 'none';
    root.className = 'axu-nt axu-nt--ready'; // 进入实际展示态才叠加全屏模糊，避免等待阶段卡顿
    try { okBtn.focus({ preventScroll: true }); } catch (e) {}
  }

  function teardown() {
    if (waitTimer) { window.clearTimeout(waitTimer); waitTimer = null; }
    unlockPage();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
  }

  // 用户点击关闭：记录版本后放行
  function onClose() {
    try { markSeen(currentVersion); } catch (e) {}
    teardown();
  }

  function request(cb) {
    try {
      var xhr = new window.XMLHttpRequest();
      xhr.open('GET', API, true);
      xhr.timeout = WAIT_MS - 1000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if (xhr.status !== 200) { cb(null); return; }
        var text = String(xhr.responseText || '').replace(/^\uFEFF/, '').trim();
        if (!text || text.charAt(0) !== '{') { cb(null); return; }
        var d;
        try { d = JSON.parse(text); } catch (e) { cb(null); return; }
        cb(d && typeof d === 'object' ? d : null);
      };
      xhr.ontimeout = function () { cb(null); };
      xhr.onerror = function () { cb(null); };
      xhr.send();
    } catch (e) {
      cb(null);
    }
  }

  // 后台静默校验：不铺遮罩、不锁滚动，仅在确实存在"未确认的新版本"时才提示。
  // 同一会话内按 REV_MIN_MS 节流，避免每次翻页都打接口。
  function silentRevalidate(seen) {
    if (Date.now() - lastRev() < REV_MIN_MS) return;
    markRev();
    request(function (n) {
      try {
        if (!n) return; // 请求失败/超时：保留本地缓存，静默放弃本次校验
        if (n.enabled !== true) {
          // 管理员已关闭公告：清掉本地缓存，并收起可能正展示的缓存内容
          clearCache();
          teardown();
          return;
        }
        var title = String(n.title || '');
        var body = String(n.body || '');
        if (title === '' && body === '') {
          clearCache();
          teardown();
          return;
        }
        var nv = String(n.version || '');
        var c = readCache();
        if (c && String(c.v) === nv) return;    // 与本地缓存一致，无事可做
        writeCache(nv, title, body);            // 先更新缓存
        if (seen && nv === String(seen)) return; // 该版本用户已确认过：只更新缓存，不再打扰
        showNotice({ version: nv, title: title, body: body });
      } catch (e) {}
    });
  }

  function boot() {
    var seen = seenVersion();
    var cache = readCache();

    // 命中本地缓存：立即按缓存裁定，完全不铺遮罩、不锁滚动 → 页面可马上正常滑动。
    if (cache && String(cache.v || '') !== '') {
      if (String(cache.v) !== String(seen)) {
        // 该版本尚未确认过：用缓存秒开公告（零接口等待）
        try {
          showNotice({ version: cache.v, title: cache.t || '', body: cache.b || '' });
        } catch (e) {}
      }
      silentRevalidate(seen);
      return;
    }

    // 首次访问（无缓存）：沿用「先遮住、等接口裁定」，避免正文闪现；
    // 拿到结果后写入本地缓存，之后各端访问即可秒开。
    if (!seen) {
      try { ensureRoot(); } catch (e) { teardown(); return; }
      waitTimer = window.setTimeout(function () {
        // 接口迟迟不返回：放行，绝不锁死访客
        if (root && root.className.indexOf('axu-nt--boot') > -1) teardown();
      }, WAIT_MS);
    }

    request(function (n) {
      try {
        if (!n) { teardown(); return; } // 请求失败/超时：放行，不动缓存
        if (n.enabled !== true) { clearCache(); teardown(); return; }
        var title = String(n.title || '');
        var body = String(n.body || '');
        if (title === '' && body === '') { clearCache(); teardown(); return; }
        var nv = String(n.version || '');
        writeCache(nv, title, body);
        markRev();
        if (seen && nv === String(seen)) { teardown(); return; }
        if (waitTimer) { window.clearTimeout(waitTimer); waitTimer = null; }
        showNotice({ version: nv, title: title, body: body });
      } catch (e) {
        teardown();
      }
    });
  }

  // 公告展示期间把键盘焦点锁在公告内，避免用 Tab 绕到背后页面
  document.addEventListener('focusin', function (e) {
    if (!root || !root.parentNode) return;
    if (root.className.indexOf('axu-nt--boot') > -1) return;
    if (root.contains(e.target)) return;
    try { okBtn.focus({ preventScroll: true }); } catch (err) {}
  }, true);

  // <head> 阶段即可创建遮罩（挂在 documentElement 上），样式随 CSS 一起就绪
  boot();

  // 供后台/调试使用
  window.AxuNotice = {
    version: seenVersion,
    // 清空永久已读记录，让公告重新出现一次（排查/后台预览用）
    reopen: function () { forgetSeen(); boot(); },
    dismiss: function () { teardown(); }
  };
})(window, document);
