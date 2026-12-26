countdown();
function refreshTripTime(){
 countdown();updateLiveTrip();
 if(quick.open)refreshQuick();
}
function refreshQuick(){
 const rows=quickRows();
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
