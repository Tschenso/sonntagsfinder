/* Kartenansicht: Leaflet (vendor/leaflet) mit Kartenbildern von OpenStreetMap.
   index.html holt diese Datei erst, nachdem jemand „Karte laden“ gewählt hat. */
(() => {
  const SIGN = {ok: '✓', check: '!', no: '×'};
  const COLOR = {ok: '#22573d', check: '#9a5a10', no: '#9d2f29'};
  const NEAR = 44;   // Bildschirmabstand in Pixeln, unter dem Punkte zusammengefasst werden – sonst trifft der Finger den falschen
  const LONG = 8;    // größere Gruppen erst vergrößern, kleinere gleich als Auswahl zeigen

  /* Legt so lange die beiden nächsten Punkte zusammen, bis alle mindestens `near` Pixel auseinanderliegen. */
  function group(points, near = NEAR) {
    const out = points.map(p => ({x: p.x, y: p.y, items: [p.item]}));
    for (;;) {
      let first = -1, second = -1, gap = near * near;   // Abstände im Quadrat
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
        const dx = out[i].x - out[j].x, dy = out[i].y - out[j].y, d = dx * dx + dy * dy;
        if (d < gap) { gap = d; first = i; second = j; }
      }
      if (first < 0) return out;
      const a = out[first], [b] = out.splice(second, 1), n = a.items.length, m = b.items.length;
      a.x = (a.x * n + b.x * m) / (n + m);
      a.y = (a.y * n + b.y * m) / (n + m);
      a.items.push(...b.items);
    }
  }
  /* Farbring einer Gruppe: Anteile der Ampelfarben. */
  function ring(items) {
    let at = 0;
    return 'conic-gradient(' + ['ok', 'check', 'no'].map(s => {
      const from = at;
      at += items.filter(i => i.state === s).length / items.length * 100;
      return COLOR[s] + ' ' + from.toFixed(1) + '% ' + at.toFixed(1) + '%';
    }).join(',') + ')';
  }

  function create({el, esc, words, say, open}) {
    const L = window.L, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const map = L.map(el, {zoomControl: false, scrollWheelZoom: false, minZoom: 6, maxZoom: 19, zoomAnimation: !calm, fadeAnimation: !calm, markerZoomAnimation: !calm});
    L.control.zoom({zoomInTitle: 'Näher heran', zoomOutTitle: 'Weiter weg'}).addTo(map);
    map.attributionControl.setPrefix('');
    /* Mausrad scrollt die Seite; mit Strg (auch Aufziehen am Trackpad) vergrößert es die Karte. */
    el.addEventListener('wheel', e => map.scrollWheelZoom[e.ctrlKey || e.metaKey ? 'enable' : 'disable'](), true);

    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>'});
    let missing = 0;
    tiles.on('loading', () => { missing = 0; });
    tiles.on('tileerror', () => { missing++; });
    tiles.on('load', () => say(missing ? 'Ein Teil der Kartenbilder ließ sich nicht laden. Die Punkte und die Liste funktionieren trotzdem.' : ''));

    const layer = L.layerGroup().addTo(map);
    let points = [], last = '', pins = [], refocus = '';

    const button = key => pins.find(p => p.keys.includes(key))?.button;
    function focus(key) {
      const b = button(key);
      b?.focus({preventScroll: true});
      return Boolean(b);
    }
    function draw() {
      const zoom = map.getZoom(), view = map.getBounds(), wide = view.pad(.3);
      const held = refocus || (layer.getLayers().length && pins.find(p => p.button === document.activeElement)?.keys[0]);
      refocus = '';
      layer.clearLayers();
      pins = [];
      const groups = group(points.map(item => ({...map.project([item.lat, item.lon], zoom), item}))).sort((a, b) => a.y - b.y || a.x - b.x);
      for (const {x, y, items} of groups) {
        const one = items.length === 1 && items[0], at = one ? L.latLng(one.lat, one.lon) : map.unproject([x, y], zoom);
        if (!wide.contains(at)) continue;
        const count = ['ok', 'check', 'no'].map(s => [items.filter(i => i.state === s).length, words[s]]).filter(([n]) => n).map(([n, w]) => n + ' ' + w).join(', ');
        const name = one ? one.title + ', ' + one.place + ': ' + words[one.state] + (one.exact ? '' : ', Lage ungefähr') : items.length + ' Ziele: ' + count;
        const html = one ? '<i class="mp mp-' + one.state + (one.exact ? '' : ' mp-rough') + '" aria-hidden="true">' + SIGN[one.state] + '</i>'
          : '<i class="mp mp-group" style="--ring:' + ring(items) + '" aria-hidden="true">' + items.length + '</i>';
        const marker = L.marker(at, {keyboard: false, riseOnHover: true, icon: L.divIcon({className: 'mp-pin', iconSize: [44, 44], iconAnchor: [22, 22], html: '<button type="button" aria-label="' + esc(name) + '">' + html + '</button>'})}).addTo(layer);
        const b = marker.getElement().firstElementChild;
        b.tabIndex = view.contains(at) ? 0 : -1;   // Punkte knapp außerhalb nicht anspringen, sonst verrutscht der Ausschnitt
        if (one) marker.bindTooltip(esc(one.title) + (one.exact ? '' : '<br>Lage ungefähr'), {direction: 'top', offset: [0, -14]});
        marker.on('click', e => {
          marker.closeTooltip();
          if (one) open(one.key); else openGroup(items, at, e.originalEvent.detail === 0);
        });
        pins.push({keys: items.map(i => i.key), button: b});
      }
      if (held) focus(held);
    }
    function openGroup(items, at, byKeyboard) {
      const bounds = L.latLngBounds(items.map(i => [i.lat, i.lon])), edge = L.point(60, 60);
      const zoom = Math.min(18, map.getBoundsZoom(bounds, false, edge)), closer = () => { refocus = byKeyboard ? items[0].key : ''; map.setView(bounds.getCenter(), zoom); };
      if (items.length > LONG && zoom > map.getZoom()) { closer(); return; }
      const box = document.createElement('div');
      box.className = 'mp-list';
      box.innerHTML = '<b>' + items.length + ' Ziele an dieser Stelle</b><ul>' + [...items].sort((a, b) => a.title.localeCompare(b.title, 'de')).map(i =>
        '<li><button type="button" data-key="' + esc(i.key) + '"><i class="mp mp-' + i.state + (i.exact ? '' : ' mp-rough') + '" aria-hidden="true">' + SIGN[i.state] + '</i><span>' + esc(i.title) + '<small>' + words[i.state] + (i.exact ? '' : ' · Lage ungefähr') + '</small></span></button></li>').join('') + '</ul>' +
        (zoom > map.getZoom() ? '<button type="button" class="closer">Näher heran</button>' : '');
      box.onclick = e => {
        const b = e.target.closest('button');
        if (b?.dataset.key) open(b.dataset.key); else if (b) { map.closePopup(); closer(); }
      };
      const popup = L.popup({maxWidth: Math.min(320, el.clientWidth - 60), minWidth: Math.min(240, el.clientWidth - 60), maxHeight: Math.max(180, el.clientHeight - 110), offset: [0, -10]}).setLatLng(at).setContent(box).openOn(map);
      const node = popup.getElement();
      node.querySelector('.leaflet-popup-close-button').setAttribute('aria-label', 'Auswahl schließen');
      node.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); map.closePopup(); focus(items[0].key); } });
      box.querySelector('button').focus({preventScroll: true});
    }
    function fit() {
      if (points.length) map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lon])), {padding: [30, 30], maxZoom: 15, animate: false});
      else map.setView([49.8, 9.94], 10, {animate: false});
    }
    /* Neue Auswahl anzeigen. Der Ausschnitt bleibt, solange darin noch ein Ziel liegt. */
    function show(next) {
      const now = JSON.stringify(next), started = Boolean(last);
      map.invalidateSize({animate: false});
      if (now === last) return;
      last = now;
      points = next;
      map.closePopup();
      if (!started) { fit(); map.on('moveend', draw).on('zoomstart', () => map.closePopup()); tiles.addTo(map); draw(); return; }
      if (points.length && !points.some(p => map.getBounds().contains([p.lat, p.lon]))) fit();
      draw();
    }
    return {show, fit, focus, map};
  }
  window.KARTE = {group, create};
})();
