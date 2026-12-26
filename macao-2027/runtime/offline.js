// Confirm that this version, including the embedded gallery, is available offline.
async function checkOffline(){
 const label=id('offline-status');
 const worker=navigator.serviceWorker;
 id('offline-check').onclick=()=>notify(label.textContent);
 if(doc.body.dataset.shared||location.protocol==='file:'){label.textContent='本機檔案';return}
 if(!worker||!(hosted||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  label.textContent='此環境無法離線重開';return;
 }
 const fallback='尚未確認離線版，請連網重整';
 const cacheName='macao-2027-'+$('.release strong').textContent;
 let checkId=0;
 async function refresh(manual=false){
  const ticket=++checkId;
  let status=fallback;
  try{
   const assets=['./','./manifest.webmanifest','./icon.svg'];
   const hits=await Promise.all(assets.map(path=>caches.match(new URL(path,location.href),{cacheName})));
   if(worker.controller&&hits.every(hit=>hit?.ok)){
    status=navigator.onLine?'✓ 行程與圖卡可離線':'離線中 · 行程與圖卡可用';
    if(manual===true){
     const html=await hits[0].text();
     const count=(html.match(/<img\s+data-card="[^"]+"/g)||[]).length;
     if(count!==trip.gallery.length||!html.trimEnd().endsWith('</html>'))status='圖冊不完整，請連網更新';
     else notify('離線版已確認 · 行程、'+trip.gallery.length+' 張圖卡、圖示與應用程式資訊');
    }
   }
  }catch{status=fallback}
  if(ticket===checkId){
   label.textContent=status;
   if(manual===true&&status===fallback)notify(fallback);
  }
 }
 id('offline-check').onclick=()=>refresh(true);
 label.textContent='準備離線行程中…';
 worker.addEventListener('controllerchange',refresh);
 window.addEventListener('online',refresh);
 window.addEventListener('offline',refresh);
 window.addEventListener('pageshow',refresh);
 try{
  const registration=await worker.register('./sw.js');
  if(registration.installing)registration.installing.addEventListener('statechange',refresh);
 }catch{}
 await refresh();
}
checkOffline();
