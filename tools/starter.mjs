import fs from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';
import { schema } from '../travel/schema.mjs';
import { examplesMarkdown } from '../travel/prompts.mjs';

const read = (name) => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const json = (x) => JSON.stringify(x, null, 2) + '\n';

// Package only explicitly provided files. A fixed timestamp keeps builds reproducible.
export function archive(files) {
  const content = [],
    directory = [];
  let offset = 0;
  for (const [name, source] of files) {
    if (!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*(?:\.[a-z0-9]+)+$/i.test(name)) throw Error('無效的壓縮檔路徑 ' + name);
    const filename = Buffer.from(name),
      buf = Buffer.from(source);
    const bytes = deflateRawSync(buf);
    const meta = Buffer.alloc(26);
    meta.writeUInt16LE(20, 0);
    meta.writeUInt16LE(0x0800, 2);
    meta.writeUInt16LE(8, 4);
    meta.writeUInt16LE(33, 8);
    meta.writeUInt32LE(crc32(buf), 10);
    meta.writeUInt32LE(bytes.length, 14);
    meta.writeUInt32LE(buf.length, 18);
    meta.writeUInt16LE(filename.length, 22);
    const header = Buffer.concat([Buffer.from('504b0304', 'hex'), meta, filename]);
    content.push(header, bytes);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    meta.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    directory.push(entry, filename);
    offset += header.length + bytes.length;
  }
  const index = Buffer.concat(directory),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...content, index, end]);
}

export function starterFiles() {
  const files = new Map();
  const modules = [
    'album.mjs',
    'art.mjs',
    'client.js',
    'common.mjs',
    'companion.mjs',
    'companion.css',
    'packing.mjs',
    'conditions.mjs',
    'core.mjs',
    'DESIGN.md',
    'downloads.mjs',
    'engine.mjs',
    'evidence.mjs',
    'home.css',
    'icons.svg',
    'island.svg',
    'ledger.mjs',
    'maps.mjs',
    'offline.mjs',
    'pwa.mjs',
    'page.mjs',
    'phone.css',
    'picker.css',
    'private.mjs',
    'prompts.mjs',
    'schema.mjs',
    'sharing.mjs',
    'skin.css',
    'storage.mjs',
    'timeline.mjs',
    'trip.css',
  ];
  for (const name of modules) {
    let body = read('travel/' + name);
    if (name === 'storage.mjs') body = body.split('export const macaoLegacy')[0];
    if (name === 'skin.css')
      body = body
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replaceAll('content:"MOP"', 'content:""')
        .replaceAll('content:"約 NT$"', 'content:""');
    if (name === 'schema.mjs') body = body.replace('jeju-2026-original|', '');
    files.set('travel/' + name, body);
  }
  files.set('tools/trip.mjs', read('tools/trip.mjs'));
  files.set(
    'travel/build.mjs',
    `import {fileURLToPath} from 'node:url';
import {generatePages,build} from './core.mjs';
export const generate=generatePages;
if(process.argv[1]===fileURLToPath(import.meta.url))build(generate);
`
  );
  const { scripts } = JSON.parse(read('package.json'));
  files.set(
    'package.json',
    json({
      name: 'family-trip-guide',
      private: true,
      type: 'module',
      engines: { node: '>=24' },
      scripts: Object.fromEntries(
        ['build', 'trip:new', 'trip:preview', 'trip:check', 'trip:add'].map((k) => [k, scripts[k]])
      ),
    })
  );
  files.set('trip.schema.json', json(schema));
  const sample = {
    schemaVersion: 1,
    id: 'sample-walk',
    destination: '示範城',
    code: 'SAMPLE',
    title: '小鎮散步',
    subtitle: '示範用 · 虛構地點',
    intro: '車站集合、河畔散步',
    travelMode: '步行',
    zone: 'Asia/Taipei',
    localTime: '當地時間',
    currency: 'TWD',
    homeCurrency: 'TWD',
    start: '2028-03-01',
    nights: 0,
    places: {},
    days: [
      {
        id: 'walk',
        title: '河畔散步',
        summary: '先在車站集合，午後再沿著河岸慢慢走。',
        stops: [
          { id: 'meet', at: '09:30', name: '車站集合' },
          { id: 'park', slot: '下午', name: '河岸公園', optional: true },
        ],
      },
    ],
  };
  files.set('trips/sample-walk.json', json(sample));
  files.set(
    'trips/sample-bay.json',
    json({
      ...sample,
      id: 'sample-bay',
      destination: '示範海灣',
      code: 'BAY',
      title: '海灣兩日遊',
      intro: '海岸步道和室內市集',
      nights: 1,
      art: 'island',
      hotel: 'inn',
      personalTimer: true,
      places: { inn: { name: '海灣小旅店', local: 'Bay Inn' } },
      plans: [
        { id: 'regular', name: '海邊散步', choices: {} },
        { id: 'rain', name: '雨天備案', choices: { arrival: 'indoor' } },
      ],
      days: [
        {
          id: 'arrival',
          title: '看海',
          summary: '海岸步道',
          kit: ['帶水壺'],
          stops: [
            { id: 'meeting', name: '旅店集合', at: '10:00', place: 'inn' },
            { id: 'coast', name: '沿海散步', slot: '下午' },
          ],
          alternatives: [
            {
              id: 'indoor',
              title: '雨天慢遊',
              summary: '留在室內',
              stops: [{ id: 'craft', name: '旅店手作體驗', slot: '下午', place: 'inn' }],
            },
          ],
        },
        {
          id: 'market',
          title: '市集與返程',
          summary: '退房後採買伴手禮。',
          stops: [
            { id: 'out', name: '退房', at: '12:00', by: true, place: 'inn' },
            { id: 'shopping', name: '室內市集', slot: '下午' },
          ],
        },
      ],
    })
  );
  files.set('AI-START.md', guide());
  for (const [name, source] of files) {
    if (
      /JX205|TW688|LJ763|威尼斯人|VENTIMO|熟成到|換液|透析|澳門國際|macao-2027|jeju-2026|owen[.]hsu|github[.]com\/kuoyuan111/i.test(
        source
      )
    )
      throw Error('請檢查樣版的旅程資訊 ' + name);
  }
  return files;
}

export function guide() {
  return `# 用澳門版樣式換城市

這份樣版包含兩趟虛構行程，無需安裝第三方套件。解壓後請在含 package.json 的資料夾用 Node.js 24 執行 npm run build，再打開 dist/site/index.html。不要只把單一 HTML 當成可編輯的樣版。

## 可直接交給 AI 的指令

${examplesMarkdown()}

## 建立、預覽與收錄

1. 參考 trip.schema.json、trips/sample-bay.json 和 [手機設計指引](travel/DESIGN.md)。只使用合法圖片、公開資訊及去識別化的行程內容。
2. 執行 npm run trip:new -- --id fukuoka-2028 --city 福岡 --start 2028-05-12 --days 4 --zone Asia/Tokyo --currency JPY --mode 大眾運輸
3. 編輯 drafts/fukuoka-2028.json。每站選 at、slot 或 flight 的其中一種。at 使用 HH:mm，slot 表示時段，flight 的 start 和 end 要含兩地日期及 UTC 偏移量。每次出遊用新 ID。同一天的景點調整順序時請保留原有站點 ID。
4. 圖片可放 drafts/fukuoka-2028/，資料內只填 jpg、jpeg、webp、png 檔名。缺圖時略過 cover 和 image。可用 art 和 homeArt 選擇 city、mountain、island 插畫，或指定每日 scene。
5. 執行 npm run trip:check -- fukuoka-2028 核對資料和地點來源。再執行 npm run trip:preview -- fukuoka-2028 並在 dist/preview/fukuoka-2028/index.html 檢查首頁、換旅程、各方案及手機畫面。草稿不會進入正式網站。
6. 確認內容可以公開後，執行 npm run trip:add -- fukuoka-2028，再執行 npm run build。之後改編輯 trips/fukuoka-2028.json。請保留原行程，勿直接修改產出的 HTML。

完整範例是虛構資料。天氣、線上地圖和外部連結需要網路。備份碼沒有加密，不要交給 AI。
`;
}
export function starterArchive() {
  return archive(starterFiles());
}
