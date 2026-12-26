import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {storageNamespace,macaoLegacy} from './storage.mjs';
import {dayDate} from './schema.mjs';
import {picker,switchLink} from './common.mjs';
import {build,generatePages} from './core.mjs';

export const root=fileURLToPath(new URL('../',import.meta.url));
const source=fs.readFileSync(path.join(root,'macao-2027/index.html'),'utf8');
const symbols=source.match(/<svg aria-hidden="true" style="position:absolute;width:0;height:0">[\s\S]*?<\/svg>/)[0];
const sky=source.match(/<svg class="skyline"[\s\S]*?<\/svg>/)[0];
const skin=source.match(/<style>([\s\S]*?)<\/style>/)[1];
const switchStyle=fs.readFileSync(path.join(root,'travel/picker.css'),'utf8');
const mac={
  "id": "macao-2027",
  "code": "MACAO",
  "destination": "澳門",
  "count": 5,
  "nights": 4,
  "start": "2027-01-29",
  "end": "2027-02-02",
  "travelMode": "家庭遊",
  "intro": "大熊貓館、官也街與路氹夜景",
  coverURL:source.match(/<figure class="day-photo"><img src="([^"]+)"/)[1]};
if(mac.id!=='macao-2027'||dayDate(mac,mac.count-1)!==mac.end||[...source.matchAll(/<section class="panel day[0-9]+" id="d[0-9]+"/g)].length!==mac.count)throw Error('請核對澳門母版的日期與天數');
function macao(trips){
  if(!source.includes('<div class="more">')||!/<strong>v[0-9.]+<\/strong>/.test(source))throw Error('母版版本改動，請先檢查導覽與快取');
  return source.replace("'use strict';", m=>m+'\n'+storageNamespace.toString()+
      '\nconst bucket=storageNamespace("macao-2027",'+JSON.stringify(macaoLegacy)+');\n'+
      'if(bucket===null)document.addEventListener("DOMContentLoaded",()=>notify("本機記錄無法移轉，請先將舊資料備份。"));')
    .replace(/(\b(?:[a-zA-Z]+Key|journalPrefix)=)('maca[ou]-2027-)/g,'$1(bucket??"")+$2')
    .replace('</style>',()=>'\n'+switchStyle+'</style>')
    .replace('<div class="more">',m=>m+switchLink)
    .replace('</body>',()=>picker(trips,mac.id)+'</body>')
    .replace('const root=doc.documentElement.cloneNode(true);',m=>m+'\n root.querySelectorAll(".travel-switch,#travel-picker,#travel-picker+script").forEach(el=>el.remove());');
}
function decorate(trips,pages){
  pages.set('macao-2027/index.html',macao(trips));
  const legacy='jeju-2026-original/index.html';
  const editor=fs.readFileSync(path.join(root,legacy),'utf8');
  for(const file of [legacy,'jeju-data.js','itinerary-data.json','jeju-2026-itinerary.png',
      ...new Set([...editor.matchAll(/src="(assets\/[\w.-]+)"/g)].map(match=>match[1]))]){
    pages.set(file,fs.readFileSync(path.join(root,file)));
  }
  const redirect='<script>if(new URLSearchParams(location.search).has("share"))location.replace("./jeju-2026-original/index.html"+location.search+location.hash);</script>';
  const originalLink='<a href="./jeju-2026-original/index.html">濟州島原版 · 編輯與同步</a>';
  pages.set('index.html',pages.get('index.html').replace('</head>',redirect+'</head>').replace('</footer>','<br>'+originalLink+'</footer>'));
  for(const asset of ['manifest.webmanifest','icon.svg','sw.js']){
    const content=fs.readFileSync(path.join(root,'macao-2027',asset),'utf8');
    pages.set('macao-2027/'+asset,content);
  }
}
export function generate(input,dir){
  return generatePages(input,dir,{legacy:[mac],decorate,symbols,skin,sky,assetRoot:t=>t.id==='jeju-2026'?path.join(root,'assets'):null});
}
if(process.argv[1]===fileURLToPath(import.meta.url))build(generate);
