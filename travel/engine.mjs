// This module is shared by the HTML compiler, offline browser runtimes and unit tests.
// Keep the factory free of imports so the browser does not need a module server.
export function journeyEngine() {
  function schedule(trip, requested) {
    const plans = trip.plans || [{ id: 'regular', name: '原行程', choices: {} }];
    const plan = plans.find((p) => p.id === requested) || plans[0];
    const days = trip.days.map((d, i) => {
      const alt = d.alternatives?.find((a) => a.id === plan.choices[d.id]);
      const date = new Date(Date.parse(trip.start) + i * 86400000).toISOString().slice(0, 10);
      return {
        ...d,
        ...alt,
        id: d.id,
        date,
        variant: alt?.id || 'regular',
        hotel: alt?.hotel || d.hotel || trip.hotel,
      };
    });
    return { plan, days };
  }
  const clocks = new Map();
  function localTime(zone, at = Date.now()) {
    let clock = clocks.get(zone);
    if (!clock) {
      clock = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      clocks.set(zone, clock);
    }
    const p = Object.fromEntries(clock.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
    return {
      iso: p.year + '-' + p.month + '-' + p.day,
      y: +p.year,
      mo: +p.month,
      d: +p.day,
      h: +p.hour,
      min: +p.minute,
    };
  }
  function localDateTable(trip) {
    const days = schedule(trip).days;
    const ids = {},
      labels = {},
      names = {};
    for (const [i, d] of days.entries()) {
      const date = new Date(d.date + 'T00:00Z'),
        label = date.getUTCMonth() + 1 + '/' + date.getUTCDate();
      const id = 'd' + (i + 1);
      ids[d.date] = id;
      labels[id] = label;
      names[id] = 'Day ' + (i + 1) + '（' + label + ' 週' + '日一二三四五六'[date.getUTCDay()] + '）';
    }
    return { ids, labels, names };
  }
  // Search public itinerary fields only. Never index a personal note or booking.
  function stopQuery(raw, places) {
    const norm = (s) => s.normalize('NFKC').toLowerCase();
    const terms = norm(raw)
      .replace(/第\s*(\d+)\s*天/g, ' d$1 ')
      .replace(/\bday\s*(\d+)/g, 'd$1 ')
      .trim().split(/\s+/).filter(Boolean);
    return (d, n, s, time = '', details = false) => {
      const place = places[s.place];
      const fields = [
        s.name, s.slot, s.at, s.end, time, s.timeLabel, s.calendar?.title, s.calendar?.location,
        place?.name, place?.local, place?.en, place?.address, place?.query,
        // The transfer and its destination can share a map query. A ride is still
        // searchable by its own title, clock and calendar, not the next stop's pin.
        s.journey ? null : s.query,
        ...(details ? [s.note, d.title] : []),
      ].filter(Boolean).map((v) => norm(v).replace(/\s+/g, ''));
      return terms.length > 0 && terms.every((part) => {
        const day = /^d(\d+)$/.exec(part);
        if (day) return +day[1] === n;
        const date = /^(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})$/.exec(part);
        if (date) return (!date[1] || date[1] === d.date.slice(0, 4)) &&
          +date[2] === +d.date.slice(5, 7) && +date[3] === +d.date.slice(8);
        return fields.some((v) => v.includes(part));
      });
    };
  }
  const minutesOf = (value) =>
    value === '' ? null : Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const clockText = (m) => {
    const wall = ((m % 1440) + 1440) % 1440;
    return String(Math.floor(wall / 60)).padStart(2, '0') + ':' + String(wall % 60).padStart(2, '0');
  };
  function projectTimes(rows, actual, lead = 0) {
    // Index 0 is reserved for a departure before the first timed stop.
    let shift = actual[0] == null ? 0 : actual[0] - rows[0].from + lead;
    let previous = null,
      observed = actual[0] ?? 0;
    return rows.map((row) => {
      const { from, to, slot, until, firstBus, inKey, outKey } = row;
      const arrive = actual[inKey],
        leave = actual[outKey];
      const localStart = clockText(from + (row.startOffset || 0));
      const localEnd = clockText(to + (row.endOffset || 0));
      const proposed = from + shift;
      const start = arrive ?? (slot ? from : firstBus ? Math.max(from, proposed) : proposed);
      // Actual departures can delay a flight. A real start after a booked slot
      // has finished cannot be paired with that slot's now-past end.
      const lateStart = slot && arrive != null && (row.journey || arrive >= to);
      const end = leave ?? ((slot || until) && !lateStart ? to : start + (to - from));
      let warning = '',
        hint = '';
      if (slot) {
        hint = slot + '原訂 ' + localStart;
        const ready = arrive ?? (previous == null ? from : previous + (row.approach || 0));
        if (ready > from)
          warning =
            slot +
            ' ' +
            localStart +
            '，' +
            (arrive == null ? '預計' : '實際') +
            '晚 ' +
            (ready - from) +
            ' 分鐘。' +
            (slot === '班機' ? '請核對航班動態。' : '請確認入場時間。');
        if (lateStart && leave == null && arrive > from) warning += '結束時間暫按原時長推算。';
      } else if (until) {
        hint = localEnd + ' ' + until;
        if (start >= to || end > to)
          warning = '預計時間已碰上 ' + localEnd + ' ' + until + '，請立即確認安排。';
        else if (until === '起飛' && to - start < 120)
          warning = '距 ' + localEnd + ' 起飛僅剩 ' + (to - start) + ' 分鐘，請確認報到截止時間。';
        else if (until === '開演' && to - start < 30)
          warning = '距 ' + localEnd + ' 開演僅剩 ' + (to - start) + ' 分鐘，請預留驗票和入座時間。';
      } else if (firstBus && proposed < from && arrive == null) {
        hint = '最早搭 ' + localStart + ' 首班車';
      } else if (firstBus && start > from) {
        hint = '已過首班時間，下一班以現場為準';
      }
      if (leave == null && row.availability) {
        const { open, lastEntry, message } = row.availability;
        const arrival = start + (row.startOffset || 0), departure = end + (row.endOffset || 0);
        if (
          (lastEntry && arrival > minutesOf(lastEntry)) ||
          !open.some(([a, b]) => arrival >= minutesOf(a) && departure <= minutesOf(b))
        )
          warning = message;
      }
      if (row.by && Math.max(previous ?? 0, arrive ?? start) > from)
        warning = '已超過 ' + localStart + ' 的預定期限，請核對後續安排。';
      // Actual times are validated in save(). Arriving before a forecast is not a conflict.
      if (!hint && arrive != null && previous != null && previous > arrive)
        hint = '前一站結束時間為預估，後續以本站實際時間為準';
      if (!warning && end < start) warning = '紀錄早於原本推算，請補記這站的開始時間。';
      // A new actual time replaces the previous offset. A fixed end absorbs it.
      observed = leave ?? arrive ?? observed;
      previous = Math.max(end, observed);
      shift = previous - to;
      return { start, end, arrive, leave, hint, warning };
    });
  }

  // Resolve a wall clock against the destination, even when the phone uses a different zone.
  function instant(date, clock, zone) {
    const expected = Date.parse(date + 'T' + clock + ':00Z');
    let guess = expected;
    for (let i = 0; i < 4; i++) {
      const seen = localTime(zone, guess);
      const delta = expected - (Date.parse(seen.iso) + (seen.h * 60 + seen.min) * 60000);
      if (!delta) return guess;
      guess += delta;
    }
    throw Error('此時區沒有這個當地時刻 ' + date + ' ' + clock);
  }
  function timing(d, s, zone) {
    if (s.slot) return null;
    const origin = instant(d.date, '00:00', zone);
    const at = s.flight ? Date.parse(s.flight.start) : instant(d.date, s.at, s.zone || zone);
    const end = s.flight ? Date.parse(s.flight.end) : s.end ? instant(d.date, s.end, s.zone || zone) : at;
    const from = (at - origin) / 60000,
      to = (end - origin) / 60000;
    const startOffset = minutesOf(s.flight ? s.flight.start.slice(11, 16) : s.at) - from;
    const endOffset = s.flight
      ? minutesOf(s.flight.end.slice(11, 16)) +
        ((Date.parse(s.flight.end.slice(0, 10)) - Date.parse(d.date)) / 86400000) * 1440 -
        to
      : s.end
        ? minutesOf(s.end) - to
        : startOffset;
    return {
      from,
      to,
      startOffset,
      endOffset,
      origin,
      slot: s.flight ? '班機' : s.fixed,
      until: s.until,
      by: s.by,
      inKey: s.id + ':start',
      outKey: s.id + ':end',
      journey: !!s.flight || s.journey,
      firstBus: s.firstBus,
      approach: s.approach || 0,
      availability: s.availability,
    };
  }
  function clockSignature(day, rows) {
    return JSON.stringify([
      day.date,
      rows.map((r) => [r.inKey, r.from, r.to]),
      ...(day.lead ? [day.lead] : []),
    ]);
  }
  function validateActual(rows, actual, lead = 0) {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)) return false;
    const keys = rows.flatMap((r) => [r.inKey, r.outKey]);
    if (lead && rows.length) keys.unshift('0');
    let previous = -Infinity;
    for (const k of keys) {
      if (!Object.hasOwn(actual, k)) continue;
      const minute = actual[k];
      if (!Number.isInteger(minute) || minute < previous || minute < -1440 || minute > 4320) return false;
      previous = minute;
    }
    return Object.keys(actual).every((k) => keys.includes(k));
  }
  function activeStop(rows, minute) {
    // A confirmed arrival supersedes overlapping forecasts from earlier stops.
    let first = 0;
    for (const [i, row] of rows.entries()) {
      if (row.leave != null && row.leave <= minute) first = i + 1;
      else if (row.arrive != null && row.arrive <= minute) first = i;
    }
    for (let index = first; index < rows.length; index++) {
      const { start, end } = rows[index];
      if (minute < start) return { index, state: 'next', minutes: start - minute };
      if (minute < end || (start === end && minute === start)) return { index, state: 'now', minutes: 0 };
    }
    return null;
  }
  function delayOptions(rows, minutes) {
    if (minutes < 30) return [];
    return rows
      .filter((row) => row.tip && !row.slot && !row.until && !row.journey && !row.by)
      .slice(0, minutes >= 60 ? 2 : 1);
  }
  function sumRanges(ranges) {
    return ranges
      .reduce((sum, pair) => pair.map((n, i) => sum[i] + Math.round(n * 100)), [0, 0])
      .map((n) => n / 100);
  }
  // homeRate is the number of home units per local unit. secondaryRate is local per secondary.
  function convert(t, amount, from, homeRate, secondaryRate) {
    const valid = (n) => Number.isFinite(n) && n > 0;
    const home = t.currency === t.homeCurrency ? 1 : Number(homeRate),
      other = Number(secondaryRate);
    if (!Number.isFinite(amount) || amount < 0) return {};
    let local;
    if (from === t.currency) local = amount;
    else if (from === t.homeCurrency && valid(home)) local = amount / home;
    else if (t.secondaryCurrency && from === t.secondaryCurrency && valid(other)) local = amount * other;
    if (!Number.isFinite(local)) return {};
    const result = { [t.currency]: local };
    if (valid(home) && Number.isFinite(local * home)) result[t.homeCurrency] = local * home;
    if (t.secondaryCurrency && valid(other) && Number.isFinite(local / other))
      result[t.secondaryCurrency] = local / other;
    return result;
  }
  function estimate(trip, day) {
    const fares = day.stops.flatMap((s) => (s.taxi ? [s.taxi] : []));
    const taxi = sumRanges(fares),
      items = [],
      seen = new Set();
    const add = (c) =>
      items.push([c.label, c.amount.map((x) => Math.round(x * 100 * (c.quantity ?? 1)) / 100)]);
    if (fares.length) items.push(['計程車 × ' + fares.length + ' 趟', taxi]);
    for (const s of day.stops) {
      if (s.place && !seen.has(s.place)) {
        for (const fee of trip.places[s.place].fees || []) add(fee);
        seen.add(s.place);
      }
      for (const cost of s.costs || []) add(cost);
    }
    for (const cost of day.costs || []) add(cost);
    return { taxi, items, total: sumRanges(items.map(([, pair]) => pair)) };
  }
  // Keep all remainder units. Co-travellers never need to round up the whole bill.
  function splitCost(currency, amount, people) {
    if (!Number.isInteger(people) || people < 2 || people > 99 || !Number.isFinite(amount) || amount <= 0)
      return null;
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    const scale = digits === 0 && Number.isInteger(amount) ? 1 : 100;
    const units = Math.round(amount * scale);
    if (!Number.isSafeInteger(units) || !units) return null;
    const each = Math.floor(units / people), extra = units % people;
    return [[people - extra, each / scale], [extra, (each + 1) / scale]].filter(([n]) => n);
  }
  function csv(rows) {
    function cell(value) {
      const text = String(value);
      const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" + text : text;
      return '"' + safe.replaceAll('"', '""') + '"';
    }
    return '\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
  }
  function validPacking(items) {
    return Array.isArray(items) && items.length <= 500 &&
      items.every((x) => x && Object.keys(x).length === 2 &&
        typeof x.text === 'string' && x.text.length <= 80 && x.text.trim() &&
        typeof x.done === 'boolean') && new Set(items.map((x) => x.text)).size === items.length;
  }
  function validExpense(x, days) {
    return (
      !!x &&
      days.some((d) => d.id === x.day) &&
      typeof x.item === 'string' &&
      !!x.item.trim() &&
      x.item.length <= 45 &&
      Number.isFinite(x.amount) &&
      x.amount > 0 &&
      x.amount <= 9999999999 &&
      ['現金', '刷卡'].includes(x.pay)
    );
  }
  function agenda(day) {
    return [...day.stops, ...(day.events || [])].filter((s) =>
      (s.at || s.flight) && !s.by && !s.optional && !s.slot);
  }
  function calendar(t, planId, extraAlarm, flightsOnly = false, dayId = null) {
    const utc = (date) => new Date(date).toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z');
    const esc = (v) =>
      String(v)
        .replace(/([\\;,])/g, '\\$1')
        .replace(/\r?\n/g, '\\n');
    const { days, plan } = schedule(t, planId);
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Family Travel//Journey Guide//ZH-TW',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc(t.title + ' · ' + plan.name),
    ];
    const stamp = utc(Date.now()),
      ids = new Set();
    for (const day of days) {
      if (dayId !== null && day.id !== dayId) continue;
      const entries = dayId === null ? [...day.stops, ...(day.events || [])] : agenda(day);
      for (const s of entries) {
        if (!s.flight && (flightsOnly || (dayId === null && !s.calendar && !day.events?.includes(s)))) continue;
        const meta = s.calendar || {};
        const fallback = dayId !== null && !s.flight && !s.calendar && !day.events?.includes(s)
          ? 'stop.' + day.id + '.' + s.id : day.id + '-' + s.id;
        const uid = (meta.uid || fallback) + '-' + plan.id + '@' + t.id;
        if (ids.has(uid)) throw Error('重複行事曆事件 ' + uid);
        ids.add(uid);
        const start = s.flight ? Date.parse(s.flight.start) : instant(day.date, s.at, s.zone || t.zone);
        const end = s.flight
          ? Date.parse(s.flight.end)
          : s.end
            ? instant(day.date, s.end, s.zone || t.zone)
            : null;
        lines.push('BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp, 'DTSTART:' + utc(start));
        if (end != null) lines.push('DTEND:' + utc(end));
        const name = esc(meta.title || s.name);
        lines.push('SUMMARY:' + name);
        const location = meta.location || t.places[s.place]?.local;
        if (location) lines.push('LOCATION:' + esc(location));
        if (meta.note) lines.push('DESCRIPTION:' + esc(meta.note));
        const alarms = new Set(meta.alarms || []);
        if ([15, 30, 60].includes(Number(extraAlarm))) alarms.add(Number(extraAlarm));
        for (const m of alarms)
          lines.push(
            'BEGIN:VALARM',
            'TRIGGER:-PT' + m + 'M',
            'ACTION:DISPLAY',
            'DESCRIPTION:' + name,
            'END:VALARM'
          );
        lines.push('END:VEVENT');
      }
    }
    lines.push('END:VCALENDAR');
    const enc = new TextEncoder();
    return (
      lines
        .map((line) => {
          let out = '',
            n = 0;
          for (const ch of line) {
            const bytes = enc.encode(ch).length;
            if (n + bytes > 75) {
              out += '\r\n ';
              n = 1;
            }
            out += ch;
            n += bytes;
          }
          return out;
        })
        .join('\r\n') + '\r\n'
    );
  }
  return {
    convert,
    clockSignature,
    agenda,
    calendar,
    csv,
    splitCost,
    validExpense,
    validPacking,
    estimate,
    sumRanges,
    activeStop,
    delayOptions,
    schedule,
    stopQuery,
    localTime,
    localDateTable,
    minutesOf,
    clockText,
    projectTimes,
    instant,
    timing,
    validateActual,
  };
}
