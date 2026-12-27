import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { validate } from '../travel/schema.mjs';
import { generate } from '../travel/build.mjs';
import { generatePages } from '../travel/core.mjs';
import { journeyEngine } from '../travel/engine.mjs';

const lab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-qa-'));
const fixture = JSON.parse(fs.readFileSync(path.join(lab, 'trips/jeju-2026.json'), 'utf8'));
const roster = fixture.days.map((x) => x.stops.length);
assert.deepEqual(roster, [6, 7, 6, 7, 6, 5, 4, 4]);
assert.equal(Object.keys(fixture.places).length, 15);
const bad = [
  (t) => (t.days[5].stops[1].place = 'no-place'),
  (t) => (t.days[0].stops[0].id = 'tpe'),
  (t) => (t.days[0].stops[0].at = '24:00'),
  (t) => (t.days[3].stops[1].at = '08:20'),
  (t) => (t.days[7].stops[3].flight.end = '2026-07-11T00:15:00+08:00'),
  (t) => (t.cover = '../index.html'),
  (t) => (t.days[0].passports = 'secret'),
  (t) => (t.start = '2026-02-30'),
  (t) => (t.zone = 'No/Zone'),
  (t) => (t.currency = 'AAA'),
  (t) => (t.days[0].stops[0].html = '<b>test</b>'),
  (t) => (t.gallery = [{ key: 'day-999', title: '錯誤', alt: '錯誤', image: 'no.jpg' }]),
  (t) => (t.id = '../other'),
];
for (const mutate of bad) {
  const trip = structuredClone(fixture);
  mutate(trip);
  assert.throws(() => validate(trip));
}
const extra = {
  schemaVersion: 1,
  id: 'demo-12',
  destination: '跨年試驗',
  code: 'EXAMPLE',
  title: '旅程換版測試',
  subtitle: '模擬資料',
  intro: '檢查第 10 天與跨年',
  travelMode: '步行',
  zone: 'Asia/Tokyo',
  localTime: '當地時間',
  currency: 'JPY',
  homeCurrency: 'TWD',
  start: '2027-12-29',
  nights: 11,
  places: {},
  days: Array.from({ length: 12 }, (_, i) => ({
    id: 'day-' + i,
    title: '試驗 ' + (i + 1),
    summary: '示範行程',
    stops: [{ id: 'walk', slot: '白天', name: '散步 & 休息 <測試>', note: '</script><b>原樣顯示</b>' }],
  })),
};
const single = { ...extra, id: 'demo-1', destination: '單日試驗', nights: 0, days: extra.days.slice(0, 1) };
assert.throws(() => generate([extra, extra], stage), /重複/);
generate([extra, single], path.join(stage, 'extra'));
console.log(
  'Schema passed, rejected ' + (bad.length + 1) + ' invalid inputs. Temporary fixtures use 1 and 12 days.'
);
const macData = JSON.parse(fs.readFileSync(path.join(lab, 'trips/macao-2027.json'), 'utf8'));
const genericMac = path.join(stage, 'generic');
generatePages([macData], genericMac, { assetRoot: () => path.join(lab, 'macao-2027/art') });
const site = path.join(lab, 'dist/site');
const files = [
  'index.html',
  'jeju-2026-original/index.html',
  'jeju-data.js',
  'itinerary-data.json',
  'macao-2027/index.html',
  'jeju-2026/index.html',
  'macao-2027/manifest.webmanifest',
  'macao-2027/icon.svg',
  'macao-2027/sw.js',
];
const srv = createServer((req, res) => {
  let rel = new URL(req.url, 'http://localhost').pathname.slice(1);
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  if (!files.includes(rel)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    'Content-Type',
    rel.endsWith('.js')
      ? 'application/javascript'
      : rel.endsWith('.svg')
        ? 'image/svg+xml'
        : rel.endsWith('webmanifest')
          ? 'application/manifest+json'
          : 'text/html;charset=utf-8'
  );
  res.writeHead(200).end(fs.readFileSync(path.join(site, rel)));
});
await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + srv.address().port + '/';
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  // Full service worker integration uses an independent HTTP fixture in tests/offline.mjs.
  const errors = [],
    context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 844 },
      locale: 'zh-TW',
      timezoneId: 'America/New_York',
      reducedMotion: 'reduce',
    });
  await context.route('**/*', (route) =>
    /^(file|data|blob):/.test(route.request().url()) || route.request().url().startsWith(origin)
      ? route.continue()
      : route.abort()
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  const loc = (s) => page.locator(s).first(),
    click = (s) => loc(s).click(),
    txt = (s) => loc(s).textContent(),
    fill = (s, v) => loc(s).fill(v);
  const draw = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const visit = async (url) => {
    await page.goto(url);
    await draw();
  };
  const local = (name) => pathToFileURL(path.join(site, name)).href;
  const download = async (s) => {
    const [f] = await Promise.all([page.waitForEvent('download'), click(s)]);
    return fs.readFileSync(await f.path());
  };
  const selected = async (s) => {
    await page.waitForURL(s);
    await draw();
    assert.equal(await page.locator('main>.panel:visible').count(), 1);
  };
  const switchTo = async (id) => {
    await click('.travel-switch');
    await click('a[data-guide="' + id + '"]');
  };
  const onlyOne = async () => assert.equal(await page.locator('main>.panel:visible').count(), 1);
  await visit(local('index.html'));
  assert.ok((await page.locator('.ticket').count()) >= 2);
  await click('#create-trip summary');
  assert.match(await loc('#city-prompt').inputValue(), /澳門.*福岡/);
  await fill('#city-prompt', '自訂福岡行程');
  await click('[data-prompt="new"]');
  assert.match(await loc('#city-prompt').inputValue(), /大阪/);
  await click('[data-prompt="again"]');
  assert.match(await loc('#city-prompt').inputValue(), /濟州島/);
  await click('[data-prompt="change"]');
  assert.equal(await loc('#city-prompt').inputValue(), '自訂福岡行程');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
  );
  await click('#copy-prompt');
  assert.match(await txt('#prompt-result'), /選取全文/);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    })
  );
  await click('#copy-prompt');
  assert.equal(await page.evaluate(() => window.copied), '自訂福岡行程');
  await click('#reset-prompt');
  assert.match(await loc('#city-prompt').inputValue(), /Asia\/Tokyo/);
  assert.equal((await download('a[download][href$=".zip"]')).readUInt32LE(0), 0x04034b50);
  await click('#create-trip summary');
  console.log('All three editable prompts, reset, clipboard fallback, copy and actual ZIP download passed.');
  await click('[data-trip="jeju-2026"]');
  await selected('**/jeju-2026/index.html#home');
  await click('.nav a[href="#d8"]');
  await selected('**/index.html#d8');
  await switchTo('macao-2027');
  await selected('**/macao-2027/index.html#home');
  const cityButton = page.getByRole('link', { name: '切換城市', exact: true });
  const cityDialog = page.getByRole('dialog', { name: '切換城市' });
  await cityButton.press('Enter');
  await cityDialog.waitFor();
  assert.equal(await cityDialog.locator('[aria-current] b').innerText(), '澳門');
  assert.match(await txt('[data-guide="jeju-2026"] .resume-hint'), /Day 8/);
  await page.keyboard.press('Escape');
  await cityDialog.waitFor({ state: 'hidden' });
  assert.ok(await cityButton.evaluate((a) => document.activeElement === a));
  await cityButton.click();
  await click('[data-guide="macao-2027"]');
  await cityDialog.waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: '旅程首頁', exact: true }).click();
  await page.waitForURL(local('index.html'));
  await click('#continue');
  await selected('**/macao-2027/index.html#home');
  await cityButton.click();
  await click('[data-guide="jeju-2026"]');
  await selected('**/jeju-2026/index.html#d8');
  await switchTo('macao-2027');
  await selected('**/macao-2027/index.html#home');
  await page.emulateMedia({ media: 'print' });
  assert.ok(await loc('.travel-nav').isHidden());
  await page.emulateMedia({ media: 'screen' });
  console.log('Cover links, keyboard focus, direct portal return, city resume and print passed.');
  await click('.nav a[href="#d4"]');
  await click('#d4 button[data-choice="dual"]');
  await switchTo('jeju-2026');
  await selected('**/jeju-2026/index.html#d8');
  await switchTo('macao-2027');
  await selected('**/macao-2027/index.html#d4~dual');
  assert.equal(await loc('#d4 [data-choice="dual"]').getAttribute('aria-pressed'), 'true');
  await click('.travel-switch');
  await click('.travel-all');
  await click('#continue');
  await selected('**/macao-2027/index.html#d4~dual');
  console.log('File navigation, 8th day, Day 4 dual plan, picker and portal resume passed.');
  await visit(
    origin +
      'index.html?share=' +
      encodeURIComponent(Buffer.from(JSON.stringify({ title: '舊書籤' })).toString('base64'))
  );
  await loc('#shareConfirmOverlay .cancel-btn').waitFor();
  assert.ok(page.url().includes('/jeju-2026-original/index.html?share='));
  await visit(origin + 'index.html');
  await page.evaluate(() => {
    localStorage.setItem('macao-2027-cash-v1', 'DO_NOT_USE');
    localStorage.setItem('jeju-itinerary-edits', 'DO_NOT_CHANGE');
  });
  await click('[data-trip="macao-2027"]');
  await selected('**/macao-2027/index.html#home');
  await click('.nav a[href^="#rides"]');
  await fill('#cash-form [name="item"]', 'MAC_TEST');
  await fill('#cash-form [name="amt"]', '125');
  await click('#cash-form button[type="submit"]');
  assert.match(await txt('#cash-list'), /MAC_TEST/);
  await click('.nav a[href^="#d2"]');
  await click('#d2 .stop .save-place');
  await switchTo('jeju-2026');
  await selected('**/jeju-2026/index.html#home');
  assert.equal(await page.locator('#stars button').count(), 0);
  assert.equal(await txt('#ledger'), '');
  assert.doesNotMatch(await txt('main'), /MOP|港幣|澳門|威尼斯人|換液|JX205|MAC_TEST|大三巴|teamLab|已付 5 萬/);
  assert.equal(await page.locator('.trip-day .stop').count(), 45);
  assert.equal(await page.locator('#places .place-grid button').count(), 15);
  assert.equal(await page.locator('.overview').count(), 8);
  assert.equal(
    await page
      .locator('#d6 .when')
      .filter({ hasText: /\d\d:\d\d/ })
      .count(),
    0
  );
  assert.match(await txt('#d8 .stop:last-child'), /7\/12 00:15/);
  await click('[data-album]');
  await loc('#album-panel img').waitFor();
  await page.keyboard.press('ArrowRight');
  assert.equal(await loc('#album-select').inputValue(), '1');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.matches('[data-album]'));
  await page.keyboard.press('Enter');
  await loc('#album-panel img').waitFor();
  assert.equal(await page.locator('#album-select option').count(), 9);
  await page.selectOption('#album-select', '4');
  await loc('#album-panel img').waitFor();
  const regularCard = await loc('#album-panel img').getAttribute('alt');
  assert.match(regularCard, /牛島/);
  await page.selectOption('#album-variant', 'rain');
  await loc('#album-panel img').waitFor();
  assert.notEqual(await loc('#album-panel img').getAttribute('alt'), regularCard);
  await click('#album-zoom');
  assert.equal(await txt('#album-zoom'), '縮小');
  assert.equal((await download('#album-save')).readUInt32BE(16), 1080);
  await click('#album-next');
  assert.equal(await loc('#album-select').inputValue(), '5');
  await click('#guide-album [data-close]');
  await selected('**/jeju-2026/index.html#home');
  assert.equal(await page.locator('.trip-day .stop').count(), 45);
  await click('[data-plan="rain"]');
  await selected('**/index.html#home~rain');
  assert.equal(await loc('.nav a[aria-current]').getAttribute('href'), '#home~rain');
  await click('[data-album]');
  await page.selectOption('#album-select', '4');
  await loc('#album-panel img').waitFor();
  assert.notEqual(await loc('#album-panel img').getAttribute('alt'), regularCard);
  await page.selectOption('#album-variant', 'regular');
  await loc('#album-panel img').waitFor();
  assert.equal(await loc('#album-panel img').getAttribute('alt'), regularCard);
  await click('#guide-album [data-close]');
  await selected('**/jeju-2026/index.html#home~rain');
  await click('.travel-switch');
  await click('.travel-all');
  await click('#continue');
  await selected('**/jeju-2026/index.html#home~rain');
  await click('[data-plan="regular"]');
  await selected('**/index.html#home');
  await fill('#stop-query', 'D4 牛島');
  await page.keyboard.press('Escape');
  assert.equal(await loc('#stop-query').inputValue(), '');
  await fill('#stop-query', '2026-07-07 牛島');
  await page.keyboard.press('Enter');
  await selected('**/index.html#d4');
  await click('.nav a[href="#home"]');
  await selected('**/index.html#home');
  await fill('#stop-query', 'D4 牛島');
  assert.ok((await page.locator('#stop-results li').count()) >= 2);
  await click('#stop-results li button');
  await selected('**/index.html#d4');
  await click('#d4 [data-jump="places"]');
  assert.equal(await page.locator('#d4 .route-preview button').count(), 3);
  await click('#d4 .route-preview button:nth-of-type(2)');
  assert.equal(await txt('#taxi-main'), '우도');
  await click('#taxiCard [data-close]');
  await click('#d4 .guide-route .guide-btn');
  await loc('#d4 .guide-route .caption').filter({ hasText: '保留' }).waitFor();
  await click('#d4 [data-jump="schedule"]');
  await click('#d4 .save-place');
  await click('#d4 .day-kit summary');
  await loc('#d4 .day-kit input').check();
  await click('#d4 .journal summary');
  await fill('#d4 .journal textarea', 'PRIVATE_DIARY');
  await click('#d4 .quick-open');
  await click('#quick-days button:nth-child(8)');
  await click('#quick-list button+button');
  assert.match(await txt('#taxi-main'), /벤티모/);
  await click('#taxiCard [data-close]');
  const png = await download('#day-image');
  assert.equal(png.readUInt32BE(16), 1080);
  assert.ok(png.readUInt32BE(20) > 600);
  await click('#quick-actions button:nth-child(2)');
  await fill('#meet-time', '10:15');
  await fill('#meet-note', '正門入口');
  assert.match(await txt('#meet-card'), /正門入口/);
  assert.equal((await download('#meet-save')).readUInt32BE(16), 1080);
  await click('#meeting [data-close]');
  await click('#open-day');
  await selected('**/index.html#d8');
  await click('#d8 [data-spend]');
  assert.equal(await loc('#expense-day').inputValue(), 'departure');
  await fill('#expense-item', 'JEJU_TEST');
  await fill('#amount', '12000');
  await click('#add-expense button');
  await fill('#rate', '0.025');
  await fill('#convert-value', '200');
  assert.match(await txt('#ledger-total'), /12,000.*300/);
  assert.match(await txt('#converted'), /TWD 5/);
  await click('#ledger li button');
  assert.equal(await txt('#ledger'), '');
  await click('#undo');
  assert.match(await txt('#ledger'), /JEJU_TEST/);
  await click('.nav a[href="#d8"]');
  await switchTo('macao-2027');
  await selected('**/macao-2027/index.html#d2');
  assert.equal(await loc('#d2 .stop .save-place').getAttribute('aria-pressed'), 'true');
  assert.match(await txt('#cash-list'), /MAC_TEST/);
  assert.doesNotMatch(await txt('#cash-list'), /JEJU_TEST/);
  await switchTo('jeju-2026');
  await selected('**/jeju-2026/index.html#d8');
  assert.match(await txt('#ledger'), /JEJU_TEST/);
  assert.equal(await loc('#d4 .journal textarea').inputValue(), 'PRIVATE_DIARY');
  assert.ok(await loc('#d4 .day-kit input').isChecked());
  assert.equal(await page.locator('#stars button').count(), 1);
  assert.deepEqual(
    await page.evaluate(() =>
      ['macao-2027-cash-v1', 'jeju-itinerary-edits'].map((x) => localStorage.getItem(x))
    ),
    ['DO_NOT_USE', 'DO_NOT_CHANGE']
  );
  await page.emulateMedia({ media: 'print' });
  const printed = await page.locator('body').innerText();
  assert.doesNotMatch(printed, /PRIVATE_DIARY|JEJU_TEST|MAC_TEST/);
  assert.equal(await page.locator('main>.trip-day:visible').count(), 8);
  assert.ok(
    await page
      .locator('main>.trip-day')
      .evaluateAll((days) => days.every((d) => getComputedStyle(d).breakBefore === 'page'))
  );
  await page.emulateMedia({ media: 'screen' });
  await click('.nav a[href="#prep"]');
  const calendar = (await download('#prep [data-ics]')).toString('utf8');
  for (const line of calendar.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(calendar.match(/BEGIN:VEVENT/g)?.length, 2);
  for (const expected of [
    'DTSTART:20260704T062500Z',
    'DTEND:20260704T083000Z',
    'DTSTART:20260711T131500Z',
    'DTEND:20260711T161500Z',
  ])
    assert.ok(calendar.includes(expected));
  await click('#bookings summary');
  await fill('[data-booking="lodging"]', 'JEJU_PRIVATE_住宿');
  page.once('dialog', (d) => d.accept());
  const backup = (await download('[data-backup="file"]')).toString('utf8');
  const saved = JSON.parse(Buffer.from(backup, 'base64').toString('utf8'));
  assert.equal(saved.values.bookings.lodging, 'JEJU_PRIVATE_住宿');
  assert.doesNotMatch(JSON.stringify(saved), /PRIVATE_DIARY|MAC_TEST/);
  await fill('[data-booking="lodging"]', 'REPLACEMENT');
  await click('#bookings details summary');
  await fill(
    '#backup-code',
    Buffer.from(JSON.stringify({ ...saved, tripId: 'macao-2027' })).toString('base64')
  );
  await click('#restore-file');
  assert.match(await txt('#backup-message'), /未覆蓋/);
  assert.equal(await loc('[data-booking="lodging"]').inputValue(), 'REPLACEMENT');
  await fill('#backup-code', backup);
  page.once('dialog', (d) => d.accept());
  await Promise.all([page.waitForEvent('load'), click('#restore-file')]);
  await draw();
  assert.equal(await loc('[data-booking="lodging"]').inputValue(), 'JEJU_PRIVATE_住宿');
  assert.equal(await loc('#d4 .journal textarea').inputValue(), 'PRIVATE_DIARY');
  await click('.nav a[href="#home"]');
  await click('[data-plan="rain"]');
  await selected('**/index.html#home~rain');
  await click('.nav a[href="#d4~rain"]');
  await selected('**/index.html#d4~rain');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    })
  );
  await click('#guide-share-open');
  await click('#share-text');
  const sharedText = await page.evaluate(() => window.copied);
  assert.match(sharedText, /Day 4/);
  assert.doesNotMatch(sharedText, /PRIVATE_|JEJU_TEST|MAC_TEST/);
  const html = await download('#share-file');
  assert.doesNotMatch(
    html.toString('utf8'),
    /PRIVATE_|JEJU_TEST|MAC_TEST|REPLACEMENT|id="travel-picker"|macao-2027/
  );
  const sharedFile = path.join(stage, 'shared.html');
  fs.writeFileSync(sharedFile, html);
  await visit(pathToFileURL(sharedFile).href);
  await selected('**/shared.html#d4~rain');
  assert.equal(await loc('[data-booking="lodging"]').inputValue(), '');
  assert.equal(await loc('#d4 .journal textarea').inputValue(), '');
  assert.equal(await txt('#ledger'), '');
  assert.equal(await page.locator('.travel-nav, .travel-switch, #travel-picker').count(), 0);
  assert.equal(await page.locator('#d4 .stop').count(), fixture.days[3].alternatives[0].stops.length);
  console.log('Shared text and HTML are clean. Downloaded HTML reopened the selected alternate plan.');
  console.log('Private backup, trip detection, preview, restore and retained diary passed.');
  console.log(
    'Same-origin state, local ledger, checklist, journal, search, offline names, both PNGs, print privacy and flight times passed.'
  );
  await page.route('https://api.open-meteo.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('timezone') !== 'Asia/Seoul' || query.get('forecast_days') !== '3') return route.abort();
    return route.fulfill({
      json: {
        daily: {
          time: ['2026-07-08', '2026-07-09', '2026-07-10', '2026-07-11'],
          weather_code: [0, 0, 61, 0],
          temperature_2m_max: [23, 24, 24, 24],
          temperature_2m_min: [18, 17, null, 17],
        },
      },
    });
  });
  await page.clock.setFixedTime(new Date('2026-07-08T15:20:00Z'));
  await visit(origin + 'jeju-2026/index.html#home');
  await page.reload();
  assert.match(await txt('#today-banner'), /Day 6/);
  await loc('#weather-card').waitFor();
  assert.equal(await page.locator('#weather-list li').count(), 2);
  await fill('#timer-minutes', '5');
  await click('#trip-timer button');
  assert.match(await txt('#timer-left'), /5 分鐘.*韓國時間/);
  await page.clock.setFixedTime(new Date('2026-07-08T15:26:00Z'));
  await page.reload();
  assert.match(await txt('#timer-left'), /時間到了/);
  await click('#timer-clear');
  assert.equal(await txt('#timer-left'), '');
  await page.unroute('https://api.open-meteo.com/**');
  await visit(pathToFileURL(path.join(stage, 'extra', 'demo-12', 'index.html')).href + '#d10');
  assert.match(await txt('#head-d10'), /試驗 10/);
  assert.match(await txt('#d10 .kicker'), /2028.*1 月 7 日/);
  assert.match(await txt('#d10 .stop'), /<\/script><b>原樣顯示<\/b>/);
  assert.equal(await page.locator('#d10 .stop .description p b').count(), 0);
  await click('#d10 .quick-open');
  assert.equal(await page.locator('#quick-days button').count(), 12);
  await click('#quick [data-close]');
  await click('.nav a[href="#home"]');
  await click('.travel-cities');
  assert.equal(await page.locator('#travel-picker [data-guide]').count(), 3);
  await click('[data-guide="demo-1"]');
  await selected('**/demo-1/index.html#home');
  assert.equal(await page.locator('.trip-day').count(), 1);
  assert.equal(await page.locator('.return-hotel').count(), 0);
  assert.equal(await page.locator('[data-ics]').count(), 0);
  console.log(
    'Trip time independent of host time zone, missing media, 1 day, cross-year Day 10/12, escaped text and optional actions passed.'
  );
  // Compile the real four-plan data through the same renderer the portable starter uses.
  const genericURL = pathToFileURL(path.join(genericMac, 'macao-2027/index.html')).href;
  await visit(genericURL + '#home');
  const seen = new Set();
  for (const plan of macData.plans) {
    await click('#home [data-plan="' + plan.id + '"]');
    await page.locator('#home [data-plan="' + plan.id + '"][aria-pressed="true"]').waitFor();
    const { days } = journeyEngine().schedule(macData, plan.id);
    for (const [i, day] of days.entries()) {
      seen.add(day.id + ':' + day.variant);
      const fields = await page
        .locator('#d' + (i + 1) + ' .stop')
        .evaluateAll((rows) =>
          rows.map((r) => [r.querySelector('h4').textContent, r.querySelector('.when>span').textContent])
        );
      assert.deepEqual(
        fields,
        day.stops.map((s) => [s.name, s.at + '–' + s.end])
      );
    }
  }
  assert.equal(seen.size, 12);
  await click('#home [data-plan="regular"]');
  await selected('**/index.html#home');
  await click('.nav a[href="#d3"]');
  await fill('#d3 .guide-departure input', '10:35');
  await click('#d3 .guide-departure button');
  assert.match(await txt('#d3 .guide-report'), /10:45/);
  await click('.nav a[href="#cash"]');
  await fill('#rate', '4');
  await page.selectOption('#convert-base', 'HKD');
  await fill('#convert-value', '100');
  assert.equal(await txt('#converted'), 'MOP 103 · TWD 412');
  await click('#use-amount');
  assert.equal(await loc('#amount').inputValue(), '103.00');
  await page.selectOption('#convert-base', 'TWD');
  await fill('#convert-value', '412');
  assert.equal(await txt('#converted'), 'MOP 103 · HKD 100');
  console.log('Direct Macao data rendering, all twelve schedules, departure lead and three currencies passed.');
  const sizes = [320, 360, 390, 430, 540, 620, 621, 768, 820, 931, 1024, 1320];
  for (const rel of ['index.html', 'jeju-2026/index.html', 'macao-2027/index.html']) {
    await visit(local(rel));
    const media = await page.evaluate(async () => {
      const source = document.getElementById('art-data');
      const album = document.getElementById('poster-files')?.content;
      const all = new Set([
        ...(source ? Object.values(JSON.parse(source.textContent)) : []),
        ...[...document.images, ...(album?.querySelectorAll('img') || [])]
          .map((img) => img.getAttribute('src'))
          .filter(Boolean),
      ]);
      for (const src of all) {
        if (!src.startsWith('data:image/')) return 'External media';
        const img = new Image();
        img.src = src;
        await img.decode();
        if (!img.naturalWidth || !img.naturalHeight) return 'Missing dimensions';
      }
      return all.size;
    });
    assert.ok(media >= 2, rel + ' media check ' + media);
    const portal = rel === 'index.html',
      isJeju = rel.startsWith('jeju');
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 844 });
      for (const big of portal ? [false] : [false, true]) {
        if (!portal) {
          if ((await loc('#larger').getAttribute('aria-pressed')) !== String(big))
            await page.evaluate(() => document.getElementById('larger').click());
          if ((await loc('#themeBtn').getAttribute('aria-pressed')) !== String(big))
            await page.evaluate(() => document.getElementById('themeBtn').click());
        }
        const errors = await page.evaluate(
          ({ portal, isJeju }) => {
            const result = [],
              html = document.documentElement;
            const check = (what) => {
              if (html.scrollWidth > innerWidth + 1) result.push([what, html.scrollWidth, innerWidth]);
            };
            check('initial');
            if (portal) {
              const form = document.getElementById('create-trip');
              form.open = true;
              check('prompt');
              form.open = false;
              return result;
            }
            if (isJeju) {
              const labels = [...document.querySelectorAll('#home .guide-plans button')];
              for (const el of labels) {
                const range = document.createRange();
                range.selectNodeContents(el);
                if (range.getClientRects().length > 1) result.push(['wrapped option', el.textContent]);
              }
              const field = document.getElementById('stop-query');
              const cs = getComputedStyle(field),
                ctx = document.createElement('canvas').getContext('2d');
              ctx.font = cs.fontSize + ' ' + cs.fontFamily;
              if (ctx.measureText(field.placeholder).width + parseFloat(cs.paddingLeft) * 2 > field.clientWidth)
                result.push(['placeholder', field.clientWidth]);
            }
            const links = document.querySelectorAll('.travel-nav a');
            if (links.length !== 2) result.push(['city links', links.length]);
            for (const link of links) {
              const r = link.getBoundingClientRect();
              const visible = r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
              const firstRow = Math.abs(r.top - links[0].getBoundingClientRect().top) <= 1;
              if (r.height < 44 || r.width < 44 || !visible || !firstRow)
                result.push(['city link outside first row', link.textContent, r.toJSON()]);
            }
            const nav = document.querySelector('.dates');
            if (nav.scrollWidth > nav.clientWidth + 1) result.push(['dates', nav.scrollWidth, nav.clientWidth]);
            const all = [...document.querySelectorAll('main>.panel')],
              orig = all.map((p) => p.hidden);
            for (const panel of all) {
              all.forEach((p) => (p.hidden = p !== panel));
              check(panel.id);
              for (const el of panel.querySelectorAll('button,.overview-copy,.data-entry input')) {
                if (el.clientWidth && el.scrollWidth > el.clientWidth + 2 && isJeju)
                  result.push([panel.id, el.outerHTML.slice(0, 65), el.scrollWidth, el.clientWidth]);
              }
            }
            all.forEach((p, i) => (p.hidden = orig[i]));
            return result;
          },
          { portal, isJeju }
        );
        assert.deepEqual(errors, [], rel + ' width ' + width + ' big ' + big + ': ' + JSON.stringify(errors));
      }
    }
    if (!portal) await onlyOne();
    console.log('Widths ' + sizes.length + ' passed · ' + rel);
  }
  assert.deepEqual(errors, []);
  console.log('No uncaught browser errors.');
} finally {
  if (browser) await browser.close();
  srv.closeAllConnections();
  srv.close();
}
