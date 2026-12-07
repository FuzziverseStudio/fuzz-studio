import { copyFile, mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { direct } from '../studio/director.mjs';
import { prepareJob } from '../studio/bridge.mjs';
import { soundWav } from '../studio/sounds.mjs';
import { makeVoice } from './voice-local.mjs';

const [scriptFile, sourceDir, outputDir, profilesFile, ...extra] = process.argv.slice(2);
try {
  if (!scriptFile || !sourceDir || !outputDir || extra.length) throw new Error('Aufruf: node scripts/prepare-script.mjs DREHBUCH QUELLORDNER ZIELORDNER [STIMMEN.json]');
  if ((await stat(scriptFile)).size > 256 * 1024) throw new Error('Drehbuch ist größer als 256 KB.');
  const source = await realpath(sourceDir);
  const target = resolve(outputDir);
  const profiles = profilesFile ? JSON.parse(await readFile(profilesFile, 'utf8')) : {};
  const { job, dialogue, soundIds } = direct(JSON.parse(await readFile(scriptFile, 'utf8')));
  const expanded = prepareJob(job);
  await mkdir(target, { mode: 0o700 });
  const generated = new Set(dialogue.map(line => line.media));
  for (const id of soundIds) generated.add(`fuzz-${id}.wav`);
  const names = new Set([
    ...expanded.scenes.flatMap(shot => [shot.media, ...shot.layers.map(layer => layer.media), ...Object.values(shot.rig?.parts ?? {})]),
    ...expanded.audio.map(track => track.media),
  ].filter(Boolean));
  for (const name of names) {
    if (generated.has(name)) continue;
    const real = await realpath(join(source, name));
    if (dirname(real) !== source || basename(real) !== name || !(await stat(real)).isFile()) throw new Error(`Ungültiger Medienpfad: ${name}`);
    await copyFile(real, join(target, name), constants.COPYFILE_EXCL);
  }
  for (const line of dialogue) {
    const duration = await makeVoice(line, profiles, resolve(process.env.FUZZ_VOICE_CACHE ?? join(target, 'voice-cache')), join(target, line.media));
    console.error(`${line.media} · ${duration.toFixed(2)} s`);
  }
  for (const id of soundIds) await writeFile(join(target, `fuzz-${id}.wav`), soundWav(id), { flag: 'wx' });
  await writeFile(join(target, 'job.json'), JSON.stringify(job, null, 2) + '\n', { flag: 'wx' });
  console.log(join(target, 'job.json'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
