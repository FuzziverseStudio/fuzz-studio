import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { pack, packageLimit, unpack } from './media-package.mjs';

const [, , command, source, target, destination, ...extra] = process.argv;
try {
  if (extra.length || !source || !target || !['pack', 'unpack'].includes(command) ||
    (command === 'pack') !== Boolean(destination)) {
    throw new Error('Aufruf: package-job.mjs pack AUFTRAG MEDIENORDNER PAKET.json | unpack PAKET.json NEUER_ORDNER');
  }
  if ((await stat(source)).size > (command === 'pack' ? 256 * 1024 : packageLimit + 512 * 1024)) throw new Error('Eingabedatei zu groß.');
  const data = JSON.parse(await readFile(source, 'utf8'));
  if (command === 'pack') await writeFile(destination, JSON.stringify(await pack(data, target)), { flag: 'wx', mode: 0o600 });
  else {
    await mkdir(target, { mode: 0o700 });
    await unpack(data, target);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
