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

  const problem = new URL('./.offline-incomplete', directory).href;
  async function matches(response, digest) {
    if (!response?.ok || response.status !== 200 || response.redirected) return false;
    const sum = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
    const actual = Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('');
    return actual === digest;
  }
  // The explicit check works without a network. Keep bad entries until a verified replacement is ready.
  async function verify() {
    if (!(await caches.has(name))) return false;
    const cache = await caches.open(name);
    for (const [url, digest] of urls) {
      if (!(await matches(await cache.match(url), digest))) {
        await cache.put(problem, new Response('incomplete'));
        return false;
      }
    }
    await cache.delete(problem);
    return true;
  }
  async function download(url, digest) {
    const address = new URL(url);
    address.searchParams.set('release', revision);
    const response = await fetch(address, { cache: 'reload', redirect: 'error', credentials: 'same-origin' });
    if (!(await matches(response.clone(), digest))) throw Error('The release is not fully available');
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
      if (existing) await cache.delete(problem);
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
    const type = event.data?.type, reply = event.ports[0];
    if (!reply || (type !== 'repair' && type !== 'verify')) return;
    if (event.data.revision !== revision) return reply.postMessage(false);
    const task = type === 'verify' ? verify() : install().then(() => true);
    event.waitUntil(task.then((ok) => reply.postMessage(ok), () => reply.postMessage(false)));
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
  const problem = new URL('./.offline-incomplete', directory);
  function request(type) {
    return new Promise((resolve) => {
      if (worker.controller?.scriptURL !== workerURL) return resolve(false);
      const port = new MessageChannel();
      const finish = (ok) => {
        clearTimeout(timer);
        port.port1.close();
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), type === 'repair' ? 45000 : 12000);
      port.port1.onmessage = (e) => finish(e.data === true);
      worker.controller.postMessage({ type, revision: meta.content }, [port.port2]);
    });
  }
  let sequence = 0, needsRepair = false;
  async function refresh(manual = false) {
    const ticket = ++sequence;
    let status = fallback, incomplete = false, confirmed = false;
    try {
      const hits = await Promise.all(
        ['./', ...offlineFiles()].map((path) => caches.match(new URL(path, directory), { cacheName }))
      );
      if (worker.controller?.scriptURL === workerURL && await caches.has(cacheName)) {
        incomplete = !hits.every((hit) => hit?.ok) || !!(await caches.match(problem, { cacheName }));
        if (!incomplete && manual === true) {
          if (await request('verify')) {
            const html = await hits[0].text();
            const images = (html.match(/<img\s+data-card="[^"]+"/g) || []).length;
            confirmed = (!count || images === count) && html.trimEnd().endsWith('</html>');
            incomplete = !confirmed;
          } else incomplete = !!(await caches.match(problem, { cacheName }));
        }
        if (incomplete) {
          status = navigator.onLine ? '資料不完整，請修復離線版' : '尚未確認離線版，請連網修復';
        } else if (manual !== true || confirmed) {
          status = navigator.onLine ? '✓ 行程與圖卡可離線' : '離線中 · 行程與圖卡可用';
        }
      }
    } catch {
      status = fallback;
    }
    if (ticket !== sequence) return;
    label.textContent = status;
    needsRepair = incomplete;
    control.textContent = incomplete && navigator.onLine ? '修復離線版' : '檢查離線版';
    if (manual === true) notify(confirmed
      ? '離線版已確認 · 行程、' + (count ? count + ' 張圖卡' : '每日圖冊') + '、圖示與應用程式資訊'
      : status);
  }
  control.onclick = async () => {
    control.disabled = true;
    const repair = needsRepair && navigator.onLine;
    label.textContent = repair ? '正在修復…' : '正在核對離線版…';
    try {
      if (repair) await request('repair');
      await refresh(true);
    } catch {
      label.textContent = fallback;
      notify(fallback);
    } finally {
      control.disabled = false;
    }
  };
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
