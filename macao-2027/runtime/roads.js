// Snapshot coordinates are navigation candidates, not live vehicle positions.
// Polyline6 stores latitude first. Keep each direction distinct.
const roadStops={
 plaza:[22.196918,113.540866],main:[22.147469,113.5627353],
 west:places.hotel.slice(1),rank:places.gaoyuan.slice(1)
};
const roadPrefs={plaza:false,main:true};
const roadCache=new Map();
function roadLine(key){
 if(roadCache.has(key))return roadCache.get(key);
 const {line}=roadCatalog[key];
 let offset=0,lat=0,lng=0;
 function delta(){
  let value=0,shift=0,b;
  do{
   b=line.charCodeAt(offset++)-63;
   if(!(b>=0&&b<=63)||shift>30)throw Error('路徑編碼有誤 '+key);
   value|=(b&31)<<shift;shift+=5;
  }while(b>=32);
  return value&1?~(value>>1):value>>1;
 }
 const coords=[];
 while(offset<line.length){
  lat+=delta();lng+=delta();
  coords.push([lat/1e6,lng/1e6]);
 }
 roadCache.set(key,coords);
 return coords;
}
function roadDistance(m){
 return m<1000?m+' m':(Math.round(m/10)/100).toFixed(2)+' km';
}
function routeGeometry(leg){
 const {from,to,pair}=leg;
 const a=from.coords,b=to.coords;
 function path(key,start,end){
  const data=roadCatalog[key];
  return {key,start,end,mode:data.mode,meters:data.meters,coords:roadLine(key)};
 }
 function diagram(mode,start,end){
  return {mode,start,end,coords:[start,end]};
 }
 if(pair==='ruins-science'){
  return [path(roadPrefs.plaza?'plaza-gaoyuan':'ruins-gaoyuan',a,roadStops.rank),
   path('gaoyuan-science',roadStops.rank,b)];
 }
 if(pair==='teamlab-tower'){
  return [diagram('indoor',a,roadStops.west),path('hotel-tower',roadStops.west,b)];
 }
 if(leg.mode==='shuttle')return [diagram('shuttle',a,b)];
 if(pair==='hotel-teamlab'||pair==='teamlab-hotel')return [diagram('indoor',a,b)];
 const key=pair==='hotel-airport'&&roadPrefs.main?'main-airport':
  roadPrefs.plaza?pair.replace('ruins','plaza'):pair;
 return [path(key,a,b)];
}
function routeChoice(day,visits,legs){
 for(const visit of visits){
  if(visit.key==='ruins'){
   visit.coords=roadPrefs.plaza?roadStops.plaza:places.ruins.slice(1);
   visit.shortName=roadPrefs.plaza?'大三巴前地':'大三巴';
  }else if(day==='d5'&&visit.key==='hotel'){
   visit.coords=roadPrefs.main?roadStops.main:roadStops.west;
   visit.shortName=roadPrefs.main?'威尼斯人正門':'威尼斯人西翼';
  }
 }
 for(const leg of legs)leg.parts=routeGeometry(leg);
}
function roadSummary(leg){
 return leg.parts.map(part=>{
  if(part.mode==='shuttle')return '接駁示意';
  if(part.mode==='indoor')return '館內示意';
  return (part.mode==='walk'?'步行':'車程')+'約 '+roadDistance(part.meters);
 }).join(' ＋ ');
}
function roadTip(leg){
 if(leg.to.key==='ruins')return roadPrefs.plaza?
  '在階梯南端前地拍照，不上牌坊。此路線未標示階梯，仍需留意坡度。':
  '沿大三巴街上行。牌坊附近有階梯，想少走可選「前地拍照」。';
 if(leg.pair==='hotel-airport')return roadPrefs.main?
  '請禮賓確認正門上車處。地圖以東側的士點試算，目的地為機場離境大堂。':
  '西翼出發的比較路線。原行程安排正門叫車，請先確認上車處。';
 return leg.tip;
}
function roadNotes(leg){
 const tips={
  science:'科學館位於孫逸仙大馬路。請在館方指定位置上下車，再循入口指示步行。',
  wharf:'請說「漁人碼頭羅馬廣場附近」。會展中心的士站與拍照點不同，留意步行銜接。',
  show:'水舞間劇院在新濠天地 1 樓。請確認最近的落客入口，散場時依現場的士指示排隊。',
  gaoyuan:'交通事務局列高園街近澳門博物館。車行線可能銜接同安街，請按現場站牌候車。',
  hotel:'接駁、回房及叫車以西翼大堂為參考，實際位置請向禮賓確認。'
 };
 const keys=[leg.from.key,leg.to.key];
 if(leg.pair==='ruins-science')keys.push('gaoyuan');
 if(leg.pair==='teamlab-tower')keys.push('hotel');
 const messages=keys.filter(k=>tips[k]&&!(k==='hotel'&&leg.pair==='hotel-airport')).map(k=>tips[k]);
 if(leg.parts.some(p=>p.mode==='indoor'))messages.push('館內請依樓層及指示牌前往，灰線只標示方向。');
 if(leg.mode==='shuttle')messages.push('紫線只標示接駁順序，班次與上下車處請看現場公告。');
 if(window.L&&leg.parts.some(p=>p.key)){
  const gaps=leg.parts.filter(p=>p.key).map(p=>{
   const start=Math.round(L.latLng(p.start).distanceTo(p.coords[0]));
   const end=Math.round(L.latLng(p.end).distanceTo(p.coords.at(-1)));
   return (p.mode==='walk'?'步行':'車行')+'線與起、終點分別相距約 '+start+'、'+end+' 公尺。';
  });
  messages.push(...gaps,'距離不含圖釘與道路接點間的落差。細虛線不代表可穿越，請依現場指示。');
 }
 return messages.join(' ');
}
