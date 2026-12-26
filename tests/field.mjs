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
  assert.equal(selected.size, 0, 'Unknown test ' + [...selected]);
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
