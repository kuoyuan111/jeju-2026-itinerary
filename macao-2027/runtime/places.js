const doc=document, $=q=>doc.querySelector(q), all=q=>Array.from(doc.querySelectorAll(q)), id=s=>doc.getElementById(s);
const pages=all('.panel'), cfg=['regular','dual','early','science'], own=doc.body.dataset.family==='1';
const hosted=location.protocol==='https:'&&!location.hostname.endsWith('.chatgpt.site');
let plan='regular', dest='home', timer=0, lastBig=false;
const dateFromHash=()=>(location.hash.substring(1)||doc.body.dataset.open||'home').split('~');
const hashFor=(d,s)=>'#'+d+(s==='regular'?'':'~'+s);
function notify(t){clearTimeout(timer);id('msg').textContent=t;timer=setTimeout(()=>id('msg').textContent='',2600)}
// The selected schedule supplies both the ordered stops and the paid taxi legs.
// Only the fare on the main route is marked up. Shuttle alternatives stay separate.
const places={
 airport:['澳門機場',22.15744,113.57434], // Passenger terminal, OSM way 138258237
 hotel:['威尼斯人',22.148385,113.559603],
 panda:['大熊貓館',22.12664,113.55906], // OSM way 229293747
 cafe:['喜蓮咖啡',22.156461,113.559572],
 taipa:['官也街',22.15356,113.55699],
 wheel:['新濠影滙摩天輪',22.14103,113.56185], // OSM node 6994221891
 wynn:['永利皇宮',22.1466,113.57],
 teamlab:['威尼斯人 teamLab',22.143639,113.55855],
 show:['新濠天地水舞間',22.14988,113.567997],
 tower:['旅遊塔',22.1797,113.5369],
 egg:['瑪嘉烈蛋塔',22.191801,113.541786], // 馬統領圍
 wong:['黃枝記',22.194145,113.540187], // 議事亭前地
 ruins:['大三巴',22.19745,113.5409],
 gaoyuan:['高園街的士站',22.198054,113.542116], // 近澳門博物館
 race:['大賽車博物館',22.1949,113.5530], // OSM node 3538330803
 science:['科學館',22.1859,113.5558],
 wharf:['漁人碼頭',22.193422,113.55597],
 sands:['澳門金沙',22.191733,113.554845]
};
const taxiCards={
 airport:{title:'澳門國際機場（離境大堂）',sub:'氹仔偉龍馬路',en:'Macau International Airport (Departures)'},
 hotel:{title:'澳門威尼斯人・西翼大堂',sub:'路氹金光大道（西翼接駁巴士大堂落客）',en:'The Venetian Macao — West Lobby',note:'請在「西翼大堂」落客，離客房電梯較近'},
 panda:{title:'石排灣郊野公園・大熊貓館',sub:'路環石排灣馬路',en:'Seac Pai Van Park (Macao Giant Panda Pavilion)'},
 cafe:{title:'喜蓮咖啡（氹仔）',sub:'氹仔飛能便度街南龍花園地下',en:'Café Hei Lin, Taipa'},
 taipa:{title:'官也街（氹仔舊城區）',sub:'近消防局前地落客',en:'Rua do Cunha, Taipa Village'},
 wheel:{title:'新濠影滙',sub:'路氹連貫公路（8 字形摩天輪）',en:'Studio City Macau'},
 wynn:{title:'永利皇宮（路氹）',sub:'路氹體育館大馬路',en:'Wynn Palace (Cotai)',note:'⚠️ 係路氹「永利皇宮」，唔係澳門半島「永利澳門」'},
 teamlab:{title:'澳門威尼斯人・金光會展',sub:'路氹金光大道（teamLab 超自然空間）',en:'The Venetian Macao — Cotai Expo'},
 show:{title:'新濠天地・水舞間劇院',sub:'路氹連貫公路（主入口落客）',en:'City of Dreams — House of Dancing Water'},
 tower:{title:'澳門旅遊塔',sub:'南灣新填海區（觀光塔前地）',en:'Macau Tower Convention & Entertainment Centre'},
 egg:{title:'瑪嘉烈蛋塔（馬統領圍）',sub:'新馬路近殷皇子大馬路・金來大廈',en:"Margaret's Café e Nata"},
 wong:{title:'議事亭前地（新馬路）',sub:'噴水池附近落客・黃枝記',en:'Senado Square (Wong Chi Kei)'},
 ruins:{title:'大三巴牌坊',sub:'耶穌會紀念廣場附近落客',en:"Ruins of St. Paul's"},
 gaoyuan:{title:'高園街的士站（大三巴後面）',sub:'近澳門博物館・砲台斜巷旁',en:'Rua de D. Belchior Carneiro Taxi Stand'},
 race:{title:'澳門大賽車博物館',sub:'新口岸高美士街 431 號',en:'Macao Grand Prix Museum'},
 science:{title:'澳門科學館',sub:'新口岸孫逸仙大馬路',en:'Macao Science Center'},
 wharf:{title:'澳門漁人碼頭',sub:'新口岸友誼大馬路（古羅馬表演場）',en:"Macau Fisherman's Wharf"},
 sands:{title:'澳門金沙（半島）',sub:'蒙地卡羅前地 203 號（近漁人碼頭）',en:'Sands Macao (Peninsula)',note:'⚠️ 係半島「澳門金沙」，唔係路氹「金沙城／倫敦人」'}
};
const taxiDialog=id('taxiCard'),taxiPick=id('taxi-pick');
taxiPick.replaceChildren();
for(const [key,info] of Object.entries(taxiCards)){
 taxiPick.add(new Option(places[key][0]+' — '+info.title,key));
}
function showTaxiCard(key){
 const k=taxiCards[key]?key:'hotel', info=taxiCards[k];
 taxiPick.value=k;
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
