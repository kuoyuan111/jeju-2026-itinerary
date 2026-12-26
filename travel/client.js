(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), id=k=>document.getElementById(k);
const source=JSON.parse(id('trip-data').textContent), art=JSON.parse(id('art-data').textContent);
const loader=routeTools(document);
const pristine=$('main').cloneNode(true);
function mount(){
const controller=new AbortController(),{signal}=controller;
const choice=()=>engine.schedule(source,location.hash.split('~')[1]);
const selected=choice(), t={...source,days:selected.days};
const suffix=selected.plan.id==='regular'?'':'~'+selected.plan.id;
for(const [i,day] of t.days.entries()){
 if(day.variant!=='regular'){
  id('d'+(i+1)).replaceWith(id('alt-'+day.id+'-'+day.variant).content.cloneNode(true));
  const copy=$$('.overview-copy')[i];copy.querySelector('h3').textContent=day.title;copy.querySelector('p').textContent=day.summary;
 }
}
for(const a of $$('a[href^="#"]'))a.hash=a.hash.split('~')[0]+suffix;
for(const b of $$('[data-plan]')){
 b.setAttribute('aria-pressed',b.dataset.plan===selected.plan.id);
 b.onclick=()=>{location.hash=(location.hash.split('~')[0]||'#home')+(b.dataset.plan==='regular'?'':'~'+b.dataset.plan)};
}

const {days}=t, root=document.documentElement, prefix=storageNamespace(t.id);
const fmt=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}), dayText=d=>+d.slice(5,7)+'/'+(+d.slice(8,10));
const label=(d,i)=>'Day '+(i+1)+' · '+dayText(d.date)+' · '+d.title;
const clock=s=>s.flight?s.flight.start.slice(11,16):s.at?s.at+(s.by?' 前':''):s.slot;
const fullTime=s=>s.flight?clock(s)+' '+s.flight.from+' → '+(s.flight.end.slice(0,10)===s.flight.start.slice(0,10)?'':dayText(s.flight.end)+' ')+s.flight.end.slice(11,16)+' '+s.flight.to:clock(s)+(s.timeLabel?' '+s.timeLabel:'');
const title=s=>s.name+(s.optional?'（備選）':'');
function el(tag,text,cls){const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a}
function button(txt,run){const b=el('button',txt);b.type='button';b.onclick=run;return b}
let timer;
function toast(msg){id('msg').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>id('msg').textContent='',3000)}
function get(key,fallback){try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}}
function put(key,v){try{localStorage.setItem(prefix+key,JSON.stringify(v))}catch{toast('此瀏覽器無法保存資料，關閉後可能會消失。')}}
function saveFile(blob,name){
 const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function copy(text,target){
 try{await navigator.clipboard.writeText(text);if(target)target.textContent='已複製';else toast('已複製')}
 catch{window.prompt('請選取並複製',text)}
}
for(const img of $$('img[data-art]'))img.src=art[img.dataset.art];
root.classList.add('active');
const initialDark=matchMedia('(prefers-color-scheme:dark)').matches;
function theme(isDark){root.dataset.theme=isDark?'dark':'light';id('themeBtn').setAttribute('aria-pressed',isDark);$('#themeBtn span').textContent=isDark?'淺色':'深色'}
function big(value){root.classList.toggle('big',value);id('larger').setAttribute('aria-pressed',value)}
theme(get('dark',initialDark)===true);big(get('large',false)===true);
id('themeBtn').onclick=()=>{theme(root.dataset.theme!=='dark');put('dark',root.dataset.theme==='dark')};
id('larger').onclick=()=>{big(!root.classList.contains('big'));put('large',root.classList.contains('big'))};
id('print').onclick=()=>window.print();
function measure(){root.style.setProperty('--nav-height',$('.nav').offsetHeight+'px')}
const observer=new ResizeObserver(measure);observer.observe($('.nav'));measure();
const tripDate=()=>engine.localTime(t.zone).iso;
let todayIndex=-1;
function updateToday(){
 const today=tripDate();todayIndex=days.findIndex(d=>d.date===today);
 const banner=id('today-banner');banner.hidden=todayIndex<0;banner.replaceChildren();
 if(todayIndex>=0){
  const a=el('a',label(days[todayIndex],todayIndex)+' →');a.href='#d'+(todayIndex+1)+suffix;
  banner.append(el('b','今天的行程'),a);
 }
 const left=Math.round((Date.parse(t.start)-Date.parse(today))/86400000);
 id('countdown').replaceChildren(el('span',left>0?'出發倒數':todayIndex>=0?'行程第':'旅程共'),
 el('b',left>0?left:todayIndex>=0?todayIndex+1:t.count),left>0||todayIndex>=0?'天':'天'+(t.nights?' '+t.nights+' 夜':''));
}
function showToday(){
 updateToday();
 for(const x of allStops){
  x.row.classList.remove('is-now','is-next');delete x.row.dataset.live;
 }
 if(todayIndex<0)return;
 const {timed}=blocks[todayIndex],banner=id('today-banner');
 const current=timed.length&&engine.activeStop(timed.map(x=>x.projected),Math.floor((Date.now()-timed[0].rule.origin)/60000));
 if(!current){
  banner.append(el('span',timed.length?'今天定時的行程已結束，其他時段請看當日安排。':'今天是彈性行程，請依現場情況安排。'));
  return;
 }
 const x=timed[current.index];
 const status=current.state==='now'?'進行中':'下一站';
 x.row.classList.add('is-'+current.state);x.row.dataset.live=status;
 const jump=button(status+' · '+title(x.s)+(current.minutes?'（還有 '+current.minutes+' 分鐘）':'')+' →',()=>toRow(x));
 jump.className='guide-btn';banner.append(jump);
}
document.addEventListener('guide-clock',showToday,{signal});
const timeTick=setInterval(showToday,60000);
addEventListener('pageshow',showToday,{signal});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)showToday()},{signal});
const panels=$$('main>.panel'), allStops=days.flatMap((d,i)=>d.stops.map((s,j)=>({s,d,i,j,k:d.id+':'+s.id})));
const rows=$$('.trip-day .stop');allStops.forEach((x,i)=>x.row=rows[i]);
const blocks=attachTimeline({t,days,allStops,engine,get,put,signal,prefix,el,button,toast});
let active='home',last=Number(get('last',0)),after;
if(!days[last])last=0;
function offset(target){
 const bar=$('#'+active+' .day-nav'), head=$('.nav');
 const top=getComputedStyle(head).position==='sticky'?head.offsetHeight:0;
 const extra=bar&&getComputedStyle(bar).position==='sticky'?bar.offsetHeight:0;
 target.focus({preventScroll:true});
 window.scrollTo(0,Math.max(0,window.scrollY+target.getBoundingClientRect().top-top-extra-12));
}
function render(){
 const name=location.hash.slice(1).split('~')[0];active=panels.some(p=>p.id===name)?name:'home';
 for(const p of panels)p.hidden=p.id!==active;
 for(const link of $$('.nav a[href^="#"]')){
  if(link.hash==='#'+active+suffix)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 const day=/^d(\d+)$/.exec(active);
 if(day){last=Number(day[1])-1;put('last',last)}
 measure();
 const menu=$('.dates'),chosen=menu.querySelector('[aria-current]');
 if(chosen&&menu.scrollWidth>menu.clientWidth)menu.scrollLeft=chosen.offsetLeft-(menu.clientWidth-chosen.offsetWidth)/2;
 if(active!=='home')id('head-'+active)?.focus({preventScroll:true});
 window.scrollTo(0,active==='home'?0:$('.banner').offsetHeight);
 if(after){const fn=after;after=null;requestAnimationFrame(fn)}
}
function go(hash,then){
 for(const dialog of $$('dialog[open]'))dialog.close();
 hash+=suffix;after=then;if(location.hash==='#'+hash)render();else location.hash=hash;
}
function toRow(item){go('d'+(item.i+1),()=>offset(item.row))}
addEventListener('hashchange',()=>{
 if(choice().plan.id===selected.plan.id){render();return}
 controller.abort();observer.disconnect();clearInterval(timeTick);clearTimeout(timer);
 for(const d of $$('dialog[open]'))d.close();
 $('main').replaceWith(pristine.cloneNode(true));
 mount();
},{signal});
for(const b of $$('[data-jump]'))b.onclick=()=>{
 const panel=b.closest('.panel');
 for(const btn of panel.querySelectorAll('[data-jump]'))btn.removeAttribute('aria-current');
 b.setAttribute('aria-current','location');offset(panel.querySelector('.'+b.dataset.jump));
};
for(const a of $$('.nav a[href^="#"],.tail a[href^="#"]'))a.addEventListener('click',event=>{
 if(location.hash===a.hash){event.preventDefault(); render()}
},{signal});
const query=id('stop-query');
function line(x){
 const b=button(title(x.s),()=>toRow(x));b.prepend(el('small','Day '+(x.i+1)+' · '+dayText(x.d.date)+' · '+fullTime(x.s)));return b;
}
const norm=str=>str.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
function searchStops(){
 const keywords=query.value.trim().split(/\s+/).filter(Boolean).map(norm);
 const hits=keywords.length?allStops.filter(({i,d,s})=>{
  const bits=norm([dayText(d.date),d.title,title(s),s.note,fullTime(s),t.places[s.place]?.local,t.places[s.place]?.name].join(' '));
  return keywords.every(w=>/^(?:day|d)\d+$/.test(w)?Number(w.replace(/\D/g,''))===i+1:bits.includes(w));
 }):[];
 const list=id('stop-results');list.replaceChildren();id('stop-clear').hidden=!keywords.length;
 id('stop-count').textContent=keywords.length?(hits.length?'找到 '+hits.length+' 筆':'找不到，試試日期或景點名稱。'):'';
 for(const x of hits){const li=el('li');li.append(line(x));list.append(li)}
}
query.oninput=searchStops;id('stop-clear').onclick=()=>{query.value='';searchStops();query.focus()};
const stars=new Set([].concat(get('stars',[])).filter(k=>typeof k==='string'));
function showStars(){
 id('empty-stars').hidden=allStops.some(x=>stars.has(x.k));
 id('stars').replaceChildren(...allStops.filter(x=>stars.has(x.k)).map(line));
 for(const btn of $$('[data-star]')){
  const on=stars.has(btn.dataset.star);btn.setAttribute('aria-pressed',on);btn.textContent=on?'★ 已收藏':'☆ 收藏';
 }
}
for(const btn of $$('[data-star]'))btn.onclick=()=>{const k=btn.dataset.star;if(stars.has(k))stars.delete(k);else stars.add(k);put('stars',[...stars]);showStars()};
showStars();
for(const kit of $$('.day-kit')){
 const boxes=Array.from(kit.querySelectorAll('input'));
 const update=()=>kit.querySelector('[data-progress]').textContent=boxes.filter(b=>b.checked).length+' / '+boxes.length;
 for(const b of boxes){
  const key='check:'+b.dataset.check+':'+b.parentElement.textContent;
  b.checked=get(key,false)===true;b.onchange=()=>{put(key,b.checked);update()};
 }
 update();
}
for(const a of $$('[data-note]')){a.value=get('note:'+a.dataset.note,'');a.oninput=()=>put('note:'+a.dataset.note,a.value)}
for(const close of $$('[data-close]'))close.onclick=()=>close.closest('dialog').close();
const placePick=id('taxi-pick');placePick.replaceChildren();
for(const [k,p] of Object.entries(t.places))placePick.add(new Option(p.name,k));
function place(k){
 const p=t.places[k];placePick.value=k;id('taxi-main').textContent=p.local;id('taxi-sub').textContent=[p.name,p.address,p.en,p.caution].filter(Boolean).join(' · ');
 if(!id('taxiCard').open)id('taxiCard').showModal();
}
for(const b of $$('[data-place]'))b.onclick=()=>place(b.dataset.place);
placePick.onchange=()=>place(placePick.value);id('copy-place').onclick=()=>copy(id('taxi-main').textContent);
let qi=0;
function quick(i){
 const d=days[i];qi=i;id('quick-date').textContent=label(d,i);id('quick-status').textContent='';
 const opts=days.map((day,n)=>{
  const a=button('D'+(n+1),()=>quick(n));a.setAttribute('aria-pressed',n===i);a.setAttribute('aria-label',label(day,n));return a;
 });
 id('quick-days').replaceChildren(...opts);
 const actions=[];
 if(d.hotel)actions.push(button('回飯店',()=>place(d.hotel)));
 actions.push(button('集合卡',()=>meeting(i)),button('當日記帳',()=>openCash(i)));
 id('quick-actions').replaceChildren(...actions);
 const list=id('quick-list');list.replaceChildren();
 for(const x of allStops.filter(x=>x.i===i)){
  const li=el('li'),b=button(title(x.s),()=>toRow(x));b.prepend(el('small',fullTime(x.s)));
  if(x.report?.textContent)b.append(el('small',x.report.textContent,'guide-actual'));
  if(x.row.dataset.live){li.classList.add('quick-live');b.prepend(el('small',x.row.dataset.live))}
  if(x.s.flight)b.classList.add('flight-row');li.append(b);
  if(x.s.place)li.append(button('地名',()=>place(x.s.place)));
  list.append(li);
 }
 id('quick').scrollTop=0;
 if(!id('quick').open)id('quick').showModal();else opts[i].focus({preventScroll:true});
}
for(const b of $$('[data-quick]'))b.onclick=()=>quick(Number(b.dataset.quick)?Number(b.dataset.quick)-1:(todayIndex<0?last:todayIndex));
id('quick-size').onclick=()=>id('quick-size').setAttribute('aria-pressed',id('quick').classList.toggle('enlarged'));
id('open-day').onclick=()=>go('d'+(qi+1));
const dayLines=i=>[label(days[i],i),...days[i].stops.map(s=>fullTime(s)+'  '+title(s))];
id('copy-day').onclick=()=>copy(dayLines(qi).join('\n'),id('quick-status'));
attachMaps({t,days,el,button,place,signal,loader});
let mi=0;const meetSel=id('meet-stop'),meetAt=id('meet-time'),note=id('meet-note');
function meeting(i){
 mi=i;meetSel.replaceChildren(...days[i].stops.map((s,j)=>new Option(title(s),j)));note.value='';meetSel.onchange();id('meeting').showModal();
}
function meetingLines(){
 const s=days[mi].stops[Number(meetSel.value)];
 return [t.destination+' · '+dayText(days[mi].date)+' · '+(s.timeLabel||(s.flight?s.flight.from+'時間':t.localTime)),meetAt.value||'請設定時間',title(s),note.value.trim()].filter(Boolean);
}
function paintMeet(){
 const [date,time,name,extra]=meetingLines();
 id('meet-card').replaceChildren(el('span',date),el('strong',time),el('div',name),el('span',extra));
 id('meet-save').disabled=id('meet-copy').disabled=!meetAt.value;id('meet-status').textContent='';
}
meetSel.onchange=()=>{const stop=days[mi].stops[Number(meetSel.value)];meetAt.value=stop.at&&!stop.by?stop.at:'';paintMeet()};
meetAt.oninput=note.oninput=paintMeet;
for(const b of $$('[data-meet]'))b.onclick=()=>meeting(Number(b.dataset.meet)-1);
id('meet-copy').onclick=()=>copy(meetingLines().join('\n'),id('meet-status'));
/* Export a clean text layout, independent of browser zoom or user-entered notes. */
function png(i,meet=false){
 const cvs=el('canvas');cvs.width=1080;const ctx=cvs.getContext('2d'), blocks=[];
 let y=136;
 function add(text,size,weight,color,space=18){
  const font=weight+' '+size+'px "Microsoft JhengHei","PingFang TC",sans-serif';ctx.font=font;
  let part='';
  for(const ch of [...text]){
   if(ctx.measureText(part+ch).width>945&&part){blocks.push({part,font,color,y});y+=size*1.4;part=''}
   part+=ch;
  }
  blocks.push({part,font,color,y});y+=size*1.4+space;
 }
 if(meet){
  const [date,time,name,extra]=meetingLines();add(date,42,650,'#164542');add(time,94,800,'#12685e');add(name,57,760,'#153944');
  if(extra)add(extra,46,550,'#3e5c62');
 }else{
  add(label(days[i],i),50,750,'#163942',35);
  days[i].stops.forEach(s=>{add(fullTime(s),34,700,'#11685e',1);add(title(s),41,650,'#1a3941',23)});
 }
 cvs.height=Math.ceil(y+32);
 if(cvs.height>16000){toast('行程太長，請改用列印。');return}
 ctx.fillStyle='#fbfbf5';ctx.fillRect(0,0,1080,cvs.height);
 ctx.fillStyle='#0c3d46';ctx.fillRect(0,0,1080,105);ctx.textBaseline='top';ctx.font='700 36px system-ui';ctx.fillStyle='#ffda94';
 ctx.fillText(t.code+'  /  '+days[i].date+'     '+(meet?'集合卡':'每日行程'),60,28);
 for(const b of blocks){ctx.font=b.font;ctx.fillStyle=b.color;ctx.fillText(b.part,60,b.y)}
 cvs.toBlob(blob=>{if(blob)saveFile(blob,t.id+'-d'+(i+1)+(meet?'-meet':'')+'.png');else toast('圖片無法匯出')},'image/png');
}
for(const b of $$('[data-png]'))b.onclick=()=>png(Number(b.dataset.png)-1);
id('day-image').onclick=()=>png(qi);id('meet-save').onclick=()=>png(mi,true);
function exportFlights(){
 const utc=date=>new Date(date).toISOString().replace(/[-:]/g,'').replace('.000Z','Z');
 const escape=s=>s.replace(/[\\;,]/g,c=>'\\'+c);
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family Travel//Family Guide//ZH-TW'];
 for(const {s,d} of allStops.filter(x=>x.s.flight)){
  lines.push('BEGIN:VEVENT','UID:'+t.id+'-'+d.id+'-'+s.id+'@trip.local','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(s.flight.start),'DTEND:'+utc(s.flight.end),'SUMMARY:'+escape(s.name),'END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 const enc=new TextEncoder();
 const fold=line=>{let str='',n=0;for(const ch of line){const bytes=enc.encode(ch).length;if(n+bytes>75){str+='\r\n ';n=1}str+=ch;n+=bytes}return str};
 saveFile(new Blob([lines.map(fold).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}),t.id+'-flights.ics');
}
for(const b of $$('[data-ics]'))b.onclick=exportFlights;
function openCash(i){id('expense-day').value=days[i].id;go('cash')}
for(const b of $$('[data-spend]'))b.onclick=()=>{
 const n=Number(b.dataset.spend);
 if(n)openCash(n-1);else go('cash',()=>offset(id('rate')));
};
const rate=id('rate'), calc=id('convert-value');
rate.value=get('rate',t.currency===t.homeCurrency?'1':(t.referenceRate||''));
if(t.currency===t.homeCurrency){rate.value='1';rate.readOnly=true}
id('use-amount').onclick=()=>{
 if(Number(calc.value)>0&&Number(calc.value)<=9999999999){
  id('amount').value=Number(calc.value).toFixed(2);id('expense-item').focus();
 }else toast('請先填寫有效的正數金額');
};
const estimates=days.map(d=>engine.estimate(t,d));
const ledger=get('ledger',[]),expenses=Array.isArray(ledger)?ledger.filter(x=>x&&days.some(d=>d.id===x.day)&&typeof x.item==='string'&&Number.isFinite(x.amount)&&x.amount>0&&['現金','刷卡'].includes(x.pay)):[];
let previous=null;
function drawCash(){
 const f=Number(rate.value),total=expenses.reduce((sum,x)=>sum+x.amount,0);
 const converted=n=>Number.isFinite(f*n)&&f>0?t.homeCurrency+' '+fmt.format(f*n):'';
 id('converted').textContent=calc.value&&Number(calc.value)>=0?converted(Number(calc.value))||'請先輸入匯率':'';
 id('ledger-total').textContent=t.currency+' '+fmt.format(total)+(converted(total)?' · 約 '+converted(total):'');
 const show=range=>[...new Set(range.map(n=>fmt.format(n)))].join('–');
 for(const [i,cost] of estimates.entries()){
  const box=$('#d'+(i+1)+' .day-budget');box.hidden=!cost.items.length;
  const list=box.querySelector('div');list.replaceChildren();
  for(const [name,pair] of cost.items)list.append(el('p',name+' · '+show(pair)));
  list.append(el('strong',t.currency+' '+show(cost.total)+(f>0?' · 約 '+t.homeCurrency+' '+show(cost.total.map(n=>f*n)):'')));
 }
 const budget=engine.sumRanges(estimates.map(c=>c.total));
 id('budget-total').textContent=estimates.some(c=>c.items.length)?'已列項目預估 '+t.currency+' '+show(budget):'尚無已確認的預算項目。';
 id('undo').hidden=previous==null;
 id('ledger').replaceChildren(...expenses.map((x,i)=>{
  const li=el('li'),info=el('div'),day=days.find(d=>d.id===x.day);
  info.append(el('small',dayText(day.date)+' · '+x.pay),el('p',x.item+'　'+fmt.format(x.amount)));
  li.append(info,button('刪除',()=>{previous={i,x};expenses.splice(i,1);put('ledger',expenses);drawCash()}));return li;
 }));
}
id('undo').onclick=()=>{if(previous){expenses.splice(previous.i,0,previous.x);previous=null;put('ledger',expenses);drawCash()}};
id('add-expense').onsubmit=event=>{
 event.preventDefault();
 const amount=Number(id('amount').value),item=id('expense-item').value.trim();if(!(amount>0&&Number.isFinite(amount)&&item)){toast('請填寫項目和正數金額');return}
 expenses.push({item,amount,day:id('expense-day').value,pay:id('pay').value});put('ledger',expenses);
 id('amount').value='';id('expense-item').value='';drawCash();toast('已記下這筆花費');
};
rate.oninput=()=>{if(!rate.value||Number.isFinite(+rate.value)&&+rate.value>0)put('rate',rate.value);drawCash()};calc.oninput=drawCash;drawCash();
showToday();render();addEventListener('load',()=>{if(active==='home')window.scrollTo(0,0)},{once:true,signal});
}
mount();
})();
