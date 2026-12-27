import { companions } from './companion.mjs';
import { captureGuide } from './sharing.mjs';
import { forecastTools, showForecast } from './conditions.mjs';
import { cacheKey, offlineFiles, startOffline } from './offline.mjs';
import { readPicture } from './art.mjs';
import { evidencePanel } from './evidence.mjs';
import { starterArchive } from '../tools/starter.mjs';
import { journeyEngine } from './engine.mjs';
import { macaoRoutes } from './macao.mjs';
import { safe, escapeText, picker, switchLink, travelNav } from './common.mjs';
import { validate } from './schema.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storageNamespace, macaoLegacy } from './storage.mjs';
import { dayDate } from './schema.mjs';
import { build, generatePages } from './core.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8').trimEnd();
const symbols = read('travel/icons.svg'),
  sky = read('macao-2027/skyline.svg'),
  skin = read('travel/skin.css');
const source = read('macao-2027/chapters.html');
const image = (name) => readPicture(path.join(root, 'macao-2027/art'), name);
const parts = [
  'places',
  'estimates',
  'legs',
  'roads',
  'street-map',
  'route-labels',
  'routes',
  'browse',
  'today',
  'gallery',
  'clock',
  'sharing',
  'theme',
  'money',
  'backup',
  'calendar',
  'weather',
  'family',
  'journal',
  'offline',
  'start',
];
const switchStyle = fs.readFileSync(path.join(root, 'travel/picker.css'), 'utf8');
function macao(trips, trip) {
  const route = macaoRoutes(trip, JSON.parse(read('macao-2027/details.json')));
  const runtime = [
    "(function(){'use strict';",
    'const engine=(' + journeyEngine.toString() + ')();\n' + storageNamespace.toString(),
    ...companions.map((fn) => fn.toString()),
    cacheKey.toString(),
    offlineFiles.toString(),
    startOffline.toString(),
    'const roadCatalog=' + safe(JSON.parse(read('macao-2027/roads.json'))) + ';',
    captureGuide.toString(),
    forecastTools.toString(),
    showForecast.toString(),
    'const trip=' + safe(trip) + ';',
    'const bucket=document.body.dataset.shared?storageNamespace(trip.id)+"shared:":storageNamespace(trip.id,' +
      JSON.stringify(macaoLegacy) +
      ');',
    'if(bucket===null)document.addEventListener("DOMContentLoaded",()=>notify("本機記錄無法移轉，請先將舊資料備份。"));',
    ...parts.map((s) => read('macao-2027/runtime/' + s + '.js')),
    '})();',
  ].join('\n');
  const album = trip.gallery
    .map(
      (card) =>
        `<img data-card="${card.key}" data-title="${escapeText(card.title)}" alt="${escapeText(card.alt)}" src="${image(card.image)}">`
    )
    .join('\n');
  // The family guide must also open directly from a file with no network or CDN.
  const leaflet = read('node_modules/leaflet/dist/leaflet.js').split('//# sourceMappingURL')[0];
  const leafletCSS = read('node_modules/leaflet/dist/leaflet.css').replace(/url\(images\/[^)]+\)/g, 'none');
  const tokens = {
    leaflet: '/*' + read('node_modules/leaflet/LICENSE') + '*/\n' + leaflet,
    streets: safe(JSON.parse(read('macao-2027/streets.json'))),
    references: evidencePanel(trip),
    album,
    runtime,
    skin: leafletCSS + '\n' + skin + '\n' + switchStyle + '\n' + read('travel/companion.css') + '\n' + read('travel/phone.css'),
    icons: symbols,
    skyline: sky,
    travelNav,
    switch: switchLink,
    picker: picker(trips, trip.id),
  };
  return source
    .replace(/{{route:([a-z0-9-]+)}}/g, (_, k) => {
      if (!route[k]) throw Error('缺行程 ' + k);
      return route[k];
    })
    .replace(/{{(?:image:([\w.-]+)|(\w+))}}/g, (m, asset, tag) => {
      if (asset) return image(asset);
      if (!Object.hasOwn(tokens, tag)) throw Error('未知的版型欄位 ' + tag);
      return tokens[tag];
    });
}
function decorate(trips, pages, trip) {
  pages.set('macao-2027/index.html', macao(trips, trip));
  // Serve on demand. Keep the film out of the offline bundle.
  pages.set('macao-2027/itinerary.mp4', fs.readFileSync(path.join(root, 'macao-2027/itinerary.mp4')));
  pages.set('travel-starter.zip', starterArchive());
  const legacy = 'jeju-2026-original/index.html';
  const editor = fs.readFileSync(path.join(root, legacy), 'utf8');
  for (const file of [
    legacy,
    'jeju-data.js',
    'itinerary-data.json',
    'jeju-2026-itinerary.png',
    ...new Set([...editor.matchAll(/src="(assets\/[\w.-]+)"/g)].map((match) => match[1])),
  ]) {
    pages.set(file, fs.readFileSync(path.join(root, file)));
  }
  const redirect =
    '<script>if(new URLSearchParams(location.search).has("share"))location.replace("./jeju-2026-original/index.html"+location.search+location.hash);</script>';
  const originalLink = '<a href="./jeju-2026-original/index.html">濟州島原版 · 編輯與同步</a>';
  pages.set(
    'index.html',
    pages
      .get('index.html')
      .replace('</head>', redirect + '</head>')
      .replace('</footer>', '<br>' + originalLink + '</footer>')
  );
  for (const asset of ['manifest.webmanifest', 'icon.svg']) {
    const content = fs.readFileSync(path.join(root, 'macao-2027', asset), 'utf8');
    pages.set('macao-2027/' + asset, content);
  }
}
export function generate(input, dir, options = {}) {
  const data = validate(input.find((t) => t.id === 'macao-2027') || JSON.parse(read('trips/macao-2027.json')));
  const mac = {
    ...data,
    count: data.days.length,
    end: dayDate(data, data.days.length - 1),
    coverURL: image(data.cover),
  };
  return generatePages(
    input.filter((t) => t.id !== mac.id),
    dir,
    {
      starter: true,
      featured: [mac],
      previousPrefix: (t) => (t.id === mac.id ? mac.id + '-v2.' : ''),
      decorate: (trips, pages) => decorate(trips, pages, data),
      symbols,
      skin,
      sky,
      assetRoot: (t) => (t.id === 'jeju-2026' ? path.join(root, 'assets') : options.assetRoot?.(t)),
    }
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) build(generate);
