function clearPersonalTimes(root){
 root.querySelectorAll('.trip-clock,.clock-summary,.dwell-guard,.taxi-btn,.return-hotel,.ics-setting,.day-kit,.record-progress,.delay-tip,.journal').forEach(e=>e.remove());
 root.querySelectorAll('.stop').forEach(e=>{e.classList.remove('is-now','is-next');e.removeAttribute('data-live');e.removeAttribute('data-finished')});
 root.querySelectorAll('.when[data-original]').forEach(el=>el.replaceWith(originalTimes[el.dataset.original].cloneNode(true)));
}

function makeFile(){
 const root=doc.documentElement.cloneNode(true);
 root.querySelectorAll(".travel-switch,#travel-picker,#travel-picker+script").forEach(el=>el.remove());
 clearPersonalTimes(root);
 root.querySelectorAll('.quick-open').forEach(el=>el.remove());
 root.querySelectorAll('#taxi-pick,#poster-variant').forEach(el=>el.replaceChildren());
 root.querySelectorAll('#quick-status,#meet-tools,#meet-status,#meet-stop,#meet-card,#quick-deadline,#quick-days,#quick-date,#quick-actions,#quick-list').forEach(el=>el.replaceChildren());
 root.className='';root.removeAttribute('data-theme');root.querySelector('body').dataset.open=hashFor(dest,plan).slice(1);root.querySelectorAll('dialog').forEach(d=>d.removeAttribute('open'));
 root.querySelectorAll('[data-vault]').forEach(el=>{el.value='';el.removeAttribute('value');el.textContent=''});
 if(root.querySelector('#vault-status'))root.querySelector('#vault-status').textContent='輸入後自動存於本機瀏覽器。';
 if(root.querySelector('#vault-import-text'))root.querySelector('#vault-import-text').textContent='';
 root.querySelectorAll('#check-filter,#check-status').forEach(el=>el.remove());
 root.querySelectorAll('.checked-away').forEach(el=>el.classList.remove('checked-away'));
 root.querySelector('#quick-rain').removeAttribute('open');
 root.querySelector('#quick-rain p').textContent='';
 root.querySelector('#quick').classList.remove('enlarged');
 root.querySelector('#quick-size').setAttribute('aria-pressed','false');
 root.querySelectorAll('#quick-share button:not(#day-image)').forEach(el=>el.remove());
 root.querySelector('#recap').open=false;
 root.querySelector('#recap div').replaceChildren();
 root.querySelector('#quick-booking').removeAttribute('open');
 root.querySelector('#quick-booking div').replaceChildren();
 root.querySelectorAll('.save-place,#favorite-list').forEach(el=>el.remove());
 root.querySelector('#resume-day').remove();
 root.querySelector('#cash-undo').textContent='復原刪除';
 root.querySelector('#spending div').replaceChildren();
 root.querySelector('#spending').open=false;
 root.querySelector('#cash-csv').disabled=true;
 root.querySelector('#cash-compare').replaceChildren();
 root.querySelector('#cash-total').replaceChildren();
 root.querySelector('#calc-status').replaceChildren();
 root.querySelector('#calc-tip').replaceChildren();
 root.querySelector('#cash-error').replaceChildren();
 root.querySelector('#cash-form [type=submit]').textContent='記一筆';
 if(root.querySelector('#cash-start'))root.querySelector('#cash-start').setAttribute('value','1500');
 if(root.querySelector('#cash-summary'))root.querySelector('#cash-summary').replaceChildren();
 if(root.querySelector('#cash-list'))root.querySelector('#cash-list').replaceChildren();
 if(root.querySelector('#cash-count'))root.querySelector('#cash-count').textContent='尚未記帳';
 if(root.querySelector('#rate-mop-twd'))root.querySelector('#rate-mop-twd').setAttribute('value','4.10');
 if(root.querySelector('#rate-hkd-mop'))root.querySelector('#rate-hkd-mop').setAttribute('value','1.03');
 if(root.querySelector('#today-banner'))root.querySelector('#today-banner').replaceChildren();
 if(root.querySelector('#weather-list'))root.querySelector('#weather-list').replaceChildren();
 if(root.querySelector('#weather-meta'))root.querySelector('#weather-meta').textContent='';
 if(root.querySelector('#weather-tip'))root.querySelector('#weather-tip').textContent='';
 root.querySelectorAll('.map-index,.thumbnail,.check-progress').forEach(el=>el.remove());
 root.querySelectorAll('.day-map').forEach(el=>{
  const placeholder=doc.createElement('div');
  placeholder.className='day-map';placeholder.id=el.id;
  el.replaceWith(placeholder);
 });
 root.querySelectorAll('.route-list').forEach(el=>el.replaceChildren());
 root.querySelector('#stop-results').replaceChildren();
 root.querySelector('#stop-count').textContent='';
 root.querySelector('#stop-query').removeAttribute('value');
 root.querySelector('#offline-status').textContent='';
 root.querySelector('#sharebody').replaceChildren();root.querySelector('#viewport').replaceChildren();
 root.querySelector('#arrival-dinner').classList.remove('filtering');
 root.querySelector('#msg').textContent='';root.querySelectorAll('input').forEach(el=>el.removeAttribute('checked'));
 root.querySelectorAll('[hidden]').forEach(el=>el.removeAttribute('hidden'));
 root.querySelectorAll('.day-map,#stop-clear,#today-banner,#weather-card,#weather-tip,#vault-import-box,#taxi-warn,#cash-clear,#cash-cancel,#cash-undo,#poster-variant').forEach(el=>el.hidden=true);
 root.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));
 root.querySelectorAll('a[href^="#"]').forEach(el=>el.setAttribute('href',el.getAttribute('href').split('~')[0]));
 return new File(['<!doctype html>\n',root.outerHTML], 'macau-2027.html',{type:'text/html'});
}
function sharing(){
 if(own||!cardsReady())return;
 const pane=id('sharebody'), pop=id('sharing');
 pane.replaceChildren();
 const notice=doc.createElement('p');pane.append(notice);
 const add=(txt,f)=>{const b=doc.createElement('button');b.textContent=txt;b.type='button';b.onclick=f;pane.append(b);return b};
 const title='澳門五天四夜 · '+id('head-'+dest).textContent;
 const remote=location.origin+location.pathname+hashFor(dest,plan);
 if(hosted){
  notice.textContent='這個網址會保留目前查看的日期與行程版本。';
  const input=doc.createElement('input');input.value=remote;input.readOnly=true;input.setAttribute('aria-label','分享網址');input.onclick=()=>input.select();pane.append(input);
  if(navigator.share)add('分享網址',async()=>{try{await navigator.share({url:remote,title})}catch(e){if(e.name!=='AbortError')notice.textContent='請改按「複製網址」。'}});
  add('複製網址',async()=>{try{await navigator.clipboard.writeText(remote);notice.textContent='已複製網址，可貼給旅伴。'}catch(e){input.select();notice.textContent='請按住上方的網址複製。'}});
 }else{
  notice.textContent='這是離線檔或私人預覽。可下載檔案傳給旅伴，會保留目前日期和行程版本。私人預覽網址無法轉傳。';
 }
 if(typeof File==='function'){
  const file=makeFile();
  if(navigator.canShare&&navigator.canShare({files:[file]}))add('傳送網頁檔',async()=>{try{await navigator.share({files:[file],title:'澳門五天四夜'})}catch(e){if(e.name!=='AbortError')notice.textContent='請先下載網頁檔，再從檔案管理程式傳送。'}});
  const a=doc.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.textContent='下載分享版 HTML';pane.append(a);
  pop.addEventListener('close',()=>URL.revokeObjectURL(a.href),{once:true});
 }
 add('複製文字行程',async()=>{
  const current=dest.startsWith('d')?[id(dest)]:pages.filter(el=>/^d[1-5]$/.test(el.id));
  const text=current.map(page=>page.querySelector('.kicker').textContent.trim()+' '+page.querySelector('h2').textContent+'\n'+Array.from(page.querySelectorAll('.stop')).filter(el=>!el.closest('[hidden].variant')).map(el=>(originalTimes[el.querySelector('.when').dataset.original]||el.querySelector('.when')).querySelector('span').textContent+'  '+el.querySelector('h4').textContent).join('\n')).join('\n\n')+(hosted?'\n'+remote:'');
  try{await navigator.clipboard.writeText(text);notice.textContent='已複製行程文字，可直接貼給旅伴。'}catch(e){const area=doc.createElement('textarea');area.value=text;area.rows=6;area.readOnly=true;area.setAttribute('aria-label','行程文字');pane.append(area);area.select();notice.textContent='按住下方的行程文字複製。'}
 });
 pop.showModal();
}
if(id('share')){id('share').onclick=sharing;id('shareFoot').onclick=sharing;}
id('closeSharing').onclick=()=>id('sharing').close();
