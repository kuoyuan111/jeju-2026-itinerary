// Open published files without a network. Each scenario gets isolated storage and touch input.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import { verifyRelease, site } from '../travel/release.mjs';
import { pathToFileURL } from 'node:url';

verifyRelease();
const mac = 'macao-2027', jeju = 'jeju-2026';
const chosen = new Set(process.argv.slice(2));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let p;
const one = (selector) => p.locator(selector).first();
const tap = (selector) => one(selector).tap();
const rect = async (selector) => {
  const box = await one(selector).boundingBox();
  assert.ok(box, selector + ' should be visible');
  return box;
};
const css = (selector, key, pseudo = null) => one(selector).evaluate((el, [key, pseudo]) =>
  getComputedStyle(el, pseudo).getPropertyValue(key), [key, pseudo]);
const draw = () => p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function view(width = 390, height = 844) {
  await p.setViewportSize({ width, height });
  await draw();
}
async function go(trip = mac, section = 'home') {
  const url = pathToFileURL(path.join(site, trip, 'index.html'));
  if (section) url.hash = section;
  await p.goto(url.href);
  if (trip) await one('#' + section.split('~')[0]).waitFor();
  await draw();
}
async function fit() {
  await draw();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    p.url() + ' overflow at ' + p.viewportSize().width);
}
async function target(selector, min = 44) {
  const { width, height } = await rect(selector);
  assert.ok(width >= min - 0.1 && height >= min - 0.1, selector + ' ' + width + '×' + height);
}
async function shot(name, selector, top = 140) {
  if (selector) await one(selector).evaluate((el, y) => window.scrollBy(0, el.getBoundingClientRect().top - y), top);
  await fit();
  if (process.env.PHONE_SHOTS)
    await p.screenshot({ path: path.join(process.env.PHONE_SHOTS, name + '.png'), animations: 'disabled' });
}
function scenario(name, run) {
  if (process.argv.length > 2 && !chosen.delete(name)) return;
  test(name, async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-TW',
      reducedMotion: 'reduce', offline: true, timezoneId: 'Asia/Taipei',
    });
    const errors = [];
    p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    try {
      await run();
      await fit();
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });
}
after(() => browser.close());

scenario('reading', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip, 'd3');
    const head = '#d3 h2';
    assert.match(await css(head, 'font-family'), /PingFang/);
    assert.equal(await css(head, 'outline-style'), 'none');
    await one('#d3 .quick-open').focus();
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
    await view(320, 660);
    await fit();
  }
});

scenario('harbour', async () => {
  await go('', '');
  for (const width of [320,390,560,640]) {
    await view(width);
    const art = await rect('.skyline'), copy = await rect('.mast p'), plane = await rect('.flight-path');
    assert.ok(art.x >= copy.x + copy.width - 1);
    assert.ok(plane.y + plane.height <= art.y + 8);
    await target('.jump-create');
    await fit();
  }
  await view();
  await shot('harbour');
});

scenario('tickets', async () => {
  await go('', '');
  for (const width of [320, 390, 640]) {
    await view(width);
    for (const id of [mac, jeju]) {
      const card = '[data-trip="' + id + '"] ';
      const cover = await rect(card + '.picture'), title = await rect(card + 'h3');
      const badge = await rect(card + '.trip-state'), code = await rect(card + '.picture span');
      assert.ok(title.y > badge.y + badge.height && title.y + title.height <= cover.y + cover.height);
      assert.ok(code.x + code.width < badge.x);
      await target(card + '.stub strong');
    }
    await fit();
  }
  await view();
  await shot('tickets');
  await tap('[data-trip="macao-2027"] h3');
  await p.waitForURL('**/macao-2027/index.html#home');
});

scenario('resume', async () => {
  await p.clock.setFixedTime(new Date('2026-12-26T02:30:00Z'));
  await go(mac, 'd4~dual');
  await go('', '');
  await target('#continue');
  assert.ok((await rect('#continue')).y < (await rect('.shelf')).y);
  await shot('resume');
  await view(980);
  assert.ok((await rect('#continue')).y > (await rect('.shelf')).y);
  await view(320, 650);
  await tap('#continue');
  await p.waitForURL('**/macao-2027/index.html#d4~dual');
  await p.clock.setFixedTime(new Date('2027-01-30T02:30:00Z'));
  await go('', '');
  assert.ok((await rect('#today-trips a')).y < (await rect('.shelf')).y);
  assert.ok((await rect('#continue')).y > (await rect('.shelf')).y);
});

scenario('editor', async () => {
  await go('', 'create-trip');
  await tap('[data-prompt="custom"]');
  for (const width of [320, 375, 390, 430, 640]) {
    await view(width);
    for (const field of ['#prompt-city', '#prompt-start', '#prompt-days', '#prompt-mode', '#copy-prompt', '#prompt-read'])
      await target(field);
    const a = await rect('#prompt-start'), b = await rect('#prompt-days');
    if (width >= 370) assert.ok(a.x + a.width < b.x && Math.abs(a.y - b.y) < 3);
    await fit();
  }
  await view();
  await shot('edit', '.creator h3', 18);
  await one('#prompt-city').fill('京都');
  await one('#prompt-start').fill('2028-04-03');
  await tap('#make-prompt');
  assert.match(await one('#city-prompt').inputValue(), /京都.*2028-04-07/);
});

scenario('cover', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip);
    for (const big of [false, true]) {
      if (big) await tap('#larger');
      for (const width of [320, 390, 560, 740]) {
        await view(width);
        const art = await rect('.skyline'), label = await rect('.intro p'), count = await rect('#countdown');
        assert.ok(art.y >= label.y + label.height - 1 && count.x + count.width <= art.x + 1);
        assert.ok(art.width > width * 0.45);
        await target('.travel-cities');
        await fit();
        if (!big && width === 390) await shot('cover-' + trip);
      }
    }
  }
});

scenario('toolbar', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip);
    await view(320, 690);
    if (trip === mac) {
      await target('.build-info summary');
      await tap('.build-info summary');
      await one('.build-info time').waitFor();
      await fit();
      await tap('.build-info summary');
    }
    await tap('#themeBtn');
    await target('#offline-check');
    for (const size of [false, true]) {
      if (size) await tap('#larger');
      for (const selector of ['#themeBtn','#print','#larger','#calcBtn']) await target(selector);
      assert.ok(await one('.actions').evaluate((el) => el.scrollWidth <= el.clientWidth));
      await fit();
    }
    await tap('#larger');
    await view();
    await p.waitForFunction(() => !document.getElementById('larger').matches(':active'));
    assert.equal(await css('#larger', 'background-color'), 'rgba(0, 0, 0, 0)');
    await shot('tools-' + trip);
  }
});

scenario('dock', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip, 'd2');
    for (const width of [320, 390, 430]) {
      await view(width, 750);
      await p.evaluate(() => window.scrollBy(0, 320));
      await draw();
      const bounds = await rect('.nav .more');
      assert.equal(Math.round(bounds.y + bounds.height), 750);
      assert.ok((await rect('.nav')).height < (trip === mac ? 72 : 114));
      const accessible = await p.locator('.more a').evaluateAll((links) => links.every((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(hit) && el.scrollWidth <= el.clientWidth + 1 && r.width >= 44 && r.height >= 44;
      }));
      assert.ok(accessible, trip + ' bottom targets ' + width);
      await fit();
    }
    await view();
    await tap('.more a[href^="#prep"]');
    await one('#prep').waitFor();
    await shot('dock-' + trip);
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await draw();
    const end = await rect('main'), dock = await rect('.nav .more');
    assert.ok(end.y + end.height <= dock.y + 1);
    await tap('.travel-switch');
    await one('#travel-picker').waitFor();
    await tap('#travel-picker button');
  }
});

scenario('date', async () => {
  for (const [trip, time, hash] of [[mac,'2027-01-30T14:00+08:00','d4~dual'], [jeju,'2026-07-05T14:00+09:00','d4~rain']]) {
    await p.clock.setFixedTime(new Date(time));
    await view();
    await go(trip, hash);
    const now = '.dates a[data-trip-day]';
    assert.equal(await p.locator(now).count(), 1);
    assert.match(await one(now).getAttribute('href'), /^#d2/);
    assert.equal(await css(now, 'content', '::after'), '"今天"');
    assert.match(await one('.dates [aria-current]').getAttribute('href'), /^#d4/);
    await shot('date-' + trip);
    await tap(now);
    await one('#d2').waitFor();
    assert.equal(await one(now).getAttribute('aria-current'), 'page');
    for (const w of [320, 390, 440, 480]) {
      await view(w);
      await target(now);
      assert.ok(await one('.dates').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    }
  }
});

scenario('cities', async () => {
  await go(jeju, 'd4~rain');
  await go(mac);
  await tap('.travel-cities');
  for (const width of [320, 390]) {
    await view(width);
    const sheet = await rect('#travel-picker');
    assert.equal(Math.round(sheet.height + sheet.y), 844);
    await target('.travel-all');
    assert.equal(await p.locator('.destination-stamp:visible').count(), 2);
    assert.ok(await one('#travel-picker').evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
  await shot('cities');
  await tap('[data-guide=jeju-2026] .destination-stamp');
  await p.waitForURL('**/jeju-2026/index.html#d4~rain');
  await tap('.travel-switch');
  await tap('.travel-all');
  await one('.shelf').waitFor();
});

scenario('finder', async () => {
  await go();
  await one('#stop-query').fill('威尼斯人');
  await one('#stop-results li').waitFor();
  await one('#stop-results li:nth-child(5)').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.evaluate(() => scrollBy(0, 160));
  await shot('finder');
  const query = await rect('.search-line'), bar = await rect('.nav');
  assert.ok(query.y >= bar.y + bar.height - 1);
  await target('#stop-clear');
  await tap('#stop-clear');
  assert.equal(await one('#stop-query').inputValue(), '');
  await draw();
  assert.ok((await rect('#stop-query')).y >= (await rect('.nav')).height - 2, 'search is visible after clearing');
  await go(jeju);
  await view(320,690);
  await one('#stop-query').fill('牛島');
  await target('#stop-clear');
  await target('#stop-results button');
});

scenario('album-entry', async () => {
  for (const trip of [mac, jeju]) {
    const first = trip === mac;
    await go(trip);
    const entry = first ? '.postcard-book' : '.album-launch';
    for (const width of [320,390]) {
      await view(width);
      if (first) assert.ok((await rect('#trip-total')).height < 90);
      await target(entry);
      await target('#home .quick-open');
      await fit();
    }
    await shot('intro-' + trip, '#home .pagehead', 125);
    await tap(entry);
    await one(first ? '#postcards' : '#guide-album').waitFor();
    await p.keyboard.press('Escape');
  }
});

scenario('index', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip);
    for (const width of [320, 390, 540]) {
      await view(width);
      for (const large of [false, true]) {
        if (large) await tap('#larger');
        const items = await p.locator('.overview').evaluateAll((cards) => cards.map((c) => {
          const r = (s) => c.querySelector(s).getBoundingClientRect();
          const day = getComputedStyle(c.querySelector('.dateblock'), '::before');
          return day.content.includes('DAY') && day.position === 'absolute' &&
            r('.thumbnail').right < r('h3').left && r('h3').bottom < r('p').top + 1;
        }));
        assert.equal(items.length, trip === mac ? 5 : 8);
        assert.ok(items.every(Boolean), trip + ' ' + width);
        await fit();
        if (large) await tap('#larger');
      }
      if (width === 390) await shot('index-' + trip, '.overview', 120);
    }
  }
});

scenario('chapter', async () => {
  for (const trip of [mac, jeju]) {
    for (const [width, day] of [[320,'d1'], [390,'d2'], [420,'d4']]) {
      await view(width);
      await go(trip, day);
      const head = '#' + day + ' .chapter ';
      const card = await rect(head + 'img'), quick = await rect(head + '.quick-open');
      const poster = await rect(head + '.postcard-launch');
      assert.ok(card.y + card.height <= quick.y && quick.x + quick.width < poster.x);
      assert.ok(poster.y + poster.height <= (await rect(head + 'h2')).y);
      await target(head + '.quick-open');
      await target(head + '.postcard-launch');
      await tap(head + '.quick-open');
      await one('#quick').waitFor();
      await p.keyboard.press('Escape');
      await fit();
      if (width === 390) await shot('chapter-' + trip);
    }
  }
});

scenario('sections', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip, 'd3');
    const name = trip === jeju ? 'places' : 'route-map';
    const jump = '#d3 .day-nav [data-jump=' + name + ']';
    await tap(jump);
    await one(jump + '[aria-current]').waitFor();
    const section = await rect('#d3 .' + name);
    const bar = await rect('#d3 .day-nav');
    assert.ok(section.y >= bar.y + bar.height - 1 && section.y < 600);
    await shot('sections-' + trip);
    await p.evaluate(() => window.scrollTo(0, document.querySelector('.banner').offsetHeight));
    await one('#d3 .day-nav [data-jump=schedule][aria-current]').waitFor();
    assert.equal(await p.locator('#d3 .day-nav [aria-current]').count(), 1);
  }
});

scenario('plans', async () => {
  for (const trip of [mac, jeju]) {
    await view(320,680);
    await go(trip, 'd4');
    const menu = '#d4 .plans';
    await tap('#larger');
    for (const index of [2,3,1]) {
      await tap(menu + ' button:nth-child(' + index + ')');
      const chosen = one(menu + ' button:nth-child(' + index + ')');
      await p.waitForFunction(({ menu,index }) => document.querySelector(
        menu + ' button:nth-child(' + index + ')').getAttribute('aria-pressed') === 'true', { menu, index });
      assert.equal(await p.locator(menu + ' [aria-pressed=true]').count(), 1);
      assert.equal(await chosen.evaluate((b) => getComputedStyle(b).color), 'rgb(18, 57, 65)');
      await target(menu + ' button:nth-child(' + index + ')');
      await fit();
    }
    await tap('#larger');
    await view();
    await shot('plans-' + trip);
  }
});

scenario('route', async () => {
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip, 'd3');
    await shot('route-' + trip, '#d3 .stop:nth-child(2)', 165);
    for (const width of [320,390]) {
      await view(width);
      await tap('#larger');
      const problems = await p.locator('#d3 .stop:visible').evaluateAll((nodes) => nodes.flatMap((node) => {
        const r = (s) => node.querySelector(s)?.getBoundingClientRect();
        const title = r('h4'), map = r('.loc'), point = r('.num'), when = r('.when');
        return point.right < title.left && when.bottom <= title.top + 1 &&
          (!map || map.bottom <= title.top || map.left >= title.right)
          ? [] : [node.querySelector('h4').textContent];
      }));
      assert.deepEqual(problems, []);
      await fit();
      await tap('#larger');
    }
  }
});

scenario('time-sheet', async () => {
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip, 'd3');
    const opener = '#d3 .stop:nth-child(2) .when button';
    await tap(opener);
    const dialog = 'dialog[open]';
    const area = await rect(dialog);
    assert.ok(Math.abs(area.y + area.height - 844) < 2);
    await shot('time-sheet-' + trip);
    const now = dialog + ' :is(.clock-now, [data-now])';
    await target(now);
    await tap(now);
    assert.match(await one(dialog + ' input[type=time]').inputValue(), /^\d\d:\d\d$/);
    await view(320, 560);
    await p.evaluate(() => document.documentElement.dataset.theme = 'dark');
    await target(dialog + ' label:has(input[type=checkbox])');
    await target(dialog + ' [type=submit]');
    assert.ok(await one(dialog).evaluate(e => e.scrollWidth <= e.clientWidth));
    await tap(dialog + ' [type=submit]');
    await one(dialog).waitFor({ state: 'hidden' });
    await tap(opener);
    await p.keyboard.press('Escape');
    await one(dialog).waitFor({ state: 'hidden' });
  }
});

scenario('map-legend', async () => {
  for (const [city, day, key, list] of [[mac, 'd2', 'route-map', '.route-list'], [jeju, 'd3', 'places', '.guide-legend']]) {
    await view();
    await go(city, day);
    const prefix = '#' + day + ' ';
    await tap(prefix + '[data-jump="' + key + '"]');
    const legend = prefix + list;
    await target(legend + ' button');
    await shot('map-legend-' + city, legend, city === mac ? 225 : 460);
    const labels = await p.locator(legend + ' button b').allTextContents();
    assert.deepEqual(labels, city === mac ? ['1','2','3','4','5'] : ['1','2','3','1']);
    await view(320, 620);
    if (city === jeju) await target(prefix + '.route-preview button');
    await tap(legend + ' button:nth-child(2)');
    await one('#taxiCard').waitFor();
    await p.keyboard.press('Escape');
    await fit();
  }
});

scenario('dining', async () => {
  await go(mac, 'd2');
  const first = '#d2 .meal-options';
  await tap(first + ' > summary');
  await target(first + ' > summary');
  await shot('meals-macao', first, 160);
  await view(320, 640);
  await p.evaluate(() => document.documentElement.classList.add('big'));
  assert.ok(await one(first + ' .meal-price').evaluate(e => e.scrollWidth <= e.clientWidth));
  await fit();
  await view();
  await go(jeju, 'food');
  const dishes = '#food .food-grid .box';
  const a = await rect(dishes), b = await rect(dishes + ':nth-child(2)');
  assert.equal(a.y, b.y);
  assert.ok(a.x + a.width < b.x);
  await shot('meals-jeju', '.food-grid', 184);
});

scenario('packing-rows', async () => {
  for (const trip of [mac, jeju]) {
    await view(320, 650);
    await go(trip, 'prep');
    const list = '.personal-pack';
    await tap(list + ' summary');
    const initial = await css(list, 'background-color');
    for (const item of ['行動電源、充電線與轉接頭', '折傘']) {
      await one(list + ' form input').fill(item);
      await tap(list + ' form button');
    }
    await target(list + ' label');
    await target(list + ' li button');
    await tap(list + ' label');
    await shot('pack-' + trip, list, 125);
    assert.equal(await css(list, 'background-color'), initial);
    await tap(list + ' li:last-child label');
    assert.notEqual(await css(list, 'background-color'), initial);
    await go(trip, 'd2');
    await tap('#d2 .day-kit summary');
    await target('#d2 .day-kit label');
    await tap('#d2 .day-kit label');
    assert.equal(await css('#d2 .day-kit label', 'text-decoration-line'), 'line-through');
  }
});

scenario('wallet', async () => {
  for (const [trip, panel, form] of [[mac, 'rides', '#cash-form'], [jeju, 'cash', '#add-expense']]) {
    await view();
    await go(trip, panel);
    await shot('wallet-' + trip, trip === mac ? '#cash-box' : form, 138);
    await view(320, 654);
    const submit = form + ' [type=submit]';
    const width = (await rect(form)).width;
    assert.ok((await rect(submit)).width > width * 0.82);
    const amount = form + ' [type=number]';
    await target(amount);
    assert.ok((await rect(amount)).width >= 145);
    await one(form + ' :is([name=item], #expense-item)').fill('晚餐');
    await one(amount).fill('1234');
    await tap(submit);
    await tap('.bill-split summary');
    await target('.bill-split button');
    await one('.bill-split input').fill('2');
    assert.match(await one('.bill-split p').innerText(), /617/);
    await fit();
  }
});

scenario('driver', async () => {
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip, 'd3');
    await tap('#d3 .taxi-btn');
    if (trip === mac) {
      await one('#taxi-pick').selectOption('wynn');
      await one('#taxi-warn').waitFor();
    }
    await shot('driver-' + trip);
    await target('#taxi-pick');
    await target('#taxiCard .taxi-head button');
    await target('.destination-tools button');
    await view(320, 540);
    await p.evaluate(() => {
      document.documentElement.classList.add('big');
      document.documentElement.dataset.theme = 'dark';
    });
    assert.equal(await css('#taxiCard', 'color-scheme'), 'light');
    for (const key of await p.locator('#taxi-pick option').evaluateAll(options => options.map(o => o.value))) {
      await one('#taxi-pick').selectOption(key);
      assert.ok(await one('#taxiCard').evaluate(e => e.scrollWidth <= e.clientWidth), key);
    }
    await tap('#taxiCard .taxi-foot button:last-child');
    await one('#taxiCard').waitFor({ state: 'hidden' });
  }
});

scenario('family', async () => {
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip, 'd3');
    await tap('#d3 .quick-open');
    await target('#quick-size');
    await shot('family-' + trip);
    await view(320, 580);
    await tap('#quick-size');
    assert.equal(await one('#quick-size').getAttribute('aria-pressed'), 'true');
    await tap('#quick-days button:nth-child(2)');
    await target('#quick-days button');
    await tap('#quick-kit summary');
    await target('#quick-kit label');
    await tap('#quick-kit label');
    assert.match(await one('#quick-kit summary').innerText(), /1 \/ /);
    assert.ok(await one('#quick').evaluate(e => e.scrollWidth <= e.clientWidth));
    await tap('#quick-list button + button');
    await one('#taxiCard').waitFor();
    await p.keyboard.press('Escape');
    assert.ok(await one('#quick').isVisible());
    await tap('#quick .quick-head button:last-child');
  }
});

scenario('picture-viewer', async () => {
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip);
    const m = trip === mac;
    const frame = m ? '#poster-frame' : '#album-panel';
    const zoom = m ? '#poster-size' : '#album-zoom';
    const next = m ? '.poster-nav [data-page="3"]' : '#album-next';
    await tap(m ? '.postcard-book' : '.album-launch');
    await tap(next);
    await one(frame + ' img').evaluate(e => e.decode());
    await shot('viewer-' + trip);
    await view(320, 568);
    await target(next);
    await target(zoom);
    await target(m ? '#poster-save' : '#album-save');
    await target(m ? '#poster-variant' : '#album-select');
    assert.ok((await rect(frame)).height > 240);
    await tap(zoom);
    await draw();
    assert.ok(await one(frame).evaluate(e => e.scrollWidth > e.clientWidth));
    await tap(zoom);
    assert.ok(await one(frame).evaluate(e => e.scrollWidth <= e.clientWidth));
    await tap(m ? '#poster-close' : '#guide-album [data-close]');
    assert.equal(await p.locator('dialog[open]').count(), 0);
  }
});

scenario('contrast', async () => {
  await p.emulateMedia({ colorScheme: 'dark' });
  await go(mac, 'd3');
  const checkContrast = async (selector, pseudo = null) => {
    const ratio = await one(selector).evaluate((el, pseudo) => {
      const lum = color => color.match(/\d+/g).slice(0, 3).reduce((sum, v, i) => {
        const x = v / 255;
        return sum + [0.2126,0.7152,0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      }, 0);
      const a = lum(getComputedStyle(el, pseudo).color) + 0.05;
      const b = lum(getComputedStyle(el).backgroundColor) + 0.05;
      return Math.max(a / b, b / a);
    }, pseudo);
    assert.ok(ratio >= 4.5, selector + ' contrast ' + ratio);
  };
  for (const theme of [null, 'light', 'dark']) {
    await p.evaluate(value => {
      if (value) document.documentElement.dataset.theme = value;
      else document.documentElement.removeAttribute('data-theme');
    }, theme);
    await checkContrast('.turn .jump:first-child');
    await checkContrast('.schedule .stop.rest .num');
    await checkContrast('.schedule .stop.show .num');
    await checkContrast('.meal-options:not(.breakfast,.dinner) .meal-label');
    await checkContrast('.personal-pack form input', '::placeholder');
  }
  await shot('macao-night', '#d3 .stop.show', 215);
});

scenario('rotate', async () => {
  for (const trip of [mac, jeju]) {
    const m = trip === mac;
    await view();
    await go(trip);
    await tap(m ? '.postcard-book' : '.album-launch');
    await tap(m ? '[data-page="3"]' : '#album-next');
    const panel = m ? '#postcards' : '#guide-album';
    for (const [width,height] of [[568,320],[844,390]]) {
      await view(width, height);
      await shot('landscape-' + width + trip);
      const art = await rect(m ? '#poster-frame' : '#album-panel');
      const action = m ? '#poster-size' : '#album-zoom';
      await target(action);
      const button = await rect(action);
      assert.ok(art.height >= height * 0.88 && art.x + art.width <= button.x);
      assert.ok(await one(panel).evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight));
    }
    await view();
    await tap(m ? '#poster-close' : '#guide-album [data-close]');
    await fit();
  }
  await go();
  await view(568,320);
  await one('#stop-query').fill('威尼斯人');
  await one('#stop-results li:nth-child(5)').evaluate(e => e.scrollIntoView());
  await draw();
  assert.ok(Math.abs((await rect('.search-line')).y) < 2);
  await tap('#stop-clear');
});

scenario('secondary-tools', async () => {
  await view(320, 660);
  await go(mac, 'd2');
  await tap('#d2 .dwell-guard > summary');
  for (const selector of ['.dwell-start','.dwell-now','.dwell-limit','.dwell-save']) await target('#d2 ' + selector);
  assert.ok(parseFloat(await css('#d2 .dwell-start','font-size')) >= 16);
  for (const [field, action] of [['start','now'], ['limit','save']]) {
    const a = await rect('#d2 .dwell-' + field), b = await rect('#d2 .dwell-' + action);
    assert.ok(a.x + a.width < b.x && Math.abs(a.y - b.y) < 2);
  }
  await shot('small-tools', '#d2 .dwell-guard', 146);
  await go(mac, 'rides');
  await target('#rides-calc');
  await target('#rides-taxi');
  await go(mac, 'prep');
  assert.ok(parseFloat(await css('#vault-file','font-size')) >= 16);
  await target('.en-inquiry > summary');
  await go(mac);
  await target('.ics-setting select');
  await target('.ics-export');
  await p.emulateMedia({ forcedColors: 'active' });
  assert.equal(await css('.nav .dates [aria-current]', 'outline-style'), 'solid');
  await fit();
});

scenario('safe-area', async () => {
  const session = await p.context().newCDPSession(p);
  const insets = (top, right, bottom, left) =>
    session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
  for (const trip of [mac, jeju]) {
    await view();
    await go(trip, 'd3');
    await insets(47, 0, 34, 0);
    await shot('insets-' + trip, '#d3 .stop:nth-child(2)', 252);
    const dates = await rect('.nav .dates'), dock = await rect('.more a');
    assert.ok(dates.y >= 47);
    assert.ok(dock.y + dock.height <= 844 - 34);
    assert.ok((await rect('#d3 .day-nav')).y >= dates.y + dates.height - 1);
    await insets(0, 48, 18, 48);
    await view(844,390);
    const bar = await rect('#d3 .day-nav');
    assert.ok(bar.x >= 48 && bar.x + bar.width <= 844 - 48);
    await fit();
  }
  await go('', '');
  const ticket = await rect('.ticket');
  assert.ok(ticket.x >= 48 && ticket.x + ticket.width <= 844 - 48);
});

scenario('rotate-day', async () => {
  for (const trip of [mac, jeju]) {
    await go(trip);
    await tap('.nav .dates a[href="#d2"]');
    await one('#d2').waitFor();
    await tap('.travel-switch');
    await p.goBack();
    await one('#home').waitFor();
    await one('#travel-picker').waitFor({ state: 'hidden' });
    await p.goForward();
    await one('#d2').waitFor();
    await tap('#d2 .stop:nth-child(2) .when button');
    await one('dialog[open] input[type=time]').fill('12:01');
    await p.goBack();
    await one('#home').waitFor();
    await one('dialog[open]').waitFor({ state: 'detached' });
    await p.goForward();
    await one('#d2').waitFor();
    await tap('#d2 .stop:nth-child(2) .when button');
    assert.equal(await one('dialog[open] input[type=time]').inputValue(), '');
    await p.keyboard.press('Escape');
  }
  await go(jeju, 'd4~rain');
  // The rain plan has no mapped stops on day 4.
  await one('#d4 .day-nav [data-jump=schedule][aria-current]').waitFor();
  await tap('.dates a[href="#d3~rain"]');
  const plan = '#d3 .day-nav [data-jump=places]';
  await tap(plan);
  await one(plan + '[aria-current]').waitFor();
  await view(844,390);
  await one(plan + '[aria-current]').waitFor({ state: 'detached' });
  await view(768,1024);
  await p.evaluate(() => window.scrollTo(0, document.querySelector('.banner').offsetHeight));
  await one('#d3 .day-nav [data-jump=schedule][aria-current]').waitFor();
  await view();
  assert.match(p.url(), /#d3~rain$/);
  await tap('.travel-switch');
  await one('#travel-picker').waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.matches('.travel-switch')), true);
});

scenario('macao-dark-zoom-dwell', async () => {
  await p.emulateMedia({ colorScheme: 'dark' });
  await go(mac, 'd4');
  const contrast = async (selector) => {
    const ratio = await one(selector).evaluate((el) => {
      const parse = (s) => {
        const m = s.match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        return [p[0], p[1], p[2], p[3] ?? 1];
      };
      const blend = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
      const getBg = (node) => {
        const chain = [];
        for (let cur = node; cur && cur.nodeType === 1; cur = cur.parentElement) {
          const c = parse(getComputedStyle(cur).backgroundColor);
          if (c && c[3] > 0) chain.push(c);
        }
        let col = [11, 30, 36, 1];
        for (const c of chain.reverse()) col = blend(c, col);
        return col;
      };
      const lum = ([r, g, b]) => [r, g, b].reduce((sum, v, i) => {
        const x = v / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      }, 0);
      const bg = getBg(el);
      const fg = blend(parse(getComputedStyle(el).color), bg);
      const a = lum(fg) + 0.05, b = lum(bg) + 0.05;
      return Math.max(a / b, b / a);
    });
    assert.ok(ratio >= 4.5, selector + ' contrast ' + ratio);
  };
  await tap('#d4 .schedule:visible .dwell-guard > summary');
  for (const theme of [null, 'dark']) {
    await p.evaluate((value) => {
      if (value) document.documentElement.dataset.theme = value;
      else document.documentElement.removeAttribute('data-theme');
    }, theme);
    for (const start of ['10:00', '08:05', '07:00']) {
      await one('#d4 .schedule:visible .dwell-start').fill(start);
      await tap('#d4 .schedule:visible .dwell-save');
      await contrast('#d4 .schedule:visible .dwell-clear');
      await contrast('#d4 .schedule:visible .dwell-pill');
      await contrast('#d4 .schedule:visible .dwell-report');
    }
  }
  await tap('#d4 .enlarge');
  await one('#zoom[open]').waitFor();
  await contrast('#maptitle');
  await contrast('#zoom-reset');
  await contrast('#zoom p');
  for (const selector of ['#smaller', '#bigger', '#close']) await target(selector);
  await tap('#close');
  await one('#zoom').waitFor({ state: 'hidden' });
});

scenario('macao-dwell-sync', async () => {
  await p.clock.setFixedTime(new Date('2027-02-01T07:30:00Z'));
  await go(mac, 'd4');
  await tap('#d4 .schedule:visible .dwell-guard > summary');
  await one('#d4 .schedule:visible .dwell-start').fill('10:00');
  await tap('#d4 .schedule:visible .dwell-save');
  assert.match(await one('#d4 .schedule:visible .dwell-report').innerText(), /18:20 回房.*目前已留置 5 小時 30 分/);
  await tap('#d4 .plans [data-choice="dual"]');
  await p.waitForFunction(() => location.hash === '#d4~dual');
  await tap('#d4 .schedule:visible .dwell-guard > summary');
  assert.equal(await one('#d4 .schedule:visible .dwell-start').inputValue(), '10:00');
  assert.match(await one('#d4 .schedule:visible .dwell-report').innerText(), /19:15 回房.*目前已留置 5 小時 30 分/);
  assert.match(await one('#d4 .day-live').innerText(), /換妥 10:00/);
  await tap('#d4 .quick-open');
  assert.match(await one('#quick-dwell').innerText(), /換妥 10:00/);
  await tap('#quick .quick-head button:last-child');
});

scenario('macao-subnav-tools', async () => {
  await go(mac, 'home');
  for (const width of [390, 320]) {
    await view(width, 660);
    for (const selector of ['#home .home-tools button:nth-child(1)', '#home .home-tools button:nth-child(2)', '#home .home-tools button:nth-child(3)']) {
      await target(selector);
    }
    await fit();
  }
  await tap('#home .home-tools button:nth-child(2)');
  await one('#calc[open]').waitFor();
  await target('#calc-close');
  await target('#calc-log');
  await tap('#calc-close');
  await tap('.more a[href="#rides"]');
  await one('#rides').waitFor();
  await tap('#rides .sub-nav button:first-child');
  await p.waitForFunction(() => document.activeElement.id === 'cash-box');
  await target('#cash-csv');
  await tap('.more a[href="#prep"]');
  await one('#prep').waitFor();
  await tap('#prep .sub-nav button:last-child');
  await p.waitForFunction(() => document.activeElement.id === 'prep-contacts');
  await target('#prep-contacts a.outside');
  await target('#vault-box .diary-choice');
  await tap('#prep .sub-nav button:first-child');
  await p.waitForFunction(() => document.activeElement.id === 'vault-box');
  await tap('.more a[href="#free"]');
  await one('#free').waitFor();
  await tap('#free .sub-nav button:last-child');
  await one('#taxiCard[open]').waitFor();
  await tap('#taxi-close');
  await tap('#free [data-taxi="wynn-macau"]');
  await one('#taxiCard[open]').waitFor();
  assert.match(await one('#taxi-warn').innerText(), /唔係路氹「永利皇宮」/);
  await tap('#taxi-close');
  await one('#taxiCard').waitFor({ state: 'hidden' });
  assert.equal(await p.locator('#taxi-pick option').count(), 19);
  await tap('.more a[href="#food"]');
  await one('#food').waitFor();
  await tap('#food .sub-nav button:nth-child(2)');
  await p.waitForFunction(() => document.activeElement.id === 'food-more');
  await tap('#food [data-taxi="taipa"]');
  await one('#taxiCard[open]').waitFor();
  await tap('#taxi-close');
  await one('#taxiCard').waitFor({ state: 'hidden' });
  assert.equal(await p.locator('#taxi-pick option').count(), 19);
});

scenario('macao-fast-entry', async () => {
  await p.clock.setFixedTime(new Date('2027-01-30T03:15:00Z'));
  await go(mac, 'd2');
  await one('#d2 .day-live').waitFor();
  assert.match(await one('#d2 .day-live').innerText(), /澳門大熊貓館/);
  await tap('#d2 .day-live-taxi');
  await one('#taxiCard[open]').waitFor();
  assert.match(await one('#taxi-main').innerText(), /大熊貓/);
  await tap('#taxi-close');
  await tap('#d2 .day-live-actions button:first-child');
  await p.waitForSelector('#d2 .stop.is-now:focus');
  await go(mac, 'd1');
  await tap('#arrival-dinner > summary');
  await tap('#arrival-dinner .dinner-chips button:nth-child(2)');
  assert.equal(await one('#arrival-dinner .dinner-chips button:nth-child(2)').getAttribute('aria-pressed'), 'true');
  assert.ok(await p.locator('#arrival-dinner li:visible').count() > 0);
  await tap('#arrival-dinner .dinner-chips button:nth-child(2)');
  assert.equal(await one('#find-dinner').inputValue(), '');
  await tap('#arrival-dinner .dinner-chips button:nth-child(4)');
  assert.ok(await p.locator('#arrival-dinner li:visible').count() > 0);
  await go(mac, 'rides');
  await tap('#cash-box .cash-presets button:first-child');
  assert.equal(await one('#cash-form [name=item]').inputValue(), '的士');
  await one('#cash-form [name=amt]').fill('45');
  assert.match(await one('#cash-preview').innerText(), /約 NT\$/);
  await p.emulateMedia({ media: 'print' });
  for (const selector of ['#rides .sub-nav', '#home .home-tools', '#d2 .day-live', '#cash-box .cash-presets', '#cash-preview', '#arrival-dinner .dinner-chips', '#quick-dwell']) {
    assert.ok(await one(selector).isHidden(), selector + ' should be hidden in print');
  }
  await p.emulateMedia({ media: 'screen' });
});

// Use the installed Leaflet with local tiles. Keep other requests off the network.
async function streetMap(day) {
  await p.route('https://**/*', r => {
    const url = new URL(r.request().url());
    if (url.host === 'unpkg.com') return r.fulfill({ path: 'node_modules/leaflet/dist/' + path.basename(url.pathname) });
    if (url.host === 'tile.openstreetmap.org') return r.fulfill({ path: 'dist/site/icon-192.png' });
    return r.abort();
  });
  await p.context().setOffline(false);
  await go(mac, day);
  await one('.day-map .leaflet-tile-loaded').waitFor();
}
async function checkLabels(count) {
  await draw();
  const labels = await one('.day-map:visible').evaluate(map => {
    const frame = map.getBoundingClientRect();
    const controls = [...map.querySelectorAll('.leaflet-control,.route-note')].map(el => el.getBoundingClientRect());
    return [...map.querySelectorAll('.route-pin')].map(el => {
      const r = el.getBoundingClientRect();
      const ok = r.width >= 44 && r.height >= 44 && r.left >= frame.left && r.right <= frame.right &&
        r.top >= frame.top && r.bottom <= frame.bottom && controls.every(q =>
          r.right <= q.left || r.left >= q.right || r.top >= q.bottom || r.bottom <= q.top);
      controls.push(r);
      return [el.innerText, ok];
    });
  });
  assert.equal(labels.length, count);
  assert.ok(labels.every(([, ok]) => ok), JSON.stringify(labels));
  await fit();
}
scenario('macao-street-map', async () => {
  await view(320, 660);
  await streetMap('d4');
  await checkLabels(8);
  await target('#d4 .leaflet-control-zoom-in');
  await target('#d4 .leaflet-control-zoom-out');
  await target('#d4 .expand-route');
  // On zooming back, previously hidden markers must be measured at full width.
  await tap('#d4 .leaflet-control-zoom-in');
  await tap('#d4 .leaflet-control-zoom-in');
  await p.waitForSelector('#d4 .route-pin[hidden]', { state: 'attached' });
  await tap('#d4 .leaflet-control-zoom-out');
  await tap('#d4 .leaflet-control-zoom-out');
  await p.waitForFunction(() => !document.querySelector('#d4 .route-pin[hidden]'));
  await checkLabels(8);
  await tap('#d4 [data-scope=city]');
  await checkLabels(7);
  assert.equal(await p.locator('#d4 .route-pin.compact').count(), 0);
  await tap('#d4 .leg-pager button:last-child');
  await tap('#d4 .leg-pager button:last-child');
  assert.match(await one('#d4 .leg-info').innerText(), /大三巴 → 高園街的士站/);
  assert.equal(await one('#d4 .leg-meta time').innerText(), '13:45 出發');
  const url = new URL(await one('#d4 .leg-nav').getAttribute('href'));
  assert.equal(url.searchParams.get('destination'), '22.198054,113.542116');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
  await tap('#d4 [data-scope=leg]');
  await checkLabels(2);
  await one('#d4 .leg-arrow').waitFor();
  await tap('#d4 .leg-pager button:last-child');
  assert.match(await one('#d4 .leg-meta').innerText(), /搭的士.*39–49/);
  await tap('#d4 .leg-taxi');
  assert.match(await one('#taxi-main').innerText(), /科學館/);
  await tap('#taxi-close');
  await p.context().setOffline(true);
  await one('#d4 .day-map[data-base=local] canvas.leaflet-tile-loaded').waitFor();
  assert.equal(await p.locator('#d4 .route-card a').count(), 0);
  await tap('#d4 .leg-pager button:first-child');
  await tap('#d4 .leg-taxi');
  assert.match(await one('#taxi-main').innerText(), /高園街/);
  await tap('#taxi-close');
  await p.context().setOffline(false);
  await one('#d4 .day-map[data-base=online] img.leaflet-tile-loaded').waitFor();
  await one('#d4 .route-pin').waitFor();
  await checkLabels(2);
  assert.match(await one('#d4 .leg-info').innerText(), /高園街/);
  await view(844, 390);
  await go(mac, 'd4~dual');
  await one('#d4 .route-pin').waitFor();
  await tap('#d4 [data-scope=city]');
  await checkLabels(7);
  await tap('#d4 .route-list button:nth-child(5)');
  assert.match(await one('#d4 .leg-info').innerText(), /大三巴 → 科學館/);
  assert.match(await one('#d4 .leg-info').innerText(), /步行到高園街/);
  assert.deepEqual(await p.locator('#d4 .road-selected').evaluateAll(lines => lines.map(l => l.dataset.path)), ['ruins-gaoyuan','gaoyuan-science']);
  assert.match(await one('#d4 .road-transfer a').getAttribute('href'), /travelmode=walking.*22.198054/);
  await p.emulateMedia({ media: 'print' });
  assert.ok(await one('#d4 .route-map').isHidden());
  await p.emulateMedia({ media: 'screen' });
});

scenario('macao-sunday-options', async () => {
  await view(320, 660);
  await go(mac, 'd3');
  assert.equal(await p.locator('[data-afternoon]').count(), 4);
  const film = '#d3 .afternoon .guide-film';
  assert.equal(await one('#home .guide-film').getAttribute('href'), './itinerary.mp4');
  assert.equal(await one(film).getAttribute('href'), './sunday.mp4');
  assert.equal(await one(film).getAttribute('target'), '_blank');
  assert.match(await one(film).innerText(), /1:53.*12 MB.*需連網/);
  await p.emulateMedia({ media: 'print' });
  assert.equal(await one(film).isVisible(), false);
  await p.emulateMedia({ media: 'screen' });
  for (const [key, stop, path, time] of [
    ['art', '藝術散步', 'hotel-show', '16:00'],
    ['photo', '水晶金殿', 'hotel-londoner', '16:00'],
    ['rest', '威尼斯人至新濠天地', 'hotel-show', '17:10'],
    ['regular', '摩天輪', 'hotel-wheel', '16:00'],
  ]) {
    const selector = '[data-afternoon="' + key + '"]';
    await target(selector);
    await tap(selector);
    assert.equal(await one(selector).getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#d3 .schedule:visible').count(), 1);
    const rows = await one('#d3 .schedule:visible').innerText();
    assert.ok(rows.includes(stop) && rows.includes('17:50') && rows.includes('金映閣'));
    assert.equal(rows.includes('摩天輪'), key === 'regular');
    await target(film);
    await shot('sunday-' + key, '.afternoon');
    await tap('#d3 [data-scope=pm]');
    assert.equal(await one('#d3 .road-selected').getAttribute('data-path'), path);
    assert.ok((await one('#d3 .leg-info').innerText()).includes(time + ' 出發'));
    if (key === 'photo') {
      await tap('#d3 .leg-pager button:last-child');
      assert.equal(await one('#d3 .road-selected').getAttribute('data-path'), 'londoner-show');
    }
    await fit();
  }
  await tap('[data-afternoon=photo]');
  await tap('.nav a[href^="#d4"]');
  await tap('#d4 [data-choice=race]');
  assert.equal(new URL(p.url()).hash, '#d4~photo-race');
  await p.reload();
  await tap('#d4 [data-postcard]');
  await one('#poster-image').waitFor();
  assert.equal(await one('#poster-save').getAttribute('download'), 'macao-2027-day-4-race.jpg');
  await p.keyboard.press('Escape');
  await tap('.nav a[href^="#d3"]');
  assert.equal(await one('[data-afternoon=photo]').getAttribute('aria-pressed'), 'true');
  await tap('[data-afternoon=rest]');
  assert.equal(new URL(p.url()).hash, '#d3~rest-race');
  await tap('.nav a[href^="#d4"]');
  await tap('#d4 [data-choice=regular]');
  assert.equal(new URL(p.url()).hash, '#d4~rest');
});

scenario('macao-return-route', async () => {
  await view();
  await p.emulateMedia({ colorScheme: 'dark' });
  await streetMap('d3');
  await checkLabels(4);
  assert.match(await one('#d3 .route-pin').innerText(), /1·3·6/);
  await tap('#d3 [data-scope=pm]');
  await checkLabels(3);
  assert.match(await one('#d3 .leg-info').innerText(), /16:00 出發/);
  assert.equal(await p.locator('#d3 .road-taxi').count(), 3);
  assert.equal(await one('#d3 .road-selected').getAttribute('data-path'), 'hotel-wheel');
  await tap('#d3 .leg-pager button:last-child');
  assert.equal(await one('#d3 .road-selected').getAttribute('data-path'), 'wheel-show');
  assert.match(await one('#d3 .leg-info').innerText(), /17:20 出發/);
  const arrow = '#d3 .leg-arrow span';
  const out = await css(arrow, 'transform');
  await tap('#d3 .leg-pager button:last-child');
  assert.notEqual(await css(arrow, 'transform'), out);
  assert.equal(await one('#d3 .road-selected').getAttribute('data-path'), 'show-hotel');
  assert.match(await one('#d3 .leg-info').innerText(), /水舞間 → 威尼斯人/);
  assert.equal(await one('#d3 .route-list [aria-pressed=true]').textContent(), '6 威尼斯人');
  await tap('#d3 .schedule:visible .dwell-guard > summary');
  await one('#d3 .schedule:visible .dwell-start').fill('10:00');
  await tap('#d3 .schedule:visible .dwell-save');
  assert.match(await one('#d3 .leg-deadline').innerText(), /留置期限 20:30/);
  await go(mac, 'd3~early');
  await tap('#d3 [data-scope=pm]');
  assert.equal(await one('#d3 [data-scope=pm]').innerText(), '下午');
  assert.match(await one('#d3 .leg-meta').innerText(), /15:00 出發/);
  await go(mac, 'd3~dual');
  await tap('#d3 [data-scope=am]');
  await checkLabels(3);
  assert.match(await one('#d3 .day-map').innerText(), /旅遊塔/);
  await go(mac, 'd2');
  await one('#d2 .route-pin').waitFor();
  await checkLabels(4);
  assert.match(await one('#d2 .leg-meta').innerText(), /49–59/);
  assert.equal(await p.locator('#d2 [data-scope=pm]').count(), 0);
  assert.doesNotMatch(await one('#d2 .schedule').innerText(), /摩天輪|永利皇宮/);
  assert.match(await one('#d2 .schedule').innerText(), /大運河購物中心/);
  assert.deepEqual(await p.locator('#d2-reference .taxi-btn').evaluateAll(nodes => nodes.map(n => n.dataset.taxi)), ['wheel', 'wynn']);
});

scenario('macao-route-recovery', async () => {
  await view();
  await p.clock.setFixedTime(new Date('2027-02-01T05:20:00Z'));
  await streetMap('d4');
  const title = '#d4 .leg-info strong';
  assert.match(await one(title).innerText(), /大三巴 → 高園街的士站/);
  await tap('#d4 .leg-pager button:last-child');
  await target('#d4 .leg-follow');
  assert.match(await one(title).innerText(), /高園街的士站 → 科學館/);
  await tap('#d4 .leg-follow');
  assert.ok(await one('#d4 .leg-follow').isHidden());
  assert.match(await one(title).innerText(), /大三巴 → 高園街的士站/);
  // Simulate losing only the tile provider while still connected.
  const tiles = 'https://tile.openstreetmap.org/**';
  await p.route(tiles, r => r.abort());
  await tap('#d4 [data-scope=leg]');
  await one('#d4 .map-retry').waitFor();
  await one('#d4 .day-map[data-base=local] canvas.leaflet-tile-loaded').waitFor();
  assert.ok(await one('#d4 .atlas:visible img').isVisible());
  assert.match(await one(title).innerText(), /大三巴 → 高園街的士站/);
  await p.unroute(tiles);
  await tap('#d4 .map-retry');
  await one('#d4 .leaflet-tile-loaded').waitFor();
  await checkLabels(2);
  assert.equal(await one('#d4 .route-list [aria-current=step]').textContent(), '5 高園街的士站');
  await p.context().setOffline(true);
  await one('#d4 .map-retry').waitFor();
  await tap('#d4 .leg-pager button:last-child');
  assert.equal(await one('#d4 .route-list [aria-current=step]').textContent(), '6 科學館');
  await tap('#d4 .leg-follow');
  assert.equal(await one('#d4 .route-list [aria-current=step]').textContent(), '5 高園街的士站');
});

scenario('macao-route-short-screen', async () => {
  for (const [w, h, day] of [[320, 640, 'd2'], [844, 390, 'd3']]) {
    await view(w, h);
    if (day === 'd2') await streetMap(day);
    else await go(mac, day);
    const prefix = '#' + day + ' ';
    await one(prefix + '.leaflet-tile-loaded').waitFor();
    await tap(prefix + '[data-jump=route-map]');
    await draw();
    const button = prefix + '.leg-nav';
    await target(button);
    const {x, y, width, height} = await rect(button);
    assert.ok(y >= 0 && y + height <= h, 'Navigation should fit at ' + w);
    assert.ok(await one(button).evaluate((btn, [x, y]) => btn.contains(document.elementFromPoint(x, y)),
      [x + width / 2, y + height - 2]), 'Navigation should clear the dock at ' + w);
    await checkLabels(4);
    const map = await rect(prefix + '.day-map');
    if (day === 'd3') assert.ok(map.x + map.width <= x && y < map.y + map.height);
  }
  await view(320, 640);
  await go(mac, 'd3');
  await tap('#d3 [data-scope=am]');
  await checkLabels(2);
  assert.match(await one('#d3 .route-pin.destination').innerText(), /teamLab/);
  assert.match(await one('#d3 .leg-info strong').innerText(), /威尼斯人 → teamLab/);
  for (const key of ['Enter', 'Space']) {
    await one('#d3 .route-pin.destination').press(key);
    await one('#d3 [data-scope=leg][aria-pressed=true]').waitFor();
    await tap('#d3 [data-scope=am]');
  }
});

scenario('macao-road-options', async () => {
  await view(320, 660);
  await streetMap('d4');
  const paths = day => p.locator('#' + day + ' .road-selected').evaluateAll(lines => lines.map(l => l.dataset.path));
  await tap('#d4 [data-road-option=true]');
  assert.deepEqual(await paths('d4'), ['wong-plaza']);
  assert.match(await one('#d4 .route-note').innerText(), /393 m/);
  assert.equal(new URL(await one('#d4 .leg-nav').getAttribute('href')).searchParams.get('destination'), '22.196918,113.540866');
  await tap('#d4 .leg-pager button:last-child');
  assert.deepEqual(await paths('d4'), ['plaza-gaoyuan']);
  await tap('#d4 [data-road-option=false]');
  assert.deepEqual(await paths('d4'), ['ruins-gaoyuan']);
  await checkLabels(2);
  await p.context().setOffline(true);
  await go(mac, 'd5');
  await one('#d5 .day-map[data-base=local] canvas.leaflet-tile-loaded').waitFor();
  assert.deepEqual(await paths('d5'), ['main-airport']);
  await tap('#d5 .route-list button:first-child');
  assert.match(await one('#taxi-main').innerText(), /正門/);
  await tap('#taxi-close');
  await tap('#d5 [data-road-option=false]');
  assert.deepEqual(await paths('d5'), ['hotel-airport']);
  assert.match(await one('#d5 .route-note').innerText(), /5.16 km/);
  await checkLabels(2);
  await go(mac, 'd3~dual');
  await tap('#d3 [data-scope=am]');
  await tap('#d3 .leg-pager button:last-child');
  assert.deepEqual(await paths('d3'), ['indoor', 'hotel-tower']);
  await go(mac, 'd1');
  assert.deepEqual(await paths('d1'), ['shuttle']);
  assert.match(await one('#d1 .route-note').innerText(), /接駁示意/);
});

scenario('macao-atlas-fallback', async () => {
  await go();
  await p.locator('#street-data').evaluate(el => { el.textContent = '{}'; });
  await p.evaluate(() => { location.hash = 'd2'; });
  await one('#d2 .map-retry').waitFor();
  assert.ok(await one('#d2 .day-map').isHidden());
  assert.ok(await one('#d2 .atlas:visible img').isVisible());
  await tap('#d2 .leg-taxi');
  assert.match(await one('#taxi-main').innerText(), /熊貓/);
});

// Register a failure even when a typo filters out every scenario, so after() closes Chromium.
if (chosen.size) test('requested scenarios exist', () => assert.fail('Unknown scenario ' + [...chosen]));
