export function routeTools(doc) {
  let leafletReady;
  function loadLeaflet() {
    if (doc.defaultView.L) return Promise.resolve();
    if (!leafletReady) {
      const base = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.';
      const css = doc.createElement('link'),
        js = doc.createElement('script');
      css.rel = 'stylesheet';
      css.href = base + 'css';
      js.src = base + 'js';
      leafletReady = Promise.all(
        [css, js].map(
          (asset) =>
            new Promise((resolve, reject) => {
              asset.onload = resolve;
              asset.onerror = reject;
              doc.head.append(asset);
            })
        )
      ).catch((error) => {
        leafletReady = null;
        throw error;
      });
    }
    return leafletReady;
  }
  // Keep nearby labels readable at the initial zoom without moving the route.
  function positionPins(map, pins) {
    const used = [];
    for (const pin of pins.values()) {
      const origin = map.latLngToLayerPoint(pin.coords);
      let point = origin;
      for (let radius = 0; radius <= 60; radius += 15) {
        const angle = Math.PI / 4;
        const offsets = Array.from({ length: 8 }, (_, i) =>
          L.point(Math.cos(i * angle), Math.sin(i * angle)).multiplyBy(radius)
        );
        const free = offsets
          .map((offset) => origin.add(offset))
          .find((p) => used.every((q) => p.distanceTo(q) >= 37));
        if (free) {
          point = free;
          break;
        }
      }
      used.push(point);
      const label = map.layerPointToLatLng(point);
      pin.marker.setLatLng(label);
      pin.leader.setLatLngs([pin.coords, label]);
    }
  }
  return { loadLeaflet, positionPins };
}

// Offline display uses stored positions. The optional street map is requested on demand.
export function attachMaps({ t, days, el, button, place, signal, loader }) {
  const ns = 'http://www.w3.org/2000/svg';
  for (const [index, day] of days.entries()) {
    const container = document.querySelector('#d' + (index + 1) + ' .places');
    const keys = day.stops.map((s) => s.place).filter((k) => Number.isFinite(t.places[k]?.lat));
    const unique = [...new Set(keys)];
    if (!container || !unique.length) continue;
    const shell = el('div', null, 'guide-route js-only');
    const art = el('div', null, 'route-preview'),
      lines = document.createElementNS(ns, 'svg');
    lines.setAttribute('aria-hidden', 'true');
    art.append(lines);
    const mapArea = el('div', null, 'route-interactive');
    mapArea.hidden = true;
    const north = el('span', '北 ↑', 'compass');
    art.append(north);
    const legend = el('div', null, 'guide-legend');
    const coords = (k) => [t.places[k].lat, t.places[k].lng];
    const pins = unique.map((key, j) => {
      const pl = t.places[key];
      const number = button(String(j + 1), () => place(key));
      number.setAttribute('aria-label', '查看' + pl.name);
      number.title = pl.name;
      art.append(number);
      return { number, coords: coords(key) };
    });
    for (const key of keys) {
      const entry = button(' ' + t.places[key].name, () => place(key));
      entry.prepend(el('b', String(unique.indexOf(key) + 1)));
      legend.append(entry);
    }
    const status = el('p', '方位與順序示意 · 連線僅表示遊覽順序', 'caption');
    status.setAttribute('role', 'status');
    const street = button('連網看街道圖', online);
    street.className = 'guide-btn';
    shell.append(art, mapArea, status, legend, street);
    container.querySelector('h3').after(shell);
    let map = null,
      attempt = 0;
    const redraw = () => {
      if (map && mapArea.clientWidth) {
        map.invalidateSize();
        return;
      }
      const width = art.clientWidth,
        height = art.clientHeight;
      if (!width || !height) return;
      const xs = pins.map((p) => p.coords[1]),
        ys = pins.map((p) => p.coords[0]);
      const mid = (vals) => (Math.min(...vals) + Math.max(...vals)) / 2;
      const ratio = Math.max(0.05, Math.cos((mid(ys) * Math.PI) / 180));
      const scale = Math.min(
        (width - 64) / ((Math.max(...xs) - Math.min(...xs)) * ratio || 0.001),
        (height - 68) / (Math.max(...ys) - Math.min(...ys) || 0.001)
      );
      // Use the rendered pin size so the phone's larger targets stay inside the map.
      const radius = pins[0].number.offsetWidth / 2 + 1;
      const points = [],
        used = [];
      lines.replaceChildren();
      const draw = (type, attrs) => {
        const line = document.createElementNS(ns, type);
        for (const [k, v] of Object.entries(attrs)) line.setAttribute(k, v);
        lines.append(line);
      };
      for (const [i, pin] of pins.entries()) {
        const x = width / 2 + (xs[i] - mid(xs)) * scale * ratio,
          y = height / 2 - (ys[i] - mid(ys)) * scale;
        points.push([x, y]);
        let px = x,
          py = y;
        find: for (let r = 0; r < Math.max(width, height); r += 16)
          for (let a = 0; a < 16; a++) {
            const cx = x + r * Math.cos((a * Math.PI) / 8),
              cy = y + r * Math.sin((a * Math.PI) / 8);
            if (
              cx > radius &&
              cx < width - radius &&
              cy > radius &&
              cy < height - radius &&
              used.every(([u, v]) => Math.hypot(u - cx, v - cy) > radius * 2 + 1)
            ) {
              px = cx;
              py = cy;
              break find;
            }
          }
        if (x !== px || y !== py) draw('line', { x1: x, y1: y, x2: px, y2: py, stroke: 'currentColor' });
        used.push([px, py]);
        pin.number.style.left = px + 'px';
        pin.number.style.top = py + 'px';
      }
      draw('polyline', {
        points: keys.map((k) => points[unique.indexOf(k)].join(',')).join(' '),
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-dasharray': '5 4',
      });
    };
    const watch = new ResizeObserver(redraw);
    watch.observe(shell);
    watch.observe(art);
    function closeMap() {
      ++attempt;
      if (map) {
        map.remove();
        map = null;
      }
      mapArea.hidden = true;
      art.hidden = false;
      street.textContent = '連網看街道圖';
      street.disabled = false;
    }
    signal.addEventListener(
      'abort',
      () => {
        watch.disconnect();
        closeMap();
      },
      { once: true }
    );
    function offline() {
      closeMap();
      street.disabled = true;
      status.textContent = '目前離線，已保留位置圖。點站名可開啟地名卡。';
    }
    addEventListener('offline', offline, { signal });
    addEventListener('online', () => {
      street.disabled = false;
      status.textContent = '已恢復連線，可以開啟街道圖。';
    }, { signal });
    if (!navigator.onLine) offline();
    async function online() {
      if (!navigator.onLine) return offline();
      if (map) {
        closeMap();
        status.textContent = '方位與順序示意 · 連線僅表示遊覽順序';
        return;
      }
      const token = ++attempt;
      const timeout = setTimeout(() => fail(), 8000);
      function fail() {
        if (token !== attempt) return;
        clearTimeout(timeout);
        closeMap();
        status.textContent = '街道圖暫時無法使用，已保留離線位置圖。';
      }
      street.textContent = '載入中…';
      street.disabled = true;
      try {
        await loader.loadLeaflet();
        if (token !== attempt || signal.aborted) return;
        mapArea.hidden = false;
        art.hidden = true;
        map = L.map(mapArea, { scrollWheelZoom: false, attributionControl: true });
        let ready = false;
        const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 18,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        });
        tiles.on('tileload', () => {
          ready = true;
          clearTimeout(timeout);
        });
        tiles.on('load', () => {
          if (!ready) fail();
        });
        tiles.addTo(map);
        const route = keys.map(coords);
        L.polyline(route, { color: '#116a63', weight: 3, dashArray: '6 6' }).addTo(map);
        map.fitBounds(route, { padding: [36, 36], maxZoom: 15 });
        const pins = new Map();
        for (const [i, k] of unique.entries()) {
          const marker = L.marker(coords(k), {
            title: t.places[k].name,
            icon: L.divIcon({ className: 'guide-pin', html: String(i + 1), iconSize: [34, 34] }),
          }).addTo(map);
          marker.on('click', () => place(k));
          pins.set(k, { coords: coords(k), marker, leader: L.polyline([], { color: '#17635a' }).addTo(map) });
        }
        const adjust = () => {
          if (map) loader.positionPins(map, pins);
        };
        adjust();
        map.on('zoomend', adjust);
        street.disabled = false;
        street.textContent = '回離線位置圖';
        status.textContent = '連線為遊覽順序，實際路線請開啟導航。';
      } catch {
        fail();
      }
    }
  }
}
