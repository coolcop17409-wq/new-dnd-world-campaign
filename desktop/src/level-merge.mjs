import { isDeepStrictEqual as equal } from 'node:util';
import { martialPointMaximum } from './homebrew-rules.mjs';
import {gainHitPoints,gainSpeed} from './travel-exposure.mjs';

function check(ok, field) {
  if (!ok) throw Object.assign(new Error(`Level-up paused. Check the saved ${field} against the previous build before applying this advancement.`), { code: 'LEVEL_DRIFT' });
}

function indexed(rows, name, key) {
  check(Array.isArray(rows), name);
  const byId = new Map(rows.map(row => [row?.[key], row]));
  check(byId.size === rows.length && [...byId.keys()].every(id => typeof id === 'string' && id), name);
  return byId;
}

// Change only fields the compiler changed. A runtime annotation or preparation
// choice on an existing card survives. Conflicting changes require a ruling.
function changedFields(live, before, after, name) {
  const result = { ...live };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (equal(before[key], after[key])) continue;
    check(equal(live[key], before[key]) || equal(live[key], after[key]), `${name} ${key}`);
    if (Object.hasOwn(after, key)) result[key] = after[key];
    else delete result[key];
  }
  return result;
}

function rows(live, before, after, name, key = 'id', update = changedFields) {
  const old = indexed(before, name, key), current = indexed(live, name, key), next = indexed(after, name, key);
  for (const [id, baseline] of old) {
    const actual = current.get(id);
    // A sold or discarded item may already have lost its attack entry.
    if (!actual && name === 'attacks' && baseline.itemId) continue;
    check(actual, `${name} (${id})`);
    if (!next.has(id)) {
      check(equal(baseline, actual) || name === 'resources' && equal({ ...actual, current: baseline.current }, baseline), `${name} (${id})`);
      current.delete(id);
    } else {
      current.set(id, update(actual, baseline, next.get(id), `${name} (${id})`));
    }
  }
  for (const [id, entry] of next) if (!old.has(id)) {
    check(!current.has(id), `${name} (${id})`);
    current.set(id, entry);
  }
  return [...current.values()];
}

function validCounter(counter) {
  return Number.isInteger(counter?.max) && Number.isInteger(counter.current) && counter.current >= 0 && counter.current <= counter.max;
}

function counter(live, before, after, name) {
  check(validCounter(live) && live.max === before.max && validCounter(after), name);
  for (const key of ['sides', 'slotLevel', 'classId']) {
    if (Object.hasOwn(before, key)) check(live[key] === before[key], name);
  }
  const spent = live.max - live.current;
  const result = changedFields({ ...live, current: before.current }, before, after, name);
  result.current = Math.max(0, result.max - spent);
  return result;
}

function updatePools(actor, previous, compiled) {
  const before = previous.hitDice, after = compiled.hitDice, live = actor.hitDice;
  check(live?.pools?.length === before.pools.length && live.max === previous.level && live.sides === before.sides, 'Hit Dice');
  const pools = rows(live.pools, before.pools, after.pools, 'Hit Dice', 'classId', counter);
  const current = pools.reduce((sum, pool) => sum + pool.current, 0);
  actor.resources = rows(actor.resources, previous.resources, compiled.resources, 'resources', 'id', counter);
  const total = actor.resources.find(pool => pool.id === 'hitDice');
  check(total?.current === current && total.max === compiled.level && current === live.current + 1, 'Hit Dice totals');
  actor.hitDice = { ...live, current, max: after.max, sides: after.sides, pools };

  if (actor.homebrew?.martialEnrolled === true) {
    const martial = actor.resources.find(pool => pool.id === 'martialPoints');
    check(validCounter(martial) && martial.max === martialPointMaximum(previous), 'Martial Points');
    const max = martialPointMaximum(compiled);
    martial.current += max - martial.max;
    martial.max = max;
  }
}

// Input builds come from the pinned 2014 compiler. Neither build is a save.
// In particular, their equipment, cash and fresh rest counters are never loaded.
export function mergeLevel(state, { previous, compiled }) {
  const actor = structuredClone(state.character);
  check(actor && !state.sourceImport && (!state.rules || state.rules.edition === '2014'), 'local character');
  check(previous && compiled && compiled.level === previous.level + 1 && compiled.level <= 20, 'level');
  for (const key of ['id', 'speciesId', 'backgroundId']) {
    check(actor[key] === previous[key] && previous[key] === compiled[key], key);
  }
  for (const key of ['level', 'classLevels', 'classes', 'abilities', 'proficiencyBonus']) {
    check(equal(actor[key], previous[key]), key);
  }
  const levels = Object.entries(compiled.classLevels);
  check(levels.reduce((n, [, level]) => n + level, 0) === compiled.level &&
    previous.classes.every(c => compiled.classLevels[c.id] >= c.level), 'class levels');

  const hpGain = compiled.hp.max - previous.hp.max;
  check(validCounter(actor.hp) && Number.isInteger(hpGain) && hpGain > 0, 'hit points');
  gainHitPoints(actor,hpGain);
  updatePools(actor, previous, compiled);

  for (const key of ['level', 'class', 'subclass', 'classes', 'classLevels', 'proficiencyBonus', 'abilities']) {
    actor[key] = compiled[key];
  }
  for (const key of ['spells', 'features', 'skills', 'saves', 'attacks', 'companionDefinitions', 'spellcasting']) {
    if (compiled[key]) actor[key] = rows(actor[key] ?? [], previous[key] ?? [], compiled[key], key, key === 'spellcasting' ? 'classId' : 'id');
  }
  for (const key of ['proficiencies', 'expertise', 'toolProficiencies', 'languages', 'resistances']) {
    actor[key] = [...new Set([...actor[key], ...compiled[key]])];
  }
  for (const key of ['initiative', 'passivePerception', 'speed', 'ac', 'spellAttack', 'spellAttackModifier', 'spellSaveDC']) {
    if (compiled[key] === previous[key]) continue;
    if (previous[key] == null) actor[key] = compiled[key];
    else {
      check(Number.isFinite(actor[key]), key);
      if(key==='speed')gainSpeed(actor,compiled[key]-previous[key]);
      else actor[key] += compiled[key] - previous[key];
    }
  }
  const armor = actor.effects?.find(effect => effect.id === 'mage-armor');
  if (armor) {
    check(Number.isFinite(armor.baseAC), 'Mage Armor');
    armor.baseAC += compiled.ac - previous.ac;
    // Mage Armor uses Dexterity, even if the ordinary AC calculation differs.
    const dex = build => Math.floor((build.abilities.dex - 10) / 2);
    actor.ac = state.character.ac + dex(compiled) - dex(previous);
  }
  actor.speeds = changedFields(actor.speeds, previous.speeds, compiled.speeds, 'speeds');
  for (const key of ['size', 'darkvision', 'attackCount', 'castingBlockedByArmor', 'equippedArmorProficient', 'spellcastingAbility', 'preparedSpellLimit']) {
    if (compiled[key] !== previous[key]) actor[key] = compiled[key];
  }
  return structuredClone(actor);
}
