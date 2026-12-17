import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { speciesSupplementRequirements } from '../src/character-species-choices.mjs';
const catalog = JSON.parse(readFileSync(new URL('../content/character-options.json', import.meta.url), 'utf8'));
function run(id, level, choices = {}) {
  const species = catalog.species.find(s => s.id === id); assert.ok(species);
  const groups = [], issues = [];
  const context = { species, level, catalog, abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, skills: new Set(), tools: new Set(), languages: new Set(species.languages), proficiencies: [],
    group(id, label, type, count, from) {
      const options = from.map(o => typeof o === 'string' ? o : o.id);
      const picked = choices[id] || options.slice(0, count); groups.push({ id, count, options });
      if (picked.length !== count || new Set(picked).size !== picked.length || picked.some(id => !options.includes(id))) issues.push(id);
      return picked.filter(id => options.includes(id));
    }
  };
  return { ...speciesSupplementRequirements(context), ...context, groups, issues };
}
test('Simic first enhancement cannot access level-five options or a flying speed', () => {
  const invalid = run('simic-hybrid-ggr', 1, { 'species.simic-enhancement.1': ['carapace'] });
  assert.ok(invalid.issues.length); assert.equal(invalid.acBonusWithoutHeavyArmor, 0);
  const glide = run('simic-hybrid-ggr', 1, { 'species.simic-enhancement.1': ['manta-glide'] });
  assert.deepEqual(glide.issues, []); assert.equal(glide.speeds.fly, undefined);
  assert.ok(glide.features.some(f => f.grantsFlyingSpeed === false && f.selections.includes('Manta Glide')));
});
test('Simic later enhancement changes climb, conditional armor, attacks or explicit reference resources', () => {
  const armored = run('simic-hybrid-ggr', 5, { 'species.simic-enhancement.1': ['nimble-climber'], 'species.simic-enhancement.5': ['carapace'] });
  assert.equal(armored.speeds.climb, 30); assert.equal(armored.acBonusWithoutHeavyArmor, 1);
  const acid = run('simic-hybrid-ggr', 17, { 'species.simic-enhancement.1': ['underwater-adaptation'], 'species.simic-enhancement.5': ['acid-spit'] });
  assert.equal(acid.speeds.swim, 30); assert.deepEqual(acid.resources[0].damageDice, { count: 4, sides: 10 }); assert.equal(acid.resources[0].max, 2); assert.equal(acid.resources[0].saveDC, 16);
  const repeated = run('simic-hybrid-ggr', 5, { 'species.simic-enhancement.1': ['manta-glide'], 'species.simic-enhancement.5': ['manta-glide'] });
  assert.ok(repeated.issues.length);
});
test('new lineage initializes two actual skills without a retained flight path', () => {
  for (const id of ['dhampir-vrgr', 'reborn-vrgr']) {
    const result = run(id, 1); assert.equal(result.skills.size, 2); assert.equal(result.speeds.fly, undefined);
    assert.ok(result.groups.every(g => !g.options.some(o => /fly|aarakocra|winged|changeling/.test(o))));
  }
});
test('Eladrin season and current trance proficiencies are explicit independent choices', () => {
  const result = run('eladrin-mpmm', 3, { 'species.eladrin-season': ['winter'] });
  assert.deepEqual(result.issues, []); assert.equal(result.tools.size, 2);
  assert.ok(result.features.some(f => f.name === 'Eladrin season' && f.selections[0] === 'winter'));
  const training = result.groups.find(g => g.id === 'species.trance.training');
  assert.ok(training.options.some(o => o.startsWith('weapon:'))); assert.ok(training.options.some(o => o.startsWith('tool:')));
});
test('Astral Elf and older Githyanki initialization include source-specific trained choices', () => {
  const astral = run('astral-elf-aag', 1); assert.equal(astral.skills.size, 1); assert.equal(astral.tools.size, 1);
  const gith = run('gith-githyanki-mtf', 1, { 'species.decadent-mastery.kind': ['tool'] });
  assert.equal(gith.tools.size, 1); assert.equal(gith.skills.size, 0); assert.equal(gith.languages.size, gith.species.languages.length + 1);
});
