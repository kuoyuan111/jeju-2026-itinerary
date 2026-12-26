// Optional cross-browser smoke test. Stop the HTTP server to exercise a real origin outage.
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { previewServer } from '../tools/preview.mjs';

for (const engine of [chromium, webkit, firefox]) {
  const server = previewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 768 },
      hasTouch: true,
      reducedMotion: 'reduce',
      locale: 'zh-TW',
    });
    await ctx.route('**/*', (route) =>
      route.request().url().startsWith(url) ? route.continue() : route.abort()
    );
    const p = await ctx.newPage();
    p.setDefaultTimeout(25000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const click = (s) => p.locator(s).first().click();
    const useDock = async () => {
      const link = p.locator('.more .travel-switch');
      const box = await link.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.y > 690, 'bottom travel switch');
      await link.tap();
      await p.locator('#travel-picker[open]').waitFor();
      assert.equal(await p.locator('.destination-stamp:visible').count(), 2);
    };
    await p.goto(url);
    await p.locator('#offline-home').filter({ hasText: '首頁可離線' }).waitFor();
    await click('.jump-create');
    await p.locator('#city-prompt').waitFor();
    assert.match(await p.locator('#city-prompt').inputValue(), /福岡/);
    await click('[data-prompt="custom"]');
    await p.fill('#prompt-city', '京都');
    await p.fill('#prompt-start', '2028-12-31');
    await p.fill('#prompt-days', '3');
    await click('#make-prompt');
    assert.match(await p.locator('#city-prompt').inputValue(), /京都.*2029-01-02/);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
    for (const id of ['jeju-2026', 'macao-2027']) {
      const item = '[data-offline="' + id + '"]';
      await click(item);
      await p.locator('[data-state="ready"] ' + item).waitFor();
    }
    server.close();
    server.closeAllConnections();
    await p.goto(url + 'index.html?cached=1');
    await p.waitForFunction(() => document.querySelectorAll('[data-state="ready"]').length === 2);
    await click('[data-trip="jeju-2026"]');
    await p.waitForURL('**/jeju-2026/index.html#home');
    await p.locator('#offline-status').filter({ hasText: /可離線|可用/ }).waitFor();
    await click('#offline-check');
    await p.locator('#msg').filter({ hasText: /離線版已確認/ }).waitFor();
    await click('#home [data-plan="rain"]');
    await p.waitForURL('**/index.html#home~rain');
    await click('[data-album]');
    await p.locator('#album-panel img').waitFor();
    await click('#guide-album [data-close]');
    await click('.nav a[href="#d4~rain"]');
    await p.locator('#d4').waitFor();
    assert.match(await p.locator('#head-d4').innerText(), /雨備/);
    await click('#larger');
    await click('#themeBtn');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
    await useDock();
    await click('[data-guide="macao-2027"]');
    await p.waitForURL('**/macao-2027/index.html#home');
    await p.locator('#offline-status').filter({ hasText: /可離線|可用/ }).waitFor();
    await click('#offline-check');
    await p.locator('#msg').filter({ hasText: /10 張圖卡/ }).waitFor();
    await click('.travel-home');
    await p.waitForURL(url + 'index.html');
    await click('[data-trip="macao-2027"]');
    await p.waitForURL('**/macao-2027/index.html#home');
    await click('.travel-cities');
    await click('[data-guide="jeju-2026"]');
    await p.waitForURL('**/jeju-2026/index.html#d4~rain');
    await click('.travel-switch');
    await click('[data-guide="macao-2027"]');
    await p.waitForURL('**/macao-2027/index.html#home');
    await click('.nav a[href="#d4"]');
    await click('#d4 [data-choice="dual"]');
    await p.waitForURL('**/macao-2027/index.html#d4~dual');
    assert.equal(await p.locator('#d4 [data-choice="dual"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
    await useDock();
    await click('[data-guide="jeju-2026"]');
    await p.waitForURL('**/jeju-2026/index.html#d4~rain');
    await click('.travel-switch');
    await click('.travel-all');
    await p.waitForURL(url + 'index.html');
    await p.locator('#continue').waitFor();
    assert.equal(await p.locator('#resume-trips a').count(), 2);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      'touch dock, offline integrity, custom prompt, album, dark mode, large text and two-way plan resume passed'
    );
  } finally {
    await browser?.close();
    if (server.listening) {
      server.closeAllConnections();
      server.close();
    }
  }
}
