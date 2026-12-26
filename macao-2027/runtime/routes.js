const {loadLeaflet,positionPins}=routeTools(document);
let activeMap=null;
window.addEventListener('offline',()=>activeMap?.offline());
window.addEventListener('online',()=>activeMap?.online());
function showDayRoute(item){
 if(activeMap){
  const {el,map,observer,timeout,retry}=activeMap;
  retry.remove();
  activeMap=null;
  clearTimeout(timeout);
  observer?.disconnect();
  map?.remove();
  const placeholder=doc.createElement('div');
  placeholder.id=el.id;
  placeholder.className='day-map';
  placeholder.hidden=true;
  el.replaceWith(placeholder);
 }
 if(!item)return;
 const el=id('map-'+item.day),box=el.parentElement;
 const list=box.querySelector('.route-list'),hint=box.querySelector('.caption');
 const fitButton=box.querySelector('.fit-route'),expand=box.querySelector('.expand-route');
 const retry=control('重新載入街道圖',()=>showDayRoute(item));
 retry.className='outside map-retry';retry.hidden=true;
 hint.after(retry);
 const state=activeMap={el,retry,offline:()=>fallback(true),online:()=>{
  if(!state.failed)return;
  retry.disabled=false;
  hint.textContent='已恢復連線，可重新載入街道圖。下方離線地圖仍可使用。';
 }};
 const points=[],pins=new Map();
 const entries=item.route.map((link,i)=>{
  const [name,lat,lng]=places[link.dataset.place],key=lat+','+lng;
  points.push([lat,lng]);
  if(!pins.has(key))pins.set(key,{coords:[lat,lng],visits:[]});
  const pin=pins.get(key);
  const visit={link,name,number:i+1,pin};
  pin.visits.push(visit);
  return visit;
 });
 function destinations(interactive,offline=false){
  list.replaceChildren();
  for(const entry of entries){
   const {name,link,number,pin}=entry;
   const chip=doc.createElement(interactive||offline?'button':'a');
   const badge=doc.createElement('b');
   badge.textContent=number;
   chip.append(badge,' '+name);
   if(offline){
    chip.type='button';
    chip.setAttribute('aria-label','離線司機卡 · '+number+' '+name);
    chip.onclick=()=>showTaxiCard(link.dataset.place);
   }else if(interactive){
    chip.type='button';
    chip.setAttribute('aria-pressed','false');
    chip.setAttribute('aria-label','在圖上查看第 '+number+' 站 '+name);
    chip.onclick=()=>{
     const map=state.map;
     el.scrollIntoView({block:'start'});
     map.setView(pin.coords,Math.max(16,map.getZoom()),{animate:false});
     pin.marker.openPopup();
    };
   }else{
    chip.href=link.href;chip.target='_blank';chip.rel='noopener noreferrer';
   }
   entry.chip=chip;
   list.append(chip);
  }
  fitButton.hidden=expand.hidden=!interactive;
  expand.textContent='放大地圖';
  expand.setAttribute('aria-pressed','false');
 }
 function fallback(offline=false){
  if(activeMap!==state||(state.failed&&!offline))return;
  state.failed=true;
  clearTimeout(state.timeout);
  state.observer?.disconnect();
  el.hidden=true;
  destinations(false,offline);
  retry.hidden=false;retry.disabled=offline;
  hint.textContent=offline?'目前離線，點站名可開啟司機卡。下方可查看離線地圖。':
   '互動地圖暫時無法載入。請看下方離線地圖，或連網後點站名開啟 Google 地圖。';
  const atlas=el.closest('.panel').querySelector('aside>.variant:not([hidden]) .atlas,aside>.atlas');
  if(atlas)atlas.open=true;
 }
 if(!navigator.onLine){fallback(true);return}
 destinations(false);
 hint.textContent='載入地圖中，可先點地名開啟 Google 地圖。';
 state.timeout=setTimeout(fallback,12000);
 loadLeaflet().then(()=>{
  if(activeMap!==state||state.failed)return;
  el.hidden=false;
  const map=state.map=L.map(el,{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false});
  L.control.zoom({position:'topright',zoomInTitle:'放大地圖',zoomOutTitle:'縮小地圖'}).addTo(map);
  L.control.scale({imperial:false,maxWidth:80}).addTo(map);
  const fit=()=>{
   if(activeMap!==state||!el.clientWidth||!el.clientHeight)return;
   map.closePopup();
   map.invalidateSize({pan:false,animate:false});
   map.fitBounds(points,{paddingTopLeft:[28,36],paddingBottomRight:[62,48],maxZoom:16,animate:false});
  };
  fit();
  if(window.ResizeObserver){
   state.observer=new ResizeObserver(fit);
   state.observer.observe(el);
  }
  fitButton.onclick=fit;
  expand.onclick=()=>{
   const tall=el.classList.toggle('expanded');
   expand.textContent=tall?'縮回地圖':'放大地圖';
   expand.setAttribute('aria-pressed',String(tall));
   fit();
   if(tall)box.scrollIntoView({block:'start'});
  };
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19
  });
  let loaded=false;
  tiles.on('tileload',()=>{loaded=true;clearTimeout(state.timeout)});
  tiles.on('load',()=>{if(!loaded)fallback()});
  tiles.addTo(map);
  const stroke={interactive:false,lineCap:'round'};
  L.polyline(points,{...stroke,color:'#fff',opacity:.9,weight:6}).addTo(map);
  L.polyline(points,{...stroke,color:getComputedStyle(box).getPropertyValue('--tone').trim(),weight:3.5,dashArray:'6 7'}).addTo(map);
  destinations(true);
  for(const pin of pins.values()){
   const {coords,visits}=pin;
   const popup=doc.createElement('div');
   const title=visits.map(v=>v.number).join('、')+' '+visits[0].name;
   const label=doc.createElement('strong');
   label.textContent=title;
   popup.append(label);
   const visit=visits[0],search=visit.link.cloneNode(false);
   for(const attr of ['class','data-place','aria-label'])search.removeAttribute(attr);
   search.textContent='Google 地圖 ↗';
   const nav=search.cloneNode(false);
   const query=new URL(search.href).searchParams.get('query');
   nav.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(query||coords.join(','));
   nav.textContent='從目前位置導航 ↗';
   const taxi=doc.createElement('button');
   taxi.type='button';taxi.className='popup-taxi';
   taxi.textContent='🚕 給司機看大字卡';
   taxi.onclick=()=>showTaxiCard(visit.link.dataset.place);
   popup.append(taxi,search,nav);
   const icon=L.divIcon({className:'route-pin',html:String(visit.number),iconSize:[32,32]});
   pin.leader=L.polyline([],{color:'#163942',weight:1.5,interactive:false}).addTo(map);
   pin.marker=L.marker(coords,{icon,title}).addTo(map).bindPopup(popup,{maxWidth:205,autoPanPadding:[22,24]});
   pin.marker.getElement().setAttribute('aria-label',title);
   pin.marker.on('popupopen popupclose',ev=>{
    const open=ev.type==='popupopen';
    pin.marker.getElement()?.classList.toggle('selected',open);
    for(const v of visits)v.chip.setAttribute('aria-pressed',String(open));
   });
  }
  positionPins(map,pins);
  map.on('zoomend',()=>positionPins(map,pins));
  hint.textContent='點站名定位，再選導航。虛線只示意順序，重訪地點共用首次到訪的圖釘。';
 }).catch(()=>fallback());
}
