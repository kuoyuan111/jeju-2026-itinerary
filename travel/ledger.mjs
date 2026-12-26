export function attachLedger({ t, days, signal, prefix, get, put, engine, fmt, el, button, saveFile, toast }) {
  const id = (k) => document.getElementById(k);
  const dayPicker = id('expense-day'),
    filter = id('expense-filter'),
    note = id('expense-item'),
    amount = id('amount');
  const start = id('wallet-start'),
    limit = id('spending-limit'),
    rate = id('rate'),
    calc = id('convert-value');
  const base = id('convert-base'),
    secondary = id('secondary-rate');
  const exchange = () =>
    calc.value === ''
      ? {}
      : engine.convert(
          t,
          Number(calc.value),
          base.value,
          rate.validity.valid ? rate.value : null,
          secondary?.validity.valid ? secondary.value : null
        );
  const add = id('add-expense'),
    submit = add.querySelector('button[type=submit]'),
    cancel = id('cancel-expense');
  const estimates = days.map((d) => engine.estimate(t, d));
  const load = () => {
    const data = get('ledger', []);
    return Array.isArray(data) ? data.filter((x) => engine.validExpense(x, days)) : [];
  };
  const sum = (rows) => rows.reduce((sum, x) => sum + Math.round(x.amount * 100), 0) / 100;
  const asMoney = (n) => t.currency + ' ' + fmt.format(n);
  const asRange = (pair) => [...new Set(pair.map((n) => fmt.format(n)))].join('–');
  let expenses = load(),
    previous = null,
    edit = null;
  rate.value = t.currency === t.homeCurrency ? '1' : get('rate', t.referenceRate || '');
  rate.readOnly = t.currency === t.homeCurrency;
  if (secondary) secondary.value = get('secondary-rate', t.secondaryRate || '');
  start.value = get('wallet', '');
  for (const [i, d] of days.entries()) filter.add(new Option('D' + (i + 1) + ' · ' + d.date, d.id));
  const split = billSplit(id('budget-total'), engine, t.currency);
  const search = receiptFilter(id('method-total'), draw);
  const scoped = () => expenses.filter((x) => !filter.value || x.day === filter.value);
  const selected = () => scoped().filter(search.matches);
  const today = days.find((d) => d.date === engine.localTime(t.zone).iso);
  if (today) dayPicker.value = today.id;
  function draw() {
    const all = scoped();
    const rows = all.filter(search.matches);
    search.update(rows.length, all.length);
    const scopeTotal = sum(all),
      total = sum(rows),
      paid = (method) => sum(rows.filter((x) => x.pay === method));
    split(total);
    const f = rate.validity.valid ? Number(rate.value) : 0;
    const converted = (n) => (Number.isFinite(f * n) && f > 0 ? t.homeCurrency + ' ' + fmt.format(f * n) : '');
    const rates = Object.entries(exchange()).filter(
      ([code]) => code !== base.value || base.options.length === 1
    );
    id('converted').textContent = calc.value
      ? rates.map(([code, n]) => code + ' ' + fmt.format(n)).join(' · ') || '請填寫有效的金額與匯率'
      : '';
    id('ledger-total').textContent = asMoney(total) + (converted(total) ? ' · 約 ' + converted(total) : '');
    id('method-total').textContent = '現金 ' + fmt.format(paid('現金')) + ' · 刷卡 ' + fmt.format(paid('刷卡'));
    id('wallet-total').textContent =
      start.value && +start.value >= 0
        ? '全程現金剩餘 ' + asMoney(+start.value - sum(expenses.filter((x) => x.pay === '現金')))
        : '';
    const chosen = estimates.filter((x, i) => !filter.value || days[i].id === filter.value);
    const parts = chosen.map((x, j) => {
      const manual = get('limit:' + (filter.value || days[j].id), null);
      return manual != null && manual !== '' ? [+manual, +manual] : x.items.length ? x.total : null;
    });
    const budget = engine.sumRanges(parts.filter(Boolean));
    id('budget-total').textContent = parts.some(Boolean)
      ? (search.active() ? '依所選日期全部支出計算 · ' : '') + '預算 ' +
        t.currency +
        ' ' +
        asRange(budget) +
        (parts.every(Boolean)
          ? (scopeTotal > budget[1] ? ' · 超過 ' : ' · 尚餘 ') + fmt.format(Math.abs(scopeTotal - budget[1]))
          : ' · 部分日期未列預算')
      : '未列預算，可按日設定。';
    for (const [i, cost] of estimates.entries()) {
      const box = id('d' + (i + 1)).querySelector('.day-budget');
      const custom = get('limit:' + days[i].id, '');
      box.hidden = !cost.items.length && custom === '';
      const list = box.querySelector('div');
      list.replaceChildren();
      for (const [name, pair] of cost.items) list.append(el('p', name + ' · ' + asRange(pair)));
      if (cost.items.length)
        list.append(
          el(
            'strong',
            t.currency +
              ' ' +
              asRange(cost.total) +
              (f > 0 ? ' · 約 ' + t.homeCurrency + ' ' + asRange(cost.total.map((n) => f * n)) : '')
          )
        );
      if (custom !== '') list.append(el('p', '自訂預算 ' + asMoney(+custom), 'js-only'));
    }
    id('undo').hidden = previous === null;
    id('expense-csv').disabled = !rows.length;
    id('clear-filtered').disabled = !rows.length;
    id('ledger').replaceChildren(
      ...rows.map((x) => {
        const li = el('li'),
          info = el('div'),
          day = days.find((d) => d.id === x.day),
          actions = el('div');
        info.append(el('small', day.date + ' · ' + x.pay), el('p', x.item + '　' + fmt.format(x.amount)));
        actions.append(
          button('刪除', () => change(expenses.filter((e) => e !== x))),
          button('修改', () => {
            edit = x;
            dayPicker.value = x.day;
            id('pay').value = x.pay;
            note.value = x.item;
            amount.value = x.amount;
            submit.textContent = '更新這筆花費';
            cancel.hidden = false;
            note.focus();
          })
        );
        li.append(info, actions);
        return li;
      })
    );
  }
  function stopEditing() {
    edit = null;
    submit.textContent = '儲存這筆花費';
    cancel.hidden = true;
    amount.value = '';
    note.value = '';
  }
  function change(next, deleted = true) {
    if (JSON.stringify(load()) !== JSON.stringify(expenses)) {
      expenses = load();
      previous = null;
      stopEditing();
      draw();
      toast('其他分頁已更新，請核對再儲存。');
      return;
    }
    if (!put('ledger', next)) return;
    previous = deleted ? expenses : null;
    expenses = next;
    stopEditing();
    draw();
  }
  function selectDay(day) {
    if (edit || note.value || amount.value) {
      toast('已保留未送出的帳目與日期，請先完成或取消。');
      return;
    }
    search.reset();
    dayPicker.value = day;
    filter.value = day;
    refreshLimit();
  }
  function refreshLimit() {
    limit.parentElement.hidden = !filter.value;
    limit.value = get('limit:' + filter.value, '');
    draw();
  }
  filter.onchange = () => {
    if (!edit && !note.value && !amount.value && filter.value) dayPicker.value = filter.value;
    refreshLimit();
  };
  for (const field of [rate, limit, start])
    field.oninput = () => {
      if (!field.value || field.validity.valid)
        put(field === rate ? 'rate' : field === start ? 'wallet' : 'limit:' + filter.value, field.value);
      draw();
    };
  if (secondary)
    secondary.oninput = () => {
      if (!secondary.value || secondary.validity.valid) put('secondary-rate', secondary.value);
      draw();
    };
  base.onchange = draw;
  calc.oninput = draw;
  id('use-amount').onclick = () => {
    if (edit || amount.value) return toast('已有未儲存的金額，請先完成或清空。');
    const value = exchange()[t.currency];
    if (value >= 0.005 && value <= 9999999999) {
      amount.value = value.toFixed(2);
      note.focus();
    } else toast('請先填寫有效的正數金額');
  };
  cancel.onclick = stopEditing;
  add.onsubmit = (event) => {
    event.preventDefault();
    const next = {
      item: note.value.trim(),
      amount: Number(amount.value),
      day: dayPicker.value,
      pay: id('pay').value,
    };
    if (!engine.validExpense(next, days)) {
      toast('請填寫項目和正數金額');
      return;
    }
    if (filter.value) filter.value = next.day;
    if (!search.matches(next)) search.reset();
    change(edit ? expenses.map((x) => (x === edit ? next : x)) : [...expenses, next], false);
    refreshLimit();
  };
  id('clear-filtered').onclick = () => {
    const remove = new Set(selected());
    const scope = filter.selectedOptions[0].textContent + (search.active() ? ' · 篩選後' : '');
    if (remove.size && confirm('確定清除「' + scope + '」列出的 ' + remove.size + ' 筆花費？')) {
      change(expenses.filter((x) => !remove.has(x)));
    }
  };
  id('undo').onclick = () => {
    if (previous) change(previous, false);
  };
  id('expense-csv').onclick = () => {
    const rows = [['日期', '項目', '付款方式', t.currency, t.homeCurrency + ' 估算', '匯率']];
    for (const x of selected())
      rows.push([
        days.find((d) => d.id === x.day).date,
        x.item,
        x.pay,
        x.amount.toFixed(2),
        +rate.value > 0 ? (x.amount * +rate.value).toFixed(2) : '',
        +rate.value > 0 ? rate.value : '',
      ]);
    saveFile(
      new Blob([engine.csv(rows)], { type: 'text/csv;charset=utf-8' }),
      t.id + '-expenses-' + (filter.value || 'all') + '.csv'
    );
  };
  id('private-recap').onclick = () => {
    const review = [t.title + ' · 個人旅程回顧'];
    days.forEach((d, i) => {
      const entries = expenses.filter((x) => x.day === d.id),
        done = id('d' + (i + 1)).querySelectorAll('[data-finished]').length;
      review.push(
        '',
        d.date + ' ' + d.title,
        '已記錄結束 ' + done + ' 站 · ' + (entries.length ? asMoney(sum(entries)) : '未記帳'),
        get('note:' + d.id, '')
      );
    });
    saveFile(
      new Blob(['\ufeff' + review.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
      t.id + '-private.txt'
    );
  };
  window.addEventListener(
    'storage',
    (event) => {
      if (event.key && event.key !== prefix + 'ledger') return;
      if (edit) {
        toast('另一分頁有修改，請確認明細後重新選取。');
        stopEditing();
      }
      expenses = load();
      previous = null;
      draw();
    },
    { signal }
  );
  refreshLimit();
  return { selectDay };
}
