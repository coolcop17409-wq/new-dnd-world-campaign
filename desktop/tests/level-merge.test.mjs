import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacterCatalog } from '../src/character-catalog.mjs';
import { compileCharacter } from '../src/character-creator.mjs';
import { mergeLevel } from '../src/level-merge.mjs';
import { sorcerer as sorcererChoices } from './fixtures/level-character.mjs';

const catalog = loadCharacterCatalog();
const byId = (rows, id) => rows.find(row => row.id === id);
const pool = (actor, id) => byId(actor.resources, id);

// Synthetic creation choices only. No player save or live campaign is opened.
function sorcerer(level) {
  const choices = sorcererChoices();
  choices.classes[0].level = level;
  if (level === 2) choices.spells.sorcerer.known.push('magic-missile-phb');
  return compileCharacter(choices, catalog).character;
}

function fighter(level) {
  return compileCharacter({
    name: 'Test', speciesId: 'human-phb', backgroundId: 'soldier-phb',
    classes: [{ classId: 'fighter', level, ...(level >= 3 && { subclassId: 'fighter-champion-phb' }) }],
    abilityMethod: 'standard-array', abilities: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 },
    equipmentMethod: 'wealth', startingGoldRolls: [4,4,4,4,4], equipment: [{ itemId: 'dagger-phb', quantity: 1, equipped: true }],
    choices: { 'species.language': ['Elvish'], 'background.tool.0': ['dice set'],
      'class.fighter.skills': ['perception','survival'], 'class:fighter:fighting-style': ['defense-phb'] },
    asi: level >= 4 ? [{ classId: 'fighter', level: 4, kind: 'ability', increases: { con: 2 } }] : [],
    spells: {}
  }, catalog).character;
}

function fixture(build = sorcerer, level = 1) {
  const plan = { previous: build(level), compiled: build(level + 1) };
  return { state: { character: structuredClone(plan.previous), rules: { edition: '2014' } }, plan };
}

test('milestone Sorcerer 2 adds Magic Missile and Font of Magic without resting, rebuilding inventory or mutating history', () => {
  const { state, plan } = fixture(), live = state.character;
  live.hp.current -= 4;
  live.hp.temp = 3;
  live.name = 'Changed name';
  live.conditions = ['poisoned'];
  live.effects = [{ id: 'mage-armor', expiresAt: 1250, baseAC: live.ac }];
  live.concentration = { spellId: 'fixture', until: 1200 };
  live.currency.gp = 7;
  live.inventory.push({ id: 'quest-item', quantity: 1, containerId: 'bag' });
  live.homebrew = { rest: { units: 3 }, revival: { dc: 11 } };
  live.resources.push({ id: 'item-charges', current: 1, max: 4, recovery: 'dawn' });
  live.spells[0].showAsAction = true;
  live.features.push({ id: 'story-feature' });
  live.languages.push('Gnomish');
  pool(live, 'spellSlots1').current = 0;
  pool(live, 'hitDice').current = live.hitDice.current = live.hitDice.pools[0].current = 0;

  const snapshot = structuredClone({ state, plan });
  const result = mergeLevel(state, plan);
  assert.equal(result.level, 2);
  assert.equal(result.classLevels.sorcerer, 2);
  assert.equal(result.classes[0].level, 2);
  assert.deepEqual(result.hp, { current: 12, max: 16, temp: 3 });
  assert.deepEqual(result.hitDice, { current: 1, max: 2, sides: 6, pools: [{ classId: 'sorcerer', sides: 6, current: 1, max: 2 }] });
  assert.equal(pool(result, 'hitDice').current, 1);
  assert.equal(pool(result, 'spellSlots1').max, 3);
  assert.equal(pool(result, 'spellSlots1').current, 1);
  assert.equal(pool(result, 'sorceryPoints').current, 2);
  assert.equal(pool(result, 'sorceryPoints').max, 2);
  assert.equal(pool(result, 'sorceryPoints').recovery, 'long rest');
  assert.ok(result.features.some(f => f.name === 'Font of Magic'));
  assert.ok(byId(result.features, 'story-feature'));
  assert.equal(result.spells.filter(spell => spell.id === 'magic-missile').length, 1);
  const spell = byId(result.spells, 'magic-missile');
  assert.ok(spell.prepared && spell.supported && spell.known);
  assert.equal(spell.castingProfiles[0].classId, 'sorcerer');
  assert.equal(result.spells[0].showAsAction, true);
  assert.deepEqual(pool(result, 'item-charges'), pool(live, 'item-charges'));
  for (const key of ['inventory','currency','homebrew','name','id','conditions','effects','concentration','languages']) {
    assert.deepEqual(result[key], live[key], key);
  }
  result.inventory[0].quantity = 2;
  spell.castingProfiles[0].prepared = false;
  assert.deepEqual({ state, plan }, snapshot);
});

test('legacy fighter preserves the archived counter and gains Action Surge, without recovering Second Wind', () => {
  const { state, plan } = fixture(fighter);
  state.character.homebrew = { martialEnrolled: true };
  state.character.resources.push({ id: 'martialPoints', current: 0, max: 1, recovery: 'short' });
  pool(state.character, 'secondWind').current = 0;
  const result = mergeLevel(state, plan);
  assert.equal(pool(result, 'martialPoints').current, 0);
  assert.equal(pool(result, 'martialPoints').max, 1);
  assert.equal(pool(result, 'actionSurge').current, 1);
  assert.equal(pool(result, 'secondWind').current, 0);
});

test('Constitution increases are retroactive and proficiency growth updates attacks, saves and skills', () => {
  for (const level of [3,4]) {
    const { state, plan } = fixture(fighter, level);
    state.character.hp.current -= 2;
    const result = mergeLevel(state, plan);
    assert.equal(result.hp.current, plan.compiled.hp.max - 2);
    for (const key of ['abilities','attacks','attackCount','saves','skills','proficiencyBonus','passivePerception']) {
      assert.deepEqual(result[key], plan.compiled[key], key);
    }
    assert.equal(pool(result, 'martialPoints'), undefined);
  }
});

test('a milestone never revives an unconscious character', () => {
  const { state, plan } = fixture();
  state.character.hp.current = 0;
  state.character.deathSaves.failures = 2;
  const result = mergeLevel(state, plan);
  assert.equal(result.hp.current, 0);
  assert.equal(result.deathSaves.failures, 2);
});

test('stale builds, invalid Hit Dice, duplicate grants and source imports fail atomically', () => {
  const { state, plan } = fixture();
  for (const change of [
    s => { s.sourceImport = true; },
    s => { s.character.level += 1; },
    s => { s.character.abilities.con += 2; },
    s => { s.character.hitDice.pools[0].current = 0; },
    s => { s.character.hitDice.pools[0].sides = 12; },
    s => { pool(s.character, 'spellSlots1').max = 4; },
    s => { s.character.resources.push({ id: 'sorceryPoints', current: 0, max: 2 }); },
    s => { s.character.spells.push({ id: 'magic-missile' }); }
  ]) {
    const stale = structuredClone(state);
    change(stale);
    const snapshot = structuredClone(stale);
    assert.throws(() => mergeLevel(stale, plan), { code: 'LEVEL_DRIFT' });
    assert.deepEqual(stale, snapshot);
  }
});

test('advancing an existing multiclass preserves each die pool and leaves unrelated slots spent', () => {
  const { state, plan } = fixture(level => {
    const build = sorcererChoices();
    build.classes.push({ classId: 'fighter', level });
    build.choices['class:fighter:fighting-style'] = ['defense-phb'];
    return compileCharacter(build, catalog).character;
  });
  const live = state.character;
  pool(live, 'spellSlots1').current = 0;
  pool(live, 'hitDice').current = live.hitDice.current = 0;
  for (const die of live.hitDice.pools) die.current = 0;
  const result = mergeLevel(state, plan);
  assert.deepEqual(result.hitDice.pools, [
    { classId: 'sorcerer', sides: 6, max: 1, current: 0 },
    { classId: 'fighter', sides: 10, max: 2, current: 1 }
  ]);
  assert.equal(result.hitDice.current, 1);
  assert.equal(pool(result, 'hitDice').current, 1);
  assert.equal(pool(result, 'spellSlots1').current, 0);
  assert.equal(pool(result, 'sorceryPoints'), undefined);
  assert.equal(pool(result, 'actionSurge').current, 1);
});

test('a sold item and its discarded attack never return on level-up', () => {
  const { state, plan } = fixture(fighter, 4);
  state.character.inventory = [];
  state.character.attacks = state.character.attacks.filter(a => !a.itemId);
  const result = mergeLevel(state, plan);
  assert.deepEqual(result.inventory, []);
  assert.ok(result.attacks.every(attack => !attack.itemId));
  assert.equal(byId(result.attacks, 'unarmed').attackBonus, byId(plan.compiled.attacks, 'unarmed').attackBonus);
});
