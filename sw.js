// Aureon v14.0.0 — HTML principal servido pelo cache da própria versão; módulos versionados no precache.
// recuperacao.html mantém tratamento independente.
const CACHE_PREFIX = 'aureon-';
const CACHE = 'aureon-v14.0.0-etapa4-backup';
const REQUIRED = [
  './index.html',
  './js/core/utils.js',
  './js/storage/copy-choice.js',
  './js/storage/journal.js',
  './js/storage/backup.js',
  './js/finance/card-dates.js',
  './js/finance/recurring-rules.js',
  './js/finance/recurring-projection.js',
  './js/finance/budget-rules.js',
  './js/finance/budget-spending.js',
  './js/finance/budget-month-view.js',
  './js/finance/month-projection.js',
  './js/finance/category-rules.js',
  './js/finance/sum-paid.js',
  './js/finance/entry-state.js',
  './js/finance/period-compare.js',
  './js/finance/purchase-rules.js',
  './js/finance/card-payments.js',
  './js/finance/card-balance.js',
  './js/finance/card-bills.js',
  './js/finance/cashflow-rules.js',
  './js/finance/invoice-state.js',
  './js/finance/account-balance.js',
  './js/finance/goal-rules.js',
  './js/finance/movement-filters.js',
  './js/finance/import-rules.js',
  './js/finance/net-worth-rules.js'
];
const ASSETS = [
  ...REQUIRED,
  './recuperacao.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache => {
        // A instalação só é concluída se a página e todos os módulos de runtime
        // estiverem disponíveis. Isso evita ativar um SW que deixe o app
        // permanentemente em "Iniciando..." quando aberto sem rede.
        // "reload" evita preencher o precache com respostas antigas do HTTP cache.
        const requiredRequests = REQUIRED.map(path =>
          new Request(new URL(path, self.registration.scope), { cache: 'reload' })
        );
        await cache.addAll(requiredRequests);
        // Recursos auxiliares podem falhar sem comprometer a inicialização offline.
        await Promise.allSettled(ASSETS.filter(a => !REQUIRED.includes(a)).map(a => cache.add(a)));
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

  // O HTML principal é imutável dentro do cache desta versão.
  // Nunca atualizar o index.html desta versão a partir da rede: isso poderia
  // misturar HTML novo com módulos antigos após uma atualização incompleta.
  if (isHtmlNav && !isRecovery) {
    event.respondWith(
      caches.open(CACHE)
        .then(cache => cache.match('./index.html'))
        .then(cached => cached || fetch(request))
    );
    return;
  }

  if (isHtmlNav) {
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
