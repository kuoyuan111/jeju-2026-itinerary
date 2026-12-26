import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate } from '../travel/build.mjs';

export const example = (count, id = 'walk') => ({
  schemaVersion: 1,
  id,
  destination: '示範城',
  code: 'DEMO',
  title: '小鎮遊',
  subtitle: '親子旅行',
  intro: '行程簡介',
  travelMode: '步行',
  zone: 'Asia/Tokyo',
  localTime: '當地時間',
  currency: 'JPY',
  homeCurrency: 'TWD',
  start: '2027-12-29',
  nights: count - 1,
  places: {},
  days: Array.from({ length: count }, (_, i) => ({
    id: 'day-' + i,
    title: '試驗 ' + (i + 1),
    summary: '示範行程',
    stops: [{ id: 'walk', slot: '白天', name: '散步 & 休息 <測試>', note: '</script><b>原樣顯示</b>' }],
  })),
});
test('build static HTML from data without files or unsafe markup', () => {
  const folder = mkdtempSync(join(tmpdir(), 'journey-build-'));
  generate([example(1), example(12, 'winter')], folder);
  const load = (name) => readFileSync(join(folder, name), 'utf8');
  assert.match(load('index.html'), /data-trip="winter"/);
  assert.match(load('index.html'), /data-trip="macao-2027"/);
  const mac = load('macao-2027/index.html');
  assert.match(mac, /id="travel-picker"/);
  assert.match(mac, /href="\.\.\/winter\/index.html#home"/);
  assert.equal((mac.match(/<img data-card="/g) || []).length, 10);
  const winter = load('winter/index.html');
  assert.match(winter, /2028 年 <\/span>1 月 7 日/);
  assert.ok(!winter.includes('</script><b>原樣顯示'));
  assert.ok(!winter.includes('class="return-hotel"'));
  assert.match(winter, /&lt;測試&gt;/);
  assert.throws(() => generate([example(2), example(3)], folder), /重複/);
  assert.throws(() => generate([{ ...example(1), cover: 'not-here.png' }], folder), /缺圖片/);
});
