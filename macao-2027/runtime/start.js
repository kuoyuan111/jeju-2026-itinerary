countdown();
function refreshTripTime(){
 countdown();updateLiveTrip();
 if(!quick.open)return;
 const rows=quickRows();
 const changed=rows.some(({stop},i)=>Boolean(stop.dataset.live)!==quickList.children[i]?.classList.contains('quick-live')||
  (stop.dataset.live&&!quickList.children[i]?.textContent.startsWith(stop.dataset.live)));
 if(changed){
  const active=doc.activeElement;
  const index=Array.from(quickList.children).indexOf(active.closest('li'));
  const column=active.parentElement?Array.from(active.parentElement.children).indexOf(active):-1;
  drawQuick();
  if(index>=0)quickList.children[index]?.children[column]?.focus({preventScroll:true});
 }else updateDeadline(rows);
}
setInterval(refreshTripTime,60000);
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)refreshTripTime()});
window.addEventListener('pageshow',refreshTripTime);
renderActions();
all('.panel[id^="d"] .schedule').forEach(setupDayClock);
doc.documentElement.classList.add('active');render(true);updateLiveTrip();
