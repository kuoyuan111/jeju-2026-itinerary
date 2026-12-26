// Imported as a function, then included verbatim in standalone travel documents.
export function attachTimeline({ t, days, allStops, engine, get, put, signal, prefix, el, button, toast }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'guide-time';
  dialog.setAttribute('aria-labelledby', 'time-title');
  dialog.innerHTML = `<form>
    <header><h2 id="time-title">記錄時間</h2><button type="button" data-cancel>關閉</button></header>
    <p class="time-plan"></p>
    <div class="time-entry"><label>實際開始 <input type="time" name="start"></label>
      <button type="button" data-now="start" aria-label="填入目前開始時間">現在</button></div>
    <label><input type="checkbox" name="startNext"> 次日開始</label>
    <div class="time-entry"><label>實際結束 <input type="time" name="end"></label>
      <button type="button" data-now="end" aria-label="填入目前結束時間">現在</button></div>
    <label><input type="checkbox" name="endNext"> 次日結束</label>
    <p class="time-error" role="alert"></p>
    <div><button type="button" data-reset>清除此站</button><button type="submit">套用時間</button></div>
  </form>`;
  document.body.append(dialog);
  signal.addEventListener('abort', () => dialog.remove(), { once: true });
  const form = dialog.querySelector('form');
  const field = (k) => form.elements.namedItem(k);
  const error = dialog.querySelector('.time-error');
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  const display = (m) =>
    (m < 0 ? '前日 ' : m >= 2880 ? '兩日後 ' : m >= 1440 ? '次日 ' : '') +
    engine.clockText(((m % 1440) + 1440) % 1440);
  const blocks = [];
  function open(block, item) {
    const { s, rule } = item;
    const snapshot = JSON.stringify(block.read());
    if (snapshot !== JSON.stringify(block.actual)) {
      block.actual = block.read();
      block.update();
      document.dispatchEvent(new Event('guide-clock'));
    }
    dialog.querySelector('h2').textContent = s.name;
    const original = display(rule.from + rule.startOffset);
    dialog.querySelector('.time-plan').textContent = s.flight
      ? '原訂 ' + s.flight.from + ' ' + original + ' → ' + s.flight.to + ' ' +
        display(rule.to + rule.endOffset) + '。起降各填當地時間。'
      : '原訂 ' + original + (s.end ? '–' + display(rule.to + rule.endOffset) : '') +
        '（' + (s.timeLabel || t.localTime) + '），可只記一個時間。';
    error.textContent = '';
    for (const [key, k, shift] of [
      ['start', rule.inKey, rule.startOffset],
      ['end', rule.outKey, rule.endOffset],
    ]) {
      form.querySelector('[data-now="' + key + '"]').onclick = () => {
        // The two ends of a flight can use different local dates and time zones.
        const at = Date.now();
        const local = engine.localTime(s.zone || t.zone, at);
        const wall = s.flight
          ? Math.floor((at - rule.origin) / 60000) + shift
          : (Date.parse(local.iso) - Date.parse(item.d.date)) / 60000 + local.h * 60 + local.min;
        field(key).value = engine.clockText(wall);
        field(key + 'Next').checked = wall >= 0 && wall < 2880
          ? wall >= 1440
          : key === 'end' && rule.to + shift >= 1440;
        error.textContent = wall < 0 || wall >= 2880 ? '現在不在這天的行程內，請核對日期再套用。' : '';
        field(key).focus();
      };
      const stored = block.actual[k];
      const value = stored == null ? null : stored + shift;
      field(key).value = value == null ? '' : engine.clockText(value);
      field(key + 'Next').checked = value == null ? key === 'end' && rule.to + shift >= 1440 : value >= 1440;
    }
    function apply(reset) {
      if (JSON.stringify(block.read()) !== snapshot) {
        error.textContent = '另一個分頁已更新，請關閉後重新開啟。';
        return;
      }
      const actual = { ...block.actual };
      for (const [key, k, shift] of [
        ['start', rule.inKey, rule.startOffset],
        ['end', rule.outKey, rule.endOffset],
      ]) {
        const time = field(key).value;
        if (reset || !time) delete actual[k];
        else actual[k] = engine.minutesOf(time) + (field(key + 'Next').checked ? 1440 : 0) - shift;
      }
      if (!reset && !field('start').value && !field('end').value) {
        error.textContent = '請填寫時間，或按「清除此站」。';
        return;
      }
      if (!engine.validateActual(block.rules, actual, block.lead)) {
        error.textContent = '實際時間須按先後排列。跨午夜請勾選次日。';
        return;
      }
      if (!put(block.key, { signature: block.signature, actual })) {
        error.textContent = '本機儲存失敗，請重試。';
        return;
      }
      block.actual = actual;
      block.update();
      dialog.close();
      document.dispatchEvent(new Event('guide-clock'));
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      apply(false);
    };
    form.querySelector('[data-reset]').onclick = () => apply(true);
    dialog.showModal();
  }
  for (const [index, d] of days.entries()) {
    const area = document.querySelector('#d' + (index + 1) + ' .schedule');
    const items = allStops.filter((x) => x.i === index);
    for (const x of items) x.rule = engine.timing(d, x.s, t.zone);
    const timed = items.filter((x) => x.rule),
      rules = timed.map((x) => x.rule);
    const key = 'clock:' + d.id + ':' + d.variant;
    const signature = engine.clockSignature(d, rules);
    const read = () => {
      const data = get(key, null);
      return data?.signature === signature && engine.validateActual(rules, data.actual, d.lead)
        ? data.actual
        : {};
    };
    const block = { key, signature, read, lead: d.lead || 0, actual: read(), index, items, rules, timed, area };
    blocks.push(block);
    if (!timed.length) continue;
    const summary = el('div', null, 'guide-progress js-only');
    const total = el('span');
    const reset = button('重設時間', () => {
      if (!confirm('確定清除此日這個方案的實際時間？')) return;
      if (!put(key, null)) return;
      block.actual = {};
      block.update();
      document.dispatchEvent(new Event('guide-clock'));
    });
    const advice = el('div', null, 'guide-advice js-only');
    let departure;
    if (block.lead) {
      const label = el('label', '離開住宿地 · 原訂 ' + display(rules[0].from - block.lead) + ' ');
      departure = el('input');
      departure.type = 'time';
      departure.setAttribute('aria-label', '實際出發時間');
      const apply = button('套用出發', () => {
        const latest = read();
        if (JSON.stringify(latest) !== JSON.stringify(block.actual)) {
          block.actual = latest;
          block.update();
          toast('時間已由其他頁面更新，請核對後重試。');
          return;
        }
        const actual = { ...latest };
        if (departure.value) actual[0] = engine.minutesOf(departure.value);
        else delete actual[0];
        if (!engine.validateActual(rules, actual, block.lead)) {
          toast('出發時間須早於第一筆實際時間。');
          return;
        }
        if (!put(key, { signature, actual })) return;
        block.actual = actual;
        block.update();
        document.dispatchEvent(new Event('guide-clock'));
      });
      departure.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          apply.click();
        }
      };
      label.append(departure);
      const row = el('div', null, 'guide-departure js-only');
      row.append(label, apply);
      area.querySelector('.events').before(row);
    }
    summary.append(total, reset);
    area.querySelector('.events').before(summary, advice);
    for (const x of timed) {
      const edit = button('記時間', () => open(block, x));
      edit.className = 'guide-edit js-only';
      edit.setAttribute('aria-label', x.s.name + '，記錄實際時間');
      x.row.querySelector('.when').append(edit);
      x.report = el('p', null, 'guide-report js-only');
      x.row.querySelector('h4').after(x.report);
    }
    block.update = () => {
      if (departure) departure.value = block.actual[0] == null ? '' : engine.clockText(block.actual[0]);
      const projections = engine.projectTimes(rules, block.actual, block.lead);
      for (const [i, x] of timed.entries()) {
        const v = projections[i],
          r = x.rule,
          parts = [];
        x.projected = v;
        x.row.toggleAttribute('data-finished', v.leave != null);
        if (v.arrive != null) parts.push('實際開始 ' + display(v.arrive + r.startOffset));
        else if (v.start !== r.from && !x.s.by) parts.push('預估 ' + display(v.start + r.startOffset));
        if (v.leave != null) parts.push('實際結束 ' + display(v.leave + r.endOffset));
        else if (v.end !== r.to && (x.s.end || x.s.flight))
          parts.push('預估結束 ' + display(v.end + r.endOffset));
        if (v.warning) parts.push(v.warning);
        x.report.classList.toggle('late', Boolean(v.warning));
        x.report.textContent = parts.join(' · ');
        x.report.hidden = !parts.length;
      }
      const last = timed.findLast((x) => x.projected.arrive != null || x.projected.leave != null);
      advice.replaceChildren();
      if (last) {
        const { leave, arrive } = last.projected;
        const delay = leave != null ? leave - last.rule.to : arrive - last.rule.from;
        const future = items.slice(last.j + 1).map((x) => ({ ...x.rule, x, tip: x.s.tip }));
        for (const { tip, x } of engine.delayOptions(future, delay)) {
          const link = button('晚 ' + delay + ' 分鐘 · ' + tip + ' →', () => x.row.focus());
          advice.append(link);
        }
      }
      total.textContent =
        '已記錄結束 ' + timed.filter((x) => x.projected.leave != null).length + ' / ' + timed.length + ' 站';
      reset.hidden = Object.keys(block.actual).length === 0;
    };
    block.update();
    window.addEventListener(
      'storage',
      (event) => {
        if (event.key !== null && event.key !== prefix + key) return;
        block.actual = read();
        block.update();
        document.dispatchEvent(new Event('guide-clock'));
      },
      { signal }
    );
  }
  return blocks;
}
