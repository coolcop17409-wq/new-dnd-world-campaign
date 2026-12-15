import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, lstatSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'coolcop17409-wq/new-dnd-world-campaign';
const MAX_FILE = 2 * 1024 * 1024;
const MAX_PACKAGE = 8 * 1024 * 1024;
const ROLES = ['rules', 'starters', 'atlas', 'adventure', 'startingScene'];
const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const requireValue = (value, message) => { if (!value) fail('CONTENT_INVALID', message); };
const text = value => typeof value === 'string' && value.trim().length > 0;
const unique = (rows, label) => { requireValue(Array.isArray(rows), `${label} must be an array`); const ids = rows.map(row => row?.id); requireValue(ids.every(text) && new Set(ids).size === ids.length, `${label} needs unique IDs`); return new Set(ids); };

/** Content is plain bounded JSON; there is deliberately no JavaScript, HTML or code loader. */
function parseJSON(bytes, label) {
  requireValue(bytes.length <= MAX_FILE, `${label} is too large`);
  let parsed;
  try { parsed = JSON.parse(bytes.toString('utf8')); } catch { fail('CONTENT_INVALID', `${label} is not valid JSON`); }
  const inspect = (value, depth = 0) => {
    requireValue(depth < 32, `${label} is nested too deeply`);
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        requireValue(!['__proto__', 'prototype', 'constructor'].includes(key), `${label} contains an unsafe key`);
        inspect(child, depth + 1);
      }
    }
  };
  inspect(parsed);
  return parsed;
}

export function validateManifest(manifest) {
  requireValue(manifest?.schemaVersion === 1, 'Unsupported content manifest schema');
  requireValue(manifest.id === 'solo-dnd-world-orsaven-starter', 'Unknown content package');
  requireValue(/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(manifest.version), 'Invalid content version');
  requireValue(manifest.edition === '2014', 'Only the selected 2014 rules are supported');
  requireValue(manifest.sourceRepository === REPOSITORY, 'Content repository mismatch');
  requireValue(/^[a-f0-9]{40}$/.test(manifest.sourceCommit), 'Missing source commit');
  requireValue(Array.isArray(manifest.files) && manifest.files.length === ROLES.length, 'Unexpected content file count');
  let total = 0;
  const paths = new Set();
  for (const row of manifest.files) {
    requireValue(row && /^[a-z][a-z0-9-]*\.json$/.test(row.path) && row.path !== 'manifest.json', 'Unsafe content path');
    requireValue(!paths.has(row.path), 'Duplicate content file'); paths.add(row.path);
    requireValue(row.mediaType === 'application/json', 'Executable or unsupported content file');
    requireValue(/^[a-f0-9]{64}$/.test(row.sha256), 'Invalid content digest');
    requireValue(Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= MAX_FILE, 'Invalid content size');
    total += row.bytes;
  }
  requireValue(total <= MAX_PACKAGE, 'Content package is too large');
  requireValue(manifest.entrypoints && Object.keys(manifest.entrypoints).length === ROLES.length, 'Unknown content entrypoint');
  requireValue(ROLES.every(role => paths.has(manifest.entrypoints[role])), 'Missing content entrypoint');
  requireValue(new Set(Object.values(manifest.entrypoints)).size === ROLES.length, 'Repeated content entrypoint');
  requireValue(Array.isArray(manifest.assets) && manifest.assets.length === 0, 'This alpha only accepts packaged diagram data; image asset approval is not implemented');
  return manifest;
}

export function validateContent(content) {
  const { rules, starters, atlas, adventure, startingScene } = content;
  requireValue(rules?.edition === '2014' && rules.healingPotions === false, 'Selected 2014/world rules required');
  requireValue(rules.rest?.mode === 'standard' && rules.rest.shortMinutes === 60 && rules.rest.longMinutes === 480, 'Unreviewed rest rules');
  requireValue(Array.isArray(rules.sourcePins) && rules.sourcePins.length >= 4 && rules.sourcePins.every(p => text(p.path) && /^[a-f0-9]{64}$/.test(p.sha256)), 'Missing rule/source pins');
  const starterIds = unique(starters, 'Starters');
  requireValue(starterIds.has('fighter') && starterIds.has('wizard'), 'Both reviewed starters are required');
  for (const starter of starters) {
    const c = starter.character;
    requireValue(c?.level === 3 && c.ancestry === 'Human (standard, 2014)' && text(c.name), 'Unsupported starting character');
    requireValue(c.hp && Number.isInteger(c.hp.max) && c.hp.max > 0 && c.hp.current === c.hp.max && c.hp.temp === 0, 'Invalid starting HP');
    requireValue(Number.isInteger(c.ac) && c.ac > 0 && c.proficiencyBonus === 2, 'Invalid defenses or proficiency');
    requireValue(['str','dex','con','int','wis','cha'].every(a => Number.isInteger(c.abilities?.[a]) && c.abilities[a] >= 3 && c.abilities[a] <= 20), 'Missing ability scores');
    unique(c.inventory, 'Inventory'); unique(c.skills, 'Skills'); unique(c.saves, 'Saving throws'); unique(c.resources, 'Resources'); unique(c.features, 'Features'); unique(c.spells, 'Spells');
    requireValue(c.inventory.every(i => Number.isSafeInteger(i.quantity) && i.quantity > 0 && text(i.source)), 'Invalid inventory or provenance');
    requireValue(c.resources.every(r => Number.isSafeInteger(r.max) && r.max >= 0 && r.current === r.max && text(r.recovery)), 'Invalid resource pools');
    requireValue(c.spells.every(s => text(s.source) && text(s.castingTime) && text(s.range) && text(s.components) && text(s.duration) && typeof s.concentration === 'boolean'), 'Incomplete spell mechanics');
    requireValue(!c.spells.some(s => rules.bannedSpells.includes(s.id)), 'A world-banned spell entered the starter');
    requireValue(c.skills.length === 18 && c.saves.length === 6, 'Incomplete character sheet');
  }
  const locationIds = unique(atlas?.locations, 'Atlas locations');
  const maps = unique(atlas?.maps, 'Maps');
  const mapById = new Map(atlas.maps.map(m => [m.id, m]));
  for (const m of atlas.maps) {
    requireValue(m.schematic === true && Number.isFinite(m.width) && Number.isFinite(m.height) && m.width > 0 && m.height > 0 && m.width < 10000 && m.height < 10000, 'Invalid schematic');
    requireValue(Array.isArray(m.areas) && Array.isArray(m.lines) && Array.isArray(m.labels), 'Incomplete diagram data');
    requireValue(!Object.hasOwn(m, 'html') && !Object.hasOwn(m, 'svg') && !Object.hasOwn(m, 'url'), 'Executable or remote diagram data');
    for (const area of m.areas) {
      requireValue(text(area.id) && text(area.label) && /^#[a-fA-F0-9]{6}$/.test(area.fill), 'Invalid diagram area');
      requireValue(['x','y','width','height'].every(k => Number.isFinite(area[k])), 'Nonfinite diagram coordinates');
      if (area.polygon) requireValue(Array.isArray(area.polygon) && area.polygon.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)), 'Invalid polygon');
    }
  }
  requireValue(locationIds.has(startingScene?.id) && maps.has(startingScene.mapId), 'Starting scene lacks a canonical location or map');
  requireValue(startingScene.markers.length === 1 && startingScene.markers[0].id === 'hero', 'Initialization cannot introduce prepared actors');
  requireValue(adventure?.status === 'prepared_for_local_alpha', 'Unreviewed starter status');
  requireValue(adventure.review && text(adventure.review.dependencies) && text(adventure.review.agency) && text(adventure.review.geography), 'Missing substantive preparation review');
  const actors = unique(adventure.actors, 'Actors'), monsters = unique(adventure.monsters, 'Creatures');
  const sites = unique(adventure.sites, 'Sites'), encounters = unique(adventure.encounters, 'Encounters');
  unique(adventure.schemes, 'Schemes'); unique(adventure.quests, 'Quests'); unique(adventure.chapters, 'Chapters');
  const locations = new Set([...locationIds, ...sites]);
  requireValue(adventure.chapters.length >= 4, 'Starter lacks several connected chapters');
  for (const a of adventure.actors) requireValue(a.id !== 'hero' && text(a.motive) && text(a.means) && text(a.knowledge) && locations.has(a.locationId) && a.stats?.hp?.max > 0, 'Actor dependency or mechanics incomplete');
  for (const s of adventure.sites) requireValue(locations.has(s.parentId) && maps.has(s.mapId) && text(s.description), 'Site dependency incomplete');
  for (const chapter of adventure.chapters) requireValue(locations.has(chapter.locationId) && (!chapter.encounterId || encounters.has(chapter.encounterId)) && text(chapter.purpose), 'Chapter dependency incomplete');
  for (const encounter of adventure.encounters) {
    requireValue(maps.has(encounter.mapId) && text(encounter.trigger) && text(encounter.telegraph) && text(encounter.tactics) && encounter.alternatives?.length >= 2, 'Encounter lacks warning or alternate approaches');
    const map = mapById.get(encounter.mapId);
    requireValue(encounter.opposition.length > 0 && encounter.opposition.every(o => monsters.has(o.definitionId) && Number.isFinite(o.x) && Number.isFinite(o.y) && o.x >= 0 && o.y >= 0 && o.x <= map.width && o.y <= map.height), 'Encounter creature or position missing');
  }
  for (const scheme of adventure.schemes) requireValue(actors.has(scheme.actorId) && scheme.status === 'unstarted' && text(scheme.means) && text(scheme.trigger) && scheme.steps.length > 0 && Number.isSafeInteger(scheme.nextCheck?.day) && Number.isSafeInteger(scheme.nextCheck?.minute), 'Independent scheme dependency missing');
  for (const quest of adventure.quests) requireValue(actors.has(quest.offererId) && quest.status === 'unintroduced' && quest.funding?.availableGp >= quest.funding.proposedInitialGp + quest.funding.proposedRescueGp, 'Quest authority or funding invalid');
  const mechanism = adventure.mechanism;
  requireValue(mechanism?.id === 'glass-pressure-engine' && sites.has(mechanism.locationId), 'Missing pressure mechanism site');
  requireValue(mechanism.coordinateUnits === 'grid-cells' && mechanism.gridSize === 40 && mechanism.scaleFeet === 5, 'Unverified mechanism coordinate units');
  requireValue(mechanism.shutters?.length === 2 && mechanism.shutters.every(s => ['left','right'].includes(s.id) && Number.isInteger(s.position?.x) && Number.isInteger(s.position?.y)), 'Invalid shutter controls');
  requireValue(mechanism.hazard?.delayRounds === 2 && mechanism.hazard.damage?.count === 2 && mechanism.hazard.damage.sides === 6 && mechanism.hazard.saveDC === 12, 'Unreviewed mechanism hazard');
  requireValue(mechanism.prism?.id === 'inert-prism' && mechanism.prism.weight === 30, 'Unverified recovery item');
  const facts = unique(adventure.facts, 'Facts');
  for (const fact of adventure.facts) requireValue(actors.has(fact.sourceActorId) && locations.has(fact.locationId) && text(fact.publicText) && text(fact.disclosureRequires), 'Fact disclosure dependency missing');
  for (const route of adventure.routes) requireValue(locations.has(route.from) && locations.has(route.to) && Number.isInteger(route.minutes) && route.minutes > 0 && (!route.alternativeAccessFactId || facts.has(route.alternativeAccessFactId)), 'Route dependency missing');
  for (const route of adventure.routes.filter(r => r.waterHatch)) {
    const crossing = route.waterHatch, owner = adventure.actors.find(a => a.id === crossing.ownerActorId);
    requireValue(owner && crossing.requiredConsent === 'crossing-ready' && crossing.capacity === 3, 'Crossing guide or consent is undefined');
    requireValue(Array.isArray(crossing.requiredItemIds) && crossing.requiredItemIds.length === 2 && crossing.requiredItemIds.every(id => owner.stats?.inventory?.some(item => item.id === id && item.quantity === 1 && item.serviceable === true)), 'Crossing equipment is missing');
    requireValue(crossing.check?.skill === 'athletics' && crossing.check.dc === 10 && crossing.minutes === 10 && crossing.retryAfterMinutes === 30, 'Crossing challenge is unreviewed');
    const fact = adventure.facts.find(f => f.id === route.alternativeAccessFactId);
    requireValue(fact?.sourceActorId === owner.id && fact.locationId === route.from && Array.isArray(fact.revealsLocationIds) && fact.revealsLocationIds.length === 1 && fact.revealsLocationIds[0] === route.to && owner.locationId === route.from, 'Crossing source is inaccessible or does not disclose its destination');
  }
  for (const scheme of adventure.schemes) for (const id of scheme.requiresActorsPresent || []) requireValue(actors.has(id), 'Scheme worker is undefined');
  requireValue(atlas.knownAtStart.every(id => locationIds.has(id)), 'Unknown starting discovery');
  return content;
}

function assemble(manifestBytes, fileBytes) {
  const manifest = validateManifest(parseJSON(manifestBytes, 'manifest.json'));
  const parsed = {};
  for (const row of manifest.files) {
    const bytes = fileBytes.get(row.path);
    requireValue(bytes && bytes.length === row.bytes && hash(bytes) === row.sha256, `Content integrity mismatch: ${row.path}`);
    parsed[row.path] = parseJSON(bytes, row.path);
  }
  const content = { id: manifest.id, version: manifest.version, sha256: hash(manifestBytes), edition: manifest.edition, manifest: clone(manifest), assets: [], sourceBytes: { manifest: manifestBytes.toString('utf8'), files: Object.fromEntries([...fileBytes].map(([name, bytes]) => [name, bytes.toString('utf8')])) } };
  for (const role of ROLES) content[role] = parsed[manifest.entrypoints[role]];
  return validateContent(content);
}


const canonical = value => JSON.stringify(sortJSON(value));
function sortJSON(value) {
  if (Array.isArray(value)) return value.map(sortJSON);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortJSON(value[key])]));
  return value;
}
/** Verify portable snapshots against their exact preserved package bytes, never just a claimed version/hash. */
export function validateContentSnapshot(snapshot, expectedPin = null) {
  requireValue(snapshot && typeof snapshot === 'object' && text(snapshot.sourceBytes?.manifest) && snapshot.sourceBytes.files && typeof snapshot.sourceBytes.files === 'object', 'Portable content is missing exact source bytes');
  const manifestBytes = Buffer.from(snapshot.sourceBytes.manifest, 'utf8');
  const manifest = validateManifest(parseJSON(manifestBytes, 'snapshot manifest'));
  requireValue(Object.keys(snapshot.sourceBytes.files).length === manifest.files.length, 'Unexpected snapshot source files');
  const files = new Map(manifest.files.map(row => {
    requireValue(text(snapshot.sourceBytes.files[row.path]), 'Missing snapshot source file');
    return [row.path, Buffer.from(snapshot.sourceBytes.files[row.path], 'utf8')];
  }));
  const verified = assemble(manifestBytes, files);
  requireValue(snapshot.id === verified.id && snapshot.version === verified.version && snapshot.sha256 === verified.sha256 && snapshot.edition === verified.edition, 'Snapshot content identity mismatch');
  if (expectedPin) requireValue(expectedPin.id === verified.id && expectedPin.version === verified.version && expectedPin.sha256 === verified.sha256, 'Campaign content pin mismatch');
  for (const role of [...ROLES, 'manifest', 'assets']) requireValue(canonical(snapshot[role]) === canonical(verified[role]), `Snapshot ${role} diverges from its pinned bytes`);
  return verified;
}

function safeRead(directory, filename) {
  const path = resolve(directory, filename);
  requireValue(path.startsWith(resolve(directory) + sep), 'Content path escaped its package');
  const stat = lstatSync(path);
  requireValue(stat.isFile() && !stat.isSymbolicLink() && stat.size <= MAX_FILE, 'Unsafe or oversized package file');
  return readFileSync(path);
}
export function loadContentFromDirectory(directory) {
  let cursor = resolve(directory);
  while (true) {
    requireValue(!lstatSync(cursor).isSymbolicLink(), 'Content directory or ancestor cannot be a symbolic link');
    const parent = dirname(cursor); if (parent === cursor) break; cursor = parent;
  }
  const manifestBytes = safeRead(directory, 'manifest.json');
  const manifest = validateManifest(parseJSON(manifestBytes, 'manifest.json'));
  return assemble(manifestBytes, new Map(manifest.files.map(f => [f.path, safeRead(directory, f.path)])));
}
export function loadBundledContent() {
  return loadContentFromDirectory(resolve(dirname(fileURLToPath(import.meta.url)), '../content'));
}

/** Only the player's directory and creation options: no actors, schemes, clues, or unrevealed encounter diagrams. */
export function publicCatalog(content) {
  validateContent(content);
  return clone({ id: content.id, version: content.version, sha256: content.sha256, name: content.manifest.name,
    edition: content.edition, starters: content.starters, rules: { id: content.rules.id, edition: content.rules.edition, rest: content.rules.rest, healingPotions: false, unsupported: content.rules.unsupported },
    atlas: { edition: content.atlas.edition, locations: content.atlas.locations, maps: content.atlas.maps.filter(m => m.id === 'atlas-orsaven' || m.id === content.startingScene.mapId), limits: content.atlas.limits },
    maps: content.atlas.maps.filter(m => m.id === 'atlas-orsaven' || m.id === content.startingScene.mapId),
    distribution: content.manifest.distribution });
}

// This alpha ships the current starter inside the app. Previously reviewed
// local pins still work independently of world and atlas releases.
export function starterStatus(content, hasPin = false) {
  const bundled = !hasPin || content.sha256 === loadBundledContent().sha256;
  return {channel:bundled?'bundled':'local', message:bundled
    ? 'The bundled starter is current for this build. There is no separate starter download.'
    : 'New campaigns use your previously selected local package. There is no separate starter download.'};
}

async function boundedFetch(url, fetchImpl) {
  const u = new URL(url);
  requireValue(u.protocol === 'https:' && ['api.github.com', 'raw.githubusercontent.com'].includes(u.hostname) && !u.username && !u.password && !u.port, 'Unapproved content origin');
  const response = await fetchImpl(url, { method: 'GET', redirect: 'error', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  requireValue(!response.redirected && (!response.url || response.url === u.href), 'A content request redirected');
  if (response.status === 403 || response.status === 429) fail('CONTENT_RATE_LIMITED', 'GitHub is limiting requests. Your cached content remains available. Try again later.');
  if (!response.ok) fail('CONTENT_NETWORK', `Shared content is unavailable (${response.status}). Your cached campaign is unchanged.`);
  const length = Number(response.headers?.get?.('content-length') || 0);
  requireValue(length <= MAX_FILE, 'Remote content is too large');
  if (!response.body?.getReader) { const bytes = Buffer.from(await response.arrayBuffer()); requireValue(bytes.length <= MAX_FILE, 'Remote content is too large'); return bytes; }
  const reader = response.body.getReader(); let size = 0; const chunks = [];
  try {
    while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > MAX_FILE) { await reader.cancel(); fail('CONTENT_INVALID', 'Remote content is too large'); } chunks.push(Buffer.from(value)); }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}

/** Discovery reads GitHub only. Resolving the branch first pins every package byte to one immutable commit. */
export async function checkForContentUpdate({ current, fetchImpl = fetch, branch = 'main', curated = false } = {}) {
  requireValue(branch === 'main', 'Only the official content channel can be checked');
  const commit = parseJSON(await boundedFetch(`https://api.github.com/repos/${REPOSITORY}/commits/main`, fetchImpl), 'GitHub content revision');
  requireValue(/^[a-f0-9]{40}$/.test(commit.sha), 'GitHub did not provide a content revision');
  const baseUrl = `https://raw.githubusercontent.com/${REPOSITORY}/${commit.sha}/desktop/${curated?'release-content':'content'}/`;
  const bytes = await boundedFetch(`${baseUrl}manifest.json`, fetchImpl);
  const manifest = validateManifest(parseJSON(bytes, 'manifest.json'));
  requireValue(manifest.id===current?.id,'Unknown starter package.');
  const available=hash(bytes)!==current.sha256;
  if(available){
    const stable=/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
    const parts=v=>{requireValue(stable.test(v),'Only stable numbered starter releases can be adopted.');return v.split('.').map(Number);};
    const a=parts(current.version),b=parts(manifest.version);
    requireValue(b.map((n,i)=>n-a[i]).find(delta=>delta!==0)>0,'Only a newer package can replace the selected starter.');
    if(current.manifest){
      const ruleDigest=m=>m.files.find(row=>row.path===m.entrypoints.rules)?.sha256;
      requireValue(ruleDigest(current.manifest)===ruleDigest(manifest),'A mechanical change requires a reviewed desktop upgrade.');
    }
  }
  return { available, curated, revision: commit.sha, manifest, manifestSha256: hash(bytes), baseUrl, currentVersion: current?.version ?? null, version: manifest.version,
    message:available?'Starter '+manifest.version+' is available for new campaigns. Existing campaigns keep their original package.':'The selected starter package is current.' };
}

/** Download goes to an immutable cache. Adoption is a separate explicit game command; no history is touched here. */
export async function downloadContent({ offer, cacheDir, fetchImpl = fetch }) {
  requireValue(offer && /^[a-f0-9]{40}$/.test(offer.revision) && /^[a-f0-9]{64}$/.test(offer.manifestSha256), 'Invalid content offer');
  const expectedBase = `https://raw.githubusercontent.com/${REPOSITORY}/${offer.revision}/desktop/${offer.curated?'release-content':'content'}/`;
  requireValue(offer.baseUrl === expectedBase, 'Content origin or pinned revision changed');
  const manifestBytes = await boundedFetch(`${expectedBase}manifest.json`, fetchImpl);
  requireValue(hash(manifestBytes) === offer.manifestSha256, 'Content manifest changed after review');
  const manifest = validateManifest(parseJSON(manifestBytes, 'manifest.json'));
  const files = new Map();
  for (const row of manifest.files) files.set(row.path, await boundedFetch(`${expectedBase}${row.path}`, fetchImpl));
  const content = assemble(manifestBytes, files);
  const root = resolve(cacheDir); mkdirSync(root, { recursive: true, mode: 0o700 });
  requireValue(!lstatSync(root).isSymbolicLink(), 'Cache folder cannot be a symbolic link');
  const target = join(root, content.sha256), staging = join(root, `.incoming-${randomUUID()}`);
  try {
    // A matching existing cache still must pass its byte and semantic checks.
    if (existsDirectory(target)) {
      const cached = loadContentFromDirectory(target); requireValue(cached.sha256 === content.sha256, 'Cached content mismatch'); return cached;
    }
    mkdirSync(staging, { mode: 0o700 });
    writeFileSync(join(staging, 'manifest.json'), manifestBytes, { mode: 0o600, flag: 'wx' });
    for (const [name, bytes] of files) writeFileSync(join(staging, name), bytes, { mode: 0o600, flag: 'wx' });
    const verified = loadContentFromDirectory(staging);
    renameSync(staging, target);
    return verified;
  } finally { rmSync(staging, { recursive: true, force: true }); }
}
function existsDirectory(path) { try { const stat = lstatSync(path); requireValue(stat.isDirectory() && !stat.isSymbolicLink(), 'Unsafe cache entry'); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } }

// Selection is for new campaigns. Existing ones are independently checked
// against their embedded original bytes by GameService.contentFor.
export function starterAtStartup(cacheDir,pin){
  const bundled=loadBundledContent();
  if(!pin)return {content:bundled,notice:null};
  try{
    requireValue(/^[a-f0-9]{64}$/.test(pin),'Invalid starter digest.');
    const candidate=loadContentFromDirectory(join(cacheDir,pin));
    requireValue(candidate.sha256===pin,'The cached starter changed.');
    return {content:candidate,notice:null};
  }catch{
    return {content:bundled,notice:'The selected starter could not be verified. New campaigns will use bundled version '+bundled.version+'. Existing saves retain their own original content.'};
  }
}
