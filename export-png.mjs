import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const local = name => fileURLToPath(new URL(name, import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 800 } });
  // Serve the checked-out HTML and JSON together, regardless of file:// CORS.
  const origin = 'https://jeju.test';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.fulfill({ path: local('.' + url.pathname) });
    if (url.host === 'unpkg.com') {
      const asset = url.pathname.split('/').pop();
      return route.fulfill({ path: local('node_modules/leaflet/dist/' + asset), headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.host === 'api.open-meteo.com') return route.abort();
    return route.continue();
  });
  await page.goto(origin + '/jeju-2026-original/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html[data-itinerary-ready="true"]');
  await page.addStyleTag({ content: [
    '*, *::before, *::after { animation: none !important; transition: none !important; }',
    '.reveal { opacity: 1 !important; transform: none !important; }',
    '.no-print, .map-controls, .booking-item-actions, .leaflet-control-zoom, .version-badge { display: none !important; }',
    '.booking-name { padding-right: 0; }'
  ].join('\n') });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('#infographic img:not(.leaflet-tile)')].map(img => img.decode()));
  });
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  const mapComplete = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#map .leaflet-tile')];
    return tiles.length > 0 && tiles.every(tile => tile.complete && tile.naturalWidth > 0);
  });
  if (!mapComplete) {
    console.warn('Map tiles unavailable. Omitting the map from this export.');
    await page.locator('#map').evaluate(el => el.closest('.side-card').hidden = true);
  }
  const data = JSON.parse(await readFile(local('itinerary-data.json'), 'utf8'));
  if (data.title) assert.equal(await page.locator('h1').textContent(), data.title);
  const days = await page.locator('.day-card').evaluateAll(cards => cards.filter(card =>
    card.offsetHeight && getComputedStyle(card).opacity === '1' && card.querySelector('.day-body li')
  ).length);
  assert.equal(days, 8, 'Export aborted: one or more day cards are missing or invisible');
  const output = local('jeju-2026-itinerary.png');
  await page.locator('#infographic').screenshot({ path: output, animations: 'disabled' });
  console.log('PNG saved:', output, '(' + days + ' days)');
} finally {
  await browser.close();
}
