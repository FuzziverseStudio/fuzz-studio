import { readFile, writeFile } from 'node:fs/promises';
import { readCaptions, writeCaptions } from '../../studio/captions.mjs';
import { makeMusicJob } from '../../studio/vision.mjs';
import { prepareJob } from '../../studio/bridge.mjs';
const [analysis, options, output, ...extra] = process.argv.slice(2);
try {
  if (!analysis || !options || !output || extra.length) throw new Error('Aufruf: plan-music.mjs ANALYSE.json OPTIONEN.json AUSGABEPRAEFIX');
  const settings = JSON.parse(await readFile(options, 'utf8'));
  if (settings.captionFile) settings.captions = readCaptions(await readFile(settings.captionFile, 'utf8'));
  const job = makeMusicJob(JSON.parse(await readFile(analysis, 'utf8')), settings);
  const expanded = prepareJob(job);
  await writeFile(output + '.json', JSON.stringify(job,null,2)+'\n',{flag:'wx'});
  if (job.subtitles.length) for (const kind of ['srt','vtt']) {
    await writeFile(output + '.' + kind, writeCaptions(job.subtitles,kind),{flag:'wx'});
  }
  console.log(JSON.stringify({scenes:expanded.scenes.length,seconds:expanded.scenes.reduce((n,shot)=>n+shot.duration,0),captions:job.subtitles.length}));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
