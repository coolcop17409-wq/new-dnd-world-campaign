import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classSupplementRequirements } from '../src/character-supplements.mjs';

const catalog = JSON.parse(readFileSync(new URL('../content/character-options.json', import.meta.url), 'utf8'));
function run(classId, level, subclassId, { skills = [], tools = [], savingThrows = [], choose = {}, spells = {} } = {}) {
  const definition = catalog.classes.find(c => c.id === classId);
  const subclass = catalog.subclasses.find(c => c.id === subclassId);
  assert.ok(definition); if (subclassId) assert.ok(subclass);
  const groups = [], issues = [];
  const ctx = { classes: [{ ...definition, level, subclass }], catalog, spells,
    skills: new Set(skills), tools: new Set(tools), expertise: new Set(), languages: new Set(),
    savingThrows: new Set(savingThrows), proficiencies: [], issue: (...args) => issues.push(args),
    group(id, label, type, count, from) {
      groups.push({ id, label, type, count, from });
      const selected = Object.hasOwn(choose, id) ? choose[id] : from.slice(0, count);
      if (selected.length !== count || new Set(selected).size !== selected.length || selected.some(v => !from.includes(v))) issues.push([id, 'INVALID_CHOICE']);
      return selected.filter(v => from.includes(v));
    }
  };
  return { ...classSupplementRequirements(ctx), ...ctx, groups, issues };
}

test('Bard Secrets retain earned-level ceilings and distinguish Lore extras from spells known', () => {
  const result = run('bard', 18, 'bard-college-of-lore-phb', { skills: ['arcana', 'performance'] });
  assert.deepEqual(result.issues, []);
  assert.equal(result.knownReductions.bard, 6);
  assert.equal(result.extraSpellGrants.length, 8);
  assert.equal(result.skills.size, 5);
  for (const [level, maxLevel] of [[6, 3], [10, 5], [14, 7], [18, 9]]) {
    const choice = result.groups.find(g => g.id === `class.bard.magical-secrets.${level}`);
    assert.equal(choice.count, 2);
    assert.ok(choice.from.length > 0);
    assert.ok(choice.from.every(id => catalog.spells.find(s => s.id === id).level <= maxLevel));
  }
  assert.equal(new Set(result.extraSpellGrants.map(g => g.spell.id)).size, 8);
  assert.ok(result.extraSpellGrants.every(g => g.ability === 'cha' && g.mode === 'known'));
  const before = run('bard', 9, 'bard-college-of-valor-phb');
  assert.equal(before.extraSpellGrants.length, 0);
  assert.equal(before.knownReductions.bard, undefined);
});

test('Magical Secrets cannot choose source-banned spells or a later spell level', () => {
  const ninth = catalog.spells.find(s => s.level === 9);
  const result = run('bard', 10, 'bard-college-of-valor-phb', { choose: { 'class.bard.magical-secrets.10': [ninth.id, ninth.id] } });
  assert.ok(result.issues.length);
  assert.equal(result.extraSpellGrants.length, 0);
  const group = result.groups.find(g => g.id === 'class.bard.magical-secrets.10');
  assert.ok(!group.from.some(id => ['goodberry', 'create-food-and-water', 'create-or-destroy-water', 'purify-food-and-drink'].includes(catalog.spells.find(s => s.id === id).runtimeId)));
});

test('Mystic Arcanum is four separately selected long-rest uses, not spell slots', () => {
  const result = run('warlock', 17, 'warlock-the-fiend-phb');
  assert.deepEqual(result.issues, []);
  assert.equal(result.extraSpellGrants.length, 4);
  assert.deepEqual(result.extraSpellGrants.map(g => g.spell.level), [6, 7, 8, 9]);
  assert.ok(result.extraSpellGrants.every(g => g.mode === 'arcanum' && g.usesSpellSlot === false && g.spell.classes.includes('warlock')));
  assert.deepEqual(result.resources.map(r => [r.id, r.max, r.recovery]), [6, 7, 8, 9].map(l => [`mysticArcanum${l}`, 1, 'long rest']));
  assert.equal(run('warlock', 10, 'warlock-the-fiend-phb').extraSpellGrants.length, 0);
});

test('subclass proficiency selections change authoritative skills, expertise, armor and tools', () => {
  const knowledge = run('cleric', 1, 'cleric-knowledge-domain-phb', { skills: ['religion'] });
  assert.equal(knowledge.skills.size, 3);
  assert.equal(knowledge.expertise.size, 2);
  assert.equal(knowledge.languages.size, 2);
  assert.ok(!knowledge.expertise.has('religion'));
  const life = run('cleric', 1, 'cleric-life-domain-phb');
  assert.ok(life.proficiencies.includes('heavy armor'));
  const battleMaster = run('fighter', 3, 'fighter-battle-master-phb');
  assert.equal(battleMaster.tools.size, 1);
  const armorer = run('artificer', 3, 'artificer-armorer-tce', { tools: ["smith's tools"] });
  assert.ok(armorer.proficiencies.includes('heavy armor'));
  assert.equal(armorer.tools.size, 2);
  assert.ok(armorer.groups.some(g => g.id.endsWith('artisan-replacement') && !g.from.includes("smith's tools")));
});

test('Kensei selects a melee and ranged weapon, distinct later weapons, and artisan training', () => {
  const result = run('monk', 17, 'monk-way-of-the-kensei-xge');
  assert.deepEqual(result.issues, []);
  const weapons = result.features.find(f => f.name === 'Kensei weapons');
  assert.equal(weapons.selections.length, 5);
  assert.equal(new Set(weapons.selections).size, 5);
  assert.equal(result.tools.size, 1);
  const ranged = result.groups.find(g => g.id === 'subclass.monk.kensei.ranged');
  assert.ok(ranged.from.some(id => catalog.equipment.find(e => e.id === id)?.name === 'Longbow'));
  assert.ok(result.proficiencies.includes(weapons.selections[0]));
});

test('duplicate Wisdom saving proficiency requires an eligible replacement', () => {
  const result = run('ranger', 7, 'ranger-gloom-stalker-xge', { savingThrows: ['wis', 'int'] });
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.groups.find(g => g.id === 'subclass.ranger.save').from, ['cha']);
  assert.ok(result.savingThrows.has('cha'));
});

test('Wizard mastery and signature spells require exact spellbook levels and preserve distinct use rules', () => {
  const choose = { 'class.wizard.spell-mastery.1': ['magic-missile-phb'], 'class.wizard.spell-mastery.2': ['misty-step-phb'], 'class.wizard.signature-spells': ['fireball-phb', 'counterspell-phb'] };
  const spells = { wizard: { spellbook: Object.values(choose).flat() } };
  const result = run('wizard', 20, 'wizard-school-of-evocation-phb', { choose, spells });
  assert.deepEqual(result.issues, []);
  assert.equal(result.extraSpellGrants.filter(g => g.mode === 'mastery').length, 2);
  assert.ok(result.extraSpellGrants.filter(g => g.mode === 'mastery').every(g => g.atWill && g.requiresPrepared && !g.usesSpellSlot));
  assert.equal(result.extraSpellGrants.filter(g => g.mode === 'signature').length, 2);
  assert.ok(result.extraSpellGrants.filter(g => g.mode === 'signature').every(g => g.alwaysPrepared && g.countsAgainstPrepared === false));
  assert.equal(result.resources.length, 2);
  assert.ok(result.resources.every(r => r.max === 1 && r.recovery === 'short rest'));
  assert.ok(run('wizard', 18, 'wizard-school-of-evocation-phb', { choose }).issues.some(i => i[1] === 'FEATURE_SPELLBOOK_REQUIRED'));
  assert.equal(run('wizard', 17, 'wizard-school-of-evocation-phb').extraSpellGrants.length, 0);
});

test('Arcane Archer Lore and Tongue of Dragons require their source proficiency decisions', () => {
  const archer = run('fighter', 3, 'fighter-arcane-archer-xge');
  assert.deepEqual(archer.issues, []); assert.equal(archer.skills.size, 1);
  assert.ok([...archer.skills].every(s => ['arcana', 'nature'].includes(s)));
  const dragon = run('monk', 3, 'monk-way-of-the-ascendant-dragon-ftd');
  assert.deepEqual(dragon.issues, []); assert.equal(dragon.languages.size, 1);
  assert.ok(dragon.groups.some(g => g.id.endsWith('tongue-of-dragons') && g.from.includes('Draconic')));
});
