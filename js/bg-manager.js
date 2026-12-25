/* 背景壁纸引擎：应用 / 清除 / Bing每日 / 本地图压缩 / 外链URL 校验
 * 不写设置存储，只做纯操作并对外暴露 window.axuBg，由 settings.js 持有 store.bg 并调用本模块
 */
(function (window, document) {
  if (window.__axuBgInited) return;
  window.__axuBgInited = true;

  var BING_CACHE_KEY = 'axu_bg_bing';   // {date,url,title} 当日缓存，减少请求
  var BING_POOL_KEY = 'axu_bg_bing_pool'; // {date,list:[...]} 当日候选池，供"换一张"
  var BASE = (document.baseURI || '').replace(/[^/]*$/, ''); // 页面目录前缀
  var API = 'api/bing-image.php';

  function getLS(k, d) {
    try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }
    catch (e) { return d; }
  }
  function setLS(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function today() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  // 图片URL可能含引号/反斜杠，转义后放入 CSS url("...")
  function cssEscape(u) {
    return String(u).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  // 背景层：真实固定 div（替代原先 html::before 伪元素。
  // 根元素伪元素 + position:fixed 在移动端（尤其 iOS Safari）会把尺寸算成 auto、
  // 不铺满视口导致壁纸不显示；改用真实元素 position:fixed 在移动端可靠铺满。
  var LAYER_ID = 'axu-bg-layer';
  function ensureLayer() {
    var el = document.getElementById(LAYER_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = LAYER_ID;
      el.className = 'axu-bg-layer';
      if (document.body) document.body.insertBefore(el, document.body.firstChild);
      else document.documentElement.appendChild(el);
    }
    return el;
  }

  // 站点存在一个全屏 fixed 的装饰粒子画布 #bgCanvas（js/ribbons.js）。
  // 它 z-index:0、铺满视口、背景不透明（浅色 whitesmoke / 深色 #2e3234），
  // 会把 z-index:-1 的壁纸层整个盖住，导致 Bing/自定义壁纸永远看不到。
  // 因此启用壁纸时把画布背景置为透明让壁纸透出（粒子仍在上方飞舞），关闭壁纸时恢复原背景。
  // 用 inline !important 以同时压过 dark-mode.css 里 #bgCanvas 的 #2e3234 !important。
  var bgCanvasOrig = null;
  function bgLayerOn() {
    var l = document.getElementById(LAYER_ID);
    return !!(l && l.classList.contains('axu-on'));
  }
  function syncBgCanvas(on) {
    var cv = document.getElementById('bgCanvas');
    if (!cv) return;
    if (on) {
      if (bgCanvasOrig === null) bgCanvasOrig = cv.style.backgroundColor || '';
      cv.style.setProperty('background-color', 'transparent', 'important');
    } else if (bgCanvasOrig !== null) {
      cv.style.setProperty('background-color', bgCanvasOrig, 'important');
      bgCanvasOrig = null;
    }
  }

  // 应用或清除背景：cfg = {mode:'none'|'bing'|'custom', url:'', title:'', dim:0-60, blur:0-12}
  //
  // 压暗/模糊改由 CSS 变量驱动（.axu-bg-layer 的 ::after 做压暗，.axu-blur 做模糊）：
  //  - dim 未设置（null/undefined）时必须 **removeProperty** 而不是写 0 —— 否则内联变量会盖过
  //    CSS 里 `html.dark-mode .axu-bg-layer.axu-on{--axu-bg-dim:.55}` 的深色默认压暗，
  //    深色用户会突然发现壁纸变亮、正文看不清。
  //  - blur 为 0 时同样移除变量并摘掉 .axu-blur（filter 会创建新的包含块，能不加就不加）。
  function apply(cfg) {
    var html = document.documentElement;
    var url = (cfg && cfg.mode && cfg.mode !== 'none' && cfg.url) ? cfg.url : '';
    var layer = ensureLayer();
    if (url) {
      layer.style.backgroundImage = 'url("' + cssEscape(url) + '")';
      layer.classList.add('axu-on');
      if (cfg.dim === null || cfg.dim === undefined || cfg.dim === '') {
        layer.style.removeProperty('--axu-bg-dim');
      } else {
        var dim = Math.max(0, Math.min(60, parseInt(cfg.dim, 10) || 0));
        layer.style.setProperty('--axu-bg-dim', (dim / 100).toFixed(2));
      }
      var blur = Math.max(0, Math.min(12, parseInt(cfg.blur, 10) || 0));
      if (blur > 0) {
        layer.style.setProperty('--axu-bg-blur', blur + 'px');
        layer.classList.add('axu-blur');
      } else {
        layer.style.removeProperty('--axu-bg-blur');
        layer.classList.remove('axu-blur');
      }
    } else {
      layer.style.backgroundImage = '';
      layer.style.removeProperty('--axu-bg-dim');
      layer.style.removeProperty('--axu-bg-blur');
      layer.classList.remove('axu-blur');
      layer.classList.remove('axu-on');
    }
    // 保留 html.axu-bg 类便于排查/其他选择器复用；背景本体位于 .axu-bg-layer
    if (url) html.classList.add('axu-bg');
    else html.classList.remove('axu-bg');
    // 避免全屏粒子画布 #bgCanvas 用不透明背景盖住壁纸
    syncBgCanvas(url);
  }

  // 拉取 Bing 每日图：先查当日缓存，再走同源代理 api/bing-image.php
  function fetchBing(cb) {
    var cache = getLS(BING_CACHE_KEY, null);
    if (cache && cache.date === today() && cache.url) { cb && cb(cache); return; }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', BASE + API, true);
    xhr.timeout = 8000;
    xhr.onload = function () {
      var d = null;
      try { d = JSON.parse(xhr.responseText); } catch (e) {}
      if (d && d.url) {
        var c = { date: today(), url: d.url, title: d.copyright || '' };
        setLS(BING_CACHE_KEY, c);
        cb && cb(c);
      } else { cb && cb(null); }
    };
    xhr.onerror = function () { cb && cb(null); };
    xhr.ontimeout = function () { cb && cb(null); };
    xhr.send();
  }

  // 拉取 Bing 候选池（最近 n 张，n≤8），供"换一张"使用；命中当日缓存则直接用
  function fetchCandidates(n, cb) {
    n = n || 8;
    var cache = getLS(BING_POOL_KEY, null);
    if (cache && cache.date === today() && Array.isArray(cache.list) && cache.list.length) {
      cb && cb(cache.list);
      return;
    }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', BASE + API + '?n=' + n, true);
    xhr.timeout = 8000;
    xhr.onload = function () {
      var d = null;
      try { d = JSON.parse(xhr.responseText); } catch (e) {}
      if (d && Array.isArray(d.list) && d.list.length) {
        setLS(BING_POOL_KEY, { date: today(), list: d.list });
        cb && cb(d.list);
      } else { cb && cb(null); }
    };
    xhr.onerror = function () { cb && cb(null); };
    xhr.ontimeout = function () { cb && cb(null); };
    xhr.send();
  }

  // 换一张：从候选池里取一张与当前不同的 Bing 图
  function nextBing(currentUrl, cb) {
    function use(list) {
      if (!list || !list.length) { cb && cb(null); return; }
      var toTry = list;
      if (currentUrl) toTry = list.filter(function (it) { return it.url !== currentUrl; });
      if (!toTry.length) toTry = list;          // 全相同则退回全池
      var pick = toTry[Math.floor(Math.random() * toTry.length)];
      cb && cb(pick);
    }
    var cache = getLS(BING_POOL_KEY, null);
    if (cache && cache.date === today() && Array.isArray(cache.list) && cache.list.length) {
      use(cache.list);
    } else {
      fetchCandidates(8, function (list) { use(list); });
    }
  }

  // 本地图片压缩：canvas 保宽 ≤1600，JPEG 0.8，输出 dataURL
  function importLocal(file, cb) {
    if (!file) { cb && cb(null); return; }
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var MAX = 1600;
        var scale = Math.min(1, MAX / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        cb && cb(cv.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { cb && cb(null); };
      img.src = ev.target.result;
    };
    reader.onerror = function () { cb && cb(null); };
    reader.readAsDataURL(file);
  }

  function validUrl(u) { return typeof u === 'string' && /^https?:\/\//i.test(u); }
  function isDataUrl(u) { return typeof u === 'string' && u.indexOf('data:') === 0; }

  // 返回任意已知的 Bing 图（含过期缓存），用于点击时先即时套用、后台再刷新，避免"点了半天没变化"
  function anyBingUrl() {
    var c = getLS(BING_CACHE_KEY, null);
    return (c && c.url) ? c.url : '';
  }

  window.axuBg = {
    apply: apply,
    fetchBing: fetchBing,
    fetchCandidates: fetchCandidates,
    nextBing: nextBing,
    anyBingUrl: anyBingUrl,
    importLocal: importLocal,
    validUrl: validUrl,
    isDataUrl: isDataUrl,
    syncBgCanvas: syncBgCanvas,
    bgLayerOn: bgLayerOn
  };

  // 兜底：apply 可能早于 #bgCanvas（ribbons.js 粒子画布）创建，DOM 就绪后再同步一次防遮挡
  var bgReady = false;
  function bgSyncOnce() {
    if (bgReady) return;
    bgReady = true;
    syncBgCanvas(bgLayerOn());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bgSyncOnce);
  else bgSyncOnce();
})(window, document);