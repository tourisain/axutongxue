(function () {
  if (window.__axuIdleEffectsStarted) return;

  function shouldSkipDecorativeEffects() {
    if (document.hidden) return true;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    // 用户在设置面板中关闭装饰动效
    if (window.axuSettings && typeof window.axuSettings.isEffectOff === "function") {
      if (window.axuSettings.isEffectOff()) return true;
    }
    // 省流/省电：浏览器开启「数据节省」时不加载持续运行的彩带画布
    if (navigator.connection && navigator.connection.saveData) return true;
    return false;
  }

  function loadScript(src) {
    if (document.querySelector('script[src*="js/ribbons.js"]')) return;
    var script = document.createElement("script");
    script.src = src;
    script.async = true;
    document.body.appendChild(script);
  }

  function schedule(callback) {
    var called = false;
    function run() {
      if (called) return;
      called = true;
      callback();
    }

    if (window.requestIdleCallback) {
      window.requestIdleCallback(run, { timeout: 1800 });
    }
    window.setTimeout(run, 1800);
  }

  function start() {
    if (window.__axuIdleEffectsStarted || shouldSkipDecorativeEffects()) return;
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", start, { once: true });
      return;
    }

    window.__axuIdleEffectsStarted = true;
    schedule(function () {
      if (shouldSkipDecorativeEffects()) return;
      loadScript("js/ribbons.js?v=20260919000000");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
  window.addEventListener("pageshow", start);

  // 供设置面板"关闭装饰动效"控制：需要恢复时重新拉取彩带
  function ensureRibbons() {
    loadScript("js/ribbons.js?v=20260919000000");
  }
  if (window.axuFx && typeof window.axuFx.register === "function") {
    window.axuFx.register("idle-ribbons", {
      start: ensureRibbons,
      stop: function () {}
    });
  }
})();
