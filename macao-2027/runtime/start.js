countdown();
function refreshTripTime(){
 countdown();refreshAllDwells();updateLiveTrip();
 if(quick.open)refreshQuick();
}
function refreshQuick(){
 const rows=quickRows();
 const dwellEl=id('quick-dwell'),dwell=typeof getDayDwell==='function'?getDayDwell(quickDay):null;
 if(dwellEl){
  if(dwell){
   dwellEl.textContent='💧 出門前換妥 '+dwell.start+' · 期限 '+tripTime(dwell.deadline)+' · '+dwell.pill;
   dwellEl.dataset.state=dwell.status;
  }else{
   dwellEl.textContent='';
   delete dwellEl.dataset.state;
  }
 }
 rows.forEach(({stop,time},i)=>{
  const li=quickList.children[i],live=stop.dataset.live;
  li.classList.toggle('quick-live',!!live);
  li.querySelector('small').textContent=(live?live+' · ':'')+time;
 });
 const current=rows.find(r=>r.stop.dataset.live);
 let live=id('quick-live');
 if(!current)live?.remove();
 else{
  if(!live){
   live=control('',null);
   live.id='quick-live';quickActions.append(live);
  }
  live.textContent='直達'+current.stop.dataset.live;
  live.onclick=()=>{quick.close();goToStop(current.stop)};
 }
 updateDeadline(rows);
}
setInterval(refreshTripTime,60000);
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)refreshTripTime()});
window.addEventListener('pageshow',refreshTripTime);
renderActions();
all('.panel[id^="d"] .schedule').forEach(setupDayClock);
doc.documentElement.classList.add('active');render(true);updateLiveTrip();
