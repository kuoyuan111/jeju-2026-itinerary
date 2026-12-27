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
const extraTaxiCards={
 'main-lobby':{name:'威尼斯人正門',local:'澳門威尼斯人・正門大堂',address:'路氹連貫公路側，請向禮賓確認上車區',en:'The Venetian Macao — Main Lobby',query:'澳門威尼斯人 正門大堂'},
 londoner:{name:'倫敦人',local:'澳門倫敦人（水晶金殿）',address:'路氹連貫公路（倫敦人正門落客）',en:'The Londoner Macao — Crystal Lobby',query:'澳門倫敦人 水晶金殿',search:'澳門 澳門倫敦人 水晶金殿'},
 parisian:{name:'巴黎人',local:'澳門巴黎人（巴黎鐵塔）',address:'路氹金光大道連貫公路（巴黎鐵塔入口）',en:'The Parisian Macao — Eiffel Tower',query:'澳門巴黎人 巴黎鐵塔',search:'澳門 澳門巴黎人 巴黎鐵塔'},
 galaxy:{name:'澳門銀河',local:'澳門銀河（鑽石大堂）',address:'路氹城望德聖母灣大馬路',en:'Galaxy Macau — Diamond Lobby',query:'澳門銀河 鑽石大堂',search:'澳門 澳門銀河 鑽石大堂'},
 'mgm-cotai':{name:'美獅美高梅',local:'美獅美高梅（路氹）',address:'路氹體育館大馬路',en:'MGM Cotai — Spectacle',caution:'⚠️ 係路氹「美獅美高梅」，唔係澳門半島「澳門美高梅」',query:'美獅美高梅 視博廣場',search:'澳門 美獅美高梅 視博廣場'},
 'wynn-macau':{name:'永利澳門',local:'永利澳門（澳門半島）',address:'澳門半島仙德麗街（吉祥樹／萬利大堂）',en:'Wynn Macau (Peninsula)',caution:'⚠️ 係澳門半島「永利澳門」，唔係路氹「永利皇宮」',query:'永利澳門 吉祥樹',search:'澳門 永利澳門 吉祥樹'},
 'mgm-macau':{name:'澳門美高梅',local:'澳門美高梅（澳門半島）',address:'澳門半島外港新填海區孫逸仙大馬路',en:'MGM Macau (Peninsula)',caution:'⚠️ 係澳門半島「澳門美高梅」，唔係路氹「美獅美高梅」',query:'澳門美高梅 天幕廣場',search:'澳門 澳門美高梅 天幕廣場'},
 'taipa-houses':{name:'龍環葡韻',local:'龍環葡韻住宅式博物館',address:'氹仔海邊馬路',en:'Taipa Houses-Museum',query:'龍環葡韻住宅式博物館',search:'澳門 龍環葡韻住宅式博物館'},
 travessa:{name:'戀愛巷',local:'戀愛巷（近大三巴）',address:'大三巴街旁，近耶穌會紀念廣場落客',en:'Travessa da Paixão',query:'戀愛巷',search:'澳門 戀愛巷'}
};
const taxiDialog=id('taxiCard'),taxiPick=id('taxi-pick');
taxiPick.replaceChildren();
for(const [key,info] of Object.entries(taxiCards)){
 taxiPick.add(new Option(places[key][0]+' — '+info.title,key));
}
function clearTempTaxi(){
 taxiPick.querySelector('option[data-temp]')?.remove();
}
function showTaxiCard(key){
 clearTempTaxi();
 const extra=extraTaxiCards[key];
 let info;
 if(extra){
  const opt=new Option(extra.name+' — '+extra.local,'extra:'+key);
  opt.dataset.temp='1';
  taxiPick.add(opt);
  taxiPick.value=opt.value;
  destinationTools(trip,key,extra);
  info={title:extra.local,sub:extra.address,en:extra.en,note:extra.caution};
 }else{
  const k=taxiCards[key]?key:'hotel';
  info=taxiCards[k];
  taxiPick.value=k;
  destinationTools(trip,k);
 }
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
taxiPick.onchange=()=>{if(!taxiPick.value.startsWith('extra:'))showTaxiCard(taxiPick.value)};
taxiDialog.addEventListener('close',clearTempTaxi);
id('taxi-hotel').onclick=()=>showTaxiCard('hotel');
id('taxi-close').onclick=id('taxi-close-btn').onclick=()=>{taxiDialog.close();clearTempTaxi();};
if(id('rides-taxi'))id('rides-taxi').onclick=()=>showTaxiCard('hotel');
for(const link of all('.stop [data-place], .stop [data-extra-place], .reference-stop [data-extra-place]')){
 const key=link.dataset.place||link.dataset.extraPlace;
 if(!taxiCards[key]&&!extraTaxiCards[key])continue;
 const desc=link.closest('.reference-stop .linkrow')||link.closest('.stop')?.querySelector('.description');
 if(!desc||desc.querySelector('.taxi-btn'))continue;
 const btn=doc.createElement('button');
 btn.type='button';btn.className='taxi-btn js-only';btn.dataset.taxi=key;
 btn.innerHTML='<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-taxi"/></svg>給司機看';
 btn.onclick=()=>showTaxiCard(key);
 desc.append(btn);
}
