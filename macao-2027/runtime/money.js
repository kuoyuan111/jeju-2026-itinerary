// Offline currency converter (MOP / HKD / TWD)
const calcDlg=id('calc'), rateKey=(bucket??"")+'macao-2027-rates-v1';
const rateMopTwd=id('rate-mop-twd'), rateHkdMop=id('rate-hkd-mop');
const calcMop=id('calc-mop'), calcHkd=id('calc-hkd'), calcTwd=id('calc-twd'), calcTip=id('calc-tip');
let currentRates={mopTwd:trip.referenceRate,hkdMop:trip.secondaryRate};
const validRates=r=>Number.isFinite(r?.mopTwd)&&r.mopTwd>=0.1&&Number.isFinite(r?.hkdMop)&&r.hkdMop>=0.5;
function displayRates(){
 rateMopTwd.value=currentRates.mopTwd;rateHkdMop.value=currentRates.hkdMop;
}
function loadRates(){
 try{
  const r=JSON.parse(localStorage.getItem(rateKey)||'null');
  currentRates=validRates(r)?{mopTwd:r.mopTwd,hkdMop:r.hkdMop}:{mopTwd:trip.referenceRate,hkdMop:trip.secondaryRate};
 }catch{}
 displayRates();
}
let calcSource='mop';
for(const input of [rateMopTwd,rateHkdMop,calcHkd,calcTwd,calcMop])input.step='any';
function syncCalc(from,save=false){
 calcSource=from;id('calc-status').textContent='';
 const mopTwd=rateMopTwd.valueAsNumber,hkdMop=rateHkdMop.valueAsNumber;
 const fields={mop:calcMop,hkd:calcHkd,twd:calcTwd};
 const valid=validRates({mopTwd,hkdMop});
 id('calc-log').disabled=!valid||!fields[from].validity.valid;
 if(!valid||!fields[from].validity.valid){
  for(const [key,field] of Object.entries(fields))if(key!==from)field.value='';
  calcTip.textContent=valid?'請輸入非負數金額。':'匯率尚未填妥。帳本和預算仍使用上次有效的匯率。';
  if(!valid)return;
 }
 if(save){
  currentRates={mopTwd,hkdMop};
  try{localStorage.setItem(rateKey,JSON.stringify(currentRates))}
  catch{id('calc-status').textContent='匯率只在本頁有效。'}
 }
 if(!fields[from].validity.valid)return;
 const amounts=engine.convert(trip,Math.max(0,Number(fields[from].value)||0),from.toUpperCase(),mopTwd,hkdMop);
 const {MOP:mop=0,HKD:hkd=0,TWD:twd=0}=amounts;
 if(from!=='mop')calcMop.value=mop?mop.toFixed(2):'';
 if(from!=='hkd')calcHkd.value=hkd?hkd.toFixed(1):'';
 if(from!=='twd')calcTwd.value=twd?Math.round(twd):'';
 const diffMop=Math.max(0,mop*(hkdMop-1));
 const diffTwd=Math.round(diffMop*mopTwd);
 calcTip.textContent=mop>0
  ?'以目前匯率算，若這筆直接付港幣按 1:1 計算，比先換澳門幣多花約 MOP '+diffMop.toFixed(1)+'（約 NT$ '+diffTwd+'）。'
  :'輸入任一幣別金額即可即時離線換算。';
}
loadRates();syncCalc('mop');
calcMop.oninput=()=>syncCalc('mop');
calcHkd.oninput=()=>syncCalc('hkd');
calcTwd.oninput=()=>syncCalc('twd');
rateMopTwd.oninput=rateHkdMop.oninput=()=>{syncCalc(calcSource,true);renderCash();refreshTrip(false)};
for(const b of all('#calc [data-mop]'))b.onclick=()=>{calcMop.value=b.dataset.mop;syncCalc('mop')};
const openCalc=()=>{syncCalc(calcSource);if(typeof calcDlg.showModal==='function')calcDlg.showModal()};
id('calcBtn').onclick=openCalc;
if(id('rides-calc'))id('rides-calc').onclick=openCalc;
id('calc-close').onclick=()=>calcDlg.close();
calcDlg.addEventListener('close',()=>{displayRates();syncCalc(calcSource)});
window.addEventListener('storage',e=>{
 if(e.key!==rateKey&&e.key!==null)return;
 loadRates();syncCalc(calcSource);renderCash();refreshTrip(false);
 if(calcDlg.open)id('calc-status').textContent='匯率已由另一分頁更新。';
});

// Local MOP cash & card quick tracker (#rides)
const cashKey=(bucket??"")+'macao-2027-cash-v1', cashStart=id('cash-start'), cashSummary=id('cash-summary'), cashForm=id('cash-form'), cashList=id('cash-list'), cashCount=id('cash-count'), cashClear=id('cash-clear');
const cashFilter=id('cash-filter'),cashSubmit=cashForm.querySelector('[type=submit]'),cashCancel=id('cash-cancel');
const fields=cashForm.elements;
let cashData={start:1500,items:[]},editingExpense=null;
// Store only the last deletion in memory. New receipts stay ahead of restored ones.
let deleted=null;
const undoCash=id('cash-undo');
function deleteExpenses(items){
 if(!syncLedger())return;
 if(!items.length)return;
 deleted={items,order:cashData.items,filter:cashFilter.value};
 if(items.includes(editingExpense))resetExpense();
 const removing=new Set(items);
 cashData.items=cashData.items.filter(it=>!removing.has(it));
 saveCash();renderCash();
 undoCash.focus({preventScroll:true});
}
undoCash.onclick=()=>{
 if(!deleted||!syncLedger())return;
 const {items,order,filter}=deleted;
 const original=new Set(order);
 cashData.items=[...cashData.items.filter(it=>!original.has(it)),...order];
 deleted=null;
 cashFilter.value=filter;
 if(!editingExpense&&!fields.namedItem('item').value&&!fields.amt.value)fields.day.value=cashFilter.value||cashDay();
 saveCash();renderCash();notify('已復原 '+items.length+' 筆花費。');
};
const cashDay=()=>tripIsoDates[getMacaoDateObj().iso]?.toUpperCase()||'D1';
const validAmount=n=>Number.isFinite(n)&&n>=0&&n<=99999999&&Math.abs(n*100-Math.round(n*100))<0.00001;
const validLimits=limits=>limits&&typeof limits==='object'&&!Array.isArray(limits)&&
 Object.entries(limits).every(([k,v])=>/^D[1-5]$/.test(k)&&validAmount(v));
const validExpense=it=>it&&typeof it.item==='string'&&it.item.trim()&&
 typeof it.day==='string'&&/^D[1-5]$/.test(it.day)&&['cash','card'].includes(it.pay)&&validAmount(it.amt)&&it.amt>0;
function resetExpense(){
 editingExpense=null;
 if(cashSubmit.disabled)id('cash-error').textContent='';
 cashSubmit.disabled=false;
 cashSubmit.textContent='記一筆';cashCancel.hidden=true;
 fields.namedItem('item').value='';fields.amt.value='';
 fields.day.value=cashFilter.value||cashDay();
 updateCashPreview();
}
cashCancel.onclick=resetExpense;
cashFilter.onchange=()=>{
 if(!editingExpense&&!fields.amt.value&&!fields.namedItem('item').value)fields.day.value=cashFilter.value||cashDay();
 renderCash();
};
let cashVersion=null,cashTemporary=false;
function loadCash(){
 try{
  cashVersion=localStorage.getItem(cashKey);
  const c=JSON.parse(cashVersion||'null');
  cashData={start:validAmount(c?.start)?c.start:1500,items:Array.isArray(c?.items)?c.items.filter(validExpense):[]};
  cashData.limits=validLimits(c?.limits)?c.limits:{};
  cashTemporary=false;
 }catch{cashTemporary=true}
 cashStart.value=cashData.start;
}
function syncLedger(){
 try{
  if(localStorage.getItem(cashKey)===cashVersion)return true;
 }catch{return true}
 if(cashTemporary){
  id('cash-error').textContent='這裡有尚未儲存的花費，另一分頁也有變更。請先匯出明細，重新整理後再核對。';
  return false;
 }
 loadCash();deleted=null;
 if(editingExpense){
  const updated=cashData.items.find(it=>it.id&&it.id===editingExpense.id);
  if(updated&&JSON.stringify(updated)===JSON.stringify(editingExpense))editingExpense=updated;
  else{
   cashSubmit.disabled=true;
   id('cash-error').textContent='另一分頁已修改或刪除這一筆，暫停送出。請核對草稿後取消修改，再重新選取。';
  }
 }
 renderCash();
 notify('已讀取另一分頁的最新帳目，請核對。');
 return false;
}
window.addEventListener('storage',event=>{
 if(event.key===cashKey||event.key===null)syncLedger();
});
window.addEventListener('pageshow',syncLedger);
function saveCash(){
 try{
  const text=JSON.stringify(cashData);
  localStorage.setItem(cashKey,text);
  cashVersion=text;cashTemporary=false;
  if(!cashSubmit.disabled)id('cash-error').textContent='';
 }catch(e){cashTemporary=true;id('cash-error').textContent='無法儲存，這次修改只在本頁有效。請先備份。'}
}
const budgetRow=doc.createElement('label'),customLimit=doc.createElement('input');
budgetRow.className='cash-budget-row';
customLimit.id='cash-limit';customLimit.type='number';customLimit.min='0';customLimit.max='99999999';
customLimit.step='0.01';customLimit.inputMode='decimal';customLimit.autocomplete='off';
budgetRow.append('自訂當日預算（MOP）',customLimit);
cashFilter.parentElement.after(budgetRow);
customLimit.oninput=()=>{
 if(!cashFilter.value||!customLimit.validity.valid||!syncLedger())return;
 cashData.limits??={};
 if(customLimit.value==='')delete cashData.limits[cashFilter.value];
 else cashData.limits[cashFilter.value]=customLimit.valueAsNumber;
 saveCash();renderCash();
};
customLimit.onblur=()=>{customLimit.value=cashData.limits?.[cashFilter.value]??''};
const cashPresets=doc.createElement('div');
cashPresets.className='cash-presets js-only';
cashPresets.setAttribute('role','group');
cashPresets.setAttribute('aria-label','常用花費項目');
const cashPreview=doc.createElement('p');
cashPreview.id='cash-preview';cashPreview.className='cash-preview js-only';cashPreview.setAttribute('aria-live','polite');
function updateCashPreview(){
 const itemVal=fields.namedItem('item').value.trim();
 for(const b of cashPresets.children)b.setAttribute('aria-pressed',String(itemVal===b.textContent));
 const amt=fields.amt.valueAsNumber;
 cashPreview.textContent=Number.isFinite(amt)&&amt>0
  ?'約 NT$ '+Math.round(amt*currentRates.mopTwd).toLocaleString('en-US')
  :'';
}
for(const label of ['的士','蛋塔','小吃','正餐','飲品','門票','手信']){
 const chip=doc.createElement('button');
 chip.type='button';chip.textContent=label;chip.setAttribute('aria-pressed','false');
 chip.onclick=()=>{
  fields.namedItem('item').value=label;
  updateCashPreview();
  fields.amt.focus();
 };
 cashPresets.append(chip);
}
cashForm.before(cashPresets);
cashForm.after(cashPreview);
fields.namedItem('item').addEventListener('input',updateCashPreview);
fields.amt.addEventListener('input',updateCashPreview);
const splitBill=billSplit(id('cash-compare'),engine,trip.currency);
const receiptSearch=receiptFilter(id('cash-total'),renderCash);
function renderCash(){
 updateCashPreview();
 const mopTwd=currentRates.mopTwd;
 const scopeItems=cashData.items.filter(it=>!cashFilter.value||it.day===cashFilter.value);
 const visible=scopeItems.filter(receiptSearch.matches);
 receiptSearch.update(visible.length,scopeItems.length);
 const sum=(items,pay)=>items.reduce((n,it)=>n+(it.pay===pay?Math.round(it.amt*100):0),0)/100;
 const cashSpent=sum(cashData.items,'cash'),cardSpent=sum(cashData.items,'card');
 const remain=(Math.round(cashData.start*100)-Math.round(cashSpent*100))/100;
 const fmt=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
 const cash=sum(visible,'cash'),card=sum(visible,'card');
 splitBill(cash+card);
 id('cash-total').textContent=(cashFilter.value||'全程')+' · '+visible.length+' 筆 · MOP '+fmt(cash+card)+
  '（約 NT$ '+fmt(Math.round((cash+card)*mopTwd))+'）\n現金 '+fmt(cash)+' / 刷卡 '+fmt(card);
 cashSummary.replaceChildren();
 const stats=[
  ['現金剩餘','MOP '+fmt(remain),remain<300],
  ['已花現金','MOP '+fmt(cashSpent),false],
  ['已刷卡','MOP '+fmt(cardSpent)+'（約 NT$ '+Math.round(cardSpent*mopTwd).toLocaleString('en-US')+'）',false]
 ];
 for(const [lbl,val,low] of stats){
  const box=doc.createElement('div');box.className='cash-stat'+(low?' low':'');
  const s=doc.createElement('small');s.textContent=lbl;
  const st=doc.createElement('strong');
  const split=val.indexOf('（');
  if(split<0)st.textContent=val;
  else{
   const converted=doc.createElement('span');converted.className='converted';converted.textContent=val.slice(split);
   st.append(val.slice(0,split),converted);
  }
  box.append(s,st);cashSummary.append(box);
 }
 const days=cashFilter.value?[cashFilter.value.toLowerCase()]:Object.keys(dayDates);
 const ranges=days.map(day=>dayDetails(day).total);
 const budget=sumRanges(ranges);
 const custom=days.filter(day=>cashData.limits?.[day.toUpperCase()]!=null);
 const ceiling=days.reduce((n,day,i)=>n+Math.round((cashData.limits?.[day.toUpperCase()]??ranges[i][1])*100),0)/100;
 const remaining=Math.round((ceiling-sum(scopeItems,'cash')-sum(scopeItems,'card'))*100)/100;
 budgetRow.hidden=!cashFilter.value;
 if(doc.activeElement!==customLimit)customLimit.value=cashData.limits?.[cashFilter.value]??'';
 customLimit.placeholder='預估上限 '+fmt(budget[1]);
 id('cash-compare').textContent=(receiptSearch.active()?'預算依所選日期的全部支出計算。':'')+'行程預估 MOP '+amount(budget)+' · 已記金額'+
  (remaining<0?'超過上緣 MOP ':'距上緣 MOP ')+fmt(Math.abs(remaining))+'。預估未含機票、住宿、備選景點與購物。';
 if(custom.length)id('cash-compare').textContent='自訂預算 MOP '+fmt(ceiling)+' · '+
  (remaining<0?'已超過 MOP ':'剩餘 MOP ')+fmt(Math.abs(remaining))+'。'+
  (custom.length<days.length?'未設定的日期按行程預估上限計。':'')+
  (receiptSearch.active()?'含未顯示的帳目。':'')+'原行程預估 MOP '+amount(budget)+'。';
 const dashboard=id('spending').querySelector('div');
 dashboard.replaceChildren();
 for(const [day,date] of Object.entries(dayDates)){
  const items=cashData.items.filter(it=>it.day===day.toUpperCase());
  const total=sum(items,'cash')+sum(items,'card');
  const label=items.length?'MOP '+fmt(total)+' · 約 NT$ '+fmt(Math.round(total*mopTwd)):'未記帳';
  const limit=cashData.limits?.[day.toUpperCase()];
  const target=limit==null?'':' · 預算 '+fmt(limit)+(total>limit?'（超支）':'');
  dashboard.append(control(date+'　'+label+target,()=>{
   cashFilter.value=day.toUpperCase();cashFilter.onchange();id('spending').open=false;
   cashFilter.focus();
  }));
 }
 cashList.replaceChildren();
 for(const it of visible){
  const li=doc.createElement('li');
  const tag=doc.createElement('span');tag.className='cash-tag'+(it.pay==='card'?' card':'');
  tag.textContent=it.day+' · '+(it.pay==='card'?'刷卡':'現金');
  const name=doc.createElement('button');name.type='button';name.className='cash-name';name.textContent=it.item+' · 修改';
  name.onclick=()=>{
   if(cashSubmit.disabled)return notify('請先核對草稿並取消修改。');
   editingExpense=it;cashSubmit.textContent='儲存修改';cashCancel.hidden=false;
   for(const key of ['day','item','amt','pay'])fields.namedItem(key).value=it[key];
   fields.namedItem('item').focus();
  };
  const amt=doc.createElement('span');amt.className='cash-amt';amt.textContent='MOP '+fmt(it.amt);
  const del=doc.createElement('button');del.type='button';del.className='cash-del';del.textContent='✕';del.setAttribute('aria-label','刪除 '+it.item);
  del.onclick=()=>deleteExpenses([it]);
  li.append(tag,name,amt,del);cashList.append(li);
 }
 cashCount.textContent=cashData.items.length?'共 '+cashData.items.length+' 筆紀錄（僅存本機）':'尚未記帳';
 id('cash-csv').disabled=!visible.length;
 id('cash-csv').onclick=()=>exportLedger(visible,mopTwd);
 cashClear.hidden=!visible.length;
 const scope=(cashFilter.value||'全程')+(receiptSearch.active()?'篩選後':'');
 cashClear.textContent='清除'+scope+'所列 '+visible.length+' 筆';
 cashClear.onclick=()=>{
  if(visible.length&&confirm('清除「'+scope+'」目前列出的 '+visible.length+' 筆花費？'))deleteExpenses(visible);
 };
 undoCash.hidden=!deleted;
 undoCash.textContent=deleted?'復原上次刪除（'+deleted.items.length+' 筆）':'復原刪除';
}
loadCash();resetExpense();renderCash();
cashStart.oninput=()=>{
 if(!syncLedger()||!cashStart.validity.valid||cashStart.value==='')return;
 cashData.start=Number(cashStart.value);saveCash();renderCash();
};
cashStart.onblur=()=>{cashStart.value=cashData.start};
cashForm.onsubmit=e=>{
 e.preventDefault();
 if(!syncLedger()||cashSubmit.disabled)return;
 const fd=new FormData(cashForm);
 const entry={day:fd.get('day'),item:fd.get('item').trim(),amt:Number(fd.get('amt')),pay:fd.get('pay')};
 if(!validExpense(entry)){notify('請確認項目和金額');return}
 if(editingExpense)Object.assign(editingExpense,entry);
 else cashData.items.unshift({...entry,id:Date.now()+'-'+Math.random().toString(36).slice(2,6)});
 if(cashFilter.value)cashFilter.value=entry.day;
 if(!receiptSearch.matches(entry))receiptSearch.reset();
 saveCash();resetExpense();renderCash();
 fields.namedItem('item').focus();
};

const backToDay=control('',null);
backToDay.hidden=true;backToDay.className='outside day-spend';backToDay.id='cash-back';
cashPreview.after(backToDay);
function openDayCash(day){
 // Prepare the filter before publishing the URL. Wait for the panel only to focus and scroll.
 const draft=editingExpense||fields.amt.value||fields.namedItem('item').value;
 if(!draft){
  receiptSearch.reset();
  cashFilter.value=day.toUpperCase();
  cashFilter.onchange();
 }
 const show=()=>{
  if(draft)notify('已保留未送出的帳目與日期。請先完成或取消。');
  backToDay.hidden=false;
  backToDay.textContent='回到 '+dayDates[day]+' 行程';
  backToDay.onclick=()=>{backToDay.hidden=true;location.hash=hashFor(day,plan)};
  const input=fields.namedItem('item');
  input.focus({preventScroll:true});
  cashForm.scrollIntoView({block:'center'});
 };
 if(dest==='rides')show();
 else{
  window.addEventListener('hashchange',()=>{if(dest==='rides')show()},{once:true});
  location.hash=hashFor('rides',plan);
 }
}
window.addEventListener('hashchange',()=>{if(dest!=='rides')backToDay.hidden=true});
