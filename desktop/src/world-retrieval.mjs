import {supplementProfile} from './npc-release-supplement.mjs';
import reviewedProfiles from './npc-reviewed.mjs';
import {assertScopedSeed,sharedText,sharedPath,digestText} from './shared-projection.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

// A separately reviewed supplement restores only unplayed characterization
// from this exact source revision. Keep old reference releases immutable.
if(digestText(JSON.stringify(reviewedProfiles))!=='e2029c23dfa1e55b682e7fd782994f77a171ae91d3d49dedf1091ea1538f5c70')
  throw Error('Unverified NPC reference supplement.');
for(const row of Object.values(reviewedProfiles))Object.freeze(row);
Object.freeze(reviewedProfiles);

export const WORLD_REPOSITORY = 'coolcop17409-wq/new-dnd-world-campaign';
export const WORLD_POLICY_VERSION = 1;
const HEX40 = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const MAX_TEXT = 2 * 1024 * 1024;
const MAX_INDEX = 8 * 1024 * 1024;
const MAX_TOTAL = 64 * 1024 * 1024;
const MAX_FILES = 3000;
const DEFAULT_READ_CHARS = 24000;
const MAX_READ_CHARS = 40000;
const EXTENSION = /\.(?:md|json|csv|tsv|txt)$/i;
const CITY_PREFIX = /^(?:allhaven|ashcrown|bellhaven|blackweir|caereth|caer-veylan|dawnrest|dunrath|dunwall|embercrown|frostbound|gorvath|harrowdelve|hearthmeet|hearthwick|ilarath|kithring|merovar|orsaven|prismhollow|sarazir|selwick|sevenarches|southwatch|stillglade|stormhold|talaris|thalanor|thornveil|vathrune|veyport|veyrhold|vhalzareth|waymeet)-[a-z0-9-]+\.md$/;
const copy = value => structuredClone(value);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const gitBlobHash = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
function fail(code, message) { throw Object.assign(new Error(message), { code }); }
function need(ok, message, code = 'WORLD_SOURCE_INVALID') { if (!ok) fail(code, message); }
function safePath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= 700 && !/[\\\0\r\n?#%:]/.test(path) && !path.startsWith('/') && path.split('/').every(part => part && part !== '.' && part !== '..');
}
function decoded(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { fail('WORLD_SOURCE_INVALID', 'A shared source is not valid UTF-8 text.'); }
}
function readJSON(bytes, max = MAX_INDEX) {
  need(bytes.length <= max, 'A shared source index exceeds its size limit.');
  try { return JSON.parse(decoded(bytes)); } catch (error) { if (error.code) throw error; fail('WORLD_SOURCE_INVALID', 'A shared source index is not valid JSON.'); }
}

/** Repository ownership policy. These are DM retrieval scopes, never player disclosures. */
export function classifyWorldPath(path) {
  if (!safePath(path) || !EXTENSION.test(path)) return { eligible: false, reason: 'unsupported-file' };
  if (/^(?:campaigns\/|campaign\/|data\/|trackers\/|archive\/|runtime\/|engine\/|automation\/|desktop\/)/.test(path) || ['README.md', 'AGENTS.md'].includes(path)) return { eligible: false, reason: 'instance-or-execution-owner' };
  if (path.startsWith('rulesets/')) return { eligible: true, scope: 'rules-reference', authority: 'selected-rules-only', privateToDM: true, warning: 'Apply only this campaign’s selected 2014 rules and enabled homebrew. Examples and references do not enable a module or grant character exceptions.' };
  if (path.startsWith('world/politics/')) return { eligible: true, scope: 'mixed-world-reference', authority: 'setting-with-scoped-evidence', privateToDM: true, warning: 'This setting owner can include dated campaign evidence. Reuse established setting facts only; do not inherit Valenthia’s events, relationships, possessions, knowledge or outcomes.' };
  if (path.startsWith('world/')) return { eligible: true, scope: 'world', authority: 'shared-setting', privateToDM: true, warning: 'Shared geography, setting and curated baseline are reference facts. A baseline is not a reset of this local campaign or a grant of player knowledge.' };
  if (path.startsWith('content/adventure-templates/')) return { eligible: true, scope: 'shared-preparation', authority: 'prospective-definition', privateToDM: true, warning: 'Prepared or draft scenario definitions, not accepted play, current NPC positions, heard rumors, accepted quests or ownership. Review scope, readiness and local circumstances before use.' };
  if (path.startsWith('content/atlas-editorial/')) return { eligible: true, scope: 'editorial-reference', authority: 'review-not-canon', privateToDM: true, warning: 'Editorial review and historical comparison; use current owning atlas records for facts. Scores do not establish playable events.' };
  if (path.startsWith('content/')) return { eligible: true, scope: 'shared-reference', authority: 'shared-content', privateToDM: true, warning: 'Shared content is not this campaign’s discoveries or accepted history. Preserve its explicit scope and source references.' };
  if (/^prep\/dm-only\/(?:city-adventures|encounter-regions|bestiary-index|world-development|adventures)\//.test(path) || path === 'prep/dm-only/random-encounter-catalogue.md') return { eligible: true, scope: 'mixed-preparation', authority: 'reference-only', privateToDM: true, warning: 'Legacy DM preparation may include current-instance evidence, retired drafts and source-specific mechanics. Do not transfer another campaign’s events, private character facts or outcomes. Prefer the curated shared adventure edition; verify edition, eligibility and selected rules.' };
  if (path.startsWith('prep/dm-only/npcs/') && CITY_PREFIX.test(path.slice('prep/dm-only/npcs/'.length))) return { eligible: true, scope: 'mixed-npc-reference', authority: 'reference-only', privateToDM: true, warning: 'Possible city NPC definition with scoped preparation. Do not copy Valenthia contacts, knowledge, relations, possessions or current activity into another campaign. Local instances establish their own encounters and development.' };
  return { eligible: false, reason: 'unclassified-or-personal-preparation' };
}

function entryList(tree) {
  need(Array.isArray(tree) && tree.length <= 20000, 'The repository tree is missing or too large.');
  const entries = [], excluded = {}, seen = new Set();
  let totalBytes = 0;
  for (const row of tree) {
    need(row && safePath(row.path), 'The repository tree contains an unsafe path.');
    need(!seen.has(row.path), 'The repository tree repeats a path.'); seen.add(row.path);
    const policy = classifyWorldPath(row.path);
    if (row.type !== 'blob' || !policy.eligible) { const reason = row.type === 'tree' ? 'directory' : policy.reason || 'unsupported-object'; excluded[reason] = (excluded[reason] || 0) + 1; continue; }
    need(row.mode === '100644' && HEX40.test(row.sha), 'A shared text source must be a regular Git blob.');
    need(Number.isSafeInteger(row.size) && row.size >= 0 && row.size <= MAX_TEXT, 'A shared text source exceeds its size limit.');
    totalBytes += row.size;
    entries.push({ path: row.path, gitBlob: row.sha, bytes: row.size, ...policy });
  }
  need(entries.length > 0 && entries.length <= MAX_FILES && totalBytes <= MAX_TOTAL, 'The shared source catalogue exceeds its limits or is empty.');
  return { entries: entries.sort((a, b) => a.path.localeCompare(b.path, 'en')), excluded, totalBytes };
}

export function makeWorldIndex({ commit, tree, entries }) {
  need(HEX40.test(commit) && HEX40.test(tree), 'An immutable source commit and tree are required.');
  const selected = entryList(entries);
  const body = { schemaVersion: 1, policyVersion: WORLD_POLICY_VERSION, repository: WORLD_REPOSITORY, commit, tree, ...selected };
  return { ...body, indexSha256: sha256(Buffer.from(JSON.stringify(body))) };
}
function validateIndex(index) {
  need(index?.schemaVersion === 1 && index.policyVersion === WORLD_POLICY_VERSION && index.repository === WORLD_REPOSITORY && HEX40.test(index.commit) && HEX40.test(index.tree) && HEX64.test(index.indexSha256), 'The cached shared source catalogue is invalid.');
  const { indexSha256: expected, ...body } = index;
  need(sha256(Buffer.from(JSON.stringify(body))) === expected, 'The cached source catalogue checksum changed.', 'WORLD_CACHE_CORRUPT');
  need(Array.isArray(index.entries) && index.entries.length <= MAX_FILES, 'The cached shared source entries are invalid.');
  const fresh = entryList(index.entries.map(row => ({ path: row.path, mode: '100644', type: 'blob', sha: row.gitBlob, size: row.bytes })));
  need(JSON.stringify(fresh.entries) === JSON.stringify(index.entries) && fresh.totalBytes === index.totalBytes, 'The source catalogue no longer matches its ownership policy.', 'WORLD_CACHE_CORRUPT');
  if(index.editions) {
    const paths=new Set(index.entries.map(e=>e.path));
    for(const [path,row] of Object.entries(index.editions))
      need(paths.has(path)&&row?.version===1&&HEX64.test(row.sha256)&&HEX64.test(row.originalSha256),'The scoped edition metadata is invalid.');
  }
  return index;
}

function safeDir(path) {
  if (existsSync(path)) need(lstatSync(path).isDirectory() && !lstatSync(path).isSymbolicLink(), 'The shared cache directory is unsafe.', 'WORLD_CACHE_UNSAFE');
  else mkdirSync(path, { recursive: true, mode: 0o700 });
}
function safeRead(path, max) {
  if (!existsSync(path)) return null;
  const parent = lstatSync(dirname(path)); need(parent.isDirectory() && !parent.isSymbolicLink(), 'A shared cache parent directory is unsafe.', 'WORLD_CACHE_UNSAFE');
  const stat = lstatSync(path); need(stat.isFile() && !stat.isSymbolicLink() && stat.size <= max, 'A shared cache object is unsafe.', 'WORLD_CACHE_UNSAFE');
  return readFileSync(path);
}
function atomicWrite(path, bytes) {
  safeDir(dirname(path));
  if (existsSync(path)) need(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(), 'A shared cache destination is unsafe.', 'WORLD_CACHE_UNSAFE');
  const temp = `${path}.${randomUUID()}.tmp`;
  try { writeFileSync(temp, bytes, { mode: 0o600, flag: 'wx' }); renameSync(temp, path); }
  finally { if (existsSync(temp)) unlinkSync(temp); }
}
async function mapConcurrent(rows, concurrency, fn) {
  let cursor = 0;
  const output = new Array(rows.length);
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, async () => {
    while (cursor < rows.length) { const i = cursor++; output[i] = await fn(rows[i], i); }
  }));
  return output;
}

export class WorldRepository {
  constructor({ cacheDir, fetchImpl = globalThis.fetch, seedPath = resolve(dirname(fileURLToPath(import.meta.url)), '../content/world-repository.seed.json'), timeoutMs = 20000 } = {}) {
    need(typeof cacheDir === 'string' && cacheDir.length > 0, 'A local shared-content cache directory is required.');
    this.cacheDir = resolve(cacheDir); safeDir(this.cacheDir);
    for (const sub of ['indexes', 'objects']) safeDir(join(this.cacheDir, sub));
    this.fetch = fetchImpl; this.timeoutMs = timeoutMs; this.lastSnapshot = null; this.seedChunks = new Map(); this.seedObjects = new Map(); this.seedIndex = null; this.loads = new Map(); this.projections={}; this.searchIndexes=new Map();
    const seedBytes = seedPath && safeRead(seedPath, MAX_INDEX);
    if (seedBytes) {
      const seed = readJSON(seedBytes);
      if(seed.projections)this.projections=assertScopedSeed('world-repository.seed.json',seedBytes,seed.projections);
      this.seedIndex = validateIndex(seed.index);
      need(seed.schemaVersion === 1 && Array.isArray(seed.chunks) && seed.chunks.length <= 100, 'The bundled shared-source seed is invalid.');
      const known = new Set(this.seedIndex.entries.map(e => e.gitBlob));
      for (const chunk of seed.chunks) {
        need(/^world-repository\.part-\d{3}\.json\.gz$/.test(chunk.file) && HEX64.test(chunk.sha256) && Number.isSafeInteger(chunk.bytes) && chunk.bytes > 0 && chunk.bytes <= MAX_TEXT && Array.isArray(chunk.blobs), 'A bundled shared-source chunk is invalid.');
        for (const blob of chunk.blobs) { need(known.has(blob) && !this.seedChunks.has(blob), 'A bundled shared-source blob is duplicated or unknown.'); this.seedChunks.set(blob, { ...chunk, path: join(dirname(seedPath), chunk.file) }); }
      }
      need(this.seedChunks.size === known.size, 'The bundled shared-source seed is incomplete.');
      this.cacheIndex(this.seedIndex);
    }
  }
  status() {
    if (this.lastSnapshot) return this.lastSnapshot.status();
    let index = this.seedIndex;
    const latest = safeRead(join(this.cacheDir, 'latest.json'), 1000);
    if (latest) { const value = readJSON(latest, 1000); if (HEX40.test(value.commit)) index = this.cachedIndex(value.commit) || index; }
    return index ? this.snapshot(index, true, 'Shared references are available locally. New selection can check GitHub; existing campaigns retain their saved revision.').status() : { available: false, repository: WORLD_REPOSITORY, commit: null, documents: 0, cachedDocuments: 0, complete: false, offline: true, notice: 'Shared references have not been downloaded yet.' };
  }
  cacheIndex(index) {
    validateIndex(index);
    const path = join(this.cacheDir, 'indexes', index.editions ? `${index.commit}.${index.indexSha256}.json` : `${index.commit}.json`), prior = safeRead(path, MAX_INDEX);
    if (prior) need(validateIndex(readJSON(prior)).indexSha256 === index.indexSha256, 'An immutable source commit changed its catalogue.', 'WORLD_SOURCE_CONFLICT');
    else atomicWrite(path, Buffer.from(JSON.stringify(index)));
  }
  cachedIndex(commit, digest=null) {
    need(HEX40.test(commit), 'Choose an exact immutable shared revision.');
    if(digest){
      need(HEX64.test(digest),'Choose a verified reference digest.');
      const edition=safeRead(join(this.cacheDir,'indexes',`${commit}.${digest}.json`),MAX_INDEX);
      if(edition){
        const index=validateIndex(readJSON(edition));
        need(index.commit===commit&&index.indexSha256===digest,'The scoped edition has changed.','WORLD_CACHE_CORRUPT');
        return index;
      }
    }
    const bytes = safeRead(join(this.cacheDir, 'indexes', `${commit}.json`), MAX_INDEX);
    return bytes ? validateIndex(readJSON(bytes)) : null;
  }
  async fetchBytes(url, max) {
    const u = new URL(url);
    need(u.protocol === 'https:' && ['api.github.com', 'raw.githubusercontent.com'].includes(u.hostname) && !u.username && !u.password && !u.port, 'Unapproved shared-content origin.');
    let response;
    try { response = await this.fetch(url, { method: 'GET', redirect: 'error', headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(this.timeoutMs) }); }
    catch { fail('WORLD_NETWORK_UNAVAILABLE', 'GitHub could not be reached. Previously cached sources remain available.'); }
    need(!response.redirected && (!response.url || new URL(response.url).href === u.href), 'A shared-content request redirected.', 'WORLD_SOURCE_INVALID');
    if (!response.ok) fail(response.status === 403 || response.status === 429 ? 'WORLD_RATE_LIMITED' : 'WORLD_NETWORK_UNAVAILABLE', `GitHub shared content is unavailable (${response.status}). Cached sources are unchanged.`);
    const declared = response.headers?.get?.('content-length');
    need(!declared || /^\d+$/.test(declared) && Number(declared) <= max, 'A shared-content response exceeds its size limit.');
    if (!response.body?.getReader) { const bytes = Buffer.from(await response.arrayBuffer()); need(bytes.length <= max, 'A shared-content response exceeds its size limit.'); return bytes; }
    const reader = response.body.getReader(), chunks = []; let length = 0;
    try { while (true) { const { value, done } = await reader.read(); if (done) break; length += value.length; need(length <= max, 'A shared-content response exceeds its size limit.'); chunks.push(Buffer.from(value)); } }
    catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
    return Buffer.concat(chunks);
  }
  snapshot(index, offline = false, notice = '') { return new WorldSnapshot(this, index, { offline, notice }); }
  async open({ commit = null, indexSha256 = null, tree = null, repository = WORLD_REPOSITORY, policyVersion = WORLD_POLICY_VERSION, refresh = false, offline = false } = {}) {
    need(commit === null || HEX40.test(commit), 'Shared references must use an exact commit, not a mutable branch.');
    need(indexSha256 === null || commit && HEX64.test(indexSha256), 'The saved shared-reference digest requires an exact commit.');
    need(repository === WORLD_REPOSITORY && policyVersion === WORLD_POLICY_VERSION && (tree === null || commit && HEX40.test(tree)), 'The saved shared-reference repository or policy is invalid.', 'WORLD_SOURCE_CONFLICT');
    const checkPin = index => { if (indexSha256) need(index.indexSha256 === indexSha256, 'The campaign’s pinned reference catalogue changed.', 'WORLD_SOURCE_CONFLICT'); if (tree) need(index.tree === tree, 'The campaign’s pinned reference tree changed.', 'WORLD_SOURCE_CONFLICT'); return index; };
    if (commit) {
      const cached = this.cachedIndex(commit,indexSha256);
      if (cached) return this.lastSnapshot = this.snapshot(checkPin(cached), offline);
      need(!offline, 'The campaign’s pinned shared revision is not cached.', 'WORLD_SOURCE_UNAVAILABLE');
    } else if (!refresh || offline) {
      const latest = safeRead(join(this.cacheDir, 'latest.json'), 1000), cached = latest ? this.cachedIndex(readJSON(latest, 1000).commit) : this.seedIndex;
      if (cached) return this.lastSnapshot = this.snapshot(cached, offline, 'Using the locally available immutable shared revision.');
      need(!offline, 'Shared references are not cached.', 'WORLD_SOURCE_UNAVAILABLE');
    }
    try {
      const meta = readJSON(await this.fetchBytes(`https://api.github.com/repos/${WORLD_REPOSITORY}/commits/${commit || 'main'}`, MAX_INDEX));
      need(HEX40.test(meta.sha) && HEX40.test(meta.commit?.tree?.sha) && (!commit || meta.sha === commit), 'GitHub returned a different source revision.');
      let index = this.cachedIndex(meta.sha);
      if (!index) {
        const tree = readJSON(await this.fetchBytes(`https://api.github.com/repos/${WORLD_REPOSITORY}/git/trees/${meta.commit.tree.sha}?recursive=1`, MAX_INDEX));
        need(tree.sha === meta.commit.tree.sha && tree.truncated === false, 'GitHub returned an incomplete or different repository tree.');
        index = makeWorldIndex({ commit: meta.sha, tree: tree.sha, entries: tree.tree }); this.cacheIndex(index);
      }
      need(index.tree === meta.commit.tree.sha, 'The source commit’s immutable tree changed.', 'WORLD_SOURCE_CONFLICT');
      checkPin(index);
      if (!commit) atomicWrite(join(this.cacheDir, 'latest.json'), Buffer.from(JSON.stringify({ commit: index.commit })));
      return this.lastSnapshot = this.snapshot(index, false, 'GitHub source revision verified; files are read at that immutable revision.');
    } catch (error) {
      if (commit || !['WORLD_NETWORK_UNAVAILABLE', 'WORLD_RATE_LIMITED'].includes(error.code)) throw error;
      const latest = safeRead(join(this.cacheDir, 'latest.json'), 1000), cached = latest ? this.cachedIndex(readJSON(latest, 1000).commit) : this.seedIndex;
      if (!cached) throw error;
      return this.lastSnapshot = this.snapshot(cached, true, `${error.message} Using the cached revision ${cached.commit.slice(0, 8)}.`);
    }
  }
  async refresh() { const snapshot = await this.open({ refresh: true }); await snapshot.warm(); return snapshot.status(); }
  isProjected(blob){return Object.hasOwn(this.projections,blob);}
  seedObject(blob) {
    if (this.seedObjects.has(blob)) return this.seedObjects.get(blob);
    const chunk = this.seedChunks.get(blob); if (!chunk) return null;
    const bytes = safeRead(chunk.path, MAX_TEXT);
    need(bytes && bytes.length === chunk.bytes && sha256(bytes) === chunk.sha256, 'A bundled shared-reference chunk failed its checksum.', 'WORLD_CACHE_CORRUPT');
    let decodedChunk;
    try { decodedChunk = readJSON(gunzipSync(bytes, { maxOutputLength: 4 * MAX_TEXT }), 4 * MAX_TEXT); }
    catch (error) { if (error.code === 'WORLD_CACHE_CORRUPT') throw error; fail('WORLD_CACHE_CORRUPT', 'A bundled shared-reference chunk is invalid.'); }
    need(Array.isArray(decodedChunk) && decodedChunk.length === chunk.blobs.length, 'A bundled shared-reference chunk has the wrong object count.', 'WORLD_CACHE_CORRUPT');
    for (const row of decodedChunk) { const data = Buffer.from(row.text || '', 'utf8'); need(chunk.blobs.includes(row.gitBlob) && !this.seedObjects.has(row.gitBlob) && data.length <= MAX_TEXT && (this.isProjected(row.gitBlob)?sha256(data)===this.projections[row.gitBlob].sha256:gitBlobHash(data)===row.gitBlob), 'A bundled source object failed its Git checksum.', 'WORLD_CACHE_CORRUPT'); this.seedObjects.set(row.gitBlob, data); }
    return this.seedObjects.get(blob) || null;
  }
  stageEdition(row) {
    const bytes=Buffer.from(row.text,'utf8');
    need(HEX64.test(row.sha256)&&bytes.length<=MAX_TEXT&&sha256(bytes)===row.sha256,'Incorrect reviewed reference bytes.');
    const path=join(this.cacheDir,'objects',row.sha256+'.scoped');
    const prior=safeRead(path,MAX_TEXT);
    if(prior)need(prior.equals(bytes),'A shared edition changed.','WORLD_CACHE_CORRUPT');
    else atomicWrite(path,bytes);
  }
  hasObject(index,entry){
    const edition=index.editions?.[entry.path];
    return edition ? existsSync(join(this.cacheDir,'objects',edition.sha256+'.scoped')) :
      this.seedChunks.has(entry.gitBlob)||existsSync(join(this.cacheDir,'objects',entry.gitBlob+'.txt'));
  }
  async object(index, entry, { offline = false } = {}) {
    const edition=index.editions?.[entry.path];
    if(edition) {
      // Never fall back to the raw mixed owner for a reviewed projection.
      const bytes=safeRead(join(this.cacheDir,'objects',edition.sha256+'.scoped'),MAX_TEXT);
      need(bytes,'The released reference is unavailable.','WORLD_SOURCE_UNAVAILABLE');
      need(sha256(bytes)===edition.sha256,'A shared edition failed verification.','WORLD_CACHE_CORRUPT');
      return {text:decoded(bytes),sha256:edition.sha256,...(edition.sha256!==edition.originalSha256?{projection:edition}:{})};
    }
    const key = entry.gitBlob;
    if (this.loads.has(key)) return this.loads.get(key);
    const pending = (async () => {
      const path = join(this.cacheDir, 'objects', `${key}.txt`);
      let bytes = safeRead(path, MAX_TEXT);
      if (!bytes) {
        bytes = this.seedObject(key);
        if(bytes&&this.isProjected(key))return {text:decoded(bytes),sha256:sha256(bytes),projection:this.projections[key]};
      }
      if (!bytes) {
        need(!offline, 'This pinned source has not been cached for offline reading.', 'WORLD_SOURCE_UNAVAILABLE');
        bytes = await this.fetchBytes(`https://raw.githubusercontent.com/${WORLD_REPOSITORY}/${index.commit}/${entry.path.split('/').map(encodeURIComponent).join('/')}`, MAX_TEXT);
      }
      need(bytes.length === entry.bytes && gitBlobHash(bytes) === key, 'A shared source differs from its pinned Git blob.', 'WORLD_CACHE_CORRUPT');
      const text = decoded(bytes);
      if (!existsSync(path)) atomicWrite(path, bytes);
      return { text, sha256: sha256(bytes) };
    })();
    this.loads.set(key, pending);
    try { return await pending; } finally { this.loads.delete(key); }
  }
}

const SEARCH_STOP = new Set(['a','an','and','are','as','at','be','by','for','from','has','how','i','in','is','it','of','on','or','the','to','was','we','what','where','which','with']);
const tokens = query => [...new Set(query.normalize('NFKD').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [])].filter(word => word.length > 1 && !SEARCH_STOP.has(word)).slice(0, 24);
const normal = text => text.normalize('NFKD').toLowerCase();
// Search normalization can expand accented characters. Returned offsets always
// address the exact original UTF-16 string, never the normalized search copy.
function originalOffset(text, normalized, offset) {
  if (offset < 0) return 0;
  if (normalized.length === text.length) return offset;
  let raw = 0, folded = 0;
  for (const character of text) {
    const size = normal(character).length;
    if (folded + size > offset) return raw;
    folded += size; raw += character.length;
  }
  return text.length;
}
const lineOffset = (lines, index) => index === 0 ? 0 : lines.slice(0, index).reduce((sum, line) => sum + line.length + 1, 0);
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length;
export class WorldSnapshot {
  constructor(repository, index, { offline = false, notice = '' } = {}) { this.repository = repository; this.index = index; this.offline = offline; this.notice = notice; this.documents = new Map(); this.warming = null; }
  get pin() { return { repository: WORLD_REPOSITORY, commit: this.index.commit, tree: this.index.tree, indexSha256: this.index.indexSha256, policyVersion: WORLD_POLICY_VERSION }; }
  status() {
    const cached = this.index.entries.filter(e => this.repository.hasObject(this.index,e)).length;
    return { available: true, ...this.pin, documents: this.index.entries.length, cachedDocuments: cached, complete: cached === this.index.entries.length, offline: this.offline, notice: this.notice, bytes: this.index.totalBytes };
  }
  list({ prefix = '', scope = null, offset = 0, limit = 80, sharedOnly=false } = {}) {
    need(scope===null||['rules-reference','mixed-world-reference','world','shared-preparation','editorial-reference','shared-reference','mixed-preparation','mixed-npc-reference'].includes(scope),'Unknown source scope. Use null to search all, or a scope returned by world_list.');
    need(typeof prefix === 'string' && prefix.length <= 700 && (!prefix || safePath(prefix.replace(/\/$/, ''))), 'Choose a safe shared-reference prefix.');
    need(Number.isInteger(offset) && offset >= 0 && Number.isInteger(limit) && limit >= 1 && limit <= 100 && (scope === null || typeof scope === 'string'), 'Invalid reference listing range.');
    const rows = this.index.entries.filter(e => (!sharedOnly||sharedPath(e.path)) && e.path.startsWith(prefix) && (!scope || e.scope === scope));
    return { privateToDM: true, pin: this.pin, total: rows.length, offset, nextOffset: offset + limit < rows.length ? offset + limit : null, entries: copy(rows.slice(offset, offset + limit)) };
  }
  source(entry, digest, startLine, endLine, range = {}) { return { repository: WORLD_REPOSITORY, commit: this.index.commit, tree: this.index.tree, indexSha256: this.index.indexSha256, path: entry.path, gitBlob: entry.gitBlob, sha256: digest, startLine, endLine, ...range, url: `https://github.com/${WORLD_REPOSITORY}/blob/${this.index.commit}/${entry.path}`+(range.projection?'':'#L'+startLine) }; }
  async document(entry,sharedOnly=false) {
    if (!this.documents.has(entry.path)) this.documents.set(entry.path, await this.repository.object(this.index, entry, { offline: this.offline }));
    const original=this.documents.get(entry.path);
    if(!sharedOnly)return original;
    // Keep the verified upstream manifest immutable. The desktop edition
    // uses a local bridge guide grounded in the shared map instead of
    // inheriting a companion, a meeting or a relationship from another save.
    if(entry.path==='content/adventure-templates/packages/city-harrowdelve-v1.dependencies.json'&&
      entry.gitBlob==='c23464f089ac5cc449b5a56aee3e122a91f23558'&&
      original.sha256==='eaf6bea13a2b37a7c6d94c92e234c2723c239d5f050a130b6d08a2f8eba48f5e'){
      const {schema_version,template_id,version,status,root,shared_dependencies}=JSON.parse(original.text);
      const text=JSON.stringify({schema_version,template_id,version,status,root,
        shared_dependencies:[...shared_dependencies.filter(r=>sharedPath(r.path)),
          {path:'content/city-maps/harrowdelve.json',blob:'2753337aef393bcdb172c6d298a1a255a66983a9',role:'local navigation'}],
        localSupport:'At Centerbridge Exchange, an available bridge guide can point out the road to the Temple of the Bridgewardens. The guide prefers to inspect cracks before taking another crossing. Establish their presence, terms and knowledge locally. The party can also ask at the temple or leave.'},null,2);
      return {text,sha256:digestText(text),projection:{version:1,originalSha256:original.sha256,sha256:digestText(text)}};
    }
    const edition=this.index.editions?.[entry.path];
    if(edition&&entry.scope==='mixed-npc-reference')return supplementProfile(entry,edition,original)||original;
    const profile=entry.scope==='mixed-npc-reference'&&reviewedProfiles[entry.gitBlob];
    if(profile&&profile[0]===entry.path&&profile[1]===(original.projection?.originalSha256||original.sha256)){
      const [,originalSha256,text]=profile,sha256=digestText(text);
      return {text,sha256,projection:{version:1,originalSha256,sha256}};
    }
    if(original.projection)return original;
    const text=sharedText(entry.path,original.text);
    return text===original.text?original:{text,sha256:digestText(text),projection:{version:1,originalSha256:original.sha256,sha256:digestText(text)}};
  }
  async searchIndex(sharedOnly){
    const key=this.index.indexSha256+':'+sharedOnly;
    if(!this.repository.searchIndexes.has(key)){
      const build=async()=>{
        await this.warm();
        const rows=[],postings=new Map(),aliases=new Map();
        for(const entry of this.index.entries){
          if(sharedOnly&&!sharedPath(entry.path))continue;
          const doc=await this.document(entry,sharedOnly);
          if(!doc.text&&doc.projection)continue;
          const body=normal(doc.text),path=normal(entry.path),index=rows.length;
          rows.push({doc,entry,path,body});
          for(const word of new Set((path+' '+body).match(/[\p{L}\p{N}]{2,80}/gu)||[])){
            if(SEARCH_STOP.has(word))continue;
            if(!postings.has(word))postings.set(word,[]);
            postings.get(word).push(index);
          }
          if(entry.path==='world/geography/hierarchy-v1.json'){
            const {nodes=[]}=JSON.parse(doc.text);
            for(const n of nodes)for(const name of [n.id,n.name,n.display_name,...(n.aliases||[])]){
              if(!name)continue;
              const key=normal(name);
              if(!aliases.has(key))aliases.set(key,new Set());
              if(n.source?.path)aliases.get(key).add(n.source.path);
            }
          }
        }
        return {rows,postings,aliases};
      };
      if(this.repository.searchIndexes.size>=2)this.repository.searchIndexes.delete(this.repository.searchIndexes.keys().next().value);
      this.repository.searchIndexes.set(key,build().catch(error=>{this.repository.searchIndexes.delete(key);throw error;}));
    }
    return this.repository.searchIndexes.get(key);
  }
  async warm() {
    if (!this.warming) this.warming = mapConcurrent(this.index.entries, 8, e => this.document(e)).catch(error => { this.warming = null; throw error; });
    await this.warming; return this.status();
  }
  async read(path, { startLine = 1, endLine = null, startChar = 0, maxChars = DEFAULT_READ_CHARS, sharedOnly=false } = {}) {
    need(safePath(path), 'Choose an exact safe repository source path.');
    const policy = classifyWorldPath(path); need(policy.eligible&&(!sharedOnly||sharedPath(path)), 'This path belongs to an instance, execution system or unclassified private preparation. Use the local campaign/source-import tools for its own records.', 'WORLD_SCOPE_DENIED');
    const entry = this.index.entries.find(e => e.path === path); need(entry, 'This source is not in the campaign’s pinned shared revision.', 'WORLD_SOURCE_MISSING');
    need(Number.isInteger(startLine) && startLine >= 1 && (endLine === null || Number.isInteger(endLine) && endLine >= startLine && endLine - startLine < 250), 'Read at most 250 source lines at a time.');
    need(Number.isSafeInteger(startChar) && startChar >= 0 && Number.isInteger(maxChars) && maxChars >= 1 && maxChars <= MAX_READ_CHARS, `Use a nonnegative character offset and at most ${MAX_READ_CHARS} characters.`);
    const doc = await this.document(entry,sharedOnly), lines=doc.text.split('\n');
    need(!doc.projection||doc.text.length,'No shared edition is available for this source.','WORLD_SCOPE_DENIED');
    const end = Math.min(endLine ?? startLine + 149, lines.length);
    need(Number.isInteger(startLine) && startLine >= 1 && Number.isInteger(end) && end >= startLine && end - startLine < 250, 'Read at most 250 existing source lines at a time.');
    const selected = lines.slice(startLine - 1, end).join('\n');
    need(startChar <= selected.length, 'The character offset is outside the selected source lines.');
    const stopChar = Math.min(selected.length, startChar + maxChars), text = selected.slice(startChar, stopChar);
    const absoluteStart = lineOffset(lines, startLine - 1) + startChar, absoluteEnd = absoluteStart + text.length;
    const nextChar = stopChar < selected.length ? stopChar : null;
    const nextLine = nextChar === null && end < lines.length ? end + 1 : null;
    const nextRead = nextChar !== null ? { path, startLine, endLine: end, startChar: nextChar, maxChars } : nextLine !== null ? { path, startLine: nextLine, endLine: null, startChar: 0, maxChars } : null;
    return { privateToDM: true, source: this.source(entry, doc.sha256, lineAt(doc.text, absoluteStart), lineAt(doc.text, absoluteEnd > absoluteStart ? absoluteEnd - 1 : absoluteEnd), { ...(doc.projection?{projection:doc.projection,offsetBasis:'scoped edition'}:{}), startChar: absoluteStart, endChar: absoluteEnd, charEncoding: 'utf16-code-units' }), scope: entry.scope, authority: entry.authority, warning: entry.warning, totalLines: lines.length, documentChars: doc.text.length, selection: { startLine, endLine: end }, totalChars: selected.length, startChar, endChar: stopChar, charEncoding: 'utf16-code-units', truncated: startChar > 0 || stopChar < selected.length, nextChar, nextLine, nextRead, separatorAfter: nextLine === null ? '' : '\n', text };
  }
  async search(query, { limit = 8, scope = null, sharedOnly=false, state=null } = {}) {
    need(scope===null||['rules-reference','mixed-world-reference','world','shared-preparation','editorial-reference','shared-reference','mixed-preparation','mixed-npc-reference'].includes(scope),'Unknown source scope. Use null to search all, or a scope returned by world_list.');
    need(typeof query === 'string' && query.trim() && query.length <= 500 && Number.isInteger(limit) && limit >= 1 && limit <= 20 && (scope === null || typeof scope === 'string'), 'Use a short literal search and at most 20 results.');
    const terms = tokens(query); need(terms.length > 0, 'Use words or a source identity in the search.');
    const index=await this.searchIndex(sharedOnly),phrase=normal(query.trim()),ranked=[],results=[];
    const cityId=state?.scene?.locationId||state?.scene?.id;
    const places=index.aliases.get(normal(String(cityId||'')))||new Set();
    const exact=index.aliases.get(phrase)||new Set();
    const ids=new Set();
    for(const term of terms){
      const parts=term.match(/[\p{L}\p{N}]{2,80}/gu)||[];
      for(const part of parts)for(const i of index.postings.get(part)||[])ids.add(i);
    }
    // Preserve substring retrieval for names embedded in IDs or long lines.
    for(const [i,row] of index.rows.entries()){
      if(!ids.has(i)&&!exact.has(row.entry.path)&&!terms.some(w=>row.body.includes(w)||row.path.includes(w)))continue;
      const {entry,path,body}=row;
      if(scope&&entry.scope!==scope)continue;
      const matched=terms.filter(w=>body.includes(w)||path.includes(w));
      if(!matched.length&&!exact.has(entry.path))continue;
      let score=matched.reduce((s,w)=>s+10+Math.log2((index.rows.length+1)/((index.postings.get(w)?.length||0)+1))+(path.includes(w)?8:0),0);
      if(path.includes(phrase))score+=26;
      if(body.includes(phrase))score+=23;
      if(exact.has(entry.path))score+=110;
      if(places.has(entry.path))score+=10;
      const city=/^content\/city-maps\/([a-z0-9-]+)\.json$/.exec(path);
      if(city&&city[1].replaceAll('-',' ')===phrase)score+=100;
      if(entry.scope==='editorial-reference')score*=.3;
      if(entry.scope==='mixed-preparation')score*=.6;
      if(entry.scope==='shared-preparation'&&/adventure|quest|opportunity|threat/.test(phrase))score+=16;
      if(entry.scope==='mixed-world-reference'&&/law|politic|religion|faith|government|faction/.test(phrase))score+=18;
      ranked.push({...row,matched,score:Math.round(score*100)/100});
    }
    ranked.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path,'en'));
    for(const {entry,body,doc,matched,score} of ranked.slice(0,limit)){
      const candidates = matched.filter(term => body.includes(term)).sort((a, b) => b.length - a.length || body.indexOf(a) - body.indexOf(b));
      const normalizedAt = body.indexOf(phrase) >= 0 ? body.indexOf(phrase) : candidates.length ? body.indexOf(candidates[0]) : 0;
      const hit = originalOffset(doc.text, body, normalizedAt), lines = doc.text.split('\n'), at = lineAt(doc.text, hit) - 1;
      const start = Math.max(0, at - 1), end = Math.min(lines.length, at + 3), span = lines.slice(start, end).join('\n'), base = lineOffset(lines, start), within = hit - base;
      const excerptStart = Math.max(0, Math.min(within - 350, span.length - 1400)), excerpt = span.slice(excerptStart, excerptStart + 1400);
      const absoluteStart = base + excerptStart, absoluteEnd = absoluteStart + excerpt.length;
      const readHint = { path: entry.path, startLine: start + 1, endLine: end, startChar: Math.max(0, within - 4000), maxChars: DEFAULT_READ_CHARS };
      results.push({ path: entry.path, scope: entry.scope, authority: entry.authority, warning: entry.warning, score, matchedTerms: matched, source: this.source(entry, doc.sha256, lineAt(doc.text, absoluteStart), lineAt(doc.text, absoluteEnd > absoluteStart ? absoluteEnd - 1 : absoluteEnd), { ...(doc.projection?{projection:doc.projection,offsetBasis:'scoped edition'}:{}), startChar: absoluteStart, endChar: absoluteEnd, charEncoding: 'utf16-code-units' }), readHint, excerpt, excerptTruncated: span.length > excerpt.length });
    }
    results.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path, 'en'));
    return { privateToDM: true, pin: this.pin, query, searchedDocuments:index.rows.length, complete:true, totalMatches:ranked.length, results: results.slice(0, limit), warning: 'Search finds source references, not established events or automatic player discoveries. Read the relevant source section and apply its scope before adjudication.' };
  }
}
