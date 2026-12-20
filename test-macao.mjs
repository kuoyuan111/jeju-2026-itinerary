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

  async function nav(day) {
    await page.locator('.nav a[href^="#' + day + '"]').click();
    await page.locator('#' + day).waitFor();
  }
  const choose = plan => page.locator('.panel:visible [data-choice="' + plan + '"]').click();
  async function jump(target) {
    const button = page.locator('.day-nav:visible [data-jump="' + target + '"]');
    await button.click();
    await page.waitForFunction(key => {
      const section = document.activeElement;
      const bar = document.querySelector('.panel:not([hidden]) .day-nav');
      if (!section.classList.contains(key) || !bar) return false;
      const { top } = section.getBoundingClientRect();
      return top >= bar.getBoundingClientRect().bottom - 1 && top < innerHeight &&
        (innerWidth > 770 || bar.querySelector('[aria-current="location"]')?.dataset.jump === key);
    }, target);
  }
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
    assert.equal(await panel.locator('.estimate dd').count(), await panel.locator('.estimate dt').count() * 2);
    assert.deepEqual(await panel.locator('.route-list button').allTextContents(), stops.split(' → '));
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
    const walk = page.locator('#rides .listing .variant:not([hidden])');
    const viaWong = page.url().endsWith('~dual');
    assert.match(await walk.textContent(), viaWong ? /黃枝記到大三巴，步行合計約 1,270 公尺/ : /議事亭到大三巴，步行合計約 1,200 公尺/);
    assert.equal(await summary.locator('.total strong').textContent(), 'MOP ' + total);
    assert.equal(await page.locator('#trip-total strong').textContent(), 'MOP ' + total);
    assert.equal(await page.locator('#trip-total').getAttribute('href'), await page.locator('.nav a[href^="#rides"]').getAttribute('href'));
    assert.ok((await summary.textContent()).includes('計程車 MOP ' + taxi + '（'));
    assert.equal(await page.locator('.estimate dt').getByText('旋轉午餐', { exact: true }).count(), 1);
  }
  const sunday = ['d3', 3, '46–66', '2,046–3,366', '1 威尼斯人 → 2 威尼斯人 teamLab → 3 威尼斯人 → 4 新濠天地水舞間 → 5 威尼斯人'];
  const dual = ['d4', 8, '81–111', '896–1,226', '1 威尼斯人 → 2 瑪嘉烈蛋塔 → 3 黃枝記 → 4 大三巴 → 5 科學館 → 6 大賽車博物館 → 7 漁人碼頭 → 8 澳門金沙 → 9 威尼斯人'];
  for (const width of [320, 390, 1320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(url);
    await page.reload();
    assert.equal(await page.locator('[id="countdown"]').count(), 1);
    assert.equal(await page.locator('.overview .thumbnail').count(), 5);
    assert.ok(await page.locator('.overview .thumbnail').evaluateAll(photos => photos.every(photo => photo.naturalWidth > 0)));
    if (width < 770) {
      await page.locator('#overview-map').click();
      assert.ok(await page.locator('#home .atlas').evaluate(el => el.open && el.getBoundingClientRect().top < innerHeight));
    }
    const release = page.locator('header .release');
    assert.ok(await release.isVisible());
    assert.match(await release.locator('strong').innerText(), /^v\d+\.\d+/);
    const time = release.locator('time');
    const stamp = await time.getAttribute('datetime');
    assert.match(stamp, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/);
    assert.equal(await time.innerText(), stamp.slice(0, 16).replace('T', ' ').replaceAll('-', '/'));
    assert.equal(await page.locator('.meal-options li:not(:has(.meal-price))').count(), 0);
    assert.equal(await page.locator('.stop:not(:has(.leg))').count(), 0);
    for (const price of await page.locator('.meal-price').allTextContents()) assert.match(price, /(?:MOP|NT\$) [0-9]/);
    assert.match(await page.locator('#d4 .breakfast .meal-price').last().textContent(), /1,194\.60/);
    for (const leg of await page.locator('.leg').allTextContents()) assert.match(leg, /[0-9] 公[里尺]/);
    // Include collapsed alternatives and transport notes as well as the selected itinerary.
    const distanceRange = /\d[\d,.]*\s*(?:公[里尺]|米|km|m)?\s*[-–—−~～至到]\s*\d[\d,.]*\s*(?:公[里尺]|米|km\b|m\b)/i;
    for (const panel of await page.locator('.panel').allTextContents()) {
      assert.equal(panel.match(distanceRange)?.[0], undefined, '每段距離只列一個數值');
    }
    assert.match(await page.locator('#d2 .leg').filter({ hasText: '喜蓮至官也街' }).textContent(), /530 公尺（約 8–10 分鐘）/);
    assert.equal(await page.locator('figure .map-index').count(), 12);
    assert.equal(await page.locator('.map-index a').count(), await page.locator('figure .map .pin').count());
    await nav('d1');
    await jump('dining');
    await page.locator('#arrival-dinner > summary').click();
    const search = page.locator('#find-dinner');
    await search.fill('粥');
    assert.ok(await page.locator('#arrival-dinner li:visible').filter({ hasText: '海皇粥店' }).count());
    await search.fill('北方館');
    assert.ok(await page.locator('#arrival-dinner .meal-group[open] li:visible').filter({ hasText: '北方館' }).count());
    await search.fill('查無此店');
    assert.equal(await page.locator('#arrival-dinner li:visible').count(), 0);
    assert.match(await page.locator('#dinner-count').innerText(), /找不到/);
    assert.ok(await search.evaluate(el => el.offsetWidth >= 140));
    await page.locator('#clear-dinner').click();
    assert.equal(await page.locator('#arrival-dinner .meal-group[open]').count(), 0);
    assert.equal(await page.locator('#arrival-dinner li:not([hidden])').count(), 31);
    await page.locator('#arrival-dinner > summary').click();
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
    assert.ok(await page.locator('#d2 .stop').first().evaluate(el => el.getBoundingClientRect().top < innerHeight));
    for (const key of ['route-map', 'dining', 'estimate', 'schedule']) await jump(key);
    assert.equal(await page.locator('#d2 .estimate dd').nth(1).textContent(), '927–1,173');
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
    await jump('schedule');
    await nav('d3');
    await checkDay('d3', 4, '172–212', '3,216–4,660.40', '1 威尼斯人 → 2 威尼斯人 teamLab → 3 旅遊塔 → 4 威尼斯人 → 5 新濠天地水舞間 → 6 威尼斯人');
    await checkTrip('508–648', '5,367–7,811.40');
    await choose('early');
    await checkDay(...sunday);
    await checkTrip('404–524', '5,148–7,572.40');
    await nav('d5');
    await checkDay('d5', 2, '29–39', '229–339', '1 威尼斯人 → 2 澳門機場');
    await nav('home');
    await page.locator('#trip-total').click();
    await page.locator('#rides .estimate').waitFor();
    await nav('prep');
    await page.locator('.check-progress').click();
    const checkbox = page.locator('.checks input').first();
    await checkbox.check();
    assert.match(await page.locator('.check-progress').innerText(), /1 \/ /);
    await page.reload();
    assert.ok(await checkbox.isChecked());
    await checkbox.uncheck();
    assert.match(await page.locator('.check-progress').innerText(), /0 \/ /);
    await nav('home');
    await page.locator('#larger').click();
    await page.reload();
    assert.equal(await page.locator('#larger').getAttribute('aria-pressed'), 'true');
    assert.ok(await page.locator('#trip-total').evaluate(el => el.offsetHeight < 90));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.locator('#larger').click();
    console.log(width + 'px: five days and four plans passed');
  }
  await page.goto(url + '#d4~dual');
  await page.reload();
  await checkDay(...dual);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkDay(...dual);
  await page.locator('#map-d4 .route-pin').first().click();
  await page.locator('.leaflet-popup a').first().waitFor();
  const route = page.locator('#d4 .route-map');
  await route.locator('.route-list button').nth(2).click();
  await route.locator('.leaflet-popup strong').getByText(/黃枝記/).waitFor();
  assert.match(await route.locator('.leaflet-popup-content a').last().getAttribute('href'), /maps\/dir\/.*destination=/);
  await route.locator('.fit-route').click();
  assert.equal(await route.locator('.route-list [aria-pressed="true"]').count(), 0);
  await route.locator('.expand-route').click();
  assert.ok(await route.locator('.day-map.expanded').isVisible());
  await route.locator('.expand-route').click();
  const atlas = page.locator('#d4 .atlas:visible').first();
  await atlas.locator('.map-index summary').click();
  assert.ok(await atlas.locator('.map-index a').first().isVisible());
  await atlas.locator('.enlarge').click();
  await page.locator('#bigger').click();
  await page.locator('#zoom-reset').click();
  assert.equal(await page.locator('#viewport .map').evaluate(el => el.style.width), '100%');
  await page.locator('#close').click();
  for (offline of ['cdn', 'tiles']) {
    await page.reload();
    await page.locator('#d4 .route-map .caption').getByText(/離線地圖/).waitFor();
    assert.ok(await page.locator('#map-d4').isHidden());
    assert.equal(await page.locator('#d4 .route-list a:visible').count(), 9);
    assert.ok(await page.locator('#d4 .atlas img:visible').first().evaluate(img => img.naturalWidth > 0));
    await checkTrip('508–648', '5,367–7,811.40');
  }
  assert.deepEqual(errors, []);
  console.log('Direct link, resize, popup and offline fallback passed');
} finally {
  await browser.close();
}
