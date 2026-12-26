// Aureon v13.6.1 — HTML principal servido pelo cache da própria versão para evitar misturar versões.
// recuperacao.html mantém tratamento independente.
const CACHE_PREFIX = 'aureon-';
const CACHE = 'aureon-v13.6.1';
const ASSETS = ['./index.html', './recuperacao.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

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

  const isRecovery = requestUrl.pathname.endsWith('/recuperacao.html');
  const isHtmlNav = request.mode === 'navigate' || requestUrl.pathname.endsWith('/index.html') || isRecovery;
  const htmlKey = isRecovery ? './recuperacao.html' : './index.html';

  if (isHtmlNav && !isRecovery) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./index.html');
      return cached || fetch(request);
    })());
    return;
  }

  if (isRecovery) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetchWithTimeout(request, 4000);
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(htmlKey, response.clone());
          return response;
        }
        const cached = await cache.match(htmlKey);
        return cached || response;
      } catch {
        const cached = await cache.match(htmlKey) || await cache.match(request);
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
