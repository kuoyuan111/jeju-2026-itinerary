// 5-day Macau live weather via Open-Meteo (no API key, hidden silently offline)
(function initWeather(){
 const card=id('weather-card'), list=id('weather-list'), tip=id('weather-tip'), meta=id('weather-meta');
 if(!card)return;
 const wKey=(bucket??"")+'macao-2027-weather-v1';
 const wmo=code=>{
  if(code===0)return ['☀️','晴朗'];
  if(code<=3)return ['⛅','多雲時晴'];
  if(code===45||code===48)return ['🌫️','起霧'];
  if(code<=57)return ['🌦️','毛毛雨'];
  if(code<=67||code===80||code===81)return ['🌧️','下雨'];
  if(code>=95)return ['⛈️','雷陣雨'];
  return ['☁️','陰天'];
 };
 function renderWeather(d){
  if(!d||!Array.isArray(d.time)||!d.time.length)return;
  list.replaceChildren();
  let hasRain=false, hasCold=false;
  const days=['日','一','二','三','四','五','六'];
  d.time.forEach((iso,i)=>{
   const [yy,mm,dd]=iso.split('-').map(Number);
   const wd=days[new Date(Date.UTC(yy,mm-1,dd)).getUTCDay()];
   const [ico,desc]=wmo(d.weathercode[i]);
   const hi=Math.round(d.temperature_2m_max[i]), lo=Math.round(d.temperature_2m_min[i]);
   const prob=d.precipitation_probability_max?.[i]??0, sum=d.precipitation_sum?.[i]??0;
   if(prob>=50||sum>=5)hasRain=true;
   if(lo<=16)hasCold=true;
   const li=doc.createElement('li');
   const dayEl=doc.createElement('span');dayEl.className='weather-day';dayEl.textContent=mm+'/'+dd+'（'+wd+'）';
   const descEl=doc.createElement('span');descEl.className='weather-desc';descEl.textContent=ico+' '+desc+(prob>=20?' · 降雨 '+prob+'%':'');
   const tempEl=doc.createElement('span');tempEl.className='weather-temp';tempEl.textContent=lo+'° / '+hi+'°C';
   li.append(dayEl,descEl,tempEl);list.append(li);
  });
  meta.textContent='資料來源 Open-Meteo（澳門氣象，僅連網時更新）';
  const notes=[];
  if(hasCold)notes.push('早晚或路氹海風偏涼，建議幫孩子備防風外套，場館內冷氣也較強。');
  if(hasRain)notes.push('未來幾天有降雨機率，建議帶摺疊傘，並優先善用飯店室內連通道。');
  if(notes.length){tip.textContent=notes.join(' ');tip.hidden=false}else{tip.hidden=true}
  card.hidden=false;
 }
 try{
  const cached=JSON.parse(localStorage.getItem(wKey)||'null');
  if(cached&&Date.now()-cached.ts<1800000&&cached.daily){renderWeather(cached.daily);return}
 }catch(e){}
 if(!/^https?:$/.test(location.protocol))return;
 fetch('https://api.open-meteo.com/v1/forecast?latitude=22.1987&longitude=113.5439&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=Asia%2FMacau&forecast_days=5')
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!data?.daily)return;
   try{localStorage.setItem(wKey,JSON.stringify({ts:Date.now(),daily:data.daily}))}catch(e){}
   renderWeather(data.daily);
  }).catch(()=>{});
})();
