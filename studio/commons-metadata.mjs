export const commonsMaxBytes = 8 * 1024 * 1024;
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
    || !extensions.has(info.mime) || info.size > commonsMaxBytes || info.size < 1
    || !Number.isInteger(info.width) || !Number.isInteger(info.height) || info.width * info.height > 12000000) return null;
  const source = `https://commons.wikimedia.org/?curid=${page.pageid}`;
  const licenseUrl = `https://creativecommons.org${rule.path}`;
  const credit = plain(metadata.Attribution?.value) || author;
  return { pageId: page.pageid, title, author, source, sourceTimestamp: info.timestamp ?? null,
    license: rule.id, licenseUrl, attributionRequired: rule.requiresCredit || requiredByProvider,
    attribution: `${title} — ${credit} · ${source} · ${rule.id} ${licenseUrl}`,
    original: file, preview: mediaUrl(info.thumburl), mime: info.mime, bytes: info.size };
}


export { extensions as commonsExtensions };
