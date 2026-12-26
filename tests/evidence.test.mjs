import assert from 'node:assert/strict';
import test from 'node:test';
import { evidencePanel, reviewTrip } from '../travel/evidence.mjs';
import { starterFiles } from '../tools/starter.mjs';

const t = JSON.parse(starterFiles().get('trips/sample-bay.json'));
const ref = {
  label: '活動網站',
  url: 'https://example.com/info?day=1&lang=zh',
  scope: '票價',
  checked: '2026-03-01',
  until: '2026-12-30',
};
test('Expired evidence, safe links, missing sources and pending items are distinguished', () => {
  const data = structuredClone(t);
  data.days[0].stops[0].pending = '預約待確認 <測試>';
  assert.deepEqual(reviewTrip(data).missing, ['海灣小旅店']);
  data.places.inn.evidence = [ref];
  const result = reviewTrip(data);
  assert.equal(result.records.length, 1);
  assert.equal(result.missing.length, 0);
  assert.match(result.pending.join(' '), /票價.*重新確認/);
  const html = evidencePanel(data);
  assert.match(html, /day=1&amp;lang/);
  assert.match(html, /&lt;測試&gt;/);
  for (const change of [
    { checked: '2026-02-30' },
    { checked: '9999-01-01' },
    { url: 'javascript:alert(1)' },
    { url: 'https://user:pass@example.com/' },
    { url: 'https://example.com/?token=xyz' },
  ]) {
    data.places.inn.evidence = [{ ...ref, ...change }];
    assert.throws(() => reviewTrip(data));
  }
});
