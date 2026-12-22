# Main mal raus! · Ausflugsplaner für Würzburg

Offene, redaktionell gepflegte Bibliothek kostengünstiger Sonntags- und Gruppenausflüge
im Umkreis von Würzburg – als rein statische Website ohne Konten, ohne Tracking und
ohne Backend.

**Live-Prinzip:** `index.html` lädt `catalog.json` und rechnet die Ampel
(*Passt / Vorher prüfen / Passt nicht*) clientseitig gegen die Einstellungen der
Besucherin: Budget pro Person, Budget pro Gruppe, Gruppengröße, maximale Wegstrecke.
Einstellungen und gemerkte Ziele bleiben im lokalen Browser. Beim Öffnen externer
Links gelten die Bedingungen des jeweiligen Anbieters. Die Routenabfrage übergibt
den Würzburger Hauptbahnhof als Start und den Zielnamen mit Ort an Google Maps.

---

## Struktur

| Datei | Zweck |
|---|---|
| `index.html`, `planer.css`, `bilder/` | Ausflugsplaner, Filter, Ampel und lokale Symbolbilder |
| `vorlagen.html` | Unterseite: ortsunabhängige Aktivitätsvorlagen, gruppiert nach Schlecht-/Schönwetter |
| `catalog.json` | **die Datenquelle**: alle Einträge, Quellen und Prüfdaten |
| `events.json` | kuratierte, zeitlich begrenzte Hinweise (laufen automatisch ab) |
| `sonntagsfinder-offline.html` | **Offline-Ausgabe**: doppelklickbare Bibliothek mit eingebetteten Daten |
| `sonntagsfinder-vorlagen-offline.html` | Offline-Ausgabe der Vorlagenseite |
| `make-offline.ps1` | erzeugt beide Offline-Dateien mit Katalog, Layout und Bildern |
| `check-catalog.mjs` | lokale Plausibilitätsprüfung und Wartungsliste ohne Netzwerkzugriff |
| `check-seite.mjs` | Tests für Ampel, Winterhinweis, Gruppenrechnung, Datenstand-Hinweis, geteilte Links und Offline-Stand |
| `check-links.ps1` | Redaktionswerkzeug: prüft alle Quell-/Booking-URLs und listet fällige Reviews |
| `KANDIDATEN.md` | redaktioneller Arbeitsvorrat auf dem Weg zu ~100 Einträgen (unverifiziert) |
| `README.md` | dieses Dokument |

### Pflege und Tests

Nach Änderungen `powershell -ExecutionPolicy Bypass -File .\make-offline.ps1`
und anschließend `node check-catalog.mjs` und `node --test check-seite.mjs` ausführen. Die Prüfung kontrolliert
unter anderem Schlüssel, Kosten, Mindestdauer, Quellen und die beiden
Offline-Datenstände. Fällige Prüftermine sind Hinweise. Erst nach Sichtung
der Betreiberangaben Datum oder Inhalt redaktionell ändern.

Für den Browsertest die Dateien von einem statischen Webserver laden. Suche,
Regen und Anreise ohne Auto gemeinsam testen. Beim Wechsel zur Liste und
zurück müssen die Filter erhalten bleiben. Die Budgetampel darf auch Ziele
außerhalb des Budgets zeigen. „Im Budget und Umkreis“ blendet sie und Ziele
mit unbekannten Preisen aus. Die Rechnung verwendet reguläre
Einzelpreise und ab der hinterlegten Mindestgröße den Gruppentarif.
Rabatte, Anfahrt und Extras vorher beim Anbieter klären.

### Symbolbilder

Die Fotos stehen für Kategorien und zeigen keine bestätigten Standorte.
Sie werden lokal ausgeliefert. Quellen gemäß [Unsplash-Lizenz](https://unsplash.com/license)
sind [Wald](https://images.unsplash.com/photo-1441974231531-c6227db76b6e),
[Garten](https://images.unsplash.com/photo-1585320806297-9794b3e4eeae),
[Schwimmen](https://images.unsplash.com/photo-1519315901367-f34ff9154487),
[Tiere](https://images.unsplash.com/photo-1484406566174-9da000fda645),
[Kunst](https://images.unsplash.com/photo-1561214115-f2f134cc4912) und
[Landschaft](https://images.unsplash.com/photo-1469474968028-56623f02e42e).

Eine inhaltliche Änderung ist immer eine Änderung an `catalog.json` oder `events.json`.
`index.html` muss dafür nicht angefasst werden.

### Funktionen der Website

- **Suche**: mehrere Suchwörter (UND-Verknüpfung), umlaut-tolerant („kappele“ findet „Käppele“),
  durchsucht Titel, Ort, Typ, Beschreibung und Vorbereitungshinweise.
- **Filter**: Entfernung (Slider bis 120 km), Ausflugsstufe (Stadt ≤ 5 km / Umkreis ≤ 15 km /
  Tagesausflug ≤ 50 km / **Fernziel > 50 km**), Kategorien-Chips (Mehrfachauswahl),
  verfügbare Zeit, Umgebung, „nur sonntags bestätigt / stufenfrei / kostenlos“.
- **Zwei Bereiche**: Das Hauptraster zeigt ausschließlich **ortsgebundene Ausflugsziele**.
  Ortsunabhängige Aktivitätsvorlagen stehen auf `vorlagen.html`; sie sind aus der Ampel-
  statistik herausgehalten, weil sie ohne Ort dauerhaft „Vorher prüfen“ wären. Die
  Trust-Zeile zählt beide Bereiche getrennt und verlinkt die Vorlagen.
- **Kategorien**: Jeder Eintrag trägt ein redaktionell gepflegtes `tags`-Feld. Erlaubte Werte:
  `regenfest`, `tiere`, `hallenbad`, `freibad-see`, `wald-natur`, `garten-park`,
  `museum-kultur`, `wissenschaft`, `bewegung`, `aussicht`, `ohne-auto`. Bedeutung von `ohne-auto`:
  zu Fuß oder mit Bahn/Bus ab Würzburg gut erreichbar – nur vergeben, wenn das
  plausibel belegt ist (Stadtgebiet oder Bahnhalt am Ort). Neue Kategorien zuerst
  hier dokumentieren, dann in `index.html` (Konstante `TAGS`) ergänzen.
- **Ampel**: rechnet clientseitig gegen Budget pro Person, Budget pro Gruppe und Gruppengröße.
- **Winterhinweis**: Von Dezember bis März (deutscher Kalendertag) stehen Außenziele mit Wegen in
  Schluchten, an Wasserfällen, in Wald, Berg und Weinberg oder zu Aussichtspunkten höchstens auf
  „Vorher prüfen“, mit Hinweis auf Eis, Schnee und mögliche Sperrungen. Ab April entfällt er von selbst.
  Es ist eine allgemeine Warnung, kein gemeldeter Sperrstatus; echte Sperrungen gehören in den Eintrag.
  Er greift bei `environment: outdoor`, wenn `activity_type` ein Wort aus `WINTER_TYPE` (`index.html`)
  enthält, etwa Schlucht, Wasserfall, Wanderung, Gipfel, Aussichtsturm, Rundweg oder Lehrpfad. Bei
  neuen Zielen darauf achten. Ziele mit `mixed` (z. B. Seilbahn mit Gipfelweg) erfasst er nicht.
- **Anpassung**: alle Einstellungen werden automatisch **lokal im Browser** gespeichert
  (localStorage, ohne Konto) und beim nächsten Besuch wiederhergestellt. Ein geteilter
  Link (URL-Hash) hat Vorrang vor gespeicherten Einstellungen.
- **Ticket-Links**: Einträge mit `booking_url` zeigen einen „Tickets & Buchung“-Button
  (z. B. experimenta Heilbronn, PLAYMOBIL-FunPark, Wildpark Bad Mergentheim).

### Events pflegen (`events.json`)

Zeitlich begrenzte Hinweise (Feste, Sonderöffnungen, Sonderausstellungen) kommen in
`events.json`. Jeder Eintrag **muss** ein `valid_until` (ISO-Datum) haben – danach
blendet die Website ihn automatisch aus; es kann also nie ein abgelaufenes Event
öffentlich stehen bleiben. Beispiel:

```json
{
  "title": "Fränkisches Weinfest",
  "locality": "Volkach",
  "date_text": "14.–18. August 2026",
  "valid_until": "2026-08-18",
  "url": "https://www.volkach.de/",
  "note": "Sonntags gut besucht; Anreise früh planen."
}
```

Die „Aktuelles“-Box verlinkt zusätzlich dauerhaft auf die offiziellen
Veranstaltungskalender (Stadt, Landkreis, Frankentourismus) – die brauchen keine Pflege.

## Offline-Version (ohne Server, ohne Internet)

`sonntagsfinder-offline.html` ist die komplette Website als **eine Datei mit
eingebetteten Daten** – einfach doppelklicken, sie öffnet sich im Browser und
funktioniert vollständig offline (Filter, Ampel, Suche, gespeicherte Einstellungen).
`sonntagsfinder-vorlagen-offline.html` enthält dieselbe Vorlagenseite. Jede Datei
läuft für sich; der Wechsel zwischen beiden klappt nur, wenn sie im selben Ordner liegen.

- **Weitergeben:** Datei per USB-Stick, internem Laufwerk oder Mailanhang verteilen –
  keine Installation, keine Rechte, kein IT-Aufwand.
- **Grenzen:** Die Quell- und Ticket-Links im Detailbereich brauchen Internet;
  die Daten sind auf dem Stand des Erzeugungsdatums eingefroren (steht im Fußbereich).
- **Aktualisieren:** Nach jeder Änderung an `catalog.json`/`events.json` neu erzeugen:

```powershell
cd <Projektordner>
powershell -ExecutionPolicy Bypass -File .\make-offline.ps1
```

## Lokal testen (Server-Variante)

`index.html` lädt die Daten per `fetch()` – das funktioniert nicht über `file://`.
Zum lokalen Testen der Server-Variante einen Mini-Server starten:

```powershell
cd <Projektordner>
python -m http.server 8080
# dann http://localhost:8080 öffnen
```

## Auf GitHub Pages veröffentlichen

1. Auf github.com ein neues **öffentliches** Repository anlegen (z. B. `sonntagsfinder`).
2. Lokal verknüpfen und hochladen:
   ```powershell
   git remote add origin https://github.com/<DEIN-NAME>/sonntagsfinder.git
   git push -u origin main
   ```
3. Im Repo: **Settings → Pages → Source: „Deploy from a branch“ → Branch `main`, Ordner `/ (root)` → Save.**
4. Nach ca. 1–2 Minuten ist die Seite unter
   `https://<DEIN-NAME>.github.io/sonntagsfinder/` erreichbar.
5. **Einmalig:** In `index.html` oben im `CONFIG`-Block `repoIssues` auf
   `https://github.com/<DEIN-NAME>/sonntagsfinder/issues` setzen und committen.
   Ab dann führt „Info melden“ auf GitHub-Issues statt auf die E-Mail-Adresse.
   (Die E-Mail-Adresse kann dort ebenfalls angepasst oder durch eine dedizierte
   Adresse ersetzt werden – für eine öffentliche Seite empfehlenswert.)

## Redaktions-Workflow (PR-Prinzip)

Das Vier-Augen-Prinzip läuft über Git, nicht über Anwendungscode:

1. **Jede inhaltliche Änderung** (neuer Eintrag, Preisänderung, neues Prüfdatum)
   erfolgt als Branch + **Pull-Request** gegen `main` – auch von den Maintainern selbst.
   Kleine Korrekturen können direkt über die GitHub-Weboberfläche eingereicht werden
   („Edit this file“ erstellt automatisch einen PR).
2. **Keine Selbstfreigabe:** In den Repo-Einstellungen unter
   *Settings → Branches → Branch protection rule* für `main` aktivieren:
   „Require a pull request before merging“ + „Require approvals (1)“.
   Damit prüft immer eine zweite Person, technisch erzwungen.
3. **Quellenpflicht:** Jeder Eintrag braucht mindestens eine Quelle mit `url`,
   `publisher`, `status` und `checked_on`. Statuswerte:
   - `official` – offizielle öffentliche Primärquelle (nur damit ist „Passt“ erreichbar)
   - `derived` – redaktionell abgeleitet → Ampel zeigt höchstens „Vorher prüfen“
   - `conflict` – Quellen widersprechen sich → immer „Vorher prüfen“, im PR begründen
   - `stale` – Prüfintervall abgelaufen → immer „Vorher prüfen“
   - `internal` – ortsunabhängige Methodenvorlage ohne externe Quelle. Diese Einträge
     erscheinen **ausschließlich** auf `vorlagen.html`, nicht im Hauptraster, und werden
     dort über das Feld `environment` einsortiert: `indoor` = Schlechtwetter,
     `outdoor` = Schönwetter, `mixed` = geht immer. Neue Vorlage anlegen = Katalogeintrag
     mit `status: internal` und `distance_from_wuerzburg_km: null`; beide Seiten sortieren
     automatisch richtig. Redaktionsregeln für Vorlagen: keine Personenbewertung, keine
     Rangliste, Einwilligung in die Checkliste, wenn Fotos, Aufnahmen oder fremde Menschen
     vorkommen; `plan_b` ist bei Draußen-Vorlagen die Schlechtwettervariante.
4. **Prüfdaten:** Bei jeder Prüfung `source_checked_on` aktualisieren und ein neues
   `next_review_on` setzen (Faustregel: Öffnung/Preis 90 Tage, saisonal 30 Tage,
   stabile Wege 180 Tage, interne Vorlagen 365 Tage). Ist `next_review_on`
   überschritten, zeigt die Seite automatisch „⚠ Prüfung überfällig“ – veraltete
   Einträge werden also sichtbar, nicht versteckt.
5. **Neuer Eintrag:** Einen bestehenden Block in `catalog.json` kopieren, alle Felder
   ausfüllen (`distance_from_wuerzburg_km` = einfache Straßenkilometer ab Würzburg Hbf,
   ca.-Werte zulässig, `null` für ortsunabhängige Vorlagen; Beträge in Cent). Optional
   `booking_url` für einen direkten Ticket-/Buchungslink. Fernziele über 50 km sind
   ausdrücklich erlaubt und erscheinen als eigene Stufe „Fernziel“.
6. **Grundsätze:** Keine Personendaten, keine Wohn- oder Gruppenadressen, keine
   Eignungsaussagen über einzelne Personen. Unsicherheit wird nie als „Passt“
   dargestellt – im Zweifel `derived`/`unknown` lassen und die Ampel entscheiden lassen.

## Pflege-Checkliste (monatlich, ca. 30–60 Minuten)

Immer in dieser Reihenfolge – ein Durchlauf pro Monat hält den Katalog aktuell.

1. **Repo öffnen und Links prüfen.** Im Projektordner starten:
   ```powershell
   cd <Projektordner>
   powershell -ExecutionPolicy Bypass -File .\check-links.ps1
   ```
   Der Report listet (a) nicht erreichbare URLs und (b) alle Einträge, deren
   `next_review_on` erreicht ist oder in den nächsten 30 Tagen fällig wird.
2. **Auffällige Links gegenprüfen.** Nicht jeder Treffer ist ein echter Fehler –
   manche Seiten blocken automatisierte Abrufe (HTTP 403) oder antworten kurz mit
   Timeout. Jede gemeldete URL einmal im Browser öffnen, bevor sie ersetzt wird.
3. **Fällige Reviews abarbeiten.** Offizielle Quelle aufrufen, Öffnung/Preis/Zugang
   abgleichen; dann im Eintrag `source_checked_on` auf heute setzen und ein neues
   `next_review_on` nach der Kurzregel unten. Tote Links durch die aktuelle offizielle
   Seite ersetzen; im Zweifel `derived`/`unknown` lassen, statt „Passt“ zu behaupten.
4. **Katalogversion hochzählen.** `catalog_version` oben in `catalog.json` auf das
   heutige Datum setzen (Schema `JJJJ-MM-TT.n`, `n` = Lauf des Tages). `catalog.json`
   als **UTF-8 ohne BOM** speichern – sonst kann der Browser das JSON nicht laden.
5. **Offline-Ausgabe neu bauen.**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\make-offline.ps1
   ```
6. **Committen & pushen** – ein Commit pro Pflegelauf mit Datum im Text.
7. **Live gegenprüfen.** Nach ein bis zwei Minuten (GitHub-Pages-Deploy) die Seite mit
   Cache-Buster aufrufen – z. B. `…/sonntagsfinder/?cb=pflege` oder
   `…/sonntagsfinder/catalog.json?cb=pflege` – und die Katalogversion im Fußbereich
   kontrollieren. (Das GitHub-Pages-CDN cacht ein paar Minuten; ein einfaches
   Neuladen zeigt sonst noch den alten Stand.)

### Kurzregel für `next_review_on`

| Art des Eintrags | Intervall |
|---|---|
| Öffnungszeiten oder Preise (Museen, Bäder, Parks mit Eintritt) | **90 Tage** |
| Saisonal (nur zeitweise offen, wetter-/jahreszeitabhängig) | **30 Tage** |
| Stabile Außenwege (frei zugänglich, ganzjährig) | **180 Tage** |
| Interne Vorlagen (ortsunabhängig, `status: internal`) | **365 Tage** |

Ist `next_review_on` überschritten, zeigt die Karte automatisch „⚠ Prüfung
überfällig“ – veraltete Einträge werden sichtbar, nicht versteckt.

Liegt der Pflegelauf (`catalog_version`) mehr als 30 Tage zurück oder sind mehr als
20 % der Ziele fällig, steht zusätzlich ein Hinweis über dem Planer (`staleAfterDays`
und `staleShare` in `CONFIG`, `index.html`). Er verschwindet mit der Pflege von selbst.

## Herkunft & Attribution

- Datenbasis: redaktioneller Basiskatalog v1 (`2026-07-15.1`) des Sonntagsfinder-Piloten;
  30 Einträge, 38 Quellenbelege, Stand Juli 2026.
- Entfernungsangaben wurden mit OpenStreetMap-Daten erarbeitet:
  © [OpenStreetMap-Mitwirkende, ODbL](https://www.openstreetmap.org/copyright).
- Die Seite erhebt keine personenbezogenen Daten; der Filterzustand liegt nur in der
  URL-Adresszeile (teilbar, aber ohne Personenbezug).

## Grenzen

Der Sonntagsfinder ist eine Vorabhilfe, keine Zusage: Öffnungszeiten, Preise und
Zugänglichkeit können sich kurzfristig ändern. Maßgeblich ist immer die verlinkte
Originalquelle. Die Seite entscheidet nicht über die pädagogische, gesundheitliche
oder aufsichtliche Eignung für einzelne Personen oder Gruppen.
