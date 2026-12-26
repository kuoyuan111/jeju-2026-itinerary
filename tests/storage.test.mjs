import assert from 'node:assert/strict';
import { test } from 'node:test';
import { storageNamespace, macaoLegacy } from '../travel/storage.mjs';

function fixture(reject = Infinity) {
  const data = new Map([
    ['macao-2027-vault-v1', 'demo'],
    ['macau-2027-v1-family', '[]'],
    ['macao-2027-clock-v1-family-d4-dual', 'clock'],
    ['macao-2027-other', 'skip'],
    ['jeju-itinerary-edits', 'old'],
  ]);
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (--reject === 0) throw Error('quota');
      data.set(k, v);
    },
    removeItem: (k) => data.delete(k),
  };
}
test('copy only known legacy keys once, preserving existing, unrelated and deleted data', () => {
  const s = fixture(),
    id = 'macao-2027',
    prefix = storageNamespace(id);
  s.setItem(prefix + 'macau-2027-v1-family', 'new');
  assert.equal(storageNamespace(id, macaoLegacy, s), prefix);
  assert.equal(s.getItem(prefix + 'macau-2027-v1-family'), 'new');
  assert.equal(s.getItem(prefix + 'macao-2027-vault-v1'), 'demo');
  assert.equal(s.getItem(prefix + 'macao-2027-clock-v1-family-d4-dual'), 'clock');
  assert.equal(s.getItem(prefix + 'macao-2027-other'), null);
  s.removeItem(prefix + 'macao-2027-vault-v1');
  storageNamespace(id, macaoLegacy, s);
  assert.equal(s.getItem(prefix + 'macao-2027-vault-v1'), null);
  assert.equal(s.getItem('macao-2027-vault-v1'), 'demo');
  assert.notEqual(storageNamespace('jeju-2026'), prefix);
});
test('failed migration rolls back new writes only and allows a retry', () => {
  const s = fixture(2),
    original = [...s.data];
  assert.equal(storageNamespace('macao-2027', macaoLegacy, s), null);
  assert.deepEqual([...s.data], original);
  assert.equal(storageNamespace('macao-2027', macaoLegacy, s), storageNamespace('macao-2027'));
});
