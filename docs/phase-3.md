# Operation Evolution · Phase 3

## Bestandsaufnahme und Entwicklungsplan

Auf `main` liegt `a1c21e0`. Die Vorarbeiten werden getrennt in PR #1 (Grundlage), PR #2 (Visual Production Studio) und PR #3 (Audioimport) geprüft. Basis für Phase 3 ist `605a5da` aus PR #3, der Stand von Marcels gemeldeten iPhone-Tests. Der klassische Einstieg und die bisherige Audio-Fix-Vorschau bleiben separat verfügbar.

1. Aufnahmeablauf aus der Oberfläche herauslösen, ohne Audio-Decodierung, MP4-Formatwahl oder Teilen zu ersetzen. Drei Einstiege für Schnelleinstieg, Editor und Aufträge anbieten.
2. Versionierte Aufträge und lokale Asset-Zuordnung validieren. Serielle Verarbeitung und Ergebnisrückgabe im Browser ergänzen. Einen lokalen Headless-Aufruf ohne UI und ohne öffentliche Schnittstelle prüfen.
3. Ein Canvas-Rig für vorhandene Figurenbilder integrieren. Blick, Blinzeln, Drehung, Atmung, Anhänge und Mundöffnung über Zeit und Audiosignal steuern.
4. Vorlagen einbauen und reale Exportdateien prüfen. iPhone-Ergebnisse und mögliche nächste Schritte klar von automatisierten Desktop-Tests trennen.

## 1 · Produktion und Oberfläche

Quick Studio bietet Medien, Audio, Vorlagen und Überschrift mit derselben Vorschau und Exportfläche. Professional Studio enthält die Szenen- und Tonzeitachse, Ebenen, Texte, Effekte, Übergänge und Exportparameter. Die Zeitachse springt zur Szene. Eine freie Mehrspur-Videoschnittfläche mit gleichzeitig laufenden Clips ist noch offen. Die Bridge hat eine eigene Ansicht mit Import, Warteschlange, Status und Ergebnislinks.

`studio/production.mjs` besitzt den Aufnahmezustand, die Audiozeitbasis, den Fortschritt und die Ressourcenfreigabe. Die UI steuert die Engine über Projekt, Dateizuordnung und Ereignisse. Dateiauswahl, Decoder und Teilen bauen auf PR #3 auf.

## 2 · Bridge und Headless-Ausführung

Version 2 erzeugt Szenen aus Vorlagen, Medienlisten oder expliziten Szenen. Aliase, Figuren, Audio und projektweite Untertitel werden vor dem Rendern geprüft. Die lokale Warteschlange verarbeitet Aufträge nacheinander. Der Headless-Runner nutzt dieselbe Engine ohne Editor. [Format, Beispiele und Anschlussplan](bridge-v2.md)

## 3 · FuzzMotion

Fuzzy, Kage und Nyx sind benannte Bewegungsprofile für bereitgestellte Originalbilder. Es wurden keine Figurenbilder erfunden oder ersetzt. Jedes Rig nutzt registrierte transparente Bilder auf derselben Zeichenfläche. Verfügbare Teile sind `head` (erforderlich), `body`, `eyes`, `lids`, `mouth`, `wingLeft`, `wingRight`, `earLeft` und `earRight`. Die Bilder müssen im selben Format und auf derselben Zeichenfläche ausgerichtet sein. Die Engine dreht und skaliert die Ebenen um feste relative Drehpunkte. Die Pro-Ansicht bietet Größen- und Intensitätsregler, wenn ein Rig über einen Auftrag geladen wurde.

Das Rig bewegt Augen, Kopf, Ohren, Flügel und Körper. Sind separate Lider vorhanden, ersetzt die Engine beim Blinzeln die Augenebene durch die Lider. Die Mundöffnung folgt ausschließlich dem Pegel der als Stimme markierten Mischung. Das ist prozedurale Ebenenanimation. Phonetische Mundformen, deformierbare Mimik, Kameraerfassung und generative Videoerstellung sind nicht implementiert.

Für den Einstieg genügt Canvas 2D mit Web Audio. PixiJS und Three.js wären bei vielen Sprites oder 3D-Perspektive zu prüfen. Mesh-Deformation würde organischere Mimik erlauben, braucht aber zusätzliche Rig-Daten, Art-Tools und Gerätebenchmarks. [Vorstudie und Lizenzen](fuzzmotion-studie.md)

## 4 · Vorlagen und Export

Die Vorlagen decken Fuzziverse News, Breaking News, Musiktrailer, Charaktervorstellung, Lyric Video, Instagram Reel, YouTube Short und Musikvisualizer ab. News hat Intro, Hauptszene, animierten Ticker, Abspann und Satire-Hinweis. Das Sprecherbild kann als Szenenmedium oder transparente Ebene eingefügt werden. Die Vorlagen verwenden die vorhandenen Effekte und werden im Editor oder per Auftrag angepasst.

Für Aufnahmen stehen weiterhin 480p, 720p und 1080p in 9:16, 16:9 und 1:1 zur Verfügung. Die Engine fordert bis zu 30 FPS an und zeichnet bei laufender Produktion höchstens einmal pro 30-FPS-Zeitschritt. Eine zweite Vollbildfläche wird nur für Überblendungen reserviert. Auf iPhones hängen tatsächliche Bildrate, verfügbare Codecs und Speichergrenzen vom Gerät, Browser und Auftrag ab. Der Browser bevorzugt H.264/AAC, falls die verfügbare Aufnahmefunktion diese Kombination unterstützt. „Ganzes Bild“ schützt den vollständigen Bildausschnitt. Manuelle Positionierung dient bei Bedarf als Fokuspunkt. Die Engine enthält keine automatische Gesichtserkennung beim Zuschneiden. Die Gesamtdauer bleibt auf 180 Sekunden begrenzt. Bassimpulse sind Heuristiken, keine Takt- oder Songanalyse.

## Prüfung und Freigabe

Ausgeführt mit Node.js 24, Playwright 1.62.1, Chromium 156 und FFmpeg 7.1 unter Linux. Die Regressionssuite prüft den klassischen Export, MP3/WAV/M4A/AAC, 480p/720p/1080p, Szenenwechsel, gemischten Ton, WebM-Rückfall, Quick Studio, Auftragsvalidierung und die Warteschlange. Im Headless-Test entstand mit FFmpeg eine 480 × 854 große MP4 mit H.264, AAC und 30 FPS. FFprobe prüfte Container und Spuren. Das native Teilen wurde simuliert.

**Phase 3 wurde auf keinem echten iPhone getestet.** Vor der Freigabe sollte Marcel einen kurzen Export aus Quick Studio bei 480p prüfen, danach einen Bridge-Auftrag mit eigener Stimme und zum Schluss 720p sowie einen kurzen 1080p-Export. In der gespeicherten Datei sind Bild, Ton, zeitlicher Einsatz und das native Teilen zu prüfen.
