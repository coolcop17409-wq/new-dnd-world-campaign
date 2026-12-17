import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customBackgroundRequirements } from '../src/character-custom-background.mjs';
const catalog = JSON.parse(readFileSync(new URL('../content/character-options.json', import.meta.url), 'utf8'));
const base = catalog.backgrounds.find(b => b.id === 'custom-background-phb');
function run(feature, equipment, equipmentMethod = 'package') {
  const groups = [], issues = [];
  const result = customBackgroundRequirements({ background: base, catalog, equipmentMethod,
    group(id, label, type, count, rows) { groups.push(id); const value = id.endsWith('feature') ? feature : equipment; if (!rows.some(r => r.id === value)) { issues.push(id); return []; } return [value]; }
  });
  return { result, groups, issues };
}
test('custom background keeps two chosen skills while selecting feature and equipment independently', () => {
  const { result, issues } = run('acolyte-phb', 'noble-phb');
  assert.deepEqual(issues, []);
  assert.equal(result.customFeatureBackgroundId, 'acolyte-phb');
  assert.equal(result.customEquipmentBackgroundId, 'noble-phb');
  assert.deepEqual(result.skillChoices, base.skillChoices);
  assert.deepEqual(result.skills, []);
  assert.equal(result.startingGold, catalog.backgrounds.find(b => b.id === 'noble-phb').startingGold);
  assert.ok(result.features.some(f => /shelter of the faithful/i.test(f.name)));
});
test('custom feature carries its actual feat and spell grants without copying proficiencies', () => {
  const { result } = run('lorehold-student-scc', 'soldier-phb');
  assert.deepEqual(result.featRules, catalog.backgrounds.find(b => b.id === 'lorehold-student-scc').featRules);
  assert.ok(result.additionalSpells.length);
  assert.deepEqual(result.languages, base.languages);
  assert.deepEqual(result.toolProficiencies, base.toolProficiencies);
});
test('wealth mode does not add a free background package or its gold', () => {
  const { result, groups } = run('acolyte-phb', 'noble-phb', 'wealth');
  assert.deepEqual(groups, ['background.custom-feature']);
  assert.equal(result.startingGold, 0); assert.deepEqual(result.startingEquipmentRules, []);
  assert.equal(result.customEquipmentBackgroundId, null);
});
test('custom background cannot recursively select itself or arbitrary source identifiers', () => {
  const { issues, result } = run('custom-background-phb', 'forged-background');
  assert.equal(issues.length, 2); assert.deepEqual(result.features, []); assert.deepEqual(result.featRules, []);
  const ordinary = catalog.backgrounds.find(b => b.id === 'soldier-phb');
  assert.equal(customBackgroundRequirements({ background: ordinary, catalog, group() { throw Error('unexpected'); } }), ordinary);
});
