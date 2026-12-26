const doc=document, $=q=>doc.querySelector(q), all=q=>Array.from(doc.querySelectorAll(q)), id=s=>doc.getElementById(s);
const pages=all('.panel'), cfg=trip.plans.map(p=>p.id), own=doc.body.dataset.family==='1';
const sharePage=own?null:captureGuide();
const hosted=!doc.body.dataset.shared&&location.protocol==='https:'&&!location.hostname.endsWith('.chatgpt.site');
let plan='regular', dest='home', timer=0, lastBig=false;
const dateFromHash=()=>(location.hash.substring(1)||doc.body.dataset.open||'home').split('~');
const hashFor=(d,s)=>'#'+d+(s==='regular'?'':'~'+s);
function notify(t){clearTimeout(timer);id('msg').textContent=t;timer=setTimeout(()=>id('msg').textContent='',2600)}
// The selected schedule supplies both the ordered stops and the paid taxi legs.
// Only the fare on the main route is marked up. Shuttle alternatives stay separate.
const places=Object.fromEntries(Object.entries(trip.places).map(([key,p])=>[key,[p.name,p.lat,p.lng]]));
const taxiCards=Object.fromEntries(Object.entries(trip.places).map(([key,p])=>[key,{title:p.local,sub:p.address,en:p.en,note:p.caution}]));
const taxiDialog=id('taxiCard'),taxiPick=id('taxi-pick');
taxiPick.replaceChildren();
for(const [key,info] of Object.entries(taxiCards)){
 taxiPick.add(new Option(places[key][0]+' — '+info.title,key));
}
function showTaxiCard(key){
 const k=taxiCards[key]?key:'hotel', info=taxiCards[k];
 taxiPick.value=k;
 destinationTools(trip,k);
 id('taxi-main').textContent=info.title;
 id('taxi-sub').textContent=info.sub;
 id('taxi-en').textContent=info.en;
 const warn=id('taxi-warn');
 warn.textContent=info.note||'';
 warn.hidden=!info.note;
 if(typeof taxiDialog.showModal==='function'&&!taxiDialog.open)taxiDialog.showModal();
}
for(const bar of all('.day-nav')){
 const home=doc.createElement('button');
 home.type='button';home.className='return-hotel';
 home.setAttribute('aria-label','回飯店，顯示威尼斯人西翼大堂司機卡');
 home.setAttribute('aria-haspopup','dialog');
 home.innerHTML='<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-taxi"/></svg>回飯店';
 home.onclick=()=>showTaxiCard('hotel');
 bar.append(home);
}
taxiPick.onchange=()=>showTaxiCard(taxiPick.value);
id('taxi-hotel').onclick=()=>showTaxiCard('hotel');
id('taxi-close').onclick=id('taxi-close-btn').onclick=()=>taxiDialog.close();
if(id('rides-taxi'))id('rides-taxi').onclick=()=>showTaxiCard('hotel');
for(const link of all('.stop [data-place]')){
 const key=link.dataset.place;
 if(!taxiCards[key])continue;
 const desc=link.closest('.stop')?.querySelector('.description');
 if(!desc||desc.querySelector('.taxi-btn'))continue;
 const btn=doc.createElement('button');
 btn.type='button';btn.className='taxi-btn js-only';btn.dataset.taxi=key;
 btn.innerHTML='<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-taxi"/></svg>給司機看';
 btn.onclick=()=>showTaxiCard(key);
 desc.append(btn);
}
