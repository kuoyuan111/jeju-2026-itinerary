// Build a personal, local copy outside of dist/site. Never include this archive in Pages.
import fs from 'node:fs';
import path from 'node:path';
import { site, verifyRelease } from '../travel/release.mjs';
import { archive } from './starter.mjs';

const files = new Map();
for (const file of [...verifyRelease()].sort()) {
  files.set(file, fs.readFileSync(path.join(site, file)));
}
files.set(
  'START-HERE.txt',
  [
    '家庭旅行手帳 · 自用離線版',
    '請將 ZIP 全部解壓後，再開最外層的 index.html。各資料夾請保持原位置。',
    '含家庭行程及原有專屬備忘，不含瀏覽器中的帳目、訂位、日記或備份。',
    '天氣、外部連結、原版同步和線上地圖需要網路。',
    '需要交給 AI 建立新城市時，只提供 travel-starter.zip。請勿提供本家庭包。',
  ].join('\r\n')
);
const output = path.join(site, '..', 'family-offline.zip');
fs.writeFileSync(output, archive(files));
console.log('本機自用離線包已產生', output);
