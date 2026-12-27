// Work in container pixels, never move the geographic dots or route endpoints.
function layoutRouteLabels(map,pins,arrow,segments){
 const frame=map.getContainer().getBoundingClientRect();
 const width=Math.floor(frame.width),height=Math.floor(frame.height);
 if(!width||!height)return;
 const taken=[],labels=[];
 for(const el of map.getContainer().querySelectorAll('.leaflet-control,.route-note')){
  const r=el.getBoundingClientRect();
  taken.push({x:r.x-frame.x,y:r.y-frame.y,w:r.width,h:r.height});
 }
 const dots=pins.map(pin=>map.latLngToContainerPoint(pin.coords));
 const along=[],leaders=[],edges=[];
 const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const crosses=(a,b)=>edges.some(([c,d])=>side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0);
 for(const pair of segments){
  const [a,b]=pair.map(c=>map.latLngToContainerPoint(c));
  edges.push([a,b]);
  const steps=Math.min(64,Math.ceil(a.distanceTo(b)/10));
  for(let j=1;j<steps;j++)along.push(a.add(b.subtract(a).multiplyBy(j/steps)));
 }
 if(arrow){
  const p=map.latLngToContainerPoint(arrow.getLatLng());
  taken.push({x:p.x-13,y:p.y-13,w:26,h:26});
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
 function place(point,w,h){
  let best,score=Infinity;
  const xMax=width-w-5,yMax=height-h-5;
  const x0=clamp(Math.round(point.x-w/2),5,xMax);
  const y0=clamp(Math.round(point.y-h/2),5,yMax);
  // Try the closest rows first. Penalize obscuring the route and its dots.
  for(let dy=0;dy<height+6;dy+=6){
   if(dy*dy>score)break;
   for(const y of dy?[y0-dy,y0+dy]:[y0]){
    if(y<5||y>yMax)continue;
    for(let x=5;x<=xMax;x+=5){
     const d=(x-x0)**2+dy**2;
     if(d>=score||taken.some(b=>x<b.x+b.w+2&&x+w+2>b.x&&y<b.y+b.h+2&&y+h+2>b.y))continue;
     const covers=p=>p.x>x-6&&p.x<x+w+6&&p.y>y-3&&p.y<y+h+3;
     // Keep the short leader to each dot clear of earlier labels.
     const endX=clamp(point.x,x+12,x+w-12),endY=clamp(point.y,y+13,y+h-13);
     const obscured=labels.some(b=>{
      return [0.25,0.5,0.75].some(t=>{
       const px=point.x+(endX-point.x)*t,py=point.y+(endY-point.y)*t;
       return px>b.x&&px<b.x+b.w&&py>b.y&&py<b.y+b.h;
      });
     });
     const cost=d+(crosses(point,{x:endX,y:endY})?13500:0)
      +(obscured||leaders.some(covers)?30000:0)+(dots.some(covers)?50000:0)
      +along.reduce((s,p)=>s+(covers(p)?1400:0),0);
     if(cost<score){best={x,y,w,h};score=cost}
    }
   }
  }
  return best;
 }
 const items=pins.map((pin,i)=>{
  const el=pin.marker.getElement(),point=dots[i];
  // A pin outside the previous viewport measured zero while hidden.
  el.hidden=false;
  el.classList.remove('compact');
  return {pin,el,point};
 });
 for(const {pin,el,point} of items){
  let pos;
  if(point.x>=0&&point.x<=width&&point.y>=0&&point.y<=height){
   pos=place(point,Math.ceil(el.getBoundingClientRect().width),44);
   if(!pos){
    el.classList.add('compact');
    pos=place(point,Math.ceil(el.getBoundingClientRect().width),44);
   }
  }
  el.hidden=!pos;
  if(!pos){pin.leader.setLatLngs([]);continue}
  taken.push(pos);labels.push(pos);
  const {x,y,w,h}=pos;
  const anchor=L.point(clamp(point.x,x+12,x+w-12),clamp(point.y,y+13,y+h-13));
  edges.push([point,anchor]);
  for(let j=1;j<6;j++)leaders.push(point.add(anchor.subtract(point).multiplyBy(j/6)));
  pin.marker.setLatLng(map.containerPointToLatLng([x,y]));
  pin.leader.setLatLngs([pin.coords,map.containerPointToLatLng(anchor)]);
 }
}

function drawRoute(map,layer,legs,current,openVisit){
 layer.clearLayers();
 const byPlace=new Map(),segments=[],drawn=new Set();
 const line=(pts,color,weight,dashArray)=>L.polyline(pts,{
  color,weight,dashArray,lineCap:'round',interactive:false
 }).addTo(layer);
 for(const leg of legs){
  for(const visit of [leg.from,leg.to])byPlace.set(visit.key,visit);
 }
 // Draw a shared path just once, with the selected direction on top.
 const pathKey=leg=>[leg.from.key,leg.to.key].sort().join('/');
 for(const leg of [...legs.filter(l=>pathKey(l)!==pathKey(current)),current]){
  const key=pathKey(leg);
  if(drawn.has(key))continue;
  drawn.add(key);
  const pair=[leg.from.coords,leg.to.coords];
  segments.push(pair);
  const active=leg===current;
  const dash={walk:'2 7',taxi:'7 7',shuttle:'12 5 2 5'}[leg.mode];
  line(pair,'#fff',active?9:6);
  line(pair,active?'#b76a08':'#24756e',active?5:3,dash);
 }
 const pins=[];
 for(const visit of byPlace.values()){
  const {coords,key,name,numbers}=visit;
  const title=numbers.join('、')+' '+name;
  const label=doc.createElement('span'),badge=doc.createElement('b'),text=doc.createElement('span');
  badge.textContent=numbers.join('·');
  text.textContent=visit.shortName;
  label.append(badge,text);
  const role=key===current.from.key?' origin':key===current.to.key?' destination':'';
  const icon=L.divIcon({className:'route-pin'+role,html:label,iconSize:null,iconAnchor:[0,0]});
  const marker=L.marker(coords,{icon,title,autoPanOnFocus:false}).addTo(layer);
  const button=marker.getElement();
  button.setAttribute('aria-label',title);
  marker.on('click',()=>openVisit(key));
  button.addEventListener('keydown',event=>{
   if(event.key!==' '&&event.key!=='Enter')return;
   event.preventDefault();
   event.stopPropagation();
   openVisit(key);
  });
  const leader=line([],'#375b56',1.35);
  L.circleMarker(coords,{radius:role?6:4.5,color:'white',weight:2,fillOpacity:1,
   fillColor:role===' destination'?'#cb7c12':'#105c55',interactive:false}).addTo(layer);
  pins.push({coords,marker,leader,role});
 }
 pins.sort((a,b)=>Number(!!b.role)-Number(!!a.role));
 const [a,b]=[current.from,current.to].map(v=>map.latLngToContainerPoint(v.coords));
 const head=doc.createElement('span');
 head.textContent='➜';
 head.style.transform='rotate('+Math.atan2(b.y-a.y,b.x-a.x)+'rad)';
 const arrow=L.marker(map.containerPointToLatLng(a.add(b).divideBy(2)),{
  interactive:false,keyboard:false,icon:L.divIcon({className:'leg-arrow',html:head,iconSize:[26,26]})
 });
 return ()=>{
  const p=map.latLngToContainerPoint(current.from.coords),q=map.latLngToContainerPoint(current.to.coords);
  if(p.distanceTo(q)>48)layer.addLayer(arrow);
  else layer.removeLayer(arrow);
  layoutRouteLabels(map,pins,layer.hasLayer(arrow)?arrow:null,segments);
 };
}
