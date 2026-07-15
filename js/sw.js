// 阿虚同学的储物间 - Service Worker
// 缓存核心页面和静态资源，支持离线访问首页
var CACHE_VERSION = 'axu-v20260716';
var CORE_CACHE = [
  '/',
  '/index.html',
  '/tools.html',
  '/scenes.html',
  '/css/style.css?v=20260716000000',
  '/css/responsive.css?v=20260716000000',
  '/js/jquery.js?v=20260716000000',
  '/js/site-metrics.js?v=20260716000000',
  '/favicon.ico',
  '/favicon-512.png',
  '/manifest.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(CORE_CACHE).catch(function () {});
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE_VERSION; })
            .map(function (key) { return caches.delete(key); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// 缓存策略：核心页面 cache-first，其他资源 network-first 降级到 cache
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);

  // 只处理 GET 请求
  if (event.request.method !== 'GET') return;

  // 不缓存 API 请求和跨域请求
  if (url.pathname.startsWith('/api/') || url.origin !== self.location.origin) return;

  // 核心资源 cache-first
  if (CORE_CACHE.indexOf(url.pathname) !== -1 || CORE_CACHE.indexOf(url.pathname + url.search) !== -1) {
    event.respondWith(
      caches.match(event.request).then(function (cached) {
        return cached || fetch(event.request).catch(function () {
          return caches.match('/index.html');
        });
      })
    );
    return;
  }

  // 其他同源资源 network-first，失败时降级到 cache
  event.respondWith(
    fetch(event.request).then(function (response) {
      // 只缓存成功的响应
      if (response.ok && response.type === 'basic') {
        var clone = response.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put(event.request, clone).catch(function () {});
        });
      }
      return response;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        return cached || caches.match('/index.html');
      });
    })
  );
});
