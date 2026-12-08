import { inspectCommons, commonsMaxBytes } from './commons-metadata.mjs';

export async function findCommons(query, signal) {
  const text=query.trim();
  if (!text || text.length>120) throw new Error('Suchbegriff 1–120 Zeichen erwartet.');
  const endpoint=new URL('https://commons.wikimedia.org/w/api.php');
  endpoint.search=new URLSearchParams({action:'query',generator:'search',gsrnamespace:'6',gsrlimit:'15',
    gsrsearch:text,prop:'imageinfo',iiprop:'url|size|mime|timestamp|extmetadata',iiurlwidth:'440',
    format:'json',formatversion:'2',maxlag:'5',origin:'*'});
  const response=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',signal});
  if (!response.ok) throw new Error(`Commons ist momentan nicht erreichbar (HTTP ${response.status}).`);
  const data=await response.json();
  if(data.error) throw new Error('Commons konnte die Suche nicht verarbeiten.');
  return (data.query?.pages??[]).map(inspectCommons).filter(Boolean);
}

export async function readCommons(asset,signal) {
  const original=new URL(asset.original);
  if(original.protocol!=='https:' || original.host!=='upload.wikimedia.org' ||
    original.username || original.password || !original.pathname.startsWith('/wikipedia/commons/')) {
    throw new Error('Ungültige Bildquelle.');
  }
  const response=await fetch(original,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
  if(!response.ok || response.headers.get('content-type')?.split(';')[0]!==asset.mime)
    throw new Error('Die Quelle hat keinen passenden Bilddownload geliefert.');
  const reader=response.body.getReader();
  const chunks=[];
  let size=0;
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>commonsMaxBytes || size>asset.bytes) throw new Error('Das Bild überschreitet die zugelassene Größe.');
      chunks.push(value);
    }
  } catch(error) {
    await reader.cancel().catch(()=>{});
    throw error;
  }
  if(size!==asset.bytes) throw new Error('Das Bild wurde unvollständig geladen.');
  const ext={ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' }[asset.mime];
  if(!ext) throw new Error('Unbekannter Bildtyp.');
  const file=new File(chunks,`commons-${asset.pageId}.${ext}`,{type:asset.mime,lastModified:Date.parse(asset.sourceTimestamp)||0});
  const bytes=new Uint8Array(await file.arrayBuffer());
  const ascii=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
  const signature=ext==='jpg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
    ext==='png'?[137,80,78,71,13,10,26,10].every((value,i)=>bytes[i]===value):
    ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
  if(!signature)throw new Error('Das Dateiformat stimmt nicht mit der Quelle überein.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const sha256=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
  return {file,provenance:{...asset,file:file.name,sha256,downloadedAt:new Date().toISOString()}};
}

export async function findAmbient(query) {
  // Documented ambientCG API does not return the browser CORS header on the tested route.
  const text=query.trim().toLowerCase();
  if(text.length>100) throw new Error('Suchbegriff ist zu lang.');
  const response=await fetch(new URL('./ambient-catalog.json',import.meta.url));
  if(!response.ok) throw new Error('Der lokale ambientCG-Katalog ist nicht verfügbar.');
  const catalog=await response.json();
  return catalog.assets.filter(asset=>validAmbient(asset)&&`${asset.title} ${asset.tags.join(' ')}`.toLowerCase().includes(text));
}

export function validAmbient(asset) {
  if(!asset||!Array.isArray(asset.tags)||!/^\w{1,40}$/.test(asset.id)||asset.license!=='CC0-1.0'||
    asset.source!==`https://ambientcg.com/a/${asset.id}`) return false;
  if(asset.original&&!asset.original.startsWith(`https://ambientcg.com/get?file=${asset.id}_`))return false;
  return !asset.preview || asset.preview.startsWith('https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/');

}
