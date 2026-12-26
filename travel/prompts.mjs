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
      <p>選擇範例或填寫自訂城市，將指令和樣版交給 AI。內容不會自動儲存或上傳，離開前可複製或另存文字檔。</p>
      <div class="creator-options" role="group" aria-label="範例 Prompt">
      ${examples.map((p) => `<button type="button" data-prompt="${p.key}" aria-pressed="${p === selected}">${e(p.title)}<small>${e(p.label)}</small></button>`).join('')}
      <button type="button" data-prompt="custom" aria-pressed="false">自訂城市<small>填寫旅程需求</small></button></div>
      <form id="prompt-form" hidden autocomplete="off">
        <label>目的地<input id="prompt-city" required maxlength="24" placeholder="例如，京都"></label>
        <label>出發日<input id="prompt-start" type="date" required min="1900-01-01" max="9998-12-31"></label>
        <label>旅行天數<input id="prompt-days" type="number" value="5" min="1" max="90" required inputmode="numeric"></label>
        <label>交通方式<select id="prompt-mode">
          <option>待確認</option><option>大眾運輸與步行</option><option>自駕</option><option>包車與步行</option><option>混合交通</option>
        </select></label>
        <label class="wide">同行人數與偏好（選填）<input id="prompt-wishes" maxlength="320" placeholder="例如，兩大一小、午休、少爬坡"></label>
        <button type="submit" id="make-prompt">產生換城市指令</button>
        <span id="prompt-hint" role="status">只填行程需求，請勿提供個資。</span>
      </form>
      <label for="city-prompt">可編輯的 Prompt</label>
      <textarea id="city-prompt" rows="11" autocomplete="off" spellcheck="false">${e(selected.text)}</textarea>
      <div class="creator-actions"><button type="button" id="copy-prompt">${icon('copy')} 複製指令</button>
      ${starter ? '<a href="./travel-starter.zip" download>下載 AI 樣版包</a>' : ''}</div>
      <div class="prompt-files" role="group" aria-label="指令草稿">
        <button type="button" id="prompt-save">另存 .txt</button>
        <button type="button" id="prompt-read">讀取 .txt</button>
        <input id="prompt-file" type="file" accept=".txt,text/plain" hidden>
        <button type="button" id="reset-prompt">重設範例</button>
        <button type="button" id="prompt-undo" hidden>復原取代</button>
      </div>
      <p id="prompt-result" role="status"></p>
      <p class="creator-tip">${starter ? '樣版包內有兩趟虛構旅程、操作指南和建置工具。已有專案可直接使用指令。' : '請搭配樣版內的 AI-START.md 使用。'}請勿貼入訂位代碼、私人備份或個人證件。</p>
    </div></details>
    <script>(() => {
      const examples=${JSON.stringify(Object.fromEntries(examples.map((p) => [p.key, p.text]))).replaceAll('<', '\\u003c')};
      const instructions=${JSON.stringify(instructions).replaceAll('<', '\\u003c')};
      const form=document.getElementById('prompt-form');
      examples.custom='';
      const edits={...examples},previous=new Map();
      const undo=document.getElementById('prompt-undo');
      const reset=document.getElementById('reset-prompt');
      const area=document.getElementById('city-prompt'),result=document.getElementById('prompt-result');
      const options=document.querySelectorAll('[data-prompt]');
      let current='change';
      const select=key=>{
        current=key;
        form.hidden=key!=='custom';
        reset.textContent=form.hidden?'重設範例':examples.custom?'還原產生的指令':'清空指令';
        undo.hidden=!previous.has(key);
        for(const b of options)b.setAttribute('aria-pressed',String(b.dataset.prompt===current));
        area.value=edits[current];area.scrollTop=0;result.textContent='';
      };
      for(const b of options)b.onclick=()=>select(b.dataset.prompt);
      area.oninput=()=>{
        edits[current]=area.value;
        previous.delete(current);
        undo.hidden=true;
        result.textContent='';
      };
      function replace(text,message) {
        if(area.value!==text && area.value)previous.set(current,area.value);
        edits[current]=text;
        select(current);
        result.textContent=message;
      }
      (${customPrompt.toString()})(form,instructions,(value)=>{
        if(edits.custom!==examples.custom && !confirm('重新產生會取代手動編輯的自訂指令，確定繼續？'))return false;
        examples.custom=value;
        replace(value,'已產生指令，可繼續修改。');
        area.focus();
        return true;
      });
      reset.onclick=()=>replace(examples[current],'已重設目前指令。');
      undo.onclick=()=>{
        if(!previous.has(current))return;
        const original=previous.get(current);
        previous.delete(current);
        edits[current]=original;
        select(current);
        result.textContent='已復原取代前的指令。';
      };
      const checkPrompt=(${promptFiles.toString()})(area,result,()=>current,replace);
      document.getElementById('copy-prompt').onclick=async()=>{
        if(!area.value.trim()){area.focus();result.textContent='請輸入指令或重設範例。';return}
        if(!checkPrompt(area.value))return;
        try{await navigator.clipboard.writeText(area.value);result.textContent='已複製。可以貼給 AI，並附上行程資料。'}
        catch{area.focus();area.select();area.setSelectionRange(0,area.value.length);result.textContent='已選取全文，請按住文字複製，或按 Ctrl / ⌘ + C。'}
      };
      function reveal(){if(location.hash==='#create-trip')document.getElementById('create-trip').open=true}
      document.querySelector('.jump-create').addEventListener('click',()=>{document.getElementById('create-trip').open=true});
      reveal();addEventListener('hashchange',reveal);
    })();</script>`;
}

function customPrompt(form, instructions, submit) {
  const input = (name) => document.getElementById('prompt-' + name);
  const city = input('city'), hint = input('hint');
  city.oninput = () => city.setCustomValidity('');
  form.oninput = () => { hint.textContent = '填好後請按「產生換城市指令」套用。'; };
  form.onsubmit = (event) => {
    event.preventDefault();
    const place = city.value.trim();
    if (!place) {
      city.setCustomValidity('請填寫目的地');
      city.reportValidity();
      return;
    }
    const start = input('start').value;
    const days = input('days').valueAsNumber;
    const end = new Date(Date.parse(start) + (days - 1) * 86400000).toISOString().slice(0, 10);
    const range = days === 1 ? start + ' 一日遊' : start + ' 至 ' + end + '，共 ' + days + ' 天';
    const mode = input('mode').value;
    const wishes = input('wishes').value.trim();
    const prompt = [
      '請沿用澳門版家庭旅行手帳的設計與功能，另建「' + place + '」行程（' + range + '）。',
      '交通方式為' + mode + '。' + (wishes ? '同行人數與偏好為「' + wishes + '」。' : ''),
      '按目的地重新規劃每日動線、用餐、休息、住宿區域與雨備。保留行程切換、離線圖卡、司機卡、記帳、打包清單及行事曆。',
      '設定目的地時區、當地幣別與地圖，換算為 TWD，列出在地語言地名。不得沿用舊旅程的航班、飯店、票價或私人提醒。',
      '',
      instructions,
    ].join('\n');
    if (submit(prompt)) hint.textContent = range;
  };
}

function promptFiles(area, result, selected, replace) {
  const input = document.getElementById('prompt-file');
  const max = 1024 * 1024;
  // The trip backup also uses a .txt extension. Recognize our two formats even after a rename.
  function backup(json) {
    try {
      const value = JSON.parse(json);
      return (value?.v === 1 || value?.v === 2) && Boolean(
        (value.tripId && value.values) || (value.vault && value.cash && value.checks)
      );
    } catch { return false; }
  }
  function checkPrompt(text) {
    const blocked = () => {
      result.textContent = '偵測到手帳私人備份。請回該旅程的行前備忘還原，勿交給 AI。';
      return false;
    };
    if (text.trimStart().startsWith('{') && backup(text)) return blocked();
    for (const [code] of text.matchAll(/eyJ[A-Za-z0-9+/]{24,}={0,2}/g)) {
      try {
        if (backup(atob(code))) return blocked();
      } catch {}
    }
    return true;
  }
  document.getElementById('prompt-save').onclick = () => {
    if (!area.value.trim()) {
      result.textContent = '請先填寫指令。';
      area.focus();
      return;
    }
    if (!checkPrompt(area.value)) return;
    const blob = new Blob([area.value], { type: 'text/plain;charset=utf-8' });
    if (blob.size > max) {
      result.textContent = '指令超過 1 MB，請精簡後再儲存。';
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'travel-prompt-' + selected() + '.txt';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    result.textContent = '已準備文字檔。只含編輯框內的指令，分享前請檢查內容。';
  };
  document.getElementById('prompt-read').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const key = selected(), before = area.value;
    let content;
    if (file.size <= max && /[.]txt$/i.test(file.name)) {
      try {
        content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      } catch {}
    }
    if (key !== selected() || before !== area.value) {
      result.textContent = '指令已變動，未取代。請重新選檔。';
    } else if (!content?.trim() || content.includes('\0')) {
      result.textContent = '請使用 1 MB 以內、有內容的 UTF-8 純文字檔（.txt）。原稿已保留。';
    } else if (checkPrompt(content)) {
      replace(content.replace(/\r\n?/g, '\n'), '已讀入文字，請確認內容後再交給 AI。');
    }
  };
  return checkPrompt;
}
