function getMacaoDateObj(){
 const param=new URLSearchParams(location.search).get('now');
 const raw=window.__macaoTestNow||param;
 if(raw){
  const m=String(raw).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if(m)return {y:+m[1],mo:+m[2],d:+m[3],h:+m[4],min:+m[5],iso:m[1]+'-'+m[2]+'-'+m[3]};
 }
 return engine.localTime(trip.zone);
}
const {ids:tripIsoDates,names:tripDayNames}=engine.localDateTable(trip);
function countdown(){
 const cur=getMacaoDateObj(),today=Date.UTC(cur.y,cur.mo-1,cur.d);
 const n=Math.round((Date.parse(trip.start)-today)/86400000);
 const counter=id('countdown');
 if(n<= -trip.days.length){counter.textContent='五天四夜的回憶';return}
 const number=doc.createElement('b');number.textContent=n>0?n:1-n;
 const label=doc.createElement('span');label.textContent=n>0?'出發倒數':'旅程第';
 counter.replaceChildren(label,number,'天');
}
const liveUpdaters=[],overnightChecks=[];
function liveDate(){
 const cur=getMacaoDateObj(), minute=cur.h*60+cur.min;
 const previous=new Date(Date.UTC(cur.y,cur.mo-1,cur.d-1)).toISOString().slice(0,10);
 const day=tripIsoDates[previous];
 if(day&&overnightChecks.some(check=>check(day,minute+1440)))return {day,minute:minute+1440,overnight:true};
 return {day:tripIsoDates[cur.iso],minute,overnight:false};
}
const dayLives=new Map();
for(const day of Object.keys(tripIsoDates).map(k=>tripIsoDates[k])){
 const navBar=id(day)?.querySelector('.day-nav');
 if(!navBar)continue;
 const strip=doc.createElement('div');
 strip.className='day-live js-only';
 strip.hidden=true;
 navBar.after(strip);
 dayLives.set(day,strip);
}
function updateLiveTrip(){
 const {day:todayId,minute:nowMin,overnight}=liveDate();
 markTravelDay(todayId,overnight);
 const banner=id('today-banner');
 let summaryText='';
 for(const fn of liveUpdaters){
  const res=fn(todayId,nowMin);
  if(res)summaryText=res;
 }
 activeMap?.refresh();
 for(const [day,strip] of dayLives){
  if(day!==todayId){strip.hidden=true;strip.replaceChildren();}
 }
 if(!todayId){
  banner.hidden=true;
  banner.replaceChildren();
  return;
 }
 banner.hidden=false;
 banner.replaceChildren();
 const copy=doc.createElement('div');
 const strong=doc.createElement('strong');
 strong.textContent=(overnight?'跨日接續 · ':'📍 今天是 ')+tripDayNames[todayId];
 const span=doc.createElement('span');
 span.textContent=summaryText||'點擊直接查看今天的即時時間表與路線。';
 copy.append(strong,span);
 const link=doc.createElement('a');
 link.href=hashFor(todayId,plan);
 const target=id(todayId).querySelector('.stop[data-live]');
 link.textContent=target?(target.classList.contains('is-now')?'查看這一站 →':'查看下一站 →'):'查看今日行程 →';
 if(target)link.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
  e.preventDefault();
  goToStop(target);
 };
 banner.append(copy,link);
 const strip=dayLives.get(todayId);
 const dwell=typeof getDayDwell==='function'?getDayDwell(todayId):null;
 if(strip&&(target||dwell)){
  strip.replaceChildren();
  const sCopy=doc.createElement('div');
  sCopy.className='day-live-copy';
  const sStrong=doc.createElement('strong');
  sStrong.textContent=(overnight?'跨日接續 · ':'📍 現在行程 · ')+tripDayNames[todayId];
  const sSpan=doc.createElement('span');
  sSpan.textContent=summaryText||'今日預定行程已結束。';
  sCopy.append(sStrong,sSpan);
  strip.append(sCopy);
  if(dwell){
   const dPill=doc.createElement('div');
   dPill.className='day-live-dwell';
   dPill.dataset.state=dwell.status;
   dPill.textContent='💧 換妥 '+dwell.start+' · 期限 '+tripTime(dwell.deadline)+' · '+dwell.pill;
   strip.append(dPill);
  }
  const actions=doc.createElement('div');
  actions.className='day-live-actions';
  if(target){
   const goBtn=doc.createElement('button');
   goBtn.type='button';
   goBtn.textContent='定位到這一站 ↓';
   goBtn.onclick=()=>goToStop(target);
   actions.append(goBtn);
  }
  let taxiKey=target?.querySelector('[data-place]')?.dataset.place;
  if(!taxiKey&&target){
   const list=activeStops(todayId),idx=list.indexOf(target);
   for(let i=idx+1;i<list.length&&!taxiKey;i++)taxiKey=list[i].querySelector('[data-place]')?.dataset.place;
  }
  if(taxiKey&&taxiCards[taxiKey]){
   const tBtn=doc.createElement('button');
   tBtn.type='button';
   tBtn.className='day-live-taxi';
   tBtn.textContent='司機卡 · '+places[taxiKey][0];
   tBtn.onclick=()=>showTaxiCard(taxiKey);
   actions.append(tBtn);
  }
  if(actions.childElementCount)strip.append(actions);
  strip.hidden=false;
 }else if(strip){
  strip.hidden=true;
  strip.replaceChildren();
 }
}
all('[data-choice],[data-afternoon]').forEach(btn=>btn.addEventListener('click',()=>{
 if(btn.getAttribute('aria-pressed')==='true')return;
 const {d3,d4}=trip.plans.find(p=>p.id===plan).choices;
 const {choice,afternoon,day}=btn.dataset;
 if(afternoon||day==='mon'&&choice!=='dual'){
  // Keep the two single-museum Mondays independent of Sunday's late-show route.
  const sun=afternoon||(!['dual','early'].includes(d3)&&d3)||'regular';
  const mon=(afternoon?d4:choice)==='race'?'race':'regular';
  plan=trip.plans.find(p=>(p.choices.d3||'regular')===sun&&(p.choices.d4||'regular')===mon).id;
 }else plan=choice;
 mark();
 try{history.replaceState(null,'',hashFor(dest,plan))}catch(e){location.hash=hashFor(dest,plan)}
 const m={regular:'週一吃黃枝記，逛科學館',dual:'週日吃旋轉午餐，週一逛兩館',race:'週一午餐後逛賽車館',early:'下午場備案，週一逛科學館'};
 notify(afternoon?btn.querySelector("strong").textContent+" · 17:50 金映閣":m[choice]);
}));
all('a[href^="#"]').forEach(el=>el.addEventListener('click',e=>{
 if(location.hash===el.getAttribute('href')){e.preventDefault();render(false)}
}));
id('topbtn').onclick=()=>window.scrollTo(0,0);
const fontKey=(bucket??"")+'macau-2027-large-text';
try{lastBig=localStorage.getItem(fontKey)==='true'}catch(e){}
id('larger').onclick=()=>{
 lastBig=!lastBig;
 renderActions();
 try{localStorage.setItem(fontKey,String(lastBig))}catch(e){}
};
id('print').onclick=()=>window.print();
const checklist=all('.checks input');
const progress=doc.createElement('button');
progress.className='check-progress js-only';
progress.type='button';
progress.onclick=()=>jumpTo($('.checks').parentElement);
$('#prep .pagehead').append(progress);
const checkFilter=doc.createElement('button'),checkStatus=doc.createElement('span');
checkFilter.type='button';
checkFilter.id='check-filter';checkFilter.className='js-only';
checkFilter.setAttribute('aria-pressed','false');
checkStatus.id='check-status';checkStatus.setAttribute('role','status');
$('.checks').before(checkFilter,checkStatus);
checkFilter.onclick=()=>{
 const active=checkFilter.getAttribute('aria-pressed')!=='true';
 checkFilter.setAttribute('aria-pressed',String(active));
 updateProgress();
};
function updateProgress(){
 const done=checklist.filter(box=>box.checked).length;
 const filtered=checkFilter.getAttribute('aria-pressed')==='true';
 progress.textContent='行前清單　'+done+' / '+checklist.length;
 checkStatus.textContent=done===checklist.length?'已全部確認':'還有 '+(checklist.length-done)+' 項';
 checkFilter.textContent=filtered?'顯示全部':'只看未完成';
 for(const box of checklist)box.closest('label').classList.toggle('checked-away',filtered&&box.checked);
}

const storeKey=(bucket??"")+'macau-2027-v1-'+(own?'family':'travel');
try{
 const states=JSON.parse(localStorage.getItem(storeKey)||'[]');
 checklist.forEach((x,i)=>x.checked=states[i]===true);
 localStorage.setItem(storeKey, JSON.stringify(checklist.map(x=>x.checked)));
 id('saveinfo').textContent='勾選只存在這台裝置的瀏覽器，不會傳給其他人。';
}catch(e){}
updateProgress();
checklist.forEach(box=>box.onchange=()=>{
 updateProgress();
 try{localStorage.setItem(storeKey,JSON.stringify(checklist.map(x=>x.checked)))}
 catch(e){id('saveinfo').textContent='目前的瀏覽器無法儲存進度，關閉網頁後會重設。'}
});
// Accessible text targets for small labels on the twelve embedded maps.
for(const map of all('figure .map')){
 const pins=map.querySelectorAll('a.pin');
 const index=doc.createElement('details');
 index.className='map-index';
 const summary=doc.createElement('summary');
 summary.textContent='地點清單 · '+pins.length+' 處';
 summary.append($('.meal-options summary .ico').cloneNode(true));
 const nav=doc.createElement('nav');
 nav.setAttribute('aria-label',map.dataset.name+' Google 地圖連結');
 for(const pin of pins){
  const a=doc.createElement('a');
  a.href=pin.href;a.textContent=pin.title;a.target='_blank';a.rel='noopener noreferrer';
  nav.append(a);
 }
 index.append(summary,nav);
 map.closest('figure').querySelector('figcaption').after(index);
}
