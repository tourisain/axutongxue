(function () {
  if (window.__axuIdleEffectsStarted) return;

  function shouldSkipDecorativeEffects() {
    if (document.hidden) return true;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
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
      loadScript("js/ribbons.js?v=20260716000000");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
  window.addEventListener("pageshow", start);
})();
