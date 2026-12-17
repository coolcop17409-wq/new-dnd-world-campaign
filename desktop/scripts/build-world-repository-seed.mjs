import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { makeWorldIndex, gitBlobHash } from '../src/world-retrieval.mjs';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(desktop, '..');
const ref = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(ref || '')) throw new Error('Pass an exact verified GitHub source commit available in this checkout.');
const output = resolve(process.argv[3] || join(desktop, 'content'));
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { maxBuffer: 64 * 1024 * 1024 });
const commit = git('rev-parse', `${ref}^{commit}`).toString().trim();
const tree = git('rev-parse', `${ref}^{tree}`).toString().trim();
if (commit !== ref) throw new Error('Source ref changed.');
const entries = git('ls-tree', '-r', '-t', '-l', '-z', ref).toString('utf8').split('\0').filter(Boolean).map(line => {
  const match = /^([0-7]{6}) (blob|tree|commit) ([a-f0-9]{40}) +(-|\d+)\t([\s\S]+)$/.exec(line);
  if (!match) throw new Error('Unexpected Git tree row.');
  return { mode: match[1], type: match[2], sha: match[3], size: match[4] === '-' ? 0 : Number(match[4]), path: match[5] };
});
const index = makeWorldIndex({ commit, tree, entries });
const chunks = []; let objects = [], size = 0; const seen = new Set();
mkdirSync(output, { recursive: true });
function flush() {
  if (!objects.length) return;
  const file = `world-repository.part-${String(chunks.length + 1).padStart(3, '0')}.json.gz`;
  const compressed = gzipSync(Buffer.from(JSON.stringify(objects)), { level: 9 });
  writeFileSync(join(output, file), compressed);
  chunks.push({ file, bytes: compressed.length, sha256: createHash('sha256').update(compressed).digest('hex'), blobs: objects.map(row => row.gitBlob) });
  objects = []; size = 0;
}
for (const entry of index.entries) {
  if (seen.has(entry.gitBlob)) continue;
  const bytes = git('cat-file', 'blob', entry.gitBlob);
  if (bytes.length !== entry.bytes || gitBlobHash(bytes) !== entry.gitBlob) throw new Error(`Source identity mismatch: ${entry.path}`);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const row = { gitBlob: entry.gitBlob, text }, rowSize = Buffer.byteLength(JSON.stringify(row));
  if (objects.length && size + rowSize > 1024 * 1024) flush();
  objects.push(row); size += rowSize; seen.add(entry.gitBlob);
}
flush();
const seed = { schemaVersion: 1, index, chunks };
writeFileSync(join(output, 'world-repository.seed.json'), `${JSON.stringify(seed)}\n`);
console.log(JSON.stringify({ repository: index.repository, commit, tree, indexSha256: index.indexSha256, documents: index.entries.length, sourceBytes: index.totalBytes, uniqueObjects: seen.size, chunks: chunks.length, compressedBytes: chunks.reduce((total, chunk) => total + chunk.bytes, 0), scopes: Object.fromEntries([...new Set(index.entries.map(e => e.scope))].map(scope => [scope, index.entries.filter(e => e.scope === scope).length])) }, null, 2));
