// Shared by the local file and GitHub Pages. No module loader is needed for file://.
globalThis.Jeju = (function () {
  'use strict';

  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const text = value => typeof value === 'string';
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const list = (value, test) => Array.isArray(value) && value.every(test);
  const image = value => text(value) && /^(?:assets\/[\w.-]+|data:image\/(?:jpeg|png|webp);base64,[\w+/=]+)$/i.test(value);
  const flight = leg => record(leg) && text(leg.label) && text(leg.time);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dayMs = 86400000;

  function validField(key, value) {
    if (['title', 'subtitle', 'closing'].includes(key)) return text(value);
    if (key === 'startDate') return text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && !!parseDate(value);
    if (key === 'flight') return record(value) && flight(value.depart) && flight(value.return);
    if (['tips', 'tax-refund', 'ventimo', 'highlights'].includes(key)) return list(value, text);
    if (key === 'food') return list(value, v => record(v) && text(v.name) && image(v.img));
    if (key === 'restaurants') {
      return list(value, v => record(v) && Number.isSafeInteger(v.id) && Number.isInteger(v.day) &&
        v.day >= 1 && v.day <= 8 && text(v.name) && (!v.memo || text(v.memo)) &&
        text(v.time) && clock.test(v.time)) && new Set(value.map(v => v.id)).size === value.length;
    }
    return /^day[1-8]$/.test(key) && record(value) && text(value.title) && text(value.date) &&
      (!value.drive || text(value.drive)) && (!value.photo || image(value.photo)) &&
      list(value.tags ?? [], t => record(t) && text(t.text) && (!t.type || text(t.type))) &&
      list(value.slots ?? [], s => record(s) && text(s.label) && list(s.items, text));
  }

  function validate(data) {
    if (!record(data)) throw new Error('需要 JSON 行程物件');
    for (const [key, value] of Object.entries(data)) {
      if (!validField(key, value)) throw new Error('無法辨識行程欄位或格式有誤：' + key);
    }
    return data;
  }

  // Save the published baseline and unsynced fields together in one atomic write.
  // Never advance the baseline of a dirty field until its edit is acknowledged.
  function refresh(state, remote) {
    const base = { ...remote };
    const draft = { ...state.draft };
    for (const [key, value] of Object.entries(draft)) {
      if (same(value, remote[key])) delete draft[key];
      else if (key in state.base) base[key] = state.base[key];
      else delete base[key];
    }
    return { version: 2, base, draft, pending: false };
  }

  function merge(state, remote) {
    const result = { ...remote };
    const conflicts = [];
    for (const [key, value] of Object.entries(state.draft)) {
      if (!same(remote[key], state.base[key]) && !same(remote[key], value)) conflicts.push(key);
      result[key] = value;
    }
    return { result, conflicts };
  }

  function parseDate(input, year) {
    const parts = /^(\d{4}[-/])?(\d{1,2})[-/](\d{1,2})(?!\d)/.exec(input?.trim());
    if (!parts) return null;
    const y = parts[1] ? Number(parts[1].slice(0, 4)) : year;
    const m = Number(parts[2]), d = Number(parts[3]);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    return date;
  }

  function tripStart(edits, defaults) {
    const fallback = parseDate(defaults.subtitle);
    return parseDate(edits.startDate) || parseDate(edits.subtitle, fallback.getUTCFullYear()) ||
      parseDate(edits.day1?.date, fallback.getUTCFullYear()) ||
      parseDate(edits.flight?.depart.time, fallback.getUTCFullYear()) || fallback;
  }

  function dateAt(start, day) {
    return new Date(start.getTime() + (day - 1) * dayMs);
  }

  function dayLabel(date) {
    return (date.getUTCMonth() + 1) + '/' + date.getUTCDate() + '（' + '日一二三四五六'[date.getUTCDay()] + '）';
  }

  // Dates above represent calendar days only. Use explicit UTC offsets for instants.
  function atTime(date, time, offset = 9) {
    const [hour, minute] = time.split(':').map(Number);
    return date.getTime() + ((hour - offset) * 60 + minute) * 60000;
  }

  function calendar(bookings, dateForDay) {
    const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const escape = value => value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, '\\$&');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Owen Family//Jeju itinerary//ZH'];
    for (const booking of bookings) {
      const start = atTime(dateForDay(booking.day), booking.time);
      lines.push('BEGIN:VEVENT', 'UID:jeju-' + booking.id + '-' + stamp(start) + '@itinerary.local',
        'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(start),
        'SUMMARY:' + escape(booking.name), 'DESCRIPTION:' + escape(booking.memo || ''));
      for (const trigger of ['-PT2H', '-PT30M']) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + trigger,
          'DESCRIPTION:' + escape(booking.name), 'END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    // RFC 5545 folds by UTF-8 octet count, without splitting a code point.
    const encoder = new TextEncoder();
    return lines.map(line => {
      let bytes = 0, folded = '';
      for (const ch of line) {
        const n = encoder.encode(ch).length;
        if (bytes + n > 75) { folded += '\r\n '; bytes = 1; }
        folded += ch;
        bytes += n;
      }
      return folded;
    }).join('\r\n') + '\r\n';
  }

  return { clock, same, validate, refresh, merge, dayMs, parseDate, tripStart, dateAt, dayLabel, atTime, calendar };
})();
