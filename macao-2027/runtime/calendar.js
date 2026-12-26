// Dynamic ICS calendar export matching the currently selected plan
const reminderKey=(bucket??"")+'macao-2027-extra-alarm';
const alarmOptions=['','15','30','60'];
let extraAlarm='';
try{
 const saved=localStorage.getItem(reminderKey);
 if(alarmOptions.includes(saved))extraAlarm=saved;
}catch{}
for(const button of all('.ics-export')){
 const label=doc.createElement('label'),select=doc.createElement('select');
 label.className='ics-setting js-only';label.textContent='保留原提醒，另加';
 for(const value of alarmOptions)select.add(new Option(value?'提前 '+value+' 分鐘':'不加提醒',value));
 select.value=extraAlarm;
 select.onchange=()=>{
  extraAlarm=select.value;
  for(const other of all('.ics-setting select'))other.value=extraAlarm;
  try{localStorage.setItem(reminderKey,extraAlarm)}catch{notify('提醒設定只在本頁有效')}
 };
 label.append(select);button.before(label);
}
function buildIcs(){
 const utc=(y,mo,d,h,mi)=>{
  const dt=new Date(Date.UTC(y,mo-1,d,h-8,mi));
  const p=n=>String(n).padStart(2,'0');
  return dt.getUTCFullYear()+p(dt.getUTCMonth()+1)+p(dt.getUTCDate())+'T'+p(dt.getUTCHours())+p(dt.getUTCMinutes())+'00Z';
 };
 const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
 const events=[
  {uid:'d1-checkin',s:[2027,1,29,14,15],e:[2027,1,29,17,25],t:'桃園機場第一航廈報到（星宇 JX205）',l:'桃園國際機場第一航廈',d:'提早 3 小時抵達，核對醫療液體託運與隨身物品。',a:[120]},
  {uid:'d1-flight',s:[2027,1,29,17,25],e:[2027,1,29,19,25],t:'星宇航空 JX205 桃園 → 澳門',l:'桃園國際機場 → 澳門國際機場',d:'預計 21:20 進威尼斯人客房。',a:[120,30]},
  {uid:'d2-panda',s:[2027,1,30,10,50],e:[2027,1,30,11,50],t:'澳門大熊貓館（石排灣郊野公園）',l:'石排灣郊野公園・澳門大熊貓館',d:'10:10 威尼斯人出發，之後去喜蓮咖啡與官也街。',a:[30]},
  {uid:'d3-teamlab',s:[2027,1,31,11,0],e:[2027,1,31,12,25],t:'威尼斯人 teamLab 超自然空間',l:'澳門威尼斯人金光會展 F 館',d:'建議穿包鞋、平底鞋。',a:[30]},
  ...(plan==='dual'?[{uid:'d3-tower',s:[2027,1,31,13,30],e:[2027,1,31,15,0],t:'澳門旅遊塔 360° 旋轉餐廳午餐',l:'澳門旅遊塔',d:'雙館版預訂午餐，餐後 15:00 回威尼斯人休息。',a:[30]}]:[]),
  ...(plan==='early'
   ?[{uid:'d3-show-early',s:[2027,1,31,16,30],e:[2027,1,31,18,0],t:'新濠天地《水舞間》下午場',l:'新濠天地水舞間劇院',d:'15:00 出門，15:30 抵達劇院驗票入座，預計 18:45 回房。',a:[90,30]}]
   :[{uid:'d3-show-night',s:[2027,1,31,19,30],e:[2027,1,31,21,0],t:'新濠天地《水舞間》晚場',l:'新濠天地水舞間劇院',d:'18:40 搭車出發，19:00 抵達劇院驗票入座，預計 21:45 回房。',a:[60,30]}]),
  ...(plan==='dual'
   ?[{uid:'d4-science',s:[2027,2,1,14,15],e:[2027,2,1,15,35],t:'澳門科學館展覽中心（雙館版）',l:'澳門科學館',d:'結束後前往大賽車博物館與漁人碼頭，約 19:15 回房。',a:[30]},
     {uid:'d4-race',s:[2027,2,1,15,55],e:[2027,2,1,17,15],t:'澳門大賽車博物館（雙館版）',l:'澳門大賽車博物館',d:'12 歲帶年齡證明。',a:[15]}]
   :[plan==='science'
     ?{uid:'d4-science',s:[2027,2,1,14,30],e:[2027,2,1,16,10],t:'澳門科學館展覽中心',l:'澳門科學館',d:'10:35 西翼候車，先買瑪嘉烈、吃黃枝記、逛大三巴，約 18:20 回房。',a:[30]}
     :{uid:'d4-race',s:[2027,2,1,14,30],e:[2027,2,1,16,10],t:'澳門大賽車博物館',l:'澳門大賽車博物館',d:'10:35 西翼候車，先買瑪嘉烈、吃黃枝記、逛大三巴，約 18:20 回房。',a:[30]}]),
  {uid:'d5-taxi',s:[2027,2,2,9,0],e:[2027,2,2,9,30],t:'威尼斯人退房・搭計程車赴澳門機場',l:'澳門威尼斯人正門大堂 → 澳門國際機場',d:'飯店免費車首班 10:00 太晚，08:45 退房請禮賓人員叫車。',a:[30]},
  {uid:'d5-flight',s:[2027,2,2,11,40],e:[2027,2,2,13,25],t:'回程班機 澳門 → 桃園',l:'澳門國際機場',d:'09:30 前抵達機場辦理報到與安檢，落地與返家時間以當日航班動態為準。',a:[120,30]}
 ];
 const fold=line=>{
  const enc=new TextEncoder();
  if(enc.encode(line).length<=75)return line;
  let out='',cur='',bytes=0;
  for(const ch of line){
   const b=enc.encode(ch).length;
   if(bytes+b>(out?74:75)){out+=(out?'\r\n ':'')+cur;cur=ch;bytes=b}
   else{cur+=ch;bytes+=b}
  }
  return out+(cur?(out?'\r\n ':'')+cur:'');
 };
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Macao 2027 Family Itinerary//ZH-TW','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:2027 澳門五天四夜（'+planNames[plan]+'）'];
 for(const ev of events){
  lines.push('BEGIN:VEVENT','UID:'+ev.uid+'-'+plan+'@macao-2027','DTSTAMP:'+stamp,'DTSTART:'+utc(...ev.s),'DTEND:'+utc(...ev.e),'SUMMARY:'+esc(ev.t),'LOCATION:'+esc(ev.l),'DESCRIPTION:'+esc(ev.d));
  const alarms=new Set(ev.a);
  if(extraAlarm)alarms.add(Number(extraAlarm));
  for(const mins of alarms)lines.push('BEGIN:VALARM','TRIGGER:-PT'+mins+'M','ACTION:DISPLAY','DESCRIPTION:'+esc(ev.t),'END:VALARM');
  lines.push('END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 return lines.map(fold).join('\r\n');
}
for(const btn of all('.ics-export')){
 btn.onclick=()=>{
  const blob=new Blob([buildIcs()],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob), a=doc.createElement('a');
  a.href=url;a.download='macao-2027-'+plan+'.ics';
  doc.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notify('已匯出「'+planNames[plan]+'」手機行事曆（.ics）。');
 };
}
