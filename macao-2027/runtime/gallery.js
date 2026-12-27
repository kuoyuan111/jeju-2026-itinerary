// The gallery follows the selected schedule without writing to the plan or the clock.
const album=id('postcards'),frame=id('poster-frame'),art=doc.createElement('img');
art.id='poster-image';
const enlarge=id('poster-size'),download=id('poster-save'),tabs=all('#postcards [data-page]');
const picker=id('poster-variant');
const albumOptions={};
for(const card of trip.gallery){
 const [,day,variant]=card.key.match(/^day-([0-9]+)-(.+)$/)||[];
 if(day)(albumOptions[day]??=['regular']).push(variant);
}
let pageNumber=0,albumPlan,swipe;
function setArtZoom(large,point){
 const bounds=art.getBoundingClientRect();
 const width=Math.min(bounds.width,bounds.height*2/3),height=width*1.5;
 const x=point?(point.clientX-bounds.left-(bounds.width-width)/2)/width:0;
 const y=point?(point.clientY-bounds.top-(bounds.height-height)/2)/height:0;
 art.classList.toggle('zoomed',large);
 enlarge.setAttribute('aria-pressed',String(large));
 enlarge.querySelector('span').textContent=large?'縮小':'放大';
 if(large)frame.focus({preventScroll:true});
 frame.scrollTo(large?x*art.clientWidth-frame.clientWidth/2:0,large?y*art.clientHeight-frame.clientHeight/2:0);
}
function displayCard(day){
 pageNumber=day;
 const choices=albumOptions[day];
 const variant=trip.plans.find(p=>p.id===albumPlan)?.choices['d'+day]||albumPlan;
 const selected=choices?.includes(variant)?variant:'regular';
 const keyFor=value=>day?'day-'+day+(value==='regular'?'':'-'+value):'overview';
 const key=keyFor(selected);
 const cards=id('poster-files').content;
 const source=cards.querySelector('[data-card="'+key+'"]');
 const title=source.dataset.title;
 id('poster-heading').textContent=choices?title.split('・')[0]:title;
 picker.hidden=!choices;
 picker.replaceChildren();
 for(const value of choices||[]){
  const name=cards.querySelector('[data-card="'+keyFor(value)+'"]').dataset.title.split('・')[1];
  picker.add(new Option(name,value,false,value===selected));
 }
 art.alt=source.alt;
 art.src=source.src;
 if(art.parentNode!==frame)frame.append(art);
 download.href=art.src;
 download.download='macao-2027-'+key+'.jpg';
 tabs.forEach(btn=>btn.setAttribute('aria-pressed',String(Number(btn.dataset.page)===day)));
 setArtZoom(false);
}
// The artwork follows the script so the regular schedule can be used while it loads.
function cardsReady(){
 if(doc.readyState==='loading'){
  notify('圖卡正在載入，請稍候再試。');
  return false;
 }
 if(id('poster-files')?.content.querySelectorAll('img[data-card]').length!==trip.gallery.length){
  notify('圖卡載入不完整，請重新整理或重新下載行程。');
  return false;
 }
 return true;
}
for(const btn of all('[data-postcard]')){
 btn.onclick=()=>{
  if(!cardsReady())return;
  albumPlan=plan;
  displayCard(Number(btn.dataset.postcard));
  if(typeof album.showModal==='function')album.showModal();
  else download.click();
 };
}
picker.onchange=()=>{albumPlan=picker.value;displayCard(pageNumber)};
for(const tab of tabs)tab.onclick=()=>displayCard(Number(tab.dataset.page));
function flipCard(direction){
 displayCard((pageNumber+direction+tabs.length)%tabs.length);
}
album.addEventListener('keydown',e=>{
 if(e.target===picker||art.classList.contains('zoomed')||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault();
  flipCard(e.key==='ArrowLeft'?-1:1);
  if(e.target.matches('[data-page]'))tabs[pageNumber].focus();
 }
});
function canFlipByTouch(){
 return !art.classList.contains('zoomed')&&(window.visualViewport?.scale??1)<=1.01;
}
frame.addEventListener('touchstart',e=>{
 swipe=e.touches.length===1&&canFlipByTouch()?e.touches[0]:null;
},{passive:true});
frame.addEventListener('touchend',e=>{
 if(!swipe)return;
 const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
 swipe=null;
 if(canFlipByTouch()&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)flipCard(dx<0?1:-1);
},{passive:true});
frame.addEventListener('touchcancel',()=>swipe=null);
enlarge.onclick=()=>setArtZoom(!art.classList.contains('zoomed'));
art.onclick=e=>setArtZoom(!art.classList.contains('zoomed'),e);
id('poster-close').onclick=()=>album.close();
album.addEventListener('close',()=>{
 if(album.open)return;
 swipe=null;
 art.remove();art.removeAttribute('src');
 download.removeAttribute('href');
});

const dlg=id('zoom'),viewport=id('viewport');
let scale=1;
function zoomTo(f){
 const old=scale, cx=(viewport.scrollLeft+viewport.clientWidth/2)/old,cy=(viewport.scrollTop+viewport.clientHeight/2)/old;
 scale=Math.max(1,Math.min(3,f));
 viewport.firstElementChild.style.width=(scale*100)+'%';
 id('smaller').disabled=scale<=1;id('bigger').disabled=scale>=3;
 viewport.scrollLeft=cx*scale-viewport.clientWidth/2;
 viewport.scrollTop=cy*scale-viewport.clientHeight/2;
}
all('.enlarge').forEach(btn=>btn.onclick=()=>{
 const map=btn.closest('figure').querySelector('.map');
 if(typeof dlg.showModal!=='function'){map.scrollIntoView();return}
 id('maptitle').textContent=map.dataset.name;
 viewport.replaceChildren(map.cloneNode(true));dlg.showModal();scale=1;
 viewport.scrollTo(0,0);zoomTo(innerWidth<630?1.5:1);
});
id('zoom-reset').onclick=()=>{zoomTo(1);viewport.scrollTo(0,0)};
id('close').onclick=()=>dlg.close();
id('smaller').onclick=()=>zoomTo(scale-.5);id('bigger').onclick=()=>zoomTo(scale+.5);
dlg.addEventListener('close',()=>viewport.replaceChildren());
all('dialog').forEach(d=>d.addEventListener('click',ev=>{
 if(ev.target!==d)return;
 const rect=d.getBoundingClientRect();
 if(ev.clientX<rect.left||ev.clientX>rect.right||ev.clientY<rect.top||ev.clientY>rect.bottom)d.close();
}));
let px=0,py=0,sx=0,sy=0,lastMapTap=0;
viewport.addEventListener('pointerup',e=>{
 if(!dlg.open||!viewport.firstElementChild||e.pointerType==='mouse'||e.target.closest('a'))return;
 const now=Date.now();
 if(now-lastMapTap<320){
  zoomTo(scale>=2.4?1.5:2.5);
  lastMapTap=0;
 }else{
  lastMapTap=now;
 }
});
viewport.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='mouse'||e.target.closest('a'))return;
 e.preventDefault();px=e.clientX;py=e.clientY;sx=viewport.scrollLeft;sy=viewport.scrollTop;viewport.setPointerCapture(e.pointerId);
});
viewport.addEventListener('pointermove',e=>{
 if(viewport.hasPointerCapture(e.pointerId)&&e.pointerType==='mouse'){viewport.scrollLeft=sx+px-e.clientX;viewport.scrollTop=sy+py-e.clientY}
});
