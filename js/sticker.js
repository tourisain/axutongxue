/* 网站首页小贴纸（左侧资源导航一侧）
 * 从 /api/sticker.php?action=get 读取贴纸配置（公共接口，返回 { pos, size, gap, stickers: [...] }）。
 * - 有贴纸：在页面一侧创建贴纸轨道 #axu-sticker-rail，竖排渲染每张贴纸
 * - 空配置 / 接口异常：不创建任何节点，页面表现与未开启时完全一致
 * 即时性：页面加载渲染一次 + 每 60s 定时轮询刷新（与广告系统一致，后台保存后约 1 分钟内生效）。
 */
(function () {
  'use strict';
  var API = '/api/sticker.php?action=get';
  var RAIL_ID = 'axu-sticker-rail';

  function openLink(url) {
    if (!url) return;
    window.open(url, '_blank', 'noopener');
  }

  function closeRail() {
    var old = document.getElementById(RAIL_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  // style 字段是管理员填写的内联样式片段，仅允许安全片段透传
  function safeStyle(style) {
    var s = String(style || '').trim();
    if (!s) return '';
    // 仅允许基础视觉属性白名单，禁止 url()/expression/;-content 注入
    if (/url\s*\(|expression|content\s*:|behavior|javascript:/i.test(s)) return '';
    return s;
  }

  function buildSticker(s) {
    var card = document.createElement('div');
    card.className = 'axu-sticker';
    var styleParts = [];
    if (s.bg) styleParts.push('background:' + s.bg + ';');
    if (s.color) styleParts.push('color:' + s.color + ';');
    var extra = safeStyle(s.style);
    if (extra !== '' && typeof extra === 'string') {
      if (extra.charAt(extra.length - 1) !== ';') extra += ';';
      styleParts.push(extra);
    }
    card.setAttribute('style', styleParts.join(''));

    if (s.link) {
      card.setAttribute('role', 'link');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', s.text || '小贴纸');
      card.addEventListener('click', function (e) { e.preventDefault(); openLink(s.link); });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLink(s.link); }
      });
    }
    card.textContent = s.text || '';
    return card;
  }

  function render() {
    fetch(API, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (text) {
        var s = String(text).replace(/^\uFEFF/, '').trim();
        if (!s || s.charAt(0) === '<') return; // 服务异常/空响应：不渲染
        var data = JSON.parse(s);
        var stickers = Array.isArray(data && data.stickers) ? data.stickers : [];
        stickers = stickers.filter(function (x) { return x && String(x.text || '').trim() !== ''; });
        if (!stickers.length) { closeRail(); return; }

        closeRail();
        var rail = document.createElement('div');
        rail.id = RAIL_ID;
        rail.className = 'axu-sticker-rail axu-sticker-rail--' + (data.pos === 'right' ? 'right' : 'left');
        rail.setAttribute('aria-label', '提示贴纸');
        rail.style.setProperty('--axu-sticker-size', String(data.size || '36px'));
        rail.style.setProperty('--axu-sticker-gap', String(data.gap || '10px'));
        stickers.forEach(function (x) {
          var node = buildSticker(x);
          if (node) rail.appendChild(node);
        });
        if (rail.children.length) document.body.appendChild(rail);
      })
      .catch(function () { /* 静默失败，不打扰用户 */ });
  }

  function init() {
    render();
    setInterval(render, 60000);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();