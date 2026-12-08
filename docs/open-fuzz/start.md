# Open Fuzz lokal wiederholen

Der Browsermodus braucht keine Python- oder Modellinstallation. Vom Repository-Wurzelverzeichnis aus einen lokalen HTTP-Server starten, etwa mit `python3 -m http.server 8000 --bind 127.0.0.1`, und `http://127.0.0.1:8000/studio/` öffnen. Die optionalen Audio-, Bildquellen- und Sprachwerkzeuge laufen separat. Der Server bindet in diesem Beispiel nur an Loopback.

## Lokale Installation

Benötigt werden Node 24, Python 3.12, FFmpeg mit EBU-R128 und für MP4 mit libx264/AAC, FFprobe, Chromium und Playwright. Nutze das installierte Chromium oder installiere den offiziellen Playwright-Browser. Bei Paketen empfiehlt sich ein temporärer Ordner, damit das Repository keine Anbieterdateien erhält.

```sh
fuzz_env=$(mktemp -d)
npm install --prefix "$fuzz_env" playwright@1.62.1
export NODE_PATH="$fuzz_env/node_modules"
export BROWSER_BIN=/usr/bin/chromium
python3 -m venv "$fuzz_env/audio"
"$fuzz_env/audio/bin/pip" install numpy==2.3.5 scipy==1.17.0
```

## Referenz, Musikvideo und Qualitätscheck

```sh
fuzz_run=$(mktemp -d)
"$fuzz_env/audio/bin/python" scripts/open-fuzz/reference.py "$fuzz_run/reference.wav" 126
"$fuzz_env/audio/bin/python" scripts/open-fuzz/sound-lab.py "$fuzz_run/reference.wav" "$fuzz_run/analysis.json"
printf '%s\n' '{"media":"reference.wav","resolution":480,"format":"16:9","duration":125,"style":"spectrum"}' > "$fuzz_run/options.json"
node scripts/open-fuzz/plan-music.mjs "$fuzz_run/analysis.json" "$fuzz_run/options.json" "$fuzz_run/job"
python3 scripts/open-fuzz/measure.py "$fuzz_run/resources.json" \
  node scripts/render-local.mjs "$fuzz_run/job.json" "$fuzz_run" "$fuzz_run/open-fuzz" --h264-aac
"$fuzz_env/audio/bin/python" scripts/open-fuzz/check-media.py "$fuzz_run/open-fuzz.mp4" \
  "$fuzz_run/reference.wav" "$fuzz_run/quality.json" --probe 1.5 --probe 119
```

Alternativ in **AI Production Bridge → FuzzVision** den Song als lokales Medium registrieren. Analyse, Song, Stil und Dauer auswählen und **Musikvideo planen** tippen. Exportauflösung und Seitenverhältnis werden aus dem aktuellen Projekt übernommen. Für Lyrics eine eigene SRT- oder VTT-Datei hinzufügen. Für einen Ausschnitt übergibst du in den Optionen `start` in Songsekunden. Der Qualitätscheck benötigt dann `--source-offset` mit exakt demselben Wert. Die Laufzeitgrenze für einen einzelnen Browserjob liegt bei 180 Sekunden.

```sh
node scripts/open-fuzz/captions-cli.mjs vorhandene-lyrics.srt "$fuzz_run/lyrics"
node scripts/open-fuzz/commons.mjs search 'city skyline filetype:bitmap incategory:"CC-Zero"'
node scripts/open-fuzz/commons.mjs import 36018638 "$fuzz_run"
```

Der Commons-Adapter schreibt Bild und `.source.json` in denselben Ordner. Wähle die Bilddatei über den normalen Medienimport, oder verwende den geprüften lokalen Dateinamen als `image` im Musikvideoplan. In Umgebungen mit obligatorischem HTTPS-Proxy kann Node 24 mit `NODE_USE_ENV_PROXY=1` auf die bestehende Proxykonfiguration zugreifen. Ein Abruf ohne Netzwerk kann sauber scheitern, der Offline-Editor bleibt nutzbar.

## Optionale Sprache und Rigging

Der getestete Speech-Adapter benötigt lokal installiertes faster-whisper 1.2.1, einen freigegebenen Modelldatensatz und FFmpeg. Im Test wurde CPU INT8 mit der [geprüften englischen tiny.en-Revision](https://huggingface.co/Systran/faster-whisper-tiny.en/tree/0d3d19a32d3338f10357c0889762bd8d64bbdeba) verwendet. SHA-256 für `model.bin` lautet `1a5afae06a4db91c975c9a9d78be5cc110ee4ea022ad57d55492e4550e936b2a`. `config.json`, `tokenizer.json` und `vocabulary.txt` derselben Revision lokal ablegen. Zusätzliche Sprachmodelle werden durch den Runner weder installiert noch geladen, sofern die Dateien fehlen.

```sh
HF_HUB_OFFLINE=1 python3 scripts/open-fuzz/transcribe-local.py ./tiny.en ./dialog.wav "$fuzz_run/sprache.json" --language en
node scripts/open-fuzz/captions-cli.mjs "$fuzz_run/sprache.json" "$fuzz_run/sprache"
rhubarb -f json -o "$fuzz_run/mund-roh.json" ./dialog.wav
node scripts/open-fuzz/lip-cues.mjs "$fuzz_run/mund-roh.json" "$fuzz_run/visemes.json" 0.3
```

Transkript und Wortmarken manuell gegenhören. Mit `review` markierte Stellen gelten als unsicher. Gesangsauswertung erst nach Vergleich mit freigegebenen Lyrics. Die Mund-Cues lassen sich als `visemes` einer Figur einsetzen. Für zwei Figuren verweist `scene.cast` auf zwei unabhängig positionierte Rig-IDs. Bildteile bleiben offizielle lokale Dateien oder ausdrücklich markierte Testassets.

```sh
node scripts/open-fuzz/capabilities.mjs
node --test --test-concurrency=1 tests/*.test.cjs
```

Die bestehende sichere Loopback-Bridge ist in [Bridge 3.0](../bridge-v3.md) beschrieben. Die [Abschlussmessungen](abschlussbericht.md) und das [Lizenzregister](lizenzregister.md) unterscheiden lokale Experimente, vorausgewählte Kandidaten und freigegebene Laufzeitpfade.
