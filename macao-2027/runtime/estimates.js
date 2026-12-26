const planNames=Object.fromEntries(trip.plans.map(p=>[p.id,p.name]));
const dayDates=engine.localDateTable(trip).labels;
const sumRanges=engine.sumRanges;
const estimateRate=()=>currentRates.mopTwd;
function amount(range,twd=false){
 const formatted=range.map(v=>twd?Math.round(v*estimateRate()).toLocaleString('en-US'):
  v.toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2}));
 return [...new Set(formatted)].join('–');
}
function activeStops(day){
 return Array.from(id(day).querySelectorAll('.schedule .stop')).filter(el=>!el.closest('.variant[hidden]'));
}
const stopQuery=id('stop-query'),stopResults=id('stop-results'),stopCount=id('stop-count');
function findStops(){
 const query=stopQuery.value.trim();
 stopResults.replaceChildren();stopCount.textContent='';
 id('stop-clear').hidden=!query;
 if(!query){id('other-plans')?.remove();return}
 const match=engine.stopQuery(query,trip.places);
 const days=engine.schedule(trip,plan).days;
 for(const [i,d] of days.entries()){
  const date=dayDates[d.id];
  for(const [j,stop] of activeStops(d.id).entries()){
   const name=stop.querySelector('h4').textContent;
   const time=stop.querySelector('.when time').textContent;
   const key=stop.querySelector('[data-place]')?.dataset.place;
   const card=taxiCards[key];
   if(!match(d,i+1,d.stops[j],time))continue;
   const li=doc.createElement('li'),jump=doc.createElement('button'),meta=doc.createElement('small');
   meta.textContent=date+' · '+time;
   jump.type='button';jump.append(meta,name);
   jump.onclick=()=>goToStop(stop);
   li.append(jump);
   if(card){
    const taxi=doc.createElement('button');
    taxi.type='button';taxi.textContent='司機卡';
    taxi.setAttribute('aria-label','給司機看：'+card.title);
    taxi.onclick=()=>showTaxiCard(key);
    li.append(taxi);
   }
   stopResults.append(li);
  }
 }
 const count=stopResults.childElementCount;
 stopCount.textContent=planNames[plan]+(count?' · '+count+' 站，點站名查看行程':' · 找不到站點，請換關鍵字或查看其他方案。');
 offerPlans(trip,engine,plan,query,count,false);
}
stopQuery.oninput=findStops;
stopQuery.onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='Escape'&&stopQuery.value){e.preventDefault();id('stop-clear').click()}
 if(e.key==='Enter'&&stopResults.firstChild){e.preventDefault();stopResults.querySelector('button').focus()}
};
id('stop-clear').onclick=()=>{stopQuery.value='';findStops();stopQuery.focus()};
function dayDetails(day){
 const stops=activeStops(day);
 const route=stops.map(el=>el.querySelector('[data-place]')).filter(Boolean);
 const active=engine.schedule(trip,plan).days.find(d=>d.id===day);
 if(active.startPlace){
  const start=route.find(a=>a.dataset.place===active.startPlace);
  if(start)route.unshift(start);
 }
 const {taxi,items:costs,total}=engine.estimate(trip,active);
 if(!active.stops.some(s=>s.taxi))costs.unshift(['免費接駁',taxi]);
 const notes=[];
 if(active.stops.some(s=>s.place==='tower'))notes.push('午餐上限含 10% 服務費，另列的餐飲預留給其他餐次。');
 if(day==='d2')notes.push('摩天輪票價待確認，未計入。');
 if(day==='d3')notes.push('兩項門票合併暫估，確認場次及票種後再核對。');
 if(day==='d1'||day==='d4')notes.push('接駁按免費計，改搭的士費用另計。');
 notes.push('餐費為預留額。「預抓」依餐點和同類店家估算，加點或服務費另計。各店擇一參考，不重複加總。');
 return {day,route,taxi,costs,total,notes};
}
function estimate(el,title,total,rows,notes){
 const heading=doc.createElement('h3');
 heading.textContent=title+' · 三人預估';
 const line=doc.createElement('div');
 line.className='total';
 const mop=doc.createElement('strong');
 mop.textContent='MOP '+amount(total);
 line.append(mop,'約 NT$ '+amount(total,true));
 const list=doc.createElement('dl');
 const header=doc.createElement('div');
 header.className='cost-head';
 for(const label of ['項目','澳門幣','約新台幣']){
  const cell=doc.createElement('span');
  cell.textContent=label;
  header.append(cell);
 }
 for(const [label,range] of rows){
  const term=doc.createElement('dt'),value=doc.createElement('dd'),converted=doc.createElement('dd');
  term.textContent=label;
  value.textContent=amount(range);
  converted.textContent=amount(range,true);
  value.setAttribute('aria-label','澳門幣 '+value.textContent);
  converted.setAttribute('aria-label','約新台幣 '+converted.textContent);
  list.append(term,value,converted);
 }
 el.replaceChildren(heading,line,header,list);
 for(const text of notes){
  const note=doc.createElement('p');
  note.className='caption';
  note.textContent=text;
  el.append(note);
 }
}
function refreshTrip(redraw=true){
 const days=Object.keys(dayDates).map(dayDetails);
 for(const item of days){
  const panel=id(item.day);
  const version=panel.querySelector('.plans [aria-pressed="true"]');
  const title=dayDates[item.day]+(version?' '+version.textContent:'');
  const box=panel.querySelector('.estimate');
  estimate(box,title,item.total,item.costs,item.notes);
  const spend=control('記這天的花費',()=>openDayCash(item.day));
  spend.className='outside day-spend js-only';
  box.append(spend);
 }
 const taxi=sumRanges(days.map(item=>item.taxi));
 const rows=days.map(item=>[dayDates[item.day],item.total]);
 const tripTotal=sumRanges(days.map(item=>item.total));
 $('#trip-total strong').textContent='MOP '+amount(tripTotal);
 estimate($('#rides .estimate'),'五天合計 · '+planNames[plan],tripTotal,rows,[
  '其中計程車 MOP '+amount(taxi)+'（約 NT$ '+amount(taxi,true)+'），已含在合計內。免費接駁改搭的士另計。',
  '以 1 MOP ≈ NT$ '+estimateRate().toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6})+' 換算。僅雙館版計入週日旋轉午餐。teamLab 與水舞間合併暫估。未含機票、住宿、摩天輪及個人購物。'
 ]);
 if(redraw)showDayRoute(days.find(item=>item.day===dest));
}
