import { readFile,writeFile } from 'node:fs/promises';
import { checkCaptions,readCaptions,writeCaptions } from '../../studio/captions.mjs';
try {
  const [input,output,...extra] = process.argv.slice(2);
  if (!input || !output || extra.length) throw new Error('Aufruf: captions-cli.mjs EINGABE.(srt|vtt|json) AUSGABEPRAEFIX');
  const contents = await readFile(input,'utf8');
  let cues;
  if (input.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(contents);
    cues = checkCaptions(Array.isArray(data) ? data : data.segments);
    for (const cue of cues) if (cue.review) console.error(`Prüfen bei ${cue.start.toFixed(2)} s: ${cue.text}`);
  } else cues = readCaptions(contents);
  for (const kind of ['srt','vtt']) await writeFile(`${output}.${kind}`,writeCaptions(cues,kind),{flag:'wx'});
  console.log(`${cues.length} Untertitel exportiert.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
