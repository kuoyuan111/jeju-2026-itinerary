// Backups contain personal information. Only the explicit, typed keys of this trip may be written.
export function personalData(trip, engine, prefix, storage) {
  const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const exact = (x, keys) =>
    record(x) && Object.keys(x).length === keys.length && keys.every((k) => Object.hasOwn(x, k));
  const short = (x) => typeof x === 'string' && x.length <= 250;
  const amount = (x) =>
    typeof x === 'string' &&
    (x === '' ||
      (/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(x) && Number(x) >= 0 && Number(x) <= 9999999999));
  const bool = (x) => typeof x === 'boolean';
  const stars = new Set();
  const unique = (xs, allowed) =>
    Array.isArray(xs) && new Set(xs).size === xs.length && xs.every((x) => allowed.has(x));
  const rules = new Map();
  const add = (k, initial, accept) => rules.set(k, { initial, accept });
  const checks = (items, id) =>
    items?.forEach((item, i) => add('check:' + id + '-' + i + ':' + item, false, bool));
  const bookingKeys = ['lodging', 'transport', 'activity'];
  add(
    'bookings',
    Object.fromEntries(bookingKeys.map((k) => [k, ''])),
    (v) => exact(v, bookingKeys) && Object.values(v).every(short)
  );
  add(
    'ledger',
    [],
    (xs) =>
      Array.isArray(xs) &&
      xs.length <= 20000 &&
      xs.every((x) => exact(x, ['item', 'amount', 'day', 'pay']) && engine.validExpense(x, trip.days))
  );
  add('packing', [], engine.validPacking);
  add('stars', [], (xs) => unique(xs, stars));
  add('rate', String(trip.referenceRate || ''), amount);
  if (trip.secondaryCurrency) add('secondary-rate', String(trip.secondaryRate || ''), amount);
  add('wallet', '', amount);
  add('alarm', '', (x) => ['', '15', '30', '60'].includes(x));
  checks(trip.reminders, 'prep');
  for (const day of engine.schedule(trip).days) {
    add('limit:' + day.id, '', amount);
    add('note:' + day.id, '', (x) => typeof x === 'string' && x.length <= 2000);
    for (const v of [{ ...day, id: 'regular' }, ...(day.alternatives || [])]) {
      checks(v.kit, day.id);
      for (const s of v.stops) stars.add(day.id + ':' + s.id);
      const timed = v.stops.map((s) => engine.timing(day, s, trip.zone)).filter(Boolean);
      if (!timed.length) continue;
      const signature = engine.clockSignature(day, timed);
      add(
        'clock:' + day.id + ':' + v.id,
        null,
        (x) =>
          x === null ||
          (exact(x, ['signature', 'actual']) &&
            x.signature === signature &&
            engine.validateActual(timed, x.actual, day.lead))
      );
    }
  }
  const allowed = (diary) => Array.from(rules.keys()).filter((k) => diary || !k.startsWith('note:'));
  function verify(data) {
    if (
      !exact(data, ['v', 'tripId', 'start', 'diary', 'values']) ||
      data.v !== 1 ||
      data.tripId !== trip.id ||
      data.start !== trip.start ||
      !bool(data.diary) ||
      !exact(data.values, allowed(data.diary).filter((k) => k !== 'packing' || Object.hasOwn(data.values ?? {}, k)))
    )
      throw Error('備份的旅程、日期或格式不符');
    for (const [k, val] of Object.entries(data.values)) {
      if (!rules.get(k).accept(val)) throw Error('備份內容不符，未覆蓋資料');
    }
    return data;
  }
  function snapshot(diary) {
    const entries = allowed(diary).map((k) => {
      const value = (storage ?? localStorage).getItem(prefix + k);
      return [k, value === null ? rules.get(k).initial : JSON.parse(value)];
    });
    return verify({ v: 1, tripId: trip.id, start: trip.start, diary, values: Object.fromEntries(entries) });
  }
  function encode(data) {
    const text = JSON.stringify(verify(data));
    let chars = '';
    for (const b of new TextEncoder().encode(text)) chars += String.fromCharCode(b);
    if (chars.length > 3 * 1024 * 1024) throw Error('資料超出大小限制');
    return btoa(chars);
  }
  function decode(code) {
    if (typeof code !== 'string' || code.length > 4 * 1024 * 1024) throw Error('請檢查檔案大小');
    const bytes = Uint8Array.from(atob(code.trim()), (x) => x.charCodeAt(0));
    return verify(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  }
  function restore(data) {
    const store = storage ?? localStorage;
    const entries = Object.entries(verify(data).values).map(([k, v]) => [
      prefix + k,
      JSON.stringify(v),
      store.getItem(prefix + k),
    ]);
    const written = [];
    try {
      for (const [key, text, previous] of entries) {
        if (previous === text) continue;
        store.setItem(key, text);
        written.push([key, text, previous]);
        if (store.getItem(key) !== text) throw Error('重新讀取失敗');
      }
    } catch (error) {
      for (const [key, text, previous] of written.reverse()) {
        if (store.getItem(key) !== text) continue;
        if (previous === null) store.removeItem(key);
        else store.setItem(key, previous);
      }
      throw error;
    }
  }
  return { verify, snapshot, restore, encode, decode };
}

export function attachPersonalData({ t, engine, get, put, prefix, saveFile, copy, signal }) {
  const id = (k) => document.getElementById(k);
  const box = id('bookings'),
    status = id('backup-message'),
    file = id('backup-file'),
    text = id('backup-code');
  packingList(engine, prefix + 'packing', box, signal);
  const inputs = Array.from(box.querySelectorAll('[data-booking]'));
  bookingFields(inputs, prefix + 'bookings', 'booking', status, signal);
  // Do not pay the cost of checking every alternative until the backup feature is used.
  let api;
  const tools = () => (api ??= personalData(t, engine, prefix));
  for (const b of box.querySelectorAll('[data-backup]'))
    b.onclick = () => {
      if (inputs.some((el) => el.hasAttribute('data-conflict'))) {
        status.textContent = '請先處理另一分頁的備忘變更。';
        return;
      }
      if (!confirm('備份含訂位與個人紀錄，沒有加密。請勿公開或提供給 AI。確定繼續？')) return;
      try {
        const code = tools().encode(tools().snapshot(id('include-diary').checked));
        if (b.dataset.backup === 'copy') copy(code, status);
        else saveFile(new Blob([code], { type: 'text/plain' }), t.id + '-private.txt');
      } catch {
        status.textContent = '無法產生備份，請先檢查本機資料或儲存空間。';
      }
    };
  file.onchange = () => {
    text.value = '';
  };
  text.oninput = () => {
    file.value = '';
  };
  id('restore-file').onclick = async () => {
    const chosen = file.files[0];
    let data;
    try {
      if (chosen?.size > 4 * 1024 * 1024) throw Error();
      data = tools().decode(chosen ? await chosen.text() : text.value);
    } catch {
      status.textContent = '旅程或格式不符，未覆蓋本機資料。';
      return;
    }
    if (signal.aborted || chosen !== file.files[0]) return;
    const v = data.values;
    const message =
      t.destination +
      ' ' +
      t.start +
      '，將取代訂位、記帳 ' +
      v.ledger.length +
      ' 筆、收藏 ' +
      v.stars.length +
      ' 筆、匯率、預算、勾選、提醒與實際時間。' +
      (v.packing ? '將取代打包清單 ' + v.packing.length + ' 項。' : '保留打包清單。') +
      (data.diary ? '將覆蓋日記。' : '保留目前日記。');
    if (!confirm(message + '\n確定匯入並重新開啟行程？')) return;
    try {
      tools().restore(data);
    } catch {
      status.textContent = '儲存失敗，請保留備份並檢查儲存空間。';
      return;
    }
    file.value = text.value = '';
    location.reload();
  };
}
