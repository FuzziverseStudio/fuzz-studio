# Neural Fuzz Bridge 2.0

## Aufträge vorbereiten und ausführen

1. Einen JSON-Auftrag in **AI Production Bridge** importieren. Die App akzeptiert weiterhin Aufträge nach Version 1.
2. Unter **Medien für JSON auswählen** die lokal vorhandenen Dateien mit den exakten Dateinamen wählen.
3. **Auftrag in Warteschlange** und dann **Nächsten Auftrag rendern** tippen. Jeder Start erfolgt per Benutzeraktion, damit Safari die Tonwiedergabe freigeben kann.
4. Ein Ergebnis unter dem Auftrag herunterladen oder das zuletzt erzeugte Video im Vorschaufenster teilen. Abgeschlossene Ergebnisse bleiben in der offenen Seite verfügbar. Die Warteschlange liegt im Speicher, enthält bis zu fünf Aufträge und wird beim Neuladen zurückgesetzt. Fehlende Medien lassen einen Auftrag zur erneuten Prüfung in der Warteschlange.

[Ausführbare Testsendung ohne Medien](../examples/evolution-news.json) · [Figurenauftrag mit eigenen Ebenen und Audiodatei](../examples/evolution-rig.json)

## Format

| Feld | Inhalt |
| --- | --- |
| `version` | `2`. |
| `template` | Optional. `news`, `breaking`, `trailer`, `character`, `lyrics`, `reel`, `short` oder `visualizer`. |
| `labels` | Optional. `headline` und `ticker` überschreiben die Texte der Vorlage. |
| `export` | Optional. `resolution` 480, 720 oder 1080. `format` `9:16`, `16:9` oder `1:1`. |
| `assets` | Optional. Schlüssel für lokale Dateinamen. Eine Referenz kann auch den Dateinamen direkt verwenden. Die Bridge lädt keine URLs. |
| `sequence` | Optional. 1–24 Dateireferenzen. Jede Referenz erzeugt eine fünfsekündige Szene. Wird ohne `scenes` oder `template` verwendet. |
| `scenes` | Optional. Explizite Szenen. Felder aus [Version 1](produktionsformat-v1.md) einschließlich Texten, Bildebenen, Effekten und Übergängen gelten weiter. Fehlende Einstellungen kommen aus der Vorlage oder den Szenenstandards. Bei geänderten Szenendauern müssen übernommene Textzeitfenster weiterhin passen. |
| `audio` | Optional. Spuren mit `media`, `role` (`music` oder `voice`), `start` (Sekunden im Projekt) und `volume` (0–1). |
| `subtitles` | Optional. Projektweite Zeitfenster mit `text`, `start`, `end`. Ein Cue über einem Schnitt wird in beide Szenen übernommen. |
| `characters` | Optional. Wiederverwendbare Figuren-Definitionen. Eine Szene bindet ihren Schlüssel via `character` ein. |
| `satire` | Optional. Boolescher Marker für den Editormodus und nicht voreingestellte Aufträge. News-Vorlagen blenden den Hinweis standardmäßig ein. |

Aufträge werden in aufgelöste Szenen, Audiospuren und Figuren normalisiert und beim Einreihen kopiert. **Auftrag als JSON speichern** exportiert Version 2 mit diesen Einstellungen. Für eine reproduzierbare Produktion die JSON-Datei gemeinsam mit exakt denselben Mediendateien und dem Studio-Commit archivieren. Der Echtzeit-Browserexport garantiert keine bitgleichen Wiederholungen und kann auf verschiedenen Geräten unterschiedliche Codecs oder Frame-Zeitpunkte wählen.

## Lokaler Headless-Runner

Voraussetzungen sind Node.js, Playwright und Chromium. Falls Playwright wie in [Phase 2](phase-2.md) in einem temporären Verzeichnis installiert ist, setze `NODE_PATH` auf dessen `node_modules`. Setze bei Bedarf `BROWSER_BIN` auf die Chromium-Datei.

```sh
node scripts/render-local.mjs examples/evolution-news.json . ./fuzz-test
node scripts/render-local.mjs examples/evolution-news.json . ./fuzz-test-30 --h264-aac
```

Der Runner startet einen kurzlebigen Server auf `127.0.0.1` und löst den Aufnahmelauf direkt über `studio/production.mjs` aus. Medien liest er ausschließlich aus dem angegebenen lokalen Ordner. Der Zielname entsteht aus dem angegebenen Präfix und der tatsächlichen Dateiendung. Vorhandene Ergebnisdateien werden nicht überschrieben. Statusschritte gehen an stderr. stdout liefert nach Erfolg ein JSON-Objekt mit Status, Format und Dateipfad. Ohne `--h264-aac` entscheidet der Browser über den tatsächlichen Codec. Mit dem Schalter kodiert ein installiertes FFmpeg die Ausgabe lokal in H.264, bei vorhandenem Ton in AAC, und schreibt 30 FPS. Bei fehlenden Originalframes kann FFmpeg Bilder wiederholen.

## Spätere API- oder MCP-Anbindung

Der lokale Aufruf kann später als Worker hinter einer authentifizierten Schnittstelle laufen. Sinnvolle Operationen sind `validate_job`, `enqueue_job`, `get_job_status` und `get_result`. Erforderlich sind eine zugriffsgeschützte Auftrags- und Asset-Ablage, isolierte Worker, Größen- und Zeitbudgets, begrenzte parallele Ausführung und ein zeitlich begrenzter Zugriff auf Ergebnisse. Ein MCP-Adapter würde diese Operationen gegenüber einem autorisierten Client anbieten. Die Rollen zur Auftrags- und Medienfreigabe müssen vor einem solchen Anschluss feststehen. Es gibt im Repository aktuell keinen öffentlichen Render- oder Schreibendpunkt, keine API-Schlüssel und keine direkte ChatGPT- oder Fuzz-Anbindung.
