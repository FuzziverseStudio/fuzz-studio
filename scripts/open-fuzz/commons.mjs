import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const endpoint = 'https://commons.wikimedia.org/w/api.php';
const agent = 'FuzzStudio/1.0 (https://github.com/FuzziverseStudio/fuzz-studio)';
import { inspectCommons, commonsMaxBytes as maxBytes, commonsExtensions as extensions } from '../../studio/commons-metadata.mjs';
export { inspectCommons };

async function api(parameters) {
  const url = new URL(endpoint);
  for (const [key,value] of Object.entries({ action:'query', prop:'imageinfo', iiprop:'url|size|mime|timestamp|extmetadata',
    iiurlwidth:'440', format:'json', formatversion:'2', maxlag:'5', ...parameters })) {
    url.searchParams.set(key,value);
  }
  const response = await fetch(url,{headers:{'user-agent':agent},redirect:'error',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error(`Wikimedia meldet HTTP ${response.status}.`);
  const data = await response.json();
  if (data.error) throw new Error(`Wikimedia meldet ${data.error.code}.`);
  return data.query?.pages ?? [];
}

export async function searchCommons(query) {
  if (typeof query !== 'string' || !query.trim() || query.length > 120) throw new Error('Suchbegriff 1–120 Zeichen erwartet.');
  return (await api({generator:'search',gsrnamespace:'6',gsrlimit:'18',gsrsearch:query})).map(inspectCommons).filter(Boolean);
}

async function readOriginal(asset) {
  const response = await fetch(asset.original,{headers:{'user-agent':agent},redirect:'error',signal:AbortSignal.timeout(20000)});
  if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== asset.mime) {
    throw new Error(`Wikimedia-Download fehlgeschlagen (HTTP ${response.status} oder unerwarteter Medientyp).`);
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Download größer als 8 MiB.');
    chunks.push(chunk);
  }
  if (size !== asset.bytes) throw new Error('Die heruntergeladene Größe stimmt nicht mit der freigegebenen Dateiversion überein.');
  const bytes = Buffer.concat(chunks);
  const magic = asset.mime === 'image/png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : asset.mime === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
  if (!magic) throw new Error('Dateiheader entspricht dem Medientyp nicht.');
  return bytes;
}

export async function importCommons(id, folder) {
  if (!/^[1-9]\d{0,14}$/.test(String(id))) throw new Error('Numerische Wikimedia-pageId erwartet.');
  const [page] = await api({pageids:String(id)});
  const asset = inspectCommons(page);
  if (!asset) throw new Error('Keine eindeutig zugelassene Bildlizenz oder Dateigröße gefunden.');
  const bytes = await readOriginal(asset);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await mkdir(folder,{recursive:true});
  const filename = `${sha256}.${extensions.get(asset.mime)}`;
  const mediaPath = join(folder,filename);
  let duplicate = false;
  try { await writeFile(mediaPath,bytes,{flag:'wx',mode:0o600}); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!(await readFile(mediaPath)).equals(bytes)) throw new Error('Cache enthält abweichende Daten.');
    duplicate = true;
  }
  const provenance = {version:1, ...asset, filename, sha256, downloadedAt:new Date().toISOString()};
  const notice = join(folder,`${asset.pageId}-${sha256}.source.json`);
  try { await writeFile(notice,JSON.stringify(provenance,null,2)+'\n',{flag:'wx',mode:0o600}); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  return {mediaPath,notice,duplicate,provenance};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [action,value,folder,...extra] = process.argv.slice(2);
  try {
    let output;
    if (!extra.length && action === 'search' && value && !folder) output = await searchCommons(value);
    else if (!extra.length && action === 'import' && value && folder) output = await importCommons(value,folder);
    else throw new Error('Aufruf: commons.mjs search SUCHBEGRIFF | import PAGE-ID CACHEORDNER');
    console.log(JSON.stringify(output,null,2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
