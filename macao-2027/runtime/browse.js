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
 const bar=id(dest).querySelector('.day-nav');
 if(!bar)return;
 let current=null;
 if(stacked.matches){
  const edge=bar.getBoundingClientRect().bottom+40;
  current='schedule';
  for(const key of ['route-map','dining','estimate']){
   if(id(dest).querySelector('.'+key).getBoundingClientRect().top<=edge)current=key;
  }
 }
 for(const btn of bar.children){
  if(current===btn.dataset.jump)btn.setAttribute('aria-current','location');
  else btn.removeAttribute('aria-current');
 }
}
function queueShortcuts(){
 if(!pendingScroll&&id(dest).querySelector('.day-nav')){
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

// Keep the first evening's original groups and remember which were expanded.
const dinner=id('arrival-dinner'),findDinner=id('find-dinner');
const dinnerGroups=all('#arrival-dinner .meal-group');
const dinnerItems=all('#arrival-dinner li').map(el=>{
 const group=el.closest('.meal-group');
 const area=group?group.querySelector('summary').textContent.split('·')[0]:'威尼斯人';
 return {el,keywords:(area+' '+el.textContent).toLowerCase()};
});
let openGroups;
function filterDinner(){
 const query=findDinner.value.trim().toLowerCase();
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
  const hash=localStorage.getItem(resumeKey)||'';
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
 all('button[data-choice]').forEach(btn=>{
  const day=btn.closest('.panel').id;
  const name=trip.plans.find(p=>p.id===plan).choices[day]||'regular';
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
 if(dest==='home')window.scrollTo(0,0);
 else window.scrollTo(0,$('.banner').offsetHeight);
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
