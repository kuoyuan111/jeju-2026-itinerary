import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build,generatePages} from './core.mjs';

export const root=fileURLToPath(new URL('../',import.meta.url));
const source=fs.readFileSync(path.join(root,'macao-2027/index.html'),'utf8');
const symbols=source.match(/<svg aria-hidden="true" style="position:absolute;width:0;height:0">[\s\S]*?<\/svg>/)[0];
const sky=source.match(/<svg class="skyline"[\s\S]*?<\/svg>/)[0];
const skin=source.match(/<style>([\s\S]*?)<\/style>/)[1];
export function generate(input,dir){
  return generatePages(input,dir,{symbols,skin,sky,assetRoot:t=>t.id==='jeju-2026'?path.join(root,'assets'):null});
}
if(process.argv[1]===fileURLToPath(import.meta.url))build(generate);
