import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, realpathSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { VisualRepository, VISUAL_REPOSITORY } from '../src/visual-repository.mjs';

// Opt-in real public GET verification. Never opens a campaign or account profile.
const commit = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(commit || '')) throw new Error('Pass an exact source commit for the live read-only verification.');
const output = resolve(process.argv[3] || join(dirname(fileURLToPath(import.meta.url)), '../test-results/visual-retrieval-live.json'));
const directory = realpathSync(mkdtempSync(join(tmpdir(), 'sdnd-visual-live-'))), requests = [];
try {
  const repository = new VisualRepository({ cacheDir: join(directory, 'cache'), seedPath: null, fetchImpl: async (url, options) => { assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.headers.Authorization, undefined); requests.push({ url, method: options.method }); return fetch(url, options); } });
  const snapshot = await repository.snapshot({ commit }), loaded = [];
  const seed = JSON.parse(readFileSync(new URL('../content/visual-repository.seed.json', import.meta.url)));
  if (seed.index.commit === commit) assert.equal(snapshot.pin.catalogueSha256, seed.index.catalogueSha256, 'Live GitHub API and bundled Git source catalogues must agree exactly.');
  for (const id of ['atlas:world', 'atlas:city:orsaven', 'atlas:city:allhaven']) { const value = await snapshot.load(id); assert.equal(createHash('sha256').update(value.data).digest('hex'), value.asset.sha256); loaded.push({ ...value.asset, verified: true }); }
  assert.equal(snapshot.search('Orsaven')[0].id, 'atlas:city:orsaven'); assert.equal(snapshot.catalogue().length, 35);
  assert.ok(snapshot.catalogue().every(asset => asset.referenceOnly && !asset.grantsKnowledge && !('description' in asset)));
  const offline = new VisualRepository({ cacheDir: join(directory, 'cache'), seedPath: null, fetchImpl: async () => { throw new Error('offline'); } }), reopened = await offline.snapshot({ ...snapshot.pin });
  for (const asset of loaded) { const value = await reopened.load(asset.id); assert.equal(value.asset.sha256, asset.sha256); }
  const report = { status: 'passed', repository: VISUAL_REPOSITORY, pin: snapshot.pin, moduleSha256: createHash('sha256').update(readFileSync(new URL('../src/visual-repository.mjs', import.meta.url))).digest('hex'), liveGitHubNetwork: true, methods: ['GET'], requests: requests.length, assetCount: snapshot.catalogue().length, verifiedAssets: loaded, offlineReopenExact: true, bundledCatalogueExact: seed.index.commit === commit, allCatalogueEntriesReferenceOnly: true, campaignOpened: false, credentialsUsed: false, generatedImages: false, fullAtlasHTMLLoaded: false, imageDecodeScope: 'PNG pixels and static WebP container/frame metadata verified; renderer performs final sandboxed WebP decoding.' };
  mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`); console.log(JSON.stringify({ status: report.status, commit, requests: requests.length, assets: loaded.length, output }));
} finally { rmSync(directory, { recursive: true, force: true }); }
