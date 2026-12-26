// Browser and service worker share the exact same, path-scoped cache identity.
export function cacheKey(directory, revision = '') {
  return 'family-guide-cache|' + new URL(directory).pathname + '|' + revision;
}
export function offlineFiles() {
  return ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
}

export function runWorker({ revision, files, previousPrefix, portal }) {
  const directory = new URL('./', self.location.href).href;
  const prefix = cacheKey(directory);
  const name = cacheKey(directory, revision);
  const urls = new Map(files.map(([file, digest]) => [new URL(file, directory).href, digest]));

  async function download(url, digest) {
    const address = new URL(url);
    address.searchParams.set('release', revision);
    const response = await fetch(address, { cache: 'reload', redirect: 'error', credentials: 'same-origin' });
    if (!response.ok || response.status !== 200 || response.redirected) throw Error('Missing release file');
    const bytes = await response.clone().arrayBuffer();
    const sum = await crypto.subtle.digest('SHA-256', bytes);
    const actual = Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('');
    if (actual !== digest) throw Error('The release is not fully available');
    return [url, response];
  }
  async function install() {
    // Wait for the whole set and check every byte before touching the cache.
    const responses = await Promise.all(Array.from(urls, ([url, digest]) => download(url, digest)));
    const existing = await caches.has(name);
    const cache = await caches.open(name);
    try {
      // Store the document last so a partial set never looks ready.
      for (const [url, response] of responses.reverse()) await cache.put(url, response);
    } catch (error) {
      if (!existing) await caches.delete(name);
      throw error;
    }
  }
  self.addEventListener('install', (event) => event.waitUntil(install().then(() => self.skipWaiting())));
  self.addEventListener('activate', (event) =>
    event.waitUntil(
      (async () => {
        const keys = await caches.keys();
        for (const key of keys) {
          if (key === name) continue;
          if (key.startsWith(prefix)) await caches.delete(key);
          else if (
            previousPrefix &&
            key.startsWith(previousPrefix) &&
            (await caches.match(directory, { cacheName: key }))
          )
            await caches.delete(key);
        }
        await self.clients.claim();
      })()
    )
  );
  self.addEventListener('message', (event) => {
    if (event.data?.type !== 'repair' || event.data.revision !== revision || !event.ports[0]) return;
    const reply = event.ports[0];
    event.waitUntil(
      install().then(
        () => reply.postMessage(true),
        () => reply.postMessage(false)
      )
    );
  });
  self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (portal && url.searchParams.has('share')) return;
    url.search = url.hash = '';
    const key = url.href;
    const cached = (path) => caches.match(path, { cacheName: name });
    if (request.mode === 'navigate' && (key === directory || key === directory + 'index.html')) {
      event.respondWith(
        (async () => {
          try {
            const response = await fetch(request);
            if (response.ok) return response;
            return (await cached(directory)) || response;
          } catch {
            return (await cached(directory)) || Response.error();
          }
        })()
      );
    } else if (key !== directory && urls.has(key)) {
      event.respondWith(cached(key).then((hit) => hit || fetch(request)));
    }
  });
}

export async function startOffline(notify, count) {
  const label = document.getElementById('offline-status'),
    control = document.getElementById('offline-check');
  if (!label || !control) return;
  const worker = navigator.serviceWorker;
  const meta = document.querySelector('meta[name="travel-release"]');
  control.onclick = () => notify(label.textContent);
  if (location.protocol === 'file:' || document.body.dataset.shared || !meta) {
    label.textContent = '本機檔案';
    return;
  }
  if (
    !worker ||
    !window.isSecureContext ||
    location.hostname.endsWith('.chatgpt.site') ||
    !('caches' in window)
  ) {
    label.textContent = '此環境無法離線重開';
    return;
  }
  const directory = new URL('./', location.href).href;
  const workerURL = new URL('./sw.js', directory).href;
  const cacheName = cacheKey(directory, meta.content);
  const fallback = '尚未確認離線版，請連網重整';
  let sequence = 0;
  async function refresh(manual = false) {
    const ticket = ++sequence;
    let status = fallback;
    try {
      const hits = await Promise.all(
        ['./', ...offlineFiles()].map((path) => caches.match(new URL(path, directory), { cacheName }))
      );
      if (worker.controller?.scriptURL === workerURL && hits.every((hit) => hit?.ok)) {
        status = navigator.onLine ? '✓ 行程與圖卡可離線' : '離線中 · 行程與圖卡可用';
        if (manual === true) {
          const html = await hits[0].text();
          const images = (html.match(/<img\s+data-card="[^"]+"/g) || []).length;
          if ((count && images !== count) || !html.trimEnd().endsWith('</html>'))
            status = '圖冊不完整，請連網更新';
          else
            notify('離線版已確認 · 行程、' + (count ? count + ' 張圖卡' : '每日圖冊') + '、圖示與應用程式資訊');
        }
      }
    } catch {
      status = fallback;
    }
    if (ticket === sequence) {
      label.textContent = status;
      if (manual === true && status === fallback) notify(fallback);
    }
  }
  control.onclick = () => refresh(true);
  label.textContent = '準備離線行程中…';
  worker.addEventListener('controllerchange', refresh);
  for (const event of ['online', 'offline', 'pageshow']) window.addEventListener(event, refresh);
  try {
    const registration = await worker.register(workerURL, { updateViaCache: 'none' });
    registration.installing?.addEventListener('statechange', refresh);
    // A bookmarked child may be the first visit. Make its selector available offline, too.
    if (navigator.onLine) {
      worker.register(new URL('../sw.js', directory), { updateViaCache: 'none' }).catch(() => {});
    }
  } catch {}
  await refresh();
}
