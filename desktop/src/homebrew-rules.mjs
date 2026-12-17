import {mechanicsFor} from './mechanics-v5.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Pure rule plans. This module never draws dice, writes a save, grants a
// resource, advances time, or decides that an overnight/attempt really occurred.
export const HOME_BREW_VERSION = 1;
const KEYS = ['martialPoints', 'weightedRests', 'revival', 'dawnToLongRest', 'speciesLongToShortRest'];
const REST_KEYS = ['weightedRests', 'dawnToLongRest', 'speciesLongToShortRest'];

const integer = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const need = (condition, message, code = 'INVALID_HOMEBREW') => {
  if (!condition) throw Object.assign(new Error(message), { code });
};
const freeze = value => {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export const HOME_BREW_DEFINITIONS = freeze([
  { id: 'martialPoints', label: 'Martial Points', description: 'Explicitly enrolled actors gain a pool equal to their combined Barbarian, Fighter, Monk and Rogue levels. Points recover on a completed Short or Long Rest. Unfinished exploits remain unavailable.' },
  { id: 'restRecovery', label: 'Rest & Recovery', description: 'One combined rule: campaign weighted rests, dawn recharge on Long Rest, and species Long Rest features on Short Rest. Short Rest: 8 hours in wilderness or 4 hours in a verified secure location; the explicit Reborn exception halves these times while motionless. Long Rest: 6 weighted overnight units (wilderness 1, secure 2). Preserve actual recharge dice, caps, attunement and separate shared item pools. Class resources keep their own recovery. Selecting this rule never refills anything.' },
  { id: 'revival', label: 'Campaign revival rules', description: 'An eligible recipient rolls an unmodified d20 against their personal DC, initially 10. Ties succeed. Every success raises their future DC by 2; failure requires Wish. Spell eligibility, timing, cost and returned HP still need a supported ruling.' },
]);

export function normalizeHomebrew(input = {}) {
  if (typeof input === 'string') input = { preset: input };
  need(input && typeof input === 'object' && !Array.isArray(input), 'Choose a valid homebrew selection.');
  need(input.schemaVersion === undefined || input.schemaVersion === HOME_BREW_VERSION, 'Unsupported homebrew selection version.');
  need(input.preset === undefined || ['standard-2014', 'campaign-homebrew', 'custom'].includes(input.preset), 'Unknown homebrew preset.');
  need(input.restRecovery === undefined || typeof input.restRecovery === 'boolean', 'Homebrew Rest & Recovery must be enabled or disabled explicitly.');
  const defaults = input.preset === 'campaign-homebrew';
  const flags = Object.fromEntries(KEYS.map(key => {
    need(input[key] === undefined || typeof input[key] === 'boolean', `Homebrew ${key} must be enabled or disabled explicitly.`);
    return [key, input[key] ?? defaults];
  }));
  // Latest owner ruling binds these mechanics into one control. An explicit
  // group choice wins over old expanded flags, so switching the group off
  // works on a previously normalized selection. Legacy partial selections are
  // upgraded prospectively to the whole group, without touching any counters.
  const restRecovery = input.restRecovery ?? REST_KEYS.some(key => flags[key]);
  for (const key of REST_KEYS) flags[key] = restRecovery;
  return { schemaVersion: HOME_BREW_VERSION, preset: KEYS.every(k => flags[k]) ? 'campaign-homebrew' : KEYS.every(k => !flags[k]) ? 'standard-2014' : 'custom', restRecovery, ...flags };
}

export const normalizeHomebrewSelection = normalizeHomebrew;

function readJSON(directory, name) {
  const path = resolve(directory, name), info = lstatSync(path);
  need(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= 1024 * 1024, 'Invalid homebrew rules file.', 'HOMEBREW_CONTENT_INVALID');
  const bytes = readFileSync(path);
  let data;
  try { data = JSON.parse(bytes.toString('utf8')); } catch { need(false, 'Homebrew rules are not valid JSON.', 'HOMEBREW_CONTENT_INVALID'); }
  const visit = (value, depth = 0) => {
    need(depth < 40, 'Homebrew rules nesting exceeds its limit.', 'HOMEBREW_CONTENT_INVALID');
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      need(!['__proto__', 'prototype', 'constructor'].includes(key), 'Unsafe homebrew rules property.', 'HOMEBREW_CONTENT_INVALID');
      visit(child, depth + 1);
    }
  };
  visit(data);
  return { bytes, data };
}

export function loadHomebrewRules(directory = resolve(dirname(fileURLToPath(import.meta.url)), '../content')) {
  let cursor = resolve(directory);
  while (true) {
    need(!lstatSync(cursor).isSymbolicLink(), 'Homebrew rules directory cannot be a symbolic link.', 'HOMEBREW_CONTENT_INVALID');
    const parent = dirname(cursor); if (parent === cursor) break; cursor = parent;
  }
  const { bytes: manifestBytes, data: manifest } = readJSON(directory, 'homebrew-rules.manifest.json');
  need(manifest.schemaVersion === 1 && manifest.edition === '2014' && manifest.file === 'homebrew-rules.json' && /^[a-f0-9]{64}$/.test(manifest.sha256), 'Unsupported homebrew rules manifest.', 'HOMEBREW_CONTENT_INVALID');
  const { bytes, data } = readJSON(directory, manifest.file);
  need(manifest.bytes === bytes.length && manifest.sha256 === sha256(bytes), 'Homebrew rules integrity check failed.', 'HOMEBREW_CONTENT_INVALID');
  need(data.schemaVersion === 1 && data.edition === '2014' && data.id === manifest.id && data.version === manifest.version && Array.isArray(data.sources) && data.sources.length > 0, 'Invalid homebrew rules identity or provenance.', 'HOMEBREW_CONTENT_INVALID');
  need(data.sources.every(s => typeof s.path === 'string' && /^[a-f0-9]{64}$/.test(s.sha256)) && Array.isArray(data.exploits) && new Set(data.exploits.map(e => e.id)).size === data.exploits.length, 'Invalid homebrew source pins or exploit identities.', 'HOMEBREW_CONTENT_INVALID');
  for (const id of ['weighted-resting', 'martial-points', 'revival', 'item-recharge']) need(data.modules?.[id]?.id === id && data.modules[id].schema_version === 1, `Missing homebrew module ${id}.`, 'HOMEBREW_CONTENT_INVALID');
  return { ...data, sha256: manifest.sha256, manifestSha256: sha256(manifestBytes) };
}

export const HOME_BREW_RULESET = freeze(loadHomebrewRules());

export function homebrewRulePin(selection = {}) {
  return { id: HOME_BREW_RULESET.id, version: HOME_BREW_RULESET.version, sha256: HOME_BREW_RULESET.sha256, manifestSha256: HOME_BREW_RULESET.manifestSha256, selection: normalizeHomebrew(selection) };
}

/** Administrative selection only. Enrollment, counters, history and the clock
 * retain their exact accepted values; the caller owns the configuration receipt. */
export function applyHomebrewSelection(state, selection = {}) {
  need(state && typeof state === 'object' && !Array.isArray(state), 'An existing campaign state is required.');
  const next = structuredClone(state), normalized = normalizeHomebrew(selection);
  next.rules = { ...next.rules, homebrew: normalized, homebrewPin: homebrewRulePin(normalized) };
  return next;
}

export function martialPointMaximum(actor) {
  need(actor && typeof actor === 'object', 'A character is required for Martial Points.');
  let rows;
  if (actor.classLevels && typeof actor.classLevels === 'object' && !Array.isArray(actor.classLevels)) rows = Object.entries(actor.classLevels).map(([id, level]) => ({ id, level }));
  else if (Array.isArray(actor.classes)) rows = actor.classes.map(c => ({ id: c.id || c.classId || c.name, level: c.level }));
  else rows = [{ id: actor.class || '', level: actor.level ?? 0 }];
  need(rows.every(c => typeof c.id === 'string' && integer(c.level, 0, 20)), 'Martial class levels must be initialized whole numbers.');
  const normalized = rows.map(c => ({ ...c, id: c.id.toLowerCase() }));
  need(new Set(normalized.map(c => c.id)).size === normalized.length, 'Class levels cannot be counted twice.');
  need(normalized.reduce((n, c) => n + c.level, 0) <= 20, 'Class levels exceed the supported character level.');
  const {martial}=HOME_BREW_RULESET.modules['martial-points'].settings;
  const class_levels=Object.fromEntries(normalized.map(({id,level})=>[id.charAt(0).toUpperCase()+id.slice(1),level]));
  return mechanicsFor({martial},{actor:{martial_enrolled:true}}).martialMaximum({actor_id:'actor',class_levels});
}

export function martialExploitPlan({ selection = {}, actor, enrolled = false, exploitId, points, nonproficient, approvedSubOption } = {}) {
  need(normalizeHomebrew(selection).martialPoints, 'Martial Points are not selected for this campaign.');
  need(enrolled === true && martialPointMaximum(actor) > 0, 'This actor must explicitly enroll with eligible martial class levels.');
  const exploit = HOME_BREW_RULESET.exploits.find(e => e.id === exploitId);
  need(exploit, 'Choose a sourced Martial Point exploit.');
  need(exploit.status !== 'not_final', 'This exploit is unfinished and cannot be used.', 'UNSUPPORTED_ACTION');
  // No approved partial mechanics are supplied by the current catalogue.
  // Arbitrary user/provider strings must not become executable grants.
  need(exploit.status === 'adopted', 'This exploit needs exact approved sub-option mechanics before automation.', 'UNSUPPORTED_ACTION');
  need(approvedSubOption === undefined, 'No executable sub-option is defined for this exploit.', 'UNSUPPORTED_ACTION');
  const cost = points ?? exploit.cost;
  if (exploit.variable_cost) {
    need(integer(cost, exploit.variable_cost.min, exploit.variable_cost.max), 'Figure It Out costs 1 through 10 Martial Points.');
    need(nonproficient === true, 'Figure It Out applies only to a nonproficient skill check.');
  } else need(cost === exploit.cost, 'The selected exploit has a fixed Martial Point cost.');
  const pool = actor.resources?.find(r => ['martialPoints', 'martial-points', 'mp'].includes(r.id));
  need(pool && integer(pool.current, 0, pool.max) && pool.current >= cost, 'Not enough initialized Martial Points remain.');
  return { cost, ...(exploit.variable_cost ? { bonus: cost * exploit.variable_cost.bonus_per_point } : {}), exploit: structuredClone(exploit), requiresEffectValidation: exploitId !== 'figure-it-out' };
}

function restContext(value) {
  need(['wilderness', 'secure', 'secure_town'].includes(value), 'Classify the rest as wilderness or an established secure location.');
  return value === 'wilderness' ? 'wilderness' : 'secure_town';
}

export function shortRestRequirement({ selection = {}, context, reborn = false } = {}) {
  if (!normalizeHomebrew(selection).weightedRests) return { minutes: 60, motionless: false };
  const category = restContext(context), rule = HOME_BREW_RULESET.modules['weighted-resting'].settings.rest;
  need(typeof reborn === 'boolean', 'The Reborn Short Rest exception must be explicit.');
  return { minutes: (reborn ? rule.reborn_short_minutes : rule.short_minutes)[category], motionless: reborn && rule.reborn_motionless };
}

export function advanceRestProgress({ selection = {}, progress = {}, context, overnightId, qualifyingOvernight = false, durationMinutes, reborn = false, motionless = false, interrupted = false, damage = false, significantAdventuringSpend = false, routineAdministrativeCommunication = false, overnightContinuous = true } = {}) {
  need(normalizeHomebrew(selection).weightedRests, 'Weighted rest progression is not selected.');
  const category = restContext(context), rule = HOME_BREW_RULESET.modules['weighted-resting'].settings.rest;
  need(integer(durationMinutes, 0, 10080), 'Rest duration must be explicit minutes.');
  need(progress && typeof progress === 'object' && !Array.isArray(progress) && integer(progress.units ?? 0, 0, rule.progress_limit - 1), 'Invalid weighted rest progress.');
  for (const [name, value] of Object.entries({ qualifyingOvernight, motionless, interrupted, damage, significantAdventuringSpend, routineAdministrativeCommunication, overnightContinuous })) need(typeof value === 'boolean', `${name} must be explicit true or false.`);
  const counted = [...(progress.countedOvernightIds || [])];
  need(Array.isArray(progress.countedOvernightIds ?? []) && counted.length <= 100000 && counted.every(id => typeof id === 'string' && id.length > 0 && id.length <= 200) && new Set(counted).size === counted.length, 'Invalid counted overnight evidence.');
  if (progress.lastOvernightId && !counted.includes(progress.lastOvernightId)) counted.push(progress.lastOvernightId);
  need(typeof reborn==='boolean','The Reborn Short Rest exception must be explicit.');
  const engine=mechanicsFor({rest:rule},{actor:{reborn_short_rest:reborn}});
  const shortRestEligible=engine.shortRestEligible({setting:category,reborn,actor_id:'actor',minutes:durationMinutes,motionless,qualifying:!interrupted});
  // significantAdventuringSpend excludes administrative communication by type.
  // A routine call never excuses separate combat damage/adventuring spending.
  const reset = !overnightContinuous || (category === 'wilderness' && (damage || significantAdventuringSpend));
  const units = reset ? 0 : progress.units ?? 0;
  const next = { ...structuredClone(progress), units, countedOvernightIds: counted };
  if (qualifyingOvernight) {
    need(!interrupted && shortRestEligible, 'An interrupted or incomplete rest cannot count as a qualifying overnight.');
    need(durationMinutes >= 480, 'A brief Short Rest is not a completed overnight; record the full overnight interval.');
    need(typeof overnightId === 'string' && overnightId.length > 0 && overnightId.length <= 200, 'A qualifying overnight needs an immutable period identity.');
    need(!counted.includes(overnightId), 'This overnight has already been counted.');
    counted.push(overnightId); next.lastOvernightId = overnightId;
  }
  const result=engine.restUnits({progress:units,setting:category,completed_overnight:qualifyingOvernight});
  const {complete:completedLongRest,earned:unitsEarned}=result;
  // The final overnight belongs to the completed cycle only, even at 5 + 2.
  next.units = result.progress;
  return { progress: next, completedLongRest, shortRestEligible, unitsEarned, reset, requiredUnits: rule.progress_limit };
}

function recoveryKind(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.toLowerCase().replace(/[-_]/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').replace(/^once per /, '').trim();
  if (['short', 'short rest', 'short or long', 'short or long rest', 'short rest or long rest', 'short/long rest', 'short rest/long rest'].includes(normalized)) return 'short';
  if (['long', 'long rest', 'long rest only'].includes(normalized)) return 'long';
  if (['dawn', 'at dawn', 'each dawn', 'per dawn', 'next dawn'].includes(normalized)) return 'dawn';
  return null;
}

export function effectiveRecovery(resource, selection = {}) {
  need(resource && typeof resource === 'object', 'A resource is required to determine recovery.');
  const rules = normalizeHomebrew(selection), original = recoveryKind(resource.originalRecovery ?? resource.recovery);
  // The original trigger is evaluated once. Dawn -> Long Rest does not then
  // flow through species Long Rest -> Short Rest.
  if (original === 'dawn' && rules.dawnToLongRest) return 'long';
  const origin = resource.origin?.kind ?? resource.originType ?? resource.sourceType;
  if (original === 'long' && origin === 'species' && rules.speciesLongToShortRest) return 'short';
  return original;
}

export function revivalOutcome({ selection = {}, dc = 10, die, eligible = false, requiresWish = false } = {}) {
  need(normalizeHomebrew(selection).revival, 'The campaign revival rule is not selected.');
  need(eligible === true, 'An actual eligible revival attempt and its spell conditions must be established.');
  need(requiresWish === false, 'This recipient requires Wish; another ordinary revival attempt is not permitted.');
  need(integer(dc, 10, Number.MAX_SAFE_INTEGER - 2) && (dc - 10) % 2 === 0, 'The recipient needs their initialized personal revival DC.');
  need(integer(die, 1, 20), 'Revival requires an actual unmodified d20 face.');
  const rule = HOME_BREW_RULESET.modules.revival.settings.revival;
  const result=mechanicsFor({revival:rule}).revival({personal_dc:dc,face:die});
  return {success:result.success,dc,die,nextDC:result.next_dc,requiresWish:result.wish_required};
}
