import { creator } from './prompts.mjs';
import { cacheKey } from './offline.mjs';
export const escapeText = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export const safe = (v) =>
  JSON.stringify(v).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
export const icon = (id) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
export const meta = (title) =>
  `<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#113e47"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow,noarchive"><title>${escapeText(title)}</title>`;
export const dateText = (d) => d.replaceAll('-', '.');
export const range = (t) =>
  t.start === t.end
    ? dateText(t.start)
    : dateText(t.start) + ' — ' + dateText(t.end).slice(t.start.slice(0, 4) === t.end.slice(0, 4) ? 5 : 0);
export const dayText = (d) => Number(d.slice(5, 7)) + '/' + Number(d.slice(8));
export const weekday = (d) => '週' + '日一二三四五六'[new Date(d + 'T00:00:00Z').getUTCDay()];
export const pad = (n) => String(n).padStart(2, '0');
export const switchIcon =
  '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="M3 7h17l-4-4M21 17H4l4 4"/></svg>';
const pickerLink = 'href="../index.html" aria-haspopup="dialog" aria-controls="travel-picker"';
const homeIcon =
  '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="m3 10 9-8 9 8M5 9v12h5v-7h4v7h5V9"/></svg>';
export const travelNav = `<nav class="wrap travel-nav" aria-label="城市導覽">
  <a class="travel-home" href="../index.html">${homeIcon}旅程首頁</a>
  <a class="travel-cities" ${pickerLink}>${switchIcon}切換城市${icon('angle')}</a>
</nav>`;
export const switchLink = `<a class="travel-switch" ${pickerLink}>${switchIcon}<span>換旅程</span></a>`;
export function picker(trips, active) {
  return `<dialog id="travel-picker" aria-labelledby="travel-label">
  <header><h2 id="travel-label">切換城市</h2><button type="button" aria-label="關閉旅程選單">關閉</button></header>
  <div>${trips
    .map(
      (
        t
      ) => `<a class="travel-option" data-guide="${t.id}" data-count="${t.count}" href="../${t.id}/index.html#home" ${t.id === active ? 'aria-current="true"' : ''}>
    <span><b>${escapeText(t.destination)}</b> · ${t.count} 天${t.nights ? ' ' + t.nights + ' 夜' : ''} <small>${range(t)}</small><small class="resume-hint"></small></span>
    ${t.id === active ? '<em>目前</em>' : icon('next')}</a>`
    )
    .join('')}
  <a class="travel-all" href="../index.html">${homeIcon} 回旅程首頁</a></div><p id="travel-message" role="status"></p></dialog>
  <script>(()=>{const dialog=document.getElementById('travel-picker');
    ${cacheKey.toString()}
    const modified=e=>e.ctrlKey||e.metaKey||e.shiftKey||e.altKey;
    function openPicker(){remember();resume();dialog.showModal()}
    if(dialog.showModal)for(const link of document.querySelectorAll('[aria-controls="travel-picker"]')){
      link.onclick=e=>{if(modified(e))return;e.preventDefault();openPicker()};
    }
    dialog.querySelector('button').onclick=()=>dialog.close();
    const message=document.getElementById('travel-message');
    dialog.addEventListener('close',()=>{message.textContent=''});
    async function saved(url){
      try{
        const reg=await navigator.serviceWorker.getRegistration(url);
        if(reg?.scope!==url||!reg.active)return false;
        const scope=cacheKey(url);
        for(const cacheName of await caches.keys()){
          if(cacheName.startsWith(scope)&&(await caches.match(url,{cacheName}))?.ok)return true;
        }
      }catch{}
      return false;
    }
    for(const link of document.querySelectorAll('.travel-home, #travel-picker a:not([aria-current])'))link.addEventListener('click',async e=>{
      if(navigator.onLine||location.protocol==='file:'||modified(e)||!dialog.showModal)return;
      e.preventDefault();
      const ready=await saved(new URL('./',link.href).href);
      if(dialog.contains(link)&&!dialog.open)return;
      if(ready){location.assign(link.href);return}
      if(!dialog.open)openPicker();
      message.textContent=link.dataset.guide?'目前離線，這一頁還沒存好。請連網後從首頁下載。':'旅程首頁尚未儲存，請連網後再開啟。';
      message.scrollIntoView({block:'nearest'});
    });
    dialog.querySelector('[aria-current]').onclick=e=>{e.preventDefault();dialog.close()};
    dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
    addEventListener('pagehide',()=>dialog.close());
    const prefix='family-guide:',current='${active}';
    const hash=/^#(?:home|d([1-9][0-9]*))(?:~([a-z][a-z0-9-]*))?$/;
    const plans=new Map(${safe(trips.map((t) => [t.id, t.plans?.map((v) => [v.id, v.name]) || []]))});
    const planName=(trip,key)=>new Map(plans.get(trip)).get(key);
    function remember(){try{
      const requested=location.hash||'#home', parts=hash.exec(requested);
      const page=parts&&(!parts[2]||planName(current,parts[2]))?requested:'#home';
      if(parts)localStorage.setItem(prefix+'jump:'+current,page);
      localStorage.setItem(prefix+'last',JSON.stringify({trip:current,page}));
    }catch{}}
    function resume(){try{
      for(const option of dialog.querySelectorAll('[data-guide]')){
        if(option.dataset.guide===current)continue;
        const jump=localStorage.getItem(prefix+'jump:'+option.dataset.guide),m=hash.exec(jump);
        const hint=option.querySelector('.resume-hint');
        option.setAttribute('href','../'+option.dataset.guide+'/index.html#home');hint.textContent='';
        if(!m||Number(m[1])>Number(option.dataset.count))continue;
        const variant=planName(option.dataset.guide,m[2]);
        if(m[2]&&!variant)continue;
        option.hash=jump;
        if(m[1]||variant)hint.textContent=(m[1]?'接續 Day '+m[1]:'接續總覽')+(variant?' · '+variant:'');
      }
    }catch{}}
    dialog.addEventListener('beforetoggle',resume);resume();
    addEventListener('pagehide',remember);addEventListener('hashchange',remember);addEventListener('pageshow',remember);remember();
  })();</script>`;
}
export function landing(trips, symbols, css, skyline, starter = false) {
  const e = escapeText;
  return (
    meta('旅程首頁｜家庭旅行手帳') +
    `<style>${css}</style></head><body>${symbols}
    <header class="banner"><div class="wrap mast">
      <div><div class="brand">${icon('map')} 家庭旅行手帳</div>
      <h1>這次，去哪裡？</h1><p>選一趟，查看每天的安排。</p></div>
      ${skyline}
    </div></header>
    <main class="wrap"><div class="row"><h2>我的旅程</h2><a href="#create-trip" class="jump-create">${icon('plus')} 建立新旅程</a></div>
    <div class="shelf">${trips
      .map(
        (t, i) => `<a class="ticket" data-trip="${t.id}" href="./${t.id}/index.html#home">
       <div class="picture" data-art="${!t.illustrated && t.art === 'island' ? 'island' : 'standard'}">${t.coverURL ? `<img alt="" src="${t.coverURL}">` : icon('map')}<span>${e(t.code)} <i></i> ${t.start.slice(0, 4)}</span></div>
       <div class="content"><div class="line"><h3>${e(t.destination)}</h3><b>${t.count} 天${t.nights ? ' ' + t.nights + ' 夜' : ''}</b></div>
       <p class="dates">${icon('calendar')} ${range(t)}</p>
       <p class="intro">${e(t.intro)}</p></div>
       <div class="stub"><span>${icon(i ? 'map' : 'bag')} ${e(t.travelMode)}</span><strong>開啟行程 ${icon('next')}</strong></div>
    </a>`
      )
      .join('')}</div>
    <a class="continue" hidden id="continue"></a>
    <section id="offline-shelf" hidden aria-labelledby="offline-heading"><div class="shelf-head"><h2 id="offline-heading">${icon('check')} 離線行程</h2>
      <span id="offline-home" role="status">準備首頁中…</span><button id="offline-retry" type="button" hidden>重試</button></div>
      <ul id="offline-list"></ul><p>建議出發前連上 Wi-Fi 儲存。天氣、線上地圖與外部連結仍需網路。</p></section>
    ${creator(e, icon, starter)}
    </main>
    <footer class="wrap">家庭旅行手帳 v3.0 · 行程內可隨時換旅程</footer>
    <script>
      const catalog=${safe(trips.map(({ id, destination, count, plans }) => ({ id, destination, count, plans: plans?.map((p) => [p.id, p.name]) || [] })))};
      function recent(){
       const el=document.getElementById('continue');el.hidden=true;
       try{
        const r=JSON.parse(localStorage.getItem('family-guide:last')),t=catalog.find(v=>v.id===r?.trip);
        const m=/^#(?:home|d([1-9][0-9]*))(?:~([a-z][a-z0-9-]*))?$/.exec(r?.page);
        if(!t||!m||Number(m[1])>t.count)return;
        const variant=new Map(t.plans).get(m[2]);
        if(m[2]&&!variant)return;
        el.hidden=false;el.href='./'+t.id+'/index.html'+r.page;
        el.textContent='接續上次瀏覽　'+t.destination+' · '+(m[1]?'Day '+m[1]:'總覽')+(variant?' · '+variant:'')+'　→';
       }catch{}
      }
      recent();addEventListener('pageshow',recent);
    </script></body></html>`
  );
}
