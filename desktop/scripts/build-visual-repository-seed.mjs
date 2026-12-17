import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeVisualIndex, inspectVisualRaster, visualGitBlobHash, VISUAL_MANIFEST_PATH } from '../src/visual-repository.mjs';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..'), repository = resolve(desktop, '..');
const ref = process.argv[2], output = resolve(process.argv[3] || join(desktop, 'content'));
if (!/^[a-f0-9]{40}$/.test(ref || '')) throw new Error('Pass an exact verified GitHub commit available in this checkout.');
const git = (...args) => execFileSync('git', ['-C', repository, ...args], { maxBuffer: 16 * 1024 * 1024 });
const commit = git('rev-parse', `${ref}^{commit}`).toString().trim(), tree = git('rev-parse', `${ref}^{tree}`).toString().trim();
if (ref !== commit) throw new Error('Source revision changed.');
const entries = git('ls-tree', '-r', '-t', '-l', '-z', ref).toString().split('\0').filter(Boolean).map(line => {
  const match = /^([0-7]{6}) (blob|tree|commit) ([a-f0-9]{40}) +(-|\d+)\t([\s\S]+)$/.exec(line); if (!match) throw new Error('Unexpected Git tree row.');
  return { mode: match[1], type: match[2], sha: match[3], size: match[4] === '-' ? 0 : Number(match[4]), path: match[5] };
});
const read = path => { const entry = entries.find(row => row.path === path); if (!entry || entry.type !== 'blob' || entry.mode !== '100644') throw new Error(`Expected regular Git blob: ${path}`); const data = git('cat-file', 'blob', entry.sha); if (data.length !== entry.size || visualGitBlobHash(data) !== entry.sha) throw new Error(`Git blob differs: ${path}`); return data; };
const sources = new Map([[VISUAL_MANIFEST_PATH, read(VISUAL_MANIFEST_PATH)]]), manifest = JSON.parse(sources.get(VISUAL_MANIFEST_PATH));
for (const path of ['atlas/README.md', 'assets/README.md', ...Object.values(manifest.cities).map(city => `atlas/${city.data}`)]) sources.set(path, read(path));
const index = makeVisualIndex({ commit, tree, entries, sources }), objects = [];
mkdirSync(output, { recursive: true });
for (const assetId of ['atlas:world', 'atlas:city:orsaven']) {
  const asset = index.catalogue.find(row => row.id === assetId), data = read(asset.sourcePath), inspected = inspectVisualRaster(data, asset.mediaType);
  if (inspected.width !== asset.width || inspected.height !== asset.height) throw new Error('Bundled raster dimensions differ.');
  const file = `visual-repository.${asset.sha256}.${asset.mediaType === 'image/png' ? 'png' : 'webp'}`; writeFileSync(join(output, file), data); objects.push({ assetId, file });
}
writeFileSync(join(output, 'visual-repository.seed.json'), `${JSON.stringify({ schemaVersion: 1, index, objects })}\n`);
console.log(JSON.stringify({ repository: index.repository, commit, tree, assets: index.catalogue.length, catalogueSha256: index.catalogueSha256, manifestSha256: index.manifest.sha256, bundledRasterIds: objects.map(row => row.assetId), bundledRasterBytes: objects.reduce((sum, row) => sum + index.catalogue.find(asset => asset.id === row.assetId).bytes, 0) }, null, 2));
