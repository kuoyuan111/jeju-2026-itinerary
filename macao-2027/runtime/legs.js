// Keep visits distinct even when the same place is used for several stops.
// A journey can be its own row (e.g. the ride to the panda pavilion), or
// share a row with its destination. Use the same clock nodes as the schedule.
function routeDay(active){
 const rows=activeStops(active.id).map((el,i)=>({
  el,stop:active.stops[i],link:el.querySelector('a[data-place]'),
  times:el.querySelectorAll('.when time')
 }));
 const visits=[];
 function visit(key,row,index,link){
  const [name,lat,lng]=places[key];
  // The hotel is a separate pin. Keep the venue label distinct on small maps.
  const shortName=key==='teamlab'?'teamLab':name;
  visits.push({key,name,shortName,coords:[lat,lng],row,index,link,number:visits.length+1});
 }
 if(active.startPlace){
  const home=rows.find(r=>r.stop.place===active.startPlace);
  visit(active.startPlace,rows[0],-1,home.link);
 }
 rows.forEach((row,i)=>{
  if(row.link)visit(row.stop.place,row,i,row.link);
 });

 const tips={
  'airport-hotel':'出關往北面停車場，找威尼斯人免費穿梭巴士，西翼大堂下車。',
  'hotel-panda':'請大堂叫車，目的地是石排灣郊野公園大熊貓館。',
  'panda-cafe':'到氹仔飛能便度街。候位太久可直接去官也街。',
  'cafe-taipa':'往官也街慢逛，預留買手信的時間。',
  'taipa-hotel':'回威尼斯人西翼，先回房放手信。傍晚在飯店逛大運河購物中心。',
  'hotel-teamlab':'吃完蛋塔，預留找路時間到金光會展 F 館。',
  'teamlab-hotel':'先到一樓北方館午餐，餐後回房休息。',
  'teamlab-tower':'從 F 館走約 690 公尺到西翼大堂，再叫車到旅遊塔。',
  'hotel-londoner':'搭的士到澳門倫敦人正門，沿指標往水晶金殿。',
  'londoner-show':'17:20 從倫敦人搭車到新濠天地，先去一樓金映閣。',
  'hotel-wheel':'從西翼搭的士到新濠影滙，往東翼 3 樓找影滙之星。',
  'wheel-show':'17:20 離開摩天輪，直達新濠天地一樓金映閣。晚餐後走到對面的劇院。',
  'hotel-show':'請司機送到新濠天地靠近水舞間劇院的入口。',
  'show-hotel':'散場後直接回威尼斯人，預留候車和走回客房的時間。',
  'hotel-egg':'西翼大堂搭「澳門中區」線，下車再步行至馬統領圍。',
  'egg-wong':'前往議事亭前地 17 號，等位太久就換附近小店。',
  'wong-ruins':'沿大三巴街往上走，可在階梯下方拍照。',
  'ruins-gaoyuan':'往澳門博物館方向走，到高園街排隊搭車。',
  'ruins-science':'先步行到高園街的士站，再搭車到科學館。',
  'gaoyuan-race':'在高園街排隊搭車，請司機到高美士街 431 號。',
  'gaoyuan-science':'在高園街排隊搭車，目的地是澳門科學館。',
  'wharf-sands':'走到澳門金沙，找「威尼斯人西翼」接駁車。',
  'sands-hotel':'搭「威尼斯人西翼」線，預留等車和走回客房的時間。',
  'hotel-airport':'退房後請禮賓叫車，前往澳門機場離境大堂。'
 };
 const legs=visits.slice(1).map((to,i)=>{
  const from=visits[i],pair=from.key+'-'+to.key;
  const between=rows.slice(from.index+1,to.index);
  const transfer=between.find(r=>r.stop.journey);
  const fare=transfer?.stop.taxi||to.row.stop.taxi;
  const shuttle=['airport-hotel','hotel-egg','sands-hotel'].includes(pair);
  const mode=shuttle?'shuttle':fare?'taxi':'walk';
  const label=pair==='ruins-science'?'步行＋的士':pair==='hotel-egg'?'接駁＋步行':
   shuttle?'免費接駁':fare?'搭的士':'步行';
  // The dual museum plan includes waiting and the ride in the Sands row.
  const ride=transfer||(to.row.stop.journey&&to.key!=='sands'?to.row:null)||
   (from.row.stop.journey&&from.key==='sands'?from.row:null);
  const clock=ride?.times[0]||from.row.times[1];
  const tip=tips[pair]||to.row.stop.note;
  return {from,to,pair,mode,label,clock,tip,fare};
 });
 const split=visits.findIndex((v,i)=>i>0&&v.key==='hotel');
 const views=[{key:'all',title:'全程',start:0,end:legs.length}];
 if(active.id==='d4'){
  views.push({key:'city',title:'半島',start:1,end:legs.length-1});
 }else if(split>0&&split<legs.length){
  views.push({key:'am',title:'上午',start:0,end:split},
   {key:'pm',title:active.id==='d3'&&!['dual','early'].includes(active.variant)?'午後與晚間':active.variant==='dual'&&active.id==='d3'?'晚間':'下午',start:split,end:legs.length});
 }
 if(legs.length>1)views.push({key:'leg',title:'單段'});
 function liveLeg(){
  const i=rows.findIndex(r=>r.el.dataset.live);
  if(i<0)return -1;
  const n=legs.findIndex(l=>l.to.index>=i);
  if(n<0)return legs.length-1;
  const leg=legs[n];
  return leg.to.index===i&&rows[i].el.classList.contains('is-now')&&!rows[i].stop.journey?
   Math.min(n+1,legs.length-1):n;
 }
 return {visits,legs,views,liveLeg};
}
