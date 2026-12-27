import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readTrips } from './core.mjs';
import { macaoFilms } from './macao.mjs';
import { offlineFiles } from './offline.mjs';
import { starterArchive } from '../tools/starter.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const site = path.join(root, 'dist', 'site');
const original = 'jeju-2026-original/index.html';
const legacy = [original, 'itinerary-data.json', 'jeju-data.js', 'jeju-2026-itinerary.png'];
const routes = ['index.html', 'sw.js', ...offlineFiles()];

export function publicationFiles(trips, editor) {
  const files = new Set([...legacy, ...routes, 'travel-starter.zip']);
  for (const [_, file] of editor.matchAll(/src="(assets\/[\w.-]+)"/g)) files.add(file);
  for (const t of trips) for (const file of routes) files.add(t.id + '/' + file);
  if (trips.some(t => t.id === 'macao-2027')) for (const film of macaoFilms) files.add(film);
  return files;
}
export function verifyPaths(directory, allowed) {
  if (fs.lstatSync(directory).isSymbolicLink()) throw Error('網站目錄不可為連結');
  const remaining = new Set(allowed);
  const visit = (folder, base) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = base + entry.name;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory() && [...allowed].some((f) => f.startsWith(name + '/'))) {
        visit(full, name + '/');
      } else if (!entry.isFile() || !remaining.delete(name)) throw Error('網站含意外檔案或連結 ' + name);
    }
  };
  visit(directory, '');
  if (remaining.size) throw Error('缺少發布檔案 ' + [...remaining].join(' '));
}
export function verifyRelease(directory = site) {
  const trips = readTrips();
  const expected = publicationFiles(trips, fs.readFileSync(path.join(root, original), 'utf8'));
  verifyPaths(directory, expected);
  const bytes = (name) => fs.readFileSync(path.join(directory, name));
  const text = (name) => bytes(name).toString('utf8');
  const home = text('index.html');
  for (const filename of expected) {
    if (!fs.statSync(path.join(directory, filename)).size) throw Error('空檔案 ' + filename);
    if (legacy.includes(filename) || filename.startsWith('assets/') || macaoFilms.includes(filename)) {
      if (!fs.readFileSync(path.join(root, filename)).equals(bytes(filename)))
        throw Error('原版內容不一致 ' + filename);
    }
  }
  if (!starterArchive().equals(bytes('travel-starter.zip'))) throw Error('樣版包需重建');
  if (!home.includes('jeju-2026-original/index.html') || !home.includes('id="create-trip"'))
    throw Error('首頁缺少原版或新行程入口');
  for (const t of [{ id: '' }, ...trips]) {
    const dir = t.id ? t.id + '/' : '';
    const body = text(dir + 'index.html');
    const sw = text(dir + 'sw.js');
    const release = body.match(/<meta name="travel-release" content="([^"]+)"/)?.[1];
    if (!release || !sw.includes(release) || !body.trimEnd().endsWith('</html>'))
      throw Error('版本或文件不完整 ' + dir);
    if (t.id && !home.includes('data-trip="' + t.id + '"')) throw Error('首頁找不到 ' + t.id);
    const manifest = JSON.parse(text(dir + 'manifest.webmanifest'));
    if (manifest.id !== './' || manifest.start_url !== './' || manifest.scope !== './')
      throw Error('App 路徑錯誤 ' + dir);
    for (const f of ['index.html', ...offlineFiles(), ...(!dir ? ['travel-starter.zip'] : [])]) {
      const sum = createHash('sha256')
        .update(bytes(dir + f))
        .digest('hex');
      if (!sw.includes(sum)) throw Error('離線檔案與建置版本不一致 ' + dir + f);
    }
  }
  console.log(
    '網站發布檢查通過 · ' + expected.size + ' 個檔案 · ' + trips.length + ' 趟旅程、原版入口和獨立樣版包'
  );
  return expected;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) verifyRelease();
