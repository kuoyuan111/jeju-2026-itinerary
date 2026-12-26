import { companions } from './companion.mjs';
import { downloads } from './downloads.mjs';
import { installBundle } from './pwa.mjs';
import { cacheKey, offlineFiles, startOffline } from './offline.mjs';
import { mediaFiles, readPicture, scene } from './art.mjs';
import { captureGuide, shareOptions } from './sharing.mjs';
import { attachPersonalData, personalData } from './private.mjs';
import { attachTimer, forecastTools, showForecast } from './conditions.mjs';
import { setupAlbum } from './album.mjs';
import { attachLedger } from './ledger.mjs';
import { attachMaps, routeTools } from './maps.mjs';
import { attachTimeline } from './timeline.mjs';
import { journeyEngine } from './engine.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { schema, validate, dayDate } from './schema.mjs';
import { landing, safe } from './common.mjs';
import { storageNamespace } from './storage.mjs';
import { render } from './page.mjs';

const kit = path.dirname(fileURLToPath(import.meta.url)),
  lab = path.dirname(kit);
const read = (file) => fs.readFileSync(file, 'utf8');
const file = (name) => read(path.join(kit, name));
function imageURL(t, name, extras) {
  if (!name) return '';
  const folder = extras?.assetRoot?.(t) || path.join(lab, 'trips', t.id);
  return readPicture(folder, name);
}
export function generatePages(input, dir, extras = {}) {
  const featured = extras.featured || [];
  const ids = new Set(featured.map((t) => t.id));
  const symbols = extras.symbols || file('icons.svg'),
    sky = extras.sky || file('island.svg');
  const skin = extras.skin || file('skin.css'),
    switchStyle = file('picker.css');
  const dataURL = (t, name) => imageURL(t, name, extras);
  const incoming = input.map((data) => {
    const t = validate(data);
    if (ids.has(t.id) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(t.id))
      throw Error('旅程 ID 重複或不可用 ' + t.id);
    ids.add(t.id);
    return { ...t, count: t.days.length, end: dayDate(t, t.days.length - 1) };
  });
  const trips = [
    ...featured,
    ...incoming.map((t) => ({
      id: t.id,
      title: t.title,
      destination: t.destination,
      zone: t.zone,
      code: t.code,
      count: t.count,
      nights: t.nights,
      start: t.start,
      end: t.end,
      intro: t.intro,
      travelMode: t.travelMode,
      plans: t.plans,
      art: t.art,
      coverURL: t.homeArt || !t.cover ? scene(t, t.homeArt || t.art) : dataURL(t, t.cover),
      illustrated: !!t.homeArt || !t.cover,
    })),
  ];
  if (!trips.length) throw Error('請在 trips 中至少放一份旅程 JSON');
  const pages = new Map([['index.html', landing(trips, symbols, file('home.css'), sky, extras.starter)]]);
  if (extras.decorate) extras.decorate(trips, pages);
  const style =
    skin.replaceAll('content:"MOP"', 'content:""').replaceAll('content:"約 NT$"', 'content:""') +
    '\n' +
    switchStyle +
    '\n' +
    file('trip.css') + '\n' + file('companion.css') + '\n' + file('phone.css');
  const helpers = [
    ...companions,
    cacheKey,
    offlineFiles,
    startOffline,
    storageNamespace,
    attachTimeline,
    attachLedger,
    setupAlbum,
    routeTools,
    attachMaps,
    forecastTools,
    showForecast,
    attachTimer,
    personalData,
    attachPersonalData,
    captureGuide,
    shareOptions,
  ];
  const script = [
    '{',
    'const engine=(' + journeyEngine.toString() + ')();',
    ...helpers.map((fn) => fn.toString()),
    file('client.js'),
    '}',
  ].join('\n');
  for (const t of incoming) {
    const names = mediaFiles(t);
    const images = Object.fromEntries([...names].map((n) => [n, dataURL(t, n)]));
    const art = t.art === 'island' ? file('island.svg') : scene(t, t.art, 0, true);
    if (!t.cover) {
      t.cover = '@cover';
      images[t.cover] = scene(t, t.art);
    }
    t.days = t.days.map((d, i) => {
      if (d.image || (!d.scene && t.cover !== '@cover')) return d;
      const image = '@day-' + i;
      images[image] = scene(t, d.scene || t.art, i + 1);
      return { ...d, image };
    });
    pages.set(t.id + '/index.html', render(t, trips, { symbols, style, script, art, images }));
  }
  const catalog = trips.map((trip) => {
    const release = installBundle(pages, trip, { previousPrefix: extras.previousPrefix?.(trip) });
    return { id: trip.id, ...release };
  });
  const extraFiles = pages.has('travel-starter.zip') ? ['travel-starter.zip'] : [];
  const offlineUI =
    '<script>{\n' +
    cacheKey.toString() +
    '\n' +
    offlineFiles.toString() +
    '\n(' +
    downloads.toString() +
    ')(' +
    safe(catalog) +
    ',' +
    safe(extraFiles) +
    ');\n}</script>';
  pages.set(
    'index.html',
    pages.get('index.html').replace('</body>', () => offlineUI + '</body>')
  );
  installBundle(
    pages,
    { id: '', title: '選擇旅程', destination: '旅行手帳', intro: '查看與下載家庭旅行行程。' },
    { extraFiles }
  );
  for (const [name, page] of pages) {
    const output = path.join(dir, name);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, page, 'utf8');
  }
  return trips.map((t) => ({ trip: t.id, days: t.count }));
}
export function readTrips(folder = path.join(lab, 'trips')) {
  return fs
    .readdirSync(folder)
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((name) => {
      if (!fs.lstatSync(path.join(folder, name)).isFile()) throw Error('旅程檔案格式錯誤 ' + name);
      const t = JSON.parse(read(path.join(folder, name)));
      if (name !== t.id + '.json') throw Error(name + ' 名稱需要和 id 一致');
      return t;
    });
}

export function build(generate) {
  const input = readTrips();
  const dest = path.join(lab, 'dist');
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, '.gitignore'), '*\n');
  const report = generate(input, path.join(dest, 'site'));
  fs.writeFileSync(path.join(dest, 'trip.schema.json'), JSON.stringify(schema, null, 2) + '\n');
  console.table(report);
}
