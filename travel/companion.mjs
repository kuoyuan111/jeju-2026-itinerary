import { packingList } from './packing.mjs';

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

export function destinationTools(trip, key, overridePlace) {
  const card = document.getElementById('taxiCard');
  const place = overridePlace || trip.places[key];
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
  const image = document.createElement('button');
  image.type = 'button';
  image.textContent = '存地名圖';
  image.onclick = async () => {
    image.disabled = true;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      const ctx = canvas.getContext('2d');
      const lines = [];
      let y = 192;
      function block(value, size, color) {
        if (!value) return;
        const font = '700 ' + size + 'px system-ui, "Microsoft JhengHei", sans-serif';
        ctx.font = font;
        let part = '';
        const push = () => {
          lines.push({ value: part, font, y, color });
          part = '';
          y += Math.ceil(size * 1.36);
        };
        const balance = ctx.measureText(value).width > 942;
        for (const c of value) {
          if (part && ctx.measureText(part + c).width > 942) push();
          part += c;
          if (balance && c === '，' && ctx.measureText(part).width > 370) push();
        }
        if (part) push();
        y += 28;
      }
      block(place.local, 92, '#0e3941');
      if (!place.local.includes(place.name)) block(place.name, 54, '#116957');
      block(place.address, 49, '#163942');
      block(place.en, 40, '#486268');
      block(place.caution, 48, '#94381b');
      if (y > 15000) throw Error('Oversize card');
      canvas.height = y + 54;
      ctx.fillStyle = '#fffdf6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#103e47';
      ctx.fillRect(0, 0, 1080, 126);
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffda94';
      ctx.font = '700 42px system-ui, sans-serif';
      ctx.fillText(trip.code + '   /   ' + trip.destination, 64, 39, 950);
      for (const line of lines) {
        ctx.font = line.font;
        ctx.fillStyle = line.color;
        ctx.fillText(line.value, 64, line.y);
      }
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('Missing PNG');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = trip.id + '-' + key + '.png';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      status.textContent = '已產生地名圖，可從下載項目開啟。';
    } catch {
      status.textContent = '無法產生圖片，可直接截圖或複製地點。';
    } finally {
      image.disabled = false;
    }
  };
  group.append(share, image, map, status);
  card.querySelector('.destination-tools')?.remove();
  card.querySelector('.taxi-foot').before(group);
  card.scrollTop = 0;
}

export function dailyCalendar(engine, trip, plan, index) {
  document.getElementById('daily-calendar')?.remove();
  const day = engine.schedule(trip, plan).days[index];
  const count = engine.agenda(day).length;
  if (!count) return;
  const box = document.createElement('div');
  box.id = 'daily-calendar';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '下載 Day ' + (index + 1) + ' 行事曆 · ' + count + ' 項';
  button.onclick = () => {
    const contents = engine.calendar(trip, plan, '', false, day.id);
    const file = document.createElement('a');
    file.href = URL.createObjectURL(new Blob([contents], { type: 'text/calendar;charset=utf-8' }));
    file.download = trip.id + '-' + plan + '-' + day.date + '.ics';
    document.body.append(file);
    file.click();
    file.remove();
    setTimeout(() => URL.revokeObjectURL(file.href), 30000);
  };
  const note = document.createElement('small');
  note.textContent = '只匯出有明確開始時間的原訂行程，保留原提醒，略過備選及私人紀錄。';
  box.append(button, note);
  document.getElementById('quick-share').after(box);
}

export function receiptFilter(anchor, draw) {
  const box = document.createElement('details');
  box.className = 'receipt-filter';
  box.innerHTML = `<summary>篩選交易</summary>
    <div><input type="search" placeholder="搜尋花費項目" aria-label="搜尋花費項目" autocomplete="off">
    <select aria-label="依付款方式篩選"><option value="">所有付款</option><option>現金</option><option>刷卡</option></select>
    <button type="button">重設</button></div>`;
  anchor.before(box);
  const field = box.querySelector('input'), pay = box.querySelector('select');
  const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const active = () => !!(field.value.trim() || pay.value);
  const matches = (it) => {
    const method = ({ cash: '現金', card: '刷卡' })[it.pay] || it.pay;
    return (!pay.value || pay.value === method) && normalize(it.item).includes(normalize(field.value));
  };
  function update(count, total) {
    box.hidden = !total && !active();
    box.querySelector('summary').textContent = active()
      ? '已篩選' + (pay.value ? ' · ' + pay.value : '') + ' · ' + count + ' / ' + total + ' 筆'
      : '篩選付款方式或項目';
  }
  function reset() {
    field.value = pay.value = '';
  }
  field.oninput = pay.onchange = draw;
  box.querySelector('button').onclick = () => { reset(); draw(); field.focus(); };
  return { active, matches, update, reset };
}

export function billSplit(anchor, engine, currency) {
  const box = document.createElement('details');
  box.className = 'bill-split';
  box.innerHTML = `<summary>均分所列花費</summary><div>
    <label>人數 <input type="number" value="2" min="2" max="99" step="1" inputmode="numeric"></label>
    <button type="button">複製分帳</button></div><p role="status"></p><small></small>`;
  anchor.after(box);
  const input = box.querySelector('input'), copy = box.querySelector('button');
  const report = box.querySelector('p'), status = box.querySelector('small');
  const money = (n) => currency + ' ' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  let total = 0;
  function show() {
    const n = input.valueAsNumber;
    const shares = engine.splitCost(currency, total, n);
    box.hidden = !total;
    status.textContent = '';
    copy.disabled = !shares;
    report.textContent = shares
      ? money(total) + ' ÷ ' + n + ' 人\n' + shares.map(([count, value]) => count + ' 人各付 ' + money(value)).join('，')
      : '請輸入 2 到 99 的整數人數。';
  }
  input.oninput = show;
  copy.onclick = async () => {
    const value = report.textContent;
    try {
      await navigator.clipboard.writeText(value);
      if (value === report.textContent) status.textContent = '已複製金額與人數，未包含明細。';
    } catch { status.textContent = '請長按上方文字複製。'; }
  };
  return (amount) => { total = Math.round(amount * 100) / 100; show(); };
}

// A booking can be open in more than one tab. Merge only the edited field.
export function bookingFields(inputs, key, field, status, signal) {
  const keys = inputs.map((el) => el.dataset[field]);
  const last = new Map(), conflicts = new Map();
  function read() {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid bookings');
    return Object.fromEntries(keys.map((k) => [k, typeof data[k] === 'string' ? data[k] : '']));
  }
  function conflict(input) {
    if (input.hasAttribute('data-conflict')) return;
    input.toggleAttribute('data-conflict', true);
    const box = document.createElement('div');
    box.className = 'booking-conflict';
    box.setAttribute('role', 'alert');
    box.textContent = '另一分頁已修改這一欄。請選擇要保留的版本。';
    for (const keep of [false, true]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = keep ? '儲存我的版本' : '讀取最新版本';
      b.onclick = () => {
        if (keep) save(input, true);
        else refresh(input);
        input.focus();
      };
      box.append(b);
    }
    conflicts.set(input, box);
    input.closest('label').after(box);
  }
  function clean(input, value) {
    last.set(input, value);
    if (input.hasAttribute('data-conflict')) {
      conflicts.get(input)?.remove();
      conflicts.delete(input);
      input.removeAttribute('data-conflict');
    }
  }
  function refresh(force) {
    try {
      const data = read();
      for (const input of inputs) {
        const next = data[input.dataset[field]];
        if (force !== true && force !== input) {
          if (next === last.get(input)) continue;
          if (document.activeElement === input || input.value !== last.get(input)) {
            conflict(input);
            continue;
          }
        }
        input.value = next;
        clean(input, input.value);
      }
    } catch { status.textContent = '無法讀取本機備忘，請先保留原始資料。'; }
  }
  function save(input, force = false) {
    try {
      const data = read(), k = input.dataset[field];
      if (!force && data[k] !== last.get(input)) return conflict(input);
      data[k] = input.value;
      if (field === 'vault') for (const name of keys) if (!data[name]) delete data[name];
      if (Object.keys(data).length) localStorage.setItem(key, JSON.stringify(data));
      else localStorage.removeItem(key);
      clean(input, input.value);
      status.textContent = '已儲存於此裝置。';
    } catch { status.textContent = '儲存失敗，請先保留原始資料。'; }
  }
  for (const input of inputs) input.oninput = () => save(input);
  addEventListener('storage', (e) => {
    if (e.key === null || e.key === key) refresh();
  }, { signal });
  addEventListener('pageshow', () => refresh(), { signal });
  refresh(true);
  return () => refresh(true);
}

export function familyChecklist() {
  document.getElementById('quick-kit')?.remove();
  const kit = document.createElement('details');
  kit.id = 'quick-kit';
  kit.className = 'day-kit';
  kit.hidden = true;
  document.getElementById('quick-actions').after(kit);
  const summary = document.createElement('summary');
  let pairs = [];
  function refresh() {
    for (const [source, check] of pairs) check.checked = source.checked;
    const done = pairs.filter(([source]) => source.checked).length;
    summary.textContent = '出門前確認 · ' + done + ' / ' + pairs.length +
      (pairs.length === done ? '　已備妥' : '');
  }
  function show(panel) {
    const sources = [...panel.querySelectorAll('.day-kit input')].filter(
      (input) => !input.closest('.variant[hidden]'));
    kit.open = false;
    kit.hidden = !sources.length;
    kit.replaceChildren(summary);
    pairs = sources.map((source) => {
      const label = document.createElement('label'), check = document.createElement('input');
      check.type = 'checkbox';
      check.onchange = () => {
        source.checked = check.checked;
        source.dispatchEvent(new Event('change'));
        refresh();
      };
      label.append(check, source.parentElement.textContent);
      kit.append(label);
      return [source, check];
    });
    refresh();
  }
  return { show, refresh };
}

export function alternateStars(trip, engine, parent, saved, visible, identify) {
  const missing = new Set([...saved].filter((k) => !visible.has(k)));
  if (!missing.size) return 0;
  let found = 0;
  for (const plan of trip.plans || []) {
    const { days } = engine.schedule(trip, plan.id);
    for (const [index, d] of days.entries()) {
      for (const [j, s] of d.stops.entries()) {
        if (!missing.delete(identify(d, s))) continue;
        found++;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'other-favorite';
        button.textContent = '切換到「' + plan.name + '」 · Day ' + (index + 1) + ' · ' + s.name;
        button.onclick = () => {
          const panel = '#d' + (index + 1);
          const target = panel + (plan.id === 'regular' ? '' : '~' + plan.id);
          addEventListener('hashchange', () => requestAnimationFrame(() => {
            if (location.hash !== target) return;
            const rows = [...document.querySelectorAll(panel + ' .schedule .stop')];
            const selected = rows.filter((row) => !row.closest('.variant[hidden]'))[j];
            if (!selected) return;
            selected.tabIndex = -1;
            selected.focus({ preventScroll: true });
            selected.scrollIntoView({ block: 'center' });
          }), { once: true });
          location.hash = target;
        };
        parent.append(button);
      }
    }
  }
  return found;
}

// The date in progress is independent of the page being read.
export function markTravelDay(day, overnight) {
  for (const link of document.querySelectorAll('.nav .dates a[href^="#d"]')) {
    const current = day && link.hash.slice(1).split('~')[0] === day;
    if (!current && !link.hasAttribute('data-trip-day')) continue;
    if (current) {
      const label = overnight ? '接續' : '今天';
      link.dataset.tripDay = label;
      link.setAttribute('aria-description', overnight ? '跨日行程接續中' : '今天的行程');
    } else {
      delete link.dataset.tripDay;
      link.removeAttribute('aria-description');
    }
  }
}

export const companions = [markTravelDay, alternateStars, familyChecklist, offerPlans, destinationTools, dailyCalendar, receiptFilter, billSplit, bookingFields, packingList];
