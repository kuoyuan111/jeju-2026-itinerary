const VERSION = 'v2.20';
const CACHE_NAME = 'macao-2027-' + VERSION;
const DOC_KEY = new URL('./', self.location.href).href;
const ASSETS = ['manifest.webmanifest', 'icon.svg'].map(path => new URL(path, DOC_KEY).href);

async function installRelease() {
  // Keep the previous worker and its complete cache if any download fails.
  const response = await fetch(DOC_KEY, { cache: 'reload' });
  if (!response.ok || response.redirected) throw new Error('Missing itinerary');
  const html = await response.clone().text();
  if (!html.includes('<strong>' + VERSION + '</strong>') || !html.trimEnd().endsWith('</html>')) {
    throw new Error('Incomplete or mismatched itinerary');
  }
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
  await cache.put(DOC_KEY, response);
  await self.skipWaiting();
}

self.addEventListener('install', event => event.waitUntil(installRelease()));

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('macao-2027-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = url.hash = '';
  const key = url.href;
  const cached = path => caches.match(path, { cacheName: CACHE_NAME });
  if (request.mode === 'navigate' && (key === DOC_KEY || key === DOC_KEY + 'index.html')) {
    // Only a verified install can replace this release's offline document.
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) return response;
        return await cached(DOC_KEY) || response;
      } catch {
        return await cached(DOC_KEY) || Response.error();
      }
    })());
  } else if (ASSETS.includes(key)) {
    event.respondWith(cached(key).then(hit => hit || fetch(request)));
  }
});
