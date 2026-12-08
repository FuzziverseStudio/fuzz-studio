# Operation Open Fuzz · Abschlussbericht

## Ausgangslage und Entscheidung

Basis ist der letzte öffentliche Autopilot-Stand `fdf25c1`. Der lokal bestätigte First-Contact-Stand `a1f43ff` ergänzte unabhängig einstellbare Untertitelzeitfenster und eine optionale Kameramitführung für Rigs. Nur diese technischen Änderungen und ihre Tests wurden übernommen. Das interne Drehbuch, die Medien und der First-Contact-Film bleiben außerhalb dieses öffentlichen Branches. Die klassische HTML-Datei bleibt bytegleich.

Der Cloud-Rechner hatte für Node zwei parallel nutzbare CPUs, ein Limit von 8 GiB und keinen sichtbaren GPU-Renderer. In den geprüften FUZZ-SYNC-Ordnern waren keine offiziellen FOL-Porträts, Rigs, Stimmen oder Songs verfügbar. Deshalb verwendet die Testproduktion eigene synthetische Musik, eigene Test-Rigs, eine lokal erzeugte Teststimme und ein CC0-Bild mit Herkunftsnachweis. Diese Produktion bewertet Technik. Sie ersetzt keine offizielle FOL-Produktion.

## Lieferstand

| Bereich | Status | Ergebnis |
| --- | --- | --- |
| Sound Lab | **IMPLEMENTIERT UND GETESTET** | FFmpeg-LUFS, LRA, True Peak und Prüfung auf Übersteuerungsrisiko. Strukturiertes JSON mit Tempoheuristik, Onsets, Tonartschätzung, Wellenform, Spektrum und Energieabschnitten. |
| FuzzVision und Director | **IMPLEMENTIERT UND GETESTET** | Plant Szenen aus Analyse, Audioausschnitt, Format und vorhandenen Lyrics. Schnitte liegen wenn möglich nahe an gemessenen Onsets. Spektrum und Wellenform stammen während des Renderns aus dem Audiomix. Die bestehenden Programme für Drehbuch, Kamera, Ducking und MP4 bleiben erhalten. |
| Caption | **IMPLEMENTIERT UND GETESTET** für SRT/VTT und Einblendungen, **IMPLEMENTIERT, TEILWEISE GETESTET** für ASR | Lesbare, getaktete eigene Texte oder externe SRT/VTT importieren und konvertieren. Optionale CPU-Sprachtranskription mit geschätzten Wortmarken und Prüfhinweisen. Keine automatische Übernahme von Modelltext in fertige Lyrics. |
| Motion | **IMPLEMENTIERT UND GETESTET** für zwei 2D-Rigs und den Cue-Import, **EXPERIMENTELL** für Blender | Ein Auftrag kann mehrere Figuren platzieren. Der Rhubarb-Import ordnet Mundformen den bestehenden fünf Rig-Formen zu. Prozedurales Blinzeln, Augen, Kopf, Anhänge und Audiomodus bleiben erhalten. Blender konnte auf der CPU einen Prüfaufbau mit zwei Knochen keyframen. |
| Asset Explorer | **IMPLEMENTIERT UND GETESTET** als lokale Commons-CLI | Suche mit Vorschau-URL, enger Lizenzfilter, Originaldownload, Cache mit Prüfsumme und Quelle/Urheber/Lizenz/Datumsnachweis. Ein zweiter Import erkannte identische Daten. Auswahl und Übergabe an FUZZ STUDIO erfolgen bewusst manuell, über den vorhandenen lokalen Medienimport. |
| FuzzVoice | **IMPLEMENTIERT UND GETESTET** für den bestehenden synthetischen Testpfad, **RECHERCHIERT** für natürlichere Modelle | Flite-WAV und die bestehende externe WAV-Einbindung wurden im Test verwendet. Offizielle Stimmen wurden weder ersetzt noch geklont. |
| Fuzz Generate | **RECHERCHIERT** oder **BLOCKIERT**, siehe Lizenzregister | Kein Modell für Bild oder Video im Produktionskern installiert. Hardwareprüfung meldet den optionalen GPU-Betrieb als aus. Es gibt keinen funktionierenden Generatoradapter oder öffentlichen Modellendpunkt. |
| FuzzRender, Bridge und Sync | **IMPLEMENTIERT UND GETESTET** | Drei reale MP4-Exporte, lokaler Qualitätscheck, gesicherte bestehende Loopback-Warteschlange und lokal packbare Aufträge. Der lokale API-Test deckt Tokenpflicht, Origin-Ablehnung, Abbruch, Status, Export und Neustart ab. |

Die Tonart- und Tempoausgabe sind Schätzungen. Energieabschnitte sind keine Erkennung von Strophen, Refrains oder Breakdowns. Komplexe Rhythmik, stem separation, Rauschreduzierung, LUFS-Normalisierung im Render, automatische Highlight-Fassung, echte Lippensynchronisation über ein neues Modell und erzählerische Asset-Auswahl sind offen. Die Eingabefelder für Start und Dauer erlauben, aus demselben Song eine manuelle Kurzfassung mit neuem Format zu planen. Für 4K wurde kein neuer Modus aktiviert.

## Messungen

Linux, Node 24, Chromium 156 und FFmpeg 7.1.5. Die RSS-Spalte summiert in Stichproben den Prozessbaum. Geteilte Seiten können mehrfach gezählt werden. 30 FPS sind die tatsächliche Dateibildrate nach FFmpeg-Nachbearbeitung. Die zugrunde liegende Browseraufnahme kann Frames wiederholen.

| Produktion | Dateidauer, Format, Größe | Laufzeit / Spitzen-RSS | Tonmessung |
| --- | --- | --- | --- |
| Spektrum mit CC0-Stadtaufnahme | 10,499 s, 720 × 1280, 4,10 MB | 19,22 s / 1.110 MiB | −6,0 dBFS AAC-Peak. Referenzversatz −26,19 ms in beiden Stichproben. |
| Lyric-Demo mit zwei Test-Rigs, Rhubarb, Flite und Ducking | 14,518 s, 480 × 480, 1,70 MB | 19,11 s / 916 MiB | −3,0 dBFS AAC-Peak. Referenzversatz −11,12 ms bei 1,5 und 12 s. |
| Langrender | 125,100 s, 854 × 480, 5,85 MB | 158,51 s / 956 MiB | −2,2 dBFS AAC-Peak. Referenzversatz −26,19 ms bei 1,5 und 119 s. Video- und Audiostream unterscheiden sich am Ende um 108,4 ms. |

Alle drei Dateien sind MP4 mit H.264 High und AAC-LC. FFprobe prüfte Container, Bildgröße und Bildrate. FFmpeg dekodierte alle drei vollständigen Dateien ohne Fehler. Die Ausrichtung vergleicht ausgewählte Zeitfenster mit der Quellmusik inklusive gewähltem Audioausschnitt. Das ersetzt keine bildgenaue Prüfung aller Sounds und visuellen Impulse. Ein echtes iPhone, native Freigabe und iOS-Ressourcenverbrauch wurden nicht geprüft.

- Referenzmusik mit tatsächlich 120 BPM. Sound Lab meldete **120,27 BPM**, **−23,0 LUFS**, **3,2 LU LRA**, **−0,9 dBTP** und schätzte C-Dur. Die Analyse dauerte 2,04 s bei rund 341 MiB Prozess-RSS. An einer einzelnen Taktstruktur lässt sich keine allgemeine Musikgenauigkeit ableiten.
- Full-scale-Testsignal wurde als mögliches Clipping markiert, Stille ohne Tempo oder Tonart und die beschädigte WAV mit Fehler abgewiesen. Fehlende ASR-Gewichte lösten eine Meldung und keinen Download aus.
- Tiny.en erkannte in der 3,29-sekündigen englischen Test-WAV „Fuzz Studio“ als „fast studio“. Die unsichere Passage wurde zur Prüfung markiert. **1,53 s**, rund **228 MiB** Prozess-RSS, Modellgewichte rund **76 MB**. Kein Gesang, Rap, Screaming oder Sprachbenchmark auf natürlichen FOL-Stimmen.
- Rhubarb erzeugte aus derselben Test-WAV 18 auf das Rig abgebildete Cues in **4,85 s** bei rund **146 MiB**. Keine Auswertung gegen manuelle viseme Ground Truth. Der Blender-Test verifizierte den Winkel eines Knotens am Keyframe, noch keine Videoerzeugung aus Blender.
- 20 erfolgreich ausgeführte automatisierte Testeinträge inklusive Browser-Testgruppen unter Chromium/Linux. Sie decken die alten Exportpfade, MP3/WAV/M4A/AAC, die authentifizierte Bridge, Versionskompatibilität, die Zeitfenster, Captions, den Commons-Lizenzfilter und die Browser-Planung ab.

## Laufende Kosten und Architektur

**Zusätzliche Kosten in dieser Aufgabe: 0 €.** Es wurden keine API-Credits, Abonnements, Cloud-Ressourcen oder öffentlichen Deployments gebucht. Der getestete lokale Langrender benötigte etwa **76 s Laufzeit pro Videominute** und schrieb etwa **2,8 MB pro Minute** für eine sparsame synthetische Produktion. Der Renderaufwand hängt stark von Auflösung, Bildinhalt, Codec und Überlagerungen ab. Kosten einer späteren Hostingvariante lassen sich aus Renderzeit pro Minute × Tarif pro Rechenstunde ÷ 3.600 plus Speicher und Auslieferung abschätzen. Diese Aufgabe ermittelt keinen generellen Marktpreis.

```text
lokale Datei -> Sound Lab / optionale Sprachwerkzeuge -> versionsgebundene Analyse und Cues
                 Commons-Suche -> geprüfter Cache + Herkunftsnachweis
Analyse, Medien und Text -> FuzzVision / Director -> versionierter Auftrag
Auftrag -> bestehender Canvas-/WebAudio-Renderer -> MP4 oder lokaler FFmpeg-Export
MP4 -> FFprobe + Decodierung + Referenzabgleich -> private Ablage
```

Der Browser läuft mit lokalen Dateien ohne Serverkosten. Werkzeuge und optionale Modelle sind voneinander getrennt. Das lokale API-Token bleibt außerhalb des Repositorys. Für einen späteren Mehrbenutzerbetrieb braucht es Rollen, isolierte Worker, Quoten, projektspezifische private Speicherung, Löschregeln, Dateiprüfung, reproduzierbare Versionsbindungen sowie eine separate Lizenzprüfung. Aktuell läuft keine Mehrbenutzerplattform, es gibt keine Zahlungsfunktionen und keine öffentliche Produktions-API.

## Fortsetzung

1. Safari auf Marcels iPhone mit dem kurzen MP4 testen. Danach ein eigenes Projekt mit 480p exportieren und den Ton in Dateien prüfen. Das Langvideo erst anschließend auf Gerät, Speicherdruck und thermische Drosselung prüfen.
2. Offizielle FOL-Assets aus FUZZ SYNC einsetzen, sobald sie bereitstehen. Für Rigs freigegebene Augen, Mund, Körper und Drehpunkte verwenden. Für jede autorisierte Sprache Tempo, Wortmarken und manuelle Korrekturen messen.
3. Sound Lab mit menschlich annotierter Musik prüfen. Detektierte Onsets, Beat-Phase und Taktart getrennt bewerten. Songstruktur und automatischen Highlight-Schnitt erst auf Basis eines Benchmarksets aktivieren.
4. Eine kommerziell klar lizenzierte lokale Hintergrundentfernung und natürliche TTS-Stimme auswählen. Erst danach konkrete, reproduzierbare GPU-Versuche für Bild und Video entscheiden. Die [Lizenzmatrix](lizenzregister.md) führt die separat geprüften Kandidaten auf.
