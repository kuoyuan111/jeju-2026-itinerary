// Shared browser controls. Include only the functions themselves in each standalone guide.
export function offerPlans(trip, engine, current, query, hasResults, details) {
  const count = document.getElementById('stop-count');
  document.getElementById('other-plans')?.remove();
  if (!query || hasResults || !trip.plans?.length) return;
  const matches = engine.stopQuery(query, trip.places);
  const box = document.createElement('div');
  box.id = 'other-plans';
  for (const plan of trip.plans) {
    if (plan.id === current) continue;
    const { days } = engine.schedule(trip, plan.id);
    const index = days.findIndex((d, i) =>
      d.stops.some((s) => matches(d, i + 1, s, s.flight?.start.slice(11, 16), details))
    );
    if (index < 0) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '切換到「' + plan.name + '」 · Day ' + (index + 1);
    button.onclick = () => {
      const target = '#home' + (plan.id === 'regular' ? '' : '~' + plan.id);
      addEventListener('hashchange', () => {
        if (location.hash !== target) return;
        const input = document.getElementById('stop-query');
        input.value = query;
        input.dispatchEvent(new Event('input'));
        (document.querySelector('#stop-results button') || input).focus();
      }, { once: true });
      location.hash = target;
    };
    box.append(button);
  }
  if (box.childElementCount) {
    count.textContent = '目前方案找不到，以下方案有符合的行程。';
    count.after(box);
  }
}

export function destinationTools(trip, key) {
  const card = document.getElementById('taxiCard');
  const place = trip.places[key];
  const naver = trip.map === 'naver';
  const url = (naver ? 'https://map.naver.com/p/search/' : 'https://www.google.com/maps/search/?api=1&query=') +
    encodeURIComponent(place.search || (naver ? place.local : place.query || place.local));
  const group = document.createElement('div');
  group.className = 'destination-tools';
  const map = document.createElement('a');
  map.target = '_blank';
  map.rel = 'noopener noreferrer';
  map.href = url;
  map.textContent = (naver ? 'NAVER' : 'Google') + ' 地圖 ↗';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const share = document.createElement('button');
  share.type = 'button';
  share.textContent = '複製地點與地圖';
  share.onclick = async () => {
    const text = [...new Set([place.local, place.name, place.address, place.caution, url].filter(Boolean))].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = '已複製，貼給同行的人即可。';
    } catch {
      status.textContent = '請長按複製下方文字。';
      const field = document.createElement('textarea');
      field.readOnly = true;
      field.rows = 4;
      field.setAttribute('aria-label', '地點與地圖連結');
      field.value = text;
      status.append(field);
      field.focus();
      field.select();
    }
  };
  group.append(share, map, status);
  card.querySelector('.destination-tools')?.remove();
  card.querySelector('.taxi-foot').before(group);
  card.scrollTop = 0;
}

export const companions = [offerPlans, destinationTools];
