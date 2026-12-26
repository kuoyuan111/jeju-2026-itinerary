import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { inflateRawSync, crc32 } from 'node:zlib';
import { starterArchive, starterFiles } from '../tools/starter.mjs';
import { examplesMarkdown } from '../travel/prompts.mjs';

test('README, repository AI guide and downloaded kit carry the exact editable examples', () => {
  for (const name of ['README.md', 'AI-START.md']) {
    const body = fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    assert.ok(body.includes(examplesMarkdown()), 'Run node tools/sync-prompts.mjs to update ' + name);
  }
  assert.ok(starterFiles().get('AI-START.md').includes(examplesMarkdown()));
});

// Read central directory entries independently of the writer.
function unpack(folder) {
  const blob = starterArchive();
  const end = blob.length - 22;
  assert.equal(blob.readUInt32LE(end), 0x06054b50);
  let p = blob.readUInt32LE(end + 16);
  const count = blob.readUInt16LE(end + 10);
  assert.equal(count, starterFiles().size);
  for (let i = 0; i < count; i++) {
    assert.equal(blob.readUInt32LE(p), 0x02014b50);
    const nameLength = blob.readUInt16LE(p + 28);
    const name = blob.toString('utf8', p + 46, p + 46 + nameLength);
    assert.match(name, /^[a-z0-9-]+(?:\/[a-z0-9-]+)*(?:\.[a-z]+)+$/i);
    const local = blob.readUInt32LE(p + 42);
    assert.equal(blob.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + nameLength;
    const data = inflateRawSync(blob.subarray(start, start + blob.readUInt32LE(p + 20)));
    assert.equal(crc32(data), blob.readUInt32LE(p + 16));
    assert.equal(data.length, blob.readUInt32LE(p + 24));
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data, { flag: 'wx' });
    p += 46 + nameLength;
  }
  assert.equal(p, end);
}
test('Release ZIP runs without project dependencies, isolates drafts, and preserves existing trips', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'travel-kit-'));
  const read = (name) => fs.readFileSync(path.join(folder, name), 'utf8');
  const run = (args, ok = true) => {
    const r = spawnSync(process.execPath, ['tools/trip.mjs', ...args], { cwd: folder, encoding: 'utf8' });
    assert.equal(r.status, ok ? 0 : 1, r.stderr || r.stdout);
    return r;
  };
  const build = () => {
    const r = spawnSync(process.execPath, ['travel/build.mjs'], { cwd: folder, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return read('dist/site/index.html');
  };
  unpack(folder);
  const before = read('trips/sample-bay.json'),
    portal = build();
  const args = [
    'new',
    '--id',
    'fukuoka-2028',
    '--city',
    '福岡',
    '--start',
    '2028-05-12',
    '--days',
    '4',
    '--zone',
    'Asia/Tokyo',
    '--currency',
    'JPY',
    '--mode',
    '大眾運輸',
  ];
  run(args);
  run(args, false);
  run(['new', '--id', '../escape'], false);
  run(['check', 'fukuoka-2028']);
  run(['preview', 'fukuoka-2028']);
  assert.match(read('dist/preview/fukuoka-2028/index.html'), /data-trip="fukuoka-2028"/);
  assert.equal(build(), portal);
  run(['add', 'fukuoka-2028'], false);
  const draft = JSON.parse(read('drafts/fukuoka-2028.json'));
  for (const [i, day] of draft.days.entries()) {
    day.title = '小旅行 ' + (i + 1);
    day.stops = [{ id: 'walk', name: '河邊散步', slot: '上午' }];
  }
  fs.writeFileSync(path.join(folder, 'drafts/fukuoka-2028.json'), JSON.stringify(draft));
  run(['add', 'fukuoka-2028']);
  run(['add', 'fukuoka-2028'], false);
  run(args, false);
  const final = build();
  assert.equal((final.match(/<a class="ticket" data-trip="/g) || []).length, 3);
  assert.ok(!final.includes('href="./travel-starter.zip"'));
  assert.match(read('dist/site/fukuoka-2028/index.html'), /小旅行 4/);
  assert.equal(read('trips/sample-bay.json'), before);
});
