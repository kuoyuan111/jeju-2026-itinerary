import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { scene, readPicture } from '../travel/art.mjs';

test('Fallback artwork is local, reproducible and independent of untrusted labels', () => {
  const trip = { id: 'walking-trip', title: '<script>bad</script>' };
  const cities = ['city', 'island', 'mountain'].map((style) => scene(trip, style));
  assert.equal(cities[0], scene(trip, 'city'));
  assert.equal(new Set(cities).size, 3);
  for (const url of cities) {
    assert.match(url, /^data:image\/svg\+xml;base64,/);
    const drawing = Buffer.from(url.split(',')[1], 'base64').toString('utf8');
    assert.doesNotMatch(drawing, /script|foreignObject|href=|undefined|NaN/i);
    assert.match(drawing, /viewBox="0 0 1000 400"/);
  }
});
test('Missing, truncated and wrongly named media stop a release', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'travel-art-'));
  const bytes = readFileSync(new URL('../assets/scene-jeju-coast.png', import.meta.url));
  writeFileSync(path.join(dir, 'test.jpg'), bytes);
  writeFileSync(path.join(dir, 'cut.png'), bytes.subarray(0, 810));
  for (const name of ['../art.jpg', 'test.jpg', 'cut.png', 'missing.webp', 'a.svg'])
    assert.throws(() => readPicture(dir, name));
});
