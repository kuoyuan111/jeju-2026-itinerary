import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journeyEngine } from '../travel/engine.mjs';

const guide = journeyEngine();
const data = (name) => JSON.parse(readFileSync(new URL('../trips/' + name + '.json', import.meta.url)));
test('plans select daily variants and leave the baseline intact', () => {
  const j = data('jeju-2026'),
    m = data('macao-2027');
  assert.equal(guide.schedule(j, 'rain').days[3].stops.length, 3);
  assert.equal(guide.schedule(j, 'easy').days[5].stops.at(-1).id, 'free');
  assert.equal(guide.schedule(j, 'bad').days[3].stops.length, 7);
  assert.deepEqual(
    guide.schedule(m, 'dual').days.map((d) => d.variant),
    ['regular', 'regular', 'dual', 'dual', 'regular']
  );
  assert.deepEqual(
    guide.schedule(m, 'race').days.map((d) => d.variant),
    ['regular', 'regular', 'regular', 'race', 'regular']
  );
});
test('Macao keeps Saturday evening at the hotel and Monday at the Science Center', () => {
  const trip = data('macao-2027');
  for (const { id } of trip.plans) {
    const [, saturday, , monday] = guide.schedule(trip, id).days;
    assert.deepEqual(saturday.stops.filter(s => s.place).map(s => s.place), ['panda', 'cafe', 'taipa', 'hotel']);
    assert.equal(saturday.stops.at(-2).at, '16:25');
    assert.match(saturday.stops.at(-2).name, /大運河/);
    assert.deepEqual(guide.estimate(trip, saturday).taxi, [141, 171]);
    const museums = monday.stops.map(s => s.place).filter(k => ['race', 'science'].includes(k));
    assert.deepEqual(museums, id === 'dual' ? ['science', 'race'] : [id.endsWith('race') ? 'race' : 'science']);
  }
  const events = guide.calendar(trip, 'regular');
  assert.match(events, /澳門科學館/);
  assert.match(events, /水舞間/);
  assert.doesNotMatch(events, /賽車|永利皇宮/);
  assert.match(events, /影滙之星摩天輪/);
  assert.match(events, /金映閣晚餐/);
  for (const { id } of trip.plans) {
    const sunday = guide.schedule(trip, id).days[2];
    const wheel = ['regular', 'race'].includes(id);
    assert.equal(sunday.stops.some(s => s.place === 'wheel'), wheel);
    const late = !['early', 'dual'].includes(id);
    const calendar = guide.calendar(trip, id);
    assert.equal(calendar.includes('金映閣'), late);
    if (late) {
      assert.equal(calendar.includes('摩天輪'), wheel);
      assert.equal(calendar.includes('倫敦人'), id.startsWith('photo'));
      assert.equal(calendar.includes('藝術散步'), id.startsWith('art'));
      assert.deepEqual(sunday.stops.slice(-4).map(s => s.at), ['17:50','19:00','19:30','21:00']);
      assert.equal(sunday.stops[3].end, id.startsWith('rest') ? '17:10' : '16:00');
      assert.equal(sunday.stops[4].at, sunday.stops[3].end);
      if (!wheel) assert.deepEqual(guide.estimate(trip, sunday).taxi, id.startsWith('photo') ? [69,99] : [46,66]);
    }
    if (wheel) {
      assert.deepEqual(sunday.stops.slice(4).map(s => s.at), ['16:00','16:30','17:20','17:50','19:00','19:30','21:00']);
      assert.deepEqual(sunday.stops.slice(4).filter(s => s.place).map(s => s.place), ['wheel', 'show', 'hotel']);
      assert.deepEqual(guide.estimate(trip, sunday).taxi, [73, 103]);
    }
  }
});

test('local dates cross midnight by destination, independent of device time', () => {
  const at = Date.parse('2026-07-08T15:20:00Z');
  assert.equal(guide.localTime('Asia/Seoul', at).iso, '2026-07-09');
  assert.equal(guide.localTime('Asia/Macau', at).iso, '2026-07-08');
  assert.equal(guide.localDateTable(data('macao-2027')).names.d4, 'Day 4（2/1 週一）');
});

test('projection respects fixed slots, opening windows, cross-zone elapsed time and valid observations', () => {
  const t = data('jeju-2026'),
    days = guide.schedule(t).days;
  const flight = guide.timing(days[0], days[0].stops[2], t.zone);
  assert.equal(flight.to - flight.from, 125);
  const back = guide.timing(days[7], days[7].stops.at(-1), t.zone);
  assert.equal(back.to - back.from, 180);
  assert.equal(back.to + back.endOffset, 1455);
  const day = days[6],
    rows = day.stops.filter((s) => s.at).map((s) => guide.timing(day, s, t.zone));
  assert.equal(guide.validateActual(rows, { 'beach:start': 730, 'return:end': 700 }), false);
  const views = guide.projectTimes(rows, { 'beach:start': 630, 'return:end': 1110 });
  assert.equal(views[1].start, 930);
  assert.equal(views[2].start, 1080);
  assert.match(views[2].warning, /晚 30 分鐘/);
});

test('only future flexible stops are suggested as delays grow', () => {
  const rows = [{ tip: 'a', slot: 'show' }, { tip: 'b', journey: true }, { tip: 'c' }, { tip: 'd' }];
  assert.deepEqual(guide.delayOptions(rows, 29), []);
  assert.deepEqual(guide.delayOptions(rows, 30), [rows[2]]);
  assert.deepEqual(guide.delayOptions(rows, 60), rows.slice(2));
  const times = [
    { start: 15, end: 20 },
    { start: 30, end: 40 },
  ];
  assert.equal(guide.activeStop(times, 10).minutes, 5);
  assert.equal(guide.activeStop(times, 15).state, 'now');
  assert.equal(guide.activeStop(times, 20).index, 1);
  assert.equal(guide.activeStop(times, 40), null);
});

test('Macao plans charge only the active route, and count each venue once per day', () => {
  const trip = data('macao-2027');
  const cost = (plan) =>
    guide.sumRanges(guide.schedule(trip, plan).days.map((day) => guide.estimate(trip, day).total));
  assert.deepEqual(cost('regular'), [4434, 6856]);
  assert.deepEqual(cost('dual'), [5282, 7696.4]);
  assert.deepEqual(cost('early'), [3891, 6171]);
  assert.deepEqual(cost('race'), [4509, 6931]);
  for (const plan of ['art','rest','photo']) {
    const base = plan === 'photo' ? [4130, 6552] : [4107, 6519];
    assert.deepEqual(cost(plan), base);
    assert.deepEqual(cost(plan + '-race'), base.map(n => n + 75));
  }
  const day = {
    stops: [{ place: 'race' }, { place: 'race' }],
    costs: [{ label: '成人', amount: [10, 12], quantity: 2 }],
  };
  assert.deepEqual(guide.estimate(trip, day).total, [220, 224]);
});

test('ledger quotes CSV values, neutralizes formulas and rejects out-of-trip entries', () => {
  const days = data('jeju-2026').days;
  assert.equal(guide.validExpense({ day: 'unknown', amount: 10, item: 'test', pay: '刷卡' }, days), false);
  assert.equal(guide.csv([['項目', ' \t=1', 'a"b']]), '\ufeff"項目","\' \t=1","a""b"');
});

test('one calendar source for local activities, both flight zones and plan-dependent reminders', () => {
  const m = data('macao-2027'),
    j = data('jeju-2026');
  const dual = guide.calendar(m, 'dual', 30);
  for (const line of dual.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.match(dual, /旋轉餐廳/);
  assert.doesNotMatch(guide.calendar(m, 'early'), /旋轉餐廳/);
  for (const entry of dual.split('BEGIN:VEVENT').slice(1))
    assert.equal(entry.match(/TRIGGER:-PT30M/g).length, 1);
  assert.match(guide.calendar(j, 'regular'), /DTSTART:20260710T090000Z/);
  assert.equal(guide.calendar(j, 'regular', '', true).split('BEGIN:VEVENT').length, 3);
  assert.throws(() => guide.instant('2027-03-14', '02:30', 'America/New_York'));
});

test('Manual two-way and three-way conversion use the same local rate as the ledger', () => {
  const t = data('macao-2027');
  const convert = (amount, from) => guide.convert(t, amount, from, 4, 1.03);
  assert.deepEqual(convert(100, 'HKD'), { MOP: 103, TWD: 412, HKD: 100 });
  assert.deepEqual(convert(412, 'TWD'), { MOP: 103, TWD: 412, HKD: 100 });
  assert.deepEqual(convert(103, 'MOP'), { MOP: 103, TWD: 412, HKD: 100 });
  assert.deepEqual(guide.convert(t, 103, 'MOP', 0, 0), { MOP: 103 });
  assert.deepEqual(guide.convert(t, 103, 'TWD', 0, 0), {});
  assert.deepEqual(guide.convert(data('jeju-2026'), 300, 'TWD', 0.025), { KRW: 12000, TWD: 300 });
});

test('flight warnings use the ticket clock, elapsed delays stay in real minutes', () => {
  const trip = data('jeju-2026'), d = guide.schedule(trip).days[0];
  const r = guide.timing(d, d.stops[2], trip.zone);
  const [item] = guide.projectTimes([r], { [r.inKey]: r.from + 15 });
  assert.match(item.warning, /班機 14:25，實際晚 15 分鐘/);
  assert.equal(guide.clockText(-10), '23:50');
  assert.equal(guide.clockText(1450), '00:10');
  const [early] = guide.projectTimes([{ ...r, from: -35, to: 35, startOffset: 60 }], {});
  assert.equal(early.warning, '');
  assert.equal(early.hint, '班機原訂 00:25');
});

test('confirmed starts and finishes supersede earlier projected stops', () => {
  const overlap = [{ start: 900, end: 960 }, { start: 930, end: 990, arrive: 930 }];
  assert.equal(guide.activeStop(overlap, 920).index, 0);
  assert.equal(guide.activeStop(overlap, 945).index, 1);
  assert.equal(guide.activeStop([{ start: 960, end: 925, leave: 925 }], 945), null);
  assert.equal(guide.activeStop([...overlap, { start: 970, end: 975, leave: 975 }], 975), null);
});

test('bill splitting preserves cents, whole won and the exact total', () => {
  assert.deepEqual(guide.splitCost('MOP', 100, 3), [[2, 33.33], [1, 33.34]]);
  assert.deepEqual(guide.splitCost('KRW', 10000, 3), [[2, 3333], [1, 3334]]);
  for (const n of [1, 0, 4.5, 100, NaN]) assert.equal(guide.splitCost('MOP', 22, n), null);
  for (let n = 2; n <= 99; n++) {
    const shares = guide.splitCost('MOP', 129.07, n);
    assert.equal(shares.reduce((v, [k, a]) => v + k * Math.round(a * 100), 0), 12907);
  }
});
