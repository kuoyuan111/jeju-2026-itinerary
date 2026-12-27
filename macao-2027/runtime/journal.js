const favoritesKey=(bucket??"")+'macao-2027-favorites-v1-'+(own?'family':'travel');
let favorites=new Set();
try{
 const values=JSON.parse(localStorage.getItem(favoritesKey));
 if(Array.isArray(values))favorites=new Set(values.filter(v=>typeof v==='string'));
}catch{}
const favoriteRows=[];
function reflectFavorites(){
 for(const {key,button} of favoriteRows){
  button.setAttribute('aria-pressed',String(favorites.has(key)));
  button.textContent=favorites.has(key)?'★ 已收藏':'☆ 收藏';
 }
}
for(const stop of all('.panel .stop')){
 const title=stop.querySelector('h4');
 if(!title)continue;
 const panel=stop.closest('.panel').id;
 const name=title.textContent,key=panel+'-'+name;
 const button=control('',()=>{
  if(favorites.has(key))favorites.delete(key);else favorites.add(key);
  reflectFavorites();renderFavorites();
  try{localStorage.setItem(favoritesKey,JSON.stringify([...favorites]))}catch{notify('收藏只在本頁有效')}
 });
 button.className='save-place js-only';button.setAttribute('aria-label','收藏 '+name);
 title.parentElement.append(button);
 favoriteRows.push({key,button,name,panel,stop});
}
reflectFavorites();
const favoriteList=doc.createElement('details');
favoriteList.id='favorite-list';favoriteList.className='js-only';
$('.stop-search').after(favoriteList);
function renderFavorites(){
 const rows=favoriteRows.filter(r=>favorites.has(r.key)&&!r.stop.closest('.variant[hidden]'));
 favoriteList.hidden=!favorites.size;
 const heading=doc.createElement('summary');
 heading.textContent='我的收藏 · 目前方案 '+rows.length+' 站';
 favoriteList.replaceChildren(heading);
 if(!rows.length)favoriteList.append('這個方案沒有收藏的站點。');
 for(const {panel,name,stop} of rows){
  const label=dayDates[panel]||({food:'美食',free:'免費景點'})[panel]||'其他';
  favoriteList.append(control(label+' · '+name,()=>{
   for(let el=stop.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
   goToStop(stop);
  }));
 }
 const extra=alternateStars(trip,engine,favoriteList,favorites,new Set(rows.map(r=>r.key)),(d,s)=>d.id+'-'+s.name);
 if(extra)heading.textContent+=' · 其他方案 '+extra+' 站';
}
window.addEventListener('storage',e=>{
 if(e.key!==favoritesKey&&e.key!==null)return;
 try{
  const items=JSON.parse(localStorage.getItem(favoritesKey)||'[]');
  if(!Array.isArray(items))return;
  favorites=new Set(items.filter(k=>favoriteRows.some(row=>row.key===k)));
  reflectFavorites();renderFavorites();
 }catch{}
});
function rainIdeas(){
 return {
  d1:'入境後先確認接駁車候車處。雨大或行李多可改搭的士，到飯店後在室內用餐。',
  d2:'下雨就縮短官也街停留，提早回威尼斯人。傍晚照原計畫在大運河購物中心逛街。',
  d3:'保留 teamLab 和水舞間的入場時間。'+(plan==='dual'?'旅遊塔午餐另留叫車時間。':plan==='early'?'午休留在飯店，出發前先確認叫車處。':plan.startsWith('photo')?'倫敦人拍照以水晶金殿室內為主，預留時間叫車。':plan.startsWith('art')?'留在新濠天地館內，挑一兩件作品慢慢看。':plan.startsWith('rest')?'休息到 17:10，直接搭車去金映閣。':'若摩天輪停駛，從威尼斯人直達新濠天地，在館內逛街、吃晚餐。'),
  d4:'大三巴拍照與漁人碼頭可縮短，優先保留'+(plan==='dual'?'科學館和賽車館':plan.endsWith('race')?'賽車館':'科學館')+'。改搭的士時再確認回程上車處。',
  d5:'前一晚確認退房與叫車，雨天預留車程，依航空公司公告核對班機。'
 };
}
function downloadText(name,text,type='text/plain'){
 const a=doc.createElement('a');
 a.download=name;a.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
 doc.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function exportLedger(items,rate){
 const rows=[['日期','項目','付款方式','MOP','台幣估算','台幣匯率']];
 for(const it of items){
  const date=Object.keys(tripIsoDates).find(d=>tripIsoDates[d]===it.day.toLowerCase());
  rows.push([date,it.item,it.pay==='card'?'刷卡':'現金',it.amt.toFixed(2),Math.round(it.amt*rate),rate]);
 }
 downloadText('macao-expenses-'+(cashFilter.value||'all')+'.csv',engine.csv(rows),'text/csv');
}
id('calc-log').onclick=()=>{
 const value=Number(calcMop.value);
 const status=id('calc-status');
 if(!validAmount(value)||!value){status.textContent='請先輸入有效金額。';return}
 if(editingExpense||fields.amt.value||fields.namedItem('item').value){
  status.textContent='已有未儲存的帳目，請先完成或取消。';return;
 }
 const day=Object.hasOwn(dayDates,dest)?dest.toUpperCase():cashDay();
 const fill=()=>{
  cashFilter.value=day;cashFilter.onchange();
  fields.amt.value=value.toFixed(2);fields.namedItem('item').focus();
 };
 calcDlg.close();
 if(dest==='rides')fill();
 else{
  window.addEventListener('hashchange',fill,{once:true});
  location.hash=hashFor('rides',plan);
 }
};
const recap=id('recap'),recapContent=recap.querySelector('div');
function reviewDays(){
 return Object.entries(dayDates).map(([day,date])=>{
  const names=activeStops(day).filter(stop=>stop.hasAttribute('data-finished')).map(stop=>stop.querySelector('h4').textContent);
  const expenses=cashData.items.filter(it=>it.day===day.toUpperCase());
  const spent=expenses.reduce((n,it)=>n+Math.round(it.amt*100),0)/100;
  const note=journals.get(day).input.value.trim();
  return [date+' · '+(expenses.length?'已記 MOP '+spent.toFixed(2):'未記帳'),
   names.length?'已記錄結束時間：'+names.join('、'):'尚無結束紀錄',note].filter(Boolean).join('\n');
 });
}
recap.ontoggle=()=>{
 recapContent.replaceChildren();
 if(!recap.open)return;
 recapContent.append('依目前方案「'+planNames[plan]+'」的校時紀錄整理，帳目與日記按日期彙整。');
 for(const line of reviewDays()){
  const p=doc.createElement('p');p.textContent=line;recapContent.append(p);
 }
};
window.addEventListener('hashchange',()=>{recap.open=false});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden)recap.open=false});
id('recap-save').onclick=()=>{
 if(!confirm('檔案會包含日記、每日記帳合計與已記錄站點，未加密。確定下載？'))return;
 const header='2027 澳門五天四夜 · '+planNames[plan]+'\n依目前方案的結束紀錄整理，日記與帳目按日期彙整。';
 downloadText('macao-private-review.txt','\ufeff'+[header,...reviewDays()].join('\r\n\r\n'));
};
