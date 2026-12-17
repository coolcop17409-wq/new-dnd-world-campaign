import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, symlinkSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { loadCharacterCatalog } from '../src/character-catalog.mjs';

function fixture(t, mutate = () => {}) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'sdnd-creator-package-')));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const data = { schemaVersion: 1, id: 'fixture-character-options', version: '1.0.0', edition: '2014', sources: [{ id: 'fixture' }], classes: [], subclasses: [], species: [], backgrounds: [], feats: [], equipment: [], spells: [] };
  mutate(data);
  const bytes = JSON.stringify(data);
  writeFileSync(join(directory, 'character-options.json'), bytes);
  const manifest = { schemaVersion: 1, id: data.id, version: data.version, edition: '2014', file: 'character-options.json', bytes: Buffer.byteLength(bytes), sha256: createHash('sha256').update(bytes).digest('hex') };
  writeFileSync(join(directory, 'character-options.manifest.json'), JSON.stringify(manifest));
  return { directory, data, manifest };
}

test('separate creation catalogue has exact integrity and version pins', t => {
  const { directory, data, manifest } = fixture(t);
  const result = loadCharacterCatalog(directory);
  assert.equal(result.sha256, manifest.sha256);
  assert.equal(result.version, data.version);
  assert.match(result.manifestSha256, /^[a-f0-9]{64}$/);
  writeFileSync(join(directory, 'character-options.json'), '{}');
  assert.throws(() => loadCharacterCatalog(directory), /integrity/);
});

test('creator content rejects alternate editions, duplicates and unsafe paths', t => {
  for (const mutate of [d => d.edition = '2024', d => d.species = [{ id: 'one', name: 'One' }, { id: 'one', name: 'Duplicate' }], d => d.classes = [{ id: 'new', name: 'New', edition: '2024' }]]) {
    const { directory } = fixture(t, mutate);
    assert.throws(() => loadCharacterCatalog(directory));
  }
  const { directory, manifest } = fixture(t);
  writeFileSync(join(directory, 'character-options.manifest.json'), JSON.stringify({ ...manifest, file: '../other.json' }));
  assert.throws(() => loadCharacterCatalog(directory), /path/);
});

test('creator content refuses a symbolic catalogue directory', t => {
  const { directory } = fixture(t);
  const link = `${directory}-alias`;
  t.after(() => rmSync(link, { force: true }));
  symlinkSync(directory, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => loadCharacterCatalog(link), /symbolic/);
});
