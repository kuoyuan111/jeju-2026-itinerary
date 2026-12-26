import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { installBundle } from '../travel/pwa.mjs';
import { cacheKey } from '../travel/offline.mjs';

const dir = fileURLToPath(new URL('../dist/site/', import.meta.url));
const read = (name) => fs.readFileSync(path.join(dir, name));
const prefix = '/family/travel/';
const types = {
  '.html': 'text/html;charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.js': 'application/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
};
const history = [],
  changes = new Map();
let missing = '',
  truncated = '';
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  let file = url.pathname.slice(prefix.length);
  if (!file || file.endsWith('/')) file += 'index.html';
  if (
    !/^(?:(?:macao-2027|jeju-2026)\/)?(?:index\.html|sw\.js|icon\.svg|icon-(192|512)\.png|manifest\.webmanifest|travel-starter\.zip)$/.test(
      file
    )
  )
    return res.writeHead(404).end();
  history.push(file);
  if (file === missing) return res.writeHead(503).end();
  const bytes = changes.get(file) ?? read(file);
  res.writeHead(200, { 'cache-control': 'no-store', 'content-type': types[path.extname(file)] });
  res.end(file === truncated ? bytes.slice(0, 100) : bytes);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + prefix;
const destination = 'jeju-2026',
  mac = 'macao-2027';
const jeju = url + destination + '/',
  macao = url + mac + '/';
const oldRevision = read(destination + '/index.html')
  .toString()
  .match(/name="travel-release" content="([^"]+)"/)[1];
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await context.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => errors.push(e.message));
  const selector = (slug) => '[data-offline="' + slug + '"]';
  const button = (slug) => page.locator(selector(slug));
  const ready = (slug) => page.locator('[data-state="ready"] ' + selector(slug)).waitFor();
  const cachesAtPage = () => page.evaluate(() => caches.keys());
  const click = (s) => page.locator(s).first().click();
  await page.goto(url);
  await page.locator('#offline-home').filter({ hasText: '首頁可離線' }).waitFor();
  assert.ok(!history.some((f) => f.includes('/')), 'Do not download journeys eagerly');
  await page.evaluate(async () => {
    const old = await caches.open('macao-2027-v2.23');
    await old.put('./macao-2027/', new Response('old'));
    const unrelated = await caches.open('macao-2027-v2.22');
    await unrelated.put('/elsewhere/macao-2027/', new Response('unrelated'));
    localStorage.setItem('macao-2027-theme-v1', 'dark');
    localStorage.setItem('macao-2027-vault-v1', JSON.stringify({ flight: 'OLD_PRIVATE_VALUE' }));
    localStorage.setItem('jeju-itinerary-edits', 'untouched');
  });
  const progress = async (count) => {
    await page.waitForFunction((n) => document.querySelector('#offline-meter')?.value === n, count);
    const bar = page.locator('#offline-meter');
    assert.equal(await bar.getAttribute('max'), '2');
    assert.ok(await bar.isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  };
  await progress(0);
  await button(mac).click();
  await ready(mac);
  await progress(1);
  if (process.env.PHONE_SHOTS) {
    await page.locator('#offline-shelf').screenshot({ path: path.join(process.env.PHONE_SHOTS, 'offline.png') });
  }
  assert.ok(!history.some((f) => f.startsWith(destination + '/')));
  assert.ok(!(await cachesAtPage()).includes('macao-2027-v2.23'));
  assert.ok((await cachesAtPage()).includes('macao-2027-v2.22'));
  await context.setOffline(true);
  await page.goto(url + 'index.html?reload=1');
  await ready(mac);
  await page.evaluate(() => {
    localStorage.setItem('family-guide:last', JSON.stringify({ trip: 'jeju-2026', page: '#d4~rain' }));
    window.dispatchEvent(new Event('storage'));
  });
  await click('#continue');
  await page.locator('#offline-home').filter({ hasText: '無法離線開啟' }).waitFor();
  assert.equal(page.url(), url + 'index.html?reload=1');
  await page.evaluate(() => { document.getElementById('offline-home').textContent = ''; });
  await click('[data-trip="jeju-2026"]');
  await page.locator('#offline-home').filter({ hasText: '無法離線開啟' }).waitFor();
  await button(mac).click();
  await page.waitForURL(macao + 'index.html#home');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.locator('[data-vault="flight"]').inputValue(), 'OLD_PRIVATE_VALUE');
  await click('.travel-cities');
  await click('[data-guide="jeju-2026"]');
  await page.locator('#travel-message').filter({ hasText: '還沒存好' }).waitFor();
  assert.equal(page.url(), macao + 'index.html#home');
  await click('#travel-picker button');
  await click('.travel-home');
  await page.waitForURL(url + 'index.html');
  console.log(
    'No eager download. Scoped migration, old preferences, private data and uncached travel warnings passed.'
  );
  await context.setOffline(false);
  const batch = page.locator('#offline-all');
  await batch.filter({ hasText: /其餘 1 趟.*MB/ }).waitFor();
  const macDownloads = () => history.filter((f) => f === mac + '/index.html').length;
  const before = macDownloads();
  missing = destination + '/icon-192.png';
  await batch.click();
  await button(destination).filter({ hasText: '重試' }).waitFor();
  assert.ok(!(await cachesAtPage()).some((k) => k.startsWith(cacheKey(jeju))));
  missing = '';
  await batch.click();
  await ready(destination);
  await page.locator('#offline-progress').filter({ hasText: /2 \/ 2.*MB/ }).waitFor();
  await progress(2);
  assert.equal(await batch.isVisible(), false);
  assert.equal(macDownloads(), before, 'Skip current journeys when retrying a batch');
  await page.evaluate(
    async (key) => {
      await (await caches.open(key)).delete('./jeju-2026/icon-512.png');
      window.dispatchEvent(new Event('pageshow'));
    },
    cacheKey(jeju, oldRevision)
  );
  await button(destination).filter({ hasText: '修復' }).waitFor();
  await button(destination).click();
  await ready(destination);
  await context.setOffline(true);
  await page.goto(url);
  await ready(mac);
  await ready(destination);
  await click('#create-trip summary');
  const [archive] = await Promise.all([page.waitForEvent('download'), click('[download][href$=".zip"]')]);
  assert.ok(fs.readFileSync(await archive.path()).equals(read('travel-starter.zip')));
  await button(destination).click();
  await page.waitForURL(jeju + 'index.html#home');
  await click('.travel-cities');
  await click('[data-guide="macao-2027"]');
  await page.waitForURL(macao + 'index.html#home');
  await click('.travel-cities');
  await click('[data-guide="jeju-2026"]');
  await page.waitForURL(jeju + 'index.html#home');
  await click('.nav a[href="#d8"]');
  await click('.travel-switch');
  await click('[data-guide="macao-2027"]');
  await page.waitForURL(macao + 'index.html#home');
  await click('.nav a[href="#d4"]');
  await click('#d4 [data-choice="dual"]');
  await click('.travel-switch');
  await click('[data-guide="jeju-2026"]');
  await page.waitForURL(jeju + 'index.html#d8');
  await click('.travel-switch');
  await click('[data-guide="macao-2027"]');
  await page.waitForURL(macao + 'index.html#d4~dual');
  await click('.travel-switch');
  await click('.travel-all');
  await page.waitForURL(url + 'index.html');
  console.log(
    'Download retry, missing-asset repair, offline template, resume across both journeys and portal passed.'
  );

  await context.setOffline(false);
  // Same path and successful HTTP status, but different content. A URL-only check would miss it.
  await page.goto(jeju + '#home');
  await page.locator('#offline-status').filter({ hasText: /可離線/ }).waitFor();
  await context.setOffline(true);
  await page.evaluate(async (key) => {
    const cache = await caches.open(key);
    const old = await (await cache.match('./')).text();
    await cache.put('./', new Response(old.replace('<title>', '<title>不完整'), {
      status: 200, headers: { 'content-type': 'text/html;charset=utf-8' },
    }));
  }, cacheKey(jeju, oldRevision));
  await page.locator('#offline-status').filter({ hasText: /離線中/ }).waitFor();
  // Chromium can check /sw.js in the background even with this page offline.
  // Watch application fetches (including failed attempts) separately from script updates.
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  const attempts = [];
  const capture = (request) => {
    if (['fetch', 'xhr'].includes(request.resourceType()) && request.url().startsWith(url))
      attempts.push(request.url().slice(url.length));
  };
  const network = history.length;
  context.on('request', capture);
  try {
    await click('#offline-check');
    await page.locator('#offline-status').filter({ hasText: /連網修復/ }).waitFor();
  } finally {
    context.off('request', capture);
  }
  const downloads = history.slice(network).filter((file) => file !== 'sw.js' && !file.endsWith('/sw.js'));
  assert.deepEqual(attempts, [], 'Manual verification must not request data');
  assert.deepEqual(downloads, [], 'Manual verification must not download files');
  const guide = await context.newPage();
  await guide.goto(url);
  await guide.locator('[data-state="missing"] ' + selector(destination)).waitFor();
  await guide.locator('[data-state="ready"] ' + selector(mac)).waitFor();
  await guide.close();
  await context.setOffline(false);
  await page.locator('#offline-check').filter({ hasText: /修復/ }).waitFor();
  missing = destination + '/icon.svg';
  await click('#offline-check');
  await page.locator('#offline-status').filter({ hasText: /不完整/ }).waitFor();
  missing = '';
  await click('#offline-check');
  await page.locator('#offline-status').filter({ hasText: /可離線/ }).waitFor();
  await context.setOffline(true);
  await page.goto(jeju + 'index.html?repaired#home');
  assert.doesNotMatch(await page.title(), /不完整/);
  await page.goto(url);
  await ready(destination);
  await ready(mac);
  await context.setOffline(false);
  console.log('Damaged offline HTML detected without network. Failed repair, retry and offline reopen passed.');
  // Failing the first install must not cancel the next journey in a batch.
  const fresh = await browser.newContext();
  try {
    const other = await fresh.newPage();
    other.on('pageerror', (e) => errors.push(e.message));
    await other.goto(url);
    await other.locator('#offline-home').filter({ hasText: '首頁可離線' }).waitFor();
    missing = mac + '/icon-512.png';
    await other.locator('#offline-all').filter({ hasText: '全部存到離線' }).click();
    await other.locator('[data-state="ready"] ' + selector(destination)).waitFor();
    assert.match(await other.locator(selector(mac)).textContent(), /重試/);
    assert.match(await other.locator('#offline-progress').textContent(), /1 \/ 2/);
    console.log('Batch skips current downloads, continues after the first failure and shows remaining size.');
  } finally {
    missing = '';
    await fresh.close();
  }
  changes.set(
    destination + '/index.html',
    read(destination + '/index.html')
      .toString()
      .replace(/<meta name="travel-release"[^>]+>/, '')
      .replace('<title>', '<title>更新測試 ')
  );
  const { revision } = installBundle(changes, {
    id: destination,
    title: '更新測試',
    destination: '濟州島',
    intro: '新版測試',
    art: 'island',
  });
  // A failed install must end in 'redundant' without losing the last complete cache.
  const attemptBrokenUpdate = () =>
    page.evaluate(async (scope) => {
      const registration = await navigator.serviceWorker.getRegistration(scope);
      const result = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Upgrade did not finish')), 16000);
        registration.addEventListener(
          'updatefound',
          () => {
            const current = registration.installing;
            if (!current) return;
            const observe = () => {
              if (['redundant', 'activated'].includes(current.state)) {
                clearTimeout(timer);
                resolve(current.state);
              }
            };
            current.addEventListener('statechange', observe);
            observe();
          },
          { once: true }
        );
      });
      await registration.update();
      return result;
    }, jeju);
  truncated = destination + '/index.html';
  assert.equal(await attemptBrokenUpdate(), 'redundant');
  assert.ok((await cachesAtPage()).includes(cacheKey(jeju, oldRevision)));
  assert.ok(!(await cachesAtPage()).includes(cacheKey(jeju, revision)));
  await context.setOffline(true);
  await page.goto(jeju + '?fallback#d4~rain');
  await page.locator('#d4').waitFor();
  assert.doesNotMatch(await page.title(), /更新測試/);
  await page.goto(url);
  await ready(destination);
  await context.setOffline(false);
  truncated = '';
  // The browser can start an update automatically when the offline tab returns online.
  // updatefound is not replayed if installation already started. Observe the durable
  // result even when our explicit update joins the browser's existing update job.
  const replacement = { scope: jeju, before: cacheKey(jeju, oldRevision), after: cacheKey(jeju, revision) };
  await page.evaluate(async ({ scope, after }) => {
    const reg = await navigator.serviceWorker.getRegistration(scope);
    if (!reg || reg.scope !== scope) throw Error('Journey registration missing');
    if (!(await caches.has(after))) await reg.update();
  }, replacement);
  const installed = async ({ scope, before, after }) => {
    const reg = await navigator.serviceWorker.getRegistration(scope);
    if (reg?.scope !== scope || reg.active?.state !== 'activated' || reg.installing || reg.waiting)
      return false;
    const names = await caches.keys();
    return names.includes(after) && !names.includes(before);
  };
  try {
    const deadline = Date.now() + 45000;
    while (!(await page.evaluate(installed, replacement))) {
      if (Date.now() > deadline) throw Error('New release did not activate');
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  } catch (error) {
    console.error(
      'Upgrade state',
      await page.evaluate(async (dir) => {
        const reg = await navigator.serviceWorker.getRegistration(dir);
        return {
          scope: reg?.scope,
          active: reg?.active?.state,
          installing: reg?.installing?.state,
          waiting: reg?.waiting?.state,
          keys: await caches.keys(),
        };
      }, jeju),
      history.slice(-10)
    );
    throw error;
  }
  // A second check intentionally has no updatefound event and must report the same release.
  assert.equal(await page.evaluate(installed, replacement), true);
  const names = await cachesAtPage();
  assert.ok(names.includes(cacheKey(jeju, revision)));
  assert.ok(!names.includes(cacheKey(jeju, oldRevision)));
  assert.ok(names.some((k) => k.startsWith(cacheKey(macao))));
  assert.ok(names.some((k) => k.startsWith(cacheKey(url))));
  await context.setOffline(true);
  await page.goto(jeju + 'index.html?again#d8');
  await page.locator('#d8').waitFor();
  assert.match(await page.title(), /更新測試/);
  const personal = await page.evaluate(() => [
    localStorage.getItem('jeju-itinerary-edits'),
    localStorage.getItem('macao-2027-theme-v1'),
  ]);
  assert.deepEqual(personal, ['untouched', 'dark']);
  await page.goto(url);
  await page.locator('[data-state="outdated"] ' + selector(destination)).waitFor();
  assert.equal(await button(destination).textContent(), '開啟');
  await button(destination).click();
  await page.waitForURL(jeju + 'index.html#home');
  assert.match(await page.title(), /更新測試/);
  await page.goto(jeju + 'index.html?again#d8');
  // A missing portal must not strand someone who still has a working guide.
  const portalCache = names.find((k) => k.startsWith(cacheKey(url)));
  await page.evaluate(
    async ({ directory, key }) => {
      await (await caches.open(key)).delete(directory);
      await (await caches.open('other-app')).put(directory, new Response('unrelated'));
    },
    { directory: url, key: portalCache }
  );
  await click('.travel-home');
  await page.locator('#travel-message').filter({ hasText: '旅程首頁尚未儲存' }).waitFor();
  assert.equal(page.url(), jeju + 'index.html?again#d8');
  await click('[data-guide="macao-2027"]');
  await page.waitForURL(macao + 'index.html#d4~dual');
  assert.deepEqual(errors, []);
  console.log(
    'Truncated update retained the prior version. Successful upgrade replaced only its own cache. No uncaught errors.'
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
