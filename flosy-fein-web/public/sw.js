const CACHE_NAME = 'vanta-v4';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // عدم تخزين طلبات الـ API أو ملف version.json أو صفحات HTML لضمان وصول التحديثات فوراً
  if (
    event.request.url.includes('/api/') ||
    event.request.url.includes('/version.json') ||
    event.request.mode === 'navigate'
  ) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request)));
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
