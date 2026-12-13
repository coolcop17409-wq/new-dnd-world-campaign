import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { inspectVisualRaster } from './visual-repository.mjs';

// Public MediaWiki Action API, not a ChatGPT account capability. Download exact
// originals so the API's SHA-1 can be checked before any image reaches the UI.
// https://www.mediawiki.org/wiki/API:Imageinfo
// https://www.mediawiki.org/wiki/API:Search
const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'SoloDnDWorld/0.5 (https://github.com/coolcop17409-wq/new-dnd-world-campaign; public reference images)';
const MAX_IMAGE = 12 * 1024 * 1024, MAX_API = 2 * 1024 * 1024, MAX_METADATA = 16000;
const MAX_PIXELS = 16_000_000, MAX_EDGE = 12000;
const ID = /^commons:([1-9][0-9]{0,14}):([a-f0-9]{40})$/;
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

function url(value, kind) {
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
  try { return validateCandidate({ schemaVersion: 1, provider: 'wikimedia-commons', id: `commons:${page.pageid}:${info.sha1}`, name: plain(page.title?.replace(/^File:/, '').replace(/_/g, ' '), 500), kind, subject: query, mediaType: info.mime, width: info.width, height: info.height, bytes: info.size, sourceUrl: info.descriptionurl, sourcePath: page.title, sourceCommit: info.sha1, originalSha1: info.sha1, timestamp: info.timestamp, downloadUrl: info.url, attribution, license, licenseUrl: meta.LicenseUrl?.value, description: plain(meta.ImageDescription?.value, 1200), referenceOnly: true }); }
  catch { return null; }
}

export class ReferenceImages {
  constructor({ cacheDir, fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
    need(text(cacheDir, 4000) && typeof fetchImpl === 'function' && integer(timeoutMs, 1, 60000), 'Configure the public reference-image cache.');
    const directory = resolve(cacheDir); safeDirectory(directory);
    this.directory = realpathSync(directory); this.fetch = fetchImpl; this.timeoutMs = timeoutMs; this.candidates = new Map();
    safeDirectory(join(this.directory, 'candidates')); safeDirectory(join(this.directory, 'images'));
  }
  async request(address, max, type) {
    const validated = url(address, type), controller = new AbortController(), timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(validated, { method: 'GET', redirect: 'error', signal: controller.signal, headers: { Accept: type === 'api' ? 'application/json' : 'image/png,image/jpeg,image/webp', 'User-Agent': USER_AGENT } });
      need(response?.ok && !response.redirected, 'The public image source is unavailable.', 'VISUAL_NETWORK');
      if (response.url) need(url(response.url, type) === validated, 'The image source unexpectedly changed address.');
      const declared = response.headers?.get('content-length'); if (declared != null) need(/^\d+$/.test(declared) && Number(declared) <= max, 'The image response exceeds its size limit.');
      const typeHeader = response.headers?.get('content-type')?.split(';')[0]?.trim();
      need(type === 'api' ? typeHeader === 'application/json' : MIME.has(typeHeader), 'The public source did not return the expected image data.');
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
    need(ID.test(id || ''), 'Choose an image identity returned by public image search.');
    if (this.candidates.has(id)) return copy(this.candidates.get(id));
    const bytes = readCache(join(this.directory, 'candidates', `${sha(id)}.json`), MAX_METADATA);
    if (!bytes) return null;
    let value; try { value = JSON.parse(bytes.toString('utf8')); } catch { fail('The cached image reference is corrupt.', 'VISUAL_CACHE_CORRUPT'); }
    const asset = validateCandidate(value); need(asset.id === id, 'The cached image identity changed.', 'VISUAL_CACHE_CORRUPT'); this.candidates.set(id, asset); return copy(asset);
  }
  async search(query, { limit = 8, kind = 'reference' } = {}) {
    need(text(query, 300) && query.trim(), 'Use a short description of the visible subject for image search.');
    need(integer(limit, 1, 12) && KINDS.has(kind || 'reference'), 'Choose a supported image reference kind and result limit.');
    query = query.trim(); kind ||= 'reference';
    const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(Math.min(30, limit * 3)), prop: 'imageinfo', iiprop: 'url|size|mime|sha1|extmetadata|timestamp|user|comment' });
    let document;
    try { const { data } = await this.request(`${API}?${params}`, MAX_API, 'api'); document = JSON.parse(data.toString('utf8')); }
    catch (error) { if (error.code === 'VISUAL_NETWORK') return { results: [], notice: error.message }; if (error instanceof SyntaxError) fail('Image search returned invalid metadata.'); throw error; }
    if (document.error) return { results: [], notice: 'Public image search is temporarily unavailable. Continue without inventing a reference image.' };
    const pages = document.query?.pages || []; need(Array.isArray(pages) && pages.length <= 30, 'Image search returned an invalid result set.');
    const results = pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(page => fromPage(page, query, kind)).filter(Boolean).slice(0, limit).map(asset => this.remember(asset));
    return { results, ...(results.length ? {} : { notice: 'No supported, source-verified raster reference matched this search. Do not substitute an unrelated or generated picture.' }) };
  }
  async load(id, pinnedDescriptor = null) {
    need(ID.test(id || ''), 'Choose an image identity returned by public image search.');
    const asset = pinnedDescriptor ? validateCandidate(pinnedDescriptor) : this.get(id);
    need(asset && asset.id === id, 'The image has no verified search source.', 'VISUAL_UNAVAILABLE');
    const path = join(this.directory, 'images', `${asset.originalSha1}.bin`);
    let data = readCache(path, MAX_IMAGE);
    if (!data) { const result = await this.request(asset.downloadUrl, asset.bytes, 'download'); need(result.mediaType === asset.mediaType, 'The downloaded image format changed.'); data = result.data; }
    need(data.length === asset.bytes && sha(data, 'sha1') === asset.originalSha1, 'The original reference image no longer matches its source hash.', 'VISUAL_SOURCE_INVALID');
    const size = inspectReferenceRaster(data, asset.mediaType); need(size.width === asset.width && size.height === asset.height, 'The reference image dimensions differ from its source.');
    immutableWrite(path, data); this.remember(asset);
    return { asset: { ...copy(asset), sha256: sha(data) }, data };
  }
}
