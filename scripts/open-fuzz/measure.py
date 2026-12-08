"""Measure elapsed time and sample process-tree memory from Linux /proc."""
import json
import resource
import subprocess
import sys
import time
from pathlib import Path


def sample(root):
    processes = {}
    memory = {}
    for entry in Path("/proc").iterdir():
        if not entry.name.isdecimal():
            continue
        try:
            values = {}
            for line in (entry / "status").read_text().splitlines():
                key, _, value = line.partition(":")
                if key in {"PPid", "VmRSS"}:
                    values[key] = int(value.split()[0])
            pid = int(entry.name)
            processes.setdefault(values["PPid"], []).append(pid)
            memory[pid] = values.get("VmRSS", 0)
        except (OSError, KeyError, ValueError):
            continue
    stack = [root]
    descendants = set()
    while stack:
        pid = stack.pop()
        if pid in descendants:
            continue
        descendants.add(pid)
        stack.extend(processes.get(pid, []))
    return sum(memory.get(pid, 0) for pid in descendants) / 1024


path, *command = sys.argv[1:]
started = time.monotonic()
peak = 0
with subprocess.Popen(command) as process:
    while process.poll() is None:
        peak = max(peak, sample(process.pid))
        time.sleep(.25)
usage = resource.getrusage(resource.RUSAGE_CHILDREN)
report = {"wallSeconds": round(time.monotonic() - started, 2),
          "sampledPeakProcessTreeRssMiB": round(peak, 1),
          "childUserSeconds": round(usage.ru_utime, 2),
          "childSystemSeconds": round(usage.ru_stime, 2),
          "exitCode": process.returncode}
Path(path).write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
sys.exit(process.returncode)
