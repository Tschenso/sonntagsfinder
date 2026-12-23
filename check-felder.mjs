/* Prüft die optionalen Katalogfelder für Öffnungstage, Werktagspreis, Foto und Kartenposition.
   Fehlt ein Feld oder ist es null, gilt es als nicht angegeben. Aufruf über check-catalog.mjs. */
import {existsSync} from 'node:fs';

const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const link = value => { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };
const text = value => typeof value === 'string' && value.trim() !== '';

/* Erlaubt: CC0, Public Domain, CC BY, CC BY-SA. NC und ND passen nicht: Bilder werden zugeschnitten. */
const LICENSES = [
  [/^CC0( 1\.0)?$/, /^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0(\/|$)/],
  [/^CC BY-SA (\d\.\d)( [a-z]{2})?$/i, v => new RegExp('^https?://creativecommons\\.org/licenses/by-sa/' + v.replace('.', '\\.') + '(/|$)')],
  [/^CC BY (\d\.\d)( [a-z]{2})?$/i, v => new RegExp('^https?://creativecommons\\.org/licenses/by/' + v.replace('.', '\\.') + '(/|$)')],
  [/^(Public Domain|PD|Gemeinfrei)$/i, /./]
];
const HBF = [49.8017, 9.9355];   // Würzburg Hauptbahnhof
function airline(lat, lon) {
  const r = Math.PI / 180, a = Math.sin((lat - HBF[0]) * r / 2) ** 2 +
    Math.cos(HBF[0] * r) * Math.cos(lat * r) * Math.sin((lon - HBF[1]) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export function feldFehler(a, exists = file => existsSync(new URL(file, import.meta.url))) {
  const out = [], days = a.open_days, unique = list => new Set(list).size === list.length;

  if (days != null && (!Array.isArray(days) || !unique(days) || days.some(d => !Number.isInteger(d) || d < 1 || d > 7)))
    out.push('open_days: Liste aus 1 (Montag) bis 7 (Sonntag) ohne Wiederholung');
  else if (days) {
    if (a.sunday_status === 'confirmed' && !days.includes(7)) out.push('open_days widerspricht sunday_status: Sonntag bestätigt, 7 fehlt');
    if (a.sunday_status === 'closed' && days.includes(7)) out.push('open_days widerspricht sunday_status: sonntags geschlossen, 7 enthalten');
  }
  if (a.open_days_until != null && (!day(a.open_days_until) || days == null)) out.push('open_days_until: gültiges Datum, nur zusammen mit open_days');
  for (const name of ['closed_dates', 'open_dates'])
    if (a[name] != null && (!Array.isArray(a[name]) || !unique(a[name]) || !a[name].every(day))) out.push(name + ': Liste gültiger Tage JJJJ-MM-TT ohne Wiederholung');
  if (Array.isArray(a.closed_dates) && Array.isArray(a.open_dates)) {
    const both = a.open_dates.filter(d => a.closed_dates.includes(d));
    if (both.length) out.push('closed_dates und open_dates nennen denselben Tag: ' + both.join(', '));
  }

  const weekday = a.weekday_cost_per_person_cents;
  if (weekday != null && (!Number.isSafeInteger(weekday) || weekday < 0)) out.push('weekday_cost_per_person_cents: Betrag in Cent ab 0');

  const p = a.photo;
  if (p != null) {
    if (typeof p !== 'object' || Array.isArray(p)) out.push('photo: Angaben als Objekt');
    else {
      if (typeof p.file !== 'string' || !/^(bilder\/orte\/)?[\w-][\w.-]*\.(webp|jpe?g|png)$/i.test(p.file)) out.push('photo.file: Datei in bilder/orte (webp, jpg, png)');
      else if (!exists(p.file.includes('/') ? p.file : 'bilder/orte/' + p.file)) out.push('photo.file: Bilddatei fehlt: ' + p.file);
      if (!text(p.author)) out.push('photo.author fehlt');
      if (!text(p.alt)) out.push('photo.alt: Bildbeschreibung fehlt');
      if (!link(p.source_url)) out.push('photo.source_url: Quellenseite fehlt');
      const license = LICENSES.map(([name, url]) => [String(p.license ?? '').match(name), url]).find(([hit]) => hit);
      if (!license) out.push('photo.license: nur CC0, Public Domain, CC BY oder CC BY-SA mit Fassung (z. B. „CC BY-SA 4.0“)');
      else {
        const [hit, url] = license, fits = typeof url === 'function' ? url(hit[1]) : url;
        if (!link(p.license_url) || !fits.test(p.license_url)) out.push('photo.license_url passt nicht zur Lizenz ' + p.license);
      }
    }
  }

  const {lat, lon} = a;
  if (lat != null || lon != null) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) out.push('lat/lon: beide als Zahl angeben');
    else {
      const air = airline(lat, lon), road = a.distance_from_wuerzburg_km;
      if (air > 130) out.push('lat/lon: ' + Math.round(air) + ' km Luftlinie bis Würzburg, außerhalb des Gebiets');
      else if (Number.isFinite(road) && air > road * 1.2 + 4) out.push('lat/lon: ' + Math.round(air) + ' km Luftlinie bei ' + road + ' km Entfernung im Katalog');
    }
  }
  if (a.coords_exact != null && typeof a.coords_exact !== 'boolean') out.push('coords_exact: true oder false');
  return out;
}
