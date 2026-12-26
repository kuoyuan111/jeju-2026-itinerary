import fs from 'node:fs';
import path from 'node:path';

// Small, fully local landscape illustrations for trips without a licensed cover.
// No user text enters the SVG. The same ID and day always use the same composition.
export function scene(trip, style, index = 0, banner = false) {
  const n = [...trip.id].reduce((n, c) => (n * 33 + c.codePointAt(0)) >>> 0, 891) + index;
  const colors = [
    ['#23608a', '#84d6d7', '#ffe7ac', '#45888b', '#226a72', '#103d4d', '#f4a763'],
    ['#5e68a3', '#eca1a2', '#ffedb1', '#946b8d', '#494f79', '#1f385a', '#ffc47e'],
    ['#417599', '#94cdd2', '#ffefb4', '#679a84', '#2e766b', '#154751', '#ffc980'],
    ['#3a85ad', '#8fdbec', '#fff6c5', '#6088ae', '#32607c', '#0e4660', '#ffb857'],
  ];
  const [sky, haze, sun, far, mid, near, accent] = colors[style === 'island' ? (index ? index % 4 : 3) : n % 4];
  const coast = style === 'island',
    alpine = style === 'mountain';
  const repeat = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
  const windows = (w, h) =>
    repeat(Math.floor(h / 13) - 1, (j) =>
      repeat(Math.floor(w / 13), (i) =>
        (i + j + n) % 4 === 0 ? '' : `<path d="M${i * 13 + 4} ${j * 13 + 6}h6v6h-6z"/>`
      )
    );
  const roofs = repeat(10, (i) => {
    const h = 46 + ((n + i * 29) % 55),
      x = i * 106 - 22;
    return `<g transform="translate(${x} ${260 - h})"><path fill="${i % 2 ? sun : accent}" d="M0 0h106v${h}H0z"/>
     <path fill="${mid}" d="M-4 3l29-32h62l23 32z"/><g fill="${near}" opacity=".74">${windows(100, h)}</g></g>`;
  });
  const city = `<g fill="${far}">${repeat(22, (i) => `<path d="M${i * 51 - 21} 241v-${55 + ((i * 31 + n) % 81)}h50v152z"/>`)}</g>
    <path fill="${near}" d="M718 218h-50l9-14h6l9-112 5-48 6 48 10 112h3zM672 119h49v10h-49z"/>
    <path fill="${mid}" d="M0 203l157-14 174 29 154-31 237 26 278-37v90H0z"/>${roofs}`;
  const ridges = `<path fill="${far}" d="M0 218L167 140 231 157 370 100 431 130 493 91 566 118 725 142 805 127 1000 171V265H0Z"/>
    <path fill="${mid}" d="M0 205L133 156 239 195 340 162 443 155 537 ${alpine ? 48 : 102}l69 -3 58 57 81 27 100-22 155 47v52H0z"/>
    <path fill="${sun}" opacity=".64" d="M452 150L537 ${alpine ? 48 : 102}l69 -3 47 48-52-26-14 9-26-12-19 17-4-12z"/>
    <path fill="${near}" d="M0 213q180-62 336 1 174 41 312-9t352-12v66H0z"/>`;
  const lighthouse = `<g transform="translate(816,98)">
    <path fill="${sun}" d="M5 131L15 30H48L60 131Z"/><path fill="#d76442" d="M11 64l3-23h35l3 23zM7 106l2-21h45l3 21z"/>
    <path fill="${near}" d="M9 35V10L32-5 54 10v25z"/><path fill="${sun}" d="M14 15h35v13H14z"/>
    <path fill="${accent}" d="M-27 111H9v22h-36z"/><path fill="${near}" d="M-32 111l24-18 21 18z"/></g>`;
  const trees = repeat(
    34,
    (i) =>
      `<path fill="${near}" d="M${i * 31} 239l14-${43 + ((n + i * 43) % 60)} 14 ${43 + ((n + i * 43) % 60)}z"/>`
  );
  const ocean = `<path fill="${coast ? '#157b9a' : mid}" d="M0 246h1000v154H0z"/>
    <path fill="${coast ? '#35bdc0' : haze}" opacity=".77" d="M0 292l340 28 346-35 314-1v116H0z"/>
    <path fill="none" stroke="${sun}" stroke-width="3" stroke-linecap="round" opacity=".77" d="${repeat(43, (i) => `M${(n + i * 207) % 980} ${253 + ((i * 19) % 120)}h${15 + ((i * 19) % 45)}`)}"/>
    <path fill="${near}" d="M0 242l115 19 43 20-53 15 110 28 77 76H0zM1000 271l-83 28-91 29 46 13-181 59h309z"/>
    <path fill="${accent}" d="M0 301l190 12 110 46-142-29L0 317z"/>
    <path fill="${near}" d="M317 278l68 2-15 14h-39z"/><path fill="${sun}" d="M351 211v63h-31zm4 16l21 46h-21z"/>`;
  const pos = 718 + (n % 36);
  const background = `<defs><linearGradient id="back" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${haze}"/></linearGradient></defs>
    <rect width="1000" height="400" fill="url(#back)"/>
    <g fill="${sun}" opacity=".42"><path d="M0 120h361Q262 114 240 92t-61-4Q144 44 112 74q-64-11-92 33zM789 97h211V64q-54-22-97 16z"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="skyline" aria-hidden="true" viewBox="0 0 1000 400" width="1000" height="400">
    ${banner ? '' : background}<circle cx="${pos}" cy="126" r="66" fill="${sun}"/>
    <g fill="none" stroke="${banner ? sun : near}" stroke-width="4" stroke-linecap="round" opacity=".85">
    <path d="M372 80q22-6 30 11 11-25 36-21m13-16q11-2 18 9 6-14 19-11M266 129q16-7 25 6 7-16 24-13"/></g>
    ${coast || alpine ? ridges + (coast ? lighthouse : trees) : city}
    ${banner ? `<path fill="${near}" d="M0 240h1000v36H0z"/><path stroke="${haze}" stroke-width="4" d="M55 286h825m-670 11h110m489 5h95"/>` : ocean}
    </svg>`;
  return banner
    ? svg.replace('width="1000" height="400"', 'preserveAspectRatio="xMaxYMax meet"')
    : 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

export function mediaFiles(trip) {
  return new Set(
    [
      trip.cover,
      ...(trip.gallery || []).map((g) => g.image),
      ...trip.days.map((d) => d.image),
      ...(trip.foods || []).map((f) => f.image),
    ].filter(Boolean)
  );
}
export function readPicture(folder, name) {
  const f = path.join(folder, name);
  if (
    !/^[\w-]+\.(png|jpe?g|webp)$/.test(name) ||
    !fs.existsSync(f) ||
    fs.lstatSync(folder).isSymbolicLink() ||
    !fs.lstatSync(f).isFile()
  )
    throw Error('缺圖片或不是普通檔案 ' + name);
  const ext = path.extname(name).slice(1).replace(/^jpg$/, 'jpeg');
  const bytes = fs.readFileSync(f),
    size = bytes.length;
  if (size < 16) throw Error('圖片太短 ' + name);
  const sig = bytes.subarray(0, 8).toString('hex');
  const valid =
    ext === 'png'
      ? sig === '89504e470d0a1a0a' &&
        size >= 45 &&
        bytes.toString('ascii', 12, 16) === 'IHDR' &&
        bytes.readUInt32BE(16) > 0 &&
        bytes.readUInt32BE(20) > 0 &&
        bytes.toString('hex', size - 8) === '49454e44ae426082'
      : ext === 'webp'
        ? sig.startsWith('52494646') &&
          bytes.toString('ascii', 8, 12) === 'WEBP' &&
          bytes.readUInt32LE(4) === size - 8
        : sig.startsWith('ffd8ff') && bytes.readUInt16BE(size - 2) === 0xffd9;
  if (!valid) throw Error('圖片副檔名與內容不符或檔案不完整 ' + name);
  return 'data:image/' + ext + ';base64,' + bytes.toString('base64');
}
