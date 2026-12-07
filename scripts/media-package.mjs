import { basename, dirname, join } from 'node:path';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { prepareJob } from '../studio/bridge.mjs';

export const packageLimit = 48 * 1024 * 1024;
const mediaType = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.ogg': 'audio/ogg', '.flac': 'audio/flac',
};
function typeOf(name) {
  const match = /\.[a-z0-9]+$/i.exec(name);
  if (!match || !Object.hasOwn(mediaType, match[0].toLowerCase())) throw new Error(`Nicht unterstützte Paketdatei: ${name}`);
  return mediaType[match[0].toLowerCase()];
}
export function localFile(name) {
  if (typeof name !== 'string' || name.length > 200 || !name.trim() || /[\\/:\u0000-\u001f]/.test(name)
    || ['.', '..', 'job.json', 'status.json', 'status.tmp', 'worker.log', 'result.mp4'].includes(name.toLowerCase())) throw new Error('Ungültiger Paketdateiname.');
  return name;
}

export function inspectPackage(bundle) {
  if (bundle?.packageVersion !== 1 || !Array.isArray(bundle.media) || bundle.media.length > 128) {
    throw new Error('Medienpaket 1 mit höchstens 128 Dateien erwartet.');
  }
  let total = 0;
  const files = new Map();
  for (const item of bundle.media) {
    const name = localFile(item?.name);
    const base64 = item?.base64;
    if (typeof base64 !== 'string' || !base64.length || base64.length % 4 || files.has(name)) {
      throw new Error(`Ungültige oder doppelte Datei: ${name}`);
    }
    total += base64.length;
    if (total > packageLimit) throw new Error('Medienpaket überschreitet das Größenlimit.');
    if (/[^A-Za-z0-9+/=]/.test(base64) || /=/.test(base64.slice(0, -2))) throw new Error(`Ungültige Kodierung: ${name}`);
    const bytes = Buffer.from(base64, 'base64');
    if (!bytes.length || bytes.toString('base64') !== base64) throw new Error(`Ungültige Kodierung: ${name}`);
    files.set(name, { name, type: typeOf(name), bytes });
  }
  const project = prepareJob(bundle.job, files);
  return { project, files };
}

export async function pack(job, directory) {
  const project = prepareJob(job);
  const root = await realpath(directory);
  const names = new Set([
    ...project.scenes.flatMap(shot => [shot.media, ...shot.layers.map(layer => layer.media), ...Object.values(shot.rig?.parts ?? {})]),
    ...project.audio.map(track => track.media),
  ].filter(Boolean));
  let bytes = 0;
  const media = [];
  for (const name of names) {
    localFile(name);
    typeOf(name);
    const path = await realpath(join(root, name));
    if (dirname(path) !== root || basename(path) !== name) throw new Error(`Medienpfad außerhalb des Ordners: ${name}`);
    const file = await stat(path);
    bytes += Math.ceil(file.size / 3) * 4;
    if (!file.isFile() || bytes > packageLimit) throw new Error('Zu große oder ungültige Paketdatei.');
    media.push({ name, base64: (await readFile(path)).toString('base64') });
  }
  const bundle = { packageVersion: 1, job, media };
  inspectPackage(bundle);
  return bundle;
}

export async function unpack(bundle, directory) {
  const { files } = inspectPackage(bundle);
  for (const file of files.values()) {
    await writeFile(join(directory, file.name), file.bytes, { flag: 'wx', mode: 0o600 });
  }
  await writeFile(join(directory, 'job.json'), JSON.stringify(bundle.job), { flag: 'wx', mode: 0o600 });
}
