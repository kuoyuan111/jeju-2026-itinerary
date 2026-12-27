import { escapeText as esc, icon } from './common.mjs';

// Served only when opened, outside the offline download.
export const macaoFilms = ['macao-2027/itinerary.mp4', 'macao-2027/sunday.mp4'];

// The richly annotated guide has extra walking directions and payment references.
// These trusted editorial fragments never come from an imported itinerary.
export function macaoRoutes(t, details) {
  const route = {};
  const minutes = (stamp) => Number(stamp.slice(0, 2)) * 60 + Number(stamp.slice(3));
  const optional = (key, value) =>
    value === true ? ' data-' + key : value ? ' data-' + key + '="' + esc(value) + '"' : '';
  for (const day of t.days)
    for (const v of [{ id: 'regular', stops: day.stops }, ...(day.alternatives || [])]) {
      route[day.id + '-' + v.id] = v.stops
        .map((s, i) => {
          if (!s.at || !s.end) throw Error('澳門校時需要完整的起訖時間 ' + day.id + '/' + s.id);
          const k = [day.id, v.id, s.id].join(':');
          const shared = day.id === 'd3' && ['art', 'photo', 'rest'].includes(v.id) && details['d3:regular:' + s.id];
          const body = (details[k] || shared || '<p>{{note}}</p>')
            .replace('{{note}}', () => esc(s.note))
            .replace('{{fare}}', () => s.taxi?.join('–') || '');
          const query = s.place ? t.places[s.place].query : s.query;
          const search = (s.place ? t.places[s.place].search : s.search) || query;
          const link = query
            ? `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(search)}" class="loc"${optional('place', s.place)} target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="在 Google 地圖查看${esc(query)}">${icon('pin')}</a>`
            : '';
          const attrs = [
            ['until', s.until],
            ['slot', s.fixed],
            ['approach', s.approach],
            ['departure', s.departure],
            ['journey', s.journey],
            ['first-bus', s.firstBus],
          ]
            .map(([k, v]) => optional(k, v))
            .join('');
          return `<li class="stop${s.style ? ' ' + s.style : ''}" data-step="${k}"${attrs}><div class="when"><span><time>${s.at}</time><i>–</i><time>${s.end}</time></span><small>${minutes(s.end) - minutes(s.at)} 分鐘</small></div><span class="num">${esc(s.number || i + 1)}</span>
  <div class="description"><h4>${esc(s.name)}</h4>${body}</div>${link}</li>`;
        })
        .join('');
    }
  return route;
}
