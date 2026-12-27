// End-to-end checks for the illustrated and generated travel guides.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { previewServer } from '../tools/preview.mjs';

const server = previewServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const root = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const mac = 'macao-2027', jeju = 'jeju-2026';
const selected = new Set(process.argv.slice(2));
after(async () => {
  await browser.close();
  server.closeAllConnections();
  server.close();
});
function field(name, run) {
  if (process.argv.length > 2 && !selected.delete(name)) return;
  test(name, async () => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
      reducedMotion: 'reduce', locale: 'zh-TW', timezoneId: 'America/New_York',
    });
    ctx.setDefaultTimeout(7000);
    const errors = [];
    ctx.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)));
    await ctx.route('**/*', (r) => r.request().url().startsWith(root) ? r.continue() : r.abort());
    const p = await ctx.newPage();
    const loc = (s) => p.locator(s).first();
    const click = (s) => loc(s).click();
    const fill = (s, value) => loc(s).fill(value);
    const text = (s) => loc(s).innerText();
    const go = async (trip = mac, hash = '#home', page = p) => {
      await page.goto(root + (trip ? trip + '/' : '') + hash);
      if (trip) await page.locator('html.active').waitFor({ state: 'attached' });
    };
    const download = async (s) => {
      const [file] = await Promise.all([p.waitForEvent('download'), click(s)]);
      return fs.readFileSync(await file.path(), 'utf8');
    };
    try {
      await run({ ctx, p, loc, click, fill, text, go, download });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
}

field('search', async ({ go, p, fill, text }) => {
  await go();
  for (const term of ['ＪＸ２０５', '2027-01-29 偉龍馬路', 'Day 1 西翼', '第２天 熊貓', '1/30 熊貓', 'team lab']) {
    await fill('#stop-query', term);
    assert.ok(await p.locator('#stop-results li').count(), term);
  }
  await fill('#stop-query', 'D1 熊貓');
  assert.equal(await p.locator('#stop-results li').count(), 0);
  await p.keyboard.press('Escape');
  assert.equal(await text('#stop-count'), '');
  await go(jeju);
  for (const term of ['Day 4 牛島', '第 4 天 牛島', 'Ｄ４ 牛島', '07/07 牛島', 'TW688']) {
    await fill('#stop-query', term);
    assert.ok(await p.locator('#stop-results li').count(), term);
  }
});

field('alternates', async ({ go, p, loc, fill, click }) => {
  for (const [trip, term, next] of [[mac, '旅遊塔', 'dual'], [jeju, 'D4 中央地下街', 'rain']]) {
    await go(trip);
    await fill('#stop-query', term);
    assert.equal(await p.locator('#stop-results li').count(), 0);
    assert.equal(new URL(p.url()).hash, '#home');
    await click('#other-plans button');
    await p.waitForURL('**/#home~' + next);
    await loc('#stop-results button').waitFor();
    assert.equal(await loc('#stop-query').inputValue(), term);
    assert.equal(await p.locator('#other-plans').count(), 0);
    await click('#stop-results button');
    await p.waitForURL('**/#d*~' + next);
    await p.locator('.stop:focus').waitFor();
  }
});

field('destinations', async ({ go, p, click, loc, text }) => {
  await go(mac, '#d2');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async (s) => { window.sent = s; },
  }}));
  await click('[data-taxi="wynn"]');
  await click('.destination-tools button');
  const shared = await p.evaluate(() => window.sent);
  assert.match(shared, /永利皇宮[\s\S]*路氹[\s\S]*唔係澳門半島[\s\S]*https:\/\/www.google.com/);
  await click('#taxi-hotel');
  assert.match(decodeURIComponent(await loc('.destination-tools a').getAttribute('href')), /威尼斯人/);
  assert.equal(await text('.destination-tools p'), '');
  await go(jeju, '#places');
  await click('#places [data-place="ventimo"]');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await click('.destination-tools button');
  assert.match(await loc('.destination-tools textarea').inputValue(), /벤티모[\s\S]*map.naver.com/);
  await p.setViewportSize({ width: 320, height: 380 });
  assert.ok(await loc('#taxiCard').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await p.selectOption('#taxi-pick', 'airport');
  assert.equal(await p.locator('.destination-tools textarea').count(), 0);
  assert.match(decodeURIComponent(await loc('.destination-tools a').getAttribute('href')), /제주국제공항/);
});

field('place-image', async ({ p, go, click }) => {
  for (const [trip, hash, selector, key] of [
    [mac, '#d2', '[data-taxi="wynn"]', 'wynn'],
    [jeju, '#places', '#places [data-place="ventimo"]', 'ventimo'],
  ]) {
    await go(trip, hash);
    await click(selector);
    await p.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype, original = proto.fillText;
      window.drawn = [];
      proto.fillText = function (value, x, y, ...rest) {
        window.drawn.push([value, x + this.measureText(value).width, y, this.canvas.height]);
        return original.apply(this, [value, x, y, ...rest]);
      };
    });
    const [file] = await Promise.all([p.waitForEvent('download'), p.getByText('存地名圖').click()]);
    const blob = fs.readFileSync(await file.path());
    assert.equal(file.suggestedFilename(), trip + '-' + key + '.png');
    assert.equal(blob.readUInt32BE(16), 1080);
    const rows = await p.evaluate(() => window.drawn);
    assert.ok(rows.every(([, right, top, h]) => right <= 1080 && top < h - 35));
    assert.match(rows.map(([v]) => v).join(''), trip === mac ? /永利皇宮.*唔係澳門半島/ : /벤티모/);
  }
});

field('overnight', async ({ go, p, text, click, loc, fill }) => {
  await p.clock.setFixedTime(new Date('2026-07-11T16:00:00Z'));
  await go(jeju);
  assert.match(await text('#today-banner'), /跨日接續[\s\S]*Day 8[\s\S]*LJ763/);
  await click('#today-banner button');
  await loc('#d8 .is-now:focus').waitFor();
  await p.clock.setFixedTime(new Date('2026-07-11T16:16:00Z'));
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await click('.nav a[href="#home"]');
  assert.equal(await loc('#today-banner').isVisible(), false);
  await p.clock.setFixedTime(new Date('2027-01-29T16:05:00Z'));
  await go(mac, '#d1');
  await p.locator('#d1 .clock-edit').last().click();
  await fill('#clock-in', '23:55');
  await fill('#clock-out', '00:25');
  await click('#recordTime [type=submit]');
  await click('.nav a[href="#home"]');
  assert.match(await text('#today-banner'), /跨日接續.*Day 1/);
  await click('#home .quick-open');
  assert.match(await text('#quick-date'), /Day 1/);
  await click('#quick-close');
  await p.clock.setFixedTime(new Date('2027-01-29T16:26:00Z'));
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  assert.match(await text('#today-banner'), /今天是 Day 2/);
});

field('macao-films', async ({ ctx, p, go }) => {
  const requests = [];
  p.on('request', request => {
    if (request.url().endsWith('.mp4')) requests.push(request.url());
  });
  await go(mac, '#d3~art');
  assert.deepEqual(requests, []);
  for (const [panel, name] of [['home', 'itinerary.mp4'], ['d3', 'sunday.mp4']]) {
    const link = p.locator('#' + panel + ' .guide-film');
    const url = await link.evaluate(a => a.href);
    assert.equal(url, root + mac + '/' + name);
    const response = await ctx.request.head(url);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['content-type'], 'video/mp4');
    const size = fs.statSync(mac + '/' + name).size;
    assert.equal(Number(response.headers()['content-length']), size);
    const part = await ctx.request.get(url, { headers: { Range: 'bytes=4-7' } });
    assert.equal(part.status(), 206);
    assert.equal(part.headers()['content-range'], 'bytes 4-7/' + size);
    assert.equal((await part.body()).toString(), 'ftyp');
    const pastEnd = await ctx.request.get(url, { headers: { Range: 'bytes=' + size + '-' } });
    assert.equal(pastEnd.status(), 416);
  }
  const worker = await ctx.request.get(root + mac + '/sw.js');
  assert.doesNotMatch(await worker.text(), /\.mp4/);
  await p.locator('#d3 [data-choice=early]').click();
  assert.equal(await p.locator('#d3 .guide-film').isVisible(), false);
});

field('clock-backup', async ({ p, go, click, loc, fill, download, text }) => {
  await go(mac, '#d3~dual');
  const change = async (at) => {
    const field = p.locator('#d3 input[id^="departure-"]:visible');
    await field.fill(at);
    await field.press('Enter');
  };
  await change('10:48');
  await click('.nav a[href="#prep~dual"]');
  const backup = async () => {
    p.once('dialog', (d) => d.accept());
    return JSON.parse(Buffer.from(await download('#vault-download'), 'base64'));
  };
  const basic = await backup();
  assert.ok(!('clocks' in basic));
  await click('#backup-clocks');
  const full = await backup();
  assert.equal(full.clocks['d3-dual'].actual[0], 648);
  assert.equal(Object.keys(full.clocks).length, 12);
  assert.ok(!('notes' in full));
  await click('.nav a[href="#d3~dual"]');
  await change('10:55');
  await click('.nav a[href="#prep~dual"]');
  await click('#vault-import-toggle');
  const load = async (data) => {
    await fill('#vault-import-text', Buffer.from(JSON.stringify(data)).toString('base64'));
    await click('#vault-import-apply');
  };
  const invalid = structuredClone(full);
  invalid.clocks['d3-dual'].actual[1] = 620;
  await load(invalid);
  assert.match(await text('#vault-status'), /未覆蓋/);
  p.once('dialog', (d) => d.accept());
  await load(full);
  await click('.nav a[href="#d3~dual"]');
  assert.equal(await loc('#d3 input[id^="departure-"]:visible').inputValue(), '10:48');
  await click('#d3 [data-choice=regular]');
  await click('[data-afternoon=art]');
  await change('10:51');
  await click('.nav a[href="#prep~art"]');
  await click('#vault-import-toggle');
  const legacy = structuredClone(full);
  for (const key of ['d3-art','d3-photo','d3-rest']) delete legacy.clocks[key];
  const partial = structuredClone(legacy);
  delete partial.clocks['d3-dual'];
  await load(partial);
  assert.match(await text('#vault-status'), /未覆蓋/);
  legacy.clocks['d3-dual'].actual[0] = 650;
  p.once('dialog', d => d.accept());
  await load(legacy);
  await p.reload();
  await click('.nav a[href="#d3~art"]');
  assert.equal(await loc('#d3 input[id^="departure-"]:visible').inputValue(), '10:51');
  await click('#d3 [data-choice=dual]');
  assert.equal(await loc('#d3 input[id^="departure-"]:visible').inputValue(), '10:50');
  await p.reload();
  assert.equal(await loc('#d3 input[id^="departure-"]:visible').inputValue(), '10:50');
});

field('now', async ({ go, p, click, text, loc, fill }) => {
  await p.clock.setFixedTime(new Date('2026-07-11T16:02:00Z'));
  await p.setViewportSize({ width: 320, height: 560 });
  await go(jeju, '#d8');
  await click('#larger');
  await p.locator('#d8 .guide-edit').last().click();
  assert.match(await text('.time-plan'), /濟州 22:15.*桃園 次日 00:15/);
  await click('[data-now=start]');
  assert.equal(await loc('.guide-time [name=start]').inputValue(), '01:02');
  assert.ok(await loc('[name=startNext]').isChecked());
  await fill('.guide-time [name=start]', '22:39');
  await loc('[name=startNext]').uncheck();
  await click('[data-now=end]');
  assert.equal(await loc('.guide-time [name=end]').inputValue(), '00:02');
  assert.ok(await loc('[name=endNext]').isChecked());
  assert.ok(await loc('.guide-time').evaluate((d) => d.scrollWidth <= d.clientWidth));
  await click('.guide-time [type=submit]');
  assert.match(await p.locator('#d8 .guide-report').last().innerText(), /22:39.*次日 00:02/);
  await go(jeju, '#d1');
  await click('#d1 .guide-edit');
  await click('[data-now=start]');
  assert.match(await text('.time-error'), /核對日期/);
});

field('quick-sync', async ({ ctx, p, go, click, loc }) => {
  const other = await ctx.newPage();
  await go(jeju, '#d7');
  await go(jeju, '#d7', other);
  await click('#d7 .quick-open');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (value) => { window.copied = value; },
  }}));
  await other.locator('#d7 .guide-edit').first().click();
  await other.fill('.guide-time [name=start]', '10:37');
  await other.click('.guide-time [type=submit]');
  await p.locator('#quick-list .guide-actual').filter({ hasText: '10:37' }).waitFor();
  await click('#copy-adjusted');
  assert.match(await p.evaluate(() => window.copied), /實際開始 10:37/);
  await click('#copy-day');
  assert.doesNotMatch(await p.evaluate(() => window.copied), /10:37/);
  await go(mac, '#d2');
  await go(mac, '#d2', other);
  await click('#d2 .quick-open');
  await loc('#quick-list button').focus();
  await other.locator('#d2 .clock-edit').first().click();
  await other.fill('#clock-in', '09:33');
  await other.click('#recordTime [type=submit]');
  await p.locator('#quick-list li:first-child small').filter({ hasText: '09:33' }).waitFor();
  assert.ok(await loc('#quick-list button').evaluate((b) => document.activeElement === b));
});

field('day-calendar', async ({ go, p, click, download }) => {
  await go(mac, '#d3~dual');
  await click('#d3 .quick-open');
  const ics = async () => (await download('#daily-calendar button')).replaceAll('\r\n ', '');
  const lunch = await ics();
  assert.match(lunch, /旋轉餐廳/);
  assert.doesNotMatch(lunch, /JX205/);
  await click('#quick-days button:nth-child(5)');
  const home = await ics();
  assert.equal(home.match(/BEGIN:VEVENT/g).length, 5);
  assert.match(home, /正門大堂/);
  assert.doesNotMatch(home, /旋轉餐廳/);
  await go(jeju, '#d8');
  await click('#d8 .quick-open');
  const korea = await ics();
  assert.match(korea, /DTEND:20260711T161500Z/);
  await click('#quick-days button:nth-child(7)');
  assert.doesNotMatch(await ics(), /貝果|LJ763/);
  assert.equal(await p.locator('#daily-calendar').count(), 1);
});

field('cash-tabs', async ({ go, p, ctx, loc, fill, click, text }) => {
  const second = await ctx.newPage();
  await go(mac, '#rides');
  await go(mac, '#rides', second);
  async function receipt(page, name, value) {
    await page.fill('#cash-form [name=item]', name);
    await page.fill('#cash-form [name=amt]', value);
    await page.click('#cash-form [type=submit]');
  }
  await receipt(p, '午餐', '130');
  await second.locator('.cash-name').filter({ hasText: '午餐' }).waitFor();
  await second.click('.cash-name');
  await second.fill('#cash-form [name=amt]', '99');
  await receipt(p, '車資', '12');
  await second.locator('.cash-name').filter({ hasText: '車資' }).waitFor();
  assert.equal(await second.inputValue('#cash-form [name=amt]'), '99');
  await p.locator('.cash-name').last().click();
  await fill('#cash-form [name=amt]', '120');
  await click('#cash-form [type=submit]');
  await second.locator('#cash-form [type=submit]:disabled').waitFor();
  assert.match(await second.innerText('#cash-error'), /核對草稿/);
  assert.equal(await second.inputValue('#cash-form [name=amt]'), '99');
  await second.click('#cash-cancel');
  await receipt(second, '早餐', '13');
  await p.locator('#cash-total').filter({ hasText: 'MOP 145' }).waitFor();
  await click('.cash-del');
  await second.locator('#cash-total').filter({ hasText: 'MOP 132' }).waitFor();
  await second.fill('#cash-start', '800');
  await loc('#cash-undo').waitFor({ state: 'hidden' });
  assert.match(await text('#cash-summary'), /MOP 668/);
  await p.reload();
  assert.equal(await p.locator('.cash-name').count(), 2);
});

field('cash-clear', async ({ go, p, click, fill, loc, text }) => {
  await go(mac, '#rides');
  async function add(day, name) {
    await p.selectOption('#cash-form [name=day]', day);
    await fill('#cash-form [name=item]', name);
    await fill('#cash-form [name=amt]', '10');
    await click('#cash-form [type=submit]');
  }
  await add('D2', '甲');
  await add('D3', '乙');
  await add('D2', '丙');
  await p.selectOption('#cash-filter', 'D2');
  assert.match(await text('#cash-clear'), /D2.*2 筆/);
  let message;
  p.once('dialog', async (d) => { message = d.message(); await d.accept(); });
  await click('#cash-clear');
  assert.match(message, /D2.*2 筆/);
  assert.ok(await loc('#cash-clear').isHidden());
  await p.selectOption('#cash-filter', '');
  assert.equal(await text('.cash-name'), '乙 · 修改');
  await add('D4', '丁');
  await click('#cash-undo');
  assert.equal(await loc('#cash-filter').inputValue(), 'D2');
  await p.selectOption('#cash-filter', '');
  assert.deepEqual(await p.locator('.cash-name').allTextContents(), ['丁', '丙', '乙', '甲'].map((s) => s + ' · 修改'));
});

field('receipt-filter', async ({ go, p, loc, fill, click, text, download }) => {
  for (const trip of [mac, jeju]) {
    const m = trip === mac;
    await go(trip, m ? '#rides' : '#cash');
    const list = m ? '#cash-list' : '#ledger';
    for (const [name, cash] of [['車 資', true], ['車資2', false], ['門票', false]]) {
      await fill(m ? '#cash-form [name=item]' : '#expense-item', name);
      await fill(m ? '#cash-form [name=amt]' : '#amount', '20');
      await p.selectOption(m ? '#cash-form [name=pay]' : '#pay', m ? (cash ? 'cash' : 'card') : (cash ? '現金' : '刷卡'));
      await click(m ? '#cash-form [type=submit]' : '#add-expense [type=submit]');
    }
    await click('.receipt-filter summary');
    await fill('.receipt-filter input', '車資');
    assert.equal(await p.locator(list + ' li').count(), 2);
    await p.selectOption('.receipt-filter select', '刷卡');
    assert.equal(await p.locator(list + ' li').count(), 1);
    assert.match(await text(list), /車資2/);
    const csv = await download(m ? '#cash-csv' : '#expense-csv');
    assert.match(csv, /車資2/);
    assert.doesNotMatch(csv, /門票|車 資/);
    p.once('dialog', (d) => d.accept());
    await click(m ? '#cash-clear' : '#clear-filtered');
    assert.match(await text('.receipt-filter summary'), /0 \/ 2/);
    await click('.receipt-filter button');
    assert.equal(await p.locator(list + ' li').count(), 2);
    assert.ok(await loc(list).isVisible());
    await click(m ? '#cash-undo' : '#undo');
    assert.equal(await p.locator(list + ' li').count(), 3);
  }
});

field('split', async ({ p, go, click, fill, text, loc }) => {
  for (const m of [true, false]) {
    await go(m ? mac : jeju, m ? '#rides' : '#cash');
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (value) => { window.copied = value; },
    }}));
    await fill(m ? '#cash-form [name=item]' : '#expense-item', '私人的名稱');
    await fill(m ? '#cash-form [name=amt]' : '#amount', '100');
    await click(m ? '#cash-form [type=submit]' : '#add-expense [type=submit]');
    await click('.bill-split summary');
    await fill('.bill-split input', '3');
    const value = await text('.bill-split p');
    assert.match(value, m ? /MOP 33\.33.*MOP 33\.34/ : /KRW 33.*KRW 34/);
    await click('.bill-split button');
    assert.equal(await p.evaluate(() => window.copied), value);
    assert.doesNotMatch(value, /私人的名稱/);
    await fill('.bill-split input', '0');
    assert.ok(await loc('.bill-split button').isDisabled());
  }
});

field('daily-limit', async ({ go, p, click, fill, loc, text, download }) => {
  await go(mac, '#rides');
  assert.ok(await loc('#cash-limit').isHidden());
  await p.selectOption('#cash-filter', 'D3');
  await fill('#cash-limit', '90.25');
  await fill('#cash-form [name=item]', '午餐');
  await fill('#cash-form [name=amt]', '115.5');
  await click('#cash-form [type=submit]');
  assert.match(await text('#cash-compare'), /自訂預算 MOP 90.25.*超過 MOP 25.25/);
  await p.selectOption('#cash-filter', 'D4');
  assert.equal(await loc('#cash-limit').inputValue(), '');
  await fill('#cash-limit', '0');
  await p.selectOption('#cash-filter', '');
  assert.match(await text('#cash-compare'), /未設定的日期/);
  await click('.nav a[href="#prep"]');
  p.once('dialog', (d) => d.accept());
  const backup = JSON.parse(Buffer.from(await download('#vault-download'), 'base64'));
  assert.deepEqual(backup.cash.limits, { D3: 90.25, D4: 0 });
  await go(mac, '#rides~dual');
  await p.reload();
  await p.selectOption('#cash-filter', 'D3');
  assert.equal(await loc('#cash-limit').inputValue(), '90.25');
  await fill('#cash-limit', '');
  assert.match(await text('#cash-compare'), /^行程預估 MOP/);
});

field('rates', async ({ go, ctx, p, fill, click, loc, text }) => {
  await go();
  const other = await ctx.newPage();
  await go(mac, '#rides', other);
  await click('#calcBtn');
  await fill('#rate-mop-twd', '4.123');
  await fill('#calc-mop', '100');
  assert.equal(await loc('#calc-twd').inputValue(), '412');
  await other.locator('#rides .estimate').filter({ hasText: '4.123' }).waitFor();
  await fill('#rate-mop-twd', '');
  assert.ok(await loc('#calc-log').isDisabled());
  assert.equal(await loc('#calc-twd').inputValue(), '');
  assert.match(await text('#calc-tip'), /上次有效/);
  await click('#calc-close');
  await p.reload();
  await click('#calcBtn');
  assert.equal(await loc('#rate-mop-twd').inputValue(), '4.123');
  await fill('#calc-hkd', '-22');
  assert.equal(await loc('#calc-mop').inputValue(), '');
  assert.ok(await loc('#calc-log').isDisabled());
});

field('log-day', async ({ p, go, click, fill, loc }) => {
  await go(mac, '#d3~dual');
  const initial = await loc('#d3 .day-spend').evaluate((button) => {
    button.click();
    return [location.hash, document.getElementById('cash-filter').value];
  });
  assert.deepEqual(initial, ['#rides~dual', 'D3']);
  await p.waitForURL('**/#rides~dual');
  assert.equal(await loc('#cash-filter').inputValue(), 'D3');
  await fill('#cash-form [name=item]', '餐費');
  await p.selectOption('#cash-filter', 'D2');
  assert.equal(await loc('#cash-form [name=day]').inputValue(), 'D3');
  await click('#cash-back');
  await p.waitForURL('**/#d3~dual');
  await click('.nav a[href="#d4~dual"]');
  await click('#d4 .quick-open');
  await p.getByText('當日記帳', { exact: true }).click();
  await p.waitForURL('**/#rides~dual');
  await loc('#cash-back').waitFor();
  assert.equal(await loc('#cash-form [name=item]').inputValue(), '餐費');
  assert.equal(await loc('#cash-form [name=day]').inputValue(), 'D3');
  await p.clock.setFixedTime(new Date('2026-07-08T03:00:00Z'));
  await go(jeju, '#cash');
  assert.equal(await loc('#expense-day').inputValue(), 'south');
  await fill('#amount', '2500');
  await p.selectOption('#expense-filter', { index: 1 });
  assert.equal(await loc('#expense-day').inputValue(), 'south');
  await click('.nav a[href="#d2"]');
  await click('#d2 [data-spend]');
  assert.equal(await loc('#expense-day').inputValue(), 'south');
  assert.equal(await loc('#amount').inputValue(), '2500');
});

field('booking-tabs', async ({ go, ctx, p, loc, fill }) => {
  const other = await ctx.newPage();
  for (const trip of [mac, jeju]) {
    await go(trip, '#prep');
    await go(trip, '#prep', other);
    if (trip === jeju) {
      await p.click('#bookings summary');
      await other.click('#bookings summary');
    }
    const hotel = trip === mac ? '[data-vault=hotel]' : '[data-booking=lodging]';
    const flight = trip === mac ? '[data-vault=flight]' : '[data-booking=transport]';
    await fill(hotel, 'FIRST');
    await other.waitForFunction((s) => document.querySelector(s).value === 'FIRST', hotel);
    await other.fill(flight, 'BOOKING');
    await other.fill(hotel, 'SECOND');
    await loc('.booking-conflict').waitFor();
    assert.equal(await loc(hotel).inputValue(), 'FIRST');
    assert.equal(await loc(flight).inputValue(), 'BOOKING');
    await p.getByRole('button', { name: '讀取最新版本' }).click();
    assert.equal(await loc(hotel).inputValue(), 'SECOND');
    await other.fill(hotel, 'THIRD');
    await loc('.booking-conflict').waitFor();
    await fill(hotel, 'MY-VERSION');
    await p.getByRole('button', { name: '儲存我的版本' }).click();
    await p.reload();
    assert.equal(await loc(hotel).inputValue(), 'MY-VERSION');
    assert.equal(await loc(flight).inputValue(), 'BOOKING');
  }
});

field('search-card', async ({ go, p, fill, loc, text, click }) => {
  for (const plan of ['', '~early', '~dual', '~race', '~science']) {
    await go(mac, '#home' + plan);
    await fill('#stop-query', 'Ｄ２ 熊貓');
    assert.equal(await p.locator('#stop-results li').count(), 1);
    await loc('#stop-results [aria-label*="給司機看"]').click();
    assert.match(await text('#taxi-main'), /大熊貓/);
    await click('#taxi-close');
    await fill('#stop-query', '威尼斯人至石排灣');
    assert.equal(await p.locator('#stop-results li').count(), 1);
    await fill('#stop-query', 'team lab');
    assert.equal(await p.locator('#stop-results li').count(), plan === '~dual' ? 2 : 1);
  }
  await go(jeju);
  await fill('#stop-query', '우도');
  await loc('#stop-results [aria-label*="地名卡"]').click();
  assert.match(await text('#taxi-main'), /우도/);
});

field('packing', async ({ go, p, click, loc, fill, text, download }) => {
  for (const trip of [mac, jeju]) {
    await go(trip, '#prep');
    await click('.personal-pack summary');
    assert.equal(await p.locator('.personal-pack li').count(), 0);
    const item = trip + ' <插頭>';
    await fill('.personal-pack form input', item);
    await p.keyboard.press('Enter');
    await click('.personal-pack label');
    await fill('.personal-pack form input', item);
    await click('.personal-pack form button');
    assert.match(await text('.personal-pack [role=status]'), /尚未加入/);
    await click('.personal-pack li button');
    await click('.personal-pack ul + button');
    assert.match(await text('.personal-pack summary'), /1 \/ 1/);
    if (trip === jeju) await click('#bookings summary');
    p.once('dialog', (d) => d.accept());
    const backup = JSON.parse(Buffer.from(await download(trip === mac ? '#vault-download' : '[data-backup=file]'), 'base64'));
    assert.deepEqual((backup.values || backup).packing, [{ text: item, done: true }]);
    await p.reload();
    assert.ok(await loc('.personal-pack li input').isChecked());
    await p.emulateMedia({ media: 'print' });
    assert.ok(await loc('.personal-pack').isHidden());
    await p.emulateMedia({ media: 'screen' });
    if (trip === jeju) {
      await click('#guide-share-open');
      assert.ok(!(await download('#share-file')).includes('插頭'));
    }
  }
});

field('quick-kit', async ({ p, go, click, loc, text, ctx }) => {
  const tab = await ctx.newPage();
  for (const trip of [mac, jeju]) {
    const hash = trip === mac ? '#d3~dual' : '#d3';
    await go(trip, hash);
    await go(trip, hash, tab);
    await click('#d3 .quick-open');
    await click('#quick-kit summary');
    if (trip === mac) assert.match(await text('#quick-kit'), /旋轉餐廳/);
    await click('#quick-kit label');
    assert.match(await text('#quick-kit summary'), /1 \/ /);
    await tab.locator('#d3 .day-kit summary:visible').first().click();
    await tab.locator('#d3 .day-kit input:visible').nth(1).check();
    await p.locator('#quick-kit summary').filter({ hasText: '2 /' }).waitFor();
    await click('#quick-days button:nth-child(2)');
    assert.match(await text('#quick-kit summary'), /0 \/ /);
    assert.ok(!await loc('#quick-kit').evaluate((n) => n.open));
    await p.keyboard.press('Escape');
    assert.ok(await loc('#d3 .day-kit input').isChecked());
  }
});

field('other-stars', async ({ ctx, go, p, loc, click }) => {
  const other = await ctx.newPage();
  for (const [trip, target, marker] of [[mac, '#d3~dual', '旋轉餐廳'], [jeju, '#d4~rain', '中央地下街']]) {
    await go(trip);
    await go(trip, target, other);
    const starred = other.locator('main > .panel:visible .stop:visible').filter({ hasText: marker });
    await starred.locator('h4').filter({ hasText: marker }).first().locator('..').locator('.save-place').click();
    if (trip === mac) await click('#favorite-list summary');
    await p.locator('.other-favorite').filter({ hasText: marker }).waitFor();
    assert.equal(new URL(p.url()).hash, '#home');
    await click('.other-favorite');
    await p.waitForURL('**/' + target);
    await p.locator('.stop:focus h4').filter({ hasText: marker }).waitFor();
    assert.equal(await loc('.stop:focus .save-place').getAttribute('aria-pressed'), 'true');
  }
});

field('weather', async ({ p, go, text, ctx, loc, click }) => {
  const weather = 'https://api.open-meteo.com/**';
  await p.clock.setFixedTime(new Date('2027-01-29T15:53Z'));
  await p.route(weather, (r) => r.fulfill({ json: { daily: {
    time: ['2027-01-29', '2027-01-30', '2027-01-31'],
    temperature_2m_min: [15, 16, 17], temperature_2m_max: [22, 24, 26], weather_code: [0, 61, 1],
  } } }));
  await go(mac, '#home~dual');
  await loc('#weather-list li').waitFor();
  assert.equal(await p.locator('#weather-list li').count(), 3);
  await p.unroute(weather);
  await p.clock.setFixedTime(new Date('2027-01-29T17:10Z'));
  await ctx.setOffline(true);
  await p.locator('#weather-meta').filter({ hasText: '上次預報' }).waitFor();
  assert.equal(await p.locator('#weather-list li').count(), 2);
  assert.ok(await loc('#weather-refresh').isDisabled());
  await click('#weather-list button');
  await p.waitForURL('**/#d2~dual');
  await loc('#d2').waitFor();
  await click('.nav a[href="#home~dual"]');
  await loc('#weather-card').waitFor();
  await p.clock.setFixedTime(new Date('2027-01-30T17:00Z'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.ok(await loc('#weather-card').isHidden());
});

field('offline-map', async ({ ctx, go, p, loc, click, text }) => {
  await go();
  await ctx.setOffline(true);
  await click('.nav a[href="#d2"]');
  await loc('#d2 .route-map .caption').filter({ hasText: '目前離線' }).waitFor();
  assert.match(await text('#d2 .route-map .caption'), /目前離線/);
  await click('#d2 .route-list [aria-label*="大熊貓"]');
  assert.match(await text('#taxi-main'), /熊貓/);
  await click('#taxi-close');
  assert.ok(await loc('#d2 .map-retry').isDisabled());
  await p.route('https://unpkg.com/**', (r) => r.fulfill({
    path: 'node_modules/leaflet/dist/' + r.request().url().split('/').pop(),
  }));
  await p.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ path: 'dist/site/icon-192.png' }));
  await ctx.setOffline(false);
  await loc('#d2 .day-map[data-base=online] img.leaflet-tile-loaded').waitFor();
  await loc('#d2 .leaflet-marker-icon').waitFor();
  await ctx.setOffline(true);
  await loc('#d2 .day-map[data-base=local] canvas.leaflet-tile-loaded').waitFor();
  await loc('#d2 .route-list [aria-label*="離線司機卡"]').waitFor();
  assert.equal(await p.locator('#d2 .map-retry').count(), 1);
  await ctx.setOffline(false);
  await go(jeju, '#d4');
  await ctx.setOffline(true);
  await loc('#d4 .guide-route button:disabled').waitFor();
  await click('#d4 .route-preview button');
  await loc('#taxiCard').waitFor();
});

field('today-shortcut', async ({ go, p, loc, click, text }) => {
  await p.clock.setFixedTime(new Date('2027-01-29T16:01Z'));
  await go(mac, '#d4~dual');
  await go(jeju, '#d4~rain');
  await go('', '');
  assert.match(await text('[data-trip="macao-2027"] .trip-state'), /第 2 天/);
  assert.match(await text('#today-trips'), /澳門.*Day 2.*雙館版/);
  assert.match(await text('[data-trip="jeju-2026"] .trip-state'), /已結束/);
  assert.match(await text('#continue'), /濟州島.*Day 4.*雨/);
  assert.equal(await p.locator('#resume-trips a').count(), 2);
  await click('#today-trips a');
  await p.waitForURL('**/macao-2027/index.html#d2~dual');
  await go('', '');
  await p.evaluate(() => {
    localStorage.setItem('family-guide:jump:macao-2027', '#d95~garbage');
    window.dispatchEvent(new Event('storage'));
  });
  assert.equal(await loc('#today-trips a').getAttribute('href'), './macao-2027/index.html#d2');
  await p.clock.setFixedTime(new Date('2027-01-28T15:59Z'));
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.match(await text('[data-trip="macao-2027"] .trip-state'), /還有 1 天/);
  assert.equal(await p.locator('#today-trips a').count(), 0);
});

field('custom-prompt', async ({ go, ctx, p, loc, click, text, fill }) => {
  await go('', '#create-trip');
  await ctx.setOffline(true);
  await fill('#city-prompt', '保留我的原稿');
  await click('[data-prompt="custom"]');
  await fill('#prompt-city', '   ');
  await fill('#prompt-start', '2028-02-28');
  await fill('#prompt-days', '3');
  await click('#make-prompt');
  assert.equal(await loc('#city-prompt').inputValue(), '');
  await fill('#prompt-city', '京都');
  await loc('#prompt-mode').selectOption({ label: '大眾運輸與步行' });
  await fill('#prompt-wishes', '兩大一小，午休 <b>1h</b>');
  await click('#make-prompt');
  const prompt = await loc('#city-prompt').inputValue();
  assert.match(prompt, /京都.*2028-02-28 至 2028-03-01.*3 天/);
  assert.match(prompt, /大眾運輸與步行.*午休 <b>1h<\/b>/);
  assert.match(prompt, /先讀 AI-START.md/);
  assert.doesNotMatch(prompt, /福岡|大阪|濟州島|Asia\/Tokyo/);
  await click('[data-prompt="change"]');
  assert.equal(await loc('#city-prompt').inputValue(), '保留我的原稿');
  await click('[data-prompt="custom"]');
  assert.equal(await loc('#city-prompt').inputValue(), prompt);
  await fill('#prompt-days', '91');
  await click('#make-prompt');
  assert.equal(await loc('#city-prompt').inputValue(), prompt);
  await fill('#prompt-days', '1');
  await click('#make-prompt');
  assert.match(await text('#prompt-hint'), /一日遊/);
  await fill('#prompt-days', '3');
  await fill('#prompt-start', '2028-12-31');
  await click('#make-prompt');
  assert.match(await text('#prompt-hint'), /2029-01-02/);
  await fill('#city-prompt', '手改草稿');
  p.once('dialog', (dialog) => dialog.dismiss());
  await click('#make-prompt');
  assert.equal(await loc('#city-prompt').inputValue(), '手改草稿');
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /京都|午休/);
  for (const width of [320, 390, 720, 1000]) {
    await p.setViewportSize({ width, height: 820 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
  }
});

field('prompt-text', async ({ p, go, loc, fill, click, text, download, ctx }) => {
  await go('', '#create-trip');
  await p.evaluate(() => localStorage.setItem('private', 'SECRET_FAMILY_SAMPLE'));
  await ctx.setOffline(true);
  const draft = '京都春季\n4 天，請排雨備\n<em>草稿</em> ✈';
  await fill('#city-prompt', draft);
  assert.equal(await download('#prompt-save'), draft);
  await click('#reset-prompt');
  await fill('#city-prompt', draft);
  assert.equal(await loc('#prompt-undo').isVisible(), false);
  await click('#reset-prompt');
  assert.match(await loc('#city-prompt').inputValue(), /福岡/);
  await click('#prompt-undo');
  assert.equal(await loc('#city-prompt').inputValue(), draft);
  await click('[data-prompt="new"]');
  const event = p.waitForEvent('filechooser');
  await click('#prompt-read');
  const chooser = await event;
  await chooser.setFiles({ name: 'draft.TXT', mimeType: 'text/plain', buffer: Buffer.from(draft) });
  await p.locator('#prompt-result').filter({ hasText: /已讀入/ }).waitFor();
  assert.equal(await loc('#city-prompt').inputValue(), draft);
  assert.equal(await p.locator('.creator em').count(), 0);
  await click('[data-prompt="change"]');
  assert.equal(await loc('#prompt-undo').isVisible(), false);
  await click('[data-prompt="new"]');
  await click('#prompt-undo');
  assert.match(await loc('#city-prompt').inputValue(), /大阪/);
  for (const buffer of [Buffer.from([0xff, 0x02]), Buffer.alloc(1024 * 1024 + 1, 65)]) {
    await loc('#prompt-file').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer });
    await p.locator('#prompt-result').filter({ hasText: '原稿已保留' }).waitFor();
    assert.match(await loc('#city-prompt').inputValue(), /大阪/);
    await fill('#city-prompt', '大阪');
  }
  await fill('#city-prompt', '  ');
  await click('#prompt-save');
  assert.match(await text('#prompt-result'), /先填寫/);
  assert.equal(await p.evaluate(() => localStorage.getItem('private')), 'SECRET_FAMILY_SAMPLE');
});

field('quick-back', async ({ go, p, loc, click, fill, text }) => {
  for (const trip of [mac, jeju]) {
    const m = trip === mac;
    await p.setViewportSize({ width: 320, height: 650 });
    await go(trip, '#d2');
    await click('.nav a[href="#d3"]');
    await click('#d3 .quick-open');
    await click('#quick-size');
    assert.equal(await loc('#quick').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    if (m) {
      assert.match(await text('#quick-date small'), /科學館/);
      assert.match(await loc('#quick-days [aria-pressed=true]').getAttribute('aria-label'), /Day 3/);
    }
    await p.goBack();
    await loc('#d2').waitFor();
    assert.ok(await loc('#quick').isHidden());
    await p.goForward();
    await loc('#d3').waitFor();
    assert.ok(await loc('#quick').isHidden());
    await go(trip, m ? '#rides' : '#cash');
    await fill(m ? '#cash-form [name=item]' : '#expense-item', '午餐');
    await fill(m ? '#cash-form [name=amt]' : '#amount', '100');
    await click(m ? '#cash-form [type=submit]' : '#add-expense [type=submit]');
    await click('.receipt-filter summary');
    await click('.bill-split summary');
    for (const width of [320, 390, 520, 960]) {
      await p.setViewportSize({ width, height: 820 });
      const size = await loc('.receipt-filter').evaluate((el) => {
        const row = (s) => el.querySelector(s).getBoundingClientRect().top;
        return [row('select') === row('button'), el.scrollWidth <= el.clientWidth];
      });
      assert.deepEqual(size, [true, true]);
    }
  }
});

field('prompt-private', async ({ go, p, loc, click, fill }) => {
  await go('', '#create-trip');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (s) => { window.outbound = s; },
  }}));
  let downloads = 0;
  p.on('download', () => { downloads++; });
  for (const data of [
    { v: 2, tripId: mac, vault: { flight: '測試訂位' }, cash: {}, checks: [] },
    { v: 1, tripId: jeju, start: '2026-07-04', diary: true, values: { notes: '測試備忘' } },
  ]) {
    const code = Buffer.from(JSON.stringify(data)).toString('base64');
    await fill('#city-prompt', '待編輯的草稿');
    await loc('#prompt-file').setInputFiles({
      name: 'renamed.txt', mimeType: 'text/plain', buffer: Buffer.from(code),
    });
    await loc('#prompt-result').filter({ hasText: '偵測到手帳私人備份' }).waitFor();
    assert.equal(await loc('#city-prompt').inputValue(), '待編輯的草稿');
    await fill('#city-prompt', '附上資料\n' + code + '\n請規劃行程');
    await click('#copy-prompt');
    await loc('#prompt-result').filter({ hasText: '偵測到手帳私人備份' }).waitFor();
    assert.equal(await p.evaluate(() => window.outbound), undefined);
    await fill('#city-prompt', JSON.stringify(data));
    await click('#prompt-save');
    await loc('#prompt-result').filter({ hasText: '偵測到手帳私人備份' }).waitFor();
  }
  assert.equal(downloads, 0);
});

// Even an unknown filter must register a test so node:test runs the server and browser cleanup.
if (selected.size) test('requested scenarios exist', () => assert.fail('Unknown test ' + [...selected]));
