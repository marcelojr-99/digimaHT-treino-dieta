// Treino & Dieta — Service Worker (100% offline)
const CACHE_NAME = 'treino-dieta-v5';
const ASSETS = [
  './',
  'index.html',
  'app.js',
  'i18n.js',
  'style.css',
  'manifest.json',
  'vendor/chart.umd.min.js',   // gráficos
  'vendor/jspdf.umd.min.js',   // geração de PDF offline
];
// Opcionais: entram no cache se existirem (não quebram a instalação)
const OPTIONAL_ASSETS = [
  'icons/icon-72.png', 'icons/icon-96.png', 'icons/icon-128.png', 'icons/icon-144.png',
  'icons/icon-152.png', 'icons/icon-192.png', 'icons/icon-384.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
    await Promise.all(OPTIONAL_ASSETS.map(u => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Recursos de outros sites (vídeos, GIFs por URL) seguem direto para a rede:
  // offline, o app mostra um aviso no lugar do GIF.
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache  = await caches.open(CACHE_NAME);
    // ignoreSearch: style.css?v=5 casa com style.css no cache
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res && res.ok && res.type === 'basic') {
        const key = req.mode === 'navigate'
          ? new URL('index.html', self.registration.scope).href
          : url.origin + url.pathname;   // sem ?v=…
        cache.put(key, res.clone()).catch(() => {});
      }
      return res;
    });
    if (cached) {
      e.waitUntil(network.catch(() => {}));   // stale-while-revalidate
      return cached;
    }
    try {
      return await network;
    } catch {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
