import {
  escapeText as e,
  safe,
  icon,
  meta,
  dayText,
  range,
  weekday,
  pad,
  picker,
  switchLink,
  travelNav,
} from './common.mjs';
import { evidencePanel } from './evidence.mjs';
import { dayDate } from './schema.mjs';

const family =
  '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><circle cx="9" cy="7" r="3.3"/><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2M16 4a3.5 3.5 0 0 1 0 6.5M18 13c2 1 3 3 3 6"/></svg>';
const search =
  '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>';
const image = (file, cls = '') =>
  file
    ? `<img alt="" class="${cls}" data-art="${file}">`
    : `<span class="art-fallback ${cls}" aria-hidden="true">${icon('map')}</span>`;
const link = (id, label, ico) => `<a href="#${id}">${icon(ico)}<span>${label}</span></a>`;
const quick = (n) =>
  `<button type="button" class="quick-open js-only" aria-haspopup="dialog" data-quick="${n}">${family} 家人快覽</button>`;
const zoneTime = (f) => f.slice(11, 16);
const stamp = (s) =>
  s.flight ? zoneTime(s.flight.start) : s.at ? s.at + (s.by ? ' 前' : s.end ? '–' + s.end : '') : s.slot;
const arrival = (f) =>
  `${f.end.slice(0, 10) !== f.start.slice(0, 10) ? dayText(f.end.slice(0, 10)) + ' ' : ''}${zoneTime(f.end)}`;
const flightText = (f) => `${f.from} ${zoneTime(f.start)} → ${f.to} ${arrival(f)}`;
const notesBox = ({ title, items }) =>
  `<article class="box"><h3>${e(title)}</h3><ul class="note-lines">${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul></article>`;
function checkboxes(items, id) {
  return items
    .map((x, i) => `<label><input type="checkbox" autocomplete="off" data-check="${id}-${i}">${e(x)}</label>`)
    .join('');
}
function location(t, k) {
  const pl = t.places[k],
    provider = t.map === 'naver' ? 'NAVER' : 'Google';
  const url =
    (t.map === 'naver'
      ? 'https://map.naver.com/p/search/'
      : 'https://www.google.com/maps/search/?api=1&query=') + encodeURIComponent(pl.search || pl.local);
  return `<li><div><h4>${e(pl.name)}</h4><p>${e(pl.local)}</p></div><a class="map-go" target="_blank" rel="noopener noreferrer" href="${e(url)}" aria-label="用 ${provider} 搜尋${e(pl.name)}">${provider} ↗</a></li>`;
}
function stop(t, d, s, i) {
  const key = d.id + ':' + s.id,
    pl = s.place && t.places[s.place];
  return `<li class="stop" data-key="${key}" tabindex="-1">
    <div class="when"><span>${e(stamp(s))}</span><small>${s.flight ? e(s.flight.from) + ' 起飛' : s.optional ? '備選' : e(s.timeLabel || '')}</small></div><span class="num">${i + 1}</span>
    <div class="description"><h4>${e(s.name)}</h4>
     ${s.flight ? `<div class="leg">${e(flightText(s.flight))} · 各地時間</div>` : ''}
     ${s.note ? `<p>${e(s.note)}</p>` : ''}
     ${pl ? `<div class="mode">${e(pl.local)}</div><button type="button" data-place="${s.place}" class="taxi-btn js-only" aria-haspopup="dialog">${icon('pin')} 地名卡</button>` : ''}
     <button type="button" class="save-place js-only" data-star="${key}" aria-pressed="false" aria-label="收藏${e(s.name)}">☆ 收藏</button>
    </div></li>`;
}
function planOptions(t) {
  return t.plans?.length > 1
    ? `<div class="plans guide-plans js-only" role="group" aria-label="切換行程方案">${t.plans.map((p) => `<button data-plan="${p.id}" aria-pressed="false">${e(p.name)}</button>`).join('')}</div>`
    : '';
}
function dayPanel(t, d, i) {
  const n = i + 1,
    date = d.date,
    day = 'd' + n,
    locations = [...new Set(d.stops.map((s) => s.place).filter(Boolean))];
  return `<section class="panel day${(i % 5) + 1} trip-day" id="${day}" aria-labelledby="head-${day}">
  <header class="pagehead chapter"><figure class="day-photo">${image(d.image || t.cover)}
   ${quick(n)}<button class="postcard-launch js-only" type="button" data-png="${n}">${icon('share')} 存行程圖</button></figure>
   <div><div class="kicker">DAY ${pad(n)} &nbsp; / &nbsp; <span class="year">${date.slice(0, 4)} 年 </span>${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日（${weekday(date)}）</div>
   <h2 tabindex="-1" id="head-${day}">${e(d.title)}</h2><p>${e(d.summary)}</p></div></header>
  <nav class="day-nav js-only" aria-label="當日快速導覽">
   <button data-jump="schedule" aria-current="location">${icon('clock')} 行程</button>
   ${locations.length ? `<button data-jump="places">${icon('map')} 地圖</button>` : ''}
   <button data-meet="${n}">${icon('pin')} 集合卡</button><button data-spend="${n}">${icon('wallet')} 記帳</button>
   ${d.hotel || t.hotel ? `<button class="return-hotel" data-place="${d.hotel || t.hotel}">${icon('taxi')} 回飯店</button>` : ''}</nav>
  ${d.alternatives?.length ? planOptions(t) : ''}
  <div class="split"><div class="maincol">
   <section class="schedule" tabindex="-1">
   <h3 class="schedHead">${icon('clock')} 當日行程 <small>${e(t.localTime)}${d.stops.some((x) => x.flight) ? ' · 航班依當地' : ''}</small></h3>
   ${d.kit?.length ? `<details class="day-kit"><summary>出門前確認 · <span data-progress></span></summary>${checkboxes(d.kit, d.id)}</details>` : ''}
   <ol class="events">${d.stops.map((s, j) => stop(t, d, s, j)).join('')}</ol>
   </section>
   <details class="journal js-only"><summary>旅程日記</summary><small>留在這台裝置，列印及行程圖不含日記。</small><textarea data-note="${d.id}" rows="4" maxlength="2000" aria-label="Day ${n} 旅程日記" placeholder="今天想記住什麼？"></textarea></details>
  </div><aside>
   <article class="box day-budget" hidden><h3>${icon('wallet')} 當日預估</h3><div></div></article>
   ${locations.length ? `<article class="box places" tabindex="-1"><h3>${icon('map')} 今日地點</h3><p class="caption js-only">點地名卡可離線看當地名稱，開啟地圖需連網。</p><ul class="place-list">${locations.map((k) => location(t, k)).join('')}</ul></article>` : ''}
   ${d.drive ? `<section class="box"><h3>原估車程</h3><p>${e(d.drive)}</p></section>` : ''}
   ${t.rain ? `<section class="notice"><h3>${icon('cloud')} 遇到下雨</h3><p>${e(t.rain)}</p></section>` : ''}
   <section class="box paper-kit"><h3>出門前確認</h3><p>${e((d.kit || []).join(' · '))}</p></section>
  </aside></div>
  <nav class="turn"><a class="jump" href="#${i ? 'd' + i : 'home'}">${icon('back')} ${i ? '前一天' : '行程總覽'}</a>
  <a class="jump" href="#${n < t.count ? 'd' + (n + 1) : 'home'}">${n < t.count ? '下一天' : '行程總覽'} ${icon('next')}</a></nav>
 </section>`;
}
function flightBlock(t) {
  const entries = t.days.flatMap((d) => d.stops.filter((s) => s.flight));
  return entries.length
    ? `<article class="box flight-box"><h3>${icon('calendar')} 航班時間</h3>
 <ul class="listing">${entries.map((s) => `<li><h4>${dayText(s.flight.start.slice(0, 10))} · ${e(s.name)}</h4><p>${e(flightText(s.flight))}</p></li>`).join('')}</ul>
 <p class="caption">均為起降地當地時間，請以機票為準。</p><button class="guide-btn js-only" data-ics>下載航班行事曆</button></article>`
    : '';
}
function calendarPanel(t) {
  const eligible = t.days.some(
    (d) =>
      d.events?.length ||
      [d, ...(d.alternatives || [])].some((a) => a.stops.some((s) => s.calendar || s.flight))
  );
  return eligible
    ? `<section class="box js-only" id="trip-calendar"><h3>行事曆與提醒</h3>
 <p>匯出此方案的原訂時間，保留活動原有提醒。包含的班次與活動仍請出發前核對。</p>
 <label class="calendar-choice">另加提醒<select id="extra-alarm"><option value="">不加提醒</option><option value="15">提前 15 分鐘</option><option value="30">提前 30 分鐘</option><option value="60">提前 60 分鐘</option></select></label>
 <button class="guide-btn" id="calendar-all">下載行程行事曆</button></section>`
    : '';
}
function dialogues() {
  return `<dialog id="guide-share" aria-labelledby="guide-share-heading"><div class="quick-head"><strong id="guide-share-heading">分享行程</strong><button data-close>關閉</button></div>
 <p>分享版含這趟旅程的原訂行程、日期與方案。訂位備忘、花費、日記、個人計時及實際時間都會留在這台裝置。</p>
 <div id="guide-links"></div><p role="status" id="guide-share-status"></p></dialog>
 <dialog id="guide-album" aria-labelledby="guide-art-title"><div class="quick-head"><strong id="guide-art-title">行程圖冊</strong><button data-close>關閉</button></div><div class="album-controls"><button id="album-prev" aria-label="前一張">←</button><select id="album-select" aria-label="圖卡日期"></select><select id="album-variant" aria-label="圖卡方案"></select><button id="album-next" aria-label="下一張">→</button></div><div id="album-panel" tabindex="0" aria-label="行程圖卡"></div><div class="album-controls"><button id="album-zoom">放大</button><button id="album-save">儲存圖卡</button></div><p id="album-status" role="status"></p></dialog>
 <dialog id="quick" aria-labelledby="quick-title"><div class="quick-head"><strong id="quick-title">家人快覽</strong><button id="quick-size" aria-pressed="false">大字</button><button data-close>關閉</button></div><div class="quick-body">
 <div id="quick-days" role="group" aria-label="快覽日期"></div><p id="quick-date"></p><div id="quick-actions"></div>
 <ol id="quick-list"></ol><div id="quick-share"><button id="day-image">下載當日行程圖</button><button id="copy-day">複製原訂行程</button><button id="copy-adjusted" hidden>複製含校時行程</button><button id="open-day">看完整行程</button></div><small id="quick-status" role="status"></small></div></dialog>
 <dialog id="taxiCard" aria-labelledby="taxi-main"><div class="taxi-head"><select id="taxi-pick" aria-label="切換地名"></select><button data-close aria-label="關閉地名卡">${icon('close')}</button></div>
 <div class="taxi-body"><div class="taxi-eyebrow">地名卡 · 給當地人看</div><div class="taxi-main" id="taxi-main"></div><p class="taxi-sub" id="taxi-sub"></p></div><div class="taxi-foot"><button id="copy-place">複製當地名稱</button><button data-close>關閉</button></div></dialog>
 <dialog id="meeting" aria-labelledby="meeting-title"><div class="quick-head"><strong id="meeting-title">集合卡</strong><button data-close>關閉</button></div><div class="quick-body"><label>集合站點<select id="meet-stop"></select></label><label>集合時間<input type="time" id="meet-time" required></label><label>碰面位置（選填）<input id="meet-note" maxlength="36" autocomplete="off" placeholder="例如正門右側"></label><div id="meet-card" aria-live="polite"></div><div id="meet-tools"><button id="meet-copy">複製文字</button><button id="meet-save">下載集合卡</button></div><small role="status" id="meet-status"></small></div></dialog>`;
}
export function render(t, trips, parts) {
  const { symbols, style, script, art, images } = parts,
    days = t.days.map((d, i) => ({ ...d, date: dayDate(t, i) }));
  t = { ...t, days };
  const tabs = days
    .map(
      (d, i) =>
        `<a class="day${(i % 5) + 1}" href="#d${i + 1}" aria-label="第 ${i + 1} 天，${dayText(d.date)} ${weekday(d.date)}"><span>${dayText(d.date)}<small>${weekday(d.date)}</small></span></a>`
    )
    .join('');
  const overview = days
    .map(
      (d, i) =>
        `<a href="#d${i + 1}" class="overview day${(i % 5) + 1}">${image(d.image || t.cover, 'thumbnail')}<div class="overview-copy"><span class="dateblock" data-day="DAY ${pad(i + 1)}">${dayText(d.date)} <small>${weekday(d.date)}</small></span><h3>${e(d.title)}</h3><p>${e(d.summary)}</p></div>${icon('next')}</a>`
    )
    .join('');
  const foods = t.foods?.length,
    hasPlaces = Object.keys(t.places).length > 0;
  return (
    meta(t.title + '｜家庭旅行手帳') +
    `<style>${style}</style></head><body class="guide">${symbols}
 <header class="banner">${travelNav}<div class="wrap mast"><div class="intro">
  <div class="dateline">${t.code} &nbsp; / &nbsp; ${range(t)} <span class="family">家庭版</span></div>
  <h1>${e(t.title)}</h1><p>${e(t.subtitle)}</p>
  <div id="countdown"><span>旅程共</span><b>${t.count}</b>天 ${t.nights} 夜</div></div>${art}</div>
  <div class="wrap tools js-only"><div class="release"><strong>${e(t.travelMode)}</strong><span id="offline-status" role="status">內附離線行程</span><button id="offline-check" type="button">檢查離線版</button></div>
  <div class="actions"><button id="calcBtn" data-spend="0">${icon('coin')} 換算</button><button id="themeBtn" aria-pressed="false">${icon('moon')} <span>深色</span></button><button id="larger" aria-pressed="false">${icon('size')} 大字</button><button id="guide-share-open" aria-haspopup="dialog">${icon('share')} 分享</button><button id="print">${icon('print')} 列印</button></div></div>
 </header>
 <nav class="nav" aria-label="行程目錄"><div class="wrap navrow">
  <div style="--date-columns:${Math.ceil(days.length / 2)}" class="dates ${days.length > 5 && days.length <= 10 ? 'two-dates' : ''}">${link('home', '總覽', 'map')}${tabs}</div>
  <div class="more">${switchLink}${hasPlaces ? link('places', '地名卡', 'pin') : ''}${foods ? link('food', '美食', 'plate') : ''}${link('cash', '記帳', 'wallet')}${link('prep', '行前備忘', 'bag')}</div></div></nav>
 <main class="wrap"><section class="panel" id="home">
 <header class="pagehead"><div><h2 id="head-home" tabindex="-1">${t.count} 天行程一覽</h2></div><div class="overview-links js-only">${quick(0)}</div></header>
 ${planOptions(t)}
 <div class="split overviewGrid"><div class="maincol">
 <div id="today-banner" class="today-banner js-only" hidden></div>
 <section class="stop-search js-only" role="search"><div class="search-line"><label for="stop-query">${search} 找行程</label>
 <input type="search" id="stop-query" autocomplete="off" placeholder="例 D1 或地名" title="可用天數、日期、地名或時間搜尋" aria-controls="stop-results" enterkeyhint="search"><button id="stop-clear" hidden>清除</button></div><p class="caption" role="status" id="stop-count"></p><ul id="stop-results"></ul></section>
 <div class="index"><button type="button" class="album-launch js-only" data-album="0" aria-haspopup="dialog">${icon('map')} <span>全程圖冊<small>總覽、每日行程與備案</small></span>${icon('next')}</button>${overview}</div></div><aside>
 ${flightBlock(t)}
 ${t.weather ? `<article class="box weather-box js-only" id="weather-card" hidden><h3>${icon('cloud')} ${e(t.destination)}${t.weather.recent ? '近期 5 日天氣' : '行程天氣'}</h3><p class="caption" id="weather-meta"></p><ul class="weather-list" id="weather-list"></ul><div class="weather-tip" id="weather-tip" hidden></div></article>` : ''}
 ${
   t.personalTimer
     ? `<form class="box data-entry js-only" id="trip-timer"><h3>個人計時</h3><p class="wide">只在開著行程的總覽顯示，沒有背景通知。</p>
 <label class="wide">倒數分鐘<input type="number" inputmode="numeric" id="timer-minutes" required min="1" max="1440" value="30"></label>
 <button class="guide-btn" type="submit">開始計時</button><button class="guide-btn" id="timer-clear" type="button" hidden>取消計時</button><output class="wide" id="timer-left"></output></form>`
     : ''
 }
 <article id="saved" class="box js-only"><h3>${icon('star')} 我的收藏</h3><p id="empty-stars">在時間軸點「收藏」，就能從這裡回到該站。</p><div id="stars"></div></article>
 <div class="notice"><h3>${icon('info')} 看行程前</h3><p>依原行程整理，未定的站點保留時段。地圖需連網，營業時間與場次請再確認。</p></div></aside></div></section>
 ${days.map((d, i) => dayPanel(t, d, i) + (d.alternatives || []).map((alt) => `<template id="alt-${d.id}-${alt.id}">${dayPanel(t, { ...d, ...alt, id: d.id }, i)}</template>`).join('')).join('')}
 ${
   hasPlaces
     ? `<section class="panel aux" id="places"><header class="pagehead"><div><h2 id="head-places" tabindex="-1">地名隨身卡</h2><p>點卡片放大。連網時也能用當地名稱查地圖。</p></div></header>
 <div class="place-grid">${Object.entries(t.places)
   .map(
     ([k, pl]) =>
       `<button class="box" data-place="${k}" aria-haspopup="dialog"><span>${e(pl.name)} ${icon('expand')}</span><b>${e(pl.local)}</b></button>`
   )
   .join('')}</div></section>`
     : ''
 }
 ${foods ? `<section class="panel aux" id="food"><header class="pagehead"><h2 id="head-food" tabindex="-1">想吃的在地美食</h2></header><div class="food-grid">${t.foods.map((f) => `<article class="box">${image(f.image)}<h3>${e(f.name)}</h3></article>`).join('')}</div></section>` : ''}
 <section class="panel aux" id="cash"><header class="pagehead"><div><h2 id="head-cash" tabindex="-1">旅行記帳</h2><p>花費只存本機。匯率由你自行輸入，未填就只顯示原幣。</p></div></header>
 <div class="split"><div class="maincol">
 <form id="add-expense" class="box data-entry"><h3>記一筆 · ${t.currency}</h3>
 <label>日期<select id="expense-day">${days.map((d, i) => `<option value="${d.id}">Day ${i + 1} · ${dayText(d.date)}</option>`).join('')}</select></label>
 <label>付款方式<select id="pay"><option>現金</option><option>刷卡</option></select></label>
 <label class="wide">項目<input id="expense-item" autocomplete="off" required maxlength="45" placeholder="例如午餐或停車費"></label>
 <label class="wide">金額（${t.currency}）<input id="amount" type="number" inputmode="decimal" min="0.01" max="9999999999" step="0.01" required></label>
 <button type="submit" class="guide-btn wide">儲存這筆花費</button><button type="button" id="cancel-expense" class="guide-btn wide" hidden>取消修改</button></form>
 <div class="box data-entry"><h3>旅行換算</h3>
 <label class="wide" ${t.currency === t.homeCurrency ? 'hidden' : ''}>1 ${t.currency} 折合 ${t.homeCurrency}<input type="number" inputmode="decimal" min="0" step="any" id="rate" max="9999999999"></label>
 ${t.secondaryCurrency ? `<label class="wide">1 ${t.secondaryCurrency} 折合 ${t.currency}<input type="number" id="secondary-rate" inputmode="decimal" min="0" step="any" max="9999999999"></label>` : ''}
 <label>輸入幣別<select id="convert-base">${[...new Set([t.currency, t.homeCurrency, t.secondaryCurrency].filter(Boolean))].map((c) => `<option>${c}</option>`).join('')}</select></label>
 <label>換算金額<input id="convert-value" type="number" step="any" inputmode="decimal" min="0"></label><output id="converted" class="wide"></output><button id="use-amount" type="button" class="guide-btn wide">帶入記帳金額</button></div></div>
 <aside class="box"><h3>花費明細</h3>
 <div class="data-entry"><label class="wide">起始現金（${t.currency}）<input id="wallet-start" type="number" min="0" max="9999999999" step=".01" inputmode="decimal"></label>
 <p id="wallet-total" class="wide"></p>
 <label class="wide">依日期查看<select id="expense-filter"><option value="">全程</option></select></label>
 <label class="wide" hidden>當日自訂預算<input id="spending-limit" type="number" min="0" max="9999999999" step=".01" inputmode="decimal"></label></div>
 <p id="method-total"></p><p id="ledger-total" role="status"></p><p id="budget-total"></p><ul id="ledger"></ul><div class="ledger-tools"><button id="undo" class="guide-btn" hidden>復原刪除</button><button id="expense-csv" class="guide-btn">下載 CSV</button><button class="guide-btn" id="clear-filtered">清除所列帳目</button></div></aside></div></section>
 <section class="panel aux" id="prep"><header class="pagehead"><h2 id="head-prep" tabindex="-1">行前備忘</h2></header><div class="split">
 <div class="maincol">${t.reminders?.length ? `<div class="box day-kit"><h3>待確認 · <span data-progress></span></h3>${checkboxes(t.reminders, 'prep')}</div>` : '<div class="box">暫無待辦</div>'}
 ${(t.notes || []).map(notesBox).join('')}${evidencePanel(t)}</div><aside>${calendarPanel(t)}${flightBlock(t)}
 <details id="bookings" class="box js-only"><summary>訂位備忘與私人備份</summary>
 <p>訂位與聯絡備忘只存在這台裝置。備份碼及檔案未加密，請勿轉傳、放進行程資料或貼給 AI。</p>
 <div class="data-entry">
 <label class="wide">住宿備忘<input data-booking="lodging" autocomplete="off" maxlength="250"></label>
 <label class="wide">交通備忘<input data-booking="transport" autocomplete="off" maxlength="250"></label>
 <label class="wide">活動備忘<input data-booking="activity" autocomplete="off" maxlength="250"></label></div>
 <p>包含訂位、花費、現金、匯率、每日預算、勾選、收藏、行事曆提醒與各方案實際時間。</p>
 <label><input id="include-diary" type="checkbox" autocomplete="off"> 同時備份私人日記</label>
 <div class="ledger-tools"><button class="guide-btn" data-backup="file">下載備份</button><button class="guide-btn" data-backup="copy">複製備份碼</button></div>
 <details><summary>還原這趟旅程</summary>
 <label>選取私人備份檔<input id="backup-file" type="file" accept=".txt,text/plain"></label>
 <label>或貼上備份碼<textarea id="backup-code" autocomplete="off" rows="3" maxlength="4194304" spellcheck="false"></textarea></label>
 <button class="guide-btn" id="restore-file">檢查並預覽匯入</button></details>
 <p role="status" id="backup-message"></p></details>
 <article class="box"><h3>私人回顧</h3><p>包含日記、各日合計與完成紀錄。檔案未加密，請保留自用。</p><button id="private-recap" class="guide-btn">下載私人回顧</button></article>
 <article class="box"><h3>使用方式</h3><p>日記、收藏、勾選與帳目儲存在這台裝置的瀏覽器，沒有上傳。請勿填寫個資。刪除瀏覽資料或開啟不同檔案後，紀錄可能無法保留。</p></article></aside></div></section>
 </main><div class="tail wrap"><a href="#home">${icon('map')} 回總覽</a><a href="../index.html">旅程首頁</a></div><footer><div class="wrap">${e(t.destination)} · ${range(t)} · 家庭自用</div></footer>
 <div id="msg" role="status"></div>${dialogues()}${picker(trips, t.id)}
 <script type="application/json" id="trip-data">${safe(t)}</script><script type="application/json" id="art-data">${safe(images)}</script><script>${script}</script></body></html>`
  );
}
