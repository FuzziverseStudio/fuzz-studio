# FuzzVoice · lokale Stimmen

Für den Abnahmeclip wurde das bereits verfügbare FFmpeg mit seinem Flite-Filter verwendet. `scripts/voice-local.mjs` definiert einen Provider, der zu Text und Stimmparametern eine lokale PCM-WAV-Datei liefert. Die vier Profile Kage, Nyx, Fuzzy und Lord Fuzzy sind synthetische Presets und keine Klone realer Stimmen. Der Browser speichert bearbeitete Profile in seinem lokalen Speicher. **Profile als JSON speichern** exportiert eine Konfiguration für den lokalen Drehbuch-Runner.

Tempo, Tonhöhe und Nachpause sind in jedem Profil einstellbar. Emotionen sind Presets für Tempo und Tonhöhe. Der lokale Runner hängt eine WAV-Nachpause an und prüft das Zeitfenster. Falls ein Dialog länger ist als vorgesehen, meldet er die Länge und fordert eine Korrektur des Drehbuchs. Der Audio-Cache ist nach Provider, Text und Einstellungen adressiert. Für Wiederverwendung über mehrere Aufträge `FUZZ_VOICE_CACHE` auf einen privaten lokalen Ordner setzen. Vorhandene WAV-Dateien können in Dialogzeilen über `media` referenziert werden.

Die Browser-Sprachprobe verwendet ausschließlich vom Browser als lokal ausgewiesene Systemstimmen. Sie testet Text, Tempo und Tonhöhe. Sie erzeugt keine WAV-Datei und verwendet nicht automatisch das Flite-Modell. Wenn das System keine lokale Stimme meldet, zeigt die App einen Hinweis.

## Eignung und Lizenz

| Option | Bewertung |
| --- | --- |
| Flite via FFmpeg | CPU-basierter, ressourcenschonender und im Abnahmeclip getesteter Pfad. Die verwendeten integrierten Stimmen sind US-englisch. Das Projekt nennt BSD-ähnliche Bedingungen für den Kern und erlaubt kommerzielle Verwendung der Software unter den Lizenzauflagen. Bei Weiterverteilung sind die vollständigen Komponenten- und Stimmhinweise zu prüfen. Dieses Repository bündelt keine Binärdateien oder Stimmgewichte. [Flite-Lizenz](https://github.com/festvox/flite/blob/master/COPYING) |
| Piper | Geeigneter Kandidat für natürlicheres Deutsch auf einer CPU mit ONNX Runtime. Die aktuelle Engine steht unter GPL-3.0. Vor kommerzieller Verwendung eines konkreten Modells dessen Model Card und Rechte an Trainingsstimmen prüfen. Engine-Lizenz und Modelllizenz sind getrennt. Es wurde kein Modell heruntergeladen, installiert oder freigegeben. [Engine-Lizenz](https://github.com/OHF-Voice/piper1-gpl/blob/main/COPYING) · [Stimmdokumentation](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md) |
| eSpeak NG | Lokaler GPL-3.0-Kandidat für verständliches Deutsch und Phonemdaten, mit hörbar synthetischer Stimme. In Phase 4 nicht installiert oder getestet. [Lizenz](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING) |
| Rhubarb Lip Sync | Offline-Kandidat für automatische Mundform-Cues. Das Projekt nennt MIT mit separaten Hinweisen für Komponenten. Der englische Erkennungsmodus und die sprachunabhängige phonetische Variante müssen mit realem deutschen Material verglichen werden. Phase 4 importiert bereits manuell oder extern vorbereitete Mundform-Cues. Rhubarb ist noch kein eingebauter Erkennungsdienst. [Lizenz und Hinweise](https://github.com/DanielSWolf/rhubarb-lip-sync/blob/master/LICENSE.md) |

Voice Cloning ist deaktiviert. Für eine spätere Freigabe müssen Einwilligung für die Referenzstimme, Verwendungszweck und Lizenz des konkreten Modells geklärt sein.

## Hardware

Getestet auf Linux mit drei verfügbaren CPU-Kernen, Node.js 24.22.3, Chromium 156 und FFmpeg 7.1.5 mit libflite, libx264 und AAC-Encoder. Ein separater GPU-Dienst war nicht erforderlich. Für den lokalen Einstieg sind 8 GB RAM eine praktische Empfehlung, keine gemessene Mindestanforderung. Speicher und Laufzeit steigen mit Auflösung, Audiolänge und Zahl der Medien. Auf einem iPhone laufen Import, Browser-Vorschau und der bestehende Live-Export. Die FFmpeg-/Flite-Werkzeuge laufen auf dem Rechner oder einer verfügbaren Entwicklungsumgebung.
