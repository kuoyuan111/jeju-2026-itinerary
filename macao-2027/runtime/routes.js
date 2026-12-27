const {loadLeaflet}=routeTools(document);
let activeMap=null;
window.addEventListener('offline',()=>activeMap?.offline());
window.addEventListener('online',()=>activeMap?.online());

function showDayRoute(item,resume){
 activeMap?.dispose();
 activeMap=null;
 if(!item)return;
 const {day,active}=item;
 const el=id('map-'+day),box=el.parentElement;
 const list=box.querySelector('.route-list'),hint=box.querySelector('.caption');
 const tabs=box.querySelector('.route-views'),card=box.querySelector('.route-card');
 const {visits,legs,views,liveLeg}=routeDay(active);
 for(const visit of visits)visit.numbers=visits.filter(v=>v.key===visit.key).map(v=>v.number);
 let index=resume?.index??Math.max(0,liveLeg()),scope=resume?.scope||'all';
 let manual=resume?.manual??false,origin=resume?.origin??false,connected=false;
 let map,layer,observer,timeout,layout;
 const retry=control('重新載入街道圖',()=>showDayRoute(item,{index,scope,origin,manual}));
 retry.className='outside map-retry';retry.hidden=true;
 hint.after(retry);
 const state=activeMap={
  dispose(){
   connected=false;layout=null;
   clearTimeout(timeout);
   observer?.disconnect();
   map?.remove();
   retry.remove();
   const placeholder=doc.createElement('div');
   placeholder.id=el.id;placeholder.className='day-map';placeholder.hidden=true;
   el.replaceWith(placeholder);
   tabs.replaceChildren();tabs.hidden=true;
   card.replaceChildren();list.replaceChildren();
  },
  offline:()=>fallback(true),
  online(){
   if(!state.failed)return;
   retry.disabled=false;
   destinations();
   hint.textContent='已恢復連線，可重新載入街道圖。下方離線地圖仍可使用。';
  },
  refresh(){
   const live=manual?-1:liveLeg();
   if(live>=0&&live!==index){index=live;render()}
   else updateClock();
  }
 };

 const time=doc.createElement('time'),mode=doc.createElement('span'),meta=doc.createElement('div');
 const name=doc.createElement('strong'),tip=doc.createElement('p'),deadline=doc.createElement('p');
 const info=doc.createElement('div'),actions=doc.createElement('div'),pager=doc.createElement('div');
 const count=doc.createElement('b'),more=doc.createElement('div');
 more.className='leg-more';
 const follow=quickAction('clock','回到現在',()=>{
  const live=liveLeg();
  if(live<0)return;
  manual=false;origin=false;scope='all';index=live;
  render();
  box.scrollIntoView({block:'start',behavior:'instant'});
 });
 follow.className='leg-follow';
 const prev=control('‹ 上一段',()=>move(-1)),next=control('下一段 ›',()=>move(origin?0:1));
 const expand=quickAction('expand','',()=>{
  const tall=el.classList.toggle('expanded');
  expand.setAttribute('aria-label',tall?'縮回地圖':'放大地圖');
  expand.setAttribute('aria-pressed',String(tall));
  if(!observer)fit();
  box.scrollIntoView({block:'start',behavior:'instant'});
 });
 expand.setAttribute('aria-label','放大地圖');
 expand.className='expand-route';expand.hidden=true;
 expand.setAttribute('aria-pressed','false');
 meta.className='leg-meta';meta.append(time,mode,follow);
 info.className='leg-info';info.setAttribute('aria-live','polite');
 deadline.className='leg-deadline';
 info.append(meta,name,tip,deadline);
 actions.className='leg-actions';pager.className='leg-pager';
 pager.append(prev,count,next);
 card.replaceChildren(info,actions,pager,more);
 tabs.replaceChildren();
 for(const view of views){
  const button=control(view.title,()=>{
   manual=true;origin=false;scope=view.key;
   if(view.start!=null&&(index<view.start||index>=view.end))index=view.start;
   render();
  });
  button.dataset.scope=view.key;
  if(view.key==='all')button.className='fit-route';
  tabs.append(button);
 }
 tabs.append(expand);

 function move(delta){
  manual=true;origin=false;
  index=Math.max(0,Math.min(legs.length-1,index+delta));
  const view=views.find(v=>v.key===scope);
  if(view.start!=null&&(index<view.start||index>=view.end)){
   scope=views.find(v=>v.key!=='all'&&v.start<=index&&index<v.end)?.key||'all';
  }
  render();
 }
 function select(visit){
  manual=true;origin=visit.number===1;
  index=Math.max(0,visit.number-2);
  if(legs.length>1)scope='leg';
  render();
  box.scrollIntoView({block:'start',behavior:'instant'});
 }
 function openVisit(key){
  const leg=legs[index];
  if(key===leg.from.key)return select(leg.from);
  if(key===leg.to.key)return select(leg.to);
  const matches=visibleLegs().flatMap(l=>[l.from,l.to]).filter(v=>v.key===key);
  select(matches.find(v=>v.number>leg.to.number)||matches[0]);
 }
 function destinations(offline=false){
  list.replaceChildren();
  for(const visit of visits){
   const {name,link,number,key}=visit;
   const chip=connected||offline?control('',()=>offline?showTaxiCard(key):select(visit)):external(link.href,'');
   const badge=doc.createElement('b');
   badge.textContent=number;
   chip.append(badge,' '+name);
   if(offline)chip.setAttribute('aria-label','離線司機卡 · '+number+' '+name);
   if(connected)chip.setAttribute('aria-label','在圖上查看第 '+number+' 站 '+name);
   visit.chip=chip;
   list.append(chip);
  }
  tabs.hidden=expand.hidden=!connected;
  render();
 }
 function external(url,label){
  const a=doc.createElement('a');
  a.href=url;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';
  return a;
 }
 function updateClock(){
  const leg=legs[index],dwell=getDayDwell(day);
  follow.hidden=!manual||liveLeg()<0;
  const value=origin?leg.from.row.times[0].textContent+' 起點':leg.clock.textContent+' 出發';
  if(time.textContent!==value)time.textContent=value;
  const reminder=!origin&&leg.to.key==='hotel'&&dwell?
   '回房提醒 · 留置期限 '+tripTime(dwell.deadline)+' · '+dwell.pill:'';
  deadline.hidden=!reminder;
  if(deadline.textContent!==reminder)deadline.textContent=reminder;
 }
 function render(){
  const leg=legs[index],target=origin?leg.from:leg.to;
  const {key,link}=target;
  const walk=!origin&&leg.mode==='walk';
  mode.textContent=origin?'行程起點':leg.label+(leg.fare?' · MOP '+amount(leg.fare):'');
  name.replaceChildren();
  for(const v of origin?[target]:[leg.from,leg.to]){
   if(v===leg.to)name.append(' → ');
   const stop=doc.createElement('span');
   stop.dataset.number=v.number;
   stop.textContent=v.shortName;
   name.append(stop);
  }
  name.setAttribute('aria-label',origin?'起點 '+target.name:
   '第 '+leg.from.number+' 站 '+leg.from.name+' 到第 '+leg.to.number+' 站 '+leg.to.name);
  count.style.setProperty('--progress',origin?'0%':100*(index+1)/legs.length+'%');
  tip.textContent=origin?target.row.stop.name:leg.tip;
  updateClock();
  count.textContent='第 '+(index+1)+' 段 / 共 '+legs.length+' 段';
  prev.disabled=index===0;next.disabled=index===legs.length-1;
  pager.hidden=legs.length===1&&!origin;
  if(origin){
   count.textContent='起點';
   next.disabled=false;
  }
  const taxi=quickAction('taxi','給司機看',()=>showTaxiCard(key));
  taxi.className='leg-taxi';
  const details=quickAction('info','行程詳情',()=>goToStop(target.row.el));
  actions.replaceChildren();
  if(!navigator.onLine)actions.append(details,taxi);
  else{
   const query=new URL(link.href).searchParams.get('query')||target.coords.join(',');
   const nav=new URL('https://www.google.com/maps/dir/');
   nav.searchParams.set('api','1');
   nav.searchParams.set('destination',query);
   if(walk)nav.searchParams.set('travelmode','walking');
   const navigation=external(nav.href,walk?'步行導航':'開啟導航');
   navigation.append(guideIcon('arrow'));
   navigation.className='leg-nav';
   actions.append(walk?details:taxi,navigation);
  }
  more.hidden=!navigator.onLine;
  if(!more.hidden)more.replaceChildren(walk?taxi:details,external(link.href,'Google 地圖 ↗'));
  else more.replaceChildren();
  for(const visit of visits){
   visit.chip.classList.toggle('leg-from',!origin&&visit===leg.from);
   if(connected)visit.chip.setAttribute('aria-pressed',String(visit===target));
   if(visit===target)visit.chip.setAttribute('aria-current','step');
   else visit.chip.removeAttribute('aria-current');
  }
  for(const btn of tabs.querySelectorAll('[data-scope]'))btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
  if(connected)fit();
 }
 function visibleLegs(){
  const view=views.find(v=>v.key===scope);
  return scope==='leg'?[legs[index]]:legs.slice(view.start,view.end);
 }
 function fit(){
  if(!connected||!el.clientWidth||!el.clientHeight)return;
  const visible=visibleLegs();
  el.classList.toggle('dense',new Set(visible.flatMap(l=>[l.from.key,l.to.key])).size>6);
  layout=null;
  map.invalidateSize({pan:false,animate:false});
  map.fitBounds([visible[0].from.coords,...visible.map(l=>l.to.coords)],{
   paddingTopLeft:[48,57],paddingBottomRight:[62,73],maxZoom:18,animate:false
  });
  layout=drawRoute(map,layer,visible,legs[index],openVisit);
  layout();
 }
 function fallback(offline=false){
  if(activeMap!==state||(state.failed&&!offline))return;
  state.failed=true;connected=false;
  clearTimeout(timeout);
  observer?.disconnect();
  layout=null;
  map?.remove();map=null;
  el.hidden=true;
  destinations(offline);
  retry.hidden=false;retry.disabled=offline;
  hint.textContent=offline?'目前離線，點站名可開啟司機卡。下方可查看離線地圖。':
   '互動地圖暫時無法載入。請看下方離線地圖，或連網後點站名開啟 Google 地圖。';
  const atlas=el.closest('.panel').querySelector('aside>.variant:not([hidden]) .atlas,aside>.atlas');
  if(atlas)atlas.open=true;
 }
 if(!navigator.onLine){fallback(true);return}
 destinations();
 hint.textContent='載入地圖中，可先點地名開啟 Google 地圖。';
 timeout=setTimeout(()=>fallback(),12000);
 loadLeaflet().then(()=>{
  if(activeMap!==state||state.failed)return;
  el.hidden=false;
  map=L.map(el,{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false});
  L.control.zoom({position:'bottomright',zoomInTitle:'放大地圖',zoomOutTitle:'縮小地圖'}).addTo(map);
  L.control.scale({imperial:false,maxWidth:65}).addTo(map);
  const note=doc.createElement('span');
  note.className='route-note';note.textContent='虛線僅示意順序';el.append(note);
  layer=L.layerGroup().addTo(map);
  map.on('moveend',()=>{if(connected&&activeMap===state)layout?.()});
  connected=true;
  destinations();
  if(window.ResizeObserver){
   observer=new ResizeObserver(fit);
   observer.observe(el);
  }
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19
  });
  // Loading a new zoom level can fail even after a successful initial view.
  let loaded=false,failed=false;
  tiles.on('loading',()=>{
   loaded=false;failed=false;
   clearTimeout(timeout);
   timeout=setTimeout(()=>fallback(),12000);
  });
  tiles.on('tileerror',()=>{failed=true});
  tiles.on('tileload',()=>{loaded=true;clearTimeout(timeout)});
  // Leaflet still reads its map after firing load. Tear down only after that stack returns.
  tiles.on('load',()=>{
   clearTimeout(timeout);
   if(failed&&!loaded)queueMicrotask(()=>fallback());
  });
  tiles.addTo(map);
  hint.textContent='點地名查看路段。金色表示所選路段，虛線僅示意順序，實際道路請依導航。';
 }).catch(()=>fallback());
}
