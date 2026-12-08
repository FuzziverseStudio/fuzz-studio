import { execFileSync } from 'node:child_process';
import { arch, availableParallelism, platform, totalmem } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';

function probe(program, args) {
  try {
    const out = execFileSync(program,args,{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']});
    return out.trim().split('\n')[0];
  } catch {
    return null;
  }
}
function limit() {
  try {
    const value = Number(readFileSync('/sys/fs/cgroup/memory.max','utf8').trim());
    if (Number.isFinite(value)) return Math.min(totalmem(),value);
  } catch { /* A non-Linux runtime may not expose cgroups. */ }
  return totalmem();
}
const nv = probe('nvidia-smi',['--query-gpu=name,memory.total','--format=csv,noheader']);
console.log(JSON.stringify({
  version:1,
  machine:{platform:platform(),arch:arch(),cpu:availableParallelism(),memoryLimitBytes:limit(),
    nvidia:nv,renderDeviceVisible:existsSync('/dev/dri/renderD128')},
  tools:{
    ffmpeg:probe('ffmpeg',['-version']),ffprobe:probe('ffprobe',['-version']),
    chromium:probe(process.env.BROWSER_BIN || 'chromium',['--version']),
    pythonAudio:probe('python3',['-c','import numpy,scipy; print(numpy.__version__,scipy.__version__)']),
    blender:probe('blender',['--version']), rhubarb:probe('rhubarb',['--version']),
  },
  optional:{
    gpuGeneration:{enabled:false, reason:'Kein geprüfter Generator wird automatisch aktiviert.'},
    automaticSpeechRecognition:{enabled:false, reason:'Keine Modellgewichte freigegeben oder gebündelt.'},
  },
},null,2));
