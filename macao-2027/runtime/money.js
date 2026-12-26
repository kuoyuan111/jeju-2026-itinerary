// Offline currency converter (MOP / HKD / TWD)
const calcDlg=id('calc'), rateKey=(bucket??"")+'macao-2027-rates-v1';
const rateMopTwd=id('rate-mop-twd'), rateHkdMop=id('rate-hkd-mop');
const calcMop=id('calc-mop'), calcHkd=id('calc-hkd'), calcTwd=id('calc-twd'), calcTip=id('calc-tip');
function loadRates(){
 try{
  const r=JSON.parse(localStorage.getItem(rateKey)||'null');
  if(r&&r.mopTwd>0&&r.hkdMop>0){rateMopTwd.value=r.mopTwd;rateHkdMop.value=r.hkdMop}
 }catch(e){}
}
function saveRates(){
 const mopTwd=Math.max(0.1,Number(rateMopTwd.value)||trip.referenceRate);
 const hkdMop=Math.max(0.5,Number(rateHkdMop.value)||1.03);
 try{localStorage.setItem(rateKey,JSON.stringify({mopTwd,hkdMop}))}catch(e){}
 return {mopTwd,hkdMop};
}
let calcSource='mop';
function syncCalc(from){
 calcSource=from;id('calc-status').textContent='';
 const {mopTwd,hkdMop}=saveRates();
 let mop=0,hkd=0,twd=0;
 if(from==='mop'){mop=Math.max(0,Number(calcMop.value)||0);hkd=mop/hkdMop;twd=mop*mopTwd;calcHkd.value=hkd?hkd.toFixed(1):'';calcTwd.value=twd?Math.round(twd):''}
 else if(from==='hkd'){hkd=Math.max(0,Number(calcHkd.value)||0);mop=hkd*hkdMop;twd=mop*mopTwd;calcMop.value=mop?mop.toFixed(2):'';calcTwd.value=twd?Math.round(twd):''}
 else{twd=Math.max(0,Number(calcTwd.value)||0);mop=twd/mopTwd;hkd=mop/hkdMop;calcMop.value=mop?mop.toFixed(2):'';calcHkd.value=hkd?hkd.toFixed(1):''}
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
rateMopTwd.oninput=rateHkdMop.oninput=()=>{syncCalc(calcSource);renderCash();refreshTrip(false)};
for(const b of all('#calc [data-mop]'))b.onclick=()=>{calcMop.value=b.dataset.mop;syncCalc('mop')};
const openCalc=()=>{syncCalc(calcSource);if(typeof calcDlg.showModal==='function')calcDlg.showModal()};
id('calcBtn').onclick=openCalc;
if(id('rides-calc'))id('rides-calc').onclick=openCalc;
id('calc-close').onclick=()=>calcDlg.close();

// Local MOP cash & card quick tracker (#rides)
const cashKey=(bucket??"")+'macao-2027-cash-v1', cashStart=id('cash-start'), cashSummary=id('cash-summary'), cashForm=id('cash-form'), cashList=id('cash-list'), cashCount=id('cash-count'), cashClear=id('cash-clear');
const cashFilter=id('cash-filter'),cashSubmit=cashForm.querySelector('[type=submit]'),cashCancel=id('cash-cancel');
const fields=cashForm.elements;
let cashData={start:1500,items:[]},editingExpense=null;
// Store only the last deletion in memory. New receipts stay ahead of restored ones.
let deleted=null;
const undoCash=id('cash-undo');
function deleteExpenses(items){
 const last=cashData.items.indexOf(items[items.length-1]);
 deleted={items,following:cashData.items[last+1]};
 if(items.includes(editingExpense))resetExpense();
 const removing=new Set(items);
 cashData.items=cashData.items.filter(it=>!removing.has(it));
 saveCash();renderCash();
 undoCash.focus({preventScroll:true});
}
undoCash.onclick=()=>{
 if(!deleted)return;
 const {items,following}=deleted;
 const index=cashData.items.indexOf(following);
 cashData.items.splice(index<0?cashData.items.length:index,0,...items);
 deleted=null;
 if(items.length!==1||cashFilter.value!==items[0].day)cashFilter.value='';
 if(!editingExpense&&!fields.namedItem('item').value&&!fields.amt.value)fields.day.value=cashFilter.value||cashDay();
 saveCash();renderCash();notify('已復原 '+items.length+' 筆花費。');
};
const cashDay=()=>tripIsoDates[getMacaoDateObj().iso]?.toUpperCase()||'D1';
const validAmount=n=>Number.isFinite(n)&&n>=0&&n<=99999999&&Math.abs(n*100-Math.round(n*100))<0.00001;
const validExpense=it=>it&&typeof it.item==='string'&&it.item.trim()&&
 typeof it.day==='string'&&/^D[1-5]$/.test(it.day)&&['cash','card'].includes(it.pay)&&validAmount(it.amt)&&it.amt>0;
function resetExpense(){
 editingExpense=null;
 cashSubmit.textContent='記一筆';cashCancel.hidden=true;
 fields.namedItem('item').value='';fields.amt.value='';
 fields.day.value=cashFilter.value||cashDay();
}
cashCancel.onclick=resetExpense;
cashFilter.onchange=()=>{
 if(!editingExpense)fields.day.value=cashFilter.value||cashDay();
 renderCash();
};
function loadCash(){
 try{
  const c=JSON.parse(localStorage.getItem(cashKey)||'null');
  if(c&&Array.isArray(c.items))cashData={start:validAmount(c.start)?c.start:1500,items:c.items.filter(validExpense)};
 }catch(e){}
 cashStart.value=cashData.start;
}
function saveCash(){
 try{
  localStorage.setItem(cashKey,JSON.stringify(cashData));
  id('cash-error').textContent='';
 }catch(e){id('cash-error').textContent='無法儲存，這次修改只在本頁有效。請先備份。'}
}
function renderCash(){
 const mopTwd=Math.max(0.1,Number(rateMopTwd.value)||trip.referenceRate);
 const visible=cashData.items.filter(it=>!cashFilter.value||it.day===cashFilter.value);
 const sum=(items,pay)=>items.reduce((n,it)=>n+(it.pay===pay?Math.round(it.amt*100):0),0)/100;
 const cashSpent=sum(cashData.items,'cash'),cardSpent=sum(cashData.items,'card');
 const remain=(Math.round(cashData.start*100)-Math.round(cashSpent*100))/100;
 const fmt=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
 const cash=sum(visible,'cash'),card=sum(visible,'card');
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
 const budget=sumRanges(days.map(day=>dayDetails(day).total));
 const remaining=Math.round((budget[1]-cash-card)*100)/100;
 id('cash-compare').textContent='行程預估 MOP '+amount(budget)+' · 已記金額'+
  (remaining<0?'超過上緣 MOP ':'距上緣 MOP ')+fmt(Math.abs(remaining))+'。預估未含機票、住宿、摩天輪與購物。';
 const dashboard=id('spending').querySelector('div');
 dashboard.replaceChildren();
 for(const [day,date] of Object.entries(dayDates)){
  const items=cashData.items.filter(it=>it.day===day.toUpperCase());
  const total=sum(items,'cash')+sum(items,'card');
  const label=items.length?'MOP '+fmt(total)+' · 約 NT$ '+fmt(Math.round(total*mopTwd)):'未記帳';
  dashboard.append(control(date+'　'+label,()=>{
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
 cashClear.hidden=!cashData.items.length;
 undoCash.hidden=!deleted;
 undoCash.textContent=deleted?'復原上次刪除（'+deleted.items.length+' 筆）':'復原刪除';
}
loadCash();resetExpense();renderCash();
cashStart.oninput=()=>{
 if(!cashStart.validity.valid||cashStart.value==='')return;
 cashData.start=Number(cashStart.value);saveCash();renderCash();
};
cashStart.onblur=()=>{cashStart.value=cashData.start};
cashForm.onsubmit=e=>{
 e.preventDefault();
 const fd=new FormData(cashForm);
 const entry={day:fd.get('day'),item:fd.get('item').trim(),amt:Number(fd.get('amt')),pay:fd.get('pay')};
 if(!validExpense(entry)){notify('請確認項目和金額');return}
 if(editingExpense)Object.assign(editingExpense,entry);
 else cashData.items.unshift({...entry,id:Date.now()+'-'+Math.random().toString(36).slice(2,6)});
 if(cashFilter.value)cashFilter.value=entry.day;
 saveCash();resetExpense();renderCash();
 fields.namedItem('item').focus();
};
cashClear.onclick=()=>{if(confirm('清除所有日期的旅途花費紀錄？')){deleteExpenses(cashData.items)}};
