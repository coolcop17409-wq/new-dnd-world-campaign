import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewCharacter } from '../src/character-creator.mjs';

const catalog = JSON.parse(readFileSync(new URL('../content/character-options.json', import.meta.url), 'utf8'));
// Synthetic, deterministic creation choices. These faces/scores are fixtures,
// never generated player rolls and never written to an accepted campaign.
function complete(species, background, level = 1) {
  const earnedSize = Object.entries(species.sizeByLevel || {}).filter(([at]) => Number(at) <= level).sort((a, b) => Number(b[0]) - Number(a[0]))[0]?.[1];
  const choices = { name: 'Synthetic catalogue coverage', speciesId: species.id, backgroundId: background.id,
    classes: [{ classId: 'fighter', level, ...(level >= 3 ? { subclassId: 'fighter-champion-phb' } : {}) }],
    abilityMethod: 'manual', abilities: { str: 13, dex: 13, con: 13, int: 13, wis: 13, cha: 13 },
    equipmentMethod: 'package', equipment: [], choices: {}, spells: {}, size: earnedSize || species.size?.[0],
    asi: level >= 4 ? [{ classId: 'fighter', level: 4, kind: 'ability', increases: { str: 2 } }] : [] };
  for (let pass = 0; pass < 14; pass++) {
    const result = previewCharacter(choices, catalog), before = JSON.stringify(choices.choices);
    const selectedSkills = new Set(result.requirements.groups.filter(g => g.type === 'skill').flatMap(g => g.selected || []));
    const usedSkills = new Set(result.character.skills.filter(s => s.proficient && !selectedSkills.has(s.id)).map(s => s.id));
    const next = {};
    for (const group of result.requirements.groups) {
      let options = group.options.map(x => x.id);
      if (group.type === 'skill') options = options.filter(id => !usedSkills.has(id));
      if (group.type === 'feat' && options.includes('alert-phb')) options = ['alert-phb', ...options.filter(id => id !== 'alert-phb')];
      const prior = (choices.choices[group.id] || []).filter(id => options.includes(id));
      const selected = [...prior, ...options.filter(id => !prior.includes(id))].slice(0, group.count);
      for (const required of group.requiredIds || []) if (!selected.includes(required)) { selected.pop(); selected.unshift(required); }
      next[group.id] = selected;
      if (group.type === 'skill') selected.forEach(id => usedSkills.add(id));
    }
    choices.choices = next;
    if (JSON.stringify(next) === before) break;
  }
  return previewCharacter(choices, catalog);
}

test('each listed species can complete an actual level-one and level-five character', () => {
  const background = catalog.backgrounds.find(b => b.id === 'soldier-phb'), failures = [];
  assert.ok(catalog.species.length >= 200);
  for (const species of catalog.species) for (const level of [1, 5]) {
    const result = complete(species, background, level);
    if (result.issues.length) failures.push({ id: species.id, level, issues: result.issues });
    assert.equal(result.provenance.acceptedEvents, 0);
    assert.equal(result.character.speeds?.fly, undefined);
    if (species.id === 'verdan-ai') assert.equal(result.character.size, level >= 5 ? 'M' : 'S');
  }
  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
});

test('each listed background can complete an actual character with its starting package', () => {
  const species = catalog.species.find(s => s.id === 'human-phb'), failures = [];
  assert.ok(catalog.backgrounds.length >= 100);
  for (const background of catalog.backgrounds) {
    const result = complete(species, background);
    if (result.issues.length) failures.push({ id: background.id, issues: result.issues });
    assert.equal(result.character.backgroundId, background.id);
    assert.equal(result.provenance.acceptedEvents, 0);
  }
  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
});
