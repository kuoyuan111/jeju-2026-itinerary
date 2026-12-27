// Family view always uses the selected plan and the visible clock values.
const quick=id('quick'),quickList=id('quick-list'),quickActions=id('quick-actions');
let quickDay='d1';
function control(text,action){
 const b=doc.createElement('button');b.type='button';b.textContent=text;b.onclick=action;
 return b;
}
function quickRows(){
 return activeStops(quickDay).map(stop=>({
  stop,name:stop.querySelector('h4').textContent,
  time:stop.querySelector('.when time').textContent,
  key:stop.querySelector('[data-place]')?.dataset.place
 }));
}
function guideIcon(symbol){
 const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('class','ico');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
 const use=doc.createElementNS(icon.namespaceURI,'use');
 use.setAttribute('href','#i-'+symbol);icon.append(use);
 return icon;
}
function quickAction(symbol,label,action){
 const button=control(label,action);
 button.prepend(guideIcon(symbol));
 return button;
}
function drawQuick(){
 const rows=quickRows();
 id('quick-rain').open=false;
 id('quick-rain').querySelector('p').textContent=rainIdeas()[quickDay];
 hideBooking();
 updateDeadline(rows);id('quick-status').textContent='';
 id('quick-days').replaceChildren();
 for(const [day,date] of Object.entries(dayDates)){
  const b=control(date,()=>{
   quickDay=day;drawQuick();quick.scrollTop=0;
   id('quick-days').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  });
  b.setAttribute('aria-label',tripDayNames[day]);
  b.setAttribute('aria-pressed',String(day===quickDay));id('quick-days').append(b);
 }
 const variant=doc.createElement('small');
 variant.textContent=planNames[plan];
 id('quick-date').replaceChildren(tripDayNames[quickDay],variant);
 quickList.replaceChildren();quickActions.replaceChildren(quickAction('taxi','回飯店',()=>showTaxiCard('hotel')));
 quickActions.append(quickAction('pin','集合卡',openMeeting));
 quickActions.append(quickAction('wallet','當日記帳',()=>{quick.close();openDayCash(quickDay)}));
 quickActions.append(quickAction('map','當日地圖',()=>{
  quick.close();
  goToStop(id(quickDay).querySelector('.route-map'));
 }));
 quickActions.append(quickAction('coin','匯率換算',openCalc));
 quickActions.append(quickAction('phone','緊急電話',()=>{
  quick.close();
  const go=()=>{const target=id('prep-contacts');if(target)jumpTo(target);};
  if(dest==='prep')go();
  else{
   window.addEventListener('hashchange',()=>{if(dest==='prep')go();},{once:true});
   location.hash=hashFor('prep',plan);
  }
 }));
 for(const row of rows){
  const li=doc.createElement('li');
  const jump=control(row.time+'　'+row.name,()=>{quick.close();goToStop(row.stop)});
  const meta=doc.createElement('small');meta.textContent=row.time;
  jump.replaceChildren(meta,row.name);
  li.append(jump);quickList.append(li);
  if(taxiCards[row.key]){
   const taxi=control('司機卡',()=>showTaxiCard(row.key));
   taxi.setAttribute('aria-label','司機卡 · '+row.name);li.append(taxi);
  }
 }
 quickKit.show(id(quickDay));
 dailyCalendar(engine,trip,plan,Number(quickDay.slice(1))-1);
 refreshQuick();
}
for(const day of ['home',...Object.keys(dayDates)]){
 const launch=control('家人快覽',()=>{
  quickDay=day==='home'?(liveDate().day||'d1'):day;
  drawQuick();quick.showModal();quick.scrollTop=0;
 });
 launch.insertAdjacentHTML('afterbegin','<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2 20v-2a7 6 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 7m2 2a6 6 0 0 1 4 6"/></svg>');
 launch.className='quick-open js-only';launch.setAttribute('aria-haspopup','dialog');
 if(day==='home')$('.overview-links').prepend(launch);
 else id(day).querySelector('.day-photo').append(launch);
}
id('quick-close').onclick=()=>quick.close();
function updateDeadline(rows){
 const cur=getMacaoDateObj(),now=cur.h*60+cur.min;
 const label=id('quick-deadline');label.textContent='';
 if(tripIsoDates[cur.iso]!==quickDay)return;
 for(const {stop} of rows){
  const {slot,until}=stop.dataset;
  if(!slot&&!until)continue;
  const original=originalTimes[stop.querySelector('.when').dataset.original];
  const time=original.querySelectorAll('time')[slot?0:1].textContent;
  const left=minutesOf(time)-now;
  if(left<0)continue;
  label.textContent='原訂 '+time+' '+(slot||until)+' · '+(left?'還有 '+left+' 分鐘':'時間到了')+'（以票券為準）';
  break;
 }
}
const meetTime=id('meet-time'),meetNote=id('meet-note');
const meeting=id('meeting'),meetStop=id('meet-stop'),meetCard=id('meet-card');
function openMeeting(){
 const rows=quickRows();
 meetStop.replaceChildren(...rows.map((row,i)=>new Option(row.time+' '+row.name,String(i))));
 const current=rows.findIndex(r=>r.stop.dataset.live);
 meetStop.selectedIndex=Math.max(0,current);
 setMeeting();meeting.showModal();
}
function setMeeting(){
 const row=quickRows()[meetStop.selectedIndex];
 id('meet-status').textContent='';meetTime.value=row.time.slice(-5);meetNote.value='';
 paintMeeting();
}
function paintMeeting(){
 const row=quickRows()[meetStop.selectedIndex];
 const when=doc.createElement('strong'),where=doc.createElement('div');
 when.textContent=meetTime.value||'請選時間';where.textContent=row.name;
 const offset=row.time.startsWith('次日')?1:row.time.startsWith('兩天後')?2:0;
 const date=new Date(Date.UTC(2027,0,28+Number(quickDay[1])+offset));
 meetCard.replaceChildren((date.getUTCMonth()+1)+'/'+date.getUTCDate()+' · 集合時間（UTC+8）',when,where,meetNote.value.trim());
}
meetStop.onchange=setMeeting;
id('meet-close').onclick=()=>meeting.close();
meetTime.oninput=meetNote.oninput=paintMeeting;
meeting.addEventListener('close',()=>{
 meetNote.value='';meetCard.replaceChildren();id('meet-status').textContent='';
});
id('meet-tools').append(control('複製集合資訊',async()=>{
 if(!meetTime.reportValidity())return;
 const content=meetCard.innerText;
 let ok=false;
 try{await navigator.clipboard.writeText(content);ok=true}catch{}
 id('meet-status').textContent=ok?'已複製集合資訊。':'請長按上方集合卡複製。';
}));
// Lay out at export resolution, independently of device zoom and screen width.
// Reuse the inline skyline without requesting a remote image or new fonts.
const coverArt=new Image();
const skyline=$('.skyline').cloneNode(true);
skyline.setAttribute('width','1100');skyline.setAttribute('height','330');
coverArt.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(skyline));
function saveTripImage(filename,title,subtitle,rows){
 const canvas=doc.createElement('canvas');canvas.width=1080;
 const ctx=canvas.getContext('2d');
 const wrap=(value,size,width)=>{
  ctx.font='700 '+size+'px system-ui,sans-serif';
  const lines=[];let line='';
  for(const c of value){
   if(line&&ctx.measureText(line+c).width>width){lines.push(line);line=''}
   line+=c;
  }
  return [...lines,line];
 };
 const single=rows.length===1;
 const entries=rows.map(([time,text])=>[time,wrap(text,single?62:44,single?940:650)]);
 const header=300;
 canvas.height=header+112+entries.reduce((sum,[,lines])=>sum+(single?208+lines.length*90:62+lines.length*64),0);
 const draw=(text,x,y,size,color,max=940)=>{
  ctx.fillStyle=color;ctx.font='700 '+size+'px system-ui,sans-serif';ctx.fillText(text,x,y,max);
 };
 ctx.fillStyle='#fcfaf4';ctx.fillRect(0,0,1080,canvas.height);
 const sea=ctx.createLinearGradient(0,0,1080,header);
 sea.addColorStop(0,'#092f3a');sea.addColorStop(1,'#15675e');
 ctx.fillStyle=sea;ctx.fillRect(0,0,1080,header);
 if(coverArt.naturalWidth)ctx.drawImage(coverArt,614,58,460,138);
 draw('MACAO   /   2027',60,76,32,'#ffda94');
 draw(title,60,172,64,'#ffffff',540);
 draw(subtitle,60,255,35,'#d8efe8');
 let y=header;
 for(const [time,lines] of entries){
  if(single){
   draw(time,60,y+146,122,'#116c60');
   lines.forEach((s,i)=>draw(s,60,y+245+i*90,62,'#163942'));
   y+=208+lines.length*90;
  }else{
   draw(time,60,y+80,48,'#116c60',208);
   ctx.fillStyle='#d58c42';ctx.beginPath();ctx.arc(300,y+62,9,0,2*Math.PI);ctx.fill();
   lines.forEach((s,i)=>draw(s,346,y+78+i*64,44,'#163942',674));
   y+=62+lines.length*64;
  }
  ctx.fillStyle='#d1ded7';ctx.fillRect(60,y,960,2);
 }
 draw('澳門五天四夜    ·    UTC+8',60,y+70,30,'#49626a');
 const a=doc.createElement('a');a.download=filename;a.href=canvas.toDataURL('image/png');a.click();
}
id('meet-tools').append(control('下載集合圖',()=>{
 if(!meetTime.reportValidity())return;
 const text=meetCard.querySelector('div').textContent;
 saveTripImage('meeting-'+quickDay+'.png','集合卡',meetCard.firstChild.textContent,
  [[meetTime.value,text+(meetNote.value.trim()?' · '+meetNote.value.trim():'')]]);
}));
id('day-image').onclick=()=>saveTripImage('macao-'+quickDay+'-'+plan+'.png',
 tripDayNames[quickDay],planNames[plan]+' · 依目前時間表，票券以原訂為準',
 quickRows().map(r=>[r.time,r.name]));
async function copyQuick(value){
 try{await navigator.clipboard.writeText(value);id('quick-status').textContent='已複製，可貼給家人。'}
 catch{id('quick-status').textContent='無法存取剪貼簿。可長按選取下列文字。\n'+value}
}
id('quick-share').append(control('複製文字',()=>copyQuick([
 tripDayNames[quickDay]+' · '+planNames[plan],
 ...quickRows().map(r=>r.time+' '+r.name),
 '依目前時間表，請核對票券原訂時間。'
].join('\n'))));
if(hosted)id('quick-share').append(control('複製連結',()=>{
 const url=new URL(location.pathname,location.origin);
 url.hash=hashFor(quickDay,plan);
 copyQuick(url.href);
}));
const booking=id('quick-booking'),bookingContent=booking.querySelector('div');
function hideBooking(){booking.open=false;bookingContent.replaceChildren()}
booking.ontoggle=()=>{
 bookingContent.replaceChildren();
 if(!booking.open||!quick.open)return;
 const keys=quickDay==='d3'?['teamlab','show',...(plan==='dual'?['tower']:[])]:
  quickDay==='d1'||quickDay==='d5'?['flight','hotel']:['hotel'];
 for(const field of vaultInputs){
  if(!keys.includes(field.dataset.vault)||!field.value.trim())continue;
  const p=doc.createElement('p');p.textContent=field.closest('label').textContent.trim()+' · '+field.value;bookingContent.append(p);
 }
 if(!bookingContent.childElementCount)bookingContent.textContent='尚無相關紀錄，可到行前備忘填寫。';
};
quick.addEventListener('close',hideBooking);
doc.addEventListener('visibilitychange',()=>{if(doc.hidden)hideBooking()});
id('quick-size').onclick=()=>{
 const enlarged=quick.classList.toggle('enlarged');
 id('quick-size').setAttribute('aria-pressed',String(enlarged));
};
