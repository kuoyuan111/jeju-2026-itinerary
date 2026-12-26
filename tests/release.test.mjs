import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicationFiles, verifyPaths } from '../travel/release.mjs';

test('Only generated journeys and explicit legacy resources may be published', () => {
  const allowed = publicationFiles([{ id: 'city-1' }], '<img src="assets/bay.png">');
  for (const file of [
    'assets/bay.png',
    'sw.js',
    'city-1/index.html',
    'travel-starter.zip',
    'jeju-2026-original/index.html',
  ])
    assert.ok(allowed.has(file));
  for (const file of [
    '.git/config',
    'drafts/city.json',
    'assets/receipt.png',
    'trips/city.json',
    'tests/portal.mjs',
    'AI-START.md',
  ])
    assert.ok(!allowed.has(file));
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
  const list = new Set(['index.html', 'files/a.txt']);
  assert.throws(() => verifyPaths(folder, list), /缺少發布檔案/);
  fs.mkdirSync(path.join(folder, 'files'));
  for (const f of list) fs.writeFileSync(path.join(folder, f), 'ok');
  verifyPaths(folder, list);
  fs.writeFileSync(path.join(folder, 'files/extra.txt'), 'private');
  assert.throws(() => verifyPaths(folder, list), /意外檔案/);
});
