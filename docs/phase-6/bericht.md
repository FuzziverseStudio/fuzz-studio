# OPEN FUZZ · Phase 6

Stand 8. Dezember 2026. Basis ist Phase 5, Commit `89f4775`. Der klassische Einstieg und die bisherige 180-Sekunden-Grenze für gewöhnliche Projekte wurden beim Vergleich mit dieser Basis erhalten. Längere Browserjobs sind ein eigener, validierter Projekttyp.

## Was Marcel testen kann

1. Im Quick Studio eine Audiodatei auswählen und **Musikvideo aus dem Song planen** antippen. Ein Standbild ist optional. Der Plan sucht markante Energieanstiege für Szenenwechsel.
2. **Vorschau starten**, dann **Video exportieren**. Für den Langmodus ist die Ausgabe auf 480p begrenzt. Das Gerät dabei im Vordergrund lassen. Bei einer Laufzeit über vier Minuten ist der zweite, lokale Renderweg vorgesehen.
3. Im Bereich zur Freistellung ein Bild mit möglichst einfarbigem Hintergrund wählen. Die Vorschau lässt sich als PNG sichern oder als sichtbares Bild übernehmen. Die Originaldatei bleibt bei diesem Vorgang erhalten.
4. Über die Mediensuche lassen sich Wikimedia Commons und ein kompakter AmbientCG-Katalog durchsuchen. Für eine zum Import angebotene CC0-Datei von Commons kann ein Herkunftsnachweis mit SHA-256 heruntergeladen werden.

## Entwicklungsstand und Entscheidungen

| Bereich | Status | Umsetzung und Alternativen |
| --- | --- | --- |
| Browser-Langexport | IMPLEMENTIERT, TEILWEISE GETESTET | Optionale 181–240 Sekunden, 480p, eine Musikspur, optional ein gemeinsames Standbild. Chromium nimmt in Echtzeit auf. Der lokale Headless-MP4-Abschluss kürzt Aufnahmeüberhang auf die Solldauer und kodiert mit fester Bildrate. FFprobe bleibt als Qualitätsprüfung aktiv. Browsersegmentierung würde Pausen und Audiotakt schwieriger machen und wurde zurückgestellt. |
| Lokaler Langexport | IMPLEMENTIERT UND GETESTET | Eigenes Planungs- und Prüfskript über vorhandenes FFmpeg. Musik, optionale SRT und optional ein Bild werden in einem Durchgang verarbeitet. Ausgabe mit H.264/AAC, bis zu 1.200 Sekunden, 480/720/1080 und drei Seitenverhältnissen. Die Langprüfung lief bei 480p quer. Dieser Modus rendert eine Visualizer-Komposition. Die vollständige Studio-Timeline läuft über den Browser-Renderer. |
| Freistellung | IMPLEMENTIERT, TEILWEISE GETESTET | Eigener Kantengruppen-Flood-Fill anhand der häufigsten Eckenfarbe. Verbundene Hintergrundpixel werden transparent, isolierte gleichfarbige Motivflächen bleiben erhalten. Bei uneindeutigen Ecken erscheint ein Fehler. Geeignet für einfarbige Hintergründe, mit Grenzen bei ähnlichen Randfarben, Haaren, Rauch und komplexen Fotos. FFmpeg `colorkey` war eine einfache Alternative, die auch isolierte einfarbige Motivflächen erfasst. Eine semantische Segmentierung bleibt Kandidat für eine spätere Hybridlösung nach Prüfung konkreter Gewichte und Testbilder. |
| Medienkatalog | IMPLEMENTIERT, TEILWEISE GETESTET | Live-Suchadapter für Commons, geprüfter statischer AmbientCG-Index mit Anbieterlinks. AmbientCG API v2 antwortete, die Browserabfrage besitzt kein geeignetes CORS-Verhalten. Openverse antwortete in dieser Umgebung mit HTTP 403 und ist zurückgestellt. Commons-Import prüft Lizenz, Host, Größe und Dateisignatur. Tests decken Prüflogik und AmbientCG-Suche ab. |
| Charakterspiel | IMPLEMENTIERT, TEILWEISE GETESTET | Eigene zeitabhängige Gesten und Mimik für vorhandene Canvas-Rigs, optionale Hände und Brauen, sanftere Wechsel vorhandener Mundformen. Rhubarb liefert optional Sprach-Cues. Der neunsekündige Test belegt den Renderpfad mit synthetischem Rig und Sprach-Cues. Eine qualitative Beurteilung phonetischer Genauigkeit und ein FOL-Test stehen aus. Für diese kurzen 2D-Gesten wurde die bestehende Canvas-Lösung beibehalten, statt eine zusätzliche Rig-Laufzeit einzubauen. |
| Kokoro | EXPERIMENTELL | Separater, offline ausführbarer CPU-Adapter für ein gepinntes Modell und eine gepinnte Teststimme. Englische IPA-Eingabe, WAV-Ausgabe. Für automatische Textverarbeitung fehlt der Phonemizer. Die Lizenzprüfung lässt die Stimme für internes QA zu, Produktionsfreigabe bleibt wegen der Provenienzfrage offen. Eigene neuronale Stimmgewichte wären für diesen Umfang zu teuer. Offizielle WAV-Dateien können weiterhin verwendet werden. |
| Ressourcenmessung und Simulation | IMPLEMENTIERT, TEILWEISE GETESTET | Linux-`/proc` liefert CPU-Zeit, RAM-Stichproben und I/O-Indikatoren. Optionale NVIDIA-Abfrage liefert Gerätemesswerte, falls verfügbar. In dieser Umgebung fehlte eine GPU. Strom und Gebühren sind Schätzparameter. Browser-Messungen der tatsächlichen Prozessressourcen wären auf iOS eingeschränkt. |
| Einsteigerablauf | IMPLEMENTIERT, TEILWEISE GETESTET | Musikplanung aus dem Quick Studio, sichtbare Freistellung und Mediensuche ohne Build. Die bestehenden Editor- und Bridge-Ansichten bleiben verfügbar. Mobile Bedienung und Langzeitstabilität auf echtem iOS sind offen. |

## Testergebnisse

Debian Linux mit Chromium 156.0.8078.79 und FFmpeg 7.1.5. Drei zugewiesene CPU-Kerne, 8 GiB cgroup-RAM, keine nutzbare GPU. Zusätzliche Ausgaben **0 €**.

| Testproduktion | Ergebnis | Renderzeit und gemessener RAM |
| --- | --- | --- |
| Ursprünglicher Browser-Auftrag, erneut gerendert | 186,016 s, 854 × 480, 5.580 Bilder, H.264 High + AAC LC, 30 fps. Vollständige Dekodierung erfolgreich. −19,19 ms Audio-Versatz bei 2, 90 und 183 s. | 215,53 s, 979,9 MiB |
| Zweiter Browser-Langlauf | 181,501 s, 854 × 480, 5.445 Bilder, H.264 High + AAC LC, 30 fps. Vollständige Dekodierung erfolgreich. −24 ms Audio-Versatz bei 2, 90 und 179 s. | 207,92 s, 983,2 MiB |
| Nativer Langlauf mit Untertiteln | 245 s, 854 × 480, 7.350 Bilder, H.264 High + AAC LC, 30 fps. Vollständige Dekodierung erfolgreich. 0 ms gemessener Audio-Versatz bei 2, 183 und 239 s. | 36,58 s, 113,1 MiB |
| Test-Rig mit Kokoro und Rhubarb | 9,042 s, 720 × 1280, H.264 High + AAC LC, 30 fps. Vollständige Dekodierung erfolgreich. −23,88 ms gegenüber der geplanten Tonposition an drei Messpunkten. | 14,55 s, 1.062,8 MiB |
| Kokoro-WAV | 4,35 s, Mono-PCM bei 24 kHz. Gemessene Spitzenaussteuerung 0,486 bezogen auf Vollaussteuerung. | 6,92 s, 263 MiB |
| Einfache Benchmark-Referenz | 24 s, 480p quadratisch. Ausgabedatei 552.572 Byte. | 2,28 s, 83 MiB |

Der erste Browserlauf erreichte den Aufnahmeabschluss und scheiterte danach an FFprobe. Die damalige Fehlermeldung enthielt keine Einzelmesswerte. Der neue Abschluss begrenzt die Dauer vor der Prüfung und nennt im Fehlerfall Soll-/Ist-Dauer und erkannte Codecs. Der korrigierte Abschluss bestand mit dem ursprünglichen 186-Sekunden-Auftrag und mit einem separaten 181,5-Sekunden-Auftrag. Die Vergleichsmessungen prüfen die Ausrichtung der Audiospur zur Referenzzeit. Die genaue wahrgenommene Lippenbewegung wurde separat nicht bewertet.

24 Node-/Chromium-Tests und vier Python-Tests bestanden. Der native Pfad hat eine Eingabe mit externer Medien-URL abgewiesen. Ein zusätzlicher Drei-Sekunden-Export mit Standbild und SRT wurde fehlerfrei dekodiert. Im Langvideo wurde der Untertitel nach Minute vier über einen Pixelvergleich bestätigt. Darin enthalten sind Bestandsregressionen für Export, Audioimport, erneuten Export und Teilen, Autopilot-Bridge samt Authentifizierung und Abbruch, Projektvalidierung, Browserabläufe und lokale Freistellung. Die Geräteprüfung auf iPhone und die Animationsqualität mit offiziellen Assets stehen aus. Die Live-CORS-Anfrage an Commons antwortete per HTTP mit Status 200 und passendem Header. Der Aufruf aus Chromium in dieser Umgebung scheiterte beim Netzwerkabruf. Der Direktimport ist deshalb noch offen. Die eingesehenen FUZZ-SYNC-Ordner für Charaktere, Stimmen, Musik und Eingang waren leer. Alle Testmedien sind synthetisch und bleiben privat.

## Wirtschaftlichkeit

Zwei tatsächlich gerenderte Jobs bilden die Baselines, 24 Sekunden nativer Visualizer und neun Sekunden 720p-Chromium-Rig. Modellannahmen sind 45 W, 0,30 €/kWh, 0,20 €/Cloud-Stunde und 0,025 €/GB-Monat. Lineare Extrapolation einschließlich Startzeit des kurzen Tests. Ausgangsmedien, Betrieb, Redundanz, Transport, Spitzenlast und Mehrbenutzerbetrieb sind ausgenommen.

| Profil | Video-Minuten/Monat | Renderstunden | Ausgabe-GB | Strom € | Beispiel Cloud-Rechenzeit € |
| --- | ---: | ---: | ---: | ---: | ---: |
| Free | 1,5 | 0,002 | 0,002 | 0,000 | 0,000 |
| Casual | 11 | 0,093 | 0,020 | 0,001 | 0,019 |
| Moderate | 42 | 0,523 | 0,087 | 0,007 | 0,105 |
| Pro | 117 | 2,011 | 0,279 | 0,027 | 0,402 |
| Power User | 320 | 5,579 | 0,767 | 0,075 | 1,116 |

Die Zahlen sind Richtwerte für diese Jobs und keine Preise. Besonders für gleichzeitige Browserprozesse braucht eine gehostete Variante Messungen unter Dauerlast, getrennte Arbeitsverzeichnisse und verlässliche Speichergrenzen. Für Grafikprozessor, Energie und Rechnungsdaten fehlen reale Messwerte. Prozessbaum-RSS kann gemeinsamen Speicher mehrfach zählen und kurze Spitzen verfehlen.

## Reproduktion

Das Studio braucht einen statischen HTTP-Server, etwa `python3 -m http.server 3000` aus dem Repo-Verzeichnis. Die Anwendung liegt unter `/studio/`. Für die CLI-Pfade FFmpeg und FFprobe mit `libx264`, AAC, `showwaves` und dem Untertitelfilter installieren. Für Chromium-Automation Playwright lokal passend zur Chromium-Installation bereitstellen. Für Audiovergleich wird NumPy benötigt.

```sh
BROWSER_BIN=/usr/bin/chromium node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p phase6_cli_test.py
python3 scripts/phase-6/resource-monitor.py --report messung.json --artifact song.mp4 -- \
  python3 scripts/phase-6/long-music.py musik.wav song.mp4 --duration 245 --captions lyrics.srt
python3 scripts/open-fuzz/check-media.py song.mp4 musik.wav qc.json --probe 2 --probe 183 --probe 239
BROWSER_BIN=/usr/bin/chromium node scripts/render-local.mjs job.json ./medien browser-song --h264-aac
python3 scripts/phase-6/simulate.py einfache-messung.json 24 komplexe-messung.json 9
python3 scripts/phase-6/kokoro-cpu.py ./geprueftes-kokoro ipa.txt qa.wav
```

Der native Export schreibt eine neue Datei und prüft das Ergebnis vor der Übernahme. Die synthetische Musik kann mit `scripts/open-fuzz/reference.py` erneut erzeugt werden. Der private Prüfbestand enthält Aufträge, Cues, SRT, Rohmesswerte, Prüfsummen und Testproduktionen. Lizenzquellen und Revisionsangaben stehen im [Lizenzregister](lizenzen.md).
