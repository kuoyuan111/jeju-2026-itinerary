import { escapeText as e } from './common.mjs';
import { dayDate, validate } from './schema.mjs';

// Validate the format of supplied references. This never requests a URL or verifies the claim for the author.
export function reviewTrip(trip) {
  return summarize(validate(trip));
}
function summarize(trip) {
  const records = [];
  const pending = new Set();
  const missing = [];
  for (const [key, place] of Object.entries(trip.places)) {
    if (!place.evidence?.length) missing.push(place.name);
    for (const source of place.evidence || []) records.push({ key, name: place.name, ...source });
    if (place.lat == null) pending.add(place.name + ' · 未附定位，僅可搜尋名稱');
  }
  for (const [i, d] of trip.days.entries()) {
    for (const v of [d, ...(d.alternatives || [])]) {
      for (const s of v.stops) {
        const label = 'Day ' + (i + 1) + ' ' + s.name;
        if (s.pending) pending.add(label + ' · ' + s.pending);
        else if (/待確認|未預訂/.test([s.name, s.note].join(' '))) pending.add(label);
        if (s.place)
          for (const src of trip.places[s.place].evidence || []) {
            if (src.until && src.until < dayDate(trip, i))
              pending.add(label + ' · ' + src.scope + ' 的資料早於造訪日期，請重新確認');
          }
      }
    }
  }
  return { id: trip.id, records, missing, pending: [...pending] };
}

export function evidencePanel(t) {
  const { records, missing, pending } = summarize(t);
  if (!records.length && !pending.length && !missing.length) return '';
  return `<details class="box reference-list"><summary>地點來源與待確認事項</summary>
    <p>只核對連結旁標出的項目。旅行當天的票價、開放時間與交通仍要依最新公告確認。</p>
    ${pending.length ? `<h3>待確認</h3><ul>${pending.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : ''}
    ${records.length ? `<h3>參考資料</h3><ul>${records.map((r) => `<li><a href="${e(r.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${e(r.name)} · ${e(r.label)}</a> <small>${e(r.scope)} · ${e(r.checked)}${r.until ? '（適用至 ' + e(r.until) + '）' : ''}</small></li>`).join('')}</ul>` : ''}
    ${missing.length ? `<p>本表尚未收錄查核連結的地點有${e(missing.join('、'))}。</p>` : ''}
    </details>`;
}
