// Draw only the original itinerary. Private changes never enter the illustrated cards.
export function setupAlbum({ t, days, art, engine, selected, signal, el, fullTime, title, toast }) {
  const id = (k) => document.getElementById(k);
  const dialog = id('guide-album'),
    panel = id('album-panel'),
    pick = id('album-select'),
    variants = id('album-variant');
  const save = id('album-save'),
    zoom = id('album-zoom'),
    msg = id('album-status');
  const covers = new Map(t.gallery?.map((g) => [g.key, g]) || []);
  let current = 0,
    plan = selected.plan.id,
    revision = 0,
    ready = null;
  const imgPool = new Map();
  function image(name) {
    if (!name || !Object.hasOwn(art, name)) return null;
    if (!imgPool.has(name)) {
      const img = new Image();
      img.src = art[name];
      imgPool.set(
        name,
        img.decode().then(
          () => img,
          () => null
        )
      );
    }
    return imgPool.get(name);
  }
  async function draw(i, forPlan) {
    const snapshot = engine.schedule(t, forPlan),
      d = snapshot.days[i - 1];
    const key = i ? 'day-' + i + (d.variant === 'regular' ? '' : '-' + d.variant) : 'overview';
    const predefined = covers.get(key);
    if (predefined) {
      const img = await image(predefined.image);
      if (!img) throw Error('圖卡無法解碼');
      const card = img.cloneNode();
      card.alt = predefined.alt;
      return { card, url: art[predefined.image], file: t.id + '-' + predefined.image };
    }
    const canvas = el('canvas'),
      ctx = canvas.getContext('2d');
    const header = d ? d.title : t.title,
      heading = d
        ? 'DAY ' + String(i).padStart(2, '0') + '    ' + d.date
        : t.start + '   /   ' + days.length + ' 天';
    const rows = d
      ? d.stops.map((s) => [fullTime(s), title(s)])
      : snapshot.days.map((v, j) => ['DAY ' + (j + 1) + '   ' + v.date, v.title]);
    const picture = await image(d?.image || t.cover),
      commands = [];
    let y = 244;
    function paragraph(value, size, bold, color, x, width, spacing) {
      const font = bold + ' ' + size + 'px "Microsoft JhengHei","PingFang TC",sans-serif';
      ctx.font = font;
      let part = '';
      for (const char of value) {
        if (ctx.measureText(part + char).width > width && part) {
          commands.push({ x, y, part, font, color });
          y += size * 1.35;
          part = '';
        }
        part += char;
      }
      commands.push({ x, y, part, font, color });
      y += size * 1.35 + spacing;
    }
    paragraph(header, 55, 800, '#123e48', 62, 950, 10);
    paragraph(snapshot.plan.name + ' · 原訂行程', 32, 600, '#47706b', 64, 950, 42);
    const top = y;
    for (const [when, what] of rows) {
      const start = y;
      paragraph(when, 32, 680, '#12685c', 115, 895, 4);
      paragraph(what, 41, 700, '#173a43', 115, 895, 30);
      commands.push({ pin: start + 18 });
    }
    if (y > 15500) throw Error('圖卡過長，可改用列印輸出');
    canvas.width = 1080;
    canvas.height = Math.max(740, Math.ceil(y) + 50);
    ctx.fillStyle = '#faf9f3';
    ctx.fillRect(0, 0, 1080, canvas.height);
    ctx.fillStyle = '#113e47';
    ctx.fillRect(0, 0, 1080, 202);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffda94';
    ctx.font = '750 38px system-ui';
    ctx.fillText(t.code, 64, 42, 660);
    ctx.fillStyle = 'white';
    ctx.font = '700 44px system-ui';
    ctx.fillText(heading, 64, 107, 675);
    if (picture) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(906, 101, 98, 0, Math.PI * 2);
      ctx.clip();
      const w = Math.min(picture.naturalWidth, picture.naturalHeight) * 0.85;
      ctx.drawImage(
        picture,
        (picture.naturalWidth - w) / 2,
        (picture.naturalHeight - w) / 2,
        w,
        w,
        808,
        3,
        196,
        196
      );
      ctx.restore();
    }
    const pins = commands.filter((c) => c.pin);
    ctx.fillStyle = '#c1d6cd';
    ctx.fillRect(72, top + 18, 4, pins.at(-1).pin - top - 18);
    for (const item of commands) {
      if (item.pin) {
        ctx.fillStyle = '#11695f';
        ctx.beginPath();
        ctx.arc(74, item.pin, 14, 0, 2 * Math.PI);
        ctx.fill();
        continue;
      }
      ctx.font = item.font;
      ctx.fillStyle = item.color;
      ctx.fillText(item.part, item.x, item.y);
    }
    const card = el('img');
    card.alt = header + ' · ' + rows.map((r) => r.join(' ')).join('，');
    card.src = canvas.toDataURL('image/png');
    await card.decode();
    return { card, url: card.src, file: t.id + '-' + key + '-' + snapshot.plan.id + '.png' };
  }
  function download(card) {
    const a = el('a');
    a.href = card.url;
    a.download = card.file;
    document.body.append(a);
    a.click();
    a.remove();
  }
  function toggleZoom(on) {
    zoom.setAttribute('aria-pressed', String(on));
    panel.classList.toggle('magnify', on);
    zoom.textContent = on ? '縮小' : '放大';
    panel.scrollTo(0, 0);
  }
  async function display(n) {
    const token = ++revision;
    current = n;
    pick.value = String(n);
    ready = null;
    save.disabled = zoom.disabled = true;
    panel.replaceChildren();
    msg.textContent = '準備圖卡中…';
    toggleZoom(false);
    try {
      const result = await draw(n, plan);
      if (token !== revision || signal.aborted) return;
      ready = result;
      panel.append(result.card);
      save.disabled = zoom.disabled = false;
      msg.textContent = '圖冊只顯示原訂時間，切換圖卡不會變更行程。';
    } catch (e) {
      if (token === revision) msg.textContent = e.message;
    }
  }
  function step(dir) {
    display((current + dir + days.length + 1) % (days.length + 1));
  }
  pick.replaceChildren(
    new Option('總覽', '0'),
    ...days.map((d, i) => new Option('Day ' + (i + 1), String(i + 1)))
  );
  variants.replaceChildren(...(t.plans || []).map((p) => new Option(p.name, p.id)));
  variants.hidden = variants.length < 2;
  for (const b of document.querySelectorAll('[data-album]'))
    b.onclick = () => {
      plan = selected.plan.id;
      variants.value = plan;
      dialog.showModal();
      display(Number(b.dataset.album));
    };
  variants.onchange = () => {
    plan = variants.value;
    display(current);
  };
  pick.onchange = () => display(Number(pick.value));
  id('album-prev').onclick = () => step(-1);
  id('album-next').onclick = () => step(1);
  dialog.onkeydown = (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.tagName === 'SELECT' ||
      panel.classList.contains('magnify')
    )
      return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  dialog.onclose = () => {
    revision++;
    ready = null;
    panel.replaceChildren();
  };
  zoom.onclick = () => toggleZoom(!panel.classList.contains('magnify'));
  save.onclick = () => {
    if (ready) download(ready);
  };
  signal.addEventListener(
    'abort',
    () => {
      revision++;
      panel.replaceChildren();
    },
    { once: true }
  );
  return async (i) => {
    try {
      download(await draw(i + 1, selected.plan.id));
    } catch (e) {
      toast(e.message);
    }
  };
}
