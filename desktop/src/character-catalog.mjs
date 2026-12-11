import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 8 * 1024 * 1024;
const fail = message => { throw Object.assign(new Error(message), { code: 'CHARACTER_CONTENT_INVALID' }); };
const need = (value, message) => { if (!value) fail(message); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const text = value => typeof value === 'string' && value.length > 0;

function readJSON(directory, name) {
  const path = resolve(directory, name);
  const info = lstatSync(path);
  need(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= MAX_BYTES, 'Invalid character catalogue file.');
  const bytes = readFileSync(path);
  let data;
  try { data = JSON.parse(bytes.toString('utf8')); } catch { fail('Character catalogue is not valid JSON.'); }
  const visit = (value, depth = 0) => {
    need(depth < 40, 'Character catalogue nesting exceeds its limit.');
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      need(!['__proto__', 'prototype', 'constructor'].includes(key), 'Unsafe character catalogue property.');
      visit(child, depth + 1);
    }
  };
  visit(data);
  return { bytes, data };
}

export function validateCharacterCatalog(data) {
  need(data?.schemaVersion === 1 && data.edition === '2014', 'Only the versioned 2014 character catalogue is supported.');
  need(text(data.id) && text(data.version), 'Character catalogue identity is missing.');
  for (const key of ['classes', 'subclasses', 'species', 'backgrounds', 'feats', 'equipment', 'spells']) {
    const rows = data[key];
    need(Array.isArray(rows), `Character catalogue ${key} are missing.`);
    need(rows.every(row => text(row?.id) && text(row.name) && (!row.edition || row.edition === '2014')), `Invalid ${key} identity or edition.`);
    need(new Set(rows.map(row => row.id)).size === rows.length, `Duplicate ${key} identities.`);
  }
  need(Array.isArray(data.sources) && data.sources.length > 0, 'Character source provenance is missing.');
  return data;
}

/** Read-only creation definitions. Existing campaigns retain compiled selected facts,
 * not a repeated copy of the entire catalogue in every turn and portable export. */
export function loadCharacterCatalog(directory = resolve(dirname(fileURLToPath(import.meta.url)), '../content')) {
  let cursor = resolve(directory);
  while (true) {
    need(!lstatSync(cursor).isSymbolicLink(), 'Character catalogue directory cannot be a symbolic link.');
    const parent = dirname(cursor); if (parent === cursor) break; cursor = parent;
  }
  const { bytes: manifestBytes, data: manifest } = readJSON(directory, 'character-options.manifest.json');
  need(manifest.schemaVersion === 1 && manifest.edition === '2014', 'Unsupported character catalogue manifest.');
  need(manifest.file === 'character-options.json' && /^[a-f0-9]{64}$/.test(manifest.sha256), 'Invalid character catalogue manifest path or digest.');
  const { bytes, data } = readJSON(directory, manifest.file);
  need(manifest.bytes === bytes.length && manifest.sha256 === hash(bytes), 'Character catalogue integrity check failed.');
  validateCharacterCatalog(data);
  need(manifest.id === data.id && manifest.version === data.version, 'Character catalogue version does not match its manifest.');
  return { ...data, sha256: manifest.sha256, manifestSha256: hash(manifestBytes) };
}
