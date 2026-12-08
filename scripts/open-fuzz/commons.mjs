import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const endpoint = 'https://commons.wikimedia.org/w/api.php';
const agent = 'FuzzStudio/1.0 (https://github.com/FuzziverseStudio/fuzz-studio)';
const maxBytes = 8 * 1024 * 1024;
const licenses = [
  { path: '/publicdomain/zero/1.0/', id: 'CC0-1.0', requiresCredit: false },
  { path: '/licenses/by/4.0/', id: 'CC-BY-4.0', requiresCredit: true },
];
const extensions = new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']]);

function parseUrl(value) {
  try { return new URL(value); } catch { return null; }
}

function mediaUrl(value) {
  const url = parseUrl(value);
  if (!url || url.protocol !== 'https:' || url.host !== 'upload.wikimedia.org'
    || url.username || url.password || !url.pathname.startsWith('/wikipedia/commons/')) return null;
  url.search = '';
  url.hash = '';
  return url.href;
}

function plain(markup) {
  const entities = { amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ' };
  return String(markup ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole,name) => {
      if (!name.startsWith('#')) return entities[name.toLowerCase()] ?? whole;
      const number = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isInteger(number) && number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : whole;
    }).replace(/\s+/g,' ').trim().slice(0,600);
}

export function inspectCommons(page) {
  const info = page?.imageinfo?.[0];
  const metadata = info?.extmetadata;
  const license = parseUrl(metadata?.LicenseUrl?.value);
  if (!license || !['https:','http:'].includes(license.protocol) || license.host !== 'creativecommons.org') return null;
  const canonical = license.pathname.replace(/deed(?:\.[a-z-]+)?$/i,'');
  const rule = licenses.find(item => canonical === item.path || canonical === item.path.slice(0,-1));
  const file = mediaUrl(info.url);
  const author = plain(metadata.Artist?.value);
  const title = plain(page.title).replace(/^File:/,'');
  const requiredByProvider = String(metadata.AttributionRequired?.value ?? '').toLowerCase() === 'true';
  if (!Number.isSafeInteger(page.pageid) || !rule || !file || !title || !author || plain(metadata.Restrictions?.value)
    || !extensions.has(info.mime) || info.size > maxBytes || info.size < 1
    || !Number.isInteger(info.width) || !Number.isInteger(info.height) || info.width * info.height > 12000000) return null;
  const source = `https://commons.wikimedia.org/?curid=${page.pageid}`;
  const licenseUrl = `https://creativecommons.org${rule.path}`;
  const credit = plain(metadata.Attribution?.value) || author;
  return { pageId: page.pageid, title, author, source, sourceTimestamp: info.timestamp ?? null,
    license: rule.id, licenseUrl, attributionRequired: rule.requiresCredit || requiredByProvider,
    attribution: `${title} — ${credit} · ${source} · ${rule.id} ${licenseUrl}`,
    original: file, preview: mediaUrl(info.thumburl), mime: info.mime, bytes: info.size };
}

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
