"""FFmpeg streaming music-video renderer. Never needs a browser or holds a video Blob."""
import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

DIMENSIONS = {480:(854,480),720:(1280,720),1080:(1920,1080)}
CLOCK = r'[0-9]{2}:[0-5][0-9]:[0-5][0-9],[0-9]{3}'
TIMECODE = re.compile(f'({CLOCK}) --> ({CLOCK})')


def dimensions(size, ratio):
    wide, short = DIMENSIONS[size]
    return (short,wide) if ratio == "9:16" else (short,short) if ratio == "1:1" else (wide,short)


def ffprobe(path, streams=False):
    fields = ["-show_streams"] if streams else ["-select_streams","a:0","-show_streams"]
    return json.loads(subprocess.check_output(["ffprobe","-v","error","-protocol_whitelist","file",*fields,"-show_format","-of","json",str(path)],timeout=30))


def captions_bytes(path):
    if path.stat().st_size>256000:
        raise ValueError("SRT-Datei zu groß.")
    raw = path.read_text(encoding="utf-8-sig").replace("\r\n","\n").strip()
    if not raw:
        raise ValueError("Leere SRT-Datei.")
    clean = []
    for block in re.split(r"\n[\t ]*\n",raw):
        lines = block.splitlines()
        timing = TIMECODE.fullmatch(lines[1]) if len(lines) >= 3 else None
        if timing is None or not lines[0].isdigit():
            raise ValueError("Nur Standard-SRT mit nummerierten Zeitfenstern wird unterstützt.")
        if timing[1] >= timing[2]:
            raise ValueError("SRT-Ende muss nach dem Start liegen.")
        # Treat subtitle text as text. Strip ASS control sequences and XML-style cues.
        label = " ".join(lines[2:]).replace("{","(").replace("}",")").replace("\\","／")
        label = re.sub(r"<[^>]*>","",label).strip()
        if not label or len(label)>180:
            raise ValueError("Untertitel haben 1–180 Zeichen.")
        clean.append(f"{len(clean)+1}\n{lines[1]}\n{label}\n")
        if len(clean)>300:
            raise ValueError("Zu viele Untertitel (maximal 300).")
    return "\n".join(clean)


def render(args):
    input_path = args.input.resolve(strict=True)
    target = args.output.resolve()
    if target.suffix.lower()!=".mp4" or target.exists():
        raise ValueError("Ein neuer MP4-Dateiname ist erforderlich.")
    info = ffprobe(input_path)
    if not info.get("streams"):
        raise ValueError("Keine Audiospur gefunden.")
    nominal = float(info["streams"][0].get("duration") or info["format"].get("duration",0))
    duration = args.duration if args.duration is not None else nominal
    if not 1<=duration<=1200 or duration>nominal+.03:
        raise ValueError("Zulässig sind 1–1200 Sekunden, höchstens die Dauer der Quelle.")
    width,height=dimensions(args.resolution,args.format)
    wave_w = int(width*.82)//2*2
    wave_h = int(height*.24)//2*2
    threads = min(3,args.threads)
    with tempfile.TemporaryDirectory(prefix="fuzz-music-") as scratch:
        temp=Path(scratch)
        output=temp/"render.mp4"
        filters=[
            "[0:a]atrim=duration="+str(round(duration,3))+",asplit=2[listen][wave]",
            f"[wave]aformat=channel_layouts=mono,showwaves=s={wave_w}x{wave_h}:mode=cline:rate=30:colors=af75ff,format=rgba[layer]",
        ]
        if args.image:
            background=args.image.resolve(strict=True)
            if background.suffix.lower() not in {".jpg",".jpeg",".png",".webp"}:
                raise ValueError("Nur JPG, PNG oder WebP als Hintergrund zulässig.")
            if background.stat().st_size>16*1024*1024:
                raise ValueError("Bild größer als 16 MiB.")
            base=["-loop","1","-framerate","30","-protocol_whitelist","file","-i",str(background)]
            filters.append(f"[1:v]scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=0x100b1e,setsar=1,format=yuv420p[base]")
        else:
            base=["-f","lavfi","-i",f"color=c=0x100b1e:s={width}x{height}:r=30"]
            filters.append("[1:v]format=yuv420p[base]")
        final="[base][layer]overlay=(W-w)/2:(H-h)*0.63:shortest=1"
        if args.captions:
            (temp/"lyrics.srt").write_text(captions_bytes(args.captions),encoding="utf-8")
            final+=",subtitles=lyrics.srt:force_style='FontSize=21,Outline=2,Alignment=2,MarginV=25'"
        filters.append(final+",format=yuv420p[out]")
        command=["ffmpeg","-nostdin","-v","error","-progress","pipe:1","-nostats","-threads",str(threads),"-protocol_whitelist","file","-i",str(input_path),
                 *base,"-filter_complex_threads","2","-filter_complex",";".join(filters),"-map","[out]","-map","[listen]",
                 "-t",str(round(duration,3)),"-c:v","libx264","-threads",str(threads),"-preset","veryfast","-crf","23",
                 "-c:a","aac","-b:a","160k","-movflags","+faststart",str(output)]
        last=-1
        with subprocess.Popen(command,cwd=scratch,stdout=subprocess.PIPE,text=True) as proc:
            for line in proc.stdout:
                if line.startswith("out_time_us="):
                    value=line.partition("=")[2].strip()
                    if value.isdigit():
                        bucket=min(10,int(int(value)/duration/100000))
                        if bucket>last: print(f"progress {bucket*10}",flush=True);last=bucket
            if proc.wait():
                raise RuntimeError("FFmpeg-Export fehlgeschlagen.")
        result=ffprobe(output,True)
        video=next((s for s in result["streams"] if s["codec_type"]=="video"),{})
        audio=next((s for s in result["streams"] if s["codec_type"]=="audio"),{})
        actual=float(result["format"]["duration"])
        if (video.get("codec_name"),audio.get("codec_name"),video.get("width"),video.get("height"),video.get("avg_frame_rate"))!=(
            "h264","aac",width,height,"30/1") or abs(actual-duration)>.4:
            raise RuntimeError("Export bestand die technische Qualitätsprüfung nicht.")
        with tempfile.NamedTemporaryFile(dir=target.parent,prefix=".fuzz-export-") as destination:
            with output.open("rb") as source:shutil.copyfileobj(source,destination)
            destination.flush()
            try:os.link(destination.name,target)
            except FileExistsError:raise ValueError("Zieldatei existiert bereits.")
        if last < 10:
            print("progress 100",flush=True)
        print(json.dumps({"duration":actual,"requestedDuration":duration,"width":width,"height":height,
                          "fps":30,"video":"h264","audio":"aac","outputBytes":target.stat().st_size}))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path);parser.add_argument("output",type=Path)
    parser.add_argument("--resolution",type=int,choices=DIMENSIONS,default=480)
    parser.add_argument("--format",choices=["9:16","16:9","1:1"],default="16:9")
    parser.add_argument("--duration",type=float)
    parser.add_argument("--image",type=Path)
    parser.add_argument("--captions",type=Path)
    parser.add_argument("--threads",type=int,choices=[1,2,3],default=2)
    args=parser.parse_args()
    try:render(args)
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as error:parser.exit(1,f"{error}\n")


if __name__=="__main__":
    main()
