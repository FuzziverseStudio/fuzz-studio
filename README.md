# fuzz-studio
AI-driven visual production engine by Fuzziverse Studio.

## FUZZYWARE ENGINE

Die Visual Engine verarbeitet Bild, optionalen Ton und einen Produktionsauftrag lokal im Browser. Für einen Demo-Clip kannst du direkt auf **Video exportieren** tippen.

1. Öffne die App auf dem iPhone direkt in einem aktuellen Safari.
2. Wähle bei Bedarf Bild, Audio und einen JSON-Auftrag. Mit **Vorschau starten** prüfst du den Clip.
3. Tippe auf **Video exportieren**. Lass Safari im Vordergrund und das Display eingeschaltet. Mit **Stopp** kannst du eine laufende Aufnahme als Teilvideo abschließen.
4. Tippe auf **Video teilen / speichern**. Wenn Safari das Teilen der Datei anbietet, zeigt iOS die verfügbaren Ziele. Ansonsten tippe auf **Video herunterladen** und suche nach der Datei in der Dateien-App unter **Downloads**.

Die App bevorzugt MP4 und nutzt je nach Browser WebM als Rückfall. Ob iOS einen Clip in Fotos importieren kann, hängt auch von den enthaltenen Codecs ab.

[Technische Analyse, Tests und Roadmap für Phase 1](docs/phase-1.md)

## Phase 2 · Visual Production Studio

Öffne auf einem Webserver die Route [`/studio/`](studio/index.html). Lade dort das **Nachrichtenstudio** für eine Demo oder füge eigene Bilder und Clips hinzu. Das klassische Studio ist weiterhin unter `/` erreichbar.

- [Entwicklungsberichte und Geräteprüfung](docs/phase-2.md)
- [Neural Fuzz Bridge und vollständige Beispiele](docs/produktionsformat-v1.md)
- [FuzzMotion-Machbarkeitsstudie](docs/fuzzmotion-studie.md)

## Phase 3 · Operation Evolution

Das neue Studio bietet Quick Studio, Professional Studio und die AI Production Bridge. Der klassische Einstieg bleibt unter `/` verfügbar.

- [Bestandsaufnahme, Entwicklungsplan und Freigabestand](docs/phase-3.md)
- [Bridge 2.0, JSON-Beispiele und lokaler Headless-Runner](docs/bridge-v2.md)

## Phase 4 · Operation Autopilot

Der lokale Produktionsablauf verbindet Drehbuch, Dialog-WAVs, Effekte, Medienpakete, Warteschlange und Export. Quick Studio, Professional Studio und AI Production Bridge bleiben erhalten.

- [Meilensteine, Abnahme und Geräteprüfung](docs/phase-4.md)
- [Bridge 3 und lokale Schnittstelle](docs/bridge-v3.md)
- [Sprachsynthese, Stimmen und Lizenzen](docs/fuzzvoice.md)

## Phase 5 · Operation Open Fuzz

FuzzVision erstellt lokale Spektrum-, Wellenform- und Lyric-Produktionen aus strukturierter Audioanalyse. Das Studio versteht weiterhin bestehende Auftragsversionen.

- [Installation und Wiederholung](docs/open-fuzz/start.md)
- [Abschlussbericht und Benchmarks](docs/open-fuzz/abschlussbericht.md)
- [Lizenzregister](docs/open-fuzz/lizenzregister.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Phase 6 · Open Fuzz

[Entwicklungsbericht, Prüfwerte und Reproduktion](docs/phase-6/bericht.md) · [Lizenzregister](docs/phase-6/lizenzen.md)
