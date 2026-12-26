import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { installBundle } from '../travel/pwa.mjs';
import { cacheKey } from '../travel/offline.mjs';

const make = (title = '海岸') => {
  const dir = 'bay/';
  const files = new Map([
    [
      dir + 'index.html',
      '<!doctype html><html><head><title>' + title + '</title></head><body>旅程</body></html>',
    ],
  ]);
  const summary = installBundle(files, { id: 'bay', title, destination: '海灣', art: 'island' });
  return { files, summary };
};
test('Installable guide has distinct app identity, checked offline files and reproducible revision', () => {
  const { files, summary } = make();
  assert.deepEqual(summary, make().summary);
  assert.notEqual(summary.revision, make('別的旅程').summary.revision);
  assert.notEqual(
    cacheKey('https://host/public/bay/', summary.revision),
    cacheKey('https://host/other/bay/', summary.revision)
  );
  const app = JSON.parse(files.get('bay/manifest.webmanifest'));
  assert.equal(app.scope, './');
  assert.equal(app.id, './');
  assert.equal(app.start_url, './');
  const worker = files.get('bay/sw.js');
  assert.ok(worker.includes(summary.revision));
  for (const [file, contents] of files) {
    if (file.endsWith('/sw.js')) continue;
    assert.ok(worker.includes(createHash('sha256').update(contents).digest('hex')), file);
  }
  for (const size of [192, 512]) {
    const icon = files.get('bay/icon-' + size + '.png');
    assert.equal(icon.readUInt32BE(16), size);
    assert.equal(icon.readUInt32BE(20), size);
  }
  assert.ok(files.get('bay/index.html').includes('name="travel-release" content="' + summary.revision + '"'));
});
