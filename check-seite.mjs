/* Prüft Ampel, Gruppenrechnung, Öffnungstage, Hinweis zum Datenstand, Maskierung, Links, Zurück-Taste, Fotos
   und Karte aus index.html ohne Browser und ohne Netz. Aufruf: node check-seite.mjs */
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {feldFehler} from './check-felder.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('index.html');
const script = html => html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));

async function open({today = '2026-12-22', hash = '', activities = JSON.parse(read('catalog.json')).activities, online = false, stored = null, share, clipboard} = {}) {
  const els = {}, listeners = {}, loaded = [];
  const element = id => els[id] ??= {
    id, value: {rad: '120', bp: '10', bg: '120', gs: '8', sort: 'fit'}[id] ?? '', checked: false, hidden: false, textContent: '',
    tagName: 'INPUT', type: 'text', dataset: {}, classList: {contains: () => false, toggle() {}}, on: {},
    addEventListener(n, f) { this.on[n] = f }, attrs: {}, setAttribute(n, v) { this.attrs[n] = v }, getAttribute: () => null, querySelectorAll: () => [],
    querySelector: () => ({select() {}}), contains: () => false, open: false, showModal() { this.open = true },
    replaceChildren(...n) { this.textContent = n.map(x => x.textContent ?? x).join('') }, focus() {},
    close() { if (this.open) { this.open = false; this.onclose?.() } }
  };
  const location = {hash, pathname: '/', search: '', origin: 'https://seite.test', reload() {}};
  /* Verlauf wie im Browser: Ein Eintrag je pushState oder Adressänderung, Zurück meldet popstate. */
  const entries = [{state: null, hash}];
  let at = 0;
  const go = step => { if (!entries[at + step]) return; at += step; location.hash = entries[at].hash; listeners.popstate?.() };
  const write = (state, url) => { location.hash = url.startsWith('#') ? url : ''; entries[at] = {state, hash: location.hash} };
  const history = {get state() { return entries[at].state }, get length() { return entries.length }, back: () => go(-1), forward: () => go(1),
    replaceState: (state, _, url) => write(state, url), pushState(state, _, url) { entries.length = ++at; write(state, url) }};
  /* Jemand fügt einen Link in die offene Seite ein. */
  const paste = h => { entries.length = ++at; location.hash = h; entries[at] = {state: null, hash: h}; listeners.popstate?.(); listeners.hashchange?.() };
  const Fixed = class extends Date { constructor(...a) { super(...(a.length ? a : [today + 'T12:00:00+01:00'])) } };
  const context = vm.createContext({
    document: {getElementById: element, createElement: tag => ({tag, textContent: ''}), querySelectorAll: () => [], querySelector: () => ({}), addEventListener() {}, documentElement: element('html'),
      title: 'Main mal raus!', body: {}, activeElement: null, head: {append(el) { loaded.push(el.src || el.href); setImmediate(() => el.onerror()) }}},
    window: online ? {} : {EMBEDDED_CATALOG: {catalog_version: '2026-12-13.1', activities}, EMBEDDED_EVENTS: {events: []}},
    fetch: async file => ({ok: true, json: async () => file.includes('events') ? {events: []} : {catalog_version: '2026-12-13.1', activities}}),
    navigator: {share, clipboard: {writeText: clipboard ?? (async () => { throw Error('gesperrt') })}},
    history, location,
    localStorage: {getItem: name => name === 'sf-state' ? stored : null, setItem() {}, removeItem() {}}, matchMedia: () => ({matches: false}),
    addEventListener: (n, f) => { listeners[n] = f }, URL, URLSearchParams, Date: Fixed, Intl, console
  });
  vm.runInContext(script(page), context);
  for (let i = 0; i < 5; i++) await new Promise(done => setImmediate(done));
  assert.equal(els.loaderr?.hidden ?? true, true, 'Seite meldet einen Ladefehler');
  return {els, location, listeners, history, paste, loaded, run: code => vm.runInContext(code, context)};
}
const base = {seed_key: 'x', title: 'Probe', summary: '', activity_type: 'Museum', locality: 'Ort', distance_from_wuerzburg_km: 1.5,
  cost_status: 'known', cost_per_person_cents: 500, environment: 'indoor', duration_min: 60, duration_max: 90, sunday_status: 'confirmed',
  sunday_text: '', next_review_on: '2027-03-01', source_checked_on: '2026-12-01', tags: [], pre_departure_checks: [],
  sources: [{url: 'https://example.org', publisher: 'Quelle', status: 'official'}]};

test('Ampel: nur ein bestätigter Sonntag wird grün, jede Abstufung nennt einen Grund', async () => {
  const {run} = await open();
  for (const [status, state] of [['confirmed', 'ok'], ['closed', 'no'], ['derived', 'check'], ['seasonal', 'check'], ['unknown', 'check'], [undefined, 'check'], ['tippfehler', 'check']]) {
    const ev = run(`evaluate(mapEntry(${JSON.stringify({...base, sunday_status: status})}), readFilters())`);
    assert.equal(ev.state, state, String(status));
    assert.ok(ev.reasons.length > 0, 'Grund fehlt: ' + status);
  }
});

test('Gruppenrechnung: Tarifschwelle, große Gruppe und Budgetgrenze', async () => {
  const {run, els} = await open();
  const total = size => { els.gs.value = String(size); return run(`groupCost(mapEntry(${JSON.stringify({...base, group_min_people: 20, group_per_person_cents: 300})}), readFilters().gs)`).replace(/\s/g, ' ') };
  assert.equal(total(8), '40,00 € gesamt');
  assert.equal(total(19), '95,00 € gesamt');
  assert.equal(total(20), '60,00 € gesamt');
  assert.equal(total(75), '225,00 € gesamt');
  els.gs.value = '9999'; els.bp.value = '';
  els.gs.on.change();
  assert.deepEqual([els.gs.value, els.bp.value].map(Number), [500, 0], 'Feld zeigt eine andere Zahl als gerechnet wird');
});

test('Datenstand: Hinweis bei altem Pflegelauf oder vielen fälligen Zielen', async () => {
  const fresh = [base, {...base, seed_key: 'y'}];
  assert.equal((await open({activities: fresh})).els.staleNote?.textContent ?? '', '');
  assert.match((await open({activities: fresh, today: '2027-01-31'})).els.staleNote.textContent, /49 Tage alt.*13\.12\.2026/);
  assert.match((await open({activities: [base, {...base, seed_key: 'y', next_review_on: '2026-12-22'}]})).els.staleNote.textContent, /1 von 2 Zielen/);
});

test('Katalogtexte werden nie als HTML oder Skriptlink ausgegeben', async () => {
  const bad = `"><img src=x onerror=1>'`;
  const entry = {...base, title: bad, locality: bad, summary: bad, tags: [bad], environment: bad, sunday_status: bad, duration_min: bad, duration_max: bad,
    distance_from_wuerzburg_km: bad, pre_departure_checks: [bad], booking_url: 'javascript:alert(1)', sources: [{url: 'javascript:alert(1)', publisher: bad, status: bad}]};
  const {run, els} = await open({activities: [entry]});
  const html = run('detailCard(DATA[0], evaluate(DATA[0], readFilters()))') + els.grid.innerHTML;
  assert.doesNotMatch(html, /<img src=x|javascript:|undefined/);
  const loose = await open({activities: [{...base, tags: 'kein Feld', pre_departure_checks: null, sources: null}]});
  assert.equal(loose.els.count.textContent, 1);
});

test('Geteilter Link wirkt auch in der bereits offenen Seite', async () => {
  const {els, location, listeners} = await open({hash: '#q=wald&gs=30&free=1'});
  assert.deepEqual([els.q.value, els.gs.value, els.free.checked], ['wald', '30', true]);
  location.hash = '#gs=20'; listeners.hashchange();
  assert.deepEqual([els.q.value, els.gs.value, els.free.checked, location.hash], ['', '20', false, '#gs=20']);
  location.hash = '#results'; listeners.hashchange();
  assert.equal(els.gs.value, '20', 'Sprunglink darf Filter nicht verwerfen');
});

test('Winterhinweis: Außenziele von Dezember bis März nie ohne Warnung grün, ab April wieder frei', async () => {
  const state = async (today, extra) => (await open({today})).run(`evaluate(mapEntry(${JSON.stringify({...base, next_review_on: '2027-12-31', environment: 'outdoor', activity_type: 'Schlucht und Wanderung', ...extra})}), readFilters())`);
  for (const [today, winter] of [['2026-11-30', false], ['2026-12-01', true], ['2026-12-23', true], ['2027-03-31', true], ['2027-04-01', false], ['2027-04-15', false]]) {
    const ev = await state(today);
    assert.equal(ev.state, winter ? 'check' : 'ok', today);
    assert.equal(ev.reasons.some(r => /Eis, Schnee oder Sperrungen möglich/.test(r)), winter, today);
  }
  assert.equal((await state('2026-12-23', {environment: 'indoor'})).state, 'ok');
  assert.equal((await state('2026-12-23', {activity_type: 'Park und Spaziergang'})).state, 'ok');
  assert.equal((await state('2026-12-23', {sunday_status: 'closed'})).state, 'no', 'Der Hinweis darf keine Schließung überdecken');
});

test('Winterhinweis trifft im Katalog Wege in Wald, Berg und Weinberg, nicht Parks und Altstädte', async () => {
  const {run} = await open({today: '2026-12-23'});
  const hits = JSON.parse(run('JSON.stringify(DATA.filter(winterRisk).map(it => it.k))'));
  for (const key of ['gramschatzer-pfade', 'steinbachtal-runde', 'wasserkuppe', 'kreuzberg-rhoen', 'mainschleife-volkach', 'baumwipfelpfad-steigerwald', 'randersacker-terroir-f'])
    assert.ok(hits.includes(key), key + ' fehlt');
  for (const key of ['hofgarten-residenz', 'lgs-park-hubland', 'bamberg-altstadt', 'wildpark-klaushof', 'eisbahn-wuerzburg', 'nautiland'])
    assert.ok(!hits.includes(key), key + ' gehört nicht dazu');
  assert.deepEqual(JSON.parse(run('JSON.stringify(DATA.filter(it => winterRisk(it) && evaluate(it, readFilters()).state === "ok").map(it => it.k))')), []);
});

test('Entfernungen stehen mit Komma', async () => {
  const {els} = await open({activities: [base]});
  assert.match(els.grid.innerHTML, /1,5 km/);
});

test('Offline-Ausgabe enthält die aktuelle Seite', () => {
  for (const [source, target] of [['index.html', 'sonntagsfinder-offline.html'], ['vorlagen.html', 'sonntagsfinder-vorlagen-offline.html']])
    assert.ok(read(target).includes(script(read(source))), target + ' neu erzeugen (make-offline.ps1)');
  assert.ok(read('sonntagsfinder-offline.html').includes(read('planer.css').split('\n').find(l => l.startsWith('.panel{'))), 'Gestaltung der Offline-Ausgabe ist veraltet');
});

/* ---------- Links, Zurück-Taste, Teilen ---------- */
const three = ['a', 'b', 'c'].map(k => ({...base, seed_key: k, title: 'Ziel ' + k}));
const show = (page, key) => page.run(`openPlace(DATA.find(p => p.k === ${JSON.stringify(key)}))`);

test('Zurück schließt nur die Details, Filter und Liste bleiben', async () => {
  const p = await open({activities: three, hash: '#gs=20'});
  p.run('limit = 24'); const list = p.els.grid.innerHTML, before = p.history.length;
  show(p, 'b');
  assert.deepEqual([p.els.detail.open, p.location.hash, p.history.length], [true, '#gs=20&ziel=b', before + 1]);
  p.history.back();
  assert.deepEqual([p.els.detail.open, p.location.hash, p.els.gs.value, p.els.grid.innerHTML, p.run('limit')], [false, '#gs=20', '20', list, 24]);
  p.history.forward();
  assert.deepEqual([p.els.detail.open, p.location.hash], [true, '#gs=20&ziel=b'], 'Vor öffnet das Ziel wieder');
  p.els.detail.close();   // Knopf und Escape
  assert.deepEqual([p.location.hash, p.history.length], ['#gs=20', before + 1], 'Schließen geht denselben Eintrag zurück');
  show(p, 'a'); p.els.gs.value = '33'; p.run('apply(true)');
  assert.equal(p.location.hash, '#gs=33&ziel=a', 'Änderung in den Details behält das Ziel in der Adresse');
  p.history.back();
  assert.deepEqual([p.els.gs.value, p.location.hash], ['33', '#gs=33']);
});

test('Link mit Ziel öffnet genau dieses Ziel, Zurück führt zur Liste', async () => {
  const p = await open({activities: three, hash: '#ziel=c', stored: 'gs=15'});
  assert.match(p.els.inside.innerHTML + p.els.facts.innerHTML, /Ziel c/);
  assert.deepEqual([p.els.detail.open, p.els.gs.value], [true, '15'], 'Ein reiner Ziellink lässt eigene Einstellungen stehen');
  p.history.back();
  assert.deepEqual([p.els.detail.open, p.location.hash], [false, '#gs=15']);
  const q = await open({activities: three, hash: '#gs=30&bus=1&ziel=a', stored: 'gs=15'});
  assert.deepEqual([q.els.detail.open, q.els.gs.value, q.els.bus.attrs['aria-pressed']], [true, '30', 'true'], 'Filter im Link gelten weiter');
  q.paste('#gs=12&ziel=b');
  assert.deepEqual([q.els.detail.open, q.els.gs.value, q.location.hash], [true, '12', '#gs=12&ziel=b'], 'eingefügter Link in der offenen Seite');
});

test('Unbekanntes Ziel im Link: Hinweis, Seite bleibt nutzbar', async () => {
  for (const key of ['gibt-es-nicht', '%22%3E%3Cimg%20src%3Dx%3E', '']) {
    const p = await open({activities: three, hash: '#gs=20&ziel=' + key});
    assert.deepEqual([p.els.detail?.open ?? false, p.els.count.textContent, p.els.gs.value], [false, 3, '20'], key);
    if (key) { assert.equal(p.els.linkNote.hidden, false); assert.match(p.els.linkNote.textContent, /gibt es hier nicht/); assert.doesNotMatch(p.els.linkNote.textContent, /img|gibt-es-nicht/); }
    show(p, 'a');
    assert.deepEqual([p.els.detail.open, p.els.linkNote.hidden], [true, true]);
  }
});

test('Teilen: nur das Ziel im Link; Systemdialog, sonst Zwischenablage, sonst Feld zum Kopieren', async () => {
  const sent = [], copied = [];
  const p = await open({activities: three, online: true, hash: '#gs=44&bg=900', share: async d => { sent.push(d) }});
  show(p, 'b'); await p.els.share.onclick();
  assert.deepEqual(sent.map(d => d.url), ['https://seite.test/#ziel=b']);
  const q = await open({activities: three, online: true, clipboard: async t => { copied.push(t) }});
  show(q, 'b'); await q.els.share.onclick();
  assert.deepEqual(copied, ['https://seite.test/#ziel=b']); assert.match(q.els.shareNote.textContent, /kopiert/);
  const r = await open({activities: three}); show(r, 'b'); await r.els.share.onclick();
  assert.match(r.els.shareNote.innerHTML, /readonly value="https:\/\/tschenso\.github\.io\/sonntagsfinder\/#ziel=b"/, 'Offline-Ausgabe verweist auf die öffentliche Seite');
});

/* ---------- Heute und Wochenende ---------- */
const days = (seed_key, open_days, more = {}) => ({...base, seed_key, title: 'Ziel ' + seed_key, open_days, ...more});

test('Heute und Wochenende: Unklares nie als offen, Geschlossenes ausgeblendet', async () => {
  // 2026-12-22 ist ein Dienstag
  const list = [days('taeglich', [1, 2, 3, 4, 5, 6, 7]), days('sonntag', [7]), days('pause', []), days('unklar', null), days('fehlt', undefined),
    days('abgelaufen', [1, 2, 3, 4, 5, 6, 7], {open_days_until: '2026-12-21'}), days('zu', [2, 7], {closed_dates: ['2026-12-22']}), days('kaputt', ['2', 9]), days('samstag', [6])];
  const p = await open({activities: list});
  p.els.today.onclick();
  const order = () => [...p.els.grid.innerHTML.matchAll(/<h3><button data-show="(\w+)"/g)].map(m => m[1]);
  assert.equal(p.els.count.textContent, 1); assert.equal(order()[0], 'taeglich');
  assert.deepEqual(order().slice(1).sort(), ['abgelaufen', 'fehlt', 'kaputt', 'unklar']);
  assert.ok(p.els.grid.innerHTML.indexOf('Öffnung heute unklar (4)') < p.els.grid.innerHTML.indexOf('data-show="unklar"'), 'Zwischenüberschrift steht vor den unklaren');
  assert.match(p.els.dayNote.textContent, /Dienstag, 22\.12\.2026: 1 offen, 4 mit unklarer Öffnung \(am Ende\), 4 geschlossen/);
  assert.equal(p.location.hash, '#wann=heute');
  p.els.weekend.onclick();
  assert.equal(p.els.count.textContent, 4); assert.match(p.els.dayNote.textContent, /Samstag, 26\.12\.2026 und Sonntag, 27\.12\.2026/);
  assert.match(p.els.grid.innerHTML, /Samstag: offen, Sonntag: geschlossen/);
  assert.deepEqual([p.els.today.attrs['aria-pressed'], p.els.weekend.attrs['aria-pressed'], p.location.hash], ['false', 'true', '#wann=wochenende']);
  p.els.weekend.onclick();
  assert.deepEqual([p.els.count.textContent, p.location.hash, p.els.dayNote.hidden], [9, '', true]);
  assert.equal((await open({activities: list, hash: '#wann=quatsch'})).els.count.textContent, 9);
});

test('Wochenende: am Sonntag zählt nur noch der Sonntag; Ampel folgt dem gewählten Tag', async () => {
  const p = await open({today: '2026-12-27', activities: [days('sa', [6]), days('so', [7])], hash: '#wann=wochenende'});
  assert.equal(p.els.count.textContent, 1); assert.match(p.els.dayNote.textContent, /^Sonntag, 27\.12\.2026:/);
  const rate = async (hash, a) => { const q = await open({activities: [a], hash}); return q.run('evaluate(DATA[0], readFilters())') };
  assert.equal((await rate('#wann=heute', days('x', [2], {sunday_status: 'closed'}))).state, 'ok', 'sonntags zu, heute offen');
  const unsure = await rate('#wann=heute', days('x', null));
  assert.equal(unsure.state, 'check'); assert.match(unsure.reasons.join(), /Öffnung heute nicht belegt/);
  const pause = await rate('', days('x', []));
  assert.equal(pause.state, 'no'); assert.match(pause.reasons.join(), /Derzeit Pause/);
});

test('Einzelne Tage: closed_dates vor open_dates vor open_days, auch in der Sonntagsampel', async () => {
  const sunday = '2026-12-27', rate = async a => { const p = await open({activities: [a]}); return [p.run('evaluate(DATA[0], readFilters())'), p] };
  const [shut, p] = await rate(days('x', [1, 2, 3, 4, 5, 6, 7], {closed_dates: [sunday]}));
  assert.equal(shut.state, 'no'); assert.match(shut.reasons.join(), /Am Sonntag, 27\.12\.2026, geschlossen/); assert.match(p.els.grid.innerHTML, /27\.12\.2026, geschlossen/);
  assert.equal((await rate(days('x', null, {closed_dates: [sunday]})))[0].state, 'no', 'gilt auch ohne Wochentage');
  for (const a of [days('x', [], {sunday_status: 'closed'}), days('x', [], {sunday_status: 'seasonal'}), days('x', [2], {sunday_status: 'closed'})]) {
    const [open_, q] = await rate({...a, open_dates: [sunday, '2027-01-06']});
    assert.equal(open_.state, 'ok'); assert.match(open_.reasons.join(), /Am Sonntag, 27\.12\.2026, laut Angabe offen/);
    assert.doesNotMatch(q.els.grid.innerHTML, /Derzeit geschlossen/);
    assert.equal((await rate(a))[0].state === 'ok', false, 'ohne die Ausnahme nie grün');
    assert.equal((await rate({...a, open_dates: ['2027-01-06']}))[0].state === 'ok', false, 'Ausnahme an einem anderen Tag zählt nicht');
    assert.equal((await rate({...a, open_dates: [sunday], closed_dates: [sunday]}))[0].state, 'no', 'Schließtag geht vor');
  }
  const later = await open({today: '2026-12-28', activities: [days('x', [], {open_dates: [sunday, '2027-01-06']})]});
  assert.equal(later.run('evaluate(DATA[0], readFilters()).state'), 'no', 'Am Montag danach gilt wieder die Pause');
  const epiphany = await open({today: '2027-01-06', activities: [days('x', [], {open_dates: ['2027-01-06']})], hash: '#wann=heute'});
  assert.equal(epiphany.els.count.textContent, 1);
});

test('Nach dem Ende einer Pause gilt ein Ziel als unklar, nicht weiter als geschlossen', async () => {
  const a = days('x', [], {sunday_status: 'closed', open_days_until: '2027-03-12', next_review_on: '2027-12-31'});
  const at = async (today, hash = '', entry = a) => { const p = await open({today, hash, activities: [entry]}); return [p.run('evaluate(DATA[0], readFilters())'), p.els.grid.innerHTML, p.run('detailCard(DATA[0], evaluate(DATA[0], readFilters()))')]; };
  const [during, before, cardBefore] = await at('2027-03-08');
  assert.equal(during.state, 'no'); assert.match(before, /Derzeit geschlossen/); assert.match(cardBefore, /Sonntag: geschlossen/);
  const [after, html, card] = await at('2027-03-15');
  assert.equal(after.state, 'check'); assert.match(after.reasons.join(), /Pause laut Angabe am 12\.03\.2027 beendet/);
  assert.doesNotMatch(html, /Derzeit geschlossen/); assert.match(card, /Sonntag: neu prüfen/);
  assert.equal((await at('2027-03-21', '#wann=heute'))[0].state, 'check', 'auch am Sonntag selbst nur unklar');
  assert.equal((await at('2027-03-15', '', {...a, open_days_until: null}))[0].state, 'no', 'ohne Enddatum bleibt es geschlossen');
});

test('Werktagspreis zählt nur, wenn von den gewählten Tagen kein Sonntag offen ist', async () => {
  const a = days('x', [2, 6, 7], {cost_per_person_cents: 100, weekday_cost_per_person_cents: 500, group_min_people: 5, group_per_person_cents: 50});
  const price = async (today, hash, entry = a) => (await open({today, hash, activities: [entry]})).els.grid.innerHTML.match(/class="price">([^<]*)/)[1].replace(/\s/g, ' ').trim();
  assert.equal(await price('2026-12-22', '#wann=heute'), '40,00 € gesamt (Werktagspreis)');
  assert.equal(await price('2026-12-27', '#wann=heute'), '4,00 € gesamt (Sonntagspreis)');
  assert.equal(await price('2026-12-22', ''), '4,00 € gesamt (Sonntagspreis)');
  assert.equal(await price('2026-12-22', '#wann=wochenende'), '4,00 € gesamt (Sonntagspreis)');
  assert.equal(await price('2026-12-22', '#wann=wochenende', {...a, closed_dates: ['2026-12-27']}), '40,00 € gesamt (Werktagspreis)', 'nur Samstag offen');
  const p = await open({activities: [{...a, weekday_cost_per_person_cents: 1500}], hash: '#wann=heute'});
  const ev = p.run('evaluate(forDay(DATA[0], readFilters()), readFilters())');
  assert.equal(ev.state, 'no'); assert.match(ev.reasons.join(), /Kosten über Budget \(Werktagspreis\)/);
  show(p, 'x');
  assert.match(p.els.facts.innerHTML.replace(/\s/g, ' '), /Sonntags 1,00 € p\. P\., an Werktagen 15,00 € p\. P\./);
  const free = await open({activities: [{...a, cost_status: 'free', cost_per_person_cents: 0, group_min_people: null, group_per_person_cents: null}], hash: '#wann=heute&free=1'});
  assert.equal(free.els.count.textContent, 0, 'nur sonntags frei ist werktags nicht kostenlos');
});

/* ---------- Fotos ---------- */
const photo = {file: 'bilder/orte/x.webp', author: 'Erika "Probe"', license: 'CC BY-SA 4.0', license_url: 'https://creativecommons.org/licenses/by-sa/4.0/', source_url: 'https://commons.wikimedia.org/wiki/File:X.jpg', alt: 'Burg <im> Schnee'};

test('Fotos: Alt-Text, verzögertes Laden und Nachweis; ohne vollständige Angaben bleibt das Symbolbild', async () => {
  const p = await open({online: true, activities: [{...base, tags: ['museum-kultur'], photo}]});
  assert.match(p.els.grid.innerHTML, /<img class="photo" loading="lazy" src="bilder\/orte\/x\.webp" alt="Burg &lt;im&gt; Schnee">/);
  assert.doesNotMatch(p.els.grid.innerHTML, /class="symbol"/);
  show(p, 'x');
  assert.match(p.els.inside.innerHTML, /Foto: Erika &quot;Probe&quot; · <a href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/"[^>]*>CC BY-SA 4\.0<\/a> · <a href="https:\/\/commons/);
  for (const bad of [undefined, null, {...photo, author: ''}, {...photo, license: ''}, {...photo, file: '../geheim.webp'}, {...photo, file: 'https://example.org/x.webp'}, {...photo, file: 'x.svg'}])
    assert.match((await open({online: true, activities: [{...base, tags: ['museum-kultur'], photo: bad}]})).els.grid.innerHTML, /<img class="symbol"/, JSON.stringify(bad));
  const link = await open({online: true, activities: [{...base, photo: {...photo, source_url: 'javascript:alert(1)', license_url: 'javascript:alert(1)'}}]}); show(link, 'x');
  assert.doesNotMatch(link.els.inside.innerHTML, /javascript:/);
  assert.match((await open({activities: [{...base, tags: ['museum-kultur'], photo}]})).els.grid.innerHTML, /class="symbol"/, 'Offline-Ausgabe zeigt Symbolbilder');
  assert.match(read('planer.css'), /\.picture:has\(img\.symbol\):after\{content:"Symbolbild"/);
});

/* ---------- Karte ---------- */
test('Karte: ohne „Karte laden“ wird nichts nachgeladen, danach nur eigene Dateien; offline ein Hinweis', async () => {
  const p = await open({online: true, activities: [{...base, lat: 49.79, lon: 9.93}, {...base, seed_key: 'y', title: 'Ohne Ort'}, {...base, seed_key: 'z', lat: '49', lon: 9.9}]});
  p.els.map.onclick();
  assert.deepEqual([p.loaded, p.els.mapBox.hidden, p.els.grid.innerHTML, p.els.sort.hidden], [[], false, '', true]);
  assert.match(p.els.mapInfo.textContent, /^1 Ziel hat eine Kartenposition, 2 Ziele stehen nur/); assert.match(p.els.mapMissing.innerHTML, /data-show="y"/);
  await p.els.mapLoad.onclick();   // Laden schlägt hier fehl: Hinweis statt Fehler, Knopf wieder frei
  assert.deepEqual(p.loaded, ['vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet.js']);
  assert.match(p.els.mapAskText.textContent, /ließ sich nicht laden/); assert.equal(p.els.mapLoad.disabled, false);
  p.els.cards.onclick(); assert.equal(p.els.mapBox.hidden, true); assert.match(p.els.grid.innerHTML, /data-show="x"/);
  const off = await open({activities: [base]});
  assert.equal(off.els.mapLoad.hidden, true); assert.match(off.els.mapAskText.textContent, /braucht Internet/);
  const sources = page.replace(/<!-- nur online[\s\S]*?<!-- \/nur online -->/g, '') + read('planer.css');
  assert.doesNotMatch(sources, /tile\.openstreetmap\.org|unpkg|cdn/i, 'Kartendienst steht nur in karte.js');
  assert.doesNotMatch(sources, /<(script|link|img|iframe)[^>]+(src|href)="https?:/i, 'Seite bindet nichts Fremdes ein');
});

test('Karte: dichte Punkte werden zusammengefasst, keiner geht verloren', () => {
  const context = vm.createContext({window: {}});
  vm.runInContext(read('karte.js'), context);
  const {group} = context.window.KARTE;
  const points = Array.from({length: 120}, (_, i) => ({x: (i * 37) % 210, y: (i * 53) % 190, item: i}));
  const groups = group([...points, {x: 900, y: 900, item: 120}], 44);
  assert.deepEqual([...groups.flatMap(g => [...g.items])].sort((a, b) => a - b), Array.from({length: 121}, (_, i) => i));
  for (const [i, a] of groups.entries()) for (const b of groups.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 44, 'Antippflächen überlappen');
  assert.equal(groups.filter(g => g.items.length === 1 && g.items[0] === 120).length, 1, 'Einzelpunkt bleibt einzeln');
  assert.equal(group([], 44).length, 0);
});

/* ---------- Vorschlag oben ---------- */
test('Vorschlag folgt der Jahreszeit und zeigt nie Geschlossenes', async () => {
  const list = [{...base, seed_key: 'wald', title: 'Waldpfad', activity_type: 'Waldrunde', environment: 'outdoor', tags: ['wald-natur']},
    {...base, seed_key: 'museum', title: 'Stadtmuseum', tags: ['museum-kultur']}];
  const hero = async (today, activities = list) => (await open({today, activities: activities.map(a => ({...a, next_review_on: '2027-12-31'}))})).els;
  const winter = await hero('2026-12-23'), summer = await hero('2027-06-08');
  assert.deepEqual([winter.heroGo.dataset.show, winter.heroLine.textContent], ['museum', 'Ab ins Museum.']);
  assert.deepEqual([summer.heroGo.dataset.show, summer.heroLine.textContent], ['wald', 'Ab in den Wald.']);
  assert.equal((await hero('2026-12-23', [list[0], {...list[1], closed_dates: ['2026-12-27']}])).heroGo.dataset.show, 'wald');
  assert.equal((await hero('2026-12-23', [{...list[1], open_days: []}])).hero.hidden, true);
  const real = await open({today: '2026-12-23'});
  assert.equal(real.run('DATA.find(p => p.k === $("heroGo").dataset.show).env'), 'indoor', 'im Winter drinnen');
});

/* ---------- Katalogprüfung der neuen Felder ---------- */
test('Katalogprüfung: neue Felder sind optional, falsche Werte werden benannt', () => {
  const good = {...base, distance_from_wuerzburg_km: 45, sunday_status: 'seasonal', open_days: [], open_days_until: '2027-03-13', closed_dates: ['2026-12-31'], open_dates: ['2026-12-27'],
    weekday_cost_per_person_cents: 500, photo, lat: 49.5, lon: 10.42, coords_exact: false};
  const check = (more, exists = () => true) => feldFehler({...good, ...more}, exists);
  assert.deepEqual(feldFehler(base), []); assert.deepEqual(check({}), []);
  for (const license of [['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'], ['CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'], ['CC BY-SA 3.0 de', 'https://creativecommons.org/licenses/by-sa/3.0/de/'], ['Public Domain', 'https://commons.wikimedia.org/wiki/Template:PD-self']])
    assert.deepEqual(check({photo: {...photo, license: license[0], license_url: license[1]}}), [], license[0]);
  for (const [more, message] of [[{open_days: [0]}, /open_days/], [{open_days: [1, 1]}, /open_days/], [{open_days: 'täglich'}, /open_days/], [{open_days: [1], sunday_status: 'confirmed'}, /widerspricht/], [{open_days: [7], sunday_status: 'closed'}, /widerspricht/],
    [{open_days_until: '2027-02-30'}, /open_days_until/], [{open_days: null}, /open_days_until/], [{closed_dates: ['24.12.2026']}, /closed_dates/], [{open_dates: '2026-12-27'}, /open_dates/], [{open_dates: ['2026-12-31']}, /denselben Tag: 2026-12-31/],
    [{weekday_cost_per_person_cents: 5.5}, /weekday_cost/], [{weekday_cost_per_person_cents: -1}, /weekday_cost/], [{lat: null}, /lat\/lon/], [{lat: 10.42, lon: 49.5}, /Luftlinie/], [{distance_from_wuerzburg_km: 5}, /Luftlinie/], [{coords_exact: 'ja'}, /coords_exact/],
    [{photo: {...photo, license: 'CC BY-NC 4.0'}}, /photo\.license/], [{photo: {...photo, license: 'CC BY 4.0'}}, /license_url/], [{photo: {...photo, author: ' '}}, /author/], [{photo: {...photo, alt: ''}}, /alt/], [{photo: {...photo, source_url: 'javascript:1'}}, /source_url/], [{photo: {...photo, file: '../x.webp'}}, /photo\.file/]])
    assert.match(check(more).join(' | '), message, JSON.stringify(more));
  assert.match(check({}, () => false).join(), /Bilddatei fehlt/);
});

test('Vorschaubild, Symbole und Manifest sind vorhanden, offline verweist nichts darauf', () => {
  const manifest = JSON.parse(read('manifest.webmanifest')), exists = f => readFileSync(new URL(f, import.meta.url)).length > 0;
  assert.ok([...manifest.icons.map(i => i.src), 'bilder/vorschau.jpg', 'bilder/symbol-180.png', 'bilder/symbol.svg', 'vendor/leaflet/LICENSE'].every(exists));
  for (const file of ['index.html', 'vorlagen.html']) assert.match(read(file), /og:image" content="https:\/\/tschenso\.github\.io\/sonntagsfinder\/bilder\/vorschau\.jpg"/);
  for (const file of ['sonntagsfinder-offline.html', 'sonntagsfinder-vorlagen-offline.html']) assert.doesNotMatch(read(file), /webmanifest|og:image|href="bilder\//);
});
