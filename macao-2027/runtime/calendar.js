// Dynamic ICS calendar export matching the currently selected plan
const reminderKey=(bucket??"")+'macao-2027-extra-alarm';
const alarmOptions=['','15','30','60'];
let extraAlarm='';
try{
 const saved=localStorage.getItem(reminderKey);
 if(alarmOptions.includes(saved))extraAlarm=saved;
}catch{}
for(const button of all('.ics-export')){
 const label=doc.createElement('label'),select=doc.createElement('select');
 label.className='ics-setting js-only';label.textContent='保留原提醒，另加';
 for(const value of alarmOptions)select.add(new Option(value?'提前 '+value+' 分鐘':'不加提醒',value));
 select.value=extraAlarm;
 select.onchange=()=>{
  extraAlarm=select.value;
  for(const other of all('.ics-setting select'))other.value=extraAlarm;
  try{localStorage.setItem(reminderKey,extraAlarm)}catch{notify('提醒設定只在本頁有效')}
 };
 label.append(select);button.before(label);
}
function buildIcs(){return engine.calendar(trip,plan,extraAlarm)}
for(const btn of all('.ics-export')){
 btn.onclick=()=>{
  const blob=new Blob([buildIcs()],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob), a=doc.createElement('a');
  a.href=url;a.download='macao-2027-'+plan+'.ics';
  doc.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notify('已匯出「'+planNames[plan]+'」手機行事曆（.ics）。');
 };
}
