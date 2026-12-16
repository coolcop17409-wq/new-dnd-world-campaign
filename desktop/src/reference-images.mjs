import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { collectWebImages,webAssetValid } from './web-images.mjs';
import { atlasStreamURL, inspectVisualRaster } from './visual-repository.mjs';

// Public MediaWiki Action API, not a ChatGPT account capability. Download exact
// originals so the API's SHA-1 can be checked before any image reaches the UI.
// https://www.mediawiki.org/wiki/API:Imageinfo
// https://www.mediawiki.org/wiki/API:Search
const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'SoloDnDWorld/0.5 (https://github.com/coolcop17409-wq/new-dnd-world-campaign; public reference images)';
const MAX_IMAGE = 12 * 1024 * 1024, MAX_API = 2 * 1024 * 1024, MAX_METADATA = 16000;
const MAX_PIXELS = 16_000_000, MAX_EDGE = 12000;
const ID = /^commons:([1-9][0-9]{0,14}):([a-f0-9]{40})$/;
const CMA_ID = /^cma:([a-f0-9]{64})$/;
const imageID = value => typeof value === 'string' && (ID.test(value) || CMA_ID.test(value));
const CMA_API = 'https://openaccess-api.clevelandart.org/api/artworks';
const accession = value => typeof value==='string' && /^[0-9]{3,4}(?:\.[a-zA-Z0-9-]{1,18}){1,5}$/.test(value);
const museumImage = number => 'https://openaccess-cdn.clevelandart.org/'+number+'/'+number+'_web.jpg';
const museumPage = number => 'https://www.clevelandart.org/art/'+number;
const KINDS = new Set(['scene', 'person', 'creature', 'object', 'reference']);
const MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const sha = (data, algorithm = 'sha256') => createHash(algorithm).update(data).digest('hex');
const fail = (message, code = 'VISUAL_SOURCE_INVALID') => { throw Object.assign(new Error(message), { code }); };
const need = (ok, message, code) => { if (!ok) fail(message, code); };
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\0\x01-\x08\x0b\x0c\x0e-\x1f]/.test(value);
const integer = (value, low, high) => Number.isSafeInteger(value) && value >= low && value <= high;
const copy = value => structuredClone(value);

function plain(value, max = 1000) {
  if (typeof value !== 'string') return '';
  return value.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|#160);/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#(?:39|x27);/gi, "'")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_match, raw) => { const n = raw[0].toLowerCase() === 'x' ? parseInt(raw.slice(1), 16) : Number(raw); return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''; })
    .replace(/[\0-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Public internet destinations are fixed here, never supplied by a model.
function url(value, kind) {
  if(kind==='cma-api'){
    need(typeof value==='string' && value.startsWith(CMA_API+'?'),'Unknown collection API.');
    return new URL(value).href;
  }
  if(kind==='cma-download'){
    const number=typeof value==='string'&&value.split('/')[3];
    need(accession(number) && value===museumImage(number),'Unapproved museum image URL.');
    return value;
  }
  let u; try { u = new URL(value); } catch { fail('The image source URL is invalid.'); }
  need(u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash, 'Only verified public HTTPS image sources are supported.');
  let decoded; try { decoded = decodeURIComponent(u.pathname); } catch { fail('The image source path is invalid.'); }
  need(!/[\\\0]/.test(decoded) && !decoded.split('/').some(part => part === '.' || part === '..'), 'The image source path is unsafe.');
  if (kind === 'download') {
    need(u.hostname === 'upload.wikimedia.org' && /^\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/]+$/.test(decoded), 'Only original Wikimedia Commons raster files can be downloaded.');
    // The API may append analytics parameters. They do not identify file bytes.
    need([...u.searchParams.keys()].every(key => ['utm_source', 'utm_campaign', 'utm_content'].includes(key)), 'Unexpected image source parameters.');
    u.search = '';
  } else if (kind === 'source') {
    need(u.hostname === 'commons.wikimedia.org' && /^\/wiki\/File:[^\0]+$/.test(decoded) && !u.search, 'The image needs its actual Commons file description page.');
  } else if (kind === 'api') need(u.origin === 'https://commons.wikimedia.org' && u.pathname === '/w/api.php', 'Unapproved image-search endpoint.');
  else fail('Unknown image source URL kind.');
  return u.href;
}

function licenseUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return '';
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && ['creativecommons.org', 'www.gnu.org', 'artlibre.org'].includes(u.hostname) ? u.href : ''; } catch { return ''; }
}

function safeDirectory(directory) {
  if (existsSync(directory)) { const stat = lstatSync(directory); need(stat.isDirectory() && !stat.isSymbolicLink(), 'The image cache directory is unsafe.', 'VISUAL_CACHE_UNSAFE'); }
  else mkdirSync(directory, { recursive: true, mode: 0o700 });
}
function readCache(path, max) {
  safeDirectory(dirname(path));
  if (!existsSync(path)) return null;
  const stat = lstatSync(path); need(stat.isFile() && !stat.isSymbolicLink() && stat.size <= max, 'The image cache file is unsafe.', 'VISUAL_CACHE_UNSAFE');
  return readFileSync(path);
}
function immutableWrite(path, bytes) {
  safeDirectory(dirname(path));
  const current = readCache(path, Math.max(MAX_IMAGE, MAX_METADATA));
  if (current) { need(current.equals(bytes), 'A pinned image cache record changed.', 'VISUAL_CACHE_CORRUPT'); return; }
  const temp = `${path}.${randomUUID()}.tmp`;
  try { writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 }); renameSync(temp, path); }
  finally { if (existsSync(temp)) unlinkSync(temp); }
}

export function inspectReferenceRaster(data, mediaType) {
  need(Buffer.isBuffer(data) && data.length > 0 && data.length <= MAX_IMAGE && MIME.has(mediaType), 'The reference image exceeds the allowed raster formats or size.');
  if (mediaType === 'image/png' || mediaType === 'image/webp') return inspectVisualRaster(data, mediaType);
  let width = 0, height = 0;
  need(data.length > 12 && data[0] === 255 && data[1] === 216 && data.at(-2) === 255 && data.at(-1) === 217, 'Invalid JPEG reference image.');
  let offset = 2, scanned = false, entropyBytes = 0, ended = false;
  while (offset < data.length - 2) {
    need(data[offset] === 255, 'Invalid JPEG marker.'); while (data[offset] === 255) offset++;
    const marker = data[offset++]; if (marker === 0xd9) { ended = offset === data.length; break; }
    if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) continue;
    need(offset + 2 <= data.length, 'Incomplete JPEG marker.'); const length = data.readUInt16BE(offset);
    need(length >= 2 && offset + length <= data.length, 'Invalid JPEG segment length.');
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) { need(length >= 8 && !width, 'Invalid JPEG dimensions.'); height = data.readUInt16BE(offset + 3); width = data.readUInt16BE(offset + 5); }
    offset += length;
    if (marker === 0xda) {
      scanned = true;
      while (offset < data.length - 1) {
        if (data[offset] !== 255) { entropyBytes++; offset++; continue; }
        const next = data[offset + 1];
        if (next === 0 || next >= 0xd0 && next <= 0xd7) { entropyBytes++; offset += 2; continue; }
        break;
      }
    }
  }
  if (offset === data.length - 2 && data[offset] === 255 && data[offset + 1] === 217) ended = true;
  need(scanned && entropyBytes > 0 && ended, 'The JPEG reference image is incomplete.');
  need(integer(width, 1, MAX_EDGE) && integer(height, 1, MAX_EDGE) && width * height <= MAX_PIXELS, 'Reference image dimensions exceed the safe display limit.');
  return { width, height };
}

function validateCandidate(input) {
  need(input && typeof input === 'object' && !Array.isArray(input), 'A verified image-search result is required.');
  if (input.provider==='cleveland-art') return validateMuseum(input);
  const match = ID.exec(input.id || '');
  need(match && input.provider === 'wikimedia-commons' && input.schemaVersion === 1 && input.referenceOnly === true && input.originalSha1 === match[2] && input.sourceCommit === match[2], 'Invalid pinned image identity.');
  need(MIME.has(input.mediaType) && integer(input.bytes, 1, MAX_IMAGE) && integer(input.width, 1, MAX_EDGE) && integer(input.height, 1, MAX_EDGE) && input.width * input.height <= MAX_PIXELS, 'Invalid pinned image dimensions or size.');
  need(KINDS.has(input.kind) && text(input.name, 500) && text(input.subject, 300) && text(input.sourcePath, 600) && input.sourcePath.startsWith('File:') && text(input.timestamp, 60), 'Invalid pinned reference image metadata.');
  need(text(input.attribution, 1000) && text(input.license, 200), 'Reference image credit or license is missing.');
  const result = { schemaVersion: 1, provider: 'wikimedia-commons', id: input.id, name: input.name, kind: input.kind, subject: input.subject, mediaType: input.mediaType, width: input.width, height: input.height, bytes: input.bytes, sourceUrl: url(input.sourceUrl, 'source'), sourcePath: input.sourcePath, sourceCommit: input.sourceCommit, originalSha1: input.originalSha1, timestamp: input.timestamp, downloadUrl: url(input.downloadUrl, 'download'), attribution: plain(input.attribution, 1000), license: plain(input.license, 200), licenseUrl: licenseUrl(input.licenseUrl), description: plain(input.description, 1200), referenceOnly: true };
  const sourceTitle = decodeURIComponent(new URL(result.sourceUrl).pathname.slice('/wiki/'.length)).replace(/_/g, ' ');
  need(sourceTitle === result.sourcePath.replace(/_/g, ' '), 'Image description page does not match its verified title.');
  return result;
}

function fromPage(page, query, kind) {
  const info = page?.imageinfo?.[0], meta = info?.extmetadata || {};
  if (!info || page.ns !== 6 || !Number.isSafeInteger(page.pageid) || page.pageid <= 0 || page.missing || page.invalid || info.filehidden) return null;
  const evidence = [page.title, meta.Categories?.value, meta.ImageDescription?.value, meta.Artist?.value, info.comment].map(value => plain(value, 10000)).join(' ');
  if (/\b(?:AI[- ](?:generated|created)|generative AI|Stable Diffusion|DALL[- ]?E|Midjourney|Adobe Firefly)\b/i.test(evidence)) return null;
  const license = plain(meta.LicenseShortName?.value, 200), attribution = plain(meta.Artist?.value || info.user, 1000);
  if (!/^(?:CC(?:0| BY(?:-SA)?)(?:[ -]|$)|Public domain|PD\b|GFDL\b|FAL\b)/i.test(license) || /\b(?:NC|ND)\b/i.test(license)) return null;
  try { return validateCandidate({ schemaVersion: 1, provider: 'wikimedia-commons', id: `commons:${page.pageid}:${info.sha1}`, name: plain(page.title?.replace(/^File:/, '').replace(/_/g, ' '), 300), kind, subject: query, mediaType: info.mime, width: info.width, height: info.height, bytes: info.size, sourceUrl: info.descriptionurl, sourcePath: page.title, sourceCommit: info.sha1, originalSha1: info.sha1, timestamp: info.timestamp, downloadUrl: info.url, attribution, license, licenseUrl: meta.LicenseUrl?.value, description: plain(meta.ImageDescription?.value, 1200), referenceOnly: true }); }
  catch { return null; }
}

// Cleveland provides CC0 web JPEGs but no per-file content digest. Bind
// the descriptor to its accession and update, then pin the first verified
// raster by SHA-256. A cached revision cannot silently change on replay.
function museumIdentity(asset) {
  return 'cma:'+sha(JSON.stringify([asset.sourcePath,asset.timestamp,asset.width,asset.height,asset.bytes,asset.name,asset.attribution]));
}
function validateMuseum(input) {
  const number=input.sourcePath;
  need(input.schemaVersion===1 && input.provider==='cleveland-art' && accession(number) && input.referenceOnly===true &&
    input.sourceUrl===museumPage(number) && input.downloadUrl===museumImage(number) && input.mediaType==='image/jpeg' &&
    input.license==='CC0 1.0' && input.licenseUrl==='https://creativecommons.org/publicdomain/zero/1.0/','Invalid museum provenance.');
  need(integer(input.bytes,1,MAX_IMAGE) && integer(input.width,1,MAX_EDGE) && integer(input.height,1,MAX_EDGE) &&
    input.width*input.height<=MAX_PIXELS && KINDS.has(input.kind) && text(input.name,300) && text(input.subject,300) &&
    text(input.attribution,1000) && text(input.timestamp,60) && Number.isFinite(Date.parse(input.timestamp)),'Invalid museum descriptor.');
  need(input.id===museumIdentity(input) && input.sourceCommit===input.id.slice(4),'The museum record differs from its pinned identity.');
  return Object.fromEntries(['id','sourceCommit','sourcePath','sourceUrl','downloadUrl','provider','mediaType','bytes','width','height',
    'kind','name','subject','attribution','license','licenseUrl','timestamp','schemaVersion','referenceOnly'].map(k=>[k,input[k]]));
}
function museumRecord(row,query,kind) {
  const image=row?.images?.web, number=row?.accession_number;
  if (row?.share_license_status!=='CC0'||!accession(number)||!image||image.url!==museumImage(number))return null;
  if (/\b(?:AI[- ](?:generated|created)|generative AI|Stable Diffusion|DALL[- ]?E|Midjourney|Adobe Firefly)\b/i.test([row.title,row.description,row.technique].join(' ')))return null;
  const asset={schemaVersion:1,provider:'cleveland-art',mediaType:'image/jpeg',referenceOnly:true,kind,subject:query,
    name:plain(row.title,300),bytes:Number(image.filesize),width:Number(image.width),height:Number(image.height),timestamp:row.updated_at,
    sourcePath:number,sourceUrl:museumPage(number),downloadUrl:image.url,
    attribution:[plain(row.creators?.[0]?.description,250),plain(row.creditline,300),'Cleveland Museum of Art',number].filter(Boolean).join(' · '),
    license:'CC0 1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/'};
  asset.id=museumIdentity(asset);asset.sourceCommit=asset.id.slice(4);
  try{return validateMuseum(asset);}catch{return null;}
}

// The registry is local code. Authoring, saved data and model arguments
// cannot register new origins or redirect a request.
export const REFERENCE_SOURCES=Object.freeze(['wikimedia-commons','cleveland-art']);
export const isStreamedReference=asset=>asset?.provider==='openai-web'||asset?.streamUrl!==undefined;

function collectionSource(asset){
  return validateCandidate({...asset,schemaVersion:1,bytes:asset.sourceBytes,downloadUrl:asset.streamUrl});
}
export function validStreamSource(asset){
  if(asset?.kind==='city-map'||asset?.kind==='world-map'){
    return asset.referenceOnly===true&&!asset.canonicalSubjectId&&asset.sourceBytes===undefined&&
      integer(asset.width,1,MAX_EDGE)&&integer(asset.height,1,MAX_EDGE)&&asset.width*asset.height<=MAX_PIXELS&&
      integer(asset.bytes,1,MAX_IMAGE)&&/^[a-f0-9]{64}$/.test(asset.sha256)&&
      typeof asset.streamUrl==='string'&&asset.streamUrl===atlasStreamURL(asset);
  }
  if(!asset?.referenceOnly||asset.canonicalSubjectId||!MIME.has(asset.mediaType)||
    !KINDS.has(asset.kind)||!integer(asset.width,1,MAX_EDGE)||!integer(asset.height,1,MAX_EDGE)||
    asset.width*asset.height>MAX_PIXELS||!integer(asset.bytes,1,MAX_IMAGE)||!/^[a-f0-9]{64}$/.test(asset.sha256))return false;
  if(asset.provider==='openai-web')return asset.streamUrl===undefined&&asset.sourceBytes===undefined&&webAssetValid(asset);
  try{
    const source=collectionSource(asset);
    const tolerance=source.provider==='cleveland-art'?Math.min(65536,Math.floor(source.bytes*.03)):0;
    return source.downloadUrl===asset.streamUrl&&Math.abs(source.bytes-asset.bytes)<=tolerance;
  }catch{return false;}
}
export class ReferenceImages {
  constructor({ cacheDir, fetchImpl = globalThis.fetch, timeoutMs = 9000, atlas = null } = {}) {
    this.atlas=atlas;
    need(text(cacheDir, 4000) && typeof fetchImpl === 'function' && integer(timeoutMs, 1, 60000), 'Configure the public reference-image cache.');
    const directory = resolve(cacheDir); safeDirectory(directory);
    this.directory = realpathSync(directory); this.fetch = fetchImpl; this.timeoutMs = timeoutMs; this.candidates = new Map(); this.searches=new Map(); this.inFlight=new Map();
    safeDirectory(join(this.directory, 'candidates'));
    // Keep the reviewed pixels just long enough for the tool, card and
    // lightbox to share one request. Never write raster data to the cache.
    this.previews=new Map();
    this.previewBytes=0;
  }
  async request(address, max, type) {
    const validated = url(address, type), controller = new AbortController(), timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(validated, { method: 'GET', redirect: 'error', signal: controller.signal, headers: { Accept: type.endsWith('api') ? 'application/json' : 'image/png,image/jpeg,image/webp', 'User-Agent': USER_AGENT } });
      need(response?.ok && !response.redirected, 'The public image source is unavailable.', 'VISUAL_NETWORK');
      if (response.url) need(url(response.url, type) === validated, 'The image source unexpectedly changed address.');
      const declared = response.headers?.get('content-length'); if (declared != null) need(/^\d+$/.test(declared) && Number(declared) <= max, 'The image response exceeds its size limit.');
      const typeHeader = response.headers?.get('content-type')?.split(';')[0]?.trim();
      need(type.endsWith('api') ? typeHeader === 'application/json' : MIME.has(typeHeader), 'The public source did not return the expected image data.');
      need(response.body?.getReader, 'The public source returned no readable data.', 'VISUAL_NETWORK');
      const reader = response.body.getReader(), parts = []; let size = 0;
      try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; need(size <= max, 'The image response exceeds its size limit.'); parts.push(Buffer.from(value)); } }
      catch (error) { await reader.cancel().catch(() => {}); throw error; }
      return { data: Buffer.concat(parts), mediaType: typeHeader };
    } catch (error) { if (error?.code?.startsWith('VISUAL_')) throw error; fail('Public reference-image retrieval is unavailable. The campaign can continue without this image.', 'VISUAL_NETWORK'); }
    finally { clearTimeout(timer); }
  }
  remember(candidate) {
    const asset = validateCandidate(candidate), key = sha(asset.id), path = join(this.directory, 'candidates', `${key}.json`);
    // Search subject/kind can differ while the original image is unchanged. A
    // pinned descriptor is retained by its caller; the index keeps its first one.
    const existing = readCache(path, MAX_METADATA);
    if (!existing) immutableWrite(path, Buffer.from(JSON.stringify(asset)));
    this.candidates.set(asset.id, asset); return copy(asset);
  }
  get(id) {
    need(imageID(id), 'Choose an image identity returned by public image search.');
    if (this.candidates.has(id)) return copy(this.candidates.get(id));
    const bytes = readCache(join(this.directory, 'candidates', `${sha(id)}.json`), MAX_METADATA);
    if (!bytes) return null;
    let value; try { value = JSON.parse(bytes.toString('utf8')); } catch { fail('The cached image reference is corrupt.', 'VISUAL_CACHE_CORRUPT'); }
    const asset = validateCandidate(value); need(asset.id === id, 'The cached image identity changed.', 'VISUAL_CACHE_CORRUPT'); this.candidates.set(id, asset); return copy(asset);
  }
  async search(query, { limit = 8, kind = 'reference', providers=['wikimedia-commons'] } = {}) {
    need(text(query,300)&&query.trim()&&integer(limit,1,12)&&KINDS.has(kind||'reference'),'Use a bounded visual description and result count.');
    need(Array.isArray(providers) && providers.length>0 && providers.length<=REFERENCE_SOURCES.length &&
      providers.every(p=>REFERENCE_SOURCES.includes(p)) && new Set(providers).size===providers.length,'Unapproved reference collection.');
    const key=JSON.stringify([query.trim(),limit,kind,providers]);
    const previous=this.searches.get(key);
    if(previous?.until>Date.now())return copy(await previous.job);
    const job=this.searchSources(query.trim(),limit,kind||'reference',providers);
    this.searches.set(key,{job,until:Date.now()+180000});
    if(this.searches.size>40)this.searches.delete(this.searches.keys().next().value);
    try{
      const found=await job;
      if(!found.results.length)this.searches.delete(key);
      return copy(found);
    }catch(error){this.searches.delete(key);throw error;}
  }
  async searchSources(query,limit,kind,providers) {
    const resolveSource={
      'wikimedia-commons':()=>this.commons(query,{limit,kind}),
      'cleveland-art':()=>this.museum(query,{limit,kind})
    };
    if(providers.length===1)return resolveSource[providers[0]]();
    const replies=await Promise.allSettled(providers.map(name=>resolveSource[name]()));
    const groups=replies.map(row=>row.status==='fulfilled'?row.value.results:[]);
    const results=[];
    // Interleave so a long list of photographs cannot bury a museum piece.
    for(let i=0;i<limit;i++)for(const group of groups)if(group[i]&&results.length<limit)results.push(group[i]);
    const notices=replies.flatMap((row,i)=>row.status==='rejected'||row.value.notice?[providers[i]]:[]);
    const collections=Object.fromEntries(replies.map((r,i)=>[providers[i],
      r.status==='rejected'||r.value.unavailable?'unavailable':r.value.results.length?'candidates':'empty']));
    return {results, collections, ...(notices.length?{notice:'No usable results or collection unavailable: '+notices.join(', ')+'.'}:{})};
  }
  async museum(query,{limit,kind}) {
    const params=new URLSearchParams({q:query,has_image:'1',limit:String(Math.min(limit*2,24)),
      fields:'accession_number,title,images,updated_at,share_license_status,creditline,creators,technique'});
    const {data}=await this.request(CMA_API+'?'+params,MAX_API,'cma-api');
    let document;
    try{document=JSON.parse(data.toString('utf8'));}catch{fail('The collection returned invalid metadata.');}
    need(Array.isArray(document?.data)&&document.data.length<=24,'Unexpected public collection result.');
    const results=document.data.map(row=>museumRecord(row,query,kind)).filter(Boolean).slice(0,limit).map(asset=>this.remember(asset));
    return {results,...(results.length?{}:{notice:'No supported CC0 museum image matched.'})};
  }
  async commons(query, { limit, kind }) {
    need(text(query, 300) && query.trim(), 'Use a short description of the visible subject for image search.');
    need(integer(limit, 1, 12) && KINDS.has(kind || 'reference'), 'Choose a supported image reference kind and result limit.');
    query = query.trim(); kind ||= 'reference';
    const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(Math.min(30, limit * 3)), prop: 'imageinfo', iiprop: 'url|size|mime|sha1|extmetadata|timestamp|user|comment' });
    let document;
    try { const { data } = await this.request(`${API}?${params}`, MAX_API, 'api'); document = JSON.parse(data.toString('utf8')); }
    catch (error) { if (error.code === 'VISUAL_NETWORK') return { results: [], unavailable:true, notice: error.message }; if (error instanceof SyntaxError) fail('Image search returned invalid metadata.'); throw error; }
    if (document.error) return { results: [], unavailable:true, notice: 'Public image search is temporarily unavailable. Continue without inventing a reference image.' };
    const pages = document.query?.pages || []; need(Array.isArray(pages) && pages.length <= 30, 'Image search returned an invalid result set.');
    const results = pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(page => fromPage(page, query, kind)).filter(Boolean).slice(0, limit).map(asset => this.remember(asset));
    return { results, ...(results.length ? {} : { notice: 'No supported, source-verified raster reference matched this search. Do not substitute an unrelated or generated picture.' }) };
  }
  async webCandidates(rows,query,kind,signal){
    return collectWebImages(rows,query,kind,signal,inspectReferenceRaster);
  }
  retain(id,data){
    const drop=key=>{
      const row=this.previews.get(key);
      if(row){clearTimeout(row.timer);this.previewBytes-=row.data.length;this.previews.delete(key);}
    };
    drop(id);
    while(this.previews.size&&this.previewBytes+data.length>16*1024*1024)drop(this.previews.keys().next().value);
    const timer=setTimeout(()=>drop(id),60000);
    timer.unref();
    this.previews.set(id,{data,timer});
    this.previewBytes+=data.length;
  }
  pinReviewedWeb({asset,data}){
    need(webAssetValid(asset)&&sha(data)===asset.sha256,'The reviewed image has changed.');
    this.retain(asset.id,data);
  }
  async load(id, pinnedDescriptor = null) {
    if(pinnedDescriptor?.kind==='city-map'||pinnedDescriptor?.kind==='world-map'){
      need(this.atlas?.streamMaps&&pinnedDescriptor.id===id&&validStreamSource(pinnedDescriptor),'Invalid map source.');
      const snapshot=await this.atlas.snapshot({commit:pinnedDescriptor.sourceCommit});
      const approved=snapshot.get(id);
      need(approved.gitBlob===pinnedDescriptor.gitBlob&&approved.sha256===pinnedDescriptor.sha256,'The atlas source changed.');
      return snapshot.load(id);
    }
    const web=pinnedDescriptor?.provider==='openai-web';
    need(web?webAssetValid(pinnedDescriptor):imageID(id),'Choose a valid image returned by public image search.');
    const asset=web?copy(pinnedDescriptor):pinnedDescriptor?.streamUrl?collectionSource(pinnedDescriptor):
      pinnedDescriptor?validateCandidate(pinnedDescriptor):this.get(id);
    need(asset && asset.id === id, 'The image has no verified search source.', 'VISUAL_UNAVAILABLE');
    let data=this.previews.get(id)?.data;
    if(!data){
      let job=this.inFlight.get(id);
      if(!job){
        job=this.loadRaster(asset).catch(async error=>{
          // Retry a transient failure once for previously saved illustrations.
          // Never retry a rejected source, a changed image or a fresh search.
          if(!pinnedDescriptor?.sha256||error.code!=='VISUAL_NETWORK')throw error;
          await new Promise(resolve=>setTimeout(resolve,1500));
          return this.loadRaster(asset);
        }).finally(()=>this.inFlight.delete(id));
        this.inFlight.set(id,job);
      }
      data=await job;
    }
    const hash=sha(data),size=inspectReferenceRaster(data,asset.mediaType);
    const tolerance=asset.provider==='cleveland-art'?Math.min(65536,Math.floor(asset.bytes*.03)):0;
    need(Math.abs(data.length-asset.bytes)<=tolerance&&size.width===asset.width&&size.height===asset.height&&
      (!pinnedDescriptor?.sha256||hash===pinnedDescriptor.sha256)&&
      (asset.provider!=='wikimedia-commons'||sha(data,'sha1')===asset.originalSha1),
      'The source image has changed.','VISUAL_SOURCE_INVALID');
    if(!this.previews.has(id))this.retain(id,data);
    if(web)return {asset,data};
    const result={...asset,streamUrl:asset.downloadUrl,sourceBytes:asset.bytes,bytes:data.length,sha256:hash};
    return {asset:result,data};
  }
  async loadRaster(asset) {
    if(asset.provider==='openai-web'){
      // Re-resolve public page previews, including expiring DeviantArt URLs.
      // Direct links use the same guarded transport as the initial search.
      const row={source_website_url:asset.sourceUrl,type:asset.sourcePath===asset.sourceUrl?'web_source':'image_result',
        image_url:asset.sourcePath};
      const [loaded]=await this.webCandidates([row],asset.subject,asset.kind,AbortSignal.timeout(this.timeoutMs));
      need(loaded&&loaded.asset.id===asset.id&&loaded.asset.mediaType===asset.mediaType,
        'The reviewed image is no longer available from this source.','VISUAL_UNAVAILABLE');
      return loaded.data;
    }
    if(asset.provider==='cleveland-art'){
      // CMA's web JPEG occasionally has a different metadata segment from
      // the recorded file (e.g. 1958.425). Allow a small bounded difference
      // on first fetch only. Pixel dimensions and subsequent hashes are exact.
      const tolerance=Math.min(65536,Math.floor(asset.bytes*.03));
      const result=await this.request(asset.downloadUrl,Math.min(MAX_IMAGE,asset.bytes+tolerance),'cma-download');
      need(result.mediaType===asset.mediaType,'The museum raster type changed.');
      return result.data;
    }
    const result=await this.request(asset.downloadUrl,asset.bytes,'download');
    need(result.mediaType===asset.mediaType,'The downloaded image format changed.');
    return result.data;
  }
}
