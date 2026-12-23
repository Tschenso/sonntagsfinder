# Erzeugt die Offline-Ausgabe: zwei doppelklickbare Dateien mit eingebettetem
# Katalog - laufen ohne Server und ohne Internet.
#
#   sonntagsfinder-offline.html           = Ausflugs-Bibliothek (Hauptseite)
#   sonntagsfinder-vorlagen-offline.html  = Aktivitaetsvorlagen ohne festes Ziel
#
# Beide Dateien funktionieren einzeln; die Verlinkung untereinander greift nur,
# wenn sie im selben Ordner liegen. Nach jeder Aenderung an catalog.json oder
# events.json neu ausfuehren:
#
#   powershell -ExecutionPolicy Bypass -File .\make-offline.ps1
#
# Nicht enthalten: die Karte (braucht Internet; die Seite zeigt dort einen Hinweis) und
# die echten Fotos der Ziele. Schon 50 KB je Bild wuerden bei 100 Zielen rund 7 MB
# ausmachen; die Datei soll per Mail und USB-Stick handlich bleiben. Stattdessen
# erscheinen die eingebetteten Symbolbilder.
#
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$cat  = Get-Content (Join-Path $root "catalog.json") -Raw -Encoding UTF8
$ev   = Get-Content (Join-Path $root "events.json") -Raw -Encoding UTF8

if ($cat -match "</script>" -or $ev -match "</script>") { throw "JSON enthaelt '</script>' - Einbettung unsicher." }

$stamp = Get-Date -Format "yyyy-MM-dd"
$inject = "<script>window.EMBEDDED_CATALOG = $cat; window.EMBEDDED_EVENTS = $ev; window.EMBEDDED_BUILD = `"$stamp`";</script>"

$mainOut = "sonntagsfinder-offline.html"
$tmplOut = "sonntagsfinder-vorlagen-offline.html"

function Build-Page($sourceName, $targetName) {
  $html = Get-Content (Join-Path $root $sourceName) -Raw -Encoding UTF8
  if ($html.IndexOf("<body>") -lt 0) { throw "Marker <body> nicht gefunden - $sourceName geaendert?" }
  $html = $html.Replace("<body>", "<body>`n$inject")
  # Startbildschirm- und Vorschauangaben verweisen auf Dateien, die es offline nicht gibt
  $html = [regex]::Replace($html, '(?s)<!-- nur online.*?<!-- /nur online -->\s*', '')
  if ($html.Contains("manifest.webmanifest")) { throw "Block 'nur online' in $sourceName nicht gefunden." }
  $icon = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $root "bilder/symbol.svg")))
  $html = $html.Replace('href="bilder/symbol.svg"', "href=`"data:image/svg+xml;base64,$icon`"")
  if ($sourceName -eq "index.html") {
    $css = Get-Content (Join-Path $root "planer.css") -Raw -Encoding UTF8
    $images = @{}
    foreach ($name in "forest","deer","park","pool","museum","trail") {
      $bytes = [IO.File]::ReadAllBytes((Join-Path $root "bilder/$name.webp"))
      $images[$name] = "data:image/webp;base64," + [Convert]::ToBase64String($bytes)
    }
    if ($css.Contains("url(")) { throw "planer.css verweist auf eine Datei - Einbettung ergaenzen." }
    $html = $html.Replace('<link rel="stylesheet" href="planer.css">',"<style>$css</style>")
    $html = $html.Replace("<body>", "<body>`n<script>window.EMBEDDED_IMAGES = " + ($images | ConvertTo-Json -Compress) + ";</script>")
  }
  # Querverweise auf die jeweils andere Offline-Datei umbiegen
  $html = $html.Replace('href="vorlagen.html"', "href=`"$tmplOut`"")
  $html = $html.Replace('href="./"', "href=`"$mainOut`"")
  $out = Join-Path $root $targetName
  [System.IO.File]::WriteAllText($out, $html, (New-Object System.Text.UTF8Encoding $false))
  Write-Output "Erzeugt: $out"
}

Build-Page "index.html" $mainOut
Build-Page "vorlagen.html" $tmplOut
Write-Output "Datenstand eingebettet am $stamp"
