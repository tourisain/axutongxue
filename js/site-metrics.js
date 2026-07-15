(function () {
  if (window.__axuMetricsStarted) return;
  window.__axuMetricsStarted = true;

  // ===== 配置 =====
  var COLLECT_URL = "/api/collect.php";
  var QUEUE_FLUSH_INTERVAL = 30000; // 30 秒定时 flush
  var QUEUE_MAX_SIZE = 10;          // 队列满 10 条立即 flush
  var SCROLL_DEPTH_MARKS = [25, 50, 75, 100];

  // ===== 自建后端上报队列 =====
  var eventQueue = [];
  var flushTimer = 0;
  var pageEnterTime = Date.now();
  var maxScrollDepth = 0;
  var reportedDepths = {};
  var perfCollected = false;
  var engagementReported = false;

  function ready(callback) {
    if (document.readyState === "interactive" || document.readyState === "complete") {
      callback();
      return;
    }
    document.addEventListener("DOMContentLoaded", callback, { once: true });
  }

  // ===== 设备类型检测 =====
  function detectDevice() {
    var ua = navigator.userAgent;
    if (/Mobile|Android|iPhone|iPod/.test(ua)) return "mobile";
    if (/iPad|Tablet|Silk/.test(ua)) return "tablet";
    return "desktop";
  }

  // ===== 事件上报 =====
  function enqueue(type, data) {
    var event = {
      type: type,
      path: location.pathname + location.search,
      ref: document.referrer,
      dev: detectDevice(),
      lang: (navigator.language || "").slice(0, 10),
      ts: Date.now(),
      data: data || {}
    };
    eventQueue.push(event);
    if (eventQueue.length >= QUEUE_MAX_SIZE) {
      flush();
    }
  }

  function flush() {
    if (eventQueue.length === 0) return;
    var batch = eventQueue.splice(0, eventQueue.length);
    var payload = JSON.stringify({ events: batch });
    // sendBeacon 优先（页面卸载时不丢数据）
    if (navigator.sendBeacon) {
      try {
        var blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon(COLLECT_URL, blob)) return;
      } catch (e) {}
    }
    // fetch 回退
    try {
      fetch(COLLECT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
        credentials: "omit"
      }).catch(function () {});
    } catch (e) {}
  }

  function startFlushTimer() {
    if (flushTimer) clearInterval(flushTimer);
    flushTimer = setInterval(flush, QUEUE_FLUSH_INTERVAL);
  }

  // ===== 页面浏览上报 =====
  function trackPageview() {
    enqueue("pageview");
  }

  // ===== 搜索关键词追踪 =====
  function trackSearch() {
    // URL ?q= 参数
    var params = new URLSearchParams(location.search);
    var q = params.get("q") || params.get("keyword") || params.get("search");
    if (q) {
      enqueue("search", { q: q });
      return;
    }
    // 搜索框 input（事件委托）
    document.addEventListener("submit", function (e) {
      var form = e.target;
      if (!form || form.tagName !== "FORM") return;
      var input = form.querySelector('input[name="q"], input[name="keyword"], input[name="search"], input[type="search"]');
      if (input && input.value) {
        enqueue("search", { q: input.value });
      }
    }, { passive: true });
  }

  // ===== 外部链接点击追踪 =====
  function trackOutboundLinks() {
    document.addEventListener("click", function (e) {
      var link = e.target.closest ? e.target.closest("a") : null;
      if (!link || !link.href) return;
      // 只追踪外部链接（不同域名）
      if (link.hostname && link.hostname !== location.hostname) {
        enqueue("click_outbound", { url: link.href });
      }
    }, { passive: true });
  }

  // ===== 暗黑模式切换追踪 =====
  function trackDarkmodeToggle() {
    // hook 原有 changemode 函数
    var original = window.changemode;
    if (typeof original === "function") {
      window.changemode = function () {
        var result = original.apply(this, arguments);
        // 切换后检测当前模式
        var isDark = document.documentElement.classList.contains("dark-mode");
        enqueue("darkmode_toggle", { to: isDark ? "dark" : "light" });
        return result;
      };
    }
  }

  // ===== 滚动深度追踪（rAF 节流） =====
  function trackScrollDepth() {
    var ticking = false;
    function calcDepth() {
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      var docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return 100;
      return Math.min(100, Math.round((scrollTop / docHeight) * 100));
    }
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var depth = calcDepth();
        if (depth > maxScrollDepth) maxScrollDepth = depth;
        // 检查是否到达新的标记点
        for (var i = 0; i < SCROLL_DEPTH_MARKS.length; i++) {
          var mark = SCROLL_DEPTH_MARKS[i];
          if (depth >= mark && !reportedDepths[mark]) {
            reportedDepths[mark] = true;
          }
        }
        ticking = false;
      });
    }, { passive: true });
  }

  // ===== 性能指标采集（Web Vitals） =====
  function trackPerformance() {
    if (perfCollected) return;
    perfCollected = true;

    // LCP - 最大内容绘制
    if (window.PerformanceObserver) {
      try {
        var lcpObs = new PerformanceObserver(function (list) {
          var entries = list.getEntries();
          if (entries.length > 0) {
            var lcp = entries[entries.length - 1];
            window.__axuLCP = Math.round(lcp.startTime);
          }
        });
        lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
      } catch (e) {}

      // FID - 首次输入延迟
      try {
        var fidObs = new PerformanceObserver(function (list) {
          var entries = list.getEntries();
          if (entries.length > 0) {
            var fid = Math.round(entries[0].processingStart - entries[0].startTime);
            window.__axuFID = fid;
          }
        });
        fidObs.observe({ type: "first-input", buffered: true });
      } catch (e) {}
    }
  }

  // ===== 错误采集 =====
  function trackErrors() {
    window.addEventListener("error", function (e) {
      enqueue("error", {
        msg: (e.message || "").slice(0, 500),
        src: (e.filename || "").slice(0, 200),
        line: e.lineno || 0
      });
    }, { passive: true });

    window.addEventListener("unhandledrejection", function (e) {
      var msg = "";
      if (e.reason) {
        msg = (e.reason.message || String(e.reason)).slice(0, 500);
      }
      enqueue("error", { msg: "unhandledrejection: " + msg, src: "", line: 0 });
    }, { passive: true });
  }

  // ===== 页面卸载时上报停留时长和滚动深度 =====
  function trackEngagement() {
    function reportEngagement() {
      if (engagementReported) return;
      engagementReported = true;
      var duration = Date.now() - pageEnterTime;
      var perfData = {};
      if (window.__axuLCP) perfData.lcp = window.__axuLCP;
      if (window.__axuFID) perfData.fid = window.__axuFID;
      perfData.duration = duration;
      perfData.depth = maxScrollDepth;
      enqueue("performance", perfData);
      enqueue("engagement", { duration: duration, depth: maxScrollDepth });
      flush();
    }
    // 页面隐藏时上报（移动端更可靠）
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) reportEngagement();
    }, { passive: true });
    // 页面卸载时上报
    window.addEventListener("pagehide", function () {
      reportEngagement();
    }, { passive: true });
  }

  // ===== 初始化 =====
  ready(function () {
    // 自建后端上报（requestIdleCallback 延迟初始化，不阻塞首屏）
    function initTracking() {
      trackPageview();
      trackSearch();
      trackOutboundLinks();
      trackDarkmodeToggle();
      trackScrollDepth();
      trackErrors();
      trackEngagement();
      startFlushTimer();
      // 性能采集延迟到 idle
      if (window.requestIdleCallback) {
        window.requestIdleCallback(function () { trackPerformance(); }, { timeout: 3000 });
      } else {
        setTimeout(trackPerformance, 3000);
      }
    }

    if (window.requestIdleCallback) {
      window.requestIdleCallback(initTracking, { timeout: 2000 });
    } else {
      setTimeout(initTracking, 2000);
    }

    // 注册 Service Worker（PWA 离线支持）
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/js/sw.js?v=20260716000000').catch(function () {});
      });
    }
  });
})();
