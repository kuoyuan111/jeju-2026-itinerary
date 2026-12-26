// The catalog registers a child only after an explicit download or visit.
// CacheStorage is queried directly, so a removed cache cannot leave a stale "ready" badge.
export async function downloads(trips, extras) {
  const id = (k) => document.getElementById(k),
    shelf = id('offline-shelf');
  const worker = navigator.serviceWorker;
  if (!shelf || location.protocol === 'file:' || new URLSearchParams(location.search).has('share')) return;
  shelf.hidden = false;
  const message = id('offline-home');
  if (
    !worker ||
    !window.isSecureContext ||
    !('caches' in window) ||
    location.hostname.endsWith('.chatgpt.site')
  ) {
    message.textContent = '這個瀏覽環境無法離線保存。可在線上開啟，或從旅程內另存分享檔。';
    return;
  }
  const home = new URL('./', location.href).href;
  const root = { dir: home, revision: document.querySelector('meta[name="travel-release"]').content, extras };
  const list = id('offline-list');
  const batch = id('offline-all');
  let saving = false, preparingHome = navigator.onLine;
  const all = trips.map((t) => {
    const row = document.createElement('li'),
      heading = document.createElement('strong');
    const status = document.createElement('span'),
      button = document.createElement('button');
    const label = document.querySelector('[data-trip="' + t.id + '"] h3').textContent;
    heading.textContent = label;
    status.setAttribute('role', 'status');
    status.textContent = '檢查中…';
    button.type = 'button';
    button.disabled = true;
    button.dataset.offline = t.id;
    button.setAttribute('aria-label', '下載 ' + label + ' 離線行程');
    button.textContent = '檢查中';
    row.append(heading, status, button);
    list.append(row);
    const item = {
      ...t,
      dir: new URL('./' + t.id + '/', home).href,
      row,
      status,
      button,
      label,
      busy: false,
      generation: 0,
    };
    button.onclick = () => {
      if (canOpen(item)) location.assign(new URL('index.html#home', item.dir));
      else if (!saving && navigator.onLine) download(item);
    };
    return item;
  });
  document.addEventListener('click', async (event) => {
    if (event.defaultPrevented || navigator.onLine || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[data-trip], a[data-open-trip]');
    if (!link) return;
    const item = all.find((t) => t.id === (link.dataset.trip || link.dataset.openTrip));
    if (!item) return;
    event.preventDefault();
    const kind = await check(item);
    if (kind === 'ready' || kind === 'outdated') {
      location.assign(link.href);
      return;
    }
    message.textContent = item.label + ' 目前無法離線開啟。連網後請先儲存這趟旅程。';
    shelf.scrollIntoView({ block: 'center' });
  });
  function canOpen(item) {
    return item.ready || (!navigator.onLine && item.row.dataset.state === 'outdated');
  }
  function mb(items) {
    const bytes = items.reduce((sum, item) => sum + item.bytes, 0);
    return (bytes / 1000000).toFixed(1) + ' MB';
  }
  function summary() {
    if (all.some((item) => !item.row.dataset.state)) return;
    const ready = all.filter((item) => item.ready);
    const pending = all.filter((item) => !item.ready);
    const active = all.find((item) => item.busy);
    id('offline-batch').hidden = all.length < 2;
    id('offline-meter').value = ready.length;
    const report = '最新版已備妥 ' + ready.length + ' / ' + all.length;
    id('offline-progress').textContent = report + (active ? ' · 正在儲存' + active.label :
      ready.length ? ' · 約 ' + mb(ready) : '');
    batch.hidden = !pending.length || !navigator.onLine;
    batch.disabled = saving || !!active;
    const action = ready.length ? '儲存其餘 ' + pending.length + ' 趟' : '全部存到離線';
    batch.textContent = saving ? '儲存中…' : action + ' · 約 ' + mb(pending);
    for (const item of all) {
      item.button.disabled = item.busy || (!canOpen(item) && (saving || !navigator.onLine));
    }
  }
  batch.onclick = async () => {
    if (saving || !navigator.onLine || all.some((item) => item.busy)) return;
    saving = true;
    summary();
    try {
      for (const item of all) {
        if (!navigator.onLine) break;
        if (!item.ready) await download(item);
      }
    } finally {
      saving = false;
      summary();
    }
  };
  async function check(item) {
    try {
      const reg = await worker.getRegistration(item.dir);
      if (!reg || reg.scope !== item.dir || !reg.active) return 'none';
      const prefix = cacheKey(item.dir);
      const keys = (await caches.keys()).filter((k) => k.startsWith(prefix));
      const matching = prefix + item.revision;
      const required = ['./', ...offlineFiles(), ...(item.extras || [])].map(
        (path) => new URL(path, item.dir).href
      );
      for (const key of keys.sort((a, b) => Number(b === matching) - Number(a === matching))) {
        const cache = await caches.open(key);
        const stored = new Set((await cache.keys()).map((r) => r.url));
        if (stored.has(new URL('./.offline-incomplete', item.dir).href)) continue;
        if (required.every((k) => stored.has(k))) return key === matching ? 'ready' : 'outdated';
      }
      return 'missing';
    } catch {
      return 'unavailable';
    }
  }
  function activated(worker) {
    if (!worker) return Promise.reject(Error('Worker unavailable'));
    return new Promise((resolve, reject) => {
      function finish(ok) {
        clearTimeout(timer);
        worker.removeEventListener('statechange', changed);
        if (ok) resolve();
        else reject(Error('Offline install failed'));
      }
      function changed() {
        if (worker.state === 'activated') finish(true);
        else if (worker.state === 'redundant') finish(false);
      }
      const timer = setTimeout(() => finish(false), 90000);
      worker.addEventListener('statechange', changed);
      changed();
    });
  }
  async function install(item) {
    const script = new URL('sw.js', item.dir).href;
    const reg = await worker.register(script, { updateViaCache: 'none' });
    const updating = reg.installing || reg.waiting;
    if (!updating && reg.active && (await check(item)) !== 'ready') await reg.update();
    await activated(updating || reg.installing || reg.waiting || reg.active);
    if ((await check(item)) === 'ready') return;
    if (!reg.active) return;
    // No new worker is installed when the release is unchanged. Repair missing assets in place.
    const port = new MessageChannel();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        port.port1.close();
        reject(Error('Offline repair timeout'));
      }, 45000);
      port.port1.onmessage = (e) => {
        clearTimeout(timer);
        port.port1.close();
        if (e.data) resolve();
        else reject(Error('Offline repair failed'));
      };
      reg.active.postMessage({ type: 'repair', revision: item.revision }, [port.port2]);
    });
  }
  async function show(item, failed = false) {
    const token = ++item.generation;
    const kind = await check(item);
    if (token !== item.generation || item.busy) return;
    const ready = kind === 'ready',
      stale = kind === 'outdated';
    const size = mb([item]);
    item.ready = ready;
    item.row.dataset.state = kind;
    item.status.textContent = ready
      ? '已備妥 · ' + size
      : stale
        ? '舊版可離線 · 有更新'
        : failed
          ? '未完成，請檢查網路與儲存空間'
          : kind === 'missing'
            ? '資料不完整'
            : kind === 'unavailable'
              ? '無法讀取離線資料'
              : '尚未下載 · ' + size;
    item.button.textContent = canOpen(item)
      ? '開啟'
      : stale
        ? '更新'
        : failed
          ? '重試'
          : kind === 'missing'
            ? '修復'
            : '存到離線';
    item.button.setAttribute('aria-label', item.button.textContent + ' ' + item.label + ' 行程');
    summary();
  }
  async function download(item) {
    if (item.busy || item.ready) return;
    item.busy = true;
    item.button.disabled = true;
    item.button.textContent = '下載中…';
    item.status.textContent = '正在核對內容';
    item.row.dataset.state = 'busy';
    summary();
    let failed = false;
    try {
      await install(item);
    } catch {
      failed = true;
    } finally {
      item.busy = false;
      await show(item, failed);
    }
  }
  let refreshing = 0;
  async function refresh() {
    const token = ++refreshing;
    await Promise.all(all.map((item) => show(item)));
    const ready = await check(root);
    if (token !== refreshing) return;
    message.textContent =
      ready === 'ready'
        ? navigator.onLine
          ? '首頁可離線。'
          : '目前離線，可開啟已備妥的旅程。'
        : ready === 'outdated'
          ? '舊版首頁可離線，連網後請重新整理。'
          : preparingHome && navigator.onLine ? '準備首頁中…' : '首頁尚未存妥，請保持連線或重試。';
    id('offline-retry').hidden = ready === 'ready' || preparingHome || !navigator.onLine;
  }
  id('offline-retry').onclick = async () => {
    const btn = id('offline-retry');
    btn.disabled = true;
    message.textContent = '正在重新下載首頁…';
    try {
      await install(root);
    } catch {
    } finally {
      btn.disabled = false;
      await refresh();
    }
  };
  worker.addEventListener('controllerchange', refresh);
  for (const event of ['online', 'offline', 'pageshow', 'focus']) window.addEventListener(event, refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  await refresh();
  if (navigator.onLine) {
    try {
      const reg = await worker.register(new URL('sw.js', home).href, { updateViaCache: 'none' });
      await activated(reg.installing || reg.waiting || reg.active);
    } catch {}
  }
  preparingHome = false;
  await refresh();
}
