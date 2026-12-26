import test from 'node:test';
import assert from 'node:assert/strict';
import { skeleton } from '../tools/trip.mjs';
import { starterArchive, starterFiles } from '../tools/starter.mjs';
import { examples } from '../travel/prompts.mjs';
import { validate } from '../travel/schema.mjs';

test('Changing cities reuses day count but never copies private text or bookings', () => {
  const old = { days: [{ title: 'a secret' }, {}], nights: 1, hotel: 'old-hotel', zone: 'Asia/Macau' };
  const options = {
    id: 'fukuoka-2028',
    city: '福岡',
    start: '2028-05-12',
    zone: 'Asia/Tokyo',
    currency: 'JPY',
  };
  const t = skeleton(options, old);
  assert.equal(t.days.length, 2);
  assert.equal(t.zone, 'Asia/Tokyo');
  assert.equal(t.nights, 1);
  assert.doesNotMatch(JSON.stringify(t), /secret|old-hotel|Asia\/Macau/);
  for (const fail of [
    { id: '../backup' },
    { days: '91' },
    { days: '2.1' },
    { start: '2027-02-29' },
    { zone: '' },
    { currency: 'XYZ' },
  ])
    assert.throws(() => skeleton({ ...options, ...fail }, old));
});
test('Starter contains working fictional data and all three AI examples', () => {
  const files = starterFiles();
  assert.equal(starterArchive().readUInt32LE(), 0x04034b50);
  assert.ok(starterArchive().equals(starterArchive()));
  for (const prompt of examples) assert.ok(files.get('AI-START.md').includes(prompt.text));
  assert.ok(files.get('AI-START.md').includes('travel/DESIGN.md'));
  assert.ok(files.get('travel/DESIGN.md').includes('phone.css'));
  assert.ok(files.get('travel/phone.css').includes('safe-area-inset-bottom'));
  const samples = Array.from(files.keys()).filter((k) => k.startsWith('trips/'));
  assert.equal(samples.length, 2);
  for (const file of samples) validate(JSON.parse(files.get(file)));
  for (const [name, contents] of files) {
    assert.doesNotMatch(name, /^(assets|drafts|output|macao-2027|jeju-2026-original)\//);
    assert.doesNotMatch(contents, /JX20[56]|VENTIMO|macao-2027|jeju-2026|data:image\/jpeg;base64,/i);
  }
});
