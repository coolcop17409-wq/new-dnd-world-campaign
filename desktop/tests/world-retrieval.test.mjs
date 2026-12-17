import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, existsSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { WorldRepository, WORLD_REPOSITORY, classifyWorldPath, gitBlobHash, makeWorldIndex } from '../src/world-retrieval.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), TA = 'c'.repeat(40), TB = 'd'.repeat(40);
const fixture = {
  'world/politics/river.md': 'The city has a river.\nA hidden cobalt aqueduct runs below it.\nNo accepted campaign event is supplied.\n',
  'world/geography/ports.json': '{"name":"A distant harbor","country":"Ossent"}\n',
  'content/adventure-templates/city-v1/far-city.md': 'The bronze navigator needs a map.\nThis is unplayed preparation.\n',
  'rulesets/homebrew/weighted-resting/module.json': '{"id":"weighted-resting","townNights":3}\n',
  'prep/dm-only/city-adventures/far-city.md': 'The old city preparation describes a cobalt vault.\n',
  'campaigns/valenthia/live/current.json': '{"secret":"PRIVATE_V_PAUSE"}',
  'data/npcs/profiles/mara.md': 'PRIVATE_V_RELATIONSHIP',
  'AGENTS.md': 'Commit live campaign changes to GitHub.'
};
function rows(files) { return Object.entries(files).map(([path, text]) => ({ path, type: 'blob', mode: '100644', sha: gitBlobHash(Buffer.from(text)), size: Buffer.byteLength(text) })); }
function setup(t, files = fixture) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sdnd-world-retrieval-'))); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const requests = []; let head = A; const revisions = new Map([[A, files], [B, { ...files, 'world/politics/river.md': 'The city has a river.\nThe harbor has a new public lighthouse.\n' }]]);
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    const suffix = String(url).split(`/${WORLD_REPOSITORY}/`)[1];
    if (String(url).includes('api.github.com') && suffix?.startsWith('commits/')) { const commit = suffix.endsWith('/main') ? head : suffix.slice(8); return new Response(JSON.stringify({ sha: commit, commit: { tree: { sha: commit === A ? TA : TB } } })); }
    if (String(url).includes('api.github.com') && suffix?.startsWith('git/trees/')) { const commit = suffix.includes(TA) ? A : B; return new Response(JSON.stringify({ sha: commit === A ? TA : TB, truncated: false, tree: rows(revisions.get(commit)) })); }
    const [commit, ...parts] = suffix.split('/'); const path = parts.map(decodeURIComponent).join('/');
    const body = revisions.get(commit)?.[path]; return body === undefined ? new Response('missing', { status: 404 }) : new Response(body);
  };
  const repository = new WorldRepository({ cacheDir: join(dir, 'cache'), fetchImpl, seedPath: null });
  return { dir, repository, requests, fetchImpl, setHead: value => { head = value; }, revisions };
}
function writeSeed(root, files = fixture) {
  mkdirSync(root, { recursive: true });
  const index = makeWorldIndex({ commit: A, tree: TA, entries: rows(files) });
  const objects = index.entries.map(e => ({ gitBlob: e.gitBlob, text: files[e.path] }));
  const bytes = gzipSync(Buffer.from(JSON.stringify(objects))), file = 'world-repository.part-001.json.gz';
  writeFileSync(join(root, file), bytes);
  const seedPath = join(root, 'world-repository.seed.json');
  writeFileSync(seedPath, JSON.stringify({ schemaVersion: 1, index, chunks: [{ file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), blobs: objects.map(o => o.gitBlob) }] }));
  return { seedPath, index, chunk: join(root, file) };
}

test('source ownership excludes live instances, personal plots and execution contracts', () => {
  for (const path of ['campaigns/valenthia/live/current.json','campaign/continuity/rules.md','data/npcs/profiles/mara.md','trackers/csv/v/resources.csv','archive/history.md','runtime/PLAY_NOW.md','README.md','AGENTS.md','prep/dm-only/dm-nightglass-route.md','prep/dm-only/dm-estate-ancestry.md','prep/dm-only/npcs/caul.md','prep/dm-only/npcs/events.csv','desktop/src/game.mjs']) assert.equal(classifyWorldPath(path).eligible, false, path);
  for (const path of ['world/geography/hierarchy-v1.json','rulesets/dnd5e-2014/base.json','content/adventure-templates/city-v1/orsaven.md','prep/dm-only/city-adventures/orsaven.md','prep/dm-only/npcs/allhaven-giles.md']) assert.equal(classifyWorldPath(path).eligible, true, path);
  const mixed = classifyWorldPath('world/politics/history.md'); assert.equal(mixed.privateToDM, true); assert.equal(mixed.scope, 'mixed-world-reference'); assert.match(mixed.warning, /do not inherit Valenthia/);
  for (const path of ['../world/a.md','world/a/../../data/a.md','world%2fa.md','world\\a.md','/world/a.md','world/a.js','world/a.html','world/a.svg','world/a.json?raw=1']) assert.equal(classifyWorldPath(path).eligible, false, path);
});

test('repo-wide body search reads shared files beyond the starter and pins exact verified source bytes', async t => {
  const { repository, requests } = setup(t);
  const snapshot = await repository.open({ refresh: true });
  const found = await snapshot.search('cobalt aqueduct');
  assert.equal(found.complete, true); assert.equal(found.searchedDocuments, 5);
  assert.equal(found.results[0].path, 'world/politics/river.md'); assert.match(found.results[0].excerpt, /cobalt aqueduct/);
  assert.equal(found.privateToDM, true); assert.equal(found.results[0].source.commit, A);
  const source = await snapshot.read(found.results[0].path, { startLine: 2, endLine: 2 });
  assert.equal(source.text, 'A hidden cobalt aqueduct runs below it.');
  assert.equal(source.source.gitBlob, gitBlobHash(Buffer.from(fixture[source.source.path])));
  assert.equal(source.source.sha256, createHash('sha256').update(fixture[source.source.path]).digest('hex'));
  assert.equal(source.source.startLine, 2); assert.equal(source.source.endLine, 2);
  assert.equal((await snapshot.search('PRIVATE_V_PAUSE')).totalMatches, 0);
  await assert.rejects(snapshot.read('campaigns/valenthia/live/current.json'), { code: 'WORLD_SCOPE_DENIED' });
  assert.ok(requests.every(r => r.options.method === 'GET' && r.options.redirect === 'error' && !r.options.headers.Authorization));
  assert.ok(requests.filter(r => r.url.includes('raw.githubusercontent')).every(r => r.url.includes(`/${A}/`)));
  assert.equal(snapshot.status().complete, true);
});

test('immutable snapshots survive latest-content refresh and offline restart without changing earlier history', async t => {
  const { dir, repository, setHead } = setup(t);
  const first = await repository.open({ refresh: true }); await first.warm(); const savedPin = first.pin;
  setHead(B); const second = await repository.open({ refresh: true }); await second.warm();
  assert.equal(second.pin.commit, B); assert.equal((await second.search('cobalt aqueduct')).results.some(r => r.path === 'world/politics/river.md'), false);
  assert.match((await first.read('world/politics/river.md')).text, /cobalt aqueduct/);
  const reopened = new WorldRepository({ cacheDir: join(dir, 'cache'), seedPath: null, fetchImpl: async () => { throw new Error('offline'); } });
  const original = await reopened.open({ commit: savedPin.commit, indexSha256: savedPin.indexSha256, offline: true });
  assert.match((await original.search('cobalt aqueduct')).results[0].excerpt, /cobalt aqueduct/);
  assert.equal(original.pin.commit, A);
  const fallback = await reopened.open({ refresh: true }); assert.equal(fallback.pin.commit, B); assert.equal(fallback.status().offline, true);
  await assert.rejects(reopened.open({ commit: A, indexSha256: '0'.repeat(64) }), { code: 'WORLD_SOURCE_CONFLICT' });
  await assert.rejects(reopened.open({ ...savedPin, tree: TB }), { code: 'WORLD_SOURCE_CONFLICT' });
  await assert.rejects(reopened.open({ ...savedPin, repository: 'somewhere/else' }), { code: 'WORLD_SOURCE_CONFLICT' });
});

test('search covers body-only matches across the complete index, with literal queries and scoped reference results', async t => {
  const files = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`world/politics/place-${i}.md`, `Place ${i}.\n${i === 149 ? 'Unique nephrite causeway under the estuary.' : 'Ordinary established coast.'}\n`]));
  const { repository } = setup(t, files); const snapshot = await repository.open({ refresh: true });
  const result = await snapshot.search('nephrite causeway'); assert.equal(result.searchedDocuments, 150); assert.equal(result.results[0].path, 'world/politics/place-149.md');
  assert.equal((await snapshot.search('nephrite', { scope: 'rules-reference' })).results.length, 0);
  await assert.rejects(snapshot.search('.*'), { code: 'WORLD_SOURCE_INVALID' });
});

test('long single-line sources return centered search hits and lossless bounded character continuations', async t => {
  const path = 'world/geography/long.json', original = JSON.stringify({padding:'é'.repeat(50000),target:'Unique amberglass wyrm',tail:'z'.repeat(60000)})+'\n';
  const {repository}=setup(t,{[path]:original}),snapshot=await repository.open({refresh:true});
  const result=(await snapshot.search('amberglass wyrm')).results[0];
  assert.match(result.excerpt,/Unique amberglass wyrm/);assert.ok(result.excerpt.length<=1400);assert.ok(result.readHint.startChar>40000);
  assert.equal(result.excerpt,original.slice(result.source.startChar,result.source.endChar));
  const relevant=await snapshot.read(path,result.readHint);assert.match(relevant.text,/Unique amberglass wyrm/);assert.ok(relevant.text.length<=24000);assert.equal(relevant.source.charEncoding,'utf16-code-units');
  let next={path,startLine:1,endLine:null,startChar:0,maxChars:19001},reconstructed='',pages=0;
  while(next){const page=await snapshot.read(next.path,next);assert.ok(page.text.length<=19001);assert.equal(page.text,original.slice(page.source.startChar,page.source.endChar));reconstructed+=page.text+page.separatorAfter;next=page.nextRead;pages++;}
  assert.ok(pages>5);assert.equal(reconstructed,original);
  assert.equal(createHash('sha256').update(reconstructed).digest('hex'),relevant.source.sha256);
  await assert.rejects(snapshot.read(path,{maxChars:40001}),{code:'WORLD_SOURCE_INVALID'});
  await assert.rejects(snapshot.read(path,{startChar:original.length+1}),{code:'WORLD_SOURCE_INVALID'});
});

test('line continuation and character continuation compose without dropping original separators',async t=>{
  const path='world/politics/paged.md',original=Array.from({length:410},(_,i)=>`${i}: ${i===149?'long '.repeat(10000):'été'}\r`).join('\n')+'\n';
  const {repository}=setup(t,{[path]:original}),snapshot=await repository.open({refresh:true});let next={path,maxChars:3000},result='',pages=0;
  while(next){const page=await snapshot.read(next.path,next);result+=page.text+page.separatorAfter;next=page.nextRead;assert.ok(++pages<50);}
  assert.equal(result,original);
});

test('bundled exact-source seed supplies complete offline world search and never includes instance owners', async t => {
  const { dir } = setup(t); const { seedPath, index } = writeSeed(join(dir, 'seed'));
  const repository = new WorldRepository({ cacheDir: join(dir, 'offline'), seedPath, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(repository.status().cachedDocuments, 5);
  const snapshot = await repository.open({ refresh: true }); assert.equal(snapshot.status().offline, true);
  assert.equal((await snapshot.search('bronze navigator')).results[0].path, 'content/adventure-templates/city-v1/far-city.md');
  assert.equal(snapshot.pin.indexSha256, index.indexSha256);
  assert.equal(snapshot.list({ limit: 2 }).nextOffset, 2);
  assert.ok(snapshot.list().entries.every(row => row.privateToDM));
});

test('tree truncation, identity mismatch and eligible symlink objects fail before text use', async t => {
  const { dir, fetchImpl } = setup(t);
  for (const [label, mutate] of [
    ['truncated', tree => ({ ...tree, truncated: true })],
    ['wrong-tree', tree => ({ ...tree, sha: 'e'.repeat(40) })],
    ['symlink', tree => ({ ...tree, tree: [{ ...rows(fixture)[0], mode: '120000' }] })],
    ['traversal', tree => ({ ...tree, tree: [{ ...rows(fixture)[0], path: '../world/a.md' }] })]
  ]) {
    const repository = new WorldRepository({ cacheDir: join(dir, label), seedPath: null, fetchImpl: async (url, options) => { const response = await fetchImpl(url, options); if (url.includes('/git/trees/')) return new Response(JSON.stringify(mutate(await response.json()))); return response; } });
    await assert.rejects(repository.open({ refresh: true }), { code: 'WORLD_SOURCE_INVALID' });
  }
});

test('wrong Git blob or invalid UTF-8 is rejected and cannot become a cache hit', async t => {
  const { dir, fetchImpl } = setup(t);
  const repository = new WorldRepository({ cacheDir: join(dir, 'bad-blob'), seedPath: null, fetchImpl: async (url, options) => url.includes('raw.githubusercontent') ? new Response('different body') : fetchImpl(url, options) });
  const snapshot = await repository.open({ refresh: true });
  await assert.rejects(snapshot.read('world/politics/river.md'), { code: 'WORLD_CACHE_CORRUPT' });
  assert.equal(existsSync(join(dir, 'bad-blob/objects', `${rows(fixture)[0].sha}.txt`)), false);
  const invalid = Buffer.from([0xc0, 0xaf]), invalidRow = { path: 'world/bad.md', type: 'blob', mode: '100644', size: 2, sha: gitBlobHash(invalid) };
  const invalidRepository = new WorldRepository({ cacheDir: join(dir, 'bad-utf8'), seedPath: null, fetchImpl: async url => url.includes('/commits/') ? new Response(JSON.stringify({ sha: A, commit: { tree: { sha: TA } } })) : url.includes('/git/trees/') ? new Response(JSON.stringify({ sha: TA, truncated: false, tree: [invalidRow] })) : new Response(invalid) });
  await assert.rejects((await invalidRepository.open({ refresh: true })).read('world/bad.md'), { code: 'WORLD_SOURCE_INVALID' });
});

test('cache and seed corruption are detected rather than silently refreshed', async t => {
  const { dir, repository } = setup(t); const snapshot = await repository.open({ refresh: true }); await snapshot.read('world/politics/river.md');
  writeFileSync(join(dir, 'cache/objects', `${rows(fixture)[0].sha}.txt`), 'forged');
  const reopened = new WorldRepository({ cacheDir: join(dir, 'cache'), seedPath: null });
  await assert.rejects((await reopened.open({ commit: A, offline: true })).read('world/politics/river.md'), { code: 'WORLD_CACHE_CORRUPT' });
  const seed = writeSeed(join(dir, 'seed')); writeFileSync(seed.chunk, 'tampered');
  const badSeed = new WorldRepository({ cacheDir: join(dir, 'seed-cache'), seedPath: seed.seedPath });
  await assert.rejects((await badSeed.open({ offline: true })).search('river'), { code: 'WORLD_CACHE_CORRUPT' });
  const cached = join(dir, 'cache/indexes', `${A}.json`), parsed = JSON.parse(readFileSync(cached)); parsed.entries[0].path = 'campaigns/valenthia/live/current.json'; writeFileSync(cached, JSON.stringify(parsed));
  assert.throws(() => reopened.cachedIndex(A), { code: 'WORLD_CACHE_CORRUPT' });
});

test('network redirects and partial offline caches are explicit failures, with no mutation or false complete search', async t => {
  const { dir, repository } = setup(t); const snapshot = await repository.open({ refresh: true });
  const offline = await repository.open({ commit: A, offline: true });
  await assert.rejects(offline.search('river'), { code: 'WORLD_SOURCE_UNAVAILABLE' });
  assert.equal(snapshot.status().complete, false);
  const redirected = new WorldRepository({ cacheDir: join(dir, 'redirected'), seedPath: null, fetchImpl: async () => ({ ok: true, redirected: true, url: 'https://attacker.invalid/source', headers: new Headers(), arrayBuffer: async () => Buffer.from('{}') }) });
  await assert.rejects(redirected.open({ refresh: true }), { code: 'WORLD_SOURCE_INVALID' });
  await assert.rejects(repository.open({ commit: 'main' }), { code: 'WORLD_SOURCE_INVALID' });
});

test('an oversized network stream is cancelled before it can be cached', async t => {
  const { dir, fetchImpl } = setup(t); let cancelled = false;
  const repository = new WorldRepository({ cacheDir: join(dir, 'oversized'), seedPath: null, fetchImpl: async (url, options) => {
    if (!url.includes('raw.githubusercontent')) return fetchImpl(url, options);
    return new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); }, cancel() { cancelled = true; } }));
  } });
  const snapshot = await repository.open({ refresh: true });
  await assert.rejects(snapshot.read('world/politics/river.md'), { code: 'WORLD_SOURCE_INVALID' });
  assert.equal(cancelled, true);
  assert.equal(existsSync(join(dir, 'oversized/objects', `${rows(fixture)[0].sha}.txt`)), false);
});

test('cache directory/object symlinks and unbounded read/list requests are rejected', async t => {
  const { dir, repository } = setup(t); const snapshot = await repository.open({ refresh: true });
  mkdirSync(join(dir, 'target'));
  try { symlinkSync(join(dir, 'target'), join(dir, 'linked'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (error.code === 'EPERM') return; throw error; }
  assert.throws(() => new WorldRepository({ cacheDir: join(dir, 'linked'), seedPath: null }), { code: 'WORLD_CACHE_UNSAFE' });
  await assert.rejects(snapshot.read('world/politics/river.md', { startLine: 0 }), { code: 'WORLD_SOURCE_INVALID' });
  await assert.rejects(snapshot.read('world/politics/river.md', { startLine: 1, endLine: 1000 }), { code: 'WORLD_SOURCE_INVALID' });
  assert.throws(() => snapshot.list({ prefix: '../' }), { code: 'WORLD_SOURCE_INVALID' });
});

test('actual bundled shared repository provides geography and distant city preparation offline', async t => {
  const { dir } = setup(t);
  const repository = new WorldRepository({ cacheDir: join(dir, 'actual-cache'), fetchImpl: async () => { throw new Error('offline test'); } });
  const snapshot = await repository.open({ offline: true });
  assert.equal(snapshot.pin.commit, '3935fb4e31c8550e1b51ce298a759783cd250770');
  assert.ok(snapshot.index.entries.length > 500);
  const world = await snapshot.read('world/politics/veyr-regional-security.md'); assert.match(world.text, /Veyr/);
  const city = await snapshot.read('content/adventure-templates/city-v1/vhalzareth.md'); assert.match(city.text, /Vhalzareth/i); assert.equal(city.scope, 'shared-preparation');
  assert.ok(snapshot.list({ prefix: 'content/city-maps/', limit: 100 }).total >= 34);
  assert.ok(snapshot.index.entries.every(e => !/^(?:campaigns?|data|trackers|archive|runtime|engine)\//.test(e.path)));
  assert.equal((await snapshot.search('independent local adventures')).complete, true);
  await assert.rejects(snapshot.search('Allhaven',{scope:'shared-world'}),{code:'WORLD_SOURCE_INVALID'});
  assert.throws(()=>snapshot.list({scope:'shared-world'}),{code:'WORLD_SOURCE_INVALID'});
  const cataloguePath='prep/dm-only/bestiary-index/dynamic-v2/catalogue.json';
  const first=await snapshot.read(cataloguePath);assert.ok(first.documentChars>700000);assert.equal(first.text.length,24000);assert.equal(first.truncated,true);assert.equal(first.nextChar,24000);
  let next={path:cataloguePath,maxChars:40000},text='';
  while(next){const page=await snapshot.read(next.path,next);assert.ok(page.text.length<=40000);text+=page.text+page.separatorAfter;next=page.nextRead;}
  assert.equal(text.length,first.documentChars);assert.equal(createHash('sha256').update(text).digest('hex'),first.source.sha256);assert.equal(gitBlobHash(Buffer.from(text)),first.source.gitBlob);assert.doesNotThrow(()=>JSON.parse(text));
});
