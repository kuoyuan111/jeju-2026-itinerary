import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const origin = 'https://jeju.test';
const encode = data => Buffer.from(JSON.stringify(data)).toString('base64');
const key = 'jeju-itinerary-edits';
const local = path => fileURLToPath(new URL(path, import.meta.url));
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, timezoneId: 'Asia/Taipei' });
  page.setDefaultTimeout(5000);
  const errors = [], dialogs = [], writes = [];
  let published = { title: '共同標題' }, remote = published;
  let rejectWrite = false, offline = false, accept = false;
  let holdWrite, holdLoad;
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => {
    dialogs.push(dialog.message());
    if (accept || dialog.type() === 'alert') await dialog.accept();
    else await dialog.dismiss();
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copied = value; } } });
    window.notices = [];
    window.Notification = class {
      static permission = 'granted';
      constructor(title, options) { window.notices.push(options.body); }
    };
  });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.host === 'api.github.com') {
      if (request.method() === 'GET') {
        assert.equal(url.searchParams.get('ref'), 'main');
        return route.fulfill({ json: { sha: 'current', encoding: 'base64', content: encode(remote) } });
      }
      const payload = request.postDataJSON();
      assert.equal(payload.sha, 'current');
      assert.equal(payload.branch, 'main');
      const body = JSON.parse(Buffer.from(payload.content, 'base64').toString());
      writes.push(body);
      if (holdWrite) await holdWrite;
      if (rejectWrite) return route.fulfill({ status: 409, json: {} });
      remote = body;
      return route.fulfill({ json: { content: { sha: 'next' } } });
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/itinerary-data.json') {
      if (holdLoad) await holdLoad;
      return offline ? route.abort() : route.fulfill({ json: published });
    }
    return route.fulfill({ path: local('.' + url.pathname) });
  });

  const ready = () => page.waitForSelector('html[data-itinerary-ready="true"]');
  const reload = async () => { await page.reload(); await ready(); };
  const state = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const value = field => page.locator('[data-editable="' + field + '"]').textContent();
  async function open(field) {
    if (!await page.locator('body.edit-mode').count()) await page.click('#editToggle');
    await page.locator('[data-editable="' + field + '"]').click();
    await page.locator('#editOverlay.show').waitFor();
  }
  async function save() {
    await page.click('#editOverlay .save-btn');
    await page.locator('#editOverlay').waitFor({ state: 'hidden' });
  }
  async function edit(field, text) {
    await open(field);
    await page.fill('#editInput', text);
    await save();
  }
  async function sync() {
    await page.click('#syncBtn');
    await page.waitForFunction(() => !document.querySelector('#syncBtn').textContent.includes('同步中'));
  }
  async function download(action) {
    const event = page.waitForEvent('download');
    await page.evaluate(action);
    return readFile(await (await event).path(), 'utf8');
  }
  const upload = data => page.setInputFiles('#importFileInput', {
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
  });

  await page.goto(origin + '/jeju-2026-original/index.html');
  await ready();
  assert.equal(await value('title'), published.title);
  assert.deepEqual((await state()).draft, {});
  assert.equal(await page.locator('.booking-item').count(), 2);
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ subtitle: '舊版草稿' })), key);
  await reload();
  assert.equal(await value('subtitle'), '舊版草稿');
  await edit('subtitle', '濟州島旅遊🌸');
  published = { title: '家人新標題' };
  await reload();
  assert.equal(await value('title'), published.title);
  assert.equal(await value('subtitle'), '濟州島旅遊🌸');
  offline = true;
  await reload();
  assert.equal(await value('title'), published.title);
  assert.equal(await value('subtitle'), '濟州島旅遊🌸');
  offline = false;
  console.log('Legacy migration, reload, remote refresh and offline cache passed');

  const backup = JSON.parse(await download(() => exportItineraryData()));
  assert.deepEqual(backup, { title: published.title, subtitle: '濟州島旅遊🌸' });
  await page.evaluate(() => shareItineraryLink());
  const copied = await page.evaluate(() => window.copied);
  assert.equal(new URL(copied).searchParams.get('share'), encode(backup));
  const shared = { subtitle: '濟州島旅遊🌸' };
  assert.ok(encode(shared).includes('+'));
  await page.goto(origin + '/index.html?other=1&share=' + encode(shared));
  await ready();
  await page.click('#shareConfirmOverlay .cancel-btn');
  assert.equal(new URL(page.url()).search, '?other=1');
  assert.equal(new URL(page.url()).pathname, '/jeju-2026-original/index.html');
  await edit('subtitle', '修改後');
  await page.goto(copied);
  await ready();
  await page.click('#shareConfirmOverlay .save-btn');
  await reload();
  assert.equal(await value('subtitle'), shared.subtitle);
  accept = true;
  await upload({ closing: '測試備份', restaurants: [] });
  await page.waitForFunction(() => document.querySelector('.bubble').textContent === '測試備份');
  await reload();
  assert.equal(await page.locator('.booking-item').count(), 0);
  await upload({ restaurants: [{ id: 1, day: 2, time: '25:90', name: '錯誤' }] });
  await page.waitForFunction(() => !document.querySelector('#importFileInput').value);
  assert.equal(await value('closing'), '測試備份');
  assert.ok(dialogs.at(-1).includes('匯入失敗'));
  await page.evaluate(() => resetEdits());
  assert.equal(await page.locator('.booking-item').count(), 2);
  assert.equal(await value('title'), published.title);
  accept = false;
  console.log('UTF-8 share, legacy plus sign, JSON round trip, invalid input and reset passed');

  await page.evaluate(() => localStorage.setItem('jeju-github-token', 'TEST-ONLY'));
  await edit('subtitle', '本機修改');
  remote = { ...published, closing: '遠端修改' };
  await sync();
  assert.deepEqual(writes[0], { ...published, subtitle: '本機修改', closing: '遠端修改' });
  await reload(); // Pages still serves the old document.
  assert.equal(await value('closing'), '遠端修改');
  assert.equal(await value('subtitle'), '本機修改');
  published = remote;
  await reload();
  await edit('title', '本機標題');
  remote = published = { ...remote, title: '另一個標題' };
  await reload();
  await sync();
  assert.equal(writes.length, 1);
  assert.match(dialogs.at(-1), /雙方都修改/);
  assert.equal(await value('title'), '本機標題');
  accept = true;
  await sync();
  assert.equal(writes.length, 1);
  assert.equal(await value('title'), remote.title);
  accept = false;
  await edit('closing', '修改 A');
  rejectWrite = true;
  await sync();
  assert.equal((await state()).draft.closing, '修改 A');
  assert.match(dialogs.at(-1), /遠端又有更新/);
  rejectWrite = false;
  let release;
  holdWrite = new Promise(resolve => { release = resolve; });
  const writing = page.waitForRequest(r => r.method() === 'PUT');
  await page.click('#syncBtn');
  await writing;
  await edit('closing', '修改 B');
  release();
  await page.waitForFunction(() => !document.querySelector('#syncBtn').textContent.includes('同步中'));
  assert.equal((await state()).draft.closing, '修改 B');
  assert.equal(remote.closing, '修改 A');
  published = remote;
  await reload();
  assert.equal(await value('closing'), '修改 B');
  console.log('Disjoint merge, stale Pages, conflicting edits, HTTP 409 and in-flight edits passed');

  holdLoad = new Promise(resolve => { release = resolve; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await edit('subtitle', '載入途中儲存');
  release();
  await ready();
  assert.equal(await value('subtitle'), '載入途中儲存');
  await open('subtitle');
  await page.fill('#tripStartDate', '2027-12-31');
  await save();
  await page.selectOption('#bookingDay', '2');
  await page.fill('#bookingTime', '18:30');
  await page.fill('#bookingName', '跨年,飯店');
  await page.fill('#bookingMemo', '中文備註'.repeat(15));
  await page.click('button[onclick="saveNewBooking()"]');
  await reload();
  assert.equal(await page.locator('.booking-item').count(), 3);
  assert.match(await value('day2'), /1\/1（六）/);
  const ics = await download(() => exportBookingCalendar());
  assert.match(ics, /DTSTART:20280101T093000Z/);
  assert.ok(ics.includes('SUMMARY:跨年\\,飯店'));
  assert.equal(ics.match(/TRIGGER:/g).length, 6);
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  await page.clock.install({ time: new Date('2028-01-01T07:30:00Z') });
  await reload();
  assert.equal(await page.evaluate(() => window.notices.length), 1);
  await page.clock.fastForward(90 * 60000);
  assert.equal(await page.evaluate(() => window.notices.length), 2);
  await page.clock.resume().catch(() => {});
  accept = true;
  await page.evaluate(() => deleteBooking(3));
  await reload();
  assert.equal(await page.locator('.booking-item').count(), 2);
  for (const width of [320, 390, 1320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  assert.deepEqual(errors, []);
  console.log('Delayed initialization, bookings, Korea time, ICS, both reminders and responsive layout passed');
} finally {
  await browser.close();
}
