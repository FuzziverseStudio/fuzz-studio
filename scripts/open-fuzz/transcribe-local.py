"""Optional speech transcription using a preinstalled model directory and CPU only."""
import argparse
import json
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("audio", type=Path)
    parser.add_argument("result", type=Path)
    parser.add_argument("--language", default=None)
    args = parser.parse_args()
    if not (args.model / "model.bin").is_file() or not (args.model / "tokenizer.json").is_file():
        parser.exit(1, "Lokale Modellgewichte und tokenizer.json fehlen. Es findet kein Download statt.\n")
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError as error:
        parser.exit(1, f"Optionale Transkriptionsabhängigkeit fehlt: {error}\n")
    try:
        model = WhisperModel(str(args.model.resolve(strict=True)), device="cpu", compute_type="int8",
                             cpu_threads=2, local_files_only=True)
        audio = subprocess.run(["ffmpeg","-nostdin","-v","error","-i",str(args.audio.resolve(strict=True)),
                                "-map","0:a:0","-t","180.1","-ac","1","-ar","16000","-f","f32le","-"],
                               capture_output=True,check=True,timeout=60).stdout
        if not audio or len(audio) > 180 * 16000 * 4:
            raise ValueError("Keine Sprachdaten oder Datei länger als 180 Sekunden.")
        samples = np.frombuffer(audio,dtype="<f4")
        segments, info = model.transcribe(samples, language=args.language,
                                         beam_size=3, word_timestamps=True, condition_on_previous_text=False)
        lines = []
        for segment in segments:
            words = [{"word": word.word, "start": round(word.start,3), "end": round(word.end,3),
                      "probability": round(word.probability,3)} for word in (segment.words or [])]
            text = segment.text.strip()
            if text:
                lines.append({"start": round(segment.start,3), "end": round(segment.end,3),
                              "text": text, "words": words,
                              "review": segment.no_speech_prob > .45 or not words or any(w["probability"] < .6 for w in words)})
        with args.result.open("x", encoding="utf-8") as file:
            json.dump({"version":1,"kind":"speech-transcript","language":info.language,
                       "languageProbability":round(info.language_probability,3),
                       "segments":lines,"usage":"speech; verify singing manually"},file,indent=2,ensure_ascii=False)
            file.write("\n")
        print(f"{len(lines)} Sprachsegmente. Wortmarken sind Schätzungen.")
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as error:
        parser.exit(1, f"Transkription fehlgeschlagen: {error}\n")


if __name__ == "__main__":
    main()
