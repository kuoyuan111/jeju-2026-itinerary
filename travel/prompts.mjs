// Keep copy buttons, the portable guide and the repository examples in sync.
export const cityPrompts = [
  {
    key: 'new',
    title: '新增城市',
    label: '大阪自由行',
    opening: `請用這份澳門版家庭旅行手帳，新增「大阪」五天四夜行程（osaka-2028-spring）。2028/04/03 出發，兩大一小從台北出發，以電車和步行為主。住宿地區暫定難波，每天排一個主要活動，保留午休與雨天備案。使用 Asia/Tokyo、JPY，換算幣別 TWD。`,
  },
  {
    key: 'change',
    title: '換城市',
    label: '澳門改成福岡',
    opening: `請沿用澳門版的版面、功能與每天的行程節奏，另建「福岡」四天三夜（fukuoka-2028）。2028/05/12 出發，兩大一小，住博多站周邊，搭地鐵和巴士。保留每日時間軸、集合卡、離線圖冊、地圖、預算、記帳、行前清單、雨備與行事曆。請依福岡重新安排每天的景點、餐食、休息、回飯店路線和日文地名。改用 Asia/Tokyo、JPY、TWD 與當地地圖。不要帶入澳門的飯店、航班、票價、接駁、景點、家人個資或私人提醒。`,
  },
  {
    key: 'again',
    title: '同城再訪',
    label: '濟州島改期再去',
    opening: `請參考我提供的濟州島舊行程，為 2028/10/14 出發的六天五夜自駕再訪另建 jeju-2028-autumn。保留喜歡的景點和慢遊節奏，重新檢查週末公休、渡輪、還車時間、秋季天候及韓文地名。原班機、訂房與票券均不沿用。使用 Asia/Seoul、KRW、TWD 與 NAVER 地圖。沒有舊資料時先列出需補的項目。`,
  },
];
export const instructions = `先讀 AI-START.md 和行程資料規格。以我提供的資料為準，保留原旅程、網址與本機紀錄，使用新的旅程 ID。在 drafts 建立草稿，把新旅程加入本機首頁預覽。依目的地核對時區、跨日航班、幣別、交通、營業時間、座標與價格，附官方來源及查核日期。無法確認的標「待確認」，不知道時刻就只填時段。請勿放入訂位碼、護照、電話、健康資料或金鑰。只使用有權使用的圖片，缺圖就套用內建插畫。
完成後建置並檢查首頁切換、手機版、方案、離線圖卡及日曆，提供預覽入口、變更檔案和待確認清單。先不發布。
我的行程或已確認事項（可附去識別化的文字、表格或檔案）
【在此貼上，沒有可留空】`;
export const examples = cityPrompts.map((p) => ({ ...p, text: p.opening + '\n\n' + instructions }));
export function examplesMarkdown() {
  return examples
    .map((p) => '### ' + p.title + ' · ' + p.label + '\n\n```text\n' + p.text + '\n```')
    .join('\n\n');
}
export function creator(e, icon, starter) {
  const selected = examples[1];
  return `<details class="creator" id="create-trip"><summary>${icon('plus')}<span>建立新旅程<small>換城市的範例 Prompt</small></span>${icon('angle')}</summary>
    <div class="creator-body">
      <h3>換城市，沿用這套手帳</h3>
      <p>挑一個範例，直接修改城市、日期和旅行需求，再把指令和樣版交給 AI。這裡只編輯文字，內容不會上傳或儲存。</p>
      <div class="creator-options" role="group" aria-label="範例 Prompt">
      ${examples.map((p) => `<button type="button" data-prompt="${p.key}" aria-pressed="${p === selected}">${e(p.title)}<small>${e(p.label)}</small></button>`).join('')}</div>
      <label for="city-prompt">可編輯的範例 Prompt</label>
      <textarea id="city-prompt" rows="11" autocomplete="off" spellcheck="false">${e(selected.text)}</textarea>
      <div class="creator-actions"><button type="button" id="copy-prompt">${icon('copy')} 複製指令</button>
      ${starter ? '<a href="./travel-starter.zip" download>下載 AI 樣版包</a>' : ''}<button type="button" id="reset-prompt">重設範例</button></div>
      <p id="prompt-result" role="status"></p>
      <p class="creator-tip">${starter ? '樣版包內有兩趟虛構旅程、操作指南和建置工具。已有專案可直接使用指令。' : '請搭配樣版內的 AI-START.md 使用。'}請勿貼入訂位代碼、私人備份或個人證件。</p>
    </div></details>
    <script>(() => {
      const examples=${JSON.stringify(Object.fromEntries(examples.map((p) => [p.key, p.text]))).replaceAll('<', '\\u003c')};
      const edits={...examples};
      const area=document.getElementById('city-prompt'),result=document.getElementById('prompt-result');
      const options=document.querySelectorAll('[data-prompt]');
      let current='change';
      const select=key=>{
        current=key;
        for(const b of options)b.setAttribute('aria-pressed',String(b.dataset.prompt===current));
        area.value=edits[current];area.scrollTop=0;result.textContent='';
      };
      for(const b of options)b.onclick=()=>select(b.dataset.prompt);
      area.oninput=()=>{edits[current]=area.value;result.textContent=''};
      document.getElementById('reset-prompt').onclick=()=>{edits[current]=examples[current];select(current)};
      document.getElementById('copy-prompt').onclick=async()=>{
        if(!area.value.trim()){area.focus();result.textContent='請輸入指令或重設範例。';return}
        try{await navigator.clipboard.writeText(area.value);result.textContent='已複製。可以貼給 AI，並附上行程資料。'}
        catch{area.focus();area.select();area.setSelectionRange(0,area.value.length);result.textContent='已選取全文，請按住文字複製，或按 Ctrl / ⌘ + C。'}
      };
      function reveal(){if(location.hash==='#create-trip')document.getElementById('create-trip').open=true}
      document.querySelector('.jump-create').addEventListener('click',()=>{document.getElementById('create-trip').open=true});
      reveal();addEventListener('hashchange',reveal);
    })();</script>`;
}
