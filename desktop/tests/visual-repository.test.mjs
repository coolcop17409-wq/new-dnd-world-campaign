import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { mkdtempSync, realpathSync, rmSync, readFileSync, writeFileSync, mkdirSync, symlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { VisualRepository, VISUAL_REPOSITORY, visualGitBlobHash, makeVisualIndex, inspectVisualRaster } from '../src/visual-repository.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), TA = 'c'.repeat(40), TB = 'd'.repeat(40);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const crc = data => { let value = 0xffffffff; for (const byte of data) { value ^= byte; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1; } return (value ^ 0xffffffff) >>> 0; };
function png(width, height, shade = 0) {
  const chunk = (kind, body) => { const output = Buffer.alloc(body.length + 12); output.writeUInt32BE(body.length, 0); output.write(kind, 4); body.copy(output, 8); output.writeUInt32BE(crc(output.subarray(4, -4)), output.length - 4); return output; };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const pixels = Buffer.alloc((width * 4 + 1) * height, shade); for (let y = 0; y < height; y++) pixels[y * (width * 4 + 1)] = 0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
// Synthetic 2x3 white lossless WebP fixture, not campaign artwork.
const WEBP = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvAYAAAAfQ//73v/+BiOh/AAA=', 'base64');
function files(shade = 0) {
  const images = { 'world.png': png(1774, 887, shade), 'orsaven.png': png(2, 3, shade), 'cities/allhaven.webp': WEBP };
  const cities = { orsaven: { name: 'Orsaven', base: 'orsaven.png', data: 'data/cities/orsaven.json' }, allhaven: { name: 'Allhaven', base: 'cities/allhaven.webp', data: 'data/cities/allhaven.json' } };
  const all = Object.fromEntries(Object.entries(images).map(([path, data]) => [`atlas/${path}`, data]));
  for (const [id, city] of Object.entries(cities)) all[`atlas/${city.data}`] = Buffer.from(JSON.stringify({ city_id: id, city_name: city.name, base_image: { width: 2, height: 3, sha256: sha(images[city.base]) }, summary: 'NOT_PLAYER_DISCOVERY_OR_HISTORY' }));
  const manifest = { schema_version: 1, edition: 77, world: { base: 'world.png' }, cities, files: Object.fromEntries(Object.entries(all).map(([path, data]) => [path.slice(6), { bytes: data.length, sha256: sha(data) }])) };
  all['atlas/manifest.json'] = Buffer.from(JSON.stringify(manifest)); all['atlas/README.md'] = Buffer.from('The approved atlas maps are static reference content.'); all['assets/README.md'] = Buffer.from('Approved map assets; live portrait galleries remain separate.');
  all['atlas/index.html'] = Buffer.from('<script>NOT_ALLOWED_IN_RENDERER</script>'); all['prep/dm-only/secret.png'] = png(1, 1);
  return all;
}
const rows = values => Object.entries(values).map(([path, data]) => ({ path, type: 'blob', mode: '100644', sha: visualGitBlobHash(data), size: data.length }));
function setup(t) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'sdnd-visual-repository-'))); t.after(() => rmSync(directory, { recursive: true, force: true }));
  const revisions = new Map([[A, files()], [B, files(23)]]), requests = []; let head = A;
  const fetchImpl = async (url, options) => { requests.push({ url, options }); const suffix = String(url).split(`/${VISUAL_REPOSITORY}/`)[1];
    if (url.includes('/commits/')) { const commit = suffix.endsWith('/main') ? head : suffix.slice(8); return new Response(JSON.stringify({ sha: commit, commit: { tree: { sha: commit === A ? TA : TB } } })); }
    if (url.includes('/git/trees/')) { const commit = suffix.includes(TA) ? A : B; return new Response(JSON.stringify({ sha: commit === A ? TA : TB, truncated: false, tree: rows(revisions.get(commit)) })); }
    const [commit, ...parts] = suffix.split('/'), body = revisions.get(commit)?.[parts.join('/')]; return body ? new Response(body) : new Response('missing', { status: 404 });
  };
  return { directory, revisions, requests, fetchImpl, setHead: value => { head = value; }, repository: new VisualRepository({ cacheDir: join(directory, 'cache'), seedPath: null, fetchImpl }) };
}
function writeSeed(directory, values = files()) {
  mkdirSync(directory, { recursive: true }); const index = makeVisualIndex({ commit: A, tree: TA, entries: rows(values), sources: values }), objects = [];
  for (const asset of index.catalogue.filter(asset => asset.mediaType === 'image/png')) { const file = `visual-repository.${asset.sha256}.png`; writeFileSync(join(directory, file), values[asset.sourcePath]); objects.push({ assetId: asset.id, file }); }
  const seedPath = join(directory, 'visual-repository.seed.json'); writeFileSync(seedPath, JSON.stringify({ schemaVersion: 1, index, objects })); return { seedPath, index, objects };
}

test('approved atlas metadata is pinned, searchable and excludes raw HTML, private images and history', async t => {
  const { repository, requests } = setup(t), snapshot = await repository.snapshot({ refresh: true });
  assert.equal(snapshot.pin.commit, A); assert.equal(snapshot.catalogue().length, 3); assert.equal(snapshot.search('Orsaven')[0].id, 'atlas:city:orsaven');
  assert.equal(snapshot.search('', { kind: 'world-map' }).length, 1); assert.equal(snapshot.search('NOT_PLAYER_DISCOVERY_OR_HISTORY').length, 0);
  assert.ok(snapshot.catalogue().every(asset => asset.referenceOnly && asset.grantsKnowledge === false && !('summary' in asset) && asset.approvalSource.length === 2));
  assert.ok(!requests.some(row => /index\.html|secret\.png|world\.png|orsaven\.png|allhaven\.webp/.test(row.url)), 'Metadata load must remain lazy for images');
  assert.throws(() => snapshot.get('atlas/../prep/dm-only/secret.png'), { code: 'VISUAL_ASSET_NOT_FOUND' });
  assert.throws(() => snapshot.search('Orsaven', { kind: 'portrait' }), { code: 'VISUAL_SOURCE_INVALID' });
  assert.throws(() => { snapshot.catalogue()[0].name = 'forged'; }, TypeError); assert.throws(() => { snapshot.pin.commit = B; }, TypeError);
});

test('lazy image fetch verifies PNG pixels, WebP structure, Git blob and SHA256 before local reuse', async t => {
  const { repository, requests } = setup(t), snapshot = await repository.snapshot({ refresh: true });
  for (const id of ['atlas:world', 'atlas:city:orsaven', 'atlas:city:allhaven']) { const value = await snapshot.load(id); assert.equal(sha(value.data), value.asset.sha256); assert.equal(visualGitBlobHash(value.data), value.asset.gitBlob); assert.deepEqual(inspectVisualRaster(value.data, value.asset.mediaType), { width: value.asset.width, height: value.asset.height, mediaType: value.asset.mediaType }); }
  const count = requests.length, value = await snapshot.load('atlas:world'); value.data.fill(0); const again = await snapshot.load('atlas:world'); assert.equal(sha(again.data), again.asset.sha256); assert.equal(requests.length, count);
  assert.ok(requests.every(row => row.options.method === 'GET' && row.options.redirect === 'error' && !row.options.headers.Authorization));
});

test('desktop streams approved non-bundled maps, including old embedded copies, from the pinned catalogue', async t=>{
  let store;
  t.after(()=>store?.close());
  const {directory,fetchImpl,requests}=setup(t);
  const {CampaignStore}=await import('../src/store.mjs');
  const {ReferenceImages}=await import('../src/reference-images.mjs');
  const cacheDir=join(directory,'maps');
  const atlas=new VisualRepository({cacheDir,seedPath:null,streamMaps:true,fetchImpl});
  const images=new ReferenceImages({cacheDir:join(directory,'references'),atlas});
  const snapshot=await atlas.snapshot({refresh:true}),id='atlas:city:allhaven';
  const streamed=await snapshot.load(id);
  const original=snapshot.get(id);
  assert.equal(existsSync(join(cacheDir,'objects',original.gitBlob+'.raster')),false);
  store=new CampaignStore(join(directory,'save'));
  store.create({schemaVersion:1,id:'one',name:'Legacy',revision:0});
  store.putMedia('one',{asset:original,data:streamed.data});
  assert.equal(await store.streamLegacyReferences('one',images),1);
  const saved=store.getMedia('one',original.sha256);
  assert.equal(saved.data,null);
  assert.equal(saved.asset.streamUrl,streamed.asset.streamUrl);
  assert.deepEqual((await images.load(id,saved.asset)).data,WEBP);
  const count=requests.length;
  await assert.rejects(images.load(id,{...saved.asset,streamUrl:'https://localhost/other'}));
  await assert.rejects(images.load(id,{...saved.asset,gitBlob:'0'.repeat(40)}));
  assert.equal(requests.length,count);
});

test('refresh preserves previous snapshots and exact offline pin reopen, including source identity checks', async t => {
  const { repository, directory, setHead } = setup(t), first = await repository.snapshot({ refresh: true }); const original = await first.load('atlas:city:orsaven');
  setHead(B); const second = await repository.snapshot({ refresh: true }); assert.equal(second.pin.commit, B); assert.notEqual(second.get('atlas:city:orsaven').sha256, original.asset.sha256); assert.equal((await first.load('atlas:city:orsaven')).asset.sha256, original.asset.sha256);
  const restarted = new VisualRepository({ cacheDir: join(directory, 'cache'), seedPath: null, fetchImpl: async () => { throw new Error('offline'); } }), reopened = await restarted.snapshot(first.pin); assert.equal((await reopened.load('atlas:city:orsaven')).asset.sha256, original.asset.sha256);
  const current = await restarted.snapshot({ refresh: true }); assert.equal(current.pin.commit, B); assert.equal(current.status().offline, true);
  for (const altered of [{ catalogueSha256: '0'.repeat(64) }, { manifestSha256: '0'.repeat(64) }, { manifestGitBlob: '0'.repeat(40) }, { tree: TB }]) await assert.rejects(restarted.snapshot({ ...first.pin, ...altered }), { code: 'VISUAL_SOURCE_CONFLICT' });
  await assert.rejects(restarted.snapshot({ ...first.pin, repository: 'other/repo' }), { code: 'VISUAL_SOURCE_INVALID' });
  await assert.rejects(restarted.snapshot({ commit: 'e'.repeat(40) }), { code: 'VISUAL_NETWORK_UNAVAILABLE' });
});

test('bundled catalogue, world and Orsaven render bytes survive entirely offline startup', async t => {
  const { directory } = setup(t), seed = writeSeed(join(directory, 'seed'));
  const repository = new VisualRepository({ cacheDir: join(directory, 'offline'), seedPath: seed.seedPath, fetchImpl: async () => { throw new Error('offline'); } }), snapshot = await repository.snapshot();
  assert.equal(snapshot.pin.catalogueSha256, seed.index.catalogueSha256); assert.equal(snapshot.catalogue().length, 3);
  for (const id of ['atlas:world', 'atlas:city:orsaven']) assert.ok((await snapshot.load(id)).data.length > 0);
  await assert.rejects(snapshot.load('atlas:city:allhaven'), { code: 'VISUAL_NETWORK_UNAVAILABLE' });
});

test('truncated tree, manifest traversal, symlink assets and incorrect source blobs cannot replace the prior catalogue', async t => {
  const { repository, directory, setHead, fetchImpl } = setup(t), previous = await repository.snapshot({ refresh: true }); setHead(B);
  for (const [label, mutate] of [ ['truncated', tree => ({ ...tree, truncated: true })], ['asset-symlink', tree => ({ ...tree, tree: tree.tree.map(row => row.path === 'atlas/world.png' ? { ...row, mode: '120000' } : row) })], ['wrong-blob', tree => ({ ...tree, tree: tree.tree.map(row => row.path === 'atlas/manifest.json' ? { ...row, sha: '0'.repeat(40) } : row) })], ['traversal', tree => ({ ...tree, tree: [...tree.tree, { path: '../secrets', type: 'blob' }] })] ]) {
    const changed = new VisualRepository({ cacheDir: join(directory, 'cache'), seedPath: null, fetchImpl: async (url, options) => { const response = await fetchImpl(url, options); return url.includes('/git/trees/') ? new Response(JSON.stringify(mutate(await response.json()))) : response; } });
    const result = await changed.snapshot({ refresh: true }); assert.equal(result.pin.commit, previous.pin.commit, label); assert.equal(result.status().offline, true);
  }
  const values = files(), manifest = JSON.parse(values['atlas/manifest.json']); manifest.cities.allhaven.base = '../private.png'; values['atlas/manifest.json'] = Buffer.from(JSON.stringify(manifest));
  assert.throws(() => makeVisualIndex({ commit: A, tree: TA, entries: rows(values), sources: values }), { code: 'VISUAL_SOURCE_INVALID' });
});

test('image hash mismatch, wrong MIME and oversized responses are rejected before cache insertion', async t => {
  const { directory, fetchImpl } = setup(t);
  for (const [label, response] of [ ['hash', () => new Response(png(2, 3, 7))], ['mime', () => new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } })], ['size', () => new Response('x', { headers: { 'content-length': String(13 * 1024 * 1024) } })], ['redirect', () => ({ ok: true, redirected: true, url: 'https://evil.invalid/image', headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(0) })] ]) {
    const repository = new VisualRepository({ cacheDir: join(directory, label), seedPath: null, fetchImpl: (url, options) => url.endsWith('/orsaven.png') ? response() : fetchImpl(url, options) }), snapshot = await repository.snapshot({ refresh: true });
    await assert.rejects(snapshot.load('atlas:city:orsaven')); assert.equal(existsSync(join(directory, label, 'objects', `${snapshot.get('atlas:city:orsaven').gitBlob}.raster`)), false);
  }
});

test('cache corruption and symlink objects are rejected without repairing or following them', async t => {
  const { repository, directory } = setup(t), snapshot = await repository.snapshot({ refresh: true }), asset = snapshot.get('atlas:city:orsaven'); await snapshot.load(asset.id);
  const file = join(directory, 'cache', 'objects', `${asset.gitBlob}.raster`); writeFileSync(file, 'forged'); await assert.rejects(snapshot.load(asset.id), { code: 'VISUAL_CACHE_CORRUPT' });
  rmSync(file); const outside = join(directory, 'outside'); writeFileSync(outside, 'sentinel'); symlinkSync(outside, file); await assert.rejects(snapshot.load(asset.id), { code: 'VISUAL_CACHE_UNSAFE' }); assert.equal(readFileSync(outside, 'utf8'), 'sentinel');
  rmSync(file); const link = join(directory, 'unsafe-directory'); symlinkSync(join(directory, 'cache'), link, 'junction'); assert.throws(() => new VisualRepository({ cacheDir: link, seedPath: null }), { code: 'VISUAL_CACHE_UNSAFE' });
});

test('raster parser rejects truncated, animated, malformed and dimension-mismatched inputs', () => {
  assert.deepEqual(inspectVisualRaster(WEBP, 'image/webp'), { width: 2, height: 3, mediaType: 'image/webp' });
  for (const value of [Buffer.from('<svg onload="alert(1)"/>'), png(2, 3).subarray(0, 30), Buffer.concat([png(2, 3), Buffer.from('x')])]) assert.throws(() => inspectVisualRaster(value, 'image/png'), { code: 'VISUAL_SOURCE_INVALID' });
  const wrongCRC = png(2, 3); wrongCRC[wrongCRC.length - 1] ^= 1; assert.throws(() => inspectVisualRaster(wrongCRC, 'image/png'));
  const wrongSize = Buffer.from(WEBP); wrongSize.writeUInt32LE(100, 4); assert.throws(() => inspectVisualRaster(wrongSize, 'image/webp'));
  const wrongFrame = Buffer.from(WEBP); wrongFrame[20] = 0; assert.throws(() => inspectVisualRaster(wrongFrame, 'image/webp'));
  assert.throws(() => inspectVisualRaster(png(2, 3), 'image/jpeg'));
});

test('source URL guard rejects arbitrary hosts, credentials, ports, redirected and non-repository requests', async t => {
  const { repository, requests } = setup(t);
  for (const url of ['file:///etc/passwd', 'http://127.0.0.1/image', 'https://raw.githubusercontent.com/other/repo/main/image.png', 'https://user:password@api.github.com/repos/coolcop17409-wq/new-dnd-world-campaign/commits/main', 'https://api.github.com:444/repos/coolcop17409-wq/new-dnd-world-campaign/commits/main']) await assert.rejects(repository.fetchBytes(url, 1000), { code: 'VISUAL_SOURCE_INVALID' });
  assert.equal(requests.length, 0);
});

test('Git CLI and API tree metadata produce the same immutable visual catalogue identity', () => {
  const source = files(), entries = rows(source), plain = makeVisualIndex({ commit: A, tree: TA, entries, sources: source }), api = makeVisualIndex({ commit: A, tree: TA, entries: entries.map(row => ({ ...row, url: `https://api.github.com/repos/${VISUAL_REPOSITORY}/git/blobs/${row.sha}` })), sources: source });
  assert.equal(api.catalogueSha256, plain.catalogueSha256); assert.deepEqual(api.assetBlobs, plain.assetBlobs);
});

test('actual bundled seed has exactly world plus 34 city references and original world/Orsaven bytes', async t => {
  const { directory } = setup(t), repository = new VisualRepository({ cacheDir: join(directory, 'real-seed'), fetchImpl: async () => { throw new Error('offline'); } }), snapshot = await repository.snapshot();
  assert.equal(snapshot.catalogue().length, 35); assert.equal(snapshot.pin.commit, 'a3ecf294c487dd04325e5564085457a7174059a5');
  const world = await snapshot.load('atlas:world'), orsaven = await snapshot.load('atlas:city:orsaven');
  assert.equal(world.asset.sha256, '5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767'); assert.equal(orsaven.asset.sha256, '5489e713305e36daffb2afbf64c3bcc644669dea51ce062ebe47beb57fa5c494');
  assert.equal(world.asset.width, 1774); assert.equal(world.asset.height, 887); assert.equal(orsaven.asset.width, 1086); assert.equal(orsaven.asset.height, 1448);
});
