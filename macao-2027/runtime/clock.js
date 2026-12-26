// Actual observations are local to one day and one itinerary. Always project from
// the original clock times so editing an entry never accumulates an old delay.
const minutesOf=value=>value===''?null:Number(value.slice(0,2))*60+Number(value.slice(3,5));
const clockText=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const tripTime=m=>(m>=2880?'兩天後 ':m>=1440?'次日 ':'')+clockText(m);
const clockRange=(a,b)=>tripTime(a)+'–'+tripTime(b);
 function macaoNow(){
 const cur=getMacaoDateObj();
 return clockText(cur.h*60+cur.min);
}
function projectTimes(rows,actual){
 // Index 0 is reserved for a departure before the first timed stop (Day 3).
 let shift=actual[0]==null?0:actual[0]-rows[0].from+10;
 let previous=null,observed=actual[0]??0;
 return rows.map(row=>{
  const {from,to,slot,until,firstBus,inKey,outKey}=row;
  const arrive=actual[inKey],leave=actual[outKey];
  const proposed=from+shift;
  const start=arrive??(slot?from:firstBus?Math.max(from,proposed):proposed);
  // Actual departures can delay a flight. A real start after a booked slot
  // has finished cannot be paired with that slot's now-past end.
  const lateStart=slot&&arrive!=null&&(row.journey||arrive>=to);
  const end=leave??((slot||until)&&!lateStart?to:start+(to-from));
  let warning='',hint='';
  if(slot){
   hint=slot+'原訂 '+clockText(from);
   const ready=arrive??(previous+row.approach);
   if(ready>from)warning=slot+' '+clockText(from)+'，'+(arrive==null?'預計':'實際')+'晚 '+(ready-from)+' 分鐘。'+(slot==='班機'?'請核對航班動態。':'請確認入場時間。');
   if(lateStart&&leave==null&&arrive>from)warning+='結束時間暫按原時長推算。';
  }else if(until){
   hint=clockText(to)+' '+until;
   if(start>=to||end>to)warning='預計時間已碰上 '+clockText(to)+' '+until+'，請立即確認安排。';
   else if(until==='起飛'&&to-start<120)warning='距 '+clockText(to)+' 起飛僅剩 '+(to-start)+' 分鐘，請確認報到截止時間。';
   else if(until==='開演'&&to-start<30)warning='距 '+clockText(to)+' 開演僅剩 '+(to-start)+' 分鐘，請預留驗票和入座時間。';
  }else if(firstBus&&proposed<from&&arrive==null){
   hint='最早搭 '+clockText(from)+' 首班車';
  }else if(firstBus&&start>from){
   hint='已過首班時間，下一班以現場為準';
  }
  if(leave==null&&row.panda&&(start<600||start>1005||end>1020||(start<840&&end>780)))warning='熊貓館開放時間為 10:00–13:00、14:00–17:00，請確認入館時段。';
  // Actual times are validated in save(). Arriving before a forecast is not a conflict.
  if(!hint&&arrive!=null&&previous!=null&&previous>arrive)hint='前一站結束時間為預估，後續以本站實際時間為準';
  if(!warning&&end<start)warning='紀錄早於原本推算，請補記這站的開始時間。';
  // A new actual time replaces the previous offset. A fixed end absorbs it.
  observed=leave??arrive??observed;
  previous=Math.max(end,observed);
  shift=previous-to;
  return {start,end,arrive,leave,hint,warning};
 });
}

const timeDialog=id('recordTime'),inField=id('clock-in'),outField=id('clock-out');
const originalTimes=[];
let editing;
function bindNow(container){
 for(const button of container.querySelectorAll('.clock-now')){
  button.onclick=()=>{const input=button.previousElementSibling;input.value=macaoNow();input.dispatchEvent(new Event('input'));input.focus()};
 }
}
function fieldTime(field){
 const time=minutesOf(field.value);
 return time==null?null:time+(id(field.id+'-next').checked?1440:0);
}
// Suggest the following day for an overnight entry; the user can override it.
function suggestDate(field){
 if(!editing)return;
 const {row}=editing;
 const started=field===outField?fieldTime(inField):null;
 const reference=started??(field===inField?row.projected.start:row.projected.end);
 const time=minutesOf(field.value);
 // A 23:55 pickup can be ten minutes earlier than a 00:05 forecast.
 const nearerTomorrow=reference>=1440&&Math.abs(time+1440-reference)<Math.abs(time-reference);
 id(field.id+'-next').checked=time!=null&&(
  (started!=null&&started>=1440)||nearerTomorrow||(reference>=1080&&reference<1440&&time<360)
 );
}
for(const field of [inField,outField]){
 const next=id(field.id+'-next');
 next.onchange=()=>next.dataset.manual='true';
 field.oninput=()=>{
  if(!next.dataset.manual)suggestDate(field);
  if(field===inField&&outField.value&&!id('clock-out-next').dataset.manual&&editing?.initialOut==null)suggestDate(outField);
 };
}
function editStop(view,row){
 const {actual}=view;
 editing={view,row,initialIn:actual[row.inKey],initialOut:actual[row.outKey]};
 id('clock-title').textContent=row.name;
 for(const [index,field] of [inField,outField].entries()){
  field.labels[0].textContent='實際'+row.labels[index];
  const next=id(field.id+'-next');
  next.setAttribute('aria-label',row.labels[index]+'時間為次日');
  const stored=actual[index===0?row.inKey:row.outKey];
  next.checked=stored>=1440;
  delete next.dataset.manual;
  field.nextElementSibling.setAttribute('aria-label',row.labels[index]+'填入現在時間');
 }
 id('clock-original').textContent='原訂 '+clockRange(row.from,row.to)+'　'+(row.slot||row.until?'固定時程':'可調整');
 inField.value=actual[row.inKey]==null?'':clockText(actual[row.inKey]);
 outField.value=actual[row.outKey]==null?'':clockText(actual[row.outKey]);
 id('clock-guide').textContent=row.slot||row.until
  ?'實際時間會另外標示。班機、預約及演出仍以原訂時間為準。'
  :'可以只填一欄。只填開始時間，這站的時長不變。填了結束時間，下一站就從那時接續。';
 id('clock-error').textContent='';
 timeDialog.querySelector('.clock-clear').hidden=!inField.value&&!outField.value;
 timeDialog.showModal();
}
function recordTime(clear){
 const {view,row}=editing;
 const a=clear?null:fieldTime(inField),b=clear?null:fieldTime(outField);
 const fail=message=>{id('clock-error').textContent=message};
 if(!clear&&a==null&&b==null)return fail('請至少填入一個實際時間。');
 if(a!=null&&b!=null&&b<a)return fail(row.labels[1]+'時間不可早於'+row.labels[0]+'時間。跨午夜請勾選次日。');
 const error=view.save({[row.inKey]:a,[row.outKey]:b},editing);
 if(error)return fail(error);
 timeDialog.close();
}
bindNow(timeDialog);
timeDialog.querySelector('form').onsubmit=e=>{e.preventDefault();recordTime(false)};
timeDialog.querySelector('.clock-clear').onclick=()=>recordTime(true);
for(const b of timeDialog.querySelectorAll('.clock-cancel,.clock-close'))b.onclick=()=>timeDialog.close();

const journalPrefix=(bucket??"")+'macao-2027-journal-v1-'+(own?'family':'travel')+'-';
const journals=new Map();
for(const [day,date] of Object.entries(dayDates)){
 const panel=id(day),box=doc.createElement('details'),summary=doc.createElement('summary');
 const input=doc.createElement('textarea'),status=doc.createElement('small');
 const key=journalPrefix+day;
 box.className='journal js-only';summary.textContent=date+' 旅遊日記';
 input.setAttribute('aria-label',summary.textContent);
 input.placeholder='今天最喜歡哪一站？記下餐廳、好玩的事或明天要買的東西。';
 input.autocomplete='off';input.rows=4;
 status.setAttribute('role','status');
 status.textContent='只存在這台裝置，不列印或放入分享行程。';
 try{input.value=localStorage.getItem(key)||''}catch{}
 input.oninput=()=>{
  try{
   if(input.value)localStorage.setItem(key,input.value);else localStorage.removeItem(key);
   status.textContent=input.value?'日記已存在本機。':'已清空這天的日記。';
  }catch{status.textContent='無法儲存，請先複製日記內容。'}
 };
 journals.set(day,{input,status});
 box.append(summary,input,status);
 panel.querySelector('.turn').before(box);
}
const dayKitKey=(bucket??"")+'macao-2027-kit-v1-'+(own?'family':'travel');
const dayKits=[];
function readKit(){
 try{
  const saved=JSON.parse(localStorage.getItem(dayKitKey));
  if(Array.isArray(saved))return new Set(saved.filter(x=>typeof x==='string'));
 }catch{}
 return new Set();
}
let packed=readKit();
function refreshKits(){
 for(const {boxes,heading} of dayKits){
  for(const box of boxes)box.checked=packed.has(box.value);
  const done=boxes.filter(box=>box.checked).length;
  heading.textContent='出門前確認 · '+done+' / '+boxes.length+(done===boxes.length?'　已備妥':'');
 }
}
function makeKit(day,schedule){
 const details=doc.createElement('details'),heading=doc.createElement('summary');
 details.className='day-kit js-only';
 details.append(heading);
 const tasks={
  d1:['護照與機票','託運行李與隨身包','飯店訂房資料'],
  d2:['步行鞋與雨具','的士車資','摩天輪營運情況'],
  d3:['teamLab 入場憑證','水舞間場次與座位','散場回飯店方式'],
  d4:['博物館票券與年齡證明','步行鞋與雨具','回程接駁與備用車資'],
  d5:['護照與回程機票','床頭、插座與保險箱','行李件數與退房叫車']
 }[day];
 if(schedule.querySelector('[data-place="tower"]'))tasks.push('旋轉餐廳訂位資料');
 const boxes=['手機、行動電源與錢包',...tasks].map(task=>{
  const label=doc.createElement('label'),box=doc.createElement('input');
  box.type='checkbox';box.autocomplete='off';box.value=day+'-'+task;
  box.onchange=()=>{
   if(box.checked)packed.add(box.value);else packed.delete(box.value);
   refreshKits();
   try{localStorage.setItem(dayKitKey,JSON.stringify([...packed]))}catch{notify('出門清單只在本頁有效')}
  };
  label.append(box,task);details.append(label);
  return box;
 });
 dayKits.push({boxes,heading});refreshKits();
 return details;
}
window.addEventListener('storage',e=>{
 if(e.key===dayKitKey||e.key===null){packed=readKit();refreshKits()}
});
function setupDayClock(schedule,number){
 const day=schedule.closest('.panel').id;
 const variants=schedule.closest('.variant')?.dataset.for;
 const variant=variants?.split(' ')[0]||'all';
 const summary=doc.createElement('span');
 summary.className='clock-summary';
 if(variants){summary.classList.add('variant');summary.dataset.for=variants}
 $('.overview[href="#'+day+'"] .overview-copy').append(summary);
 const bar=id('dayTiming').content.firstElementChild.cloneNode(true);
 const input=bar.querySelector('input'),report=bar.querySelector('.clock-report'),reset=bar.querySelector('.clock-reset');
 const view={actual:{},save};
 const rows=Array.from(schedule.querySelectorAll('.stop'),(stop,i)=>{
  const when=stop.querySelector('.when'),range=when.querySelector('span'),[begin,finish]=range.querySelectorAll('time');
  const name=stop.querySelector('h4').textContent;
  const journey=stop.hasAttribute('data-journey');
  const labels=journey?['出發','抵達']:['抵達','離開'];
  const {slot,until,firstBus}=stop.dataset;
  const button=doc.createElement('button'),label=doc.createElement('b'),note=doc.createElement('div');
  when.dataset.original=originalTimes.push(when.cloneNode(true))-1;
  button.type='button';button.className='clock-edit';button.setAttribute('aria-haspopup','dialog');
  note.className='clock-detail';
  when.prepend(button);button.append(range,label);when.append(note);
  const row={name,labels,journey,from:minutesOf(begin.textContent),to:minutesOf(finish.textContent),
   inKey:i*2+1,outKey:i*2+2,departure:stop.hasAttribute('data-departure'),slot,until,firstBus:firstBus!==undefined,approach:Number(stop.dataset.approach||0),
   panda:!!stop.querySelector('[data-place="panda"]'),
   button,begin,finish,dash:range.querySelector('i'),duration:when.querySelector('small'),note,label};
  button.onclick=()=>editStop(view,row);
  return row;
 });
 const origin=rows.find(r=>r.departure)||rows[0];
 const departKey=day==='d3'?0:origin.inKey;
 const base=origin.from-(day==='d3'?10:0);
 const unset=bar.querySelector('.clock-unset');
 unset.onclick=()=>save({[departKey]:null});
 const caption=day==='d1'?'抵達桃園機場':day==='d5'?'離店上車':'實際出門';
 input.id='departure-'+number;
 bar.querySelector('label').htmlFor=input.id;
 bar.querySelector('strong').textContent=caption;
 bar.querySelector('small').textContent='原訂 '+clockText(base);
 input.setAttribute('aria-label',caption+'時間');
 if(day==='d3')bar.querySelector('.clock-help').prepend('先留 10 分鐘走到餅店。');
 if(day==='d4')bar.querySelector('.clock-help').textContent='點各站時間可記錄抵達或離開。接駁時間為估計，請以現場班次為準。';
 const dwellEl=id('dwellGuardTpl').content.firstElementChild.cloneNode(true);
 const dwellStartInput=dwellEl.querySelector('.dwell-start');
 const dwellLimitSelect=dwellEl.querySelector('.dwell-limit');
 const dwellPill=dwellEl.querySelector('.dwell-pill');
 const dwellReport=dwellEl.querySelector('.dwell-report');
 const dwellClear=dwellEl.querySelector('.dwell-clear');
 const dwellKey=(bucket??"")+'macao-2027-dwell-v1-'+(own?'family':'travel')+'-'+day+'-'+variant;
 let dwellState={start:'',limit:630};
 function loadDwell(){
  try{
   const saved=JSON.parse(localStorage.getItem(dwellKey)||'null');
   if(saved&&typeof saved==='object')return {start:typeof saved.start==='string'?saved.start:'',limit:[600,630,660].includes(saved.limit)?saved.limit:630};
  }catch(e){}
  return {start:'',limit:630};
 }
 function saveDwell(next){
  dwellState=next;
  try{
   if(next.start)localStorage.setItem(dwellKey,JSON.stringify(next));
   else localStorage.removeItem(dwellKey);
  }catch(e){}
 }
 dwellState=loadDwell();
 dwellStartInput.value=dwellState.start;
 dwellLimitSelect.value=String(dwellState.limit);
 const delayTip=doc.createElement('div');
 delayTip.className='delay-tip js-only';
 function showDelay(last,minutes){
  delayTip.replaceChildren();
  if(minutes<30)return;
  const upcoming=rows.slice(Math.ceil(last/2));
  if(!upcoming.length)return;
  const options={
   d2:[['官也街','縮短逛街時間'],['摩天輪','先確認是否已購票，未購票可略過'],['永利皇宮','可省下等候表演的時間']],
   d3:[['安德魯','可略過排隊，優先前往 teamLab']],
   d4:[['瑪嘉烈','可略過排隊'],['大三巴','縮短拍照停留'],['漁人碼頭','可略過拍照，另確認回程上車處']]
  };
  const choices=(options[day]||[]).flatMap(([name,tip])=>{
   const row=upcoming.find(r=>r.name.includes(name)&&!r.slot&&!r.until&&!r.journey);
   return row?[{row,tip}]:[];
  });
  if(!choices.length)return;
  const title=doc.createElement('strong');
  title.textContent='最近紀錄晚 '+minutes+' 分鐘 · 可調整的停留';
  delayTip.append(title);
  for(const {row,tip} of choices.slice(0,minutes>=60?2:1)){
   const link=doc.createElement('button');link.type='button';
   link.textContent=row.name+' · '+tip+' →';
   link.onclick=()=>goToStop(row.button.closest('.stop'));
   delayTip.append(link);
  }
  delayTip.append('點站名查看。原時間表不變，請先核對預約和回程。');
 }
 const completion=doc.createElement('div');
 completion.className='record-progress js-only';
 completion.setAttribute('role','status');
 schedule.querySelector('.schedHead').after(bar,completion,delayTip,dwellEl,makeKit(day,schedule));
 bindNow(bar);
 dwellEl.querySelector('.dwell-now').onclick=()=>{dwellStartInput.value=macaoNow();dwellStartInput.focus()};
 const applyDwell=()=>{
  if(!dwellStartInput.value){notify('請先填入出門前換妥時間。');dwellStartInput.focus();return}
  saveDwell({start:dwellStartInput.value,limit:Number(dwellLimitSelect.value)||630});
  paintDwell();
 };
 dwellEl.querySelector('.dwell-save').onclick=applyDwell;
 dwellStartInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyDwell()}};
 dwellClear.onclick=()=>{
  dwellStartInput.value='';
  saveDwell({start:'',limit:Number(dwellLimitSelect.value)||630});
  paintDwell();
 };
 dwellLimitSelect.onchange=()=>{
  if(dwellState.start){saveDwell({start:dwellState.start,limit:Number(dwellLimitSelect.value)||630});paintDwell()}
 };
 window.addEventListener('storage',event=>{
  if(event.key===null||event.key===dwellKey){
   dwellState=loadDwell();
   dwellStartInput.value=dwellState.start;
   dwellLimitSelect.value=String(dwellState.limit);
   paintDwell();
  }
 });
 let lastProjected=[];
 function fmtDur(mins){
  const h=Math.floor(mins/60),m=mins%60;
  return (h?h+' 小時 ':'')+m+' 分';
 }
 function paintDwell(){
  dwellEl.classList.remove('is-warn','is-over');
  dwellReport.className='dwell-report';
  dwellClear.hidden=!dwellState.start;
  if(!dwellState.start||!lastProjected.length){
   dwellPill.textContent='未設定';
   dwellReport.textContent='';
   return;
  }
  const startMin=minutesOf(dwellState.start);
  const lastIdx=rows.length-1, lastRow=rows[lastIdx], lastProj=lastProjected[lastIdx];
  const targetAt=day==='d5'?lastProj.end:(lastRow.journey?lastProj.end:lastProj.start);
  const targetLabel=day==='d5'?'起飛':'回房';
  let elapsed=targetAt-startMin;
  if(elapsed<0)elapsed+=1440;
  const limit=dwellState.limit, deadline=startMin+limit;
  if(elapsed>limit){
   const over=elapsed-limit;
   dwellEl.classList.add('is-over');
   dwellPill.textContent='⚠️ 超過 '+fmtDur(over);
   dwellReport.classList.add('over');
   dwellReport.textContent='預估 '+tripTime(targetAt)+' '+targetLabel+'，已留置 '+fmtDur(elapsed)+'（超過上限 '+fmtDur(over)+'，期限 '+tripTime(deadline)+'）。建議提早叫車回飯店或縮短後段停留。';
  }else if(limit-elapsed<=30){
   const left=limit-elapsed;
   dwellEl.classList.add('is-warn');
   dwellPill.textContent='⏳ 僅餘 '+left+' 分';
   dwellReport.classList.add('warn');
   dwellReport.textContent='預估 '+tripTime(targetAt)+' '+targetLabel+'，留置約 '+fmtDur(elapsed)+'（距期限 '+tripTime(deadline)+' 僅剩 '+left+' 分鐘，預留餘裕偏緊）。';
  }else{
   const left=limit-elapsed;
   dwellPill.textContent='✅ 預估 '+fmtDur(elapsed);
   dwellReport.classList.add('ok');
   dwellReport.textContent='預估 '+tripTime(targetAt)+' '+targetLabel+'，留置約 '+fmtDur(elapsed)+'（期限 '+tripTime(deadline)+'，尚餘 '+fmtDur(left)+'）。'+(day==='d5'?'請另加計航程與返家路程。':'');
  }
 }
 liveUpdaters.push((todayId,nowMin)=>{
  const activeDay=todayId===day&&!schedule.closest('.variant[hidden]');
  let picked='';
  let matched=false;
  rows.forEach((row,i)=>{
   const li=row.button.closest('.stop');
   li.classList.remove('is-now','is-next');
   li.removeAttribute('data-live');
   if(!activeDay||!lastProjected[i]||matched)return;
   const {start,end}=lastProjected[i];
   if(nowMin>=start&&nowMin<end){
    li.classList.add('is-now');
    li.dataset.live='進行中';
    picked='進行中：'+row.name+'（'+clockRange(start,end)+'）';
    const next=lastProjected[i+1];
    if(next){
     const wait=next.start-nowMin;
     picked+=' · 下一站 '+tripTime(next.start)+' '+rows[i+1].name+
      (wait>0?'（還有 '+wait+' 分鐘）':'（時間重疊，請核對行程）');
    }
    matched=true;
   }else if(nowMin<start){
    li.classList.add('is-next');
    li.dataset.live='下一站';
    picked='下一站：'+tripTime(start)+' '+row.name+'（還有 '+(start-nowMin)+' 分鐘）';
    matched=true;
   }
  });
  if(activeDay&&!matched&&lastProjected.length)picked='今日預定行程已結束，祝好好休息。';
  return activeDay?picked:'';
 });
 const storageKey=(bucket??"")+'macao-2027-clock-v1-'+(own?'family':'travel')+'-'+day+'-'+variant;
 const signature=rows.map(r=>r.from+'-'+r.to).join(',');
 let temporary=false,draft=false;
 const inputError=doc.createElement('span');
 inputError.className='clock-alert';
 function showInputError(message){
  inputError.textContent=message;
  report.prepend(inputError);
  input.focus();
 }
 input.oninput=()=>{draft=true;inputError.remove()};
 function valid(data){
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  let last=-1;
  for(const [key,value] of Object.entries(data)){
   if(!/^([1-9]\d*|0)$/.test(key)||+key>rows.length*2||(+key===0&&day!=='d3')
      ||!Number.isInteger(value)||value<0||value>=2880||value<last)return false;
   last=value;
  }
  return true;
 }
 function readRecords(){
  try{
   const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
   return saved?.signature===signature&&valid(saved.actual)?saved.actual:{};
  }catch(e){temporary=true;return view.actual}
 }
 view.actual=readRecords();
 // Other open tabs can log a different stop. Merge the latest snapshot before
 // writing, and never silently overwrite a change to the stop being edited.
 window.addEventListener('storage',event=>{
  if(temporary||event.key!==null&&event.key!==storageKey)return;
  view.actual=readRecords();
  paint(draft);
 });
 function save(changes,editor){
  const latest=temporary?view.actual:readRecords();
  if(editor&&(latest[editor.row.inKey]!==editor.initialIn||latest[editor.row.outKey]!==editor.initialOut)){
   view.actual=latest;
   paint(draft);
   return '這一站已在其他分頁變更。請關閉視窗，重新開啟後確認時間。';
  }
  const data=changes?{...latest}:{};
  for(const [key,value] of Object.entries(changes||{})){
   if(value==null)delete data[key];else data[key]=value;
  }
  if(!valid(data))return '時間與其他紀錄的先後順序不符，請核對前後站或清除該筆紀錄。';
  view.actual=data;
  try{
   if(Object.keys(data).length)localStorage.setItem(storageKey,JSON.stringify({signature,actual:data}));
   else localStorage.removeItem(storageKey);
   temporary=false;
  }catch(e){temporary=true}
  paint(!!editor&&draft&&editor.row.inKey!==departKey);
 }
 bar.onsubmit=e=>{
  e.preventDefault();
  if(!input.value&&view.actual[departKey]==null)return showInputError('請輸入時間，或點「現在」帶入澳門時間。');
  const picked=minutesOf(input.value);
  const error=save({[departKey]:picked==null?null:picked+(view.actual[departKey]>=1440?1440:0)});
  if(error){
   input.value=view.actual[departKey]==null?'':clockText(view.actual[departKey]);
   draft=false;
   showInputError(error);
  }
 };
 reset.onclick=()=>{
  if(confirm('清除此日目前方案的所有時間紀錄，恢復原訂行程？'))save(null);
 };
 function paint(keepDraft=false){
  const {actual}=view,stamps=Object.keys(actual);
  const projected=projectTimes(rows,actual);
  const alerts=[];
  if(!keepDraft){input.value=actual[departKey]==null?'':clockText(actual[departKey]);draft=false}
  reset.hidden=stamps.length===0;
  unset.hidden=day!=='d3'||actual[departKey]==null;
  rows.forEach((row,i)=>{
   row.projected=projected[i];
   const {start,end,arrive,leave,hint,warning}=projected[i];
   const recorded=arrive!=null||leave!=null;
   const changed=start!==row.from||end!==row.to;
   const single=end<start;
   row.begin.textContent=tripTime(single&&leave!=null?end:start);
   row.dash.hidden=row.finish.hidden=row.duration.hidden=single;
   row.finish.textContent=tripTime(end);
   row.duration.textContent=single?'':(end-start)+' 分鐘';
   row.button.closest('.stop').toggleAttribute('data-finished',leave!=null);
   row.button.toggleAttribute('data-recorded',recorded);
   row.label.textContent=recorded?'已記錄':'記時間';
   row.button.setAttribute('aria-label',row.name+'，'+(single?row.begin.textContent:clockRange(start,end))+'，記錄實際時間');
   const fields=[];
   if(arrive!=null)fields.push('實際'+row.labels[0]+' '+tripTime(arrive));
   if(leave!=null)fields.push('實際'+row.labels[1]+' '+tripTime(leave));
   if(hint&&!warning)fields.push(hint);
   if(changed)fields.push('原訂 '+clockRange(row.from,row.to));
   row.note.hidden=!fields.length&&!warning;
   row.note.textContent=fields.join(' · ')+(warning?(fields.length?'。':'')+warning:'');
   row.note.classList.toggle('clock-alert',!!warning);
   if(warning)alerts.push(warning.startsWith(row.slot||row.name)||warning.startsWith('熊貓館')?warning:row.name+'　'+warning);
  });
  report.replaceChildren();
  summary.textContent='';
  delayTip.replaceChildren();
  if(stamps.length){
   const last=Number(stamps[stamps.length-1]);
   const point=last===0?null:rows[Math.floor((last-1)/2)];
   const difference=actual[last]-(point?(last%2?point.from:point.to):base);
   showDelay(last,difference);
   const offset=difference===0?'準時':(difference>0?'晚 ':'早 ')+Math.abs(difference)+' 分鐘';
   const label=last===departKey?caption:point.name+' · '+point.labels[last%2?0:1];
   const latest=label+' '+tripTime(actual[last])+'（'+offset+'）';
   report.append(latest);
   const next=Math.ceil(last/2);
   if(next<rows.length)report.append((projected[next].start<actual[last]?'。下一站原訂 ':'。下一站 ')+tripTime(projected[next].start)+' '+rows[next].name+'。');
   const saved=doc.createElement('p');
   saved.textContent=temporary?'此瀏覽器未能儲存，重新整理後紀錄可能消失。':'此表的紀錄保存在本機瀏覽器，關閉再開仍會保留。';
   report.append(saved);
   summary.textContent='已校時 · '+latest+(alerts.length?' · 請確認時間':'');
  }
  for(const message of alerts){const alert=doc.createElement('span');alert.className='clock-alert';alert.textContent=message;report.append(alert)}
  const done=rows.filter(row=>actual[row.outKey]!=null).length;
  completion.replaceChildren();
  if(stamps.length){
   const meter=doc.createElement('progress');
   meter.max=rows.length;meter.value=done;meter.setAttribute('aria-label','已記錄結束時間的站數');
   completion.append('已記錄結束時間 '+done+' / '+rows.length+' 站',meter);
  }
  lastProjected=projected;
  if(stopQuery.value)findStops();
  paintDwell();
  updateLiveTrip();
 }
 paint();
}
