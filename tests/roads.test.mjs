import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');
const roadCatalog = JSON.parse(read('macao-2027/roads.json'));
const { places } = JSON.parse(read('trips/macao-2027.json'));
const stops = Object.fromEntries(Object.entries(places).map(([k, p]) => [k, [p.lat, p.lng]]));
const { roadLine, roadStops } = vm.runInNewContext(read('macao-2027/runtime/roads.js') + '\n({roadLine, roadStops})', {
  roadCatalog, places: Object.fromEntries(Object.entries(stops).map(([k, p]) => [k, [k, ...p]])),
});
Object.assign(stops, roadStops);
const distance = ([a, b], [c, d]) => Math.hypot((a - c) * 111200, (b - d) * 103000);

test('Macao road geometry follows each ordered pair and matches its published distance', () => {
  assert.equal(Object.keys(roadCatalog).length, 24);
  for (const [key, { mode, meters }] of Object.entries(roadCatalog)) {
    const [from, to] = key.split('-');
    const points = roadLine(key);
    const length = points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);
    assert.ok(['walk', 'taxi'].includes(mode), key);
    assert.ok(points.length > 2 && meters > 0, key);
    // The largest existing gap is at the Science Center. Review any new outliers.
    const limit = stop => stop === 'science' ? 120 : mode === 'walk' ? 50 : 65;
    assert.ok(distance(stops[from], points[0]) <= limit(from), key + ' start');
    assert.ok(distance(stops[to], points.at(-1)) <= limit(to), key + ' end');
    assert.ok(Math.abs(length - meters) < Math.max(4, meters * 0.01), key + ' distance');
  }
});
