# Operation Autopilot · Phase 4

Phase 4 basiert auf dem Phase-3-Commit `0a6f9aa`. Die vorigen Branches, die klassische HTML-Datei und `main` wurden nicht umgeschrieben. Die private Testversion liegt getrennt von den vorigen Vorschauen.

## A · Audio, Kamera und Effekte

Im Professional Studio lassen sich Fades, optionale Pegelanpassung und Randstille pro Spur einstellen. Überlappende Spuren mit korrespondierenden Fades ergeben Crossfades. Musik wird während der Dialogspurfenster abgesenkt. Dabei zählt die belegte Zeit nach optionaler Randkürzung, nicht jede einzelne Sprechpause. Der optionale Limiter nutzt Kompression und eine Spitzenbegrenzung. Der lokale Export erkennt Übersteuerungsrisiko anhand des dekodierten AAC-Peaks. Die sechs synthetischen Sounds sind ohne externe Medien wiederverwendbar.

Kamera-Cues unterstützen Punch-ins, Kamerabeben und langsame Fahrt. Fokuskoordinaten steuern den Cover-Ausschnitt. Schwarz, Verlauf und Vignette benötigen keinen Unschärferand. Elektrische Entladungen, violette Energie, Glitch und Blitz werden mit Zeitfenstern gesteuert. Transformationen wechseln zwischen zwei vorhandenen Designs. Die App zeichnet Effekte darüber und verändert die Quelldateien nicht.

**Geprüft:** Zeitfenster, sechs reproduzierbare WAV-Sounds, Randkürzung, Pegelberechnung, Fades, zusammengeführte Ducking-Bereiche und sichtbarer Figurenwechsel im gerenderten Clip.

## B · Regie, Medien und Export

FuzzDirector erzeugt einen editierbaren Auftrag aus einem strukturierten Drehbuch. Dialoge, Kamera, Schnitte, Sounds und Untertitel werden an Zeitmarken gebunden. Die FFmpeg-Nachbearbeitung des lokalen Headless-Runners erzeugt H.264/AAC mit 30 Ausgabebildern pro Sekunde. Die Capture-Bildrate auf dem iPhone bleibt geräteabhängig. Gegebenenfalls wiederholt FFmpeg Frames, wenn die Echtzeitaufnahme weniger Frames liefert. Der direkte Browserexport bleibt verfügbar.

**Geprüft:** Automatische Szenen- und Dialogzuordnung sowie Outro; Browser-Regressionen in 480p, 720p und 1080p; tatsächlicher lokaler 480p-Export mit FFprobe-Kontrolle.

## C · Stimme und Figuren

Vier auf dem Gerät speicherbare Profile, eine Browser-Sprachprobe und lokale WAV-Synthese aus Dialogen sind vorhanden. Lord Fuzzy ergänzt die Rig-Profile. Manuelle Mundform-Cues übersteuern die bestehende pegelbasierte Animation. Automatische phonetische Erkennung und Voice Cloning wurden nicht eingebaut. Die Testfiguren bestehen aus synthetischen geometrischen Platzhaltern. Es wurden keine offiziellen Figurenbilder geändert.

**Geprüft:** Drei synthetisierte PCM-Dialoge mit 1,40 s, 1,59 s und 2,23 s. Pegelbasierte Mundanimation blieb in der Suite. Die native Browser-Systemstimme und das lokale Speichern auf echtem iOS sind noch zu prüfen. [Hardware, Lizenzen und Alternativen](fuzzvoice.md)

## D · Lokale Assistentenanbindung

Die optionale Bridge bindet nur an Loopback, verlangt ein Token und persistiert Jobs und Medien. Sie stellt keine öffentliche API bereit. [Format, Medienpakete und Operationen](bridge-v3.md)

**Geprüft:** Ablehnung ohne Token und mit Browser-Origin, Validierung, Jobstart, MP4-Rückgabe, Abbruch wartender und laufender Jobs sowie Wiederherstellung des Status nach Neustart. Keine tatsächliche ChatGPT- oder Fuzz-Anbindung aktiviert.

## Abnahmeclip reproduzieren

Vorausgesetzt sind Node.js, Playwright, Chromium, FFmpeg mit libflite/libx264 und ffprobe. Playwright kann wie in [Phase 2](phase-2.md) separat installiert werden. Bei System-Chromium `BROWSER_BIN` setzen.

```sh
fuzz_demo=$(mktemp -d)
sh scripts/demo-assets.sh "$fuzz_demo/assets"
node scripts/prepare-script.mjs examples/autopilot-comedy.json "$fuzz_demo/assets" "$fuzz_demo/job"
node scripts/render-local.mjs "$fuzz_demo/job/job.json" "$fuzz_demo/job" "$fuzz_demo/autopilot" --h264-aac
node scripts/check-comedy.mjs "$fuzz_demo/autopilot.mp4"
```

Der geprüfte Lauf ergab **13,019 Sekunden, 854 × 480 Pixel, 390 Frames, H.264/AAC, 30 FPS**. Der gemessene AAC-Peak lag bei **−12,5 dBFS**. Farbproben bestätigten Kage, Fuzzy vor der Transformation, Lord Fuzzy danach und den Kage-Reaktionsschnitt. Der Outro-Text war im Bild. Die Audio-Stichproben bestätigten Sprachsignal nach dem geplanten Beginn, Transformationssound und den Hintergrundton im Outro. Die Prüfung deckt ausgewählte Zeitfenster ab und vermisst keine phonetische Lippensynchronität. Die Testmedien und das erzeugte Video sind Runtime-Artefakte, keine Dateien im öffentlichen Repository.

## Noch auf dem iPhone zu prüfen

Phase 4 wurde nicht auf echter iPhone-Hardware geprüft. Vor der Freigabe in Safari zunächst einen MP3- oder WAV-Export aus Quick Studio testen. Danach im Professional Studio Kamera-Cue, Stimme mit Ducking und den Export mit Ton prüfen. Das gespeicherte 480p-Ergebnis in Dateien abspielen, anschließend 720p und einen kurzen 1080p-Clip testen. Native Freigabe, Leistung langer Projekte und genaue Beat-Synchronität bleiben offen.
