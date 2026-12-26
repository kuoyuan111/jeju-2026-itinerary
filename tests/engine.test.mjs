import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {journeyEngine} from '../travel/engine.mjs';

const guide=journeyEngine();
const data=name=>JSON.parse(readFileSync(new URL('../trips/'+name+'.json',import.meta.url)));
test('plans select daily variants and leave the baseline intact',()=>{
  const j=data('jeju-2026'), m=data('macao-2027');
  assert.equal(guide.schedule(j,'rain').days[3].stops.length,3);
  assert.equal(guide.schedule(j,'easy').days[5].stops.at(-1).id,'free');
  assert.equal(guide.schedule(j,'bad').days[3].stops.length,7);
  assert.deepEqual(guide.schedule(m,'dual').days.map(d=>d.variant),['regular','regular','dual','dual','regular']);
  assert.deepEqual(guide.schedule(m,'science').days.map(d=>d.variant),['regular','regular','regular','science','regular']);
});
test('local dates cross midnight by destination, independent of device time',()=>{
  const at=Date.parse('2026-07-08T15:20:00Z');
  assert.equal(guide.localTime('Asia/Seoul',at).iso,'2026-07-09');
  assert.equal(guide.localTime('Asia/Macau',at).iso,'2026-07-08');
  assert.equal(guide.localDateTable(data('macao-2027')).names.d4,'Day 4（2/1 週一）');
});
