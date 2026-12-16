import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, symlinkSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync } from 'node:zlib';
import { ReferenceImages, inspectReferenceRaster } from '../src/reference-images.mjs';
import { CampaignStore } from '../src/store.mjs';

const digest = (data, algorithm = 'sha256') => createHash(algorithm).update(data).digest('hex');
function crc(data) { let n = 0xffffffff; for (const byte of data) { n ^= byte; for (let i = 0; i < 8; i++) n = n >>> 1 ^ (n & 1 ? 0xedb88320 : 0); } return (n ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const result = Buffer.alloc(data.length + 12); result.writeUInt32BE(data.length); result.write(type, 4); data.copy(result, 8); result.writeUInt32BE(crc(result.subarray(4, -4)), result.length - 4); return result; }
const header = Buffer.from([0,0,0,1,0,0,0,1,8,2,0,0,0]);
const PNG = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.from([0,120,60,10]))), chunk('IEND', Buffer.alloc(0))]);
function page(overrides = {}) { return { pageid: 1234, ns: 6, title: 'File:Castle.png', index: 1, imageinfo: [{ sha1: digest(PNG, 'sha1'), mime: 'image/png', size: PNG.length, width: 1, height: 1, url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Castle.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Castle.png', timestamp: '2026-12-12T00:00:00Z', extmetadata: { Artist: { value: '<b>Ada</b> &amp; Co<script>bad()</script>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, ImageDescription: { value: '<i>Old stone castle</i>' } }, ...overrides }] }; }
function fixture(t, { pages = [page()], image = PNG, imageHeaders, error = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'sdnd-reference-')); t.after(() => rmSync(directory, { recursive: true, force: true })); const calls = [];
  const fetchImpl = async (address, options) => { calls.push({ address, options }); if (error) throw new Error('offline'); if (address.startsWith('https://commons.wikimedia.org/w/api.php?')) return new Response(JSON.stringify({ query: { pages } }), { headers: { 'content-type': 'application/json' } }); return new Response(image, { headers: imageHeaders || { 'content-type': 'image/png' } }); };
  return { directory, calls, service: new ReferenceImages({ cacheDir: join(directory, 'cache'), fetchImpl }), fetchImpl };
}

test('public image search uses exact read-only Commons API and sanitizes attribution; original pixels are SHA1 verified', async t => {
  const f = fixture(t), result = await f.service.search('stone castle', { kind: 'scene', limit: 2 });
  assert.equal(result.results.length, 1); const asset = result.results[0];
  assert.equal(asset.attribution, 'Ada & Co'); assert.equal(asset.description, 'Old stone castle'); assert.equal(asset.referenceOnly, true); assert.equal(asset.subject, 'stone castle'); assert.equal(asset.kind, 'scene');
  assert.equal(asset.downloadUrl, 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Castle.png'); assert.equal(asset.sha256, undefined);
  const request = new URL(f.calls[0].address); assert.equal(request.searchParams.get('generator'), 'search'); assert.equal(request.searchParams.get('gsrnamespace'), '6');
  const loaded = await f.service.load(asset.id, asset); assert.deepEqual(loaded.data, PNG); assert.equal(loaded.asset.sha256, digest(PNG));
  for (const call of f.calls) { assert.equal(call.options.method, 'GET'); assert.equal(call.options.redirect, 'error'); assert.equal(call.options.headers.Authorization, undefined); }
});

test('only metadata survives restart and a portable source can be fetched online', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results;
  const {asset:pinned}=await f.service.load(asset.id);
  assert.equal(existsSync(join(f.directory,'cache','images')),false);
  const offline = new ReferenceImages({ cacheDir: join(f.directory, 'cache'), fetchImpl: () => { throw new Error('No network'); } });
  assert.equal(offline.get(asset.id).id, asset.id); await assert.rejects(offline.load(asset.id),{code:'VISUAL_NETWORK'});
  const transferred = new ReferenceImages({ cacheDir: join(f.directory, 'portable'), fetchImpl: f.fetchImpl });
  assert.equal(transferred.get(asset.id), null); assert.deepEqual((await transferred.load(asset.id,pinned)).data,PNG);
  await assert.rejects(transferred.load(asset.id,{...pinned,sha256:'0'.repeat(64)}),{code:'VISUAL_SOURCE_INVALID'});
  await assert.rejects(transferred.load(asset.id,{...pinned,streamUrl:'https://localhost/file.png'}),{code:'VISUAL_SOURCE_INVALID'});
});

test('legacy artwork conversion verifies the remote bytes, rolls back failures and preserves campaign history',async t=>{
  let store;
  t.after(()=>store?.close());
  const f=fixture(t), [candidate]=(await f.service.search('castle')).results;
  const asset={...candidate,sha256:digest(PNG)};
  store=new CampaignStore(f.directory);
  store.create({schemaVersion:1,id:'one',name:'Legacy',revision:0});
  store.beginRequest('one',{requestId:'old',expectedRevision:0,input:'Look at the castle'});
  store.commit('one',{requestId:'old',expectedRevision:0,state:{...store.load('one'),revision:1},evidence:{},assistant:'A tower.'});
  store.putMedia('one',{asset,data:PNG});
  const previous=store._exportPayload('one');
  const migrate=images=>store.streamLegacyReferences('one',images);
  await assert.rejects(migrate({get:()=>null}),{code:'MEDIA_MISSING'});
  await assert.rejects(migrate({get:()=>candidate,load:async()=>({data:Buffer.from('wrong')})}),{code:'MEDIA_INTEGRITY'});
  store.failureHook=()=>{throw Error('interrupted');};
  await assert.rejects(migrate(f.service),{code:'STORE_FAILURE'});
  store.failureHook=null;
  assert.deepEqual(store._exportPayload('one'),previous);
  assert.equal(await migrate(f.service),1);
  assert.equal(await migrate(f.service),0);
  const {media_assets,...current}=store._exportPayload('one');
  assert.deepEqual({...current,media_assets:previous.media_assets},previous);
  assert.equal(media_assets[0].data_base64,'');
  assert.throws(()=>store.db.exec("UPDATE media_assets SET data_base64=''"),/immutable/);
  const saved=store.getMedia('one',digest(PNG));
  assert.equal(saved.data,null);
  let calls=0;
  const fresh=new ReferenceImages({cacheDir:join(f.directory,'fresh'),fetchImpl:(...args)=>++calls===1?new Response(null,{status:503}):f.fetchImpl(...args)});
  assert.deepEqual((await fresh.load(asset.id,saved.asset)).data,PNG);
  assert.equal(calls,2);
  store.deleteCampaign('one',1);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM media_assets').get().n,0);
});

test('unsafe URLs, unsupported image formats, AI labels and missing license cannot become image candidates', async t => {
  const bad = [
    page({ url: 'https://127.0.0.1/Castle.png' }), page({ url: 'file:///etc/passwd' }), page({ url: 'https://upload.wikimedia.org.evil.test/wikipedia/commons/a/ab/Castle.png' }),
    page({ url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/%2e%2e%2fsecret.png' }), page({ url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Castle.png?redirect=https://evil.test' }),
    page({ descriptionurl: 'https://evil.test/wiki/File:Castle.png' }), page({ descriptionurl: 'https://commons.wikimedia.org/wiki/File:Different.png' }),
    page({ mime: 'image/svg+xml' }), page({ size: 20 * 1024 * 1024 }), page({ width: 12001 }),
    page({ extmetadata: { Artist: { value: 'Artist' }, LicenseShortName: { value: 'Copyright' } } }),
    page({ extmetadata: { Artist: { value: 'Artist' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, Categories: { value: 'AI-generated images of castles' } } }),
  ];
  const f = fixture(t, { pages: bad }), result = await f.service.search('castle', { limit: 12 }); assert.equal(result.results.length, 0); assert.match(result.notice, /No supported/); assert.equal(f.calls.length, 1);
});

test('source image changes, oversized bodies, wrong MIME and malformed rasters are rejected before caching', async t => {
  for (const config of [{ image: Buffer.concat([PNG, Buffer.from('x')]) }, { image: Buffer.from('unrelated') }, { imageHeaders: { 'content-type': 'text/html' } }, { imageHeaders: { 'content-type': 'image/png', 'content-length': String(99_000_000) } }]) {
    const f = fixture(t, config), [asset] = (await f.service.search('castle')).results;
    await assert.rejects(f.service.load(asset.id), { code: 'VISUAL_SOURCE_INVALID' });
  }
  const bad = Buffer.from(PNG); bad[bad.length - 1] ^= 1;
  assert.throws(() => inspectReferenceRaster(bad, 'image/png'));
  assert.throws(() => inspectReferenceRaster(Buffer.from('<svg/>'), 'image/png'));
  assert.throws(() => inspectReferenceRaster(Buffer.from([255,216,255,192,0,8,8,0,1,0,1,1,255,217]), 'image/jpeg'), /incomplete/);
});

test('network failure is an explicit no-image result, never invented content', async t => {
  const f = fixture(t, { error: true }), result = await f.service.search('forest');
  assert.deepEqual(result.results, []); assert.match(result.notice, /unavailable/); assert.equal(f.calls.length, 1);
});

test('pinned descriptor cannot change identity or substitute an unapproved origin', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results;
  for (const changed of [{ ...asset, downloadUrl: 'https://localhost/file.png' }, { ...asset, originalSha1: '0'.repeat(40) }, { ...asset, referenceOnly: false }, { ...asset, sourcePath: 'File:Other.png' }]) await assert.rejects(f.service.load(asset.id, changed));
  assert.equal(f.calls.length, 1); await assert.rejects(f.service.load('file:///tmp/a'));
});

test('legacy image cache files and symlinks are neither used nor overwritten', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results;
  mkdirSync(join(f.directory,'cache','images'));
  const path = join(f.directory, 'cache', 'images', `${asset.originalSha1}.bin`); writeFileSync(path, Buffer.from('wrong image'));
  assert.deepEqual((await f.service.load(asset.id)).data,PNG);
  assert.equal(readFileSync(path,'utf8'),'wrong image');
  const outside = join(f.directory, 'private.txt'); writeFileSync(outside, 'private contents'); rmSync(path); symlinkSync(outside, path);
  const fresh=new ReferenceImages({cacheDir:join(f.directory,'cache'),fetchImpl:f.fetchImpl});
  assert.deepEqual((await fresh.load(asset.id)).data,PNG);
  assert.equal(readFileSync(outside,'utf8'),'private contents');
});

test('search metadata cannot redirect downloads and response redirects are rejected', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results;
  const redirected = new ReferenceImages({ cacheDir: join(f.directory, 'redirected'), fetchImpl: async () => ({ ok: true, redirected: true }) });
  await assert.rejects(redirected.load(asset.id, asset), { code: 'VISUAL_NETWORK' });
  await assert.rejects(f.service.search('x'.repeat(301))); await assert.rejects(f.service.search('castle', { kind: 'secret', limit: 1 }));
});
