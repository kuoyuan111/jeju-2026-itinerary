import { createHash } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { cacheKey, offlineFiles, runWorker } from './offline.mjs';

const digest = (input) => createHash('sha256').update(input).digest('hex');
const word = (n) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
};
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([word(data.length), body, word(crc32(body))]);
}
const icons = new Map();
// Lossless icons for launchers which require a raster resource. All shapes fit the maskable safe area.
function sail(size, variant) {
  const key = variant + ':' + size;
  if (icons.has(key)) return icons.get(key);
  const rgb = [
    [
      [19, 65, 72],
      [52, 167, 156],
    ],
    [
      [23, 56, 92],
      [62, 151, 191],
    ],
    [
      [86, 54, 71],
      [202, 103, 78],
    ],
  ][variant];
  const colors = [...rgb, [255, 207, 125], [255, 249, 223]];
  function paint(x, y) {
    if ((x - 67) ** 2 + (y - 30) ** 2 < 83) return 2;
    if (x >= 50 && x <= 73 && y >= 20 && y <= 58 && x - 50 <= (y - 20) * 0.62) return 3;
    if (x <= 46 && x >= 28 && y >= 31 && y <= 58 && 46 - x <= (y - 31) * 0.74) return 2;
    if (y > 61 && y < 70 && Math.abs(x - 50) < 28 - (y - 61) * 0.83) return 3;
    if (x > 23 && x < 77 && y > 72 + Math.sin(x * 0.235) * 1.8 && y < 76 + Math.sin(x * 0.235) * 1.8) return 1;
    return 0;
  }
  const pixels = Buffer.alloc((1 + size * 3) * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = y * (1 + size * 3) + 1 + x * 3;
      const color = colors[paint(((x + 0.5) * 100) / size, ((y + 0.5) * 100) / size)];
      pixels[at] = color[0];
      pixels[at + 1] = color[1];
      pixels[at + 2] = color[2];
    }
  const image = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(size), word(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  icons.set(key, image);
  return image;
}
export function installBundle(
  pages,
  { id, title, destination, intro, art },
  { previousPrefix = '', extraFiles = [] } = {}
) {
  const dir = id ? id + '/' : '';
  const version = 'v3.7.1';
  const iconURL = dir + 'icon.svg';
  const variant = art === 'island' ? 1 : art === 'mountain' ? 2 : 0;
  if (!pages.has(iconURL)) {
    pages.set(
      iconURL,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="${['#134148', '#17385c', '#563647'][variant]}"/>
      <circle cx="67" cy="30" r="9" fill="#ffcf7d"/><path fill="#fff9df" d="M50 20L73 58H50zM22 61H78L70 70H30z"/>
      <path fill="#ffcf7d" d="M46 31L28 58H46z"/><path d="M23 74q7-3 14 0t14 0t14 0t12 0" stroke="#5cbfc1" stroke-width="4" fill="none"/>
      </svg>`
    );
  }
  for (const size of [192, 512]) pages.set(dir + 'icon-' + size + '.png', sail(size, variant));
  const manifest = dir + 'manifest.webmanifest';
  const app = pages.has(manifest)
    ? JSON.parse(pages.get(manifest))
    : {
        name: title + '｜家庭旅行手帳',
        short_name: destination,
        description: intro,
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f8f8f5',
        theme_color: '#113e47',
        lang: 'zh-Hant-TW',
      };
  app.id = './';
  app.icons = [
    ...[192, 512].map((size) => ({
      src: './icon-' + size + '.png',
      sizes: size + 'x' + size,
      type: 'image/png',
      purpose: 'any maskable',
    })),
    { src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
  ];
  pages.set(manifest, JSON.stringify(app, null, 2) + '\n');
  const source = dir + 'index.html';
  let body = pages.get(source);
  if (!body.includes('rel="manifest"'))
    body = body.replace(
      '</head>',
      '<link rel="manifest" href="./manifest.webmanifest"><link rel="icon" href="./icon.svg" type="image/svg+xml"></head>'
    );
  body = body
    .replace(/<link rel="apple-touch-icon"[^>]*>/g, '')
    .replace('</head>', '<link rel="apple-touch-icon" href="./icon-192.png"></head>');
  const assets = [...offlineFiles(), ...extraFiles].map((file) => [file, digest(pages.get(dir + file))]);
  const prelude = cacheKey.toString() + '\n(' + runWorker.toString() + ')';
  const revision = version + '-' + digest(JSON.stringify([body, assets, prelude])).slice(0, 16);
  body = body.replace('</head>', '<meta name="travel-release" content="' + revision + '"></head>');
  pages.set(source, body);
  const files = [['./', digest(body)], ...assets];
  pages.set(
    dir + 'sw.js',
    prelude + '(' + JSON.stringify({ revision, files, previousPrefix, portal: !id }) + ');\n'
  );
  return {
    revision,
    bytes: ['index.html', ...assets.map(([key]) => key)].reduce(
      (sum, file) => sum + Buffer.byteLength(pages.get(dir + file)),
      0
    ),
  };
}
