// The same functions are embedded in the single-file guides. No geolocation is used.
export function forecastTools() {
  function request(trip, today) {
    const w = trip.weather;
    if (!w) return null;
    const n = Math.round((Date.parse(trip.start) - Date.parse(today)) / 86400000);
    const count = w.recent ? 5 : Math.min(7, n + trip.days.length);
    if (!w.recent && (n >= 7 || count <= 0)) return null;
    const query = new URLSearchParams({
      latitude: w.lat,
      longitude: w.lng,
      timezone: trip.zone,
      forecast_days: count,
      daily:
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    });
    return {
      url: 'https://api.open-meteo.com/v1/forecast?' + query,
      first: w.recent ? '' : n < 0 ? today : trip.start,
      last: w.recent ? '' : new Date(Date.parse(today) + (count - 1) * 86400000).toISOString().slice(0, 10),
    };
  }
  function condition(code) {
    if (code === 0) return '晴朗';
    if (code >= 1 && code <= 3) return '多雲時晴';
    if (code === 45 || code === 48) return '起霧';
    if (code >= 51 && code <= 57) return '毛毛雨';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return '下雨';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '降雪';
    if (code >= 95 && code <= 99) return '雷陣雨';
    return '天氣未明';
  }
  function rows(d, range) {
    if (!Array.isArray(d?.time)) return [];
    const rows = new Map();
    for (const [i, day] of d.time.slice(0, 7).entries()) {
      if (
        typeof day !== 'string' ||
        !/^\d{4}-\d\d-\d\d$/.test(day) ||
        !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day ||
        (range.first && day < range.first) ||
        (range.last && day > range.last)
      )
        continue;
      const hi = d.temperature_2m_max?.[i],
        lo = d.temperature_2m_min?.[i],
        prob = d.precipitation_probability_max?.[i];
      if (!Number.isFinite(hi) || !Number.isFinite(lo) || lo > hi || lo < -100 || hi > 100) continue;
      const chance = Number.isFinite(prob) && prob >= 0 && prob <= 100 ? prob : null;
      rows.set(day, {
        day,
        hi: Math.round(hi),
        lo: Math.round(lo),
        chance,
        rain: chance >= 50 || d.precipitation_sum?.[i] >= 5,
        label: condition((d.weather_code ?? d.weathercode)?.[i]),
      });
    }
    return [...rows.values()].sort((a, b) => a.day.localeCompare(b.day));
  }
  return { request, rows };
}

export async function showForecast(trip, engine, key, signal) {
  const id = (k) => document.getElementById(k);
  const api = forecastTools(),
    range = api.request(trip, engine.localTime(trip.zone).iso);
  const card = id('weather-card');
  if (!range || !card || !/^https?:$/.test(location.protocol)) return;
  let cached;
  try {
    cached = JSON.parse(localStorage.getItem(key));
  } catch {}
  const age = Date.now() - cached?.ts;
  let values = cached?.url === range.url && age >= 0 && age < 1800000 ? api.rows(cached.daily, range) : [];
  if (!values.length) {
    try {
      const res = await fetch(range.url, { referrerPolicy: 'no-referrer', credentials: 'omit', signal });
      if (!res.ok) return;
      const { daily } = await res.json();
      values = api.rows(daily, range);
      if (signal?.aborted || !values.length) return;
      cached = { ts: Date.now(), url: range.url, daily };
      try {
        localStorage.setItem(key, JSON.stringify(cached));
      } catch {}
    } catch {
      return;
    }
  }
  const list = id('weather-list');
  list.replaceChildren();
  for (const row of values) {
    const li = document.createElement('li');
    const date = new Intl.DateTimeFormat('zh-TW', {
      timeZone: 'UTC',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
    }).format(new Date(row.day));
    for (const [field, value] of [
      ['day', date],
      ['desc', row.label + (row.chance >= 20 ? ' · 降雨 ' + row.chance + '%' : '')],
      ['temp', row.lo + '° / ' + row.hi + '°C'],
    ]) {
      const span = document.createElement('span');
      span.className = 'weather-' + field;
      span.textContent = value;
      li.append(span);
    }
    list.append(li);
  }
  const link = document.createElement('a');
  link.href = 'https://open-meteo.com/';
  link.textContent = 'Open-Meteo';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  id('weather-meta').replaceChildren(
    link,
    ' · ' +
      trip.localTime +
      ' ' +
      new Date(cached.ts).toLocaleString('zh-TW', {
        timeZone: trip.zone,
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }) +
      ' 更新'
  );
  const tips = [];
  if (values.some((row) => row.lo <= 16)) tips.push('早晚偏涼，記得帶防風外套。');
  if (values.some((row) => row.rain)) tips.push('可能有雨，準備摺疊傘及室內備案。');
  id('weather-tip').textContent = tips.join(' ');
  id('weather-tip').hidden = !tips.length;
  card.hidden = false;
}

// Relative time survives changes of time zone and sleep. No permission or push service needed.
export function attachTimer({ t, get, put, prefix, signal }) {
  if (!t.personalTimer) return;
  const field = document.getElementById('timer-minutes'),
    out = document.getElementById('timer-left');
  const clear = document.getElementById('timer-clear');
  let end, handle;
  function draw() {
    clearTimeout(handle);
    clear.hidden = !Number.isSafeInteger(end) || end <= 0;
    if (clear.hidden) {
      out.textContent = '';
      return;
    }
    const seconds = Math.ceil((end - Date.now()) / 1000);
    if (seconds <= 0) {
      out.textContent = '時間到了，請查看你的行程。';
      return;
    }
    const until = new Date(end).toLocaleString('zh-TW', {
      timeZone: t.zone,
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    out.textContent = '還有 ' + Math.ceil(seconds / 60) + ' 分鐘 · ' + t.localTime + ' ' + until + ' 結束';
    handle = setTimeout(draw, Math.min(30000, seconds * 1000));
  }
  function load() {
    end = get('timer', null);
    draw();
  }
  document.getElementById('trip-timer').onsubmit = (e) => {
    e.preventDefault();
    const min = field.valueAsNumber;
    if (Number.isInteger(min) && min >= 1 && min <= 1440 && put('timer', Date.now() + min * 60000)) load();
  };
  clear.onclick = () => {
    if (put('timer', null)) load();
  };
  addEventListener(
    'storage',
    (e) => {
      if (e.key === prefix + 'timer' || !e.key) load();
    },
    { signal }
  );
  document.addEventListener('visibilitychange', load, { signal });
  signal.addEventListener('abort', () => clearTimeout(handle), { once: true });
  load();
}
