"""Experimental, offline Kokoro ONNX provider for English IPA-authored QA clips."""
import argparse
import hashlib
import json
import wave
from pathlib import Path

EXPECTED = {
    "model.onnx":"fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
    "af_heart.bin":"d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
    "vocab.json":"5abb01e2403b072bf03d04fde160443e209d7a0dad49a423be15196b9b43c17f",
}


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file,"sha256").hexdigest()


def synthesize(model, ipa, destination, speed):
    if not .75 <= speed <= 1.3:
        raise ValueError("Sprechtempo zwischen 0,75 und 1,3 erwartet.")
    if not ipa or len(ipa)>510:
        raise ValueError("Englische IPA-Zeile mit 1–510 Zeichen erwartet.")
    for name,pin in EXPECTED.items():
        path=model/name
        if not path.is_file() or digest(path)!=pin:
            raise ValueError(f"{name} fehlt oder hat eine andere Prüfsumme. Es erfolgt kein Download.")
    import numpy as np
    import onnxruntime as ort
    vocab=json.loads((model/"vocab.json").read_text(encoding="utf-8"))["vocab"]
    invalid=sorted(set(ipa)-vocab.keys())
    if invalid:
        raise ValueError("IPA-Zeichen nicht in dieser Kokoro-Version: " + "".join(invalid))
    tokens=[vocab[letter] for letter in ipa]
    style=np.fromfile(model/"af_heart.bin",dtype="<f4").reshape(-1,1,256)[len(tokens)]
    options=ort.SessionOptions()
    options.intra_op_num_threads=2
    options.inter_op_num_threads=1
    runtime=ort.InferenceSession(str(model/"model.onnx"),sess_options=options,providers=["CPUExecutionProvider"])
    audio=runtime.run(None,{"input_ids":np.array([[0,*tokens,0]],dtype=np.int64),
                            "style":style,"speed":np.array([speed],dtype=np.float32)})[0].reshape(-1)
    if not np.isfinite(audio).all() or len(audio)<2400 or np.max(np.abs(audio))<.003:
        raise ValueError("Das Modell gab kein verwendbares Signal zurück.")
    pcm=np.rint(np.clip(audio,-.98,.98)*32767).astype("<i2")
    with destination.open("xb") as file, wave.open(file,"wb") as wav:
        wav.setparams((1,2,24000,0,"NONE","not compressed"))
        wav.writeframes(pcm.tobytes())
    return {"sampleRate":24000,"samples":len(audio),"seconds":round(len(audio)/24000,3),
            "peak":round(float(np.max(np.abs(audio))),5),"voice":"af_heart","runtime":ort.__version__,"device":"CPU"}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model",type=Path);parser.add_argument("phonemes",type=Path);parser.add_argument("wav",type=Path)
    parser.add_argument("--speed",type=float,default=1)
    args=parser.parse_args()
    try:
        if args.phonemes.stat().st_size>8192: raise ValueError("IPA-Datei ist zu groß.")
        print(json.dumps(synthesize(args.model,args.phonemes.read_text(encoding="utf8").strip(),args.wav,args.speed)))
    except (OSError,ValueError,RuntimeError,ImportError) as error: parser.exit(1,f"{error}\n")
