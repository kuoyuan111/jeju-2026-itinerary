import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { personalData } from '../travel/private.mjs';
import { journeyEngine } from '../travel/engine.mjs';
const trip = JSON.parse(fs.readFileSync(new URL('../trips/jeju-2026.json', import.meta.url)));
const prefix = 'trip-a:';
function create() {
  const entries = new Map([
    ['other-trip:rate', '1'],
    [prefix + 'note:udo', '"我的私人感想"'],
    [prefix + 'bookings', JSON.stringify({ lodging: '旅店', transport: '', activity: '' })],
  ]);
  const storage = {
    setItem: (k, v) => entries.set(k, v),
    getItem: (k) => entries.get(k) ?? null,
    removeItem: (k) => entries.delete(k),
  };
  return { entries, storage, api: personalData(trip, journeyEngine(), prefix, storage) };
}
test('Round-trip both private backup types and reject foreign or modified entries', () => {
  const { api, entries } = create();
  const noDiary = api.snapshot(false),
    personal = api.snapshot(true);
  assert.equal(noDiary.values['note:udo'], undefined);
  assert.equal(api.decode(api.encode(personal)).values['note:udo'], '我的私人感想');
  assert.ok(!JSON.stringify(personal).includes('other-trip'));
  entries.set(prefix + 'note:udo', '"new"');
  api.restore(noDiary);
  assert.equal(entries.get(prefix + 'note:udo'), '"new"');
  api.restore(personal);
  assert.equal(entries.get(prefix + 'note:udo'), '"我的私人感想"');
  const before = new Map(entries);
  for (const mutate of [
    (x) => (x.tripId = 'macao-2027'),
    (x) => (x.start = '2030-01-01'),
    (x) => (x.values.clock = 1),
    (x) => (x.values.ledger = [{ day: 'udo', pay: '現金', amount: -10, item: 'food' }]),
    (x) => (x.values.stars = ['bad']),
    (x) => (x.values['clock:udo:regular'] = { signature: 'bad', actual: {} }),
    (x) => delete x.values.wallet,
    (x) => (x.values.rate = 'Infinity'),
    (x) => (x.values['note:udo'] = true),
    (x) => (x.values.bookings.lodging = 'X'.repeat(251)),
  ]) {
    const data = structuredClone(personal);
    mutate(data);
    assert.throws(() => api.restore(data));
    assert.deepEqual(entries, before);
  }
});
test('Rollback restores the raw values for a quota failure', () => {
  const { api, storage, entries } = create();
  const before = new Map(entries),
    payload = api.snapshot(true);
  payload.values.bookings.lodging = '替換值';
  const original = storage.setItem;
  storage.setItem = (key, v) => {
    if (key === prefix + 'rate') throw Error('quota');
    original(key, v);
  };
  assert.throws(() => api.restore(payload), /quota/);
  assert.deepEqual(entries, before);
});

test('old backups preserve personal packing, new ones reject malformed or repeated entries', () => {
  const { api, entries } = create();
  const backup = api.snapshot(false);
  delete backup.values.packing;
  const before = JSON.stringify([{ text: '轉接頭', done: false }]);
  entries.set(prefix + 'packing', before);
  api.restore(backup);
  assert.equal(entries.get(prefix + 'packing'), before);
  const current = api.snapshot(true);
  assert.equal(current.values.packing.length, 1);
  current.values.packing.push({ text: '轉接頭', done: true });
  assert.throws(() => api.restore(current));
  assert.equal(entries.get(prefix + 'packing'), before);
});
