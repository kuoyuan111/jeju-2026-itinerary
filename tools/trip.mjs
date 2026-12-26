import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { mediaFiles } from '../travel/art.mjs';
import { reviewTrip } from '../travel/evidence.mjs';
import { validate } from '../travel/schema.mjs';
import { readTrips } from '../travel/core.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const flags = [
  'id',
  'city',
  'code',
  'start',
  'days',
  'nights',
  'mode',
  'art',
  'zone',
  'currency',
  'home',
  'from',
];
const options = Object.fromEntries(flags.map((key) => [key, { type: 'string' }]));
function validId(id) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id || '') || id.length > 48)
    throw Error('請指定小寫英文、數字和短橫線組成的旅程 ID');
  return id;
}

export function skeleton(args, previous) {
  const id = validId(args.id);
  for (const key of ['city', 'start', 'currency', 'zone']) if (!args[key]) throw Error('缺少 --' + key);
  const days = Number(args.days ?? previous?.days.length);
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw Error('請指定 --days 1 至 90，或從舊行程沿用天數');
  const nights = Number(
    args.nights ?? (previous && previous.days.length === days ? previous.nights : days - 1)
  );
  // A different city may share a rhythm, never its bookings, location data or opening hours.
  return validate({
    schemaVersion: 1,
    id,
    destination: args.city,
    code: args.code ?? id.split('-')[0].toUpperCase().slice(0, 20),
    title: args.city + '，家庭旅行',
    subtitle: '草稿 · 時間與地點待確認',
    intro: '共 ' + days + ' 天，每日安排待確認',
    travelMode: args.mode || '待確認',
    art: args.art || 'city',
    zone: args.zone,
    localTime: [...args.city].slice(0, 15).join('') + '時間',
    currency: args.currency,
    homeCurrency: args.home || 'TWD',
    start: args.start,
    nights,
    places: {},
    personalTimer: true,
    reminders: ['確認來回交通與當地時間', '確認住宿、營業時間和休息日'],
    days: Array.from({ length: days }, (_, i) => ({
      id: 'day-' + (i + 1),
      title: days === 1 ? '一日行程' : i === 0 ? '抵達與休息' : i === days - 1 ? '返程' : '每日行程',
      summary: '待確認當天交通、餐食與休息時間。',
      stops: [{ id: 'plan', name: '行程待確認', slot: '白天' }],
    })),
  });
}

function createDir(folder) {
  fs.mkdirSync(folder, { recursive: true });
  if (fs.lstatSync(folder).isSymbolicLink()) throw Error('請使用實體目錄 ' + folder);
}
function localDir(name) {
  const folder = path.join(root, name);
  createDir(folder);
  if (!fs.existsSync(path.join(folder, '.gitignore')))
    fs.writeFileSync(path.join(folder, '.gitignore'), '*\n', { flag: 'wx' });
  return folder;
}

export async function run(args) {
  const [op, ...rest] = args;
  if (!['new', 'preview', 'add', 'check'].includes(op) || rest.includes('--help')) {
    console.log(
      'npm run trip:new -- --id fukuoka-2028 --city 福岡 --start 2028-05-12 --days 4 --zone Asia/Tokyo --currency JPY --mode 大眾運輸'
    );
    console.log('npm run trip:preview -- fukuoka-2028\nnpm run trip:add -- fukuoka-2028');
    if (op && !rest.includes('--help')) process.exitCode = 1;
    return;
  }
  const list = readTrips();
  if (op === 'check') {
    if (rest.length > 1) throw Error('請指定一個旅程 ID，或省略以檢查全部已收錄旅程');
    const id = rest.length ? validId(rest[0]) : null;
    const trips = id ? list.filter((t) => t.id === id) : list;
    if (!trips.length && id) {
      const draft = path.join(root, 'drafts', id + '.json');
      if (!fs.existsSync(draft) || !fs.lstatSync(draft).isFile()) throw Error('找不到旅程 ' + id);
      const t = JSON.parse(fs.readFileSync(draft, 'utf8'));
      if (t.id !== id) throw Error('草稿檔名與 id 不一致');
      trips.push(t);
    }
    for (const t of trips) {
      const review = reviewTrip(t);
      console.log(
        t.id +
          ' · ' +
          t.days.length +
          ' 天 · ' +
          review.records.length +
          ' 筆地點來源 · ' +
          review.pending.length +
          ' 件待確認'
      );
      if (review.missing.length) console.log('未附來源的地點', review.missing.join('、'));
      for (const line of review.pending) console.log('  - ' + line);
    }
    console.log('資料結構檢查完成。未連網核實營業時間、票價或訂位。');
    return;
  }
  const { values, positionals } = parseArgs({ args: rest, options, allowPositionals: op !== 'new' });
  if (op !== 'new' && (Object.keys(values).length || positionals.length !== 1))
    throw Error('請指定一個旅程 ID');
  const id = validId(op === 'new' ? values.id : positionals[0]);
  const pub = path.join(root, 'trips', id + '.json');
  if (list.some((t) => t.id === id) || fs.existsSync(pub)) throw Error('旅程已存在，請另選 ID 以保留原行程');
  const folder = localDir('drafts'),
    draft = path.join(folder, id + '.json');
  if (op === 'new') {
    const previous = values.from ? list.find((t) => t.id === values.from) : null;
    if (values.from && !previous) throw Error('找不到來源旅程 ' + values.from);
    const t = skeleton(values, previous);
    if (fs.existsSync(draft)) throw Error('已有同名草稿，未覆寫 ' + draft);
    fs.writeFileSync(draft, JSON.stringify(t, null, 2) + '\n', { flag: 'wx' });
    console.log('草稿已建立', draft, '\n完成編輯後執行 npm run trip:preview -- ' + id);
    return;
  }
  if (!fs.lstatSync(draft).isFile()) throw Error('草稿需要普通 JSON 檔案');
  const t = validate(JSON.parse(fs.readFileSync(draft, 'utf8')));
  if (t.id !== id) throw Error('草稿檔名與 id 不一致');
  const { generate } = await import('../travel/build.mjs');
  const preview = path.join(localDir('dist'), 'preview', id);
  const source = path.join(folder, id);
  const report = generate([...list, t], preview, { assetRoot: (trip) => (trip.id === id ? source : null) });
  console.table(report);
  if (op === 'preview') {
    console.log('本機預覽', path.join(preview, 'index.html'));
    return;
  }
  if (t.days.some((d) => d.stops.some((s) => s.id === 'plan' && s.name === '行程待確認')))
    throw Error('請先補齊每日行程，草稿尚未收錄');
  const assets = mediaFiles(t);
  const target = path.join(root, 'trips', id);
  if (assets.size) createDir(target);
  for (const name of assets) {
    const src = path.join(source, name),
      dest = path.join(target, name);
    if (!fs.existsSync(dest)) fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
    else if (!fs.lstatSync(dest).isFile() || !fs.readFileSync(src).equals(fs.readFileSync(dest)))
      throw Error('未覆寫原有圖片 ' + name);
  }
  fs.writeFileSync(pub, JSON.stringify(t, null, 2) + '\n', { flag: 'wx' });
  console.log('已加入 trips。請改編輯', pub, '\n執行 npm run build 產生網站。尚未發布。');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
