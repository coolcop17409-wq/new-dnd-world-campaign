// Explicit read-only network verification. Not part of npm test: GitHub reachability
// is an external dependency. No account token or campaign save is used.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { WorldRepository } from '../src/world-retrieval.mjs';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'sdnd-live-shared-retrieval-')));
const reportPath = resolve('test-results/world-retrieval-live.json');
const requests = [];
const fetchImpl = async (url, options) => {
  assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.headers.Authorization, undefined);
  requests.push(new URL(url).hostname);
  return fetch(url, options);
};
try {
  // No bundled seed: every searched object is downloaded and verified against
  // the actual GitHub tree. A separate reopen proves the entire cache is usable.
  const repository = new WorldRepository({ cacheDir: root, seedPath: null, fetchImpl });
  const current = await repository.open({ refresh: true });
  const initial = await current.read('world/politics/veyr-regional-security.md', { startLine: 1, endLine: 25 });
  assert.match(initial.text, /Veyr/);
  const results = await current.search('Vhalzareth', { limit: 12 });
  assert.equal(results.complete, true); assert.ok(results.searchedDocuments > 500);
  assert.ok(results.results.some(r => r.path.includes('vhalzareth')));
  assert.equal(current.status().complete, true);
  const offlineRepository = new WorldRepository({ cacheDir: root, seedPath: null, fetchImpl: async () => { throw new Error('No network in reopen verification'); } });
  const reopened = await offlineRepository.open({ ...current.pin, offline: true });
  const offlineResults = await reopened.search('Vhalzareth', { limit: 12 });
  assert.deepEqual(offlineResults, results);
  await assert.rejects(reopened.read('campaigns/valenthia/live/current.json'), { code: 'WORLD_SCOPE_DENIED' });
  const report = { status: 'passed', liveGitHubNetwork: true, syntheticProvider: false, realAccountInference: false, acceptedGameplay: false, pin: current.pin, documents: results.searchedDocuments, fullBodyCoverage: true, offlineReopenExact: true, instanceOwnerDenied: true, readOnlyRequests: requests.length, hosts: [...new Set(requests)], sourceRead: initial.source, searchResultPaths: results.results.map(r => r.path), credentialsUsed: false };
  mkdirSync(resolve('test-results'), { recursive: true }); writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report));
} catch (error) {
  mkdirSync(resolve('test-results'), { recursive: true }); writeFileSync(reportPath, `${JSON.stringify({ status: 'failed', liveGitHubNetwork: true, code: error.code || 'VERIFICATION_FAILED', message: error.message, completedReadOnlyRequests: requests.length }, null, 2)}\n`);
  throw error;
} finally { rmSync(root, { recursive: true, force: true }); }
