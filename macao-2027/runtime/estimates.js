const meals={d1:[300,500],d2:[500,800],d3:[500,800],d4:[500,800],d5:[200,300]};
const admissions={
 panda:['大熊貓館（免費）',0,0],
 teamlab:['teamLab ＋ 水舞間（暫估）',1500,2500],
 race:['大賽車博物館',200,200],
 science:['科學館展覽中心',115,115],
 tower:['旋轉午餐',1044,1148.40]
};
const planNames={regular:'輕鬆版 · 賽車館',science:'輕鬆版 · 科學館',dual:'雙館版',early:'水舞間下午場'};
const dayDates={d1:'1/29',d2:'1/30',d3:'1/31',d4:'2/1',d5:'2/2'};
const sumRanges=ranges=>ranges.reduce(([a,b],[low,high])=>[a+low,b+high],[0,0]);
function amount(range,twd=false){
 const formatted=range.map(v=>twd?Math.round(v*4.1).toLocaleString('en-US'):
  v.toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2}));
 return [...new Set(formatted)].join('–');
}
function activeStops(day){
 return Array.from(id(day).querySelectorAll('.schedule .stop')).filter(el=>!el.closest('.variant[hidden]'));
}
const stopQuery=id('stop-query'),stopResults=id('stop-results'),stopCount=id('stop-count');
function findStops(){
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 const query=normalize(stopQuery.value);
 const words=stopQuery.value.trim().split(/\s+/).map(normalize);
 stopResults.replaceChildren();stopCount.textContent='';
 id('stop-clear').hidden=!query;
 if(!query)return;
 for(const [day,date] of Object.entries(dayDates)){
  for(const stop of activeStops(day)){
   const name=stop.querySelector('h4').textContent;
   const time=stop.querySelector('.when time').textContent;
   const key=stop.querySelector('[data-place]')?.dataset.place;
   const card=taxiCards[key];
   const aliases=[name,date,day,'Day '+day.slice(1),time,places[key]?.[0],card?.en,card?.title].filter(Boolean).map(normalize);
   const matches=word=>aliases.some(alias=>alias.includes(word));
   if(!matches(query)&&!words.every(matches))continue;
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
}
stopQuery.oninput=findStops;
stopQuery.onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing)stopResults.querySelector('button')?.focus();
};
id('stop-clear').onclick=()=>{stopQuery.value='';findStops();stopQuery.focus()};
function dayDetails(day){
 const stops=activeStops(day);
 const route=stops.map(el=>el.querySelector('[data-place]')).filter(Boolean);
 if(day==='d2'||day==='d3')route.unshift(route.find(link=>link.dataset.place==='hotel'));
 const fares=stops.flatMap(el=>Array.from(el.querySelectorAll('.taxi-fare'),fare=>fare.textContent.split('–').map(Number)));
 const taxi=sumRanges(fares);
 const costs=[[fares.length?'計程車 × '+fares.length+' 趟':'免費接駁',taxi]];
 const notes=[];
 for(const key of new Set(route.map(link=>link.dataset.place))){
  if(!admissions[key])continue;
  const [label,low,high]=admissions[key];
  costs.push([label,[low,high]]);
  if(key==='tower')notes.push('午餐上限含 10% 服務費，另列的餐飲預留給其他餐次。');
 }
 costs.push([day==='d1'?'晚餐小吃':day==='d5'?'早餐':'其他餐飲與小吃',meals[day]]);
 if(day==='d2')notes.push('摩天輪票價待確認，未計入。');
 if(day==='d3')notes.push('兩項門票合併暫估，確認場次及票種後再核對。');
 if(day==='d1'||day==='d4')notes.push('接駁按免費計，改搭的士費用另計。');
 notes.push('餐費為預留額。「預抓」依餐點和同類店家估算，加點或服務費另計。各店擇一參考，不重複加總。');
 return {day,route,taxi,costs,total:sumRanges(costs.map(([,range])=>range)),notes};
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
function refreshTrip(){
 const days=Object.keys(dayDates).map(dayDetails);
 for(const item of days){
  const panel=id(item.day);
  const version=panel.querySelector('.plans [aria-pressed="true"]');
  const title=dayDates[item.day]+(version?' '+version.textContent:'');
  estimate(panel.querySelector('.estimate'),title,item.total,item.costs,item.notes);
 }
 const taxi=sumRanges(days.map(item=>item.taxi));
 const rows=days.map(item=>[dayDates[item.day],item.total]);
 const tripTotal=sumRanges(days.map(item=>item.total));
 $('#trip-total strong').textContent='MOP '+amount(tripTotal);
 estimate($('#rides .estimate'),'五天合計 · '+planNames[plan],tripTotal,rows,[
  '其中計程車 MOP '+amount(taxi)+'（約 NT$ '+amount(taxi,true)+'），已含在合計內。免費接駁改搭的士另計。',
  '以 1 MOP ≈ NT$ 4.10 換算。僅雙館版計入週日旋轉午餐。teamLab 與水舞間合併暫估。未含機票、住宿、摩天輪及個人購物。'
 ]);
 showDayRoute(days.find(item=>item.day===dest));
}
