import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, dayDate } from '../travel/schema.mjs';

const read = () => JSON.parse(readFileSync(new URL('../trips/jeju-2026.json', import.meta.url)));
test('Jeju keeps all days, flexible stops and the overnight flight', () => {
  const trip = validate(read());
  assert.equal(trip.days.length, 8);
  assert.equal(trip.days.flatMap((d) => d.stops).length, 45);
  assert.equal(Object.keys(trip.places).length, 15);
  assert.ok(trip.days[5].stops.every((s) => s.slot));
  assert.equal(dayDate(trip, 7), '2026-07-11');
  assert.equal(trip.days.at(-1).stops.at(-1).flight.end, '2026-07-12T00:15:00+08:00');
  assert.equal(dayDate({ start: '2028-02-28' }, 1), '2028-02-29');
  assert.equal(dayDate({ start: '2027-12-29' }, 9), '2028-01-07');
});
test('fail closed on invalid dates, file names, identity, timing or references', () => {
  for (const mutate of [
    (t) => (t.id = '../../bad'),
    (t) => (t.id = 'assets'),
    (t) => (t.id = 'nul'),
    (t) => (t.start = '2026-02-30'),
    (t) => (t.zone = 'No/Zone'),
    (t) => (t.currency = 'AAA'),
    (t) => (t.days[0].stops[1].id = 'pickup'),
    (t) => (t.days[1].id = t.days[0].id),
    (t) => (t.days[5].stops[1].place = 'unknown'),
    (t) => (t.days[5].stops[1].at = '09:30'),
    (t) => (t.days[0].stops[0].at = '24:00'),
    (t) => (t.days[0].stops[0].html = '<script>'),
    (t) => (t.days.at(-1).stops.at(-1).flight.end = '2026-07-11T00:15:00+08:00'),
    (t) => (t.cover = '../index.html'),
    (t) => (t.days[0].passport = 'should never be a public field'),
  ]) {
    const trip = read();
    mutate(trip);
    assert.throws(() => validate(trip), undefined, String(mutate));
  }
});

test('Macao retains four Sunday choices with either single museum, 108 entries and the precise pickup point', () => {
  const t = validate(JSON.parse(readFileSync(new URL('../trips/macao-2027.json', import.meta.url))));
  assert.deepEqual(
    t.plans.map((p) => p.id),
    ['regular', 'dual', 'early', 'race', 'art', 'art-race', 'photo', 'photo-race', 'rest', 'rest-race']
  );
  assert.equal(t.days.flatMap((d) => [d, ...(d.alternatives || [])]).flatMap((v) => v.stops).length, 108);
  assert.equal(t.places.gaoyuan.search, '22.198054,113.542116');
  assert.equal(Object.keys(t.places).length, 19);
  assert.throws(() =>
    validate({ ...t, plans: [...t.plans, { id: 'bad', name: '未定義', choices: { d1: 'missing' } }] })
  );
});

test('Reject broken handovers, duplicate event IDs, nonexistent instants and ambiguous rates at build time', () => {
  const t = read();
  t.secondaryCurrency = 'TWD';
  assert.throws(() => validate(t), /幣別/);
  delete t.secondaryCurrency;
  t.days[0].stops[0].at = '22:00';
  assert.throws(() => validate(t), /重疊|顛倒/);
  const flight = read();
  flight.days[0].stops[2].flight.start = '2026-07-04T13:00:00+17:00';
  assert.throws(() => validate(flight), /時區偏移/);
  const ids = read();
  for (const i of [0, 1]) ids.days[0].stops[i].calendar = { uid: 'twice' };
  assert.throws(() => validate(ids), /重複行事曆/);
  const spring = read();
  spring.days = [
    { id: 'spring', title: '日光節約', summary: '確認時間', stops: [{ id: 'out', at: '02:15', name: '散步' }] },
  ];
  delete spring.plans;
  spring.nights = 0;
  spring.zone = 'America/New_York';
  spring.start = '2027-03-14';
  assert.throws(() => validate(spring), /沒有這個當地時刻/);
});
