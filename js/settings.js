(function (window, document) {
  if (window.__axuSettingsInited) return;
  window.__axuSettingsInited = true;

  var LSK = 'axu_settings';      // {compact, hc, fontScale, linkMode}
  var LFK = 'axu_fold';          // {目录标题: 是否隐藏}（目录折叠状态始终记住）
  var FONT_MIN = -2, FONT_MAX = 2;
  var FONT_ZOOM  = { '-2': 0.85, '-1': 0.9, '0': 1, '1': 1.12, '2': 1.25 };
  var FONT_LABEL = { '-2': '特小', '-1': '小', '0': '标准', '1': '大', '2': '特大' };

  function getLS(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; }
    catch (e) { return def; }
  }
  function setLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var store = getLS(LSK, {});
  if (!store || typeof store !== 'object') store = {};

  // 已下线功能（背景 / 我的常用 / 跨设备同步 / 装饰动效 / 折叠开关）遗留的本机数据一并清掉
  var legacy = false;
  ['bg', 'effectOff', 'rememberFold'].forEach(function (k) {
    if (Object.prototype.hasOwnProperty.call(store, k)) { delete store[k]; legacy = true; }
  });
  if (legacy) setLS(LSK, store);
  try {
    localStorage.removeItem('axu_favs');
    localStorage.removeItem('axu_sync');
    localStorage.removeItem('axu_sync_meta');
  } catch (e) {}

  // ---- 全局只读接口（供动效脚本调用；装饰动效设置已移除，始终开启）----
  window.axuSettings = window.axuSettings || {};
  window.axuSettings.isEffectOff = function () { return false; };
  window.axuSettings.isCompact = function () { return !!store.compact; };
  window.axuSettings.isDark = function () { return isDarkNow(); };
  window.axuSettings.rememberFold = function () { return true; };
  window.axuSettings.getFontScale = function () { return fontStep(); };

  // ---- 装饰动效中央控制器（打开设置面板时暂停防卡顿）----
  window.axuFx = window.axuFx || {
    _ctrl: {},
    _panelPause: false,
    register: function (name, ctrl) { this._ctrl[name] = ctrl || {}; this.refresh(); },
    enabled: function () { return !this._panelPause; },
    refresh: function () {
      var on = this.enabled();
      for (var k in this._ctrl) {
        var c = this._ctrl[k];
        try { on ? (c.start && c.start()) : (c.stop && c.stop()); } catch (e) {}
      }
    },
    pauseForPanel: function (v) { this._panelPause = !!v; this.refresh(); }
  };

  function isDarkNow() {
    if (document.documentElement.classList.contains('dark-mode')) return true;
    if (typeof getModeCookie === 'function' && getModeCookie('status') === 'dark') return true;
    if (typeof getPreferredMode === 'function' && getPreferredMode() === 'dark') return true;
    return false;
  }

  // ---- 保存与生效 ----
  function save(setKey) {
    setLS(LSK, store);
    if (setKey === 'compact') applyBodyClass('compact');
    if (setKey === 'hc') applyHC();
    if (setKey === 'fontScale') applyFontScale();
  }
  function setToggle(key, on) {
    if (key === 'dark') {
      if (typeof changemode === 'function') changemode();
      syncSwitches();
      return;
    }
    store[key] = !!on;
    save(key);
    syncSwitches();
  }

  function applyBodyClass(key) {
    var body = document.body || document.documentElement;
    if (key === 'compact') body.classList.toggle('axu-compact', !!store.compact);
  }
  function applyAllBodySameClasses() { applyBodyClass('compact'); }

  // 字号：-2..2 → 0.85/0.9/1/1.12/1.25（整站 CSS 用 px，故缩放 html）
  function fontStep() {
    var s = parseInt(store.fontScale, 10);
    if (isNaN(s)) s = 0;
    return Math.max(FONT_MIN, Math.min(FONT_MAX, s));
  }
  function applyFontScale() {
    var zoom = FONT_ZOOM[String(fontStep())] || 1;
    if (zoom === 1) document.documentElement.style.zoom = '';
    else document.documentElement.style.zoom = zoom;
  }
  function setFontStep(d) {
    store.fontScale = Math.max(FONT_MIN, Math.min(FONT_MAX, fontStep() + d));
    save('fontScale');
    syncSteps();
  }

  function applyHC() {
    document.documentElement.classList.toggle('axu-hc', !!store.hc);
  }

  // 链接打开方式：new=新标签页 self=当前页（仅外部/go 链接生效）
  function setLinkMode(m) {
    store.linkMode = (m === 'self') ? 'self' : 'new';
    save('linkMode');
    syncSeg();
  }
  function linkMode() { return (store.linkMode === 'self') ? 'self' : 'new'; }
  function bindLinkMode() {
    document.addEventListener('click', function (e) {
      if (linkMode() !== 'self') return;
      var a = e.target.closest && e.target.closest('a');
      if (!a) return;
      if (a.closest && a.closest('.axu-setting')) return;
      var href = a.getAttribute('href') || '';
      var tgt = a.getAttribute('target') || '';
      var external = /^(https?:)?\/\//i.test(href) || tgt === '_blank' || /(^|\/)go\.html(\?|#|$)/i.test(href);
      if (!external) return;
      e.preventDefault();
      window.location.href = a.href;
    }, true);
  }

  // ---- 面板 DOM ----
  var root = createPanel();
  var panel = root.querySelector('.axu-setting__panel');
  var viewEl = root;

  function createPanel() {
    var el = document.createElement('div');
    el.className = 'axu-setting';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="axu-setting__backdrop" data-sclose></div>' +
      '<aside class="axu-setting__panel" role="dialog" aria-modal="true" aria-label="设置">' +
        '<div class="axu-setting__head">' +
          '<span class="axu-setting__title">设置</span>' +
          '<button type="button" class="axu-setting__close" data-sclose aria-label="关闭">×</button>' +
        '</div>' +
        '<div class="axu-setting__body">' +
          '<section class="axu-set-sec" data-sec="look">' +
            '<h4 class="axu-set-title">外观' + resetBtn('look') + '</h4>' +
            row('深色模式', 'dark', '整站切换深色，减少夜间刺激') +
            row('紧凑布局', 'compact', '缩小间距，一屏看更多') +
            row('高对比度', 'hc', '增强文字与边框对比，更清晰') +
          '</section>' +
          '<section class="axu-set-sec" data-sec="read">' +
            '<h4 class="axu-set-title">阅读' + resetBtn('read') + '</h4>' +
            '<label class="axu-row">' +
              '<span class="axu-row__txt">字号<em>缩放整站文字大小</em></span>' +
              '<span class="axu-step" id="axuFontStep" aria-label="字号">' +
                '<button type="button" class="axu-step__btn" data-step="-1" aria-label="调小字号">A−</button>' +
                '<span class="axu-step__val" id="axuFontVal">标准</span>' +
                '<button type="button" class="axu-step__btn" data-step="1" aria-label="调大字号">A+</button>' +
              '</span>' +
            '</label>' +
            '<label class="axu-row">' +
              '<span class="axu-row__txt">链接打开方式<em>外部链接在新标签页还是当前页</em></span>' +
              '<span class="axu-seg" id="axuLinkSeg" role="group" aria-label="链接打开方式">' +
                '<button type="button" class="axu-seg__btn" data-linkmode="new">新标签页</button>' +
                '<button type="button" class="axu-seg__btn" data-linkmode="self">当前页</button>' +
              '</span>' +
            '</label>' +
          '</section>' +
        '</div>' +
        '<div class="axu-setting__foot">' +
          '<button type="button" class="axu-btn axu-btn--ghost" id="axuResetAll">恢复默认</button>' +
        '</div>' +
      '</aside>';
    return el;
  }

  function row(text, key, hint) {
    return '<label class="axu-row">' +
      '<span class="axu-row__txt">' + text + '<em>' + hint + '</em></span>' +
      '<span class="axu-switch' + (store[key] ? ' axu-on' : '') + '" data-set="' + key +
        '" role="switch" aria-checked="' + (!!store[key]) + '" tabindex="0"><i></i></span>' +
      '</label>';
  }

  function resetBtn(name) {
    return '<button type="button" class="axu-set-reset" data-reset="' + name +
      '" title="恢复本节默认">恢复默认</button>';
  }

  // ---- 开关状态同步与交互 ----
  function syncSwitches() {
    panel.querySelectorAll('.axu-switch').forEach(function (sw) {
      var key = sw.getAttribute('data-set');
      var on = key === 'dark' ? isDarkNow() : !!store[key];
      sw.classList.toggle('axu-on', on);
      sw.setAttribute('aria-checked', on);
    });
    syncSteps();
    syncSeg();
  }

  function syncSteps() {
    var val = viewEl.querySelector('#axuFontVal');
    if (!val) return;
    var s = fontStep();
    val.textContent = FONT_LABEL[String(s)] || '标准';
    var i1 = viewEl.querySelector('.axu-step [data-step="-1"]');
    var i2 = viewEl.querySelector('.axu-step [data-step="1"]');
    if (i1) i1.disabled = s <= FONT_MIN;
    if (i2) i2.disabled = s >= FONT_MAX;
  }

  function syncSeg() {
    var seg = viewEl.querySelector('#axuLinkSeg');
    if (!seg) return;
    var cur = linkMode();
    seg.querySelectorAll('.axu-seg__btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-linkmode') === cur);
    });
  }

  function bindSwitch(sw) {
    function toggle() {
      var key = sw.getAttribute('data-set');
      setToggle(key, !store[key]);
    }
    sw.addEventListener('click', toggle);
    sw.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  }

  // ---- 打开 / 关闭 ----
  function panelFocusables() {
    var sel = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.prototype.filter.call(panel.querySelectorAll(sel), function (el) {
      return el.offsetParent !== null;
    });
  }
  var lastFocus = null;
  function open() {
    if (!viewEl || viewEl.isConnected === false) document.body.appendChild(viewEl);
    viewEl.classList.add('axu-open');
    viewEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('axu-settings-open');
    if (window.axuFx && window.axuFx.pauseForPanel) window.axuFx.pauseForPanel(true);
    syncSwitches();
    lastFocus = document.activeElement;
    var closeBtn = panel.querySelector('.axu-setting__close');
    if (closeBtn) closeBtn.focus();
  }
  function close() {
    if (!viewEl) return;
    viewEl.classList.remove('axu-open');
    viewEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('axu-settings-open');
    if (window.axuFx && window.axuFx.pauseForPanel) window.axuFx.pauseForPanel(false);
    persistFoldState();
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }
  function toggle() { viewEl.classList.contains('axu-open') ? close() : open(); }
  window.axuSettings.open = open;
  window.axuSettings.close = close;
  window.axuSettings.toggle = toggle;

  // ---- 目录折叠状态记忆（始终记住）----
  function collectFold() {
    var map = {};
    document.querySelectorAll('#mainmenu li > ul.menu').forEach(function (ul) {
      var parent = ul.parentElement;
      if (!parent) return;
      var a = parent.querySelector(':scope > a');
      var label = a ? (a.textContent || '').trim() : '';
      if (label) map[label] = (ul.style.display === 'none');
    });
    return map;
  }
  function persistFoldState() {
    setLS(LFK, collectFold());
  }
  function restoreFold() {
    var map = getLS(LFK, null);
    if (!map || typeof map !== 'object') return;
    document.querySelectorAll('#mainmenu li > ul.menu').forEach(function (ul) {
      var parent = ul.parentElement;
      if (!parent) return;
      var a = parent.querySelector(':scope > a');
      var label = a ? (a.textContent || '').trim() : '';
      if (label && Object.prototype.hasOwnProperty.call(map, label)) {
        ul.style.display = map[label] ? 'none' : '';
      }
    });
  }

  // ---- 恢复默认 ----
  function resetSection(name) {
    if (name === 'look') {
      delete store.compact;
      delete store.hc;
      try { if (typeof changemode === 'function' && isDarkNow()) changemode(); } catch (e) {}
      applyBodyClass('compact');
      applyHC();
    } else if (name === 'read') {
      delete store.fontScale;
      delete store.linkMode;
      applyFontScale();
    }
    setLS(LSK, store);
    syncSwitches();
  }
  function resetAll() {
    ['fontScale', 'linkMode', 'hc', 'compact'].forEach(function (k) { delete store[k]; });
    setLS(LSK, store);
    document.documentElement.classList.remove('axu-hc');
    document.documentElement.style.zoom = '';
    applyBodyClass('compact');
    try { if (typeof changemode === 'function' && isDarkNow()) changemode(); } catch (e) {}
    syncSwitches();
  }

  // ---- 面板事件 ----
  function bindPanel() {
    root.addEventListener('click', function (e) {
      var sc = e.target.closest('[data-sclose]');
      if (sc) { close(); return; }
      var rs = e.target.closest('[data-reset]');
      if (rs) { resetSection(rs.getAttribute('data-reset')); return; }
    });
    root.querySelectorAll('.axu-switch').forEach(bindSwitch);

    root.querySelectorAll('.axu-step [data-step]').forEach(function (b) {
      b.addEventListener('click', function () { setFontStep(parseInt(b.getAttribute('data-step'), 10)); });
    });
    root.querySelectorAll('.axu-seg [data-linkmode]').forEach(function (b) {
      b.addEventListener('click', function () { setLinkMode(b.getAttribute('data-linkmode')); });
    });
    var reset = viewEl.querySelector('#axuResetAll');
    if (reset) reset.addEventListener('click', function () {
      if (window.confirm('确定恢复全部设置为默认？')) resetAll();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && viewEl.classList.contains('axu-open')) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !viewEl.classList.contains('axu-open')) return;
      var f = panelFocusables();
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      var inside = viewEl.contains(document.activeElement);
      if (e.shiftKey) {
        if (!inside || document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else if (!inside || document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    }, true);
  }

  // ---- 顶部图标绑定 ----
  function bindIcon() {
    var icon = document.querySelector('.settings-icon');
    if (!icon) return;
    icon.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggle(); });
    icon.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  }

  // ---- 初始化 ----
  function init() {
    document.body.appendChild(viewEl);
    applyAllBodySameClasses();
    applyFontScale();
    applyHC();
    bindPanel();
    bindIcon();
    bindLinkMode();
    restoreFold();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
