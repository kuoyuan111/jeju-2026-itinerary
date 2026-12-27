// Reuse the embedded day photos. Do not add another copy to the offline file.
for(const card of all('.overview')){
 const page=id(card.hash.slice(1).split('~')[0]);
 const photo=page.querySelector('.day-photo img').cloneNode(false);
 photo.alt='';
 photo.className='thumbnail';
 card.prepend(photo);
}

const nav=$('.nav');
function measureNav(){
 doc.documentElement.style.setProperty('--nav-height',nav.offsetHeight+'px');
}
measureNav();
if(window.ResizeObserver)new ResizeObserver(measureNav).observe(nav);
else window.addEventListener('resize',measureNav);

// One column on phones. Keep the shortcut for the section in view selected.
const stacked=matchMedia('(max-width:770px)');
let pendingScroll=false;
function updateShortcuts(){
 pendingScroll=false;
 const panel=id(dest);
 const bar=panel.querySelector('.day-nav');
 if(bar){
  let current=null;
  if(stacked.matches){
   const edge=bar.getBoundingClientRect().bottom+40;
   current='schedule';
   for(const key of ['route-map','dining','estimate']){
    if(panel.querySelector('.'+key).getBoundingClientRect().top<=edge)current=key;
   }
  }
  for(const btn of bar.children){
   if(current===btn.dataset.jump)btn.setAttribute('aria-current','location');
   else btn.removeAttribute('aria-current');
  }
 }
 const sub=panel.querySelector('.sub-nav');
 if(sub){
  const jumpBtns=Array.from(sub.querySelectorAll('button[data-sub-jump]'));
  let activeBtn=null;
  if(stacked.matches&&jumpBtns.length){
   const edge=sub.getBoundingClientRect().bottom+40;
   const targets=jumpBtns.map(btn=>({btn,el:panel.querySelector(btn.dataset.subJump)})).filter(x=>x.el);
   targets.sort((a,b)=>(a.el.getBoundingClientRect().top-b.el.getBoundingClientRect().top));
   activeBtn=targets.findLast(x=>x.el.getBoundingClientRect().top<=edge)?.btn||jumpBtns[0];
  }
  for(const btn of jumpBtns){
   if(btn===activeBtn)btn.setAttribute('aria-current','location');
   else btn.removeAttribute('aria-current');
  }
 }
}
function queueShortcuts(){
 if(!pendingScroll&&id(dest).querySelector('.day-nav, .sub-nav')){
  pendingScroll=true;
  requestAnimationFrame(updateShortcuts);
 }
}
window.addEventListener('resize',queueShortcuts);
window.addEventListener('scroll',queueShortcuts,{passive:true});

// Keep ordinary day URLs shareable. Only an explicit stop shortcut moves focus.
let pendingStop=null;
function goToStop(stop){
 const day=stop.closest('.panel').id;
 if(day===dest){jumpTo(stop);return}
 pendingStop=stop;
 location.hash=hashFor(day,plan);
}
function jumpTo(section){
 section.tabIndex=-1;
 section.focus({preventScroll:true});
 section.scrollIntoView({block:'start'});
}
id('overview-map').onclick=()=>{
 const atlas=$('#home .atlas');
 atlas.open=true;
 jumpTo(atlas);
};
for(const btn of all('[data-jump]')){
 btn.onclick=()=>{
  const panel=btn.closest('.panel');
  const section=Array.from(panel.querySelectorAll('.'+btn.dataset.jump)).find(el=>!el.closest('[hidden]'));
  if(section)jumpTo(section);
 };
}

// Reference tab sticky section jump bars for one-handed phone navigation.
const subNavSpecs={
 rides:[
  ['記帳','#cash-box'],
  ['接駁車','#rides-shuttle'],
  ['計程車','#rides-taxi-info'],
  ['票價','#rides-tickets'],
  ['換算',null,()=>openCalc()]
 ],
 prep:[
  ['訂位備忘','#vault-box'],
  ['清單','#prep-checks'],
  ['打包','.personal-pack',null,true],
  ['換液','#prep-dwell'],
  ['緊急電話','#prep-contacts']
 ],
 free:[
  ['路氹 A–F','#free-cotai'],
  ['半島 G–H','#free-peninsula'],
  ['地圖','#free .atlas',null,true],
  ['回飯店',null,()=>showTaxiCard('hotel')]
 ],
 food:[
  ['官也街','#food-taipa'],
  ['其他小吃','#food-more'],
  ['地圖','#food .atlas',null,true],
  ['回飯店',null,()=>showTaxiCard('hotel')]
 ]
};
for(const [panelId,items] of Object.entries(subNavSpecs)){
 const panel=id(panelId),head=panel?.querySelector('.pagehead');
 if(!head)continue;
 const bar=doc.createElement('nav');
 bar.className='sub-nav js-only';
 bar.setAttribute('aria-label','段落快速導覽');
 for(const [label,selector,action,openDetails] of items){
  const btn=doc.createElement('button');
  btn.type='button';btn.textContent=label;
  if(selector){
   btn.dataset.subJump=selector;
   btn.onclick=()=>{
    const target=panel.querySelector(selector);
    if(!target)return;
    if(openDetails&&target.tagName==='DETAILS')target.open=true;
    jumpTo(target);
   };
  }else if(action){
   btn.onclick=action;
  }
  bar.append(btn);
 }
 head.after(bar);
}

// Direct quick-action strip above search on the overview page.
const homeTools=doc.createElement('div');
homeTools.className='home-tools js-only';
homeTools.setAttribute('role','group');
homeTools.setAttribute('aria-label','常用旅途工具');
for(const [sym,label,action] of [
 ['taxi','司機卡',()=>showTaxiCard('hotel')],
 ['coin','匯率換算',()=>openCalc()],
 ['wallet','快速記帳',()=>openDayCash(liveDate().day||'d1')]
]){
 const btn=doc.createElement('button');
 btn.type='button';
 btn.innerHTML='<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-'+sym+'"/></svg><span></span>';
 btn.querySelector('span').textContent=label;
 btn.onclick=action;
 homeTools.append(btn);
}
$('.stop-search').before(homeTools);

// Keep the first evening's original groups and remember which were expanded.
const dinner=id('arrival-dinner'),findDinner=id('find-dinner');
const dinnerGroups=all('#arrival-dinner .meal-group');
const dinnerItems=all('#arrival-dinner li').map(el=>{
 const group=el.closest('.meal-group');
 const area=group?group.querySelector('summary').textContent.split('·')[0]:'威尼斯人';
 return {el,keywords:(area+' '+el.textContent).toLowerCase()};
});
const dinnerChips=doc.createElement('div');
dinnerChips.className='dinner-chips js-only';
dinnerChips.setAttribute('role','group');
dinnerChips.setAttribute('aria-label','快速篩選晚餐');
for(const [label,kw] of [['威尼斯人 3 樓','3 樓'],['24 小時','24 小時'],['深夜宵夜','翌日'],['可刷卡','visa']]){
 const chip=doc.createElement('button');
 chip.type='button';chip.textContent=label;chip.dataset.kw=kw;chip.setAttribute('aria-pressed','false');
 chip.onclick=()=>{
  const next=findDinner.value.trim().toLowerCase()===kw.toLowerCase()?'':kw;
  findDinner.value=next;
  filterDinner();
 };
 dinnerChips.append(chip);
}
id('dinner-count').after(dinnerChips);
let openGroups;
function filterDinner(){
 const query=findDinner.value.trim().toLowerCase();
 for(const chip of dinnerChips.children){
  chip.setAttribute('aria-pressed',String(query===chip.dataset.kw.toLowerCase()));
 }
 if(query&&!openGroups)openGroups=dinnerGroups.map(group=>group.open);
 dinner.classList.toggle('filtering',!!query);
 let count=0;
 for(const {el,keywords} of dinnerItems){
  el.hidden=!keywords.includes(query);
  if(!el.hidden)count++;
 }
 dinnerGroups.forEach((group,i)=>{
  group.hidden=!group.querySelector('li:not([hidden])');
  if(query)group.open=!group.hidden;
  else if(openGroups)group.open=openGroups[i];
 });
 if(!query)openGroups=null;
 id('dinner-count').textContent=query?(count?'找到 '+count+' 項':'找不到符合的餐廳，請換個關鍵字。'):'共 '+count+' 項';
 id('clear-dinner').disabled=!findDinner.value;
}
findDinner.oninput=filterDinner;
id('clear-dinner').onclick=()=>{findDinner.value='';filterDinner();findDinner.focus()};
filterDinner();

const resumeKey=(bucket??"")+'macao-2027-last-day-'+(own?'family':'travel');
const resume=doc.createElement('div');
resume.id='resume-day';resume.className='js-only';resume.hidden=true;
$('.stop-search').before(resume);
function updateResume(){
 resume.hidden=true;resume.replaceChildren();
 try{
  if(Object.hasOwn(dayDates,dest)){
   localStorage.setItem(resumeKey,hashFor(dest,plan));
   return;
  }
  if(dest!=='home')return;
  const hash=(localStorage.getItem(resumeKey)||'').replace(/~science$/,'');
  const [day,lastPlan='regular']=hash.slice(1).split('~');
  if(!Object.hasOwn(dayDates,day)||!cfg.includes(lastPlan)||hash!==hashFor(day,lastPlan))return;
  const go=doc.createElement('button'),forget=doc.createElement('button');
  go.type=forget.type='button';
  go.textContent='接續上次行程 · '+dayDates[day]+' '+planNames[lastPlan]+' →';
  go.onclick=()=>{location.hash=hash};
  forget.textContent='清除';forget.setAttribute('aria-label','清除上次瀏覽紀錄');
  forget.onclick=()=>{
   try{localStorage.removeItem(resumeKey);resume.hidden=true;stopQuery.focus()}
   catch{notify('無法清除瀏覽紀錄')}
  };
  resume.append(go,forget);resume.hidden=false;
 }catch{}
}
function mark(){
 all('.variant').forEach(el=>el.hidden=!el.dataset.for.split(' ').includes(plan));
 const choices=trip.plans.find(p=>p.id===plan).choices;
 const afternoon=choices.d3||'regular';
 all('[data-afternoon]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.afternoon===afternoon)));
 all('button[data-choice]').forEach(btn=>{
  const day=btn.closest('.panel').id;
  const name=day==='d3'&&!['dual','early'].includes(afternoon)?'regular':choices[day]||'regular';
  btn.setAttribute('aria-pressed',String(name===btn.dataset.choice));
 });
 all('a[href^="#"]').forEach(el=>{
  const d=el.getAttribute('href').slice(1).split('~')[0];
  el.setAttribute('href',hashFor(d,plan));
  if(el.closest('.nav')){
   if(d===dest)el.setAttribute('aria-current','page');
   else el.removeAttribute('aria-current');
  }
 });
 refreshTrip();
 renderCash();
 renderFavorites();
 updateResume();
 findStops();
 if(typeof updateLiveTrip==='function')updateLiveTrip();
}
function render(initial){
 const [d,s]=dateFromHash();
 dest=pages.some(p=>p.id===d)?d:'home';
 plan=cfg.includes(s)?s:'regular';
 pages.forEach(p=>p.hidden=p.id!==dest);mark();
 if(!initial)id('head-'+dest).focus({preventScroll:true});
 if(dest==='home')window.scrollTo({top:0,behavior:'instant'});
 else window.scrollTo({top:$('.banner').offsetHeight,behavior:'instant'});
 if(pendingStop&&!pendingStop.closest('[hidden]'))jumpTo(pendingStop);
 pendingStop=null;
 queueShortcuts();
}
// Back/forward and shared deep links can change the day while a sheet is open.
// Close the old view before focusing the new heading, including nested dialogs.
window.addEventListener('hashchange',()=>{
 for(const dialog of Array.from(doc.querySelectorAll('dialog[open]')).reverse())dialog.close();
 render(false);
});
function renderActions(){
 id('larger').setAttribute('aria-pressed',String(lastBig));doc.documentElement.classList.toggle('big',lastBig);
}
