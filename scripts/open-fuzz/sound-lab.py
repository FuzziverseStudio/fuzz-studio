"""Local audio measurements and lightweight music hypotheses using FFmpeg and SciPy."""
import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

RATE = 22050
HOP = 220
NOTES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")


def run(args, timeout=90):
    return subprocess.run(args, capture_output=True, check=True, timeout=timeout)


def measure(path):
    probe = json.loads(run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_streams", "-show_format",
                            "-of", "json", path]).stdout)
    if not probe.get("streams"):
        raise ValueError("Keine Audiospur gefunden.")
    duration = float(probe["streams"][0].get("duration") or probe["format"].get("duration", 0))
    if not 0.1 <= duration <= 600:
        raise ValueError("Sound Lab analysiert Audio zwischen 0,1 und 600 Sekunden.")
    result = run(["ffmpeg", "-nostdin", "-hide_banner", "-i", path, "-map", "0:a:0", "-t", "601",
                  "-af", "astats=metadata=0:reset=0,ebur128=peak=true", "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-"])
    messages = result.stderr.decode(errors="replace")
    summary = messages.rsplit("Summary:", 1)[-1]
    def field(pattern, unit):
        match = re.search(rf"{pattern}:\s+([-\w.]+)\s+{unit}", summary)
        return float(match[1]) if match and match[1] not in {"-inf", "inf"} else None
    samples = np.frombuffer(result.stdout, dtype="<f4").reshape(-1, 2)
    if not samples.size or not np.isfinite(samples).all():
        raise ValueError("Keine gültigen Audiodaten dekodiert.")
    peak = float(np.max(np.abs(samples)))
    clipping = int(np.count_nonzero(np.abs(samples) >= .999))
    lufs = field(r"\bI", "LUFS")
    if peak < 1e-8:
        lufs = None
    source_levels = re.findall(r"Peak level dB:\s+(-?inf|-?\d+(?:\.\d+)?)", messages)
    source_peak = float(source_levels[-1]) if source_levels and source_levels[-1] not in {"inf", "-inf"} else None
    true_peak = field(r"Peak", "dBFS")
    loudness = {"integratedLufs": lufs, "loudnessRangeLu": field(r"\bLRA", "LU"),
                "truePeakDbtp": true_peak, "sourceSamplePeakDbfs": source_peak, "samplePeakDbfs": round(20*np.log10(peak), 2) if peak else None,
                "samplesAtOrAbove0999": clipping, "possibleClipping": clipping > 0
                or (source_peak is not None and source_peak >= -.009)
                or (true_peak is not None and true_peak >= 0)}
    return samples, loudness


def rhythm(magnitude, energy):
    if magnitude.shape[1] < 180 or np.max(energy) < 1e-5:
        return None, []
    logged = np.log1p(150 * magnitude)
    onset = np.maximum(0, np.diff(logged, axis=1, prepend=logged[:, :1])).mean(axis=0)
    onset = signal.savgol_filter(onset, 7, 2)
    maximum = float(np.max(onset))
    if maximum <= 1e-6:
        return None, []
    candidates, _ = signal.find_peaks(onset, prominence=max(maximum * .13, 1e-6), distance=24)
    if len(candidates) < 4:
        return None, []
    intervals = np.diff(candidates) * HOP / RATE
    period = float(np.median(intervals))
    if not .27 <= period <= 1.1:
        return None, []
    tolerance = max(.035, .12 * period)
    regular = float(np.mean(np.abs(intervals - period) < tolerance))
    if regular < .58:
        return None, []
    # Measured peaks, not an extrapolated metronome.
    beats = [round(float(frame * HOP / RATE), 3) for frame in candidates]
    return {"bpm": round(60 / period, 2), "regularity": round(regular, 3), "method": "spectral-flux regular pulse"}, beats


def key_guess(frequencies, magnitude):
    chosen = (frequencies >= 65) & (frequencies <= 2100)
    weights = np.mean(magnitude[chosen] ** 2, axis=1)
    if np.sum(weights) < 1e-8:
        return None
    pitch = np.round(69 + 12 * np.log2(frequencies[chosen] / 440)).astype(int) % 12
    chroma = np.zeros(12)
    np.add.at(chroma, pitch, weights)
    if np.count_nonzero(chroma > max(chroma) * .11) < 3:
        return None
    options = []
    for tonic in range(12):
        for mode, scale, third in [("major", [0,2,4,5,7,9,11], 4), ("minor", [0,2,3,5,7,8,10], 3)]:
            membership = chroma[(tonic + np.asarray(scale)) % 12].sum()
            score = membership + .45 * chroma[tonic] + .25 * chroma[(tonic + third) % 12] + .2 * chroma[(tonic + 7) % 12]
            options.append((float(score), tonic, mode))
    best, second = sorted(options, reverse=True)[:2]
    contrast = (best[0] - second[0]) / chroma.sum()
    if contrast < .025:
        return None
    return {"name": NOTES[best[1]], "mode": best[2], "contrast": round(float(contrast), 3), "estimateOnly": True}


def analyze(path):
    stereo, loudness = measure(path)
    # A power-weighted mono view avoids cancellation from opposed stereo phases.
    left, right = stereo.T
    mono = stereo.mean(axis=1)
    if np.mean(mono ** 2) < .15 * np.mean(stereo ** 2):
        mono = left if np.mean(left ** 2) >= np.mean(right ** 2) else right
    freq, times, spectrum = signal.stft(mono, fs=RATE, nperseg=2048, noverlap=2048-HOP)
    mag = abs(spectrum)
    energy = np.sum(mag**2, axis=0)
    tempo, beats = rhythm(mag, energy)
    key_freq, _, segments = signal.stft(mono, fs=RATE, nperseg=min(8192, len(mono)),
                                      noverlap=min(6144, int(len(mono)*.75)))
    key = key_guess(key_freq, abs(segments))
    sample_seconds = len(stereo) / RATE
    waveform = []
    for second in range(int(np.ceil(sample_seconds * 4))):
        chunk = stereo[second * RATE // 4:(second + 1) * RATE // 4]
        if len(chunk):
            waveform.append([round(float(np.min(chunk)), 4), round(float(np.max(chunk)), 4)])
    band_edges = (30, 70, 120, 200, 320, 500, 800, 1250, 2000, 3200, 5000, 8000, 11025)
    bands = np.array([np.sqrt(np.mean(mag[(freq >= lo) & (freq < hi)]**2, axis=0))
                      for lo, hi in zip(band_edges, band_edges[1:])])
    frames = []
    for start in range(0, len(times), 10):
        sample = np.mean(bands[:, start:start+10], axis=1)
        frames.append([round(float(np.clip((20*np.log10(max(x,1e-8))+68)/62,0,1)), 4) for x in sample])
    ranges = []
    for start in range(0, len(mono), 4 * RATE):
        chunk = mono[start:start+4*RATE]
        rms = np.sqrt(np.mean(chunk ** 2))
        ranges.append({"start": round(start/RATE, 3), "end": round(min(sample_seconds,(start+4*RATE)/RATE), 3),
                       "rmsDbfs": round(float(20*np.log10(max(rms,1e-8))), 2)})
    highlights = sorted(ranges, key=lambda x:x["rmsDbfs"], reverse=True)[:3]
    return {"version":1,"duration":round(sample_seconds,3),"sampleRate":RATE,"loudness":loudness,"tempo":tempo,
            "beats":beats,"keyEstimate":key,"energyWindows":ranges,"highlightCandidates":highlights,
            "waveform":{"stepSeconds":.25,"peaks":waveform},"spectrum":{"stepSeconds":round(10*HOP/RATE,7),
            "bandEdgesHz":band_edges,"frames":frames}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    try:
        report = analyze(str(args.input.resolve(strict=True)))
        with args.output.open("x", encoding="utf-8") as file:
            json.dump(report,file,ensure_ascii=False,separators=(",",":"),allow_nan=False)
            file.write("\n")
        print(json.dumps({k:report[k] for k in ("duration","loudness","tempo","keyEstimate")},ensure_ascii=False))
    except (OSError,ValueError, KeyError, subprocess.SubprocessError) as error:
        parser.exit(1,f"Audioanalyse fehlgeschlagen: {error}\n")


if __name__ == "__main__":
    main()
