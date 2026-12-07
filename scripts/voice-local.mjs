import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { voiceSettings } from '../studio/voice.mjs';

const run = promisify(execFile);

// A provider returns a local WAV. Additional providers must document their model rights.
export const fliteProvider = {
  id: 'flite-ffmpeg-v1',
  async synthesize(text, config, output, folder) {
    await writeFile(join(folder, 'line.txt'), text, { mode: 0o600 });
    const changeSpeed = config.rate / config.pitch;
    const filter = `aresample=24000,asetrate=${Math.round(24000 * config.pitch)},aresample=24000,atempo=${changeSpeed.toFixed(5)},apad=pad_dur=${config.pause}`;
    await run('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', `flite=textfile=line.txt:voice=${config.voice}`,
      '-af', filter, '-c:a', 'pcm_s16le', output], { cwd: folder, timeout: 30000 });
  },
};

export async function makeVoice(line, profiles, cache, output, provider = fliteProvider) {
  if (typeof line.text !== 'string' || !line.text.trim() || line.text.length > 180) throw new Error('Dialogtext: 1–180 Zeichen erwartet.');
  const personal = Object.hasOwn(profiles, line.speaker) ? profiles[line.speaker] : {};
  const settings = voiceSettings(line.speaker, { ...personal, ...(line.pause === undefined ? {} : { pause: line.pause }) }, line.emotion);
  const fingerprint = createHash('sha256').update(JSON.stringify([provider.id, line.text, settings])).digest('hex');
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const entry = join(cache, fingerprint + '.wav');
  try {
    await stat(entry);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const folder = await mkdtemp(join(tmpdir(), 'fuzz-voice-'));
    try {
      const file = join(folder, 'voice.wav');
      await provider.synthesize(line.text, settings, file, folder);
      try { await copyFile(file, entry, constants.COPYFILE_EXCL); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    } finally { await rm(folder, { force: true, recursive: true }); }
  }
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', entry], { timeout: 10000 });
  const duration = Number(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0 || duration > line.maximum + .02) {
    throw new Error(`${line.media}: WAV dauert ${duration.toFixed(2)} s, Drehbuchfenster ${line.maximum} s. Passe Text oder Fenster an.`);
  }
  await copyFile(entry, output, constants.COPYFILE_EXCL);
  return duration;
}
