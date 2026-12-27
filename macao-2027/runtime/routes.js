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
 routeChoice(day,visits,legs);
 for(const visit of visits)visit.numbers=visits.filter(v=>v.key===visit.key).map(v=>v.number);
 let index=resume?.index??Math.max(0,liveLeg()),scope=resume?.scope||'all';
 let manual=resume?.manual??false,origin=resume?.origin??false,mapReady=false;
 let map,layer,observer,timeout,layout,base;
 const note=doc.createElement('span');
 const retry=control('重新載入街道圖',()=>map?background(false):showDayRoute(item,{index,scope,origin,manual}));
 retry.className='outside map-retry';retry.hidden=true;
 hint.after(retry);
 const state=activeMap={
  dispose(){
   mapReady=false;layout=null;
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
  offline:()=>map?background(true):destinations(true),
  online:()=>map?background(false):showDayRoute(item,{index,scope,origin,manual}),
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
 const options=doc.createElement('div'),choice=doc.createElement('div');
 const guide=doc.createElement('details'),summary=doc.createElement('summary'),explain=doc.createElement('p');
 const transfer=doc.createElement('div');
 options.className='road-options';choice.className='road-choices';transfer.className='road-transfer';
 guide.append(summary,explain);options.append(choice,transfer,guide);
 card.append(options);
 if(day==='d4'||day==='d5'){
  const photo=day==='d4',pref=photo?'plaza':'main';
  const caption=doc.createElement('strong');caption.textContent=photo?'大三巴':'上車點';
  choice.append(caption);
  for(const [label,value] of photo?[['牌坊階梯',false],['前地拍照',true]]:[['正門附近',true],['西翼大堂',false]]){
   const button=control(label,()=>{
    roadPrefs[pref]=value;
    routeChoice(day,visits,legs);
    if(photo&&legs[index].from.key!=='ruins'&&legs[index].to.key!=='ruins'){
     index=legs.findIndex(l=>l.to.key==='ruins');
    }
    manual=true;origin=false;
    scope=legs.length>1?'leg':'all';
    render();
    box.scrollIntoView({block:'start',behavior:'instant'});
   });
   button.dataset.roadOption=String(value);
   choice.append(button);
  }
 }else choice.hidden=true;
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
 function taxiKey(key){return day==='d5'&&key==='hotel'&&roadPrefs.main?'main-lobby':key}
 function destinations(offline=false){
  list.replaceChildren();
  for(const visit of visits){
   const {name,link,number,key}=visit;
   const chip=mapReady||offline?control('',()=>offline?showTaxiCard(taxiKey(key)):select(visit)):external(link.href,'');
   const badge=doc.createElement('b');
   badge.textContent=number;
   chip.append(badge,' '+name);
   if(offline)chip.setAttribute('aria-label','離線司機卡 · '+number+' '+name);
   if(mapReady&&!offline)chip.setAttribute('aria-label','在圖上查看第 '+number+' 站 '+name);
   visit.chip=chip;
   list.append(chip);
  }
  tabs.hidden=expand.hidden=!mapReady;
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
  tip.textContent=origin?target.row.stop.name:roadTip(leg);
  note.textContent=(el.dataset.base==='local'?'離線 · ':'')+(origin?'行程起點':roadSummary(leg));
  for(const btn of choice.querySelectorAll('button')){
   btn.setAttribute('aria-pressed',String((day==='d4'?roadPrefs.plaza:roadPrefs.main)===JSON.parse(btn.dataset.roadOption)));
  }
  summary.textContent='路線與出入口 · '+roadSummary(leg);
  explain.textContent=roadNotes(leg);
  guide.hidden=origin;
  const mixed=leg.pair==='ruins-science';
  transfer.hidden=origin||leg.parts.length<2;
  transfer.replaceChildren();
  if(!transfer.hidden){
   const label=doc.createElement('span');
   label.textContent=mixed?'① 步行至高園街　② 搭車至科學館':'① 館內步行至西翼　② 搭車至旅遊塔';
   transfer.append(label);
   if(mixed){
    if(navigator.onLine)transfer.append(external('https://www.google.com/maps/dir/?api=1&travelmode=walking&destination='+roadStops.rank.join(','),'步行至的士站 ↗'));
    else transfer.append(control('查看轉車點',()=>showTaxiCard('gaoyuan')));
   }
  }

  updateClock();
  count.textContent='第 '+(index+1)+' 段 / 共 '+legs.length+' 段';
  prev.disabled=index===0;next.disabled=index===legs.length-1;
  pager.hidden=legs.length===1&&!origin;
  if(origin){
   count.textContent='起點';
   next.disabled=false;
  }
  const taxi=quickAction('taxi','給司機看',()=>showTaxiCard(taxiKey(key)));
  taxi.className='leg-taxi';
  const details=quickAction('info','行程詳情',()=>goToStop(target.row.el));
  actions.replaceChildren();
  more.hidden=!navigator.onLine;
  more.replaceChildren();
  if(more.hidden)actions.append(details,taxi);
  else{
   const override=key==='ruins'&&roadPrefs.plaza?target.coords.join(','):
    key==='hotel'?(taxiKey(key)==='main-lobby'?'澳門威尼斯人 正門大堂':'澳門威尼斯人 西翼大堂'):null;
   const query=override||new URL(link.href).searchParams.get('query')||target.coords.join(',');
   const nav=new URL('https://www.google.com/maps/dir/');
   nav.searchParams.set('api','1');
   nav.searchParams.set('destination',query);
   if(walk)nav.searchParams.set('travelmode','walking');
   const navigation=external(nav.href,walk?'步行導航':'開啟導航');
   navigation.append(guideIcon('arrow'));
   navigation.className='leg-nav';
   actions.append(walk?details:taxi,navigation);
   const search=override?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(override):link.href;
   more.append(walk?taxi:details,external(search,'Google 地圖 ↗'));
  }
  for(const visit of visits){
   visit.chip.classList.toggle('leg-from',!origin&&visit===leg.from);
   if(mapReady&&navigator.onLine)visit.chip.setAttribute('aria-pressed',String(visit===target));
   if(visit===target)visit.chip.setAttribute('aria-current','step');
   else visit.chip.removeAttribute('aria-current');
  }
  for(const btn of tabs.querySelectorAll('[data-scope]'))btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
  if(mapReady)fit();
 }
 function visibleLegs(){
  const view=views.find(v=>v.key===scope);
  return scope==='leg'?[legs[index]]:legs.slice(view.start,view.end);
 }
 function fit(){
  if(!mapReady||!el.clientWidth||!el.clientHeight)return;
  const visible=visibleLegs();
  el.classList.toggle('dense',new Set(visible.flatMap(l=>[l.from.key,l.to.key])).size>6);
  layout=null;
  map.invalidateSize({pan:false,animate:false});
  map.fitBounds(visible.flatMap(l=>l.parts.flatMap(p=>[p.start,...p.coords,p.end])),{
   paddingTopLeft:[48,57],paddingBottomRight:[62,73],maxZoom:18,animate:false
  });
  layout=drawRoute(map,layer,visible,legs[index],openVisit);
  layout();
 }
 function rescue(){
  // If even the local renderer is unavailable, the embedded illustrated atlas remains usable.
  if(activeMap!==state)return;
  mapReady=false;layout=null;
  observer?.disconnect();
  clearTimeout(timeout);
  map?.remove();map=null;
  el.hidden=true;
  destinations(!navigator.onLine);
  retry.hidden=false;retry.disabled=false;
  hint.textContent='互動地圖無法顯示。請看下方離線地圖或使用司機卡。';
  const atlas=el.closest('.panel').querySelector('aside>.variant:not([hidden]) .atlas,aside>.atlas');
  if(atlas)atlas.open=true;
 }
 function background(local){
  if(activeMap!==state||!map)return;
  clearTimeout(timeout);
  if(base){base.off('loading tileload tileerror load');map.removeLayer(base)}
  try{
   const offline=!navigator.onLine;
   el.dataset.base=local?'local':'online';
   retry.hidden=!local;retry.disabled=offline;
   retry.textContent=offline?'連線後自動恢復街道圖':'重新載入街道圖';
   const status=offline?'目前離線，點站名可開啟司機卡。':local?'街道圖暫時無法載入，已切換離線地圖。':'';
   hint.textContent=status+'金色標示所選路段。步行看點線，行車看實線，接駁與館內以虛線示意。';
   if(local){
    base=vectorStreets(map).addTo(map);
   }else{
    const tiles=base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
     maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin'
    });
    let loaded=false,failed=false;
    const fallback=()=>{if(activeMap===state&&base===tiles&&map)background(true)};
    tiles.on('loading',()=>{
     loaded=false;failed=false;
     clearTimeout(timeout);timeout=setTimeout(fallback,12000);
    });
    tiles.on('tileerror',()=>{failed=true});
    tiles.on('tileload',()=>{loaded=true;clearTimeout(timeout)});
    tiles.on('load',()=>{
     clearTimeout(timeout);
     if(failed&&!loaded)queueMicrotask(fallback);
    });
    tiles.addTo(map);
   }
   destinations(offline);
  }catch(error){console.warn('街道圖載入失敗',error);rescue()}
 }
 try{
  el.hidden=false;
  map=L.map(el,{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false,attributionControl:false,
   maxZoom:19,minZoom:11,maxBounds:[[22.095,113.49],[22.235,113.62]],zoomAnimation:false});
  L.control.attribution({prefix:false}).addTo(map)
   .addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>');
  L.control.zoom({position:'bottomright',zoomInTitle:'放大地圖',zoomOutTitle:'縮小地圖'}).addTo(map);
  L.control.scale({imperial:false,maxWidth:65}).addTo(map);
  note.className='route-note';el.append(note);
  layer=L.layerGroup().addTo(map);
  map.on('moveend',()=>{if(mapReady&&activeMap===state)layout?.()});
  mapReady=true;
  background(!navigator.onLine);
  if(mapReady&&window.ResizeObserver){
   observer=new ResizeObserver(fit);
   observer.observe(el);
  }
 }catch(error){console.warn('地圖初始化失敗',error);rescue()}
}
