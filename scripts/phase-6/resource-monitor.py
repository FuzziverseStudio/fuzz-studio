"""Measure one local renderer on Linux; unavailable counters are explicit nulls."""
import argparse
import json
import os
import resource
import shutil
import signal
import subprocess
import time
from pathlib import Path


def proc_tree(root):
    parents={}
    stats={}
    for entry in Path("/proc").iterdir():
        if not entry.name.isdecimal():
            continue
        try:
            values = dict(line.split(":",1) for line in (entry/"status").read_text().splitlines() if ":" in line)
            pid=int(entry.name)
            parent=int(values["PPid"])
            start=(entry/"stat").read_text().rsplit(")",1)[1].split()[19]
            rss=int(values.get("VmRSS","0 kB").split()[0])
            stat_io={}
            try:
                stat_io={k:int(v) for k,v in [line.split(":") for line in (entry/"io").read_text().splitlines()]}
            except (OSError,ValueError):
                pass
            stats[pid]=((pid,start),rss,stat_io.get("read_bytes"),stat_io.get("write_bytes"))
            parents.setdefault(parent,[]).append(pid)
        except (OSError,KeyError,ValueError,IndexError):
            continue
    stack=[root]
    seen=set()
    found=[]
    while stack:
        pid=stack.pop()
        if pid in seen:continue
        seen.add(pid)
        if pid in stats:found.append(stats[pid])
        stack.extend(parents.get(pid,[]))
    return found


def gpu_snapshot():
    if not shutil.which("nvidia-smi"):return None
    try:
        out=subprocess.check_output(["nvidia-smi","--query-gpu=index,utilization.gpu,memory.used",
                                     "--format=csv,noheader,nounits"],text=True,timeout=2,stderr=subprocess.DEVNULL)
        return [{"index":int(i),"busyPercent":int(u),"usedMiB":int(m)}
                for i,u,m in (line.split(",") for line in out.strip().splitlines())]
    except (OSError,ValueError,subprocess.SubprocessError):return None


def number_file(path):
    try:return int(Path(path).read_text().strip())
    except (OSError,ValueError):return None


def run(args):
    started=time.monotonic()
    largest=0
    statistics={}
    max_gpu={}
    next_gpu=0
    available_before=shutil.disk_usage(args.report.parent).free
    code=1
    with subprocess.Popen(args.command,start_new_session=True) as process:
        try:
            while process.poll() is None:
                rows=proc_tree(process.pid)
                largest=max(largest,sum(row[1] for row in rows))
                for identity,_,reads,writes in rows:
                    if reads is not None and writes is not None: statistics[identity]=(reads,writes)
                elapsed=time.monotonic()-started
                if elapsed>=next_gpu:
                    for sample in gpu_snapshot() or []:
                        data=max_gpu.setdefault(sample["index"],[0,0])
                        data[0]=max(data[0],sample["busyPercent"])
                        data[1]=max(data[1],sample["usedMiB"])
                    next_gpu=elapsed+2
                if elapsed>args.timeout:raise TimeoutError("Zeitlimit der Ressourcenprüfung erreicht.")
                time.sleep(.25)
            code=process.returncode
        except (KeyboardInterrupt,TimeoutError) as error:
            try:os.killpg(process.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            process.wait()
            print(str(error))
            code=124
    usage=resource.getrusage(resource.RUSAGE_CHILDREN)
    elapsed=time.monotonic()-started
    result={
      "schema":1,"wallSeconds":round(elapsed,2),
      "cpu":{"userSeconds":round(usage.ru_utime,2),"systemSeconds":round(usage.ru_stime,2),
             "meanUsedCores":round((usage.ru_utime+usage.ru_stime)/max(elapsed,.01),3),
             "affinityCores":len(os.sched_getaffinity(0)) if hasattr(os,"sched_getaffinity") else os.cpu_count()},
      "memory":{"peakProcessTreeRssMiB":round(largest/1024,1),"cgroupLimitBytes":number_file("/sys/fs/cgroup/memory.max")},
      "disk":{"sampledReadBytes":sum(v[0] for v in statistics.values()) if statistics else None,
              "sampledWriteBytes":sum(v[1] for v in statistics.values()) if statistics else None,
              "freeBytesDelta":shutil.disk_usage(args.report.parent).free-available_before,
              "outputBytes":args.artifact.stat().st_size if args.artifact and args.artifact.is_file() else None},
      "gpu":{"scope":"device-wide, NVIDIA, sampled" if max_gpu else None,
             "measured":[{"index":i,"peakBusyPercent":v[0],"peakUsedMiB":v[1]} for i,v in sorted(max_gpu.items())] or None},
      "billing":{"measuredChargeEur":None,"energyKwh":None,"comparisonUsesHypotheticalRates":True},
      "exitCode":code}
    with args.report.open("x",encoding="utf-8") as file:json.dump(result,file,indent=2);file.write("\n")
    print(json.dumps(result))
    return code


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report",type=Path,required=True)
    parser.add_argument("--artifact",type=Path)
    parser.add_argument("--timeout",type=float,default=600)
    parser.add_argument("command",nargs=argparse.REMAINDER)
    args=parser.parse_args()
    if args.command and args.command[0]=="--":args.command=args.command[1:]
    if not args.command or args.report.exists() or not 1<=args.timeout<=3600:parser.error("Neuer Bericht und gültiger lokaler Befehl erforderlich.")
    raise SystemExit(run(args))
