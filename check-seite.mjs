/* Prüft Ampel, Gruppenrechnung, Hinweis zum Datenstand, Maskierung und geteilte Links
   aus index.html ohne Browser und ohne Netz. Aufruf: node check-seite.mjs */
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('index.html');
const script = html => html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));

async function open({today = '2026-12-22', hash = '', activities = JSON.parse(read('catalog.json')).activities} = {}) {
  const els = {}, listeners = {};
  const element = id => els[id] ??= {
    id, value: {rad: '120', bp: '10', bg: '120', gs: '8', sort: 'fit'}[id] ?? '', checked: false, hidden: false, textContent: '',
    tagName: 'INPUT', type: 'text', dataset: {}, classList: {contains: () => false, toggle() {}}, on: {},
    addEventListener(n, f) { this.on[n] = f }, setAttribute() {}, getAttribute: () => null, querySelectorAll: () => [],
    replaceChildren(...n) { this.textContent = n.map(x => x.textContent ?? x).join('') }, focus() {}, close() {}
  };
  const location = {hash, pathname: '/', search: ''};
  const Fixed = class extends Date { constructor(...a) { super(...(a.length ? a : [today + 'T12:00:00+01:00'])) } };
  const context = vm.createContext({
    document: {getElementById: element, createElement: () => ({textContent: ''}), querySelectorAll: () => [], addEventListener() {}, documentElement: element('html')},
    window: {EMBEDDED_CATALOG: {catalog_version: '2026-12-13.1', activities}, EMBEDDED_EVENTS: {events: []}},
    history: {replaceState: (a, b, url) => { location.hash = url.startsWith('#') ? url : '' }}, location,
    localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, matchMedia: () => ({matches: false}),
    addEventListener: (n, f) => { listeners[n] = f }, URL, URLSearchParams, Date: Fixed, Intl, console
  });
  vm.runInContext(script(page), context);
  await new Promise(done => setImmediate(done));
  assert.equal(els.loaderr?.hidden ?? true, true, 'Seite meldet einen Ladefehler');
  return {els, location, listeners, run: code => vm.runInContext(code, context)};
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
