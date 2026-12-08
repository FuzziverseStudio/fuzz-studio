import { readFile,writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const shapes = { A:'closed',B:'wide',C:'open',D:'open',E:'round',F:'round',G:'closed',H:'wide',X:'rest' };
export function mapLipCues(report, offset = 0) {
  if (!Array.isArray(report?.mouthCues) || !Number.isFinite(offset) || offset < 0) throw new Error('Rhubarb-JSON und ein gültiger Versatz erwartet.');
  let previous = 0;
  const cues = [];
  for (const item of report.mouthCues) {
    if (!item || !Object.hasOwn(shapes,item.value) || !Number.isFinite(item.start) || !Number.isFinite(item.end)
      || item.start < previous - .000001 || item.end <= item.start || item.end + offset > 60) {
      throw new Error('Ungültiger Mundform-Cue oder maximale Szenenlänge überschritten.');
    }
    const start = item.start + offset;
    const end = item.end + offset;
    const shape = shapes[item.value];
    const last = cues.at(-1);
    if (last?.shape === shape && Math.abs(last.end-start) < .001) last.end = end;
    else cues.push({start,end,shape});
    previous = item.end;
  }
  if (cues.length > 150) throw new Error('Mehr als 150 Mundform-Cues. Teile die Szene auf.');
  return cues;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [input,output,offset='0'] = process.argv.slice(2);
    if (!input || !output || process.argv.length > 5) throw new Error('Aufruf: lip-cues.mjs RHUBARB.json AUSGABE.json [VERSATZ]');
    const cues = mapLipCues(JSON.parse(await readFile(input,'utf8')),Number(offset));
    await writeFile(output,JSON.stringify(cues,null,2)+'\n',{flag:'wx'});
    console.log(`${cues.length} Mundform-Cues.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
