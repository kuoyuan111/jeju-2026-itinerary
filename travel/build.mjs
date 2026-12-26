import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {storageNamespace,macaoLegacy} from './storage.mjs';
import {dayDate} from './schema.mjs';
import {picker,switchLink} from './common.mjs';
import {build,generatePages} from './core.mjs';

export const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>fs.readFileSync(path.join(root,name),'utf8').trimEnd();
const symbols=read('travel/icons.svg'),sky=read('macao-2027/skyline.svg'),skin=read('travel/skin.css');
const source=read('macao-2027/chapters.html');
const image=name=>'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'macao-2027/art',name)).toString('base64');
const parts=["places","estimates","routes","browse","today","gallery","clock","sharing","theme","money","backup","calendar","weather","family","journal","offline","start"];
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
  coverURL:image('arrival.jpg')};
if(mac.id!=='macao-2027'||dayDate(mac,mac.count-1)!==mac.end||[...source.matchAll(/<section class="panel day[0-9]+" id="d[0-9]+"/g)].length!==mac.count)throw Error('請核對澳門母版的日期與天數');
function macao(trips){
  const runtime=[
    "(function(){'use strict';", storageNamespace.toString(),
    'const bucket=storageNamespace("macao-2027",'+JSON.stringify(macaoLegacy)+');',
    'if(bucket===null)document.addEventListener("DOMContentLoaded",()=>notify("本機記錄無法移轉，請先將舊資料備份。"));',
    ...parts.map(s=>read('macao-2027/runtime/'+s+'.js')),
    '})();'
  ].join('\n');
  const tokens={runtime,skin:skin+'\n'+switchStyle,icons:symbols,skyline:sky,switch:switchLink,picker:picker(trips,mac.id)};
  return source.replace(/{{(?:image:([\w.-]+)|(\w+))}}/g,(m,asset,tag)=>{
    if(asset)return image(asset);
    if(!Object.hasOwn(tokens,tag))throw Error('未知的版型欄位 '+tag);
    return tokens[tag];
  });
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
