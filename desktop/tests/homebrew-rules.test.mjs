import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  HOME_BREW_DEFINITIONS, HOME_BREW_RULESET, normalizeHomebrew,
  normalizeHomebrewSelection, applyHomebrewSelection, loadHomebrewRules,
  homebrewRulePin, martialPointMaximum, martialExploitPlan,
  shortRestRequirement, advanceRestProgress, effectiveRecovery, revivalOutcome,
} from '../src/homebrew-rules.mjs';

const selected = normalizeHomebrew('campaign-homebrew');
const martial = { classes: [{ id: 'rogue', level: 5 }, { id: 'fighter', level: 3 }], resources: [{ id: 'martialPoints', current: 8, max: 8 }] };
const night = (progress, n, context = 'wilderness', extra = {}) => advanceRestProgress({ selection: selected, progress, context, overnightId: `night-${n}`, qualifyingOvernight: true, durationMinutes: 480, ...extra });

test('missing selection retains standard 2014, and three explicit toggles bind all Rest & Recovery mechanics', () => {
  assert.equal(normalizeHomebrew().preset, 'standard-2014');
  assert.ok(HOME_BREW_DEFINITIONS.every(d => normalizeHomebrew()[d.id] === false));
  assert.ok(HOME_BREW_DEFINITIONS.every(d => selected[d.id] === true));
  const custom = normalizeHomebrew({ preset: 'campaign-homebrew', revival: false });
  assert.equal(custom.preset, 'custom'); assert.equal(custom.revival, false); assert.equal(custom.martialPoints, true);
  assert.deepEqual(normalizeHomebrewSelection(custom), custom);
  assert.throws(() => normalizeHomebrew({ martialPoints: 'true' }), /explicitly/);
  assert.throws(() => normalizeHomebrew({ schemaVersion: 2 }), /version/);
  assert.throws(() => normalizeHomebrew('2024'), /preset/);
  assert.deepEqual(HOME_BREW_DEFINITIONS.map(d=>d.id),['martialPoints','restRecovery','revival']);
  for(const key of ['weightedRests','dawnToLongRest','speciesLongToShortRest']) {
    const legacy=normalizeHomebrew({[key]:true});assert.equal(legacy.restRecovery,true);
    for(const linked of ['weightedRests','dawnToLongRest','speciesLongToShortRest'])assert.equal(legacy[linked],true);
  }
  const disabled=normalizeHomebrew({...selected,restRecovery:false});
  assert.equal(disabled.martialPoints,true);assert.equal(disabled.revival,true);
  for(const key of ['restRecovery','weightedRests','dawnToLongRest','speciesLongToShortRest'])assert.equal(disabled[key],false);
  assert.throws(()=>normalizeHomebrew({restRecovery:'yes'}),/explicitly/);
});

test('selection is prospective and preserves imported counters, enrollment, time and history', () => {
  const state = { rules: { edition: '2014', characterOverrides: { v: { preShortRestPsiRecovery: true } } }, character: { ...martial, enrolled: false, resources: [{ id: 'martialPoints', current: 1, max: 8 }, { id: 'shift', current: 0, max: 1 }] }, clock: { day: 417, minute: 842 }, history: [{ id: 'accepted' }], restProgress: { units: 3 } };
  const before = structuredClone(state), after = applyHomebrewSelection(state, selected);
  assert.deepEqual(state, before); assert.deepEqual(after.character, before.character); assert.deepEqual(after.clock, before.clock); assert.deepEqual(after.history, before.history); assert.deepEqual(after.restProgress, before.restProgress);
  assert.deepEqual(after.rules.characterOverrides, state.rules.characterOverrides);
  assert.deepEqual(after.rules.homebrewPin, homebrewRulePin(selected));
  assert.deepEqual(applyHomebrewSelection(after, {}).character, before.character);
});

test('bundled homebrew preserves versioned source pins and selected canonical mechanics', () => {
  const rules = loadHomebrewRules();
  assert.equal(rules.edition, '2014'); assert.match(rules.sha256, /^[a-f0-9]{64}$/);
  assert.equal(rules.modules['weighted-resting'].settings.rest.progress_limit, 6);
  assert.equal(rules.modules['martial-points'].settings.martial.points_per_class_level, 1);
  assert.ok(rules.modules.revival.notes.includes('unresolved timing'));
  assert.equal(rules.speciesRecovery.source.kind, 'owner-instruction');
  assert.equal(rules.speciesRecovery.prospective, true);
  for (const source of rules.sources) {
    // Git blobs are canonical across native checkouts. Windows working-tree
    // autocrlf must not turn an unchanged source into a false provenance error.
    const bytes = execFileSync('git',['show',`HEAD:${source.path}`],{cwd:fileURLToPath(new URL('../../',import.meta.url))});
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256, source.path);
  }
  assert.ok(Object.isFrozen(HOME_BREW_RULESET.exploits));
});

test('standalone homebrew integrity rejects modified bytes', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'homebrew-content-'))); t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['homebrew-rules.json', 'homebrew-rules.manifest.json']) copyFileSync(new URL(`../content/${file}`, import.meta.url), join(dir, file));
  assert.equal(loadHomebrewRules(dir).version, '1.0.0');
  writeFileSync(join(dir, 'homebrew-rules.json'), readFileSync(join(dir, 'homebrew-rules.json'), 'utf8').replace('"progress_limit": 6', '"progress_limit": 1'));
  assert.throws(() => loadHomebrewRules(dir), /integrity/);
});

test('Martial Point maximum counts eligible multiclass levels without changing owner pools', () => {
  const before = structuredClone(martial);
  assert.equal(martialPointMaximum(martial), 8);
  assert.equal(martialPointMaximum({ classLevels: { fighter: 3, wizard: 2, rogue: 1 } }), 4);
  assert.equal(martialPointMaximum({ class: 'Fighter', level: 3 }), 3);
  assert.equal(martialPointMaximum({ classes: [{ name: 'Monk', level: 2 }, { classId: 'barbarian', level: 4 }] }), 6);
  assert.equal(martialPointMaximum({ class: 'Wizard', level: 8 }), 0);
  assert.deepEqual(martial, before);
  assert.throws(() => martialPointMaximum({ classes: [{ id: 'fighter', level: 3 }, { id: 'Fighter', level: 3 }] }), /twice/);
  assert.throws(() => martialPointMaximum({ classLevels: { fighter: 20, rogue: 20 } }), /level/);
});

test('Figure It Out uses current +1 per point, explicit enrollment and nonproficient eligibility', () => {
  const args = { selection: selected, actor: martial, enrolled: true, exploitId: 'figure-it-out', points: 7, nonproficient: true };
  const plan = martialExploitPlan(args);
  assert.equal(plan.cost, 7); assert.equal(plan.bonus, 7); assert.equal(martial.resources[0].current, 8);
  assert.throws(() => martialExploitPlan({ ...args, enrolled: false }), /enroll/);
  assert.throws(() => martialExploitPlan({ ...args, selection: {} }), /not selected/);
  assert.throws(() => martialExploitPlan({ ...args, nonproficient: false }), /nonproficient/);
  assert.throws(() => martialExploitPlan({ ...args, points: 11 }), /1 through 10/);
  assert.throws(() => martialExploitPlan({ ...args, points: 9 }), /Not enough/);
});

test('fixed exploit costs do not accept arbitrary spending and no draft or unresolved grant is executable', () => {
  const args = { selection: selected, actor: martial, enrolled: true, exploitId: 'outrageous-athleticism' };
  assert.equal(martialExploitPlan(args).cost, 2);
  assert.equal(martialExploitPlan(args).requiresEffectValidation, true);
  assert.throws(() => martialExploitPlan({ ...args, points: 1 }), /fixed/);
  for (const exploitId of ['overwatch', 'no-you-dont', 'supernatural-senses', 'impossible-feat']) assert.throws(() => martialExploitPlan({ ...args, exploitId, approvedSubOption: 'approved' }), { code: 'UNSUPPORTED_ACTION' });
});

test('Short Rest duration honors only the selected rules and explicit Reborn exception', () => {
  assert.deepEqual(shortRestRequirement({}), { minutes: 60, motionless: false });
  assert.deepEqual(shortRestRequirement({ selection: selected, context: 'wilderness' }), { minutes: 480, motionless: false });
  assert.deepEqual(shortRestRequirement({ selection: selected, context: 'secure' }), { minutes: 240, motionless: false });
  assert.deepEqual(shortRestRequirement({ selection: selected, context: 'wilderness', reborn: true }), { minutes: 240, motionless: true });
  assert.deepEqual(shortRestRequirement({ selection: selected, context: 'secure_town', reborn: true }), { minutes: 120, motionless: true });
  assert.throws(() => shortRestRequirement({ selection: selected, context: 'roof' }), /Classify/);
});

test('six wilderness nights, three secure nights and a mixed sequence complete once without carrying final-night surplus', () => {
  for (const contexts of [Array(6).fill('wilderness'), Array(3).fill('secure'), ['wilderness', 'wilderness', 'secure', 'secure'], ['wilderness', 'wilderness', 'wilderness', 'wilderness', 'wilderness', 'secure']]) {
    let progress = {};
    for (let i = 0; i < contexts.length; i++) {
      const result = night(progress, i, contexts[i]); progress = result.progress;
      assert.equal(result.completedLongRest, i === contexts.length - 1);
    }
    assert.equal(progress.units, 0);
    assert.throws(() => night(progress, contexts.length - 1, 'secure'), /already been counted/);
    assert.throws(() => night(progress, 0), /already been counted/);
    assert.equal(night(progress, 100).progress.units, 1);
  }
});

test('elapsed hours and brief Short Rests never invent a qualifying overnight', () => {
  const result = advanceRestProgress({ selection: selected, progress: { units: 2 }, context: 'secure', durationMinutes: 240 });
  assert.equal(result.shortRestEligible, true); assert.equal(result.unitsEarned, 0); assert.equal(result.completedLongRest, false); assert.equal(result.progress.units, 2);
  const longElapsed = advanceRestProgress({ selection: selected, progress: {}, context: 'wilderness', durationMinutes: 10080 });
  assert.equal(longElapsed.progress.units, 0);
  assert.throws(() => night({}, 1, 'secure', { durationMinutes: 60 }), /incomplete/);
  assert.throws(() => night({}, 1, 'secure', { durationMinutes: 120, reborn: true, motionless: true }), /full overnight/);
  assert.throws(() => night({}, 1, 'secure', { overnightId: undefined }), /identity/);
});

test('wilderness interruption resets progression while ordinary travel and routine communication preserve it', () => {
  assert.equal(night({ units: 4 }, 1, 'wilderness').progress.units, 5);
  assert.equal(night({ units: 4 }, 1, 'wilderness', { routineAdministrativeCommunication: true }).progress.units, 5);
  for (const extra of [{ damage: true }, { significantAdventuringSpend: true }, { damage: true, routineAdministrativeCommunication: true }]) {
    const result = night({ units: 4 }, 1, 'wilderness', extra); assert.equal(result.reset, true); assert.equal(result.progress.units, 1);
  }
  assert.equal(night({ units: 2 }, 1, 'secure', { significantAdventuringSpend: true }).progress.units, 4);
  assert.equal(night({ units: 4 }, 1, 'secure', { overnightContinuous: false }).progress.units, 2);
});

test('interrupted rest and moving Reborn rest do not recover resources or earn units', () => {
  const args = { selection: selected, progress: { units: 2 }, context: 'wilderness', durationMinutes: 240, reborn: true };
  const moving = advanceRestProgress(args); assert.equal(moving.shortRestEligible, false); assert.equal(moving.progress.units, 2);
  assert.equal(advanceRestProgress({ ...args, motionless: true }).shortRestEligible, true);
  assert.equal(advanceRestProgress({ ...args, motionless: true, interrupted: true }).shortRestEligible, false);
  assert.throws(() => advanceRestProgress({ ...args, motionless: true, interrupted: true, qualifyingOvernight: true, overnightId: 'interrupted' }), /interrupted/);
});

test('recovery converts original species Long Rest once and preserves unrelated class pools and dawn dice metadata', () => {
  const shift = { id: 'shift', current: 0, max: 1, recovery: 'long rest', origin: { kind: 'species' } };
  const rage = { id: 'rage', current: 0, max: 4, recovery: 'long-rest', origin: { kind: 'class' } };
  const helm = { id: 'helm', current: 0, max: 3, recovery: 'dawn', originType: 'species', recharge: { count: 1, sides: 3, requiresAttunement: true } };
  const before = structuredClone([shift, rage, helm]);
  assert.equal(effectiveRecovery(shift, selected), 'short'); assert.equal(effectiveRecovery(rage, selected), 'long'); assert.equal(effectiveRecovery(helm, selected), 'long');
  assert.equal(effectiveRecovery(shift, {}), 'long'); assert.equal(effectiveRecovery(helm, {}), 'dawn');
  assert.equal(effectiveRecovery({ id: 'species-looking-name', recovery: 'long' }, selected), 'long');
  assert.equal(effectiveRecovery({ recovery: 'short rest', originalRecovery: 'long rest', sourceType: 'species' }, {}), 'long');
  assert.equal(effectiveRecovery({ recovery: 'daily' }, selected), null);
  assert.equal(effectiveRecovery({ recovery: 'Short / Long Rest' }, selected), 'short');
  assert.equal(effectiveRecovery({ recovery: 'Once per Short Rest or Long Rest' }, selected), 'short');
  assert.equal(effectiveRecovery({ recovery: 'Long Rest only' }, selected), 'long');
  assert.deepEqual([shift, rage, helm], before);
});

test('personal revival rolls use ties, escalating DC and permanent Wish gate without automatic HP or events', () => {
  assert.deepEqual(revivalOutcome({ selection: selected, eligible: true, die: 10 }), { success: true, dc: 10, die: 10, nextDC: 12, requiresWish: false });
  assert.deepEqual(revivalOutcome({ selection: selected, eligible: true, dc: 12, die: 11 }), { success: false, dc: 12, die: 11, nextDC: 12, requiresWish: true });
  assert.equal(revivalOutcome({ selection: selected, eligible: true, dc: 22, die: 20 }).success, false);
  assert.throws(() => revivalOutcome({ selection: selected, die: 20 }), /eligible/);
  assert.throws(() => revivalOutcome({ selection: selected, eligible: true, die: 20, requiresWish: true }), /Wish/);
  assert.throws(() => revivalOutcome({ selection: selected, eligible: true, die: 21 }), /d20/);
  assert.throws(() => revivalOutcome({ selection: selected, eligible: true, die: 10, dc: 11 }), /personal/);
  assert.throws(() => revivalOutcome({ eligible: true, die: 20 }), /not selected/);
});
