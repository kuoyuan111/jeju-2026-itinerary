function makeFile(){
 return new File([sharePage(hashFor(dest,plan).slice(1))],'macau-2027.html',{type:'text/html'});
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
