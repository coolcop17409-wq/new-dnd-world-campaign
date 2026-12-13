import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync } from 'node:zlib';
import { ReferenceImages, inspectReferenceRaster } from '../src/reference-images.mjs';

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

test('downloaded image can reopen offline and pinned descriptors work after portable transfer to an empty cache', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results; await f.service.load(asset.id);
  const offline = new ReferenceImages({ cacheDir: join(f.directory, 'cache'), fetchImpl: () => { throw new Error('No network'); } });
  assert.equal(offline.get(asset.id).id, asset.id); assert.deepEqual((await offline.load(asset.id)).data, PNG);
  const transferred = new ReferenceImages({ cacheDir: join(f.directory, 'portable'), fetchImpl: f.fetchImpl });
  assert.equal(transferred.get(asset.id), null); assert.deepEqual((await transferred.load(asset.id, asset)).data, PNG);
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

test('cache byte corruption and symlink replacement fail closed without returning another local file', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results; await f.service.load(asset.id);
  const path = join(f.directory, 'cache', 'images', `${asset.originalSha1}.bin`); writeFileSync(path, Buffer.from('wrong image'));
  await assert.rejects(f.service.load(asset.id), { code: 'VISUAL_SOURCE_INVALID' });
  const outside = join(f.directory, 'private.txt'); writeFileSync(outside, 'private contents'); rmSync(path); symlinkSync(outside, path);
  await assert.rejects(f.service.load(asset.id), { code: 'VISUAL_CACHE_UNSAFE' }); assert.equal(readFileSync(outside, 'utf8'), 'private contents');
});

test('search metadata cannot redirect downloads and response redirects are rejected', async t => {
  const f = fixture(t), [asset] = (await f.service.search('castle')).results;
  const redirected = new ReferenceImages({ cacheDir: join(f.directory, 'redirected'), fetchImpl: async () => ({ ok: true, redirected: true }) });
  await assert.rejects(redirected.load(asset.id, asset), { code: 'VISUAL_NETWORK' });
  await assert.rejects(f.service.search('x'.repeat(301))); await assert.rejects(f.service.search('castle', { kind: 'secret', limit: 1 }));
});
