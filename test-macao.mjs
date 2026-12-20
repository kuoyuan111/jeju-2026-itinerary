import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // Exercise real Leaflet layout without depending on a CDN or downloading tiles.
  const url = 'https://itinerary.test/macao-2027/';
  let offline = '';
  await page.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin + request.pathname === url) {
      return route.fulfill({ path: fileURLToPath(new URL('./macao-2027/index.html', import.meta.url)) });
    }
    if (request.host === 'unpkg.com' && offline !== 'cdn') {
      const asset = request.pathname.split('/').pop();
      return route.fulfill({ path: fileURLToPath(new URL('./node_modules/leaflet/dist/' + asset, import.meta.url)) });
    }
    if (request.host === 'tile.openstreetmap.org' && offline !== 'tiles') {
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
    }
    return route.abort();
  });

  const nav = day => page.locator('.nav a[href^="#' + day + '"]').click();
  const choose = plan => page.locator('.panel:visible [data-choice="' + plan + '"]').click();
  async function checkDay(day, count, fare, total, stops) {
    const panel = page.locator('#' + day);
    await panel.locator('.route-pin').first().waitFor();
    await page.waitForFunction(([day, count]) => {
      const map = document.getElementById('map-' + day);
      const frame = map.getBoundingClientRect();
      const pins = [...map.querySelectorAll('.route-pin')].map(el => el.getBoundingClientRect());
      return pins.length === count && pins.every((p, i) =>
        p.width > 0 && p.left >= frame.left && p.right <= frame.right &&
        p.top >= frame.top && p.bottom <= frame.bottom &&
        pins.slice(0, i).every(q => Math.hypot(p.x - q.x, p.y - q.y) >= 26));
    }, [day, count]);
    assert.equal(await page.locator('.leaflet-container').count(), 1);
    assert.equal(await panel.locator('.estimate dd').first().textContent(), fare);
    assert.equal(await panel.locator('.total strong').textContent(), 'MOP ' + total);
    assert.equal(await panel.locator('.route-list').textContent(), stops);
    const meals = panel.locator('.meal-options:visible');
    assert.equal(await meals.count(), 3);
    const titles = await meals.locator(':scope > summary').allTextContents();
    assert.deepEqual(titles.map(title => title.slice(0, 2)), ['早餐', '午餐', '晚餐']);
    if (day === 'd3' || day === 'd4') {
      const dualPlan = page.url().endsWith('~dual');
      const towerDay = dualPlan ? 'd3' : 'd4';
      assert.match(titles[1], day === towerDay ? /旅遊塔/ : day === 'd3' ? /北方館/ : /議事亭/);
      if (day === 'd3') assert.match(titles[2], page.url().endsWith('~early') ? /下午場/ : /晚場/);
    }
    for (const meal of ['lunch', 'dinner']) {
      const card = panel.locator('.' + meal + ':visible');
      await card.locator(':scope > summary').click();
      assert.ok(await card.locator('li:visible').count() >= 2);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
      await card.locator(':scope > summary').click();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  }
  async function checkTrip(taxi, total) {
    const summary = page.locator('#rides .estimate');
    assert.equal(await summary.locator('.total strong').textContent(), 'MOP ' + total);
    assert.ok((await summary.textContent()).includes('計程車 MOP ' + taxi + '（'));
    assert.equal(await page.locator('.estimate dt').getByText('旋轉午餐', { exact: true }).count(), 1);
  }
  const sunday = ['d3', 2, '46–66', '2,046–3,366', '1 威尼斯人 teamLab → 2 新濠天地水舞間 → 3 威尼斯人'];
  const dual = ['d4', 8, '81–111', '896–1,226', '1 威尼斯人 → 2 瑪嘉烈蛋塔 → 3 黃枝記 → 4 大三巴 → 5 科學館 → 6 大賽車博物館 → 7 漁人碼頭 → 8 澳門金沙 → 9 威尼斯人'];
  for (const width of [320, 390, 1320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(url);
    await page.reload();
    await nav('d1');
    await checkDay('d1', 2, '0', '300–500', '1 澳門機場 → 2 威尼斯人');
    const dinner = page.locator('#arrival-dinner li');
    assert.equal(await dinner.count(), 31);
    assert.equal(await dinner.locator('.payment').count(), 31);
    assert.equal(await page.locator('.breakfast .payment').count(), 16);
    assert.equal(await page.locator('.meal-options li:not(:has(.payment))').count(), 0);
    assert.match(await dinner.filter({ hasText: '海皇粥店' }).locator('.payment').textContent(), /備現金.*刷卡待確認/);
    assert.match(await dinner.filter({ hasText: '北方館' }).locator('.payment').textContent(), /Visa、Mastercard/);
    assert.equal(await page.locator('#rides .listing .payment').count(), 4);
    await nav('d2');
    await checkDay('d2', 6, '226–286', '726–1,086', '1 威尼斯人 → 2 大熊貓館 → 3 喜蓮咖啡 → 4 官也街 → 5 威尼斯人 → 6 新濠影滙摩天輪 → 7 永利皇宮 → 8 威尼斯人');
    await nav('d3');
    await checkDay(...sunday);
    await nav('d4');
    await checkDay('d4', 7, '103–133', '1,847–2,281.40', '1 威尼斯人 → 2 瑪嘉烈蛋塔 → 3 大三巴 → 4 旅遊塔 → 5 大賽車博物館 → 6 漁人碼頭 → 7 澳門金沙 → 8 威尼斯人');
    await checkTrip('404–524', '5,148–7,572.40');
    await choose('science');
    await checkDay('d4', 7, '107–137', '1,766–2,200.40', '1 威尼斯人 → 2 瑪嘉烈蛋塔 → 3 大三巴 → 4 旅遊塔 → 5 科學館 → 6 漁人碼頭 → 7 澳門金沙 → 8 威尼斯人');
    await checkTrip('408–528', '5,067–7,491.40');
    await choose('dual');
    await checkDay(...dual);
    await nav('d3');
    await checkDay('d3', 3, '172–212', '3,216–4,660.40', '1 威尼斯人 teamLab → 2 旅遊塔 → 3 威尼斯人 → 4 新濠天地水舞間 → 5 威尼斯人');
    await checkTrip('508–648', '5,367–7,811.40');
    await choose('early');
    await checkDay(...sunday);
    await checkTrip('404–524', '5,148–7,572.40');
    await nav('d5');
    await checkDay('d5', 2, '29–39', '229–339', '1 威尼斯人 → 2 澳門機場');
    await nav('rides');
    await page.locator('#rides .estimate').waitFor();
    console.log(width + 'px: five days and four plans passed');
  }
  await page.goto(url + '#d4~dual');
  await page.reload();
  await checkDay(...dual);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkDay(...dual);
  await page.locator('#map-d4 .route-pin').first().click();
  await page.locator('.leaflet-popup a').first().waitFor();
  for (offline of ['cdn', 'tiles']) {
    await page.reload();
    await page.locator('#d4 .route-map .caption').getByText(/離線地圖/).waitFor();
    assert.ok(await page.locator('#map-d4').isHidden());
    assert.ok(await page.locator('#d4 .atlas img:visible').first().evaluate(img => img.naturalWidth > 0));
    await checkTrip('508–648', '5,367–7,811.40');
  }
  assert.deepEqual(errors, []);
  console.log('Direct link, resize, popup and offline fallback passed');
} finally {
  await browser.close();
}
