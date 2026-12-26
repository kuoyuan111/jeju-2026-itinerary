// Take an inert snapshot before mounting the controls. Live form values, private storage,
// map tiles, status messages and extensions to the active view never become share data.
export function captureGuide() {
  const doc = document.implementation.createHTMLDocument('');
  const root = doc.importNode(document.documentElement, true);
  root
    .querySelectorAll(
      'link[rel="manifest"],link[rel="icon"],link[rel="apple-touch-icon"],.travel-nav,.travel-switch,#travel-picker+script,#travel-picker,.tail a[href="../index.html"]'
    )
    .forEach((n) => n.remove());
  const body = root.querySelector('body');
  body.dataset.shared = '1';
  return function exportFor(route) {
    // In the illustrated edition the parser receives the album after the runtime.
    const album = document.getElementById('poster-files');
    if (album && !root.querySelector('#poster-files')) body.append(doc.importNode(album, true));
    body.dataset.open = route;
    return '<!doctype html>\n' + root.outerHTML;
  };
}

export function shareOptions({ t, active, days, dayLines, copy, el, button, saveFile, sharePage, suffix }) {
  const dialog = document.getElementById('guide-share'),
    panel = document.getElementById('guide-links');
  const status = document.getElementById('guide-share-status');
  const slug = active + suffix;
  const remote = location.protocol === 'https:' && !document.body.dataset.shared;
  const url = remote ? location.origin + location.pathname + '#' + slug : '';
  const index = /^d\d+$/.test(active) ? Number(active.slice(1)) - 1 : -1;
  const selected = index >= 0 ? [dayLines(index)] : days.map((_, i) => dayLines(i));
  const text = selected.map((lines) => lines.join('\n')).join('\n\n');
  status.textContent = '';
  panel.replaceChildren();
  function add(name, id, run) {
    const b = button(name, run);
    b.className = 'guide-btn';
    b.id = id;
    panel.append(b);
  }
  if (url) {
    add('複製這頁網址', 'share-url', () => copy(url, status));
    if (navigator.share)
      add('用手機分享', 'share-mobile', async () => {
        try {
          await navigator.share({ title: t.title, url });
        } catch (error) {
          if (error.name !== 'AbortError') status.textContent = '請改用複製網址。';
        }
      });
  }
  add(index < 0 ? '複製全程文字' : '複製當日文字', 'share-text', () =>
    copy(text + (url ? '\n' + url : ''), status)
  );
  add('下載分享版 HTML', 'share-file', () => {
    const blob = new Blob([sharePage(slug)], { type: 'text/html;charset=utf-8' });
    saveFile(blob, t.id + '.html');
  });
  if (!url) panel.append(el('small', '本機檔案可直接下載分享版，再傳給旅伴。'));
  dialog.showModal();
}
