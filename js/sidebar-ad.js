/* 网站右侧广告位渲染
 * 从 /api/ad.php?action=get 读取广告列表（公共接口，返回 { ads: [...] }）。
 * - 有广告：在右侧一个堆叠容器内依次渲染多个图片/文字广告
 * - 无广告：不创建任何节点，页面表现与未开启广告时完全一致
 * 广告位仅保留「广告」字样标识，避免与内容混淆。
 */
(function () {
  'use strict';
  var API = '/api/ad.php?action=get';

  function openLink(url, ev) {
    if (!url) return;
    if (ev) ev.preventDefault();
    window.open(url, '_blank', 'noopener');
  }

  function buildDOM(ad) {
    var wrap = document.createElement('div');
    wrap.className = 'axu-ad-slot';
    var label = document.createElement('div');
    label.className = 'axu-ad-label';
    label.textContent = '广告';
    var box = document.createElement('div');
    box.className = 'axu-ad-box' + (ad.type === 'text' ? ' axu-ad-box--text' : '');
    box.setAttribute('role', 'link');
    box.setAttribute('tabindex', '0');
    box.setAttribute('aria-label', ad.type === 'text' ? (ad.text || '广告') : '图片广告');
    if (ad.link) {
      box.addEventListener('click', function (e) { openLink(ad.link, e); });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLink(ad.link, e); }
      });
    }
    if (ad.type === 'image' && ad.image) {
      var img = document.createElement('img');
      img.className = 'axu-ad-img';
      img.src = ad.image;
      img.alt = '广告';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      box.appendChild(img);
    } else if (ad.text) {
      var sp = document.createElement('span');
      sp.className = 'axu-ad-text';
      sp.textContent = ad.text;
      box.appendChild(sp);
    } else {
      return null; // 无可展示内容
    }
    wrap.appendChild(label);
    wrap.appendChild(box);
    return wrap;
  }

  function closeSlot() {
    var old = document.querySelector('.axu-ad-stack');
    if (old) old.parentNode && old.parentNode.removeChild(old);
  }

  function render() {
    closeSlot();
    fetch(API, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (text) {
        var s = text.replace(/^\uFEFF/, '').trim();
        if (!s || s.charAt(0) === '<') return; // 服务异常/空响应：不显示
        var data = JSON.parse(s);
        var list = Array.isArray(data && data.ads) ? data.ads : [];
        list = list.filter(function (a) {
          return (a && a.type === 'image' && a.image) || (a && a.type === 'text' && a.text);
        });
        if (!list.length) return; // 无广告：不渲染
        var stack = document.createElement('div');
        stack.className = 'axu-ad-stack';
        list.forEach(function (a) {
          var node = buildDOM(a);
          if (node) stack.appendChild(node);
        });
        if (stack.children.length) document.body.appendChild(stack);
      })
      .catch(function () { /* 静默失败，不打扰用户 */ });
  }

  // 页面加载后渲染；网络异常时每 60s 重试一次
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