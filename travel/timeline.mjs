// Imported as a function, then included verbatim in standalone travel documents.
export function attachTimeline({t,days,allStops,engine,get,put,signal,prefix,el,button,toast}) {
  const dialog=document.createElement('dialog');
  dialog.className='guide-time';
  dialog.setAttribute('aria-labelledby','time-title');
  dialog.innerHTML=`<form>
    <header><h2 id="time-title">記錄時間</h2><button type="button" data-cancel>關閉</button></header>
    <p class="time-plan"></p>
    <label>實際開始 <input type="time" name="start"></label>
    <label><input type="checkbox" name="startNext"> 次日開始</label>
    <label>實際結束 <input type="time" name="end"></label>
    <label><input type="checkbox" name="endNext"> 次日結束</label>
    <p class="time-error" role="alert"></p>
    <div><button type="button" data-reset>清除此站</button><button type="submit">套用時間</button></div>
  </form>`;
  document.body.append(dialog);
  signal.addEventListener('abort',()=>dialog.remove(),{once:true});
  const form=dialog.querySelector('form');
  const field=k=>form.elements.namedItem(k);
  const error=dialog.querySelector('.time-error');
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  const display=m=>(m<0?'前日 ':m>=2880?'兩日後 ':m>=1440?'次日 ':'')+engine.clockText((m%1440+1440)%1440);
  const blocks=[];
  function open(block,item){
    const {s,rule}=item;
    const snapshot=JSON.stringify(block.read());
    dialog.querySelector('h2').textContent=s.name;
    dialog.querySelector('.time-plan').textContent=s.flight?'起飛與抵達各填當地時間。':'請填'+(s.timeLabel||t.localTime)+'，可只記一個時間。';
    error.textContent='';
    for(const [key,k,shift] of [['start',rule.inKey,rule.startOffset],['end',rule.outKey,rule.endOffset]]){
      const stored=block.actual[k];
      const value=stored==null?null:stored+shift;
      field(key).value=value==null?'':engine.clockText(value);
      field(key+'Next').checked=value==null?key==='end'&&rule.to+shift>=1440:value>=1440;
    }
    function apply(reset){
      if(JSON.stringify(block.read())!==snapshot){error.textContent='另一個分頁已更新，請關閉後重新開啟。';return}
      const actual={...block.actual};
      for(const [key,k,shift] of [['start',rule.inKey,rule.startOffset],['end',rule.outKey,rule.endOffset]]){
        const time=field(key).value;
        if(reset||!time)delete actual[k];
        else actual[k]=engine.minutesOf(time)+(field(key+'Next').checked?1440:0)-shift;
      }
      if(!reset&&!field('start').value&&!field('end').value){error.textContent='請填寫時間，或按「清除此站」。';return}
      if(!engine.validateActual(block.rules,actual)){error.textContent='實際時間須按先後排列。跨午夜請勾選次日。';return}
      block.actual=actual;
      put(block.key,{signature:block.signature,actual});
      block.update();
      dialog.close();
      document.dispatchEvent(new Event('guide-clock'));
    }
    form.onsubmit=e=>{e.preventDefault();apply(false)};
    form.querySelector('[data-reset]').onclick=()=>apply(true);
    dialog.showModal();
  }
  for(const [index,d] of days.entries()){
    const area=document.querySelector('#d'+(index+1)+' .schedule');
    const items=allStops.filter(x=>x.i===index);
    for(const x of items)x.rule=engine.timing(d,x.s,t.zone);
    const timed=items.filter(x=>x.rule),rules=timed.map(x=>x.rule);
    const key='clock:'+d.id+':'+d.variant;
    const signature=JSON.stringify([d.date,rules.map(r=>[r.inKey,r.from,r.to])]);
    const read=()=>{
      const data=get(key,null);
      return data?.signature===signature&&engine.validateActual(rules,data.actual)?data.actual:{};
    };
    const block={key,signature,read,actual:read(),index,items,rules,timed,area};
    blocks.push(block);
    if(!timed.length)continue;
    const summary=el('div',null,'guide-progress js-only');
    const total=el('span');
    const reset=button('重設時間',()=>{
      if(!confirm('確定清除此日這個方案的實際時間？'))return;
      block.actual={};put(key,null);block.update();document.dispatchEvent(new Event('guide-clock'));
    });
    const advice=el('div',null,'guide-advice js-only');
    summary.append(total,reset);area.querySelector('.events').before(summary,advice);
    for(const x of timed){
      const edit=button('記時間',()=>open(block,x));
      edit.className='guide-edit js-only';edit.setAttribute('aria-label',x.s.name+'，記錄實際時間');
      x.row.querySelector('.when').append(edit);
      x.report=el('p',null,'guide-report js-only');
      x.row.querySelector('h4').after(x.report);
    }
    block.update=()=>{
      const projections=engine.projectTimes(rules,block.actual);
      for(const [i,x] of timed.entries()){
        const v=projections[i],r=x.rule,parts=[];
        x.projected=v;
        x.row.toggleAttribute('data-finished',v.leave!=null);
        if(v.arrive!=null)parts.push('實際開始 '+display(v.arrive+r.startOffset));
        else if(v.start!==r.from&&!x.s.by)parts.push('預估 '+display(v.start+r.startOffset));
        if(v.leave!=null)parts.push('實際結束 '+display(v.leave+r.endOffset));
        else if(v.end!==r.to&&(x.s.end||x.s.flight))parts.push('預估結束 '+display(v.end+r.endOffset));
        if(v.warning)parts.push(v.warning);
        x.report.classList.toggle('late',Boolean(v.warning));
        x.report.textContent=parts.join(' · ');
        x.report.hidden=!parts.length;
      }
      const last=timed.findLast(x=>x.projected.arrive!=null||x.projected.leave!=null);
      advice.replaceChildren();
      if(last){
        const {leave,arrive}=last.projected;
        const delay=leave!=null?leave-last.rule.to:arrive-last.rule.from;
        const future=items.slice(last.j+1).map(x=>({...x.rule,x,tip:x.s.tip}));
        for(const {tip,x} of engine.delayOptions(future,delay)){
          const link=button('晚 '+delay+' 分鐘 · '+tip+' →',()=>x.row.focus());
          advice.append(link);
        }
      }
      total.textContent='已記錄結束 '+timed.filter(x=>x.projected.leave!=null).length+' / '+timed.length+' 站';
      reset.hidden=Object.keys(block.actual).length===0;
    };
    block.update();
    window.addEventListener('storage',event=>{
      if(event.key!==null&&event.key!==prefix+key)return;
      block.actual=read();block.update();document.dispatchEvent(new Event('guide-clock'));
    },{signal});
  }
  return blocks;
}
