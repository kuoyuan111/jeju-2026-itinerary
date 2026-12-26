// This module is shared by the HTML compiler, offline browser runtimes and unit tests.
// Keep the factory free of imports so the browser does not need a module server.
export function journeyEngine(){
  function schedule(trip,requested) {
    const plans=trip.plans || [{id:'regular',name:'原行程',choices:{}}];
    const plan=plans.find(p=>p.id===requested)||plans[0];
    const days=trip.days.map((d,i)=>{
      const alt=d.alternatives?.find(a=>a.id===plan.choices[d.id]);
      const date=new Date(Date.parse(trip.start)+i*86400000).toISOString().slice(0,10);
      return {...d,...alt,id:d.id,date,variant:alt?.id||'regular',hotel:alt?.hotel||d.hotel||trip.hotel};
    });
    return {plan,days};
  }
  function localTime(zone,at=Date.now()){
    const clock=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const p=Object.fromEntries(clock.formatToParts(new Date(at)).map(x=>[x.type,x.value]));
    return {iso:p.year+'-'+p.month+'-'+p.day,y:+p.year,mo:+p.month,d:+p.day,h:+p.hour,min:+p.minute};
  }
  function localDateTable(trip) {
    const days=schedule(trip).days;
    const ids={},labels={},names={};
    for(const [i,d] of days.entries()){
      const date=new Date(d.date+'T00:00Z'),label=(date.getUTCMonth()+1)+'/'+date.getUTCDate();
      const id='d'+(i+1);
      ids[d.date]=id;
      labels[id]=label;
      names[id]='Day '+(i+1)+'（'+label+' 週'+'日一二三四五六'[date.getUTCDay()]+'）';
    }
    return {ids,labels,names};
  }
  return {schedule,localTime,localDateTable};
}
