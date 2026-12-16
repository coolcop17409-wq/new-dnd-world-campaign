import {assertScopedSeed,projectionCheck} from './shared-projection.mjs';
import {publicLayers} from './atlas-layers.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

// Read-only, approved atlas rasters. This module never reads or writes campaign
// state, executes atlas HTML, supplies portraits, or grants character knowledge.
export const VISUAL_REPOSITORY = 'coolcop17409-wq/new-dnd-world-campaign';
export const VISUAL_POLICY_VERSION = 1;
export const VISUAL_MANIFEST_PATH = 'atlas/manifest.json';
const APPROVAL_PATHS = ['atlas/README.md', 'assets/README.md'];
const HEX40 = /^[a-f0-9]{40}$/, HEX64 = /^[a-f0-9]{64}$/;
const MAX_IMAGE = 12 * 1024 * 1024, MAX_TEXT = 256 * 1024, MAX_INDEX = 4 * 1024 * 1024, MAX_TREE = 8 * 1024 * 1024;
const MAX_PIXELS = 16 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const visualGitBlobHash = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const copy = value => structuredClone(value);
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const need = (value, message, code = 'VISUAL_SOURCE_INVALID') => { if (!value) fail(code, message); };
const safePath = value => typeof value === 'string' && value.length > 0 && value.length <= 300 && !/[\\\0\r\n?#%:]/.test(value) && !value.startsWith('/') && value.split('/').every(p => p && !['.', '..', '__proto__', 'prototype', 'constructor'].includes(p));
const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160 && !/[\x00-\x1f\x7f<>]/.test(value);
function canonical(value) { if (Array.isArray(value)) return value.map(canonical); if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])); return value; }
const digest = value => sha256(Buffer.from(JSON.stringify(canonical(value))));
function freeze(value) { if (value && typeof value === 'object') { for (const item of Object.values(value)) freeze(item); Object.freeze(value); } return value; }
function json(bytes, maximum = MAX_INDEX) {
  need(Buffer.isBuffer(bytes) && bytes.length <= maximum, 'Visual metadata exceeds its size limit.');
  let value; try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail('VISUAL_SOURCE_INVALID', 'Visual metadata is not valid UTF-8 JSON.'); }
  let nodes = 0;
  const check = (item, depth = 0) => { need(depth < 40 && ++nodes <= 150000, 'Visual metadata exceeds its structure limit.'); if (item && typeof item === 'object') for (const [key, child] of Object.entries(item)) { need(!['__proto__', 'prototype', 'constructor'].includes(key), 'Unsafe visual metadata key.'); check(child, depth + 1); } };
  check(value); return value;
}
function dimensions(width, height) { need(Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0 && width <= 12000 && height <= 12000 && width * height <= MAX_PIXELS, 'Visual raster dimensions exceed their limits.'); return { width, height }; }
const crcTable = Array.from({ length: 256 }, (_, value) => { for (let n = 0; n < 8; n++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1; return value >>> 0; });
const crc32 = data => { let crc = 0xffffffff; for (const byte of data) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8; return (crc ^ 0xffffffff) >>> 0; };

/** Container validation precedes Chromium's sandboxed image decoder. No SVG/HTML. */
export function inspectVisualRaster(data, mediaType) {
  need(Buffer.isBuffer(data) && data.length > 24 && data.length <= MAX_IMAGE, 'Visual raster size is invalid.');
  if (mediaType === 'image/png') {
    need(data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'Visual is not a PNG raster.');
    let offset = 8, size = null, pixels = [], ended = false, bitDepth, colorType, interlace;
    while (offset < data.length) {
      need(offset + 12 <= data.length, 'Truncated PNG chunk.'); const length = data.readUInt32BE(offset), end = offset + length + 12;
      need(end <= data.length, 'Truncated PNG data.'); const kind = data.subarray(offset + 4, offset + 8).toString('ascii');
      need(/^[A-Za-z]{4}$/.test(kind) && crc32(data.subarray(offset + 4, end - 4)) === data.readUInt32BE(end - 4), 'PNG checksum is invalid.');
      if (offset === 8) { need(kind === 'IHDR' && length === 13, 'PNG header is invalid.'); size = dimensions(data.readUInt32BE(offset + 8), data.readUInt32BE(offset + 12)); bitDepth = data[offset + 16]; colorType = data[offset + 17]; interlace = data[offset + 20]; need(({ 0: [1,2,4,8,16], 2: [8,16], 3: [1,2,4,8], 4: [8,16], 6: [8,16] })[colorType]?.includes(bitDepth) && data[offset + 18] === 0 && data[offset + 19] === 0 && interlace === 0, 'Unsupported PNG format.'); }
      else need(kind !== 'IHDR', 'Repeated PNG header.');
      need(!['acTL', 'fcTL', 'fdAT'].includes(kind), 'Animated images are not atlas base maps.');
      if (kind === 'IDAT') pixels.push(data.subarray(offset + 8, end - 4));
      if (kind === 'IEND') { need(length === 0 && end === data.length, 'PNG end marker is invalid.'); ended = true; }
      offset = end;
    }
    need(size && ended && pixels.length && pixels.some(p => p.length), 'PNG image data is missing.');
    const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 })[colorType], rowBytes = Math.ceil(size.width * channels * bitDepth / 8), expected = (rowBytes + 1) * size.height;
    need(expected <= 128 * 1024 * 1024, 'PNG decoded raster exceeds its limit.');
    let decoded; try { decoded = inflateSync(Buffer.concat(pixels), { maxOutputLength: expected }); } catch { fail('VISUAL_SOURCE_INVALID', 'PNG pixels cannot be decoded.'); }
    need(decoded.length === expected, 'PNG pixel dimensions are invalid.'); for (let y = 0; y < size.height; y++) need(decoded[y * (rowBytes + 1)] <= 4, 'PNG row filter is invalid.');
    return { ...size, mediaType };
  }
  need(mediaType === 'image/webp' && data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP' && data.readUInt32LE(4) + 8 === data.length, 'Visual is not a bounded WebP raster.');
  // RFC 9649 / developers.google.com/speed/webp/docs/riff_container.
  let offset = 12, canvas = null, frame = null, count = 0, extended = false;
  const seen = new Set();
  while (offset < data.length) {
    need(offset + 8 <= data.length, 'Truncated WebP chunk.'); const kind = data.subarray(offset, offset + 4).toString('ascii'), length = data.readUInt32LE(offset + 4), end = offset + 8 + length, next = end + (length & 1);
    need(next <= data.length && (!(length & 1) || data[end] === 0), 'WebP chunk length or padding is invalid.'); const payload = data.subarray(offset + 8, end);
    need(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ICCP', 'EXIF', 'XMP '].includes(kind) && !seen.has(kind), 'Unsupported or repeated WebP chunk.'); seen.add(kind);
    if (kind === 'VP8X') { need(offset === 12 && length === 10 && (payload[0] & 0xc3) === 0 && payload[1] === 0 && payload[2] === 0 && payload[3] === 0, 'Animated or invalid extended WebP.'); extended = true; canvas = dimensions(payload.readUIntLE(4, 3) + 1, payload.readUIntLE(7, 3) + 1); }
    else if (kind === 'VP8 ') { need(length >= 11 && (payload[0] & 1) === 0 && (payload[0] & 16) === 16 && payload.subarray(3, 6).equals(Buffer.from([0x9d, 0x01, 0x2a])), 'Invalid WebP key frame.'); frame = dimensions(payload.readUInt16LE(6) & 0x3fff, payload.readUInt16LE(8) & 0x3fff); count++; }
    else if (kind === 'VP8L') { need(length >= 6 && payload[0] === 0x2f && (payload[4] & 0xe0) === 0, 'Invalid lossless WebP frame.'); const bits = payload.readUInt32LE(1); frame = dimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1); count++; }
    else need(extended, 'Extended WebP metadata lacks its header.');
    offset = next;
  }
  need(count === 1 && frame && (!canvas || canvas.width === frame.width && canvas.height === frame.height), 'WebP frame dimensions are inconsistent.');
  return { ...frame, mediaType };
}

function proof(path, bytes, treeRow) {
  need(safePath(path) && Buffer.isBuffer(bytes) && bytes.length <= MAX_TEXT && treeRow?.path === path && treeRow.type === 'blob' && treeRow.mode === '100644' && HEX40.test(treeRow.sha) && treeRow.size === bytes.length && visualGitBlobHash(bytes) === treeRow.sha, `Visual source identity is invalid: ${path}`);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return { path, gitBlob: treeRow.sha, bytes: bytes.length, sha256: sha256(bytes), text };
}
function checkProof(value, path, projected = false) {
  if(projected&&value?.path===path&&projectionCheck(value))return Buffer.from(value.text);
  need(value?.path === path && typeof value.text === 'string', 'Visual source proof is missing.');
  const bytes = Buffer.from(value.text); need(bytes.length <= MAX_TEXT && bytes.length === value.bytes && HEX40.test(value.gitBlob) && visualGitBlobHash(bytes) === value.gitBlob && HEX64.test(value.sha256) && sha256(bytes) === value.sha256, 'Visual source proof changed.'); return bytes;
}
function validateManifest(manifest) {
  need(manifest?.schema_version === 1 && Number.isSafeInteger(manifest.edition) && manifest.edition > 0 && manifest.world?.base === 'world.png' && manifest.files && !Array.isArray(manifest.files) && manifest.cities && !Array.isArray(manifest.cities), 'Atlas manifest schema is unsupported.');
  const cities = Object.entries(manifest.cities); need(cities.length > 0 && cities.length <= 100, 'Atlas city count is invalid.');
  for (const [path, value] of Object.entries(manifest.files)) need(safePath(path) && value && Number.isSafeInteger(value.bytes) && value.bytes > 0 && value.bytes <= 100 * 1024 * 1024 && HEX64.test(value.sha256), 'Atlas manifest file metadata is invalid.');
  for (const [id, city] of cities) need(/^[a-z][a-z0-9-]{0,79}$/.test(id) && label(city.name) && city.base === (id === 'orsaven' ? 'orsaven.png' : `cities/${id}.webp`) && city.data === `data/cities/${id}.json` && manifest.files[city.base] && manifest.files[city.data], 'Atlas city asset routing is invalid.');
  need(manifest.files['world.png'], 'The approved world map is absent.'); return manifest;
}
function buildCatalogue(index) {
  const manifest = validateManifest(json(checkProof(index.manifest, VISUAL_MANIFEST_PATH), MAX_TEXT));
  need(Array.isArray(index.approvals) && index.approvals.length === APPROVAL_PATHS.length, 'Visual approval references are missing.');
  for (let i = 0; i < APPROVAL_PATHS.length; i++) checkProof(index.approvals[i], APPROVAL_PATHS[i],index.projected);
  const approvalSource = index.approvals.map(p => ({ path: p.path, gitBlob: p.gitBlob, sha256: p.sha256, sourceUrl: `https://github.com/${VISUAL_REPOSITORY}/blob/${index.commit}/${p.path}` }));
  const cities = Object.entries(manifest.cities), bases = ['world.png', ...cities.map(([, c]) => c.base)];
  need(Array.isArray(index.assetBlobs) && index.assetBlobs.length === bases.length && Array.isArray(index.citySources) && index.citySources.length === cities.length, 'Visual catalogue source count is invalid.');
  const blobs = new Map(index.assetBlobs.map(row => [row.path, row])); need(blobs.size === bases.length, 'Visual asset path repeated.');
  const citySources = new Map(index.citySources.map(row => [row.path, row])); need(citySources.size === cities.length, 'Visual city source repeated.');
  const metadata = (id, name, kind, subject, base, width, height) => {
    dimensions(width, height); const file = manifest.files[base], row = blobs.get(`atlas/${base}`);
    need(file && file.bytes <= MAX_IMAGE && row?.mode === '100644' && row.type === 'blob' && row.size === file.bytes && HEX40.test(row.sha), 'Visual asset is missing or not a regular bounded blob.');
    return { id, name, kind, subject, locationName: subject, mediaType: base.endsWith('.png') ? 'image/png' : 'image/webp', width, height, sha256: file.sha256, bytes: file.bytes, sourceUrl: `https://github.com/${VISUAL_REPOSITORY}/blob/${index.commit}/atlas/${base}`, sourceCommit: index.commit, sourcePath: `atlas/${base}`, gitBlob: row.sha, approvalSource, referenceOnly: true, grantsKnowledge: false };
  };
  const output = [metadata('atlas:world', 'Official world map', 'world-map', 'World', 'world.png', 1774, 887)];
  for (const [id, city] of cities) {
    const source = citySources.get(`atlas/${city.data}`), bytes = checkProof(source, `atlas/${city.data}`,index.projected), file = manifest.files[city.data];
    need(index.projected ? source.bytes===file.bytes && source.sha256===file.sha256 : bytes.length === file.bytes && sha256(bytes) === file.sha256, 'City metadata differs from the manifest.');
    const value = json(bytes, MAX_TEXT); need(value.city_id === id && value.city_name === city.name && value.base_image?.sha256 === manifest.files[city.base].sha256, 'City map identity differs from its source.');
    output.push(metadata(`atlas:city:${id}`, `${city.name} city map`, 'city-map', city.name, city.base, value.base_image.width, value.base_image.height));
  }
  return output.sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** Build an integrity-pinned metadata seed from a verified Git tree and sources. */
export function makeVisualIndex({ commit, tree, entries, sources }) {
  need(HEX40.test(commit) && HEX40.test(tree) && Array.isArray(entries) && entries.length <= 20000, 'Visual repository revision or tree is invalid.');
  const rows = new Map(); for (const row of entries) { need(safePath(row.path) && !rows.has(row.path), 'Repository tree has an unsafe or repeated path.'); rows.set(row.path, row); }
  const source = path => proof(path, sources instanceof Map ? sources.get(path) : sources[path], rows.get(path));
  const manifest = source(VISUAL_MANIFEST_PATH), parsed = validateManifest(json(Buffer.from(manifest.text), MAX_TEXT));
  const body = { schemaVersion: 1, policyVersion: VISUAL_POLICY_VERSION, repository: VISUAL_REPOSITORY, commit, tree, manifest, approvals: APPROVAL_PATHS.map(source), citySources: Object.values(parsed.cities).map(c => source(`atlas/${c.data}`)), assetBlobs: ['world.png', ...Object.values(parsed.cities).map(c => c.base)].map(p => { const row = rows.get(`atlas/${p}`); need(row, 'An atlas base image is missing from the tree.'); return { path: row.path, mode: row.mode, type: row.type, sha: row.sha, size: row.size }; }) };
  body.catalogue = buildCatalogue(body); return { ...body, catalogueSha256: digest(body) };
}
export function validateVisualSource(index){return validateIndex(index);}
function validateIndex(index) {
  need(!index?.projected,'Projected metadata is allowed only in the verified release.');
  need(index?.schemaVersion === 1 && index.policyVersion === VISUAL_POLICY_VERSION && index.repository === VISUAL_REPOSITORY && HEX40.test(index.commit) && HEX40.test(index.tree) && HEX64.test(index.catalogueSha256), 'Visual catalogue is invalid.');
  const { catalogueSha256, ...body } = index; need(digest(body) === catalogueSha256 && digest(buildCatalogue(index)) === digest(index.catalogue), 'Visual catalogue checksum or policy changed.', 'VISUAL_CACHE_CORRUPT'); return index;
}
function safeDir(path, create = false, allowAsar = false) {
  const absolute = resolve(path), root = parse(absolute).root; let current = root;
  for (const part of absolute.slice(root.length).split(/[\\/]/).filter(Boolean)) { current = join(current, part); if (!existsSync(current)) { need(create, 'Visual cache directory is absent.', 'VISUAL_CACHE_UNSAFE'); mkdirSync(current, { mode: 0o700 }); } const stat = lstatSync(current); need(!stat.isSymbolicLink() && (stat.isDirectory() || allowAsar && stat.isFile() && current.endsWith('.asar')), 'Visual cache contains an unsafe directory.', 'VISUAL_CACHE_UNSAFE'); }
}
function safeRead(path, maximum, cache = true) {
  safeDir(dirname(path), false, !cache);
  if (!existsSync(path)) return null;
  const stat = lstatSync(path); need(stat.isFile() && !stat.isSymbolicLink() && stat.size <= maximum, 'Visual cache object is unsafe.', 'VISUAL_CACHE_UNSAFE'); return readFileSync(path);
}
function atomicWrite(path, bytes) {
  safeDir(dirname(path)); if (existsSync(path)) { const stat = lstatSync(path); need(stat.isFile() && !stat.isSymbolicLink(), 'Visual cache destination is unsafe.', 'VISUAL_CACHE_UNSAFE'); }
  const temporary = `${path}.${randomUUID()}.tmp`; try { writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 }); renameSync(temporary, path); } finally { if (existsSync(temporary)) unlinkSync(temporary); }
}

// Reconstruct the only valid address from the approved atlas layout. Never
// fetch a URL supplied by a save. The pinned catalogue is checked on load.
export function atlasStreamURL(asset) {
  const city=/^atlas:city:([a-z][a-z0-9-]{0,79})$/.exec(asset.id)?.[1];
  const path=city ? (city==='orsaven'?'atlas/orsaven.png':`atlas/cities/${city}.webp`) : 'atlas/world.png';
  if(!(city?asset.kind==='city-map':asset.id==='atlas:world'&&asset.kind==='world-map')||
    asset.provider!==undefined||asset.sourcePath!==path||!HEX40.test(asset.sourceCommit)||!HEX40.test(asset.gitBlob)||
    asset.mediaType!==(path.endsWith('.png')?'image/png':'image/webp')||
    asset.sourceUrl!==`https://github.com/${VISUAL_REPOSITORY}/blob/${asset.sourceCommit}/${path}`)return null;
  return `https://raw.githubusercontent.com/${VISUAL_REPOSITORY}/${asset.sourceCommit}/${path}`;
}

export class VisualRepository {
  constructor({ cacheDir, fetchImpl = globalThis.fetch, seedPath = resolve(dirname(fileURLToPath(import.meta.url)), '../content/visual-repository.seed.json'), timeoutMs = 20000, streamMaps = false } = {}) {
    need(typeof cacheDir === 'string' && cacheDir.length && typeof fetchImpl === 'function' && Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 60000, 'Visual cache options are invalid.');
    this.cacheDir = resolve(cacheDir); safeDir(this.cacheDir, true); for (const folder of ['indexes', 'objects']) safeDir(join(this.cacheDir, folder), true);
    this.fetch = fetchImpl; this.timeoutMs = timeoutMs; this.seedIndex = null; this.seedObjects = new Map(); this.pending = new Map(); this.lastSnapshot = null;
    this.streamMaps=streamMaps;
    const bytes = seedPath && safeRead(seedPath, MAX_INDEX, false);
    if (bytes) { const seed = json(bytes); need(seed.schemaVersion === 1 && Array.isArray(seed.objects) && seed.objects.length <= 35, 'Visual seed is invalid.'); this.seedIndex = seed.index.projected ? assertScopedSeed('visual-repository.seed.json',bytes,seed.index) : validateIndex(seed.index);
      if(this.seedIndex.projected)need(digest(buildCatalogue(this.seedIndex))===digest(this.seedIndex.catalogue),'Visual release catalogue differs from its approved identities.');
      for (const row of seed.objects) { const asset = this.seedIndex.catalogue.find(a => a.id === row.assetId); need(asset && /^visual-repository\.[a-f0-9]{64}\.(png|webp)$/.test(row.file) && row.file === `visual-repository.${asset.sha256}.${asset.mediaType === 'image/png' ? 'png' : 'webp'}` && !this.seedObjects.has(asset.gitBlob), 'Visual seed object is invalid.'); this.seedObjects.set(asset.gitBlob, join(dirname(seedPath), row.file)); }
      if(!this.seedIndex.projected)this.cacheIndex(this.seedIndex);
    }
  }
  cacheIndex(index) {
    validateIndex(index); const path = join(this.cacheDir, 'indexes', `${index.commit}.json`), existing = safeRead(path, MAX_INDEX);
    if (existing) need(validateIndex(json(existing)).catalogueSha256 === index.catalogueSha256, 'A pinned visual revision changed.', 'VISUAL_SOURCE_CONFLICT'); else atomicWrite(path, Buffer.from(JSON.stringify(index)));
  }
  cachedIndex(commit) { need(HEX40.test(commit), 'Visual revision must be an exact commit.'); const bytes = safeRead(join(this.cacheDir, 'indexes', `${commit}.json`), MAX_INDEX); return bytes ? validateIndex(json(bytes)) : this.seedIndex?.commit===commit?this.seedIndex:null; }
  localIndex() { const latest = safeRead(join(this.cacheDir, 'latest.json'), 1000); if (latest) { const pin = json(latest, 1000); need(HEX40.test(pin.commit), 'Visual cache pointer is invalid.', 'VISUAL_CACHE_CORRUPT'); const index = this.cachedIndex(pin.commit); need(index, 'Visual cache pointer has no catalogue.', 'VISUAL_CACHE_CORRUPT'); return index; } return this.seedIndex; }
  async fetchBytes(url, maximum, mediaType = null) {
    const target = new URL(url); need(target.protocol === 'https:' && !target.username && !target.password && !target.port && !target.hash && (target.hostname === 'api.github.com' && target.pathname.startsWith(`/repos/${VISUAL_REPOSITORY}/`) || target.hostname === 'raw.githubusercontent.com' && target.pathname.startsWith(`/${VISUAL_REPOSITORY}/`) && !target.search), 'Unapproved visual source URL.');
    let response; try { response = await this.fetch(url, { method: 'GET', redirect: 'error', headers: { Accept: mediaType || 'application/vnd.github+json' }, signal: AbortSignal.timeout(this.timeoutMs) }); } catch { fail('VISUAL_NETWORK_UNAVAILABLE', 'GitHub artwork could not be reached. Cached artwork is retained.'); }
    need(!response.redirected && (!response.url || response.url === target.href), 'Visual source redirected.');
    if (!response.ok) fail(response.status === 403 || response.status === 429 ? 'VISUAL_RATE_LIMITED' : 'VISUAL_NETWORK_UNAVAILABLE', `GitHub artwork is unavailable (${response.status}).`);
    const declared = response.headers?.get?.('content-length'); need(!declared || /^\d+$/.test(declared) && Number(declared) <= maximum, 'Visual source exceeds its size limit.');
    if (mediaType) { const actual = response.headers?.get?.('content-type')?.split(';')[0]?.trim(); need(!actual || [mediaType, 'application/octet-stream', 'binary/octet-stream'].includes(actual), 'Visual response is not the expected raster type.'); }
    if (!response.body?.getReader) { const bytes = Buffer.from(await response.arrayBuffer()); need(bytes.length <= maximum, 'Visual source exceeds its size limit.'); return bytes; }
    const reader = response.body.getReader(), chunks = []; let total = 0;
    try { while (true) { const row = await reader.read(); if (row.done) break; total += row.value.length; need(total <= maximum, 'Visual source exceeds its size limit.'); chunks.push(Buffer.from(row.value)); } } catch (error) { await reader.cancel().catch(() => {}); throw error; } finally { reader.releaseLock(); }
    return Buffer.concat(chunks);
  }
  async fetchIndex(commit = null) {
    const meta = json(await this.fetchBytes(`https://api.github.com/repos/${VISUAL_REPOSITORY}/commits/${commit || 'main'}`, MAX_TREE), MAX_TREE);
    need(HEX40.test(meta.sha) && HEX40.test(meta.commit?.tree?.sha) && (!commit || meta.sha === commit), 'GitHub returned a different visual revision.');
    const prior = this.cachedIndex(meta.sha); if (prior) { need(prior.tree === meta.commit.tree.sha, 'Visual tree identity changed.'); return prior; }
    const tree = json(await this.fetchBytes(`https://api.github.com/repos/${VISUAL_REPOSITORY}/git/trees/${meta.commit.tree.sha}?recursive=1`, MAX_TREE), MAX_TREE);
    need(tree.sha === meta.commit.tree.sha && tree.truncated === false && Array.isArray(tree.tree) && tree.tree.length <= 20000, 'Visual source tree is incomplete or different.');
    const sources = new Map(), get = async path => { const value = await this.fetchBytes(`https://raw.githubusercontent.com/${VISUAL_REPOSITORY}/${meta.sha}/${path}`, MAX_TEXT); sources.set(path, value); return value; };
    const manifest = validateManifest(json(await get(VISUAL_MANIFEST_PATH), MAX_TEXT));
    // Fetch only the approved catalogue's text metadata, never its HTML/history.
    const paths = [...APPROVAL_PATHS, ...Object.values(manifest.cities).map(c => `atlas/${c.data}`)];
    for (let start = 0; start < paths.length; start += 4) await Promise.all(paths.slice(start, start + 4).map(get));
    return makeVisualIndex({ commit: meta.sha, tree: tree.sha, entries: tree.tree, sources });
  }
  async snapshot({ refresh = false, commit = null, catalogueSha256 = null, manifestSha256 = null, manifestGitBlob = null, tree = null, repository = VISUAL_REPOSITORY, policyVersion = VISUAL_POLICY_VERSION } = {}) {
    need(commit === null || HEX40.test(commit), 'Visual revision must be an exact commit.');
    need(repository === VISUAL_REPOSITORY && policyVersion === VISUAL_POLICY_VERSION && (catalogueSha256 === null || commit && HEX64.test(catalogueSha256)) && (manifestSha256 === null || commit && HEX64.test(manifestSha256)) && (manifestGitBlob === null || commit && HEX40.test(manifestGitBlob)) && (tree === null || commit && HEX40.test(tree)), 'Visual pin is invalid.');
    const check = index => { need((!catalogueSha256 || index.catalogueSha256 === catalogueSha256) && (!manifestSha256 || index.manifest.sha256 === manifestSha256) && (!manifestGitBlob || index.manifest.gitBlob === manifestGitBlob) && (!tree || index.tree === tree), 'Pinned visual metadata changed.', 'VISUAL_SOURCE_CONFLICT'); return index; };
    if (commit) { const prior = this.cachedIndex(commit); if (prior) return new VisualSnapshot(this, check(prior)); }
    const prior = commit ? null : this.localIndex(); if (prior && !refresh) return this.lastSnapshot = new VisualSnapshot(this, prior);
    try { const index = check(await this.fetchIndex(commit)); if(!index.projected)this.cacheIndex(index); if (!commit) atomicWrite(join(this.cacheDir, 'latest.json'), Buffer.from(JSON.stringify({ commit: index.commit }))); const result = new VisualSnapshot(this, index); if (!commit) this.lastSnapshot = result; return result; }
    catch (error) { if (!prior || commit || error.code === 'VISUAL_CACHE_UNSAFE') throw error; return this.lastSnapshot = new VisualSnapshot(this, prior, { offline: true, notice: 'The artwork update could not be verified; the previous verified catalogue is retained.', refreshError: error.code || 'VISUAL_SOURCE_INVALID' }); }
  }
  streamDescriptor(asset) {
    if(!this.streamMaps||this.seedObjects.has(asset.gitBlob))return null;
    const streamUrl=atlasStreamURL(asset);
    return streamUrl?{...asset,streamUrl}:null;
  }
  async load(index, asset) {
    const key = asset.gitBlob;
    if (!this.pending.has(key)) this.pending.set(key, (async () => {
      const path = join(this.cacheDir, 'objects', `${key}.raster`);
      let data = this.streamMaps ? this.recentMap?.key===key && this.recentMap.data : safeRead(path, MAX_IMAGE);
      if (!data && this.seedObjects.has(key)) data = safeRead(this.seedObjects.get(key), MAX_IMAGE, false);
      if (!data) data = await this.fetchBytes(`https://raw.githubusercontent.com/${VISUAL_REPOSITORY}/${index.commit}/${asset.sourcePath}`, MAX_IMAGE, asset.mediaType);
      need(data.length === asset.bytes && sha256(data) === asset.sha256 && visualGitBlobHash(data) === asset.gitBlob, 'Artwork differs from its verified source.', 'VISUAL_CACHE_CORRUPT');
      const inspected = inspectVisualRaster(data, asset.mediaType);
      need(inspected.width === asset.width && inspected.height === asset.height, 'Artwork dimensions differ from its catalogue.');
      if(this.streamMaps){
        clearTimeout(this.recentMap?.timer);
        this.recentMap={key,data,timer:setTimeout(()=>{this.recentMap=null;},60000).unref()};
      }else if(!existsSync(path))atomicWrite(path, data);
      return data;
    })());
    try { return { asset: freeze(copy(this.streamDescriptor(asset)||asset)), data: Buffer.from(await this.pending.get(key)) }; } finally { this.pending.delete(key); }
  }
}

export class VisualSnapshot {
  #repository; #index; #status;
  constructor(repository, index, status = {}) { this.#repository = repository; this.#index = freeze(copy(index.projected&&index===repository.seedIndex?index:validateIndex(index))); this.#status = freeze({ offline: false, notice: '', ...status }); Object.freeze(this); }
  get pin() { const index = this.#index; return freeze({ repository: VISUAL_REPOSITORY, commit: index.commit, tree: index.tree, manifestSha256: index.manifest.sha256, manifestGitBlob: index.manifest.gitBlob, catalogueSha256: index.catalogueSha256, policyVersion: VISUAL_POLICY_VERSION }); }
  status() { return freeze({ available: true, ...this.pin, assets: this.#index.catalogue.length, ...this.#status }); }
  catalogue() { return freeze(copy(this.#index.catalogue)); }
  get(id) { need(typeof id === 'string' && id.length <= 100, 'Visual asset ID is invalid.'); const asset = this.#index.catalogue.find(row => row.id === id); need(asset, 'This image is not in the approved atlas catalogue.', 'VISUAL_ASSET_NOT_FOUND'); return freeze(copy(asset)); }
  search(query, { kind = null, limit = 20 } = {}) { need(typeof query === 'string' && query.length <= 300 && (kind === null || ['world-map', 'city-map'].includes(kind)) && Number.isSafeInteger(limit) && limit > 0 && limit <= 50, 'Visual search options are invalid.'); const words = query.normalize('NFKD').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; need(words.length <= 30, 'Visual search has too many terms.'); return freeze(copy(this.#index.catalogue.filter(row => (!kind || row.kind === kind) && words.every(word => `${row.name} ${row.subject} ${row.kind}`.normalize('NFKD').toLowerCase().includes(word))).slice(0, limit))); }
  layers(id,places) { return publicLayers(this.#index,this.get(id),places); }
  async load(id) { return this.#repository.load(this.#index, this.get(id)); }
}
