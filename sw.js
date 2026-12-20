// Aureon v12.7.6 — rede primeiro para index.html (com retorno offline) e cache isolado.
const CACHE_PREFIX = 'aureon-';
const CACHE = 'aureon-v12.7.7';
const ASSETS = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache => {
        await cache.add('./index.html');
        await Promise.allSettled(ASSETS.filter(a => a !== './index.html').map(a => cache.add(a)));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('network-timeout')), timeoutMs);
    fetch(request).then(res => {
      clearTimeout(timer);
      resolve(res);
    }).catch(err => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);
  if (requestUrl.origin !== scopeUrl.origin || !requestUrl.pathname.startsWith(scopeUrl.pathname)) return;

  const isHtmlNav = request.mode === 'navigate' || requestUrl.pathname.endsWith('/index.html');

  if (isHtmlNav) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetchWithTimeout(request, 4000);
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put('./index.html', response.clone());
          return response;
        }
        const cached = await cache.match('./index.html');
        return cached || response;
      } catch {
        const cached = await cache.match('./index.html') || await cache.match(request);
        if (cached) return cached;
        return new Response('Recurso indisponível offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== 'opaque') {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response('Recurso indisponível offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
