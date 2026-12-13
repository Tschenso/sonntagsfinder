import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const catalog = JSON.parse(read('catalog.json'));
const events = JSON.parse(read('events.json'));
const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
const keys = new Set(), due = [], problems = [];
let templates = 0, missing = 0;
const http = value => {
  try {const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password}
  catch {return false}
};
for (const a of catalog.activities) {
  const key = a.seed_key, sources = a.sources || [];
  const report = msg => problems.push([key,msg]);
  if (!key || keys.has(key)) report('Fehlender oder doppelter Schlüssel');
  keys.add(key);
  if (!a.title?.trim()) report('Titel fehlt');
  if (!(a.duration_min>0 && a.duration_max>=a.duration_min)) report('Dauer prüfen');
  if (sources.some(s=>s.status==='internal')) {templates++;continue}
  if (!sources.length || sources.some(s=>!http(s.url))) report('Quellenadresse prüfen');
  if (a.booking_url && !http(a.booking_url)) report('Buchungsadresse prüfen');
  const price = a.cost_per_person_cents;
  if (a.cost_status==='unknown') missing++;
  else if (!Number.isSafeInteger(price) || price<0 || (a.cost_status==='free' && price!==0)) report('Preis prüfen');
  if (!a.next_review_on || a.next_review_on<=today) due.push(a);
}
for(const name of ['sonntagsfinder-offline.html','sonntagsfinder-vorlagen-offline.html']){
  const page=read(name);
  const data=page.match(/window\.EMBEDDED_CATALOG = ([\s\S]*?); window\.EMBEDDED_EVENTS = ([\s\S]*?); window\.EMBEDDED_BUILD/);
  if(!data || !isDeepStrictEqual(JSON.parse(data[1]),catalog) || !isDeepStrictEqual(JSON.parse(data[2]),events))
    problems.push([name,'Offline-Daten erneut erzeugen']);
}
console.log({ziele:catalog.activities.length-templates,vorlagen:templates,pruefungFaellig:due.length,unbekannterPreis:missing});
console.table(due.sort((a,b)=>String(a.next_review_on||'').localeCompare(String(b.next_review_on||''))).slice(0,5)
  .map(a=>({ziel:a.title,faellig:a.next_review_on,preis:a.cost_status})));
if(problems.length){console.error(problems);process.exitCode=1}
