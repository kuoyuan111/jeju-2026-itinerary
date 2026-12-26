import { journeyEngine } from './engine.mjs';
const engine = journeyEngine();

// Both the exported AI specification and the build-time checks use this small set of keywords.
const text = (maxLength = 180, extra = {}) => ({ type: 'string', minLength: 1, maxLength, ...extra });
const id = text(48, { pattern: '^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$' });
const file = text(110, { pattern: '^[A-Za-z0-9_-]+[.](png|jpg|jpeg|webp)$' });
const object = (properties, required) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const list = (items, minItems = 0, maxItems = 100) => ({ type: 'array', items, minItems, maxItems });
const ref = (name) => ({ $ref: '#/$defs/' + name });
const iso = text(25, {
  pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00[+-]([01][0-9]|2[0-3]):[0-5][0-9]$',
});
const numeric = (minimum, maximum) => ({ type: 'number', minimum, maximum });
const range = { type: 'array', minItems: 2, maxItems: 2, items: numeric(0, 1e9) };
const fees = list(
  object({ label: text(72), amount: range, quantity: { type: 'integer', minimum: 1, maximum: 250 } }, [
    'label',
    'amount',
  ])
);
const scene = { enum: ['city', 'mountain', 'island', 'generic'] };
const clock = text(5, { pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' });
const dateField = text(10, { pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' });
const evidence = list(
  object(
    {
      label: text(56),
      url: text(512, { pattern: '^https://' }),
      checked: dateField,
      until: dateField,
      scope: { enum: ['地名', '交通', '場次', '開放時間', '票價', '服務'] },
    },
    ['label', 'url', 'checked', 'scope']
  ),
  1,
  12
);
const currency = text(3, { pattern: '^[A-Z]{3}$' });
export const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: '家庭行程資料 v1',
  ...object(
    {
      schemaVersion: { const: 1 },
      id,
      destination: text(24),
      code: text(20, { pattern: '^[A-Z0-9 -]+$' }),
      title: text(40),
      subtitle: text(90),
      intro: text(100),
      travelMode: text(12),
      zone: text(64),
      localTime: text(20),
      currency,
      homeCurrency: currency,
      secondaryCurrency: currency,
      secondaryRate: numeric(0.00000001, 1e8),
      referenceRate: numeric(0.00000001, 1e8),
      start: dateField,
      nights: { type: 'integer', minimum: 0, maximum: 90 },
      cover: file,
      art: scene,
      homeArt: scene,
      hotel: id,
      plans: list(
        object(
          { id, name: text(50), choices: { type: 'object', propertyNames: id, additionalProperties: id } },
          ['id', 'name', 'choices']
        ),
        1,
        24
      ),
      map: { enum: ['naver', 'google'] },
      places: { type: 'object', propertyNames: id, additionalProperties: ref('place') },
      weather: object({ lat: numeric(-90, 90), lng: numeric(-180, 180), recent: { type: 'boolean' } }, [
        'lat',
        'lng',
      ]),
      personalTimer: { type: 'boolean' },
      gallery: list(
        object({ key: id, image: file, title: text(100), alt: text(360) }, ['key', 'image', 'title', 'alt']),
        0,
        250
      ),
      reminders: list(text(96)),
      rain: text(240),
      notes: list(object({ title: text(48), items: list(text(200), 1) }, ['title', 'items'])),
      foods: list(object({ name: text(48), image: file }, ['name'])),
      days: list(ref('day'), 1, 90),
    },
    [
      'schemaVersion',
      'id',
      'destination',
      'code',
      'title',
      'subtitle',
      'intro',
      'travelMode',
      'zone',
      'localTime',
      'currency',
      'homeCurrency',
      'start',
      'nights',
      'places',
      'days',
    ]
  ),
  $defs: {
    place: object(
      {
        fees,
        evidence,
        name: text(64),
        local: text(96),
        address: text(120),
        en: text(130),
        caution: text(180),
        lat: numeric(-90, 90),
        lng: numeric(-180, 180),
        query: text(120),
        search: text(120),
      },
      ['name', 'local']
    ),
    day: object(
      {
        id,
        scene,
        costs: fees,
        events: list(ref('stop')),
        startPlace: id,
        lead: { type: 'integer', minimum: 0, maximum: 720 },
        hotel: id,
        title: text(48),
        summary: text(120),
        image: file,
        kit: list(text(96)),
        drive: text(160),
        alternatives: list(
          object(
            {
              id,
              costs: fees,
              hotel: id,
              title: text(48),
              summary: text(120),
              kit: list(text(96)),
              drive: text(160),
              stops: list(ref('stop'), 1, 90),
            },
            ['id', 'stops']
          )
        ),
        stops: list(ref('stop'), 1, 90),
      },
      ['id', 'title', 'summary', 'stops']
    ),
    stop: {
      ...object(
        {
          id,
          pending: text(100),
          calendar: object(
            {
              uid: id,
              title: text(120),
              location: text(160),
              note: text(260),
              alarms: list({ type: 'integer', minimum: 1, maximum: 10080 }, 0, 12),
            },
            []
          ),
          costs: fees,
          name: text(80),
          at: clock,
          end: clock,
          tip: text(120),
          zone: text(64),
          availability: object({ open: list(list(clock, 2, 2), 1, 12), lastEntry: clock, message: text(160) }, [
            'open',
            'message',
          ]),
          number: text(8),
          style: { enum: ['rest', 'show'] },
          fixed: text(36),
          until: text(24),
          departure: { type: 'boolean' },
          journey: { type: 'boolean' },
          firstBus: { type: 'boolean' },
          approach: { type: 'integer', minimum: 0, maximum: 1440 },
          query: text(120),
          search: text(120),
          taxi: range,
          by: { type: 'boolean' },
          timeLabel: text(24),
          slot: text(12),
          place: id,
          optional: { type: 'boolean' },
          note: text(240),
          flight: ref('flight'),
        },
        ['id', 'name']
      ),
      oneOf: ['at', 'slot', 'flight'].map((k) => ({ required: [k] })),
      dependentRequired: { by: ['at'], timeLabel: ['at'], end: ['at'], fixed: ['at'], until: ['end'] },
    },
    flight: object({ start: iso, end: iso, from: text(36), to: text(36) }, ['start', 'end', 'from', 'to']),
  },
};
function check(x, rule, where) {
  const fail = (hint) => {
    throw Error(where + ' · ' + hint);
  };
  if (rule.$ref) return check(x, schema.$defs[rule.$ref.split('/').pop()], where);
  if (rule.const !== undefined && x !== rule.const) fail('格式版本不符');
  if (rule.enum && !rule.enum.includes(x)) fail('只能用 ' + rule.enum.join(' / '));
  if (rule.type === 'object') {
    if (!x || Array.isArray(x) || typeof x !== 'object') fail('需為物件');
    for (const key of rule.required || []) if (!Object.hasOwn(x, key)) fail('缺 ' + key);
    if (rule.oneOf && rule.oneOf.filter((opt) => opt.required.every((k) => Object.hasOwn(x, k))).length !== 1)
      fail('at、slot、flight 擇一');
    for (const [key, keys] of Object.entries(rule.dependentRequired || {})) {
      if (Object.hasOwn(x, key) && keys.some((k) => !Object.hasOwn(x, k)))
        fail(key + ' 需搭配 ' + keys.join('、'));
    }
    for (const [k, v] of Object.entries(x)) {
      if (rule.propertyNames) check(k, rule.propertyNames, where + '.' + k);
      const child = Object.hasOwn(rule.properties || {}, k) ? rule.properties[k] : rule.additionalProperties;
      if (!child || ['__proto__', 'constructor', 'prototype'].includes(k)) fail('未定義欄位 ' + k);
      check(v, child, where + '.' + k);
    }
  } else if (rule.type === 'array') {
    if (!Array.isArray(x) || x.length < rule.minItems || x.length > rule.maxItems)
      fail('項目數應介於 ' + rule.minItems + ' 與 ' + rule.maxItems);
    x.forEach((v, i) => check(v, rule.items, where + '[' + i + ']'));
  } else if (rule.type === 'string') {
    if (
      typeof x !== 'string' ||
      !x.trim() ||
      [...x].length > rule.maxLength ||
      /[\u0000-\u001f]/u.test(x) ||
      (rule.pattern && !new RegExp(rule.pattern).test(x))
    )
      fail('文字、長度或格式不符');
  } else if (rule.type === 'integer' && (!Number.isInteger(x) || x < rule.minimum || x > rule.maximum))
    fail('整數超出範圍');
  else if (rule.type === 'number' && (!Number.isFinite(x) || x < rule.minimum || x > rule.maximum))
    fail('數值超出範圍');
  else if (rule.type === 'boolean' && typeof x !== 'boolean') fail('需要布林值');
}
const dateOK = (date) =>
  Number.isFinite(Date.parse(date + 'T00:00:00Z')) &&
  new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
export const dayDate = (trip, index) =>
  new Date(Date.parse(trip.start) + index * 86400000).toISOString().slice(0, 10);
export function validate(t) {
  check(t, schema, '旅程');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9]|assets|trips|jeju-2026-original|constructor|prototype)$/.test(t.id))
    throw Error('旅程識別碼保留給網站或系統使用');
  if (Number(t.start.slice(0, 4)) < 1900 || Number(t.start.slice(0, 4)) > 9998) throw Error('出發年份超出範圍');
  if (!dateOK(t.start)) throw Error('出發日不存在');
  new Intl.DateTimeFormat('zh-TW', { timeZone: t.zone });
  if (t.nights > t.days.length) throw Error('過夜數請再核對');
  if (t.secondaryRate && !t.secondaryCurrency) throw Error('第二種外幣匯率需指定幣別');
  if (t.secondaryCurrency && [t.currency, t.homeCurrency].includes(t.secondaryCurrency))
    throw Error('第二種外幣與原有幣別重複');
  for (const code of [t.currency, t.homeCurrency, t.secondaryCurrency].filter(Boolean))
    if (!Intl.supportedValuesOf('currency').includes(code)) throw Error('無法識別幣別 ' + code);
  if (t.hotel && !Object.hasOwn(t.places, t.hotel)) throw Error('住宿地點不存在');
  const validFees = (fees) => {
    for (const fee of fees || []) if (fee.amount[0] > fee.amount[1]) throw Error('金額範圍顛倒 ' + fee.label);
  };
  const today = new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10);
  for (const p of Object.values(t.places)) {
    validFees(p.fees);
    const seen = new Set();
    for (const ref of p.evidence || []) {
      if (!dateOK(ref.checked) || ref.checked > today || (ref.until && !dateOK(ref.until)))
        throw Error(p.name + ' 查核或適用日期錯誤');
      let url;
      try {
        url = new URL(ref.url);
      } catch {
        throw Error(p.name + ' 來源網址錯誤');
      }
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !url.hostname.includes('.') ||
        /\\|\s/.test(ref.url) ||
        [...url.searchParams.keys()].some((q) =>
          /^(key|token|auth|signature|api[_-]?key|access[_-]?token)$/i.test(q)
        )
      )
        throw Error(p.name + ' 請使用不含憑證的公開 HTTPS 來源');
      const key = ref.scope + ' ' + url.href;
      if (seen.has(key)) throw Error('來源重複 ' + p.name);
      seen.add(key);
    }
  }
  for (const p of Object.values(t.places)) if ((p.lat == null) !== (p.lng == null)) throw Error('座標需成對');
  if (new Set((t.gallery || []).map((g) => g.key)).size !== (t.gallery?.length || 0))
    throw Error('圖卡識別碼重複');
  const cards = new Set(['overview']);
  t.days.forEach((d, i) => {
    cards.add('day-' + (i + 1));
    for (const a of d.alternatives || []) cards.add('day-' + (i + 1) + '-' + a.id);
  });
  for (const g of t.gallery || []) if (!cards.has(g.key)) throw Error('圖卡對應不到行程 ' + g.key);
  const names = new Set();
  for (const plan of t.plans || []) {
    if (names.has(plan.id)) throw Error('重複方案 ' + plan.id);
    names.add(plan.id);
    for (const [day, choice] of Object.entries(plan.choices)) {
      if (!t.days.find((d) => d.id === day)?.alternatives?.some((a) => a.id === choice))
        throw Error('未知方案 ' + day + '/' + choice);
    }
  }
  if (t.plans && (t.plans[0].id !== 'regular' || Object.keys(t.plans[0].choices).length))
    throw Error('第一個方案應為 regular 且沿用每日主行程');
  const days = new Set();
  for (const [i, d] of t.days.entries()) {
    for (const day of [d, ...(d.alternatives || [])])
      if (day.hotel && !Object.hasOwn(t.places, day.hotel)) throw Error(d.id + ' 找不到當日住宿地點');
    if (d.startPlace && !Object.hasOwn(t.places, d.startPlace)) throw Error('找不到出發地');
    validFees(d.costs);
    if (d.id === 'prep') throw Error('日期 ID prep 保留給行前清單');
    if (days.has(d.id)) throw Error('日期 ID 重複 ' + d.id);
    days.add(d.id);
    const variants = new Set();
    for (const variant of [{ id: 'regular', stops: d.stops }, ...(d.alternatives || [])]) {
      if (variants.has(variant.id)) throw Error('重複行程 ' + variant.id);
      variants.add(variant.id);
      if (variant.id !== 'regular' && !t.plans?.some((p) => p.choices[d.id] === variant.id))
        throw Error('未使用的行程 ' + variant.id);
      validFees(variant.costs);
      let previous = -Infinity;
      const keys = new Set();
      for (const s of [...variant.stops, ...(d.events || [])]) {
        if ((s.calendar || d.events?.includes(s)) && (s.slot || s.by))
          throw Error('行事曆需要確定時間 ' + s.id);
        validFees(s.costs);
        if (s.zone) new Intl.DateTimeFormat('zh-TW', { timeZone: s.zone });
        if (s.availability?.open.some(([a, b]) => a >= b)) throw Error(d.id + ' 開放區間順序錯誤');
        if (s.end && s.end <= s.at) throw Error(d.id + ' 結束須晚於開始，跨日班機請用 flight');
        if (s.taxi && s.taxi[0] > s.taxi[1]) throw Error(d.id + ' 金額上下限顛倒');
        if (keys.has(s.id)) throw Error(d.id + ' 站點 ID 重複 ' + s.id);
        keys.add(s.id);
        if (s.place && !Object.hasOwn(t.places, s.place)) throw Error(d.id + ' 找不到地點 ' + s.place);
        if (s.flight) {
          const f = s.flight;
          if (
            [f.start, f.end].some((date) => Number(date.slice(-5, -3)) * 60 + Number(date.slice(-2)) > 14 * 60)
          )
            throw Error('航班時區偏移超出範圍');
          if (
            !dateOK(f.start.slice(0, 10)) ||
            !dateOK(f.end.slice(0, 10)) ||
            f.start.slice(0, 10) !== dayDate(t, i) ||
            !(Date.parse(f.end) > Date.parse(f.start))
          )
            throw Error(d.id + ' 航班日期、跨日或時區錯誤');
        }
        const rule = engine.timing({ date: dayDate(t, i) }, s, t.zone);
        if (rule && !d.events?.includes(s)) {
          if (rule.from < previous && !s.by) throw Error(d.id + '/' + s.id + ' 行程時間重疊或順序顛倒');
          if (!s.by) previous = rule.to;
        }
      }
      if (d.lead && variant.stops.every((s) => s.slot)) throw Error(d.id + ' 出發緩衝需指定至少一個確定時刻');
    }
  }
  // Confirm calendar identity and offsets for each selectable date/plan before publication.
  for (const plan of t.plans || [{ id: 'regular' }]) engine.calendar(t, plan.id);
  return t;
}
