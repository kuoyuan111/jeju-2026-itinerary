import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // Exercise real Leaflet layout without depending on a CDN or downloading tiles.
  const url = 'https://itinerary.test/macao-2027/';
  let offline = '';
  await context.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin + request.pathname === url) {
      if (request.searchParams.get('travel') === '1') {
        const raw = fs.readFileSync(fileURLToPath(new URL('./dist/site/macao-2027/index.html', import.meta.url)), 'utf8')
          .replace('data-family="1"', 'data-family="0"')
          .replace('id="print" type="button">', 'id="share" type="button">分享</button><button id="shareFoot" type="button" hidden></button><button id="print" type="button">');
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: raw });
      }
      return route.fulfill({ path: fileURLToPath(new URL('./dist/site/macao-2027/index.html', import.meta.url)) });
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
      assert.match(titles[1], day === 'd4' ? /議事亭/ : dualPlan ? /旅遊塔/ : /北方館/);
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
    const walk = page.locator('#rides .listing li').filter({ hasText: '威尼斯人西翼 → 澳門中區' });
    const dualPlan = page.url().endsWith('~dual');
    assert.match(await walk.textContent(), /黃枝記到大三巴，步行合計約 1,290 公尺。再走約 260 公尺到高園街的士站/);
    assert.equal(await summary.locator('.total strong').textContent(), 'MOP ' + total);
    assert.equal(await page.locator('#trip-total strong').textContent(), 'MOP ' + total);
    assert.equal(await page.locator('#trip-total').getAttribute('href'), await page.locator('.nav a[href^="#rides"]').getAttribute('href'));
    assert.ok((await summary.textContent()).includes('計程車 MOP ' + taxi + '（'));
    assert.equal(await page.locator('.estimate dt').getByText('旋轉午餐', { exact: true }).count(), dualPlan ? 1 : 0);
  }

  const schedule = page.locator('.panel:visible .schedule:visible');
  const timing = schedule.locator('.trip-clock');
  const step = name => schedule.locator('.stop').filter({ has: page.locator('h4', { hasText: name }) });
  const range = name => step(name).locator('.when .clock-edit span').textContent();
  async function checkSingleMuseum(science = true) {
    const museum = science ? '科學館' : '大賽車博物館';
    await checkDay('d4', 8, science ? '60–80' : '50–70', science ? '675–995' : '750–1,070',
      `1 威尼斯人 → 2 瑪嘉烈蛋塔 → 3 黃枝記 → 4 大三巴 → 5 高園街的士站 → 6 ${museum} → 7 漁人碼頭 → 8 澳門金沙 → 9 威尼斯人`);
    assert.deepEqual(await schedule.locator('.clock-edit span').allTextContents(), [
      '10:35–11:00', '11:00–11:40', '11:40–12:00', '12:10–13:00', '13:15–13:45',
      '13:50–14:10', '14:30–16:10', '16:40–17:10', '17:25–17:45', '18:20–19:10'
    ]);
    assert.match(await step('黃枝記').locator('.leg').textContent(), /420 公尺/);
    assert.match(await step('大三巴').locator('.leg').textContent(), /500 公尺/);
    assert.match(await step('高園街').locator('.leg').textContent(), /260 公尺/);
    assert.match(await step(museum).locator('.leg').textContent(), science ? /高園街至科學館.*3\.6 公里/ : /高園街至賽車館.*2\.6 公里/);
    assert.match(await page.locator('#d4 .pagehead').innerText(), /18:20 回房/);
    assert.match(await page.locator('#d4 .notice').innerText(), /7 小時 45 分/);
    assert.match(await page.locator('#d4 .dinner .variant:not([hidden])').textContent(), /18:20–19:10/);
    const map = page.locator('#d4 .atlas:visible').first();
    assert.equal(await map.locator('.pin[title*="旅遊塔"]').count(), 0);
    assert.equal(await map.locator('.pin[title*="黃枝記"]').count(), 1);
    const stand = await step('高園街').locator('.loc').getAttribute('href');
    assert.equal(await map.locator('.pin[title*="高園街"]').getAttribute('href'), stand);
    assert.equal(await page.locator('#d4 .atlas').last().locator('.pin[title*="高園街"]').getAttribute('href'), stand);
    assert.equal(new URL(stand).searchParams.get('query'), '22.198054,113.542116');
    await page.locator('#d4 .route-list button').nth(4).click();
    const routeCard = page.locator('#d4 .route-card');
    await routeCard.locator('strong').getByText(/高園街的士站/).waitFor();
    assert.equal(new URL(await routeCard.locator('.leg-nav').getAttribute('href')).searchParams.get('destination'), '22.198054,113.542116');
    await page.locator('#d4 .fit-route').click();
  }
  async function depart(value) {
    await timing.locator('input').fill(value);
    await timing.locator('.clock-apply').click();
  }
  async function enterStop(name, arrival, departure) {
    await step(name).locator('.clock-edit').click();
    await page.locator('#clock-in').fill(arrival);
    await page.locator('#clock-out').fill(departure);
    await page.locator('#recordTime .clock-apply').click();
  }
  async function restore() {
    page.once('dialog', dialog => dialog.accept());
    await timing.locator('.clock-reset').click();
    assert.equal(await timing.locator('input').inputValue(), '');
    assert.equal(await schedule.locator('[data-recorded]').count(), 0);
  }
  async function checkPostcards() {
    const gallery = page.locator('#postcards');
    const picture = gallery.locator('#poster-image');
    const picker = gallery.locator('#poster-variant');
    const save = gallery.locator('#poster-save');
    const seen = new Set();
    async function check(key) {
      await gallery.waitFor();
      assert.equal(await save.getAttribute('download'), 'macao-2027-' + key + '.jpg');
      assert.ok(await picture.evaluate(async (img, key) => {
        await img.decode();
        const card = document.getElementById('poster-files').content.querySelector('[data-card="' + key + '"]');
        return img.src.startsWith('data:image/jpeg;base64,') && img.src === card.src &&
          img.src === document.getElementById('poster-save').href && img.alt === card.alt &&
          img.naturalWidth === 1024 && img.naturalHeight === 1536;
      }, key));
      assert.ok(await gallery.evaluate(d => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight + 1));
      assert.equal(await gallery.locator('[data-page][aria-pressed=true]').count(), 1);
      seen.add(key);
    }
    await page.goto(url + '#home');
    await page.reload();
    assert.equal(await page.locator('.day-photo .postcard-launch').count(), 5);
    await page.locator('.postcard-book').click();
    await check('overview');
    for (let day = 1; day <= 5; day++) {
      await gallery.locator('[data-page="' + day + '"]').click();
      await check('day-' + day);
    }
    await page.keyboard.press('ArrowLeft');
    await check('day-4');
    await picker.selectOption('race');
    await check('day-4-race');
    await picker.selectOption('dual');
    await check('day-4-dual');
    await gallery.locator('[data-page="3"]').click();
    await check('day-3-dual');
    await picker.selectOption('early');
    await check('day-3-early');
    assert.equal(seen.size, 10);
    await gallery.locator('#poster-size').press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'poster-frame');
    assert.ok(await gallery.locator('#poster-frame').evaluate(f => f.scrollHeight > f.clientHeight));
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.getElementById('poster-frame').scrollTop > 0);
    await page.keyboard.press('Escape');
    await gallery.waitFor({ state: 'hidden' });
    assert.equal(page.url(), url + '#home');
    await nav('d4');
    await page.locator('#d4 .postcard-launch').click();
    await page.goBack();
    await gallery.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement.id === 'head-home');
    await nav('d4');
    assert.equal(await page.locator('#d4 [data-choice="regular"]').getAttribute('aria-pressed'), 'true');
    await choose('race');
    await depart('10:45');
    await page.locator('#d4 .postcard-launch').click();
    await check('day-4-race');
    assert.equal(await gallery.locator('#poster-size').getAttribute('aria-pressed'), 'false');
    assert.match(await picture.getAttribute('alt'), /10:35 西翼候車/);
    await picker.selectOption('dual');
    await gallery.locator('#poster-close').click();
    assert.equal(await timing.locator('input').inputValue(), '10:45');
    assert.equal(await range('大賽車博物館'), '14:40–16:20');
    await restore();
    await choose('dual');
    await nav('d3');
    await page.locator('#d3 .postcard-launch').click();
    await check('day-3-dual');
    await gallery.locator('#poster-close').click();
    await choose('early');
    await page.locator('#d3 .postcard-launch').click();
    await check('day-3-early');
    await gallery.locator('[data-page="4"]').click();
    await check('day-4');
    await gallery.locator('#poster-close').click();
    // A truncated offline file must not open a gallery with missing images.
    await page.evaluate(() => document.getElementById('poster-files').content.lastElementChild.remove());
    await page.locator('#d3 .postcard-launch').click();
    assert.ok(await gallery.isHidden());
    assert.match(await page.locator('#msg').textContent(), /圖卡載入不完整/);
  }
  async function checkClocks() {
    await page.goto(url + '#home');
    await nav('d1');
    await depart('14:45');
    assert.equal(await range('桃園機場第一航廈'), '14:45–17:25');
    assert.equal(await range('桃園飛澳門'), '17:25–19:25');
    await enterStop('桃園飛澳門', '', '19:55');
    assert.equal(await range('澳門機場入境'), '19:55–21:00');
    await restore();
    await enterStop('桃園飛澳門', '19:40', '');
    assert.equal(await range('桃園飛澳門'), '19:40–21:40');
    assert.equal(await range('澳門機場入境'), '21:40–22:45');
    await restore();
    await enterStop('機場到威尼斯人客房', '23:20', '00:10');
    assert.equal(await range('機場到威尼斯人客房'), '23:20–次日 00:10');
    assert.match(await timing.textContent(), /次日 00:10/);
    await page.reload();
    assert.equal(await range('回房安頓'), '次日 00:10–次日 01:00');
    await step('機場到威尼斯人客房').locator('.clock-edit').click();
    assert.ok(await page.locator('#clock-out-next').isChecked());
    await page.locator('#recordTime').click({ position: { x: 5, y: 35 } });
    assert.ok(await page.locator('#recordTime').isVisible());
    await page.locator('#recordTime .clock-cancel').click();
    await restore();
    await enterStop('桃園飛澳門', '', '23:00');
    assert.equal(await range('機場到威尼斯人客房'), '次日 00:05–次日 00:55');
    await enterStop('機場到威尼斯人客房', '23:55', '');
    assert.equal(await range('機場到威尼斯人客房'), '23:55–次日 00:45');
    assert.equal(await range('回房安頓'), '次日 00:45–次日 01:35');
    await restore();
    await nav('d2');
    await enterStop('澳門大熊貓館', '10:45', '');
    assert.equal(await range('喜蓮咖啡'), '12:10–13:05');
    assert.equal(await timing.locator('.clock-alert').count(), 0);
    assert.equal(await step('澳門大熊貓館').locator('.clock-alert').count(), 0);
    await restore();
    await depart('10:30');
    assert.equal(await range('喜蓮咖啡'), '12:35–13:30');
    assert.equal(await range('官也街慢逛'), '13:45–15:00');
    await enterStop('喜蓮咖啡', '', '13:20');
    assert.equal(await range('官也街慢逛'), '13:35–14:50');
    assert.equal(await range('澳門大熊貓館'), '11:10–12:10');
    await depart('10:15');
    assert.equal(await range('喜蓮咖啡'), '12:20–13:20');
    assert.equal(await range('官也街慢逛'), '13:35–14:50');
    await enterStop('官也街慢逛', '13:40', '');
    assert.equal(await range('官也街慢逛'), '13:40–14:55');
    assert.equal(await range('威尼斯人回房休息'), '15:20–16:40');
    await page.reload();
    assert.equal(await timing.locator('input').inputValue(), '10:15');
    assert.equal(await range('威尼斯人回房休息'), '15:20–16:40');
    await enterStop('官也街慢逛', '13:40', '13:35');
    assert.match(await page.locator('#clock-error').textContent(), /不可早於/);
    assert.ok(await page.locator('#recordTime').evaluate(d => d.scrollWidth <= d.clientWidth));
    await page.locator('#recordTime .clock-cancel').click();
    await depart('13:50');
    assert.match(await timing.textContent(), /先後順序/);
    assert.equal(await range('喜蓮咖啡'), '12:20–13:20');
    await step('官也街慢逛').locator('.clock-edit').click();
    await page.locator('#recordTime .clock-clear').click();
    assert.equal(await range('官也街慢逛'), '13:35–14:50');
    await restore();
    assert.equal(await range('官也街慢逛'), '13:25–14:40');
    await depart('09:50');
    assert.equal(await range('喜蓮咖啡'), '11:55–12:50');
    await enterStop('喜蓮咖啡', '12:05', '13:30');
    assert.equal(await range('官也街慢逛'), '13:45–15:00');
    await restore();
    await depart('12:00');
    assert.match(await timing.textContent(), /熊貓館/);
    await depart('15:10');
    assert.match(await range('威尼斯人晚餐・回房休息'), /次日 00:10–次日 01:10/);
    await restore();
    await nav('d3');
    assert.equal(await timing.locator('input').inputValue(), '');
    await depart('10:35');
    assert.equal(await range('安德魯蛋塔'), '10:45–11:00');
    assert.equal(await range('teamLab 超自然空間'), '11:00–12:25');
    assert.match(await timing.textContent(), /預計晚 15 分鐘/);
    await enterStop('金映閣晚餐', '', '19:05');
    assert.equal(await range('金映閣晚餐'), '17:50–19:05');
    assert.equal(await range('水舞間劇院'), '19:20–19:30');
    assert.match(await timing.textContent(), /開演僅剩 10 分鐘/);
    assert.equal(await range('《水舞間》晚場'), '19:30–21:00');
    await timing.locator('.clock-unset').click();
    assert.equal(await range('安德魯蛋塔'), '10:15–10:30');
    assert.equal(await range('金映閣晚餐'), '17:50–19:05');
    await depart('10:35');
    await choose('dual');
    assert.equal(await timing.locator('input').inputValue(), '');
    await enterStop('teamLab 超自然空間', '', '12:50');
    assert.equal(await range('360° 旋轉餐廳'), '13:30–15:00');
    assert.match(await timing.textContent(), /預計晚 25 分鐘/);
    await restore();
    await choose('regular');
    assert.equal(await timing.locator('input').inputValue(), '10:35');
    await restore();
    await enterStop('teamLab 超自然空間', '12:50', '');
    assert.equal(await range('北方館午餐'), '14:35–15:30');
    await restore();
    await nav('d4');
    await depart('10:00');
    assert.equal(await range('中區下車'), '11:00–11:40');
    await depart('10:45');
    assert.equal(await range('瑪嘉烈蛋塔'), '11:50–12:10');
    assert.equal(await range('黃枝記'), '12:20–13:10');
    await enterStop('黃枝記', '', '13:15');
    assert.equal(await range('大三巴'), '13:30–14:00');
    assert.equal(await range('高園街'), '14:05–14:25');
    await enterStop('高園街', '', '14:20');
    assert.equal(await range('澳門科學館'), '14:40–16:20');
    assert.equal(await range('回房、休息與晚餐'), '18:30–19:20');
    await enterStop('澳門金沙候車', '', '17:40');
    assert.equal(await range('回房、休息與晚餐'), '18:15–19:05');
    await page.reload();
    assert.equal(await range('回房、休息與晚餐'), '18:15–19:05');
    await choose('race');
    assert.equal(await timing.locator('input').inputValue(), '');
    assert.equal(await range('回房、休息與晚餐'), '18:20–19:10');
    await choose('regular');
    assert.equal(await timing.locator('input').inputValue(), '10:45');
    await restore();
    await nav('d5');
    await depart('08:50');
    assert.equal(await range('澳門機場・回台灣'), '09:20–11:40');
    assert.equal(await timing.locator('.clock-alert').count(), 0);
    assert.doesNotMatch(await page.locator('.overview[href^="#d5"] .clock-summary').textContent(), /請確認時間/);
    await restore();
    await enterStop('客房早餐', '08:30', '');
    await depart('');
    const report = timing.locator('.clock-report');
    assert.match(await report.textContent(), /請輸入時間/);
    assert.match(await report.textContent(), /起飛僅剩 100 分鐘/);
    await restore();
    await enterStop('澳門機場・回台灣', '09:45', '');
    await depart('09:50');
    await depart('09:50');
    assert.equal(await report.locator('.clock-alert').count(), 2);
    assert.match(await report.textContent(), /先後順序/);
    assert.match(await report.textContent(), /起飛僅剩 115 分鐘/);
    assert.match(await report.textContent(), /保存在本機瀏覽器/);
    await timing.locator('input').fill('09:15');
    assert.doesNotMatch(await report.textContent(), /先後順序/);
    assert.match(await report.textContent(), /起飛僅剩 115 分鐘/);
    await timing.locator('.clock-apply').click();
    assert.equal(await range('威尼斯人至澳門機場'), '09:15–09:45');
    await restore();
    await depart('09:30');
    assert.equal(await range('客房早餐'), '08:00–08:45');
    assert.equal(await range('威尼斯人至澳門機場'), '09:30–10:00');
    assert.equal(await range('澳門機場・回台灣'), '10:00–11:40');
    assert.match(await timing.textContent(), /起飛僅剩 100 分鐘/);
    await depart('11:30');
    assert.match(await timing.textContent(), /碰上 11:40 起飛/);
    assert.ok(await step('澳門機場・回台灣').locator('.when small').isHidden());
    await restore();
    assert.equal(await range('澳門機場・回台灣'), '09:30–11:40');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  }
  async function checkSharedStorage() {
    await page.goto(url + '#d2');
    const other = await context.newPage();
    try {
      await other.goto(url + '#d2');
      await enterStop('澳門大熊貓館', '11:07', '');
      await other.locator('#d2 .stop').nth(2).locator('.clock-edit').click();
      await other.locator('#clock-out').fill('13:38');
      await other.locator('#recordTime .clock-apply').click();
      await page.waitForFunction(() => document.querySelectorAll('#d2 [data-recorded]').length === 2);
      await page.reload();
      assert.equal(await range('澳門大熊貓館'), '11:07–12:07');
      assert.equal(await range('官也街慢逛'), '13:53–15:08');
      await step('喜蓮咖啡').locator('.clock-edit').click();
      await other.locator('#d2 .stop').nth(2).locator('.clock-edit').click();
      await other.locator('#clock-out').fill('13:28');
      await other.locator('#recordTime .clock-apply').click();
      await page.locator('#clock-out').fill('13:35');
      await page.locator('#recordTime .clock-apply').click();
      assert.match(await page.locator('#clock-error').textContent(), /其他分頁/);
      await page.locator('#recordTime .clock-cancel').click();
      assert.equal(await range('官也街慢逛'), '13:43–14:58');
      await restore();
      await other.locator('#d2 .clock-reset').waitFor({ state: 'hidden' });
    } finally {
      await other.close();
    }
  }
  const earlySunday = ['d3', 3, '46–66', '2,046–3,366', '1 威尼斯人 → 2 威尼斯人 teamLab → 3 威尼斯人 → 4 新濠天地水舞間 → 5 威尼斯人'];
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
    await release.locator('summary').click();
    const time = release.locator('time');
    await time.waitFor({state:'visible'});
    const stamp = await time.getAttribute('datetime');
    assert.match(stamp, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/);
    assert.equal(await time.innerText(), stamp.slice(0, 16).replace('T', ' ').replaceAll('-', '/'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await release.locator('summary').click();
    assert.equal(await page.locator('.meal-options li:not(:has(.meal-price))').count(), 0);
    assert.equal(await page.locator('.stop:not(:has(.leg))').count(), 0);
    for (const price of await page.locator('.meal-price').allTextContents()) assert.match(price, /(?:MOP|NT\$) [0-9]/);
    assert.match(await page.locator('#d4 .breakfast .meal-price').last().textContent(), /1,194\.60/);
    assert.deepEqual(await page.locator('.leg.indoor-distance').evaluateAll(nodes => nodes.map(n => n.closest('.stop').dataset.step)), ['d2:regular:canal', 'd2:regular:dinner', 'd3:regular:wheel', 'd3:regular:jin-ying', 'd3:regular:activity-4',
      'd3:art:art', 'd3:art:walk', 'd3:art:jin-ying', 'd3:art:activity-4',
      'd3:photo:londoner', 'd3:photo:jin-ying', 'd3:photo:activity-4', 'd3:rest:jin-ying', 'd3:rest:activity-4']);
    for (const leg of await page.locator('.leg.indoor-distance').allTextContents()) assert.match(leg, /步行距離依.+而定/);
    for (const leg of await page.locator('.leg:not(.indoor-distance)').allTextContents()) assert.match(leg, /[0-9] 公[里尺]/);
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
    assert.equal(await page.locator('#d2 .estimate dd').nth(1).textContent(), '578–701');
    await checkDay('d2', 4, '141–171', '641–971', '1 威尼斯人 → 2 大熊貓館 → 3 喜蓮咖啡 → 4 官也街 → 5 威尼斯人');
    await nav('d3');
    await checkDay('d3', 4, '73–103', '2,589–4,051', '1 威尼斯人 → 2 威尼斯人 teamLab → 3 威尼斯人 → 4 新濠影滙摩天輪 → 5 新濠天地水舞間 → 6 威尼斯人');
    assert.match(await page.locator('#d3 .dinner:visible').textContent(), /金映閣/);
    assert.equal(await range('新濠影滙至新濠天地'), '17:20–17:50');
    assert.equal(await range('金映閣晚餐'), '17:50–18:45');
    await nav('d4');
    await checkSingleMuseum();
    await checkTrip('303–393', '4,434–6,856');
    await choose('race');
    await checkSingleMuseum(false);
    await checkTrip('293–383', '4,509–6,931');
    await choose('dual');
    await checkDay(...dual);
    assert.equal(await range('回房、休息與晚餐'), '19:15–20:05');
    assert.match(await page.locator('#d4 .notice').innerText(), /8 小時 40 分/);
    await jump('schedule');
    await nav('d3');
    await checkDay('d3', 4, '172–212', '3,216–4,660.40', '1 威尼斯人 → 2 威尼斯人 teamLab → 3 旅遊塔 → 4 威尼斯人 → 5 新濠天地水舞間 → 6 威尼斯人');
    await checkTrip('423–533', '5,282–7,696.40');
    await choose('early');
    await checkDay(...earlySunday);
    await checkTrip('276–356', '3,891–6,171');
    await nav('d4');
    await checkSingleMuseum();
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
    await checkClocks();
    console.log(width + 'px: five days, four plans and actual times passed');
  }
  await checkSharedStorage();
  console.log('Cross-tab edits, conflict handling and resets passed');
  await page.goto(url + '#d4~dual');
  await page.reload();
  await checkDay(...dual);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkDay(...dual);
  await page.locator('#map-d4 .route-pin').first().click();
  await page.locator('#d4 .route-views [data-scope=leg][aria-pressed=true]').waitFor();
  const route = page.locator('#d4 .route-map');
  await route.locator('.route-list button').nth(2).click();
  await route.locator('.route-card strong').getByText(/黃枝記/).waitFor();
  assert.match(await route.locator('.leg-nav').getAttribute('href'), /maps\/dir\/.*destination=/);
  await route.locator('.fit-route').click();
  assert.equal(await route.locator('.route-list [aria-pressed="true"]').textContent(), '3 黃枝記');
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
    if (offline === 'tiles') {
      await page.locator('#d4 .route-map .caption').getByText(/離線地圖/).waitFor();
      await page.locator('#map-d4 canvas.leaflet-tile-loaded').first().waitFor();
    } else {
      // Leaflet is embedded. Losing the CDN no longer removes the online map.
      await page.locator('#map-d4 img.leaflet-tile-loaded').first().waitFor();
    }
    assert.ok(await page.locator('#map-d4').isVisible());
    assert.equal(await page.locator('#d4 .route-list button:visible').count(), 9);
    assert.ok(await page.locator('#d4 .atlas img:visible').first().evaluate(img => img.naturalWidth > 0));
    await checkTrip('423–533', '5,282–7,696.40');
  }
  await checkPostcards();
  console.log('Ten offline postcards, plan selection, zoom, and clock isolation passed');
  async function checkVisualLayout() {
    await page.goto(url + '?now=2027-01-30T11:15#home');
    for (const width of [320, 390, 621, 771, 1320]) {
      await page.setViewportSize({width,height:844});
      for (const large of [false,true]) {
        if (await page.locator('html').evaluate(el=>el.classList.contains('big')) !== large) await page.click('#larger');
        const bad=await page.evaluate(()=>{
          const problems=[];
          const rect=selector=>document.querySelector(selector).getBoundingClientRect();
          const cover=rect('.skyline'),intro=rect('.intro p');
          if (cover.left<intro.right && cover.top<intro.bottom) problems.push('skyline covers introduction');
          for (const card of document.querySelectorAll('.overview')) {
            const image=card.querySelector('.thumbnail').getBoundingClientRect();
            if (!image.width || image.right>card.querySelector('h3').getBoundingClientRect().left) problems.push('photo overlaps title');
          }
          if (document.documentElement.scrollWidth>innerWidth) problems.push('overflow');
          return problems;
        });
        assert.deepEqual(bad,[],width+'px large='+large+' '+bad);
      }
    }
    await page.click('#larger');
    await page.setViewportSize({width:320,height:720});
    await nav('d2');
    const hero=page.locator('#d2 .day-photo');
    assert.equal(await hero.locator('button:visible').count(),2);
    assert.equal(await page.locator('#d2 .is-now h4').evaluate(el=>getComputedStyle(el,'::before').content),'"進行中"');
    await hero.locator('.quick-open').click();
    await page.click('#quick-size');
    assert.ok(await page.locator('#quick').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.click('#quick-close');
    await page.emulateMedia({media:'print'});
    assert.ok(await page.locator('#d2 .quick-open').isHidden());
    assert.ok(await page.locator('#countdown').isHidden());
    await page.emulateMedia({media:'screen'});
    console.log('Cover, photo spacing, day actions, live badge and print layout passed');
  }

  async function checkV222() {
    await page.setViewportSize({width:320,height:844});
    await context.grantPermissions(['clipboard-read','clipboard-write'], {origin:new URL(url).origin});
    let visit = 0;
    const open = async (day='d2', now='2027-01-30T11:15') => {
      await page.goto(url+'?visit='+ ++visit+'&now='+now+'#'+day);
      await page.locator('#'+day.split('~')[0]).waitFor();
    };
    const quick = async () => {
      await page.locator('.quick-open:visible').first().click();
      await page.locator('#quick').waitFor();
    };
    const download = async selector => {
      const [file] = await Promise.all([page.waitForEvent('download'),page.click(selector)]);
      return fs.readFileSync(await file.path());
    };
    const cases = [
      async function run01() {
        await open('d3~dual');await quick();
        assert.match(await page.innerText('#quick-list'), /旋轉餐廳/);
        await page.click('#quick-list button');
        await page.waitForSelector('#d3 .stop:focus');
      },
      async function run02() {
        await open('home~early');await quick();
        await page.click('#quick-days button:nth-child(3)');
        assert.match(await page.innerText('#quick-list'), /下午場/);
        assert.ok(page.url().endsWith('#home~early'));
      },
      async function run03() {
        await open();await quick();
        assert.match(await page.innerText('.quick-live'),/熊貓館/);
        await page.click('#quick-live');await page.waitForSelector('.is-now:focus');
      },
      async function run04() {
        await open();await quick();await page.click('.quick-live button:last-child');
        assert.match(await page.innerText('#taxi-main'),/熊貓館/);
        await page.click('#taxi-close');assert.ok(await page.isVisible('#quick'));
      },
      async function run05() {
        await open('home~dual');await quick();
        await page.click('#quick-days button:nth-child(4)');
        await page.locator('#quick-actions').getByText('當日地圖').click();
        await page.waitForSelector('#d4 .route-map:focus');
        assert.ok(page.url().endsWith('#d4~dual'));
      },
      async function run06() {
        await open('d3~early','2027-01-31T16:20');await quick();
        assert.match(await page.innerText('#quick-deadline'),/16:30.*10 分鐘/);
        await page.click('#quick-days button:first-child');
        assert.equal(await page.innerText('#quick-deadline'),'');
      },
      async function run07() {
        await open();await quick();await page.getByRole('button',{name:'集合卡'}).click();
        assert.match(await page.innerText('#meet-card'),/熊貓館/);
        await page.selectOption('#meet-stop','2');
        assert.match(await page.innerText('#meet-card'),/喜蓮/);
      },
      async function run08() {
        await open();await quick();await page.getByRole('button',{name:'集合卡'}).click();
        await page.fill('#meet-time','11:40');await page.fill('#meet-note','門口');
        assert.match(await page.innerText('#meet-card'),/11:40[\s\S]*門口/);
        assert.equal(await page.locator('#d2 .is-now time').first().textContent(),'10:50');
      },
      async function run09() {
        await open();await quick();await page.getByRole('button',{name:'集合卡'}).click();
        await page.fill('#meet-note','正門右邊');await page.click('#meet-tools button');
        await page.getByText('已複製集合資訊。').waitFor();
        assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/正門右邊/);
      },
      async function run10() {
        await open();await quick();await page.getByRole('button',{name:'集合卡'}).click();
        await page.fill('#meet-note','大門右側的旅客服務中心前方集合');
        const png=await download('#meet-tools button:last-child');
        assert.equal(png.readUInt32BE(16),1080);
        assert.ok(png.readUInt32BE(20)>500);
      },
      async function run11() {
        await open('d3~dual');await quick();
        const png=await download('#day-image');
        assert.equal(png.readUInt32BE(16),1080);assert.ok(png.readUInt32BE(20)>1600);
      },
      async function run12() {
        await open('d3~dual');await quick();
        await page.getByText('複製文字',{exact:true}).click();
        await page.locator('#quick-status').getByText(/已複製/).waitFor();
        const text=await page.evaluate(()=>navigator.clipboard.readText());
        assert.match(text,/旋轉餐廳/);assert.doesNotMatch(text,/PRIVATE-D2|TEST99|司機卡/);
      },
      async function run13() {
        await open('d3~early');await quick();
        await page.locator('#quick-share').getByText('複製連結').click();
        await page.locator('#quick-status').getByText(/已複製/).waitFor();
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),url+'#d3~early');
      },
      async function run14() {
        await open('prep');await page.fill('[data-vault="tower"]','TOWER-PRIVATE');
        await open('d3~dual');await quick();assert.equal(await page.innerText('#quick-booking div'),'');
        await page.click('#quick-booking summary');await page.locator('#quick-booking p').filter({hasText:'TOWER-PRIVATE'}).waitFor();
        await page.click('#quick-days button:first-child');
        assert.equal(await page.locator('#quick-booking div').textContent(),'');
      },
      async function run15() {
        await open();await quick();await page.focus('#quick-list li:first-child button');
        await page.evaluate(()=>{window.__macaoTestNow='2027-01-30T12:16';document.dispatchEvent(new Event('visibilitychange'))});
        assert.match(await page.innerText('.quick-live'),/喜蓮/);
        assert.ok(await page.isVisible('#quick-list li:first-child button:focus'));
      },
      async function run16() {
        await open();await quick();
        const size=()=>page.locator('#quick-list button').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
        const before=await size();await page.click('#quick-size');
        assert.ok(await size()>before);
        assert.ok(await page.locator('#quick').evaluate(el=>el.scrollWidth<=el.clientWidth));
      },
      async function run17() {
        await open();
        const star=page.locator('#d2 .is-now .save-place');
        await star.click();await page.reload();
        assert.equal(await star.getAttribute('aria-pressed'),'true');
        await star.click();assert.equal(await star.getAttribute('aria-pressed'),'false');
      },
      async function run18() {
        await open('d3~dual');
        await page.locator('#d3 .stop:visible').filter({hasText:'360° 旋轉餐廳'}).first().locator('.save-place').click();
        await open('home~dual');await page.click('#favorite-list summary');
        await page.locator('#favorite-list button').filter({hasText:'旋轉餐廳'}).click();
        await page.waitForSelector('#d3 .stop:focus');
      },
      async function run19() {
        await open('d4~science');await quick();await page.click('#quick-rain summary');
        assert.match(await page.innerText('#quick-rain p'),/科學館/);
        assert.doesNotMatch(await page.innerText('#quick-rain p'),/賽車館/);
      },
      async function run20() {
        await open('home');
        await page.fill('#stop-query','Ｄ２ 熊貓');
        assert.equal(await page.locator('#stop-results li').count(),1);
        await page.fill('#stop-query','D1 熊貓');
        assert.equal(await page.locator('#stop-results li').count(),0);
      },
      async function run21() {
        await open('rides~dual');
        await page.selectOption('#cash-filter','D3');
        assert.match(await page.innerText('#cash-compare'),/行程預估 MOP/);
        const dual=await page.innerText('#cash-compare');
        await open('rides');await page.selectOption('#cash-filter','D3');
        assert.notEqual(await page.innerText('#cash-compare'),dual);
      },
      async function run22() {
        await open('rides');await page.click('#spending summary');
        assert.equal(await page.locator('#spending button').count(),5);
        await page.click('#spending button:nth-child(4)');
        assert.equal(await page.inputValue('#cash-filter'),'D4');
      },
      async function run23() {
        await open('rides');await page.selectOption('#cash-filter','D4');
        await page.fill('#cash-form [name=item]','=1+1,"票"');await page.fill('#cash-form [name=amt]','45.25');
        await page.click('#cash-form [type=submit]');
        const csv=(await download('#cash-csv')).toString();
        assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes('2027-02-01'));
        assert.ok(csv.includes("'=1+1,"));assert.ok(csv.includes('""票""'));
      },
      async function run24() {
        await open();await page.click('#calcBtn');await page.fill('#calc-hkd','100');
        await page.fill('#rate-hkd-mop','1.05');
        assert.equal(await page.inputValue('#calc-hkd'),'100');
        assert.equal(Number(await page.inputValue('#calc-mop')),105);
        await page.fill('#calc-twd','500');
        await page.fill('#rate-mop-twd','4');
        assert.equal(Number(await page.inputValue('#calc-mop')),125);
      },
      async function run25() {
        await open('d4~dual');await page.click('#calcBtn');await page.fill('#calc-mop','120.25');
        await page.click('#calc-log');
        await page.waitForSelector('#cash-form [name=item]:focus');
        assert.equal(await page.inputValue('#cash-form [name=amt]'),'120.25');
        assert.equal(await page.inputValue('#cash-form [name=day]'),'D4');
        await page.click('#calcBtn');await page.fill('#calc-mop','200');await page.click('#calc-log');
        assert.match(await page.innerText('#calc-status'),/未儲存/);
      },
      async function run26() {
        await open();await page.click('#d2 .journal summary');
        await page.fill('#d2 .journal textarea','私人回顧-景點');
        await open('prep');await page.click('#recap summary');
        await page.waitForSelector('#recap p');
        assert.equal(await page.locator('#recap p').count(),5);
        assert.match(await page.innerText('#recap'),/私人回顧-景點/);
      },
      async function run27() {
        await open('prep');await page.fill('[data-vault="hotel"]','BOOKING-NOT-FOR-RECAP');
        await page.click('#recap summary');page.once('dialog',d=>d.accept());
        const txt=(await download('#recap-save')).toString();
        assert.match(txt,/2027 澳門五天四夜/);assert.doesNotMatch(txt,/BOOKING-NOT-FOR-RECAP/);
      },
      async function run28() {
        await open();
        const star=page.locator('#d2 .is-now .save-place');
        if(await star.getAttribute('aria-pressed')!=='true')await star.click();
        await open('prep');page.once('dialog',d=>d.accept());
        const code=(await download('#vault-download')).toString();
        assert.ok(JSON.parse(Buffer.from(code,'base64')).stars.some(key=>key.includes('熊貓')));
        await open();await star.click();
        await open('prep');await page.click('#vault-import-toggle');await page.fill('#vault-import-text',code);
        page.once('dialog',d=>d.accept());await page.click('#vault-import-apply');
        await open();assert.equal(await star.getAttribute('aria-pressed'),'true');
      },
      async function run29() {
        await open();await quick();await page.getByRole('button',{name:'集合卡'}).click();
        await page.fill('#meet-note','不保留集合位置');
        await page.evaluate(()=>{location.hash='#d5'});
        await page.waitForSelector('#d5');
        await page.waitForSelector('#meeting',{state:'hidden'});
        assert.ok(await page.isHidden('#quick'));
        await page.waitForFunction(()=>!document.querySelector('#meet-note').value);
      },
      async function run30() {
        await page.goto(url+'?travel=1#d3~dual');
        await quick();await page.getByRole('button',{name:'集合卡'}).click();
        await page.fill('#meet-note','PRIVATE-MEETING-222');
        await page.click('#meet-close');await page.click('#quick-close');
        await page.click('#share');
        const [file] = await Promise.all([page.waitForEvent('download'),page.click('#sharebody a[download]')]);
        const html=fs.readFileSync(await file.path(),'utf8');
        assert.doesNotMatch(html,/PRIVATE-MEETING-222|TOWER-PRIVATE|BOOKING-NOT-FOR-RECAP|私人回顧-景點/);
        assert.equal((html.match(/id="day-image"/g)||[]).length,1);
        assert.match(html, /<select id="taxi-pick"[^>]*><\/select>/);
        const saved = (await file.path())+'.html';
        await file.saveAs(saved);
        try {
          const localUrl=pathToFileURL(saved).href;
          await page.route(localUrl,route=>route.continue(),{times:1});
          await page.goto(localUrl);
          assert.equal(await page.locator('.travel-nav, .travel-switch, #travel-picker').count(),0);
          assert.equal(await page.locator('#taxi-pick option').count(),19);
          await quick();
          assert.equal(await page.locator('#quick-share button').count(),2);
        } finally {
          fs.unlinkSync(saved);
        }
      },
    ];
    for (const run of cases) {
      await run();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, run.name);
    }
    console.log('Family tools and trip utilities passed', cases.length);
  }

  async function checkV221() {
    await page.setViewportSize({width:320,height:844});
    await page.goto(url + '#d2~dual');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    assert.equal(await page.locator('.return-hotel').count(), 5);
    await page.locator('#d2 .return-hotel').click();
    assert.match(await page.locator('#taxi-main').innerText(), /威尼斯人・西翼大堂/);
    await page.locator('#taxi-close').click();
    assert.ok(page.url().endsWith('#d2~dual'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await nav('home');
    await page.locator('#home .ics-setting select').selectOption('30');
    await page.reload();
    assert.equal(await page.locator('#prep .ics-setting select').inputValue(), '30');
    const [calendar] = await Promise.all([page.waitForEvent('download'), page.click('#home .ics-export')]);
    const events = fs.readFileSync(await calendar.path(), 'utf8').split('BEGIN:VEVENT').slice(1);
    assert.ok(events.length > 8);
    for (const event of events) assert.equal(event.match(/TRIGGER:-PT30M/g)?.length, 1);
    assert.ok(events.some(event => event.includes('TRIGGER:-PT120M')));
    await nav('d3');
    const kit = schedule.locator('.day-kit');
    await kit.locator('summary').click();
    assert.match(await kit.innerText(), /旋轉餐廳/);
    await kit.locator('input').first().check();
    await choose('regular');
    assert.doesNotMatch(await kit.textContent(), /旋轉餐廳/);
    assert.match(await kit.locator('summary').innerText(), /1 \/ 5/);
    await page.reload();
    assert.ok(await kit.locator('input').first().isChecked());
    await nav('d2');
    assert.ok(!await kit.locator('input').first().isChecked());
    await enterStop('澳門大熊貓館', '10:50', '');
    assert.equal(await schedule.locator('progress').getAttribute('value'), '0');
    await enterStop('澳門大熊貓館', '10:50', '11:55');
    assert.equal(await schedule.locator('progress').getAttribute('value'), '1');
    await page.reload();
    assert.equal(await schedule.locator('.stop[data-finished]').count(), 1);
    await restore();
    assert.equal(await schedule.locator('.stop[data-finished],progress').count(), 0);
    await depart('10:39');
    const advice = schedule.locator('.delay-tip button');
    assert.equal(await advice.count(), 0);
    await depart('10:40');
    assert.equal(await advice.count(), 1);
    await depart('11:10');
    assert.equal(await advice.count(), 2);
    assert.ok(await schedule.evaluate(el =>
      el.querySelector('.delay-tip').getBoundingClientRect().bottom <
      el.querySelector('.dwell-guard').getBoundingClientRect().top));
    await advice.first().click();
    assert.match(await page.locator('.stop:focus h4').innerText(), /官也街/);
    assert.equal(await timing.locator('input').inputValue(), '11:10');
    await restore();
    assert.equal(await advice.count(), 0);
    const diary = page.locator('#d2 .journal');
    await diary.locator('summary').click();
    await diary.locator('textarea').fill('PRIVATE-D2 熊貓很可愛');
    await page.reload();
    assert.equal(await diary.locator('textarea').inputValue(), 'PRIVATE-D2 熊貓很可愛');
    assert.equal(await page.locator('#d3 .journal textarea').inputValue(), '');
    await page.emulateMedia({media:'print'});
    assert.ok(await diary.isHidden());
    await page.emulateMedia({media:'screen'});
    await nav('prep');
    const downloadBackup = async () => {
      page.once('dialog', d => d.accept());
      const [file] = await Promise.all([page.waitForEvent('download'),page.click('#vault-download')]);
      return JSON.parse(Buffer.from(fs.readFileSync(await file.path(),'utf8'),'base64'));
    };
    const basic = await downloadBackup();
    assert.equal(basic.notes, undefined);
    assert.equal(basic.kit.length, 1);
    await page.check('#backup-diary');
    const full = await downloadBackup();
    assert.equal(full.notes.d2, 'PRIVATE-D2 熊貓很可愛');
    const importBackup = async data => {
      await page.click('#vault-import-toggle');
      await page.fill('#vault-import-text',Buffer.from(JSON.stringify(data)).toString('base64'));
      page.once('dialog', d => d.accept());
      await page.click('#vault-import-apply');
    };
    full.notes.d2 = 'RESTORED-旅程';
    await importBackup(full);
    await importBackup({...basic,v:1});
    await page.reload();
    assert.equal(await diary.locator('textarea').inputValue(), 'RESTORED-旅程');
    assert.equal(await page.locator('#d3 .day-kit:has(input:checked)').count(), 6);
    await nav('rides');
    const receipt = async name => {
      await page.fill('#cash-form [name=item]',name);
      await page.fill('#cash-form [name=amt]','20');
      await page.click('#cash-form [type=submit]');
    };
    await receipt('蛋塔');
    await receipt('車費');
    await page.locator('.cash-del').first().click();
    await receipt('午餐');
    await page.click('#cash-undo');
    assert.deepEqual(await page.locator('.cash-name').allTextContents(), ['午餐 · 修改','車費 · 修改','蛋塔 · 修改']);
    page.once('dialog', d => d.accept());
    await page.click('#cash-clear');
    assert.equal(await page.locator('.cash-name').count(), 0);
    await page.click('#cash-undo');
    await page.reload();
    assert.equal(await page.locator('.cash-name').count(), 3);
    assert.ok(await page.isHidden('#cash-undo'));
    await nav('prep');
    const todo = page.locator('.checks input');
    await todo.first().check();
    await page.click('#check-filter');
    assert.ok(await todo.first().isHidden());
    for (const item of await todo.all()) if (!await item.isChecked()) await item.check();
    assert.match(await page.innerText('#check-status'), /已全部確認/);
    await page.emulateMedia({media:'print'});
    assert.ok(await todo.first().isVisible());
    await page.emulateMedia({media:'screen'});
    await page.click('#check-filter');
    assert.ok(await todo.first().isChecked());
    await page.goto(url + '#d4~science');
    await page.locator('#d4').waitFor();
    await choose('dual');
    await page.goto(url + '?reopen=1#home~early');
    assert.ok(page.url().endsWith('#home~early'));
    assert.match(await page.innerText('#resume-day'), /2\/1 雙館版/);
    await page.click('#resume-day button:first-child');
    await page.locator('#d4').waitFor();
    assert.ok(page.url().endsWith('#d4~dual'));
    await nav('home');
    await page.click('#resume-day button:last-child');
    await page.reload();
    assert.ok(await page.isHidden('#resume-day'));
    console.log('Travel day tools passed');
  }

  async function checkV219() {
    // Copy fixes verified
    await page.goto(url + '#rides');
    await page.reload();
    const ridesText = await page.locator('#rides').textContent();
    assert.doesNotMatch(ridesText, /熊貓館門票/);
    assert.match(ridesText, /大熊貓館免費/);
    await nav('prep');
    assert.match(await page.locator('#prep').textContent(), /若選雙館版，預訂週日 13:30 旅遊塔旋轉午餐/);

    // Manual dark/light theme toggle & persistence
    await page.locator('#themeBtn').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await page.locator('#themeBtn').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');

    // Hotel inquiry bilingual copy & private booking vault + backup round-trip
    await context.grantPermissions(['clipboard-write', 'clipboard-read'], { origin: 'https://itinerary.test' });
    await page.locator('[data-copy="hotel-zh"]').click();
    await page.locator('#msg').getByText(/已複製中文詢問範本/).waitFor();
    await page.locator('[data-copy="hotel-en"]').click();
    await page.locator('#msg').getByText(/已複製英文詢問範本/).waitFor();
    await page.locator('[data-vault="flight"]').fill('JX205-TEST99');
    await page.locator('[data-vault="hotel"]').fill('VEN-8822');
    await page.reload();
    assert.equal(await page.locator('[data-vault="flight"]').inputValue(), 'JX205-TEST99');
    assert.equal(await page.locator('[data-vault="hotel"]').inputValue(), 'VEN-8822');
    page.once('dialog', d => d.accept());
    const [backup] = await Promise.all([page.waitForEvent('download'), page.locator('#vault-download').click()]);
    const backupPath = await backup.path();
    const bytes = fs.readFileSync(backupPath, 'utf8');
    assert.equal(JSON.parse(Buffer.from(bytes, 'base64')).vault.flight, 'JX205-TEST99');
    const exportedCode = await page.evaluate(() => {
      const data = {
        v: 1,
        vault: { flight: 'JX205-IMPORTED', hotel: 'VEN-9999' },
        cash: { start: 1200, items: [{ id: '1', day: 'D2', item: '安德魯蛋塔', amt: 66, pay: 'cash' }] },
        rates: { mopTwd: 4.15, hkdMop: 1.03 },
        checks: [true]
      };
      const bytes = new TextEncoder().encode(JSON.stringify(data));
      let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      return btoa(bin);
    });
    await page.locator('#vault-import-toggle').click();
    await page.setViewportSize({ width: 320, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.setViewportSize({ width: 390, height: 844 });
    const applyBackup = () => page.locator('#vault-import-apply').click();
    await page.locator('#vault-import-text').fill(btoa('{"v":1,"vault":{}}'));
    await applyBackup();
    assert.match(await page.locator('#vault-status').innerText(), /未覆蓋/);
    await page.locator('#vault-import-text').fill(exportedCode);
    let prompt;
    page.once('dialog', d => { prompt = d.message(); return d.dismiss(); });
    await applyBackup();
    assert.match(prompt, /花費 1 筆/);
    assert.equal(await page.locator('[data-vault="flight"]').inputValue(), 'JX205-TEST99');
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'family-guide:macao-2027:v1:macao-2027-cash-v1') {
          Storage.prototype.setItem = original;
          throw new Error('quota');
        }
        return original.call(this, key, value);
      };
    });
    page.once('dialog', d => d.accept());
    await applyBackup();
    assert.match(await page.locator('#vault-status').innerText(), /儲存失敗/);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('family-guide:macao-2027:v1:macao-2027-vault-v1')).flight), 'JX205-TEST99');
    await page.locator('[data-vault="flight"]').fill('CHANGED');
    await page.locator('#vault-file').setInputFiles(backupPath);
    page.once('dialog', d => d.accept());
    await applyBackup();
    await page.locator('#vault-import-box').waitFor({state:'hidden'});
    assert.equal(await page.locator('[data-vault="flight"]').inputValue(), 'JX205-TEST99');
    await page.locator('#vault-import-toggle').click();
    await page.locator('#vault-import-text').fill(exportedCode);
    page.once('dialog', d => d.accept());
    await page.locator('#vault-import-apply').click();
    assert.equal(await page.locator('[data-vault="flight"]').inputValue(), 'JX205-IMPORTED');
    assert.ok(await page.locator('.checks input').first().isChecked());
    await page.locator('.checks input').first().uncheck();

    // Cash tracker in #rides
    await nav('rides');
    assert.equal(await page.locator('#cash-start').inputValue(), '1200');
    assert.match(await page.locator('#cash-summary').textContent(), /MOP 1,134/);
    await page.locator('#cash-form input[name="item"]').fill('瑪嘉烈蛋塔');
    await page.locator('#cash-form input[name="amt"]').fill('900');
    await page.locator('#cash-form button[type="submit"]').click();
    assert.ok(await page.locator('#cash-summary .cash-stat.low').isVisible());
    assert.match(await page.locator('#cash-summary').textContent(), /MOP 234/);
    await page.reload();
    assert.equal(await page.locator('#cash-list li').count(), 2);
    await page.locator('#cash-list li .cash-del').first().click();
    assert.equal(await page.locator('#cash-list li').count(), 1);

    // Editing a receipt moves it between day totals without double charging cash.
    await page.locator('#cash-filter').selectOption('D2');
    await page.locator('#cash-list .cash-name').click();
    await page.locator('#cash-form [name=pay]').selectOption('card');
    await page.locator('#cash-form [name=day]').selectOption('D3');
    await page.locator('#cash-form [name=amt]').fill('66.25');
    await page.locator('#cash-form [type=submit]').click();
    assert.match(await page.locator('#cash-total').innerText(), /D3 · 1 筆 · MOP 66.25/);
    assert.match(await page.locator('#cash-summary').innerText(), /MOP 1,200/);
    await page.locator('#cash-filter').selectOption('D2');
    assert.equal(await page.locator('#cash-list li').count(), 0);
    await page.reload();
    await page.locator('#cash-list .cash-name').click();
    await page.locator('#cash-form [name=amt]').fill('9');
    await page.locator('#cash-cancel').click();
    assert.match(await page.locator('#cash-total').innerText(), /刷卡 66.25/);

    await page.setViewportSize({ width: 320, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.emulateMedia({media:'print'});
    assert.ok(await page.locator('#cash-box').isHidden());
    await page.emulateMedia({media:'screen'});
    await page.setViewportSize({ width: 390, height: 844 });

    // Offline currency converter
    await page.locator('#calcBtn').click();
    await page.locator('#calc').waitFor();
    await page.locator('#calc [data-mop="500"]').click();
    assert.equal(await page.locator('#calc-mop').inputValue(), '500');
    assert.match(await page.locator('#calc-tip').textContent(), /多花約 MOP/);
    await page.locator('#rate-mop-twd').fill('4');
    await page.locator('#calc-close').click();
    assert.match(await page.locator('#cash-total').innerText(), /NT\$ 265/);

    // Taxi driver full-screen card from stop & from the route card
    await nav('d2');
    await page.locator('#d2 .taxi-btn[data-taxi="wynn"]').click();
    await page.locator('#taxiCard').waitFor();
    assert.match(await page.locator('#taxi-main').textContent(), /永利皇宮/);
    assert.match(await page.locator('#taxi-warn').textContent(), /唔係澳門半島/);
    await page.locator('#taxi-hotel').click();
    assert.match(await page.locator('#taxi-main').textContent(), /威尼斯人・西翼大堂/);
    await page.locator('#taxi-close-btn').click();
    await page.locator('#d2 .route-list button').nth(1).click();
    await page.locator('#d2 .route-card .leg-taxi').click();
    await page.locator('#taxiCard').waitFor();
    assert.match(await page.locator('#taxi-main').textContent(), /大熊貓館/);
    await page.locator('#taxi-close').click();

    // Dwell guard連動校時 (Day 3 night show exceeds 10.5h; Day 4 single ok then late departure exceeds)
    await nav('d3');
    const d3Dwell = page.locator('#d3 .schedule:visible .dwell-guard');
    await d3Dwell.locator(':scope > summary').click();
    await d3Dwell.locator('.dwell-start').fill('10:00');
    await d3Dwell.locator('.dwell-save').click();
    assert.ok(await d3Dwell.evaluate(el => el.classList.contains('is-over')));
    assert.match(await d3Dwell.locator('.dwell-report').textContent(), /21:45 回房.*超過上限/);
    await d3Dwell.locator('.dwell-clear').click();
    assert.match(await d3Dwell.locator('.dwell-pill').textContent(), /未設定/);
    await nav('d4');
    const d4Dwell = page.locator('#d4 .schedule:visible .dwell-guard');
    await d4Dwell.locator(':scope > summary').click();
    await d4Dwell.locator('.dwell-start').fill('10:00');
    await d4Dwell.locator('.dwell-save').click();
    assert.match(await d4Dwell.locator('.dwell-report').textContent(), /18:20 回房.*尚餘/);
    await depart('13:00');
    assert.ok(await d4Dwell.evaluate(el => el.classList.contains('is-over')));
    assert.match(await d4Dwell.locator('.dwell-report').textContent(), /超過上限/);
    await restore();
    assert.match(await d4Dwell.locator('.dwell-report').textContent(), /18:20 回房.*尚餘/);
    await d4Dwell.locator('.dwell-clear').click();

    // Dynamic ICS export (regular vs dual)
    await nav('home');
    const [dlRegular] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#home .ics-export').click()
    ]);
    assert.equal(dlRegular.suggestedFilename(), 'macao-2027-regular.ics');
    await nav('d3');
    await choose('dual');
    await nav('home');
    const [dlDual] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#home .ics-export').click()
    ]);
    assert.equal(dlDual.suggestedFilename(), 'macao-2027-dual.ics');

    // Today Mode live stop highlight (?now=2027-01-30T11:15) & pure h4 textContent
    await page.goto(url + '?now=2027-01-30T11:15#home');
    assert.equal(await page.locator('#cash-form select[name=day]').inputValue(), 'D2');
    await page.locator('#today-banner').waitFor();
    assert.match(await page.locator('#today-banner').textContent(), /今天是 Day 2（1\/30 週六）.*澳門大熊貓館/);
    await page.locator('#today-banner a').click();
    await page.locator('#d2 .stop.is-now').waitFor();
    assert.equal(await page.locator('#d2 .stop.is-now').getAttribute('data-live'), '進行中');
    assert.equal(await page.locator('#d2 .stop.is-now h4').textContent(), '澳門大熊貓館');

    await page.waitForFunction(() => {
      const stop = document.activeElement;
      return stop.matches('#d2 .stop.is-now') &&
        stop.getBoundingClientRect().top >= document.querySelector('#d2 .day-nav').getBoundingClientRect().bottom - 1;
    });
    await nav('home');
    assert.match(await page.locator('#today-banner').innerText(), /下一站 12:15 .*還有 60 分鐘/);
    await page.evaluate(() => {
      window.__macaoTestNow = '2027-01-30T10:00';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.match(await page.locator('#today-banner').innerText(), /還有 10 分鐘/);
    await page.locator('#today-banner a').click();
    await page.locator('#d2 .stop.is-next:focus').waitFor();
    await nav('home');
    await page.evaluate(() => {
      window.__macaoTestNow = '2027-01-30T23:55';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.match(await page.locator('#today-banner').innerText(), /行程已結束/);
    assert.equal(await page.locator('.stop[data-live]').count(), 0);

    // Offline search only exposes active-plan stops and preserves the selected plan.
    const search = page.locator('#stop-query'), results = page.locator('#stop-results li');
    await search.fill('旅遊塔');
    assert.equal(await results.count(), 0);
    await page.evaluate(() => { location.hash = '#home~dual'; });
    await results.first().waitFor();
    await results.first().locator('button').first().click();
    await page.locator('#d3 .stop:focus').waitFor();
    assert.ok(page.url().endsWith('#d3~dual'));
    await nav('home');
    await search.fill('TEAm lab');
    assert.equal(await results.count(), 2); // The visit and the transfer both mention teamLab.
    assert.match(await results.first().innerText(), /11:00.*teamLab/s);
    await search.fill('熊貓');
    await results.first().getByRole('button', { name: /給司機看/ }).click();
    assert.match(await page.locator('#taxi-main').innerText(), /大熊貓/);
    await page.locator('#taxi-close').click();
    await page.locator('#stop-clear').click();
    assert.equal(await results.count(), 0);

    // RFC 5545 ICS line-length compliance (<= 75 UTF-8 bytes per physical line)
    const icsPath = await dlDual.path();
    const icsBytes = fs.readFileSync(icsPath, 'utf8');
    const unfolded = icsBytes.replace(/\r\n /g, '');
    assert.ok(unfolded.includes('旋轉餐廳'));
    assert.ok(unfolded.includes('正門大堂'));
    for (const rawLine of icsBytes.split('\r\n')) {
      assert.ok(Buffer.byteLength(rawLine, 'utf8') <= 75, 'ICS line exceeds 75 octets: ' + rawLine);
    }

    // Exported HTML privacy & hidden state check via real makeFile() download
    await page.goto(url + '?travel=1&now=2027-01-30T11:15#d2');
    await nav('home');
    await nav('d2');
    await page.click('#d2 .journal summary');
    await page.fill('#d2 .journal textarea', 'HIDDEN-TRIP-DIARY');
    await nav('home');
    await page.locator('#stop-query').fill('熊貓');
    await page.locator('#share').click();
    const [dlHtml] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#sharebody a[download="macau-2027.html"]').click()
    ]);
    const exportedText = fs.readFileSync(await dlHtml.path(), 'utf8');
    assert.ok(!exportedText.includes('HIDDEN-TRIP-DIARY'));
    assert.doesNotMatch(exportedText, /id="resume-day"|data-finished=""|class="day-kit js-only"/);
    assert.match(exportedText, /id="stop-results"><\/ul>/);
    assert.ok(!exportedText.includes('JX205-IMPORTED'), 'Vault secret leaked into exported HTML');
    assert.ok(!exportedText.includes('66.25（約 NT$ 265'), 'Daily total leaked');
    assert.ok(!exportedText.includes('MOP 234'), 'Cash balance leaked into exported HTML');
    assert.ok(!exportedText.includes('data-live='), 'Live stop state leaked into exported HTML');
    assert.match(exportedText, /id="weather-card"[^>]*hidden/);
    assert.match(exportedText, /id="today-banner"[^>]*hidden/);
    assert.match(exportedText, /id="vault-import-box"[^>]*hidden/);
    await page.locator('#closeSharing').click();

    // Anchor the mocked five-day response to its local date even after this trip ends.
    await page.clock.setFixedTime(new Date('2027-01-29T01:00:00Z'));
    await page.route('https://api.open-meteo.com/**', route => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        daily: {
          time: ['2027-01-29', '2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02'],
          weathercode: [0, 2, 61, 3, 1],
          temperature_2m_max: [19, 18, 17, 18, 20],
          temperature_2m_min: [13, 14, 13, 14, 15],
          precipitation_sum: [0, 0, 8.2, 0.5, 0],
          precipitation_probability_max: [10, 20, 75, 25, 10]
        }
      })
    }));
    await page.goto(url + '#home');
    await page.locator('#weather-card').waitFor();
    assert.equal(await page.locator('#weather-list li').count(), 5);
    assert.match(await page.locator('#weather-tip').textContent(), /防風外套.*摺疊傘/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
    await page.unroute('https://api.open-meteo.com/**');

    // PWA manifest attribute present
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), './manifest.webmanifest');
  }
  offline = '';
  await checkV219();
  await checkV221();
  await checkV222();
  await checkVisualLayout();
  await checkOfflineInstall(browser);
  console.log('Macao tools, stop search, today mode, daily expenses and private backup recovery passed');
  assert.deepEqual(errors, []);
  console.log('Direct link, resize, route card and offline fallback passed');
} finally {
  await browser.close();
}

// A real service worker needs a secure origin and requests outside Playwright routing.
async function checkOfflineInstall(browser) {
  let failure = '';
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = path.slice('/macao-2027/'.length) || 'index.html';
    const types = new Map([['index.html','text/html'], ['sw.js','text/javascript'],
      ['manifest.webmanifest','application/manifest+json'], ['icon.svg','image/svg+xml'],
      ['icon-192.png','image/png'], ['icon-512.png','image/png']]);
    if (!path.startsWith('/macao-2027/') || !types.has(file) || failure === file) {
      res.writeHead(503).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types.get(file) + '; charset=utf-8', 'Cache-Control':'no-store' });
    const source = fs.readFileSync(new URL('./dist/site/macao-2027/' + file, import.meta.url));
    res.end(failure === 'icon.svg' && file === 'sw.js'
      ? Buffer.concat([source,Buffer.from('\n// Trigger an upgrade with a missing asset\n')]) : source);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const ctx = await browser.newContext();
  try {
    const tab = await ctx.newPage();
    tab.setDefaultTimeout(10000);
    const base = 'http://127.0.0.1:' + server.address().port + '/macao-2027/';
    await ctx.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await tab.goto(base);
    await tab.locator('#offline-status').getByText(/可離線/).waitFor();
    failure = 'icon.svg';
    const failed = await tab.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const result = new Promise(resolve => reg.onupdatefound = () => {
        const sw = reg.installing;
        sw.onstatechange = () => {
          if (['redundant','activated'].includes(sw.state)) resolve(sw.state);
        };
      });
      await reg.update();
      return result;
    });
    assert.equal(failed, 'redundant');
    failure = 'index.html';
    await tab.goto(base + '?retry=1');
    await tab.locator('#offline-status').getByText(/可離線/).waitFor();
    await ctx.setOffline(true);
    await tab.goto(base + 'index.html?v=test#d2');
    await tab.locator('#d2').waitFor();
    await tab.locator('.nav a[href="#home"]').click();
    await tab.locator('#stop-query').fill('熊貓');
    await tab.locator('#stop-results li').first().waitFor();
    assert.equal(await tab.evaluate(() => document.querySelector('#poster-files').content.querySelectorAll('img').length), 10);
    await tab.click('#offline-check');
    await tab.locator('#msg').getByText(/10 張圖卡/).waitFor();
    await tab.evaluate(async()=>{
      const name='family-guide-cache|'+new URL('./',location.href).pathname+'|'+document.querySelector('meta[name="travel-release"]').content;
      await (await caches.open(name)).delete('./icon.svg');
    });
    await tab.click('#offline-check');
    await tab.locator('#offline-status').getByText(/尚未確認/).waitFor();
    console.log('Offline reopen, missing icon, failed upgrade and HTTP error fallback passed');
  } finally {
    await ctx.close();
    server.close();
  }
}
