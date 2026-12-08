"""Model-free technical QC and musical alignment against a known reference."""
import argparse
import json
import subprocess
from pathlib import Path
import numpy as np


def probe(path):
    return json.loads(subprocess.check_output(["ffprobe","-v","error","-count_frames","-show_streams","-show_format","-of","json",str(path)]))


def decode(path):
    data = subprocess.check_output(["ffmpeg","-v","error","-i",str(path),"-vn","-ac","1","-ar","16000","-f","s16le","-"])
    return np.frombuffer(data,dtype="<i2").astype(np.float64)/32768


def measure(rendered, original, second, source_offset):
    second_sample = round(second*16000)
    source_sample = round((second+source_offset)*16000)
    reference = original[source_sample:source_sample+11200]
    left = max(0,second_sample-3200)
    candidate = rendered[left:second_sample+3200+len(reference)]
    if not len(reference) or len(candidate)<len(reference):
        raise ValueError("Referenzfenster liegt außerhalb des Audios.")
    nfft = 1 << (len(candidate)+len(reference)-1).bit_length()
    crossed = np.fft.irfft(np.fft.rfft(candidate,nfft)*np.fft.rfft(reference[::-1],nfft),nfft)
    score = crossed[len(reference)-1:len(candidate)]
    energy = np.cumsum(np.r_[0,candidate**2])
    variance = energy[len(reference):]-energy[:-len(reference)]
    score = score / np.sqrt(np.maximum(variance*np.dot(reference,reference),1e-12))
    peak = int(np.argmax(score))
    return {"at":second,"offsetMs":round((left+peak-second_sample)/16,2),"correlation":round(float(score[peak]),3)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video",type=Path)
    parser.add_argument("reference",type=Path)
    parser.add_argument("result",type=Path)
    parser.add_argument("--source-offset",type=float,default=0)
    parser.add_argument("--probe",type=float,action="append",required=True)
    args = parser.parse_args()
    meta = probe(args.video)
    video = next(stream for stream in meta["streams"] if stream["codec_type"]=="video")
    audio = next(stream for stream in meta["streams"] if stream["codec_type"]=="audio")
    if (video["codec_name"],audio["codec_name"],video["avg_frame_rate"]) != ("h264","aac","30/1"):
        raise ValueError("Erwartet: H.264/AAC mit 30 Ausgabebildern pro Sekunde")
    if "mp4" not in meta["format"]["format_name"].split(","):
        raise ValueError("Container ist kein MP4")
    reference = decode(args.reference)
    rendered = decode(args.video)
    sync = [measure(rendered,reference,time,args.source_offset) for time in args.probe]
    if any(sample["correlation"]<.4 or abs(sample["offsetMs"])>170 for sample in sync):
        raise ValueError(f"Unzureichende Audioausrichtung: {sync}")
    subprocess.run(["ffmpeg","-nostdin","-v","error","-xerror","-i",str(args.video),"-fps_mode","passthrough","-f","null","-"],check=True)
    result = {"duration":float(meta["format"]["duration"]),"frames":int(video["nb_read_frames"]),
              "resolution":[video["width"],video["height"]],"bytes":args.video.stat().st_size,
              "profile":video["profile"],"audioProfile":audio["profile"],"streamDurationDiffMs":
              round(1000*(float(video["duration"])-float(audio["duration"])),2),"sync":sync}
    with args.result.open("x",encoding="utf-8") as file:
        json.dump(result,file,indent=2);file.write("\n")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
