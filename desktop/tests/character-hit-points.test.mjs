import test from 'node:test';
import assert from 'node:assert/strict';
import { characterHitPoints } from '../src/character-hit-points.mjs';

function calculate(input) {
  const issues = [];
  return { ...characterHitPoints(input, (path, code, message) => issues.push({ path, code, message })), issues };
}
const classes = [{ id: 'fighter', level: 2, hitDie: 10 }, { id: 'wizard', level: 2, hitDie: 6 }];

test('fixed initial HP uses first class maximum, actual advancement order and final Constitution', () => {
  const result = calculate({ classes, classOrder: ['fighter','wizard','fighter','wizard'], constitution: 16 });
  assert.equal(result.base, 36);
  assert.deepEqual(result.requirements.rolls.map(r => [r.characterLevel,r.classId,r.sides]), [[2,'wizard',6],[3,'fighter',10],[4,'wizard',6]]);
  assert.equal(result.reported, false); assert.deepEqual(result.issues, []);
  assert.equal(calculate({ classes, classOrder: ['wizard','fighter','wizard','fighter'], constitution: 16 }).base, 34);
});

test('reported HP faces are validated against each earned class die and never rolled by this helper', () => {
  const result = calculate({ classes, classOrder: ['fighter','wizard','fighter','wizard'], constitution: 14, hpMethod: 'manual', hpRolls: [2,9,4] });
  assert.equal(result.base, 33); assert.equal(result.reported, true); assert.deepEqual(result.issues, []);
  assert.equal(calculate({ classes, constitution: 14, hpMethod: 'manual', hpRolls: [10,7,4] }).issues[0].code, 'HP_ROLL_FACE');
  assert.equal(calculate({ classes, constitution: 14, hpMethod: 'manual', hpRolls: [4] }).issues[0].code, 'HP_ROLL_COUNT');
});

test('2014 per-level minimum and retroactive Constitution use all levels', () => {
  const inputs = { classes: [{ id: 'wizard', level: 3, hitDie: 6 }], hpMethod: 'manual', hpRolls: [1,1] };
  assert.equal(calculate({ ...inputs, constitution: 3 }).base, 4);
  assert.equal(calculate({ ...inputs, constitution: 18 }).base, 20);
  assert.equal(calculate({ classes: [{ id: 'barbarian', level: 1, hitDie: 12 }], constitution: 16, hpMethod: 'manual', hpRolls: [] }).base, 15);
});

test('calculated or stale HP inputs cannot silently change a fixed build', () => {
  const inputs = { classes, constitution: 14 };
  assert.equal(calculate({ ...inputs, hpMethod: 'maximum' }).issues[0].code, 'HP_METHOD');
  assert.equal(calculate({ ...inputs, hpRolls: [6,4,4] }).issues[0].code, 'HP_ROLLS_UNUSED');
  assert.equal(calculate({ ...inputs, hpMethod: 'manual', hpRolls: [6,3.5,4] }).issues[0].code, 'HP_ROLL_FACE');
});
