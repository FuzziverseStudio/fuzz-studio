# Operation Neural Fuzz · Phase 1

## Ausgangslage und Befunde

Der Produktionsstand `a1c21e0` bestand aus `index.html` und einem zweizeiligen README. Die HTML-Datei enthielt Oberfläche, JSON-Verarbeitung, Canvas-Rendering, Audio-Routing, MediaRecorder und Teilen. Es gab keinen Build, Servercode, Abhängigkeiten oder automatisierte Tests.

| Befund | Auswirkung und Änderung |
| --- | --- |
| Der Export nahm den ersten MIME-Typ, den der Browser laut Vorabfrage unterstützte. | Ein Codec kann verfügbar sein und dennoch die konkrete Kombination aus Video und Ton ablehnen. Der neue Pfad versucht H.264/AAC beziehungsweise H.264 ohne Ton, generisches MP4 und danach WebM. Bei synchroner Ablehnung probiert er den nächsten Kandidaten. |
| Der Recorder lieferte periodische Chunks, Dateityp und Endung wurden aus Browser-Metadaten abgeleitet. | Bei unklaren Metadaten konnte die Endung falsch sein. Die App sammelt Daten ohne erzwungenes Zeitintervall, prüft den Containerkopf und erstellt eine entsprechend benannte Datei. Für gängige H.264-Encoder werden ungerade Canvas-Maße beim Export um einen Pixel abgerundet. |
| Audiofreigabe und Wiedergabe warteten nacheinander auf asynchrone Aufrufe. | Safari kann für beide Aufrufe eine direkte Benutzergeste verlangen. Die App stößt beide im Button-Klick an und meldet abgelehnte oder ausbleibende Audiowiedergabe. Die Aufnahme erhält je Durchlauf eine eigene Audiozielspur. |
| Aufnahmezustand, Aufräumen und alte Ergebnisse waren über mehrere Callbacks verteilt. | Ein Fehler konnte Eingaben blockieren, Spuren offenlassen oder das letzte Ergebnis verbergen. Der Export verwaltet pro Durchlauf Zustand, Zeitlimits und Ressourcen. Ein fehlgeschlagener Wiederholungsversuch lässt das vorherige Video verfügbar. |
| Exportfortschritt hing von Animationsframes ab. | Tabwechsel oder Bildschirmsperre können Frames aussetzen. Wird die Seite während der Aufnahme als verborgen gemeldet, bricht die App mit einem Hinweis ab, damit ein lückenhafter Clip nicht als erfolgreich erscheint. |
| Beim Teilen und Ladefehlern fehlten teilweise verwertbare Alternativen. | Die App ruft das Teilen direkt aus der Benutzergeste auf, behandelt Abbruch und Fehler und hält den Download auch bei fehlender Teilen-Funktion oder Wiedergabefehlern bereit. Ungültiges JSON, Bildfehler und defekte Audiodateien erhalten konkrete Meldungen. |

Bildimport, Demo-Hintergrund, Zoom, Partikel, Glitch, Titel, Untertitel, Ticker, Audio, Auftragsimport, Vorschau, Stopp, Wiedergabe und Download bleiben verfügbar. Medien und Produktionsaufträge verbleiben im Browser. Die Anwendung benötigt zur Laufzeit keine externen Pakete oder Dienste.

## iOS-Export

Der alte Code enthält mehrere Fehlerpfade, die auf iOS relevant sind. Die konkrete Ursache des beobachteten iPhone-Fehlers ist ohne Gerät und ursprüngliche Browserdiagnose offen. Der native Pfad braucht sowohl Canvas-Aufnahme als auch MediaRecorder. Geräte oder eingebettete Browser ohne diese APIs können weiterhin nicht aufnehmen. Asynchrone Encoderfehler werden gemeldet und der Export kann manuell mit kleinerer Auflösung oder kürzerer Dauer erneut gestartet werden. Der Export läuft in Echtzeit. Der Browser hält das Ergebnis im Speicher, daher können lange oder große Clips auf Geräten mit wenig freiem Speicher scheitern.

### Geräteprüfung durch Marcel

1. App in Safari direkt öffnen und einen kurzen Demo-Clip exportieren. Format und Bildschirmmeldung festhalten.
2. Video in der App abspielen. **Video teilen / speichern** öffnen, **In Dateien sichern** wählen und die gespeicherte Datei erneut öffnen. Wenn iOS **Video sichern** anbietet, zusätzlich in Fotos prüfen.
3. Wiederholt exportieren, erst mit einem eigenen Bild und einer kurzen Audiodatei, anschließend nach **Audio entfernen**. Prüfen, ob Bild, Bewegung und erwarteter Ton vorhanden sind.
4. Einen Export mit **Stopp** beenden. Bei einem zweiten Export kurz den Tab wechseln und prüfen, ob der Unterbrechungshinweis erscheint.
5. Bei Fehlern iPhone-Modell, iOS-Version, angezeigtes Format sowie den Wortlaut der Meldung notieren.

## Automatisierte Tests

Ausgeführt mit Node.js 24.22.3, Playwright 1.62.1, Chromium 156 und FFmpeg 7.1 auf Linux. Die drei Browser-Szenarien liefen erfolgreich. Die Browserauflösung von 390 × 844 simulierte lediglich das Layout eines Mobilgeräts.

- Echter MP4-Export mit Ton, Wiederholung mit Ton und weiterer Export nach Entfernen der Audiodatei. FFprobe prüfte Container, Auflösung, Frames und Spuren. FFmpeg dekodierte die Audiospur und bestätigte nicht stumme Daten. Chromium verwendete VP9/Opus im MP4 mit Ton und H.264 im MP4 ohne Ton. Das zeigt, warum die Dateiendung allein keine Fotos-Kompatibilität belegt.
- Synchron abgelehntes MP4 und asynchroner Recorderfehler wurden im Test ausgelöst. Echtes WebM mit VP8, Teilvideo nach Stopp, Download bei fehlender Dateifreigabe sowie Erhalt des vorherigen Downloads nach dem Recorderfehler wurden geprüft.
- Bild- und JSON-Dateiimport, Vorschau und Stopp, ungültiges JSON und fehlende Canvas-Aufnahme wurden geprüft. Für das Teilen ersetzte der Test die Systemfunktion und überprüfte Dateiname, MIME-Typ und aktive Benutzergeste.

WebKit wurde heruntergeladen. Der Runner meldete fehlende Linux-Systembibliotheken, daher liegt kein erfolgreicher WebKit-Test vor. **Ein echtes iPhone, Safari unter iOS und das native iOS-Teilen-Menü wurden nicht getestet.**

Für eine Wiederholung braucht man Node.js, Playwright, Chromium sowie `ffprobe` und `ffmpeg` im Suchpfad. Playwright kann getrennt vom Projekt installiert werden. Beispiel für Bash:

```sh
fuzz_test_tools=$(mktemp -d)
npm install --prefix "$fuzz_test_tools" playwright@1.62.1
NODE_PATH="$fuzz_test_tools/node_modules" BROWSER_BIN=/usr/bin/chromium node --test tests/export.test.cjs
```

## Entwicklungsroadmap

| Reihenfolge | Bereich | Ergebnis und Abnahmekriterium |
| --- | --- | --- |
| 1 | Visual Engine · Gerätetest | Safari auf echten iPhones prüfen, beginnend mit kurzem Hochformat und Ton. Teilen in Dateien und ggf. Fotos prüfen. Unterstützte iOS-Versionen, Codecs und belastbare Auflösungsgrenzen anhand der Ergebnisse dokumentieren. |
| 2 | Visual Engine · Projekte und Timeline | Bestehende JSON-Aufträge versionierbar machen sowie Szenen, Spuren und Hochformat-Vorlagen ergänzen. Alte Aufträge öffnen weiterhin. Vorschau und Export nutzen dieselben Zeitmarken. |
| 3 | Visual Engine · Deterministischer Export | Frame-basierten Export mit WebCodecs oder einem lokal ausführbaren Encoder evaluieren. H.264/AAC, Speicherbedarf und A/V-Synchronität auf realen Geräten messen. Einen neuen Pfad erst nach bestandener Geräteprüfung integrieren. |
| 4 | Character Engine | Mit freigegebenen lokalen Figuren-Assets beginnen. Ebenen, Posen und zeitgesteuerte Mundformen aus einer Cue-Datei einführen. Eine Referenzszene muss bei wiederholtem Export dieselben Posen und Timing-Marken liefern. |
| 5 | AI Production Bridge | Ein lokales, versioniertes Auftragsschema für Szenen, Assets, Captions und Exportziele definieren. Aufträge als JSON importieren, verständlich validieren und vor Ausführung in einer Vorschau anzeigen. Später optionale Anbieteradapter nur nach Marcels Freigabe prüfen. |

Für jede Phase gelten lokale Medienverarbeitung, iPhone-Bedienbarkeit und Marcels Freigabe vor Veröffentlichung.
