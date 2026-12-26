// Per-trip, never part of the public itinerary, printed guide or standalone snapshot.
export function packingList(engine, key, anchor, signal) {
  const box = document.createElement('details');
  box.className = 'box js-only personal-pack';
  box.innerHTML = `<summary></summary><p>只存在這台裝置，會隨私人備份保存。</p>
    <form><input maxlength="80" required aria-label="新增打包項目" placeholder="例如轉接頭" autocomplete="off">
    <button>新增</button></form><ul></ul><button type="button" hidden>復原刪除</button>
    <p role="status"></p>`;
  anchor.before(box);
  const input = box.querySelector('input'), list = box.querySelector('ul'),
    undo = box.querySelector('ul + button'), status = box.querySelector('[role=status]');
  let items = [], removed;
  function read() {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    if (!engine.validPacking(value)) throw Error('Invalid list');
    return value;
  }
  function load() {
    try {
      items = read();
      removed = null;
      draw();
    } catch { count(); status.textContent = '讀取失敗，請先保留備份。'; }
  }
  function store(next) {
    try {
      if (JSON.stringify(read()) !== JSON.stringify(items)) {
        load();
        status.textContent = '另一分頁已修改清單，請核對後再試。';
        return false;
      }
      localStorage.setItem(key, JSON.stringify(next));
      items = next;
      status.textContent = '';
      return true;
    } catch {
      status.textContent = '無法儲存打包清單，請檢查儲存空間。';
      return false;
    }
  }
  function count() {
    box.querySelector('summary').textContent = '我的打包清單 · ' +
      items.filter((x) => x.done).length + ' / ' + items.length;
  }
  function draw() {
    count();
    undo.hidden = !removed;
    list.replaceChildren();
    items.forEach((x, index) => {
      const li = document.createElement('li'), label = document.createElement('label'),
        check = document.createElement('input'), remove = document.createElement('button');
      check.type = 'checkbox';
      check.checked = x.done;
      check.onchange = () => {
        if (store(items.map((entry, i) => i === index ? { ...entry, done: check.checked } : entry))) count();
        else draw();
      };
      label.append(check, x.text);
      remove.type = 'button';
      remove.textContent = '刪除';
      remove.setAttribute('aria-label', '刪除 ' + x.text);
      remove.onclick = () => {
        const entry = items[index];
        if (!store(items.filter((_, i) => i !== index))) return;
        removed = { index, entry };
        draw();
        undo.focus({ preventScroll: true });
      };
      li.append(label, remove);
      list.append(li);
    });
  }
  box.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim(), next = [...items, { text, done: false }];
    if (!engine.validPacking(next)) {
      status.textContent = items.length >= 500 ? '最多可加入 500 項。' : '請填寫尚未加入的項目。';
      return;
    }
    if (!store(next)) return;
    if (removed?.entry.text === text) removed = null;
    input.value = '';
    draw();
    input.focus();
  };
  undo.onclick = () => {
    if (!removed) return;
    const next = items.slice();
    next.splice(removed.index, 0, removed.entry);
    if (!engine.validPacking(next)) { status.textContent = '請先騰出清單空間。'; return; }
    if (!store(next)) return;
    removed = null;
    draw();
    input.focus();
  };
  addEventListener('storage', (e) => {
    if (e.key === null || e.key === key) load();
  }, { signal });
  load();
  return { load, snapshot: () => items };
}
