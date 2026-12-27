// Private local-only booking vault (#prep) + UTF-8 Base64 transfer backup
const vaultKey=(bucket??"")+'macao-2027-vault-v1', vaultInputs=all('[data-vault]'), vaultStatus=id('vault-status');
const packingKey=(bucket??'')+'macao-2027-packing-'+(own?'family':'travel');
const packing=packingList(engine,packingKey,id('vault-box'));
const loadVault=bookingFields(vaultInputs,vaultKey,'vault',vaultStatus);
function readVault(){
 const out={};
 for(const el of vaultInputs)if(el.value.trim())out[el.dataset.vault]=el.value;
 return out;
}
const encodeB64=obj=>{
 const bytes=new TextEncoder().encode(JSON.stringify(obj));
 let bin='';for(const b of bytes)bin+=String.fromCharCode(b);
 return btoa(bin);
};
const decodeB64=str=>{
 const bin=atob(str.trim()), bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
};
const includeClock=doc.createElement('input'),clockLabel=doc.createElement('label');
includeClock.type='checkbox';includeClock.id='backup-clocks';includeClock.autocomplete='off';
clockLabel.className='diary-choice';
clockLabel.append(includeClock,'備份所有方案的實際到離時間');
id('backup-diary').closest('label').after(clockLabel);
function backupCode(){
 const clocks=includeClock.checked?Object.fromEntries([...clockBackups].map(([k,c])=>[k,c.snapshot()])):undefined;
 const notes=id('backup-diary').checked?Object.fromEntries([...journals].map(([day,{input}])=>[day,input.value])):undefined;
 return encodeB64({v:2,tripId:trip.id,vault:readVault(),cash:cashData,rates:currentRates,checks:checklist.map(x=>x.checked),kit:[...packed],stars:[...favorites],notes,clocks,packing:packing.snapshot()});
}
function resolveBookings(){
 if(!vaultInputs.some(el=>el.hasAttribute('data-conflict')))return true;
 vaultStatus.textContent='請先處理另一分頁的備忘變更。';
 return false;
}
id('vault-export').onclick=()=>{if(resolveBookings())copyText(backupCode(),'已複製未加密的私人備份碼，請勿公開。')};
id('vault-download').onclick=()=>{
 if(!resolveBookings())return;
 if(!confirm('備份檔未加密，可能含訂位與醫療聯絡資料。確定儲存到這台裝置？'))return;
 const a=doc.createElement('a');
 a.href=URL.createObjectURL(new Blob([backupCode()],{type:'text/plain'}));
 a.download='macao-private-'+getMacaoDateObj().iso+'.txt';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
const importBox=id('vault-import-box'),importText=id('vault-import-text'),importFile=id('vault-file');
function closeImport(){
 importBox.hidden=true;importText.value='';importFile.value='';
}
id('vault-import-toggle').onclick=()=>{
 if(!importBox.hidden){closeImport();return}
 importBox.hidden=false;importText.focus();
};
id('vault-import-cancel').onclick=closeImport;
importText.oninput=()=>{importFile.value=''};
importFile.onchange=()=>{importText.value=''};
function parseBackup(code){
 if(code.length>4194304)throw new Error('Backup too large');
 const data=decodeB64(code);
 if(Object.hasOwn(data,'tripId')&&data.tripId!==trip.id)throw new Error('Different trip');
 const {v,vault,cash,rates,checks}=data;
 const kit=v===2?data.kit:undefined,notes=v===2?data.notes:undefined;
 const stars=v===2?data.stars:undefined;
 const clocks=v===2?data.clocks:undefined;
 const personalPack=v===2?data.packing:undefined;
 if(personalPack!==undefined&&!engine.validPacking(personalPack))throw Error('Invalid packing list');
 if(clocks!==undefined){
  if(data.tripId!==trip.id||!clocks||typeof clocks!=='object'||Array.isArray(clocks))throw Error('Clock set mismatch');
  // v3.6 had all the same schedules except these three Sunday afternoons.
  const added=['d3-art','d3-photo','d3-rest'];
  const size=Object.keys(clocks).length;
  const legacy=size===clockBackups.size-added.length&&added.every(k=>!Object.hasOwn(clocks,k));
  if(!legacy&&size!==clockBackups.size)throw Error('Clock set mismatch');
  for(const [k,c] of clockBackups){
   if(legacy&&added.includes(k))continue;
   const entry=clocks[k];
   if(entry?.signature!==c.signature||!c.valid(entry.actual))throw Error('Clock mismatch');
   clocks[k]={signature:c.signature,actual:entry.actual};
  }
 }
 const placeKeys=new Set(favoriteRows.map(row=>row.key));
 if(stars!==undefined&&(!Array.isArray(stars)||!stars.every(k=>placeKeys.has(k))))throw new Error('Invalid favorites');
 const allowed=new Set(dayKits.flatMap(({boxes})=>boxes.map(box=>box.value)));
 if(v===2&&(!Array.isArray(kit)||!kit.every(item=>allowed.has(item))))throw new Error('Invalid checklist');
 if(notes!==undefined&&(!notes||typeof notes!=='object'||Array.isArray(notes)||
    Object.keys(notes).length!==journals.size||![...journals.keys()].every(day=>typeof notes[day]==='string'))){
  throw new Error('Invalid diary');
 }
 const keys=vaultInputs.map(el=>el.dataset.vault);
 if(![1,2].includes(v)||!vault||typeof vault!=='object'||Array.isArray(vault)||
    !Object.entries(vault).every(([key,value])=>keys.includes(key)&&typeof value==='string')||
    !validAmount(cash?.start)||!Array.isArray(cash.items)||!cash.items.every(validExpense)||
    !validRates(rates)||
    !Array.isArray(checks)||!checks.length||checks.length>checklist.length||!checks.every(x=>typeof x==='boolean')){
  throw new Error('Invalid backup');
 }
 if(cash.limits!==undefined&&!validLimits(cash.limits))throw Error('Invalid daily limit');
 const items=cash.items.map(({day,item,amt,pay},i)=>({id:String(i),day,item,amt,pay}));
 return {vault,kit,notes,stars,clocks,personalPack,cash:{start:cash.start,items,limits:cash.limits??cashData.limits??{}},rates:{mopTwd:rates.mopTwd,hkdMop:rates.hkdMop},
  checks:checklist.map((box,i)=>checks[i]??box.checked)};
}
// Snapshot first. A quota failure must not be reported as a successful restore.
function persistBackup(data){
 const entries=[[vaultKey,data.vault],[cashKey,data.cash],[rateKey,data.rates],[storeKey,data.checks]];
 if(data.personalPack)entries.push([packingKey,data.personalPack]);
 if(data.clocks)for(const [k,c] of clockBackups)if(data.clocks[k])entries.push([c.storageKey,data.clocks[k]]);
 if(data.stars)entries.push([favoritesKey,data.stars]);
 if(data.kit)entries.push([dayKitKey,data.kit]);
 if(data.notes)for(const [day,text] of Object.entries(data.notes))entries.push([journalPrefix+day,text]);
 const before=entries.map(([key])=>localStorage.getItem(key));
 let written=0;
 try{
  for(const [key,value] of entries){localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value));written++}
 }catch(error){
  while(written){
   const i=--written,key=entries[i][0];
   if(before[i]===null)localStorage.removeItem(key);
   else localStorage.setItem(key,before[i]);
  }
  throw error;
 }
}
id('vault-import-apply').onclick=async()=>{
 const file=importFile.files[0];
 let data;
 try{
  if(file?.size>4194304)throw new Error('Backup too large');
  const code=file?await file.text():importText.value;
  if(importBox.hidden||file!==importFile.files[0])return;
  data=parseBackup(code);
 }catch{
  vaultStatus.textContent='備份格式錯誤或資料不完整，未覆蓋本機資料。';return;
 }
 const summary='訂房與聯絡備忘 '+Object.keys(data.vault).length+' 欄、花費 '+data.cash.items.length+
  ' 筆、每日預算、清單勾選 '+data.checks.filter(Boolean).length+' 項及匯率。'+
  (data.stars?'將取代收藏 '+data.stars.length+' 筆。':'保留本機收藏。')+
  (data.kit?'將取代每日出門清單。':'保留每日出門清單。')+
  (data.personalPack?'將取代個人打包清單 '+data.personalPack.length+' 項。':'保留個人打包清單。')+
  (data.notes?'將取代五天日記，含空白日。':'保留本機日記。')+
  (data.clocks?'將取代備份內各方案的實際到離時間，含空白紀錄。備份未列的方案保留原紀錄。':'保留本機校時。');
 if(!confirm(summary+'\n將取代目前的備忘、帳本、清單與匯率，確定匯入？'))return;
 try{persistBackup(data)}catch{
  vaultStatus.textContent='儲存失敗，請保留原備份並檢查瀏覽器儲存空間。';return;
 }
 if(data.personalPack)packing.load();
 loadVault();loadRates();syncCalc(calcSource);refreshTrip(false);
 deleted=null;loadCash();cashFilter.value='';receiptSearch.reset();resetExpense();renderCash();
 id('cash-error').textContent='';
 checklist.forEach((box,i)=>box.checked=data.checks[i]);
 if(data.stars){favorites=new Set(data.stars);reflectFavorites();renderFavorites()}
 if(data.kit){packed=new Set(data.kit);refreshKits()}
 if(data.notes)for(const [day,{input,status}] of journals){
  input.value=data.notes[day];status.textContent='已從私人備份還原。';
 }
 if(data.clocks)for(const [k,c] of clockBackups)if(data.clocks[k])c.restore(data.clocks[k].actual);
 updateProgress();closeImport();id('recap').open=false;
 vaultStatus.textContent='已匯入。'+summary;
 notify('已匯入本機備份。');
};
