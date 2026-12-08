# Operation Neural Fuzz · Phase 2

Phase 2 baut auf `e281f8f` aus PR #1 auf. Auf `main` lag zu Projektbeginn noch `a1c21e0`. Der offene Phase-1-PR und der vorhandene Schreibtestbranch wurden weder umgeschrieben noch in die Produktion übernommen. Die klassische `index.html` bleibt auf dem Byte-Stand des getesteten Phase-1-Commits. Das modulare Studio liegt unter `/studio/` und verwendet lokale Browser-APIs.

Marcel hat in Phase 1 eine dekodierbare H.264-MP4 mit 720 × 1280 Pixeln und 14,93 Sekunden auf einem iPhone exportiert. Diese Datei hatte keine Tonspur und im Mittel 9,85 Bilder pro Sekunde. Daraus lässt sich weder ein bestätigter iPhone-Tonexport noch eine Zielbildrate für Phase 2 ableiten.

## Meilenstein 1 · Render Engine

**Ergebnis.** Auflösung und Seitenverhältnis lassen sich über zwei Menüs wählen. „Ganzes Bild“ hält das vollständige Ausgangsbild sichtbar und ist der Standard. „Format füllen“ kann bewusst zuschneiden. „Manuell“ bietet Regler für Größe und Position. Eingeblendete Bildebenen werden auf die sichtbare Fläche begrenzt. Texte erhalten Sicherheitsabstände und automatische Umbrüche. Der Export zeigt den Fortschritt an, bevorzugt MP4, kann auf WebM zurückfallen und bietet Teilen sowie Download an.

**Prüfung.** Die automatisierten Tests prüfen alle neun Kombinationen aus Auflösung und Format rechnerisch. Echte Chromium-Exporte prüfen 480p quadratisch, 480p quer als WebM-Teilvideo, 720p hoch und 1080p quer. Der Browser kann einzelne Codecs ablehnen, Bildraten variieren mit Gerät und Szene. Auf dem iPhone ist 480p der erste Prüfwert für längere oder effektintensive Projekte.

## Meilenstein 2 · Szenen und Ton

**Ergebnis.** Bilder und Clips werden als Szenen angelegt. Szenen können sortiert, gekürzt, verlängert und mit Schnitten oder Übergängen verbunden werden. Texte und transparente Bildebenen haben eigene Zeitfenster. Musik und Sprache können mit Lautstärke und Startzeit getrennt gemischt werden. Für die Effekte stehen Lautstärke, Bass und erkannte Bassimpulse live zur Verfügung.

**Prüfung.** Der Browser exportiert ein Testprojekt mit Bild, Clip, Bildebene, Text und Übergang. FFmpeg prüft Farbwerte aus beiden Szenen und der Bildebene und bestätigt anhand zweier Frequenzen, dass beide Testspuren in der Datei vorhanden sind. Derselbe Export wird wiederholt, um die Bereinigung zwischen Läufen zu prüfen. Die Systemfreigabe wird simuliert.

**Grenzen.** Videos dienen als visuelle Quellen und bleiben stumm. Ton kommt aus den eigenen Audiospuren. Eine Überblendung friert das letzte Bild der vorigen Szene kurz ein und mischt es in die neue Szene. Video und Bilder müssen vom Browser dekodierbar sein. Audio wird lokal dekodiert und im Speicher gehalten. Die Bassimpulse sind eine Schwellenwert-Heuristik, keine verlässliche Erkennung von Takt, Songabschnitten oder musikalischer Dramaturgie.

## Meilenstein 3 · Effekte, Bridge und Broadcast

**Ergebnis.** Szenen bieten wiederverwendbare Presets für Kamerafahrt, Cyberglitch mit farbversetzten Bildstreifen und Bühnenlicht mit Rauch. Intensität und Audioreaktivität lassen sich pro Szene setzen. Mehrere Ebenen können sich unterschiedlich bewegen. Die Bridge prüft die Versionsnummer, Feldwerte, Zeitfenster und lokale Dateizuordnungen. FuzzBroadcast liefert Intro, editierbare Schlagzeile, Ticker, Abspann und einen sichtbaren Satire-Hinweis. Eine eigene Sprecheraufnahme kann unter „Stimme“ hinzugefügt werden.

**Prüfung.** Die Tests prüfen beide JSON-Beispiele, ungültige Versionen, fehlerhafte Zeitfenster und fehlende Medien. Sie laden die Broadcast-Vorlage über die Oberfläche, bearbeiten deren Schlagzeile und Dauer und prüfen den gespeicherten Auftrag. Ein erzwungener MP4-Startfehler prüft den realen WebM-Rückfall. Der Export mit Preset und Audioreaktivität ist Teil des Szenentests. Die Effektqualität und exakte Impulssynchronität sind nicht einzeln visuell vermessen.

[Produktionsformat und vollständige Beispiele](produktionsformat-v1.md)

## Meilenstein 4 · FuzzMotion-Machbarkeit

Die gesonderte Studie empfiehlt einen ersten Canvas-2D-Prototyp mit separaten Bildteilen, Keyframes und einer lautstärkegesteuerten Mundbewegung. Sie bewertet PixiJS, Three.js und MediaPipe anhand von Projektlizenzen, Browseranforderungen und zu erwartender Last. Es wurde noch kein Charakter-Renderer eingebaut.

[FuzzMotion-Studie und Messplan](fuzzmotion-studie.md)

## Reproduktion und iPhone-Prüfung

Automatisiert mit Node.js 24, Playwright 1.62.1, Chromium 156 und FFmpeg 7.1 auf Linux. Auszuführen im Wurzelverzeichnis mit Playwright im Modulpfad sowie Chromium, `ffprobe` und `ffmpeg` im Suchpfad.

```sh
fuzz_test_tools=$(mktemp -d)
npm install --prefix "$fuzz_test_tools" playwright@1.62.1
NODE_PATH="$fuzz_test_tools/node_modules" BROWSER_BIN=/usr/bin/chromium node --test tests/*.test.cjs
```

**Phase 2 wurde auf keinem echten iPhone getestet.** Die Chromium-Prüfung verwendet eine schmale mobile Ansicht und ersetzt weder Safari noch das native Teilen-Menü. Marcels Gerätetest ist vor der Freigabe offen.

1. `/studio/` direkt in Safari öffnen. **Nachrichtenstudio laden** wählen und eine kurze Szene bei 480p exportieren. Das Video in der App und nach **In Dateien sichern** abspielen.
2. Zwei kurze Szenen aus einem Bild und einem Video anlegen. „Ganzes Bild“ wählen, einen Übergang einstellen und eine Sprachaufnahme hinzufügen. Exportieren und Bildwechsel, Ton und Wiedergabe prüfen.
3. Den Test bei 720p wiederholen. 1080p kurz separat testen. Auf Tonversatz, Ruckeln, Speicherprobleme oder leere Dateien achten.
4. Bei einem Fehler iOS-Version, Auflösung und den Wortlaut unter der Fortschrittsanzeige notieren. Das klassische Studio unter `/` ist separat erreichbar.
