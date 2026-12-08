# Neural Fuzz Bridge 3.0

## Aufträge und Medien

Die Bridge liest [Version 1](produktionsformat-v1.md) und [Version 2](bridge-v2.md) weiter ein. Version 3 ergänzt:

| Feld | Werte |
| --- | --- |
| Projekt `mix` | `ducking` von 0 bis 0,9 und optional `limiter` als boolescher Wert. |
| Audiospur | Rolle `music`, `voice` oder `sfx`, optional `fadeIn` und `fadeOut` in Sekunden sowie `normalize` und `trimSilence`. Bis zu 16 Spuren. Crossfade durch überlappende Spuren mit passenden Fades. |
| Szene | `background` ist `black`, `gradient` oder `vignette`. `focus` gibt mit `x` und `y` zwischen 0 und 1 den Fokuspunkt für Cover an. |
| Kamera | `camera` ist eine Liste mit `type` (`punch`, `drift`, `shake`), `start`, `end` und `intensity` von 0 bis 1. |
| Effekte | `cues` hat dasselbe Zeitformat mit `energy`, `lightning`, `glitch` oder `flash`. Cue-Zeiten laufen ab Beginn der Szene. |
| Figuren | Profil `Lord Fuzzy` zusätzlich zu Fuzzy, Kage und Nyx. Optional `visemes` im Rig. Geordnete, disjunkte Zeitfenster mit `start`, `end` und `shape` aus `rest`, `open`, `wide`, `round` oder `closed`. Ohne Cue bestimmt weiterhin der Sprachpegel die Mundöffnung. |

Ein [FuzzDirector-Drehbuch](../examples/autopilot-comedy.json) hat `kind: "fuzz-script"` und `version: 1`. Es nutzt `template` aus `tower`, `news`, `trailer` und `shorts`. Jede Szene kann Dialoge mit `speaker`, `text`, `at` und `length` sowie optional `emotion`, `pause`, `volume` oder einer bestehenden WAV-Datei in `media` enthalten. `sounds` setzt synthetische Sound-IDs an Zeitpunkte. `reaction` erzeugt einen harten Schnitt. `outro` legt Text direkt über die Szene. Der erzeugte Auftrag bleibt über die Studioansichten oder per JSON editierbar. [Beispiel für Fuzzy → Lord Fuzzy mit eigenen Bildern](../examples/fuzzy-lord-transformation.json)

Der Browser übernimmt beim Drehbuchimport Szenen, Untertitel und prozedurale Sounds. Eigene Bilddateien und vorhandene oder lokal erzeugte Dialog-WAVs werden danach zugeordnet. Die lokale Auftragswarteschlange im Browser bleibt eine Sitzungshilfe. Die **persistente** Warteschlange ist der folgende optionale lokale Worker.

## Medienpakete und Bibliothek

`node scripts/package-job.mjs pack AUFTRAG.json MEDIENORDNER PAKET.json` erzeugt ein Bündel mit Auftrag und Base64-Mediendateien. `node scripts/package-job.mjs unpack PAKET.json NEUER_ORDNER` stellt es wieder her. Eine lokale Sammlung wiederverwendbarer Projektpakete kann Figuren- und Mediendefinitionen vollständig enthalten. Medien werden nur aus dem angegebenen lokalen Ordner und anhand der validierten Namen geladen. Absolute und relative Pfade, doppelte Dateien sowie URL-Zuordnungen werden abgewiesen. Das Paketlimit beträgt 48 MiB für kodierte Medien, ungefähr 36 MiB Nutzdaten. Es gibt keinen durchsuchbaren zentralen Asset-Katalog.

## Authentifizierte lokale Schnittstelle

`node scripts/bridge-local.mjs` startet den optionalen Dienst auf `127.0.0.1:3138`. Voraussetzungen sind die lokalen Headless-Werkzeuge und ein zufälliges `FUZZ_BRIDGE_TOKEN` mit mindestens 32 Zeichen, als Umgebungsvariable gesetzt. `FUZZ_BRIDGE_DATA` bestimmt den privaten Datenordner. Die Zugangsdaten gehören weder in JSON-Aufträge noch ins Repository. Der Dienst nutzt nur Loopback, lehnt Browser-Origin-Anfragen ab und ist nicht Teil der Web-Vorschau. Für jeden Datenordner darf nur ein Worker laufen.

Alle Operationen verlangen `POST /api/<operation>`, `Content-Type: application/json` und `Authorization: Bearer <Token>`.

| Operation | Anfrage | Ergebnis |
| --- | --- | --- |
| `validate_job` | Medienpaket mit `packageVersion: 1`, `job` und `media` | Validierung, Szenen- und Dateianzahl |
| `enqueue_job` | Medienpaket | Persistente ID, Status und Fortschritt |
| `get_job_status` | `{ "id": "…" }` | Zustand, Fortschritt, Meldung und nach Erfolg FFprobe-Daten |
| `get_result` | `{ "id": "…" }` | Nach Abschluss der MP4-Datenstrom |
| `cancel_job` | `{ "id": "…" }` | Abbruch eines wartenden oder laufenden Jobs |

Der Worker verarbeitet einen Job gleichzeitig, speichert Status, Eingabemedien, Ergebnis und gekürztes Fehlerprotokoll in privaten Verzeichnissen und begrenzt die lokale Sammlung auf 24 Jobs. Aufträge bleiben nach einem Neustart verfügbar. Eine unterbrochene Aufnahme wird als fehlgeschlagen gesetzt, wartende Aufträge werden weiter verarbeitet. Nach einem harten Prozessabbruch kann ein leeres Verzeichnis `worker.lock` die Wiederaufnahme blockieren. Entferne es erst nach Prüfung, dass kein Worker mehr läuft. Die Datenablage besitzt keine automatische Löschung. Für eine externe Anbindung an ChatGPT oder Fuzz fehlen ein autorisierter MCP-Adapter, ein sicherer Transport, ein Rollen- und Freigabemodell sowie die explizite Betriebsfreigabe. Kein öffentlich erreichbarer Schreib- oder Render-Endpunkt ist eingerichtet.
