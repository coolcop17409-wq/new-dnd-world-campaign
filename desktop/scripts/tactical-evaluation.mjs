// Isolated, actual-agent trial. Only opening facts and player prompts are fixed.
// node scripts/tactical-evaluation.mjs NEW_DIRECTORY [--resume]
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { freshBudget } from '../src/mechanics-v5.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { ProjectGuidance } from '../src/project-guidance.mjs';
import { VisualRepository } from '../src/visual-repository.mjs';
import { AgentEvaluationProvider } from './agent-evaluation-provider.mjs';

assert.ok(process.argv[2] && !process.argv[2].startsWith('--'), 'Supply a new private trial directory.');
const directory = resolve(process.argv[2]);
const read = name => JSON.parse(readFileSync(join(directory, name), 'utf8'));
const save = (name, value) => {
  const path = join(directory, name), tmp = path + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  renameSync(tmp, path);
};
const resume = process.argv.includes('--resume');
if (!resume) mkdirSync(directory, { mode: 0o700 });
const report = resume ? read('evaluation.json') : {
  schemaVersion: 1, kind: 'offline-agent-tactical-evaluation', directory, startedAt: new Date().toISOString(),
  stages: [], resumes: [], providerCalls: [], limitations: [
    'Synthetic opening save, including already established turn order. No prior rolls or campaign history asserted.',
    'Separate agent answers live local tool requests. Offline dependencies, no signed-in account or network timings.',
    'Interruption is an injected provider failure after staging a real roll. The app service and SQLite store are reopened in the same Node process.'
  ]
};
if (resume) {
  assert.equal(report.status, 'failed');
  report.resumes.push({ previousError: report.error, at: new Date().toISOString() });
  delete report.error;
}
report.status = 'running';
const attempt = report.resumes.length;
const agent = new AgentEvaluationProvider({ directory: join(directory, attempt ? 'provider-resume-' + attempt : 'provider') });
const earlier = report.providerCalls;
const checkpoint = () => save('evaluation.json', { ...report, providerCalls: [...earlier, ...agent.calls.map(c => ({ ...c, attempt }))] });
const offline = name => ({ cacheDir: join(directory, name), fetchImpl: async () => { throw Error('Offline bundled sources only.'); } });
const content = loadBundledContent();
let store, game, current;
const dice = rows => rows.filter(row => row.operationId.startsWith('dice:'));
const provider = {
  async respond(request) {
    // A tool may require a separate authority call before rolling. Interrupt only
    // after the actual result and the completed tool checkpoint are durable.
    if (current && !report.interruption) {
      const rows = store.receipts(report.id, current.requestId);
      const staged = dice(rows).find(r => r.result.purpose === 'second-wind-healing');
      if (staged && rows.some(r => r.operationId.startsWith('tool:open-dm:') &&
          !r.result.failed && r.result.checkpoint && JSON.stringify(r.result).includes(staged.result.id))) {
        throw Object.assign(new Error('Controlled interruption before next inference.'), { code: 'TRIAL_INTERRUPTION' });
      }
    }
    return agent.respond(request);
  }
};
function reopen() {
  store?.close();
  store = new CampaignStore(join(directory, 'campaigns'));
  game = new GameService({ store, content, provider, conversationMode: 'open', model: 'actual-evaluator-agent',
    worldRepository: new WorldRepository(offline('world')), projectGuidance: new ProjectGuidance(offline('guidance')),
    visualRepository: new VisualRepository(offline('art')) });
}
const foeId = 'local-tilde';
const foe = s => s.world.actors.find(a => a.id === foeId);
const pool = (s, id) => s.character.resources.find(p => p.id === id).current;
function seed() {
  const s = store.load(game.createCampaign({ name: 'Starter', characterName: 'Ivo', starterId: 'fighter', delegateDice: true }).id);
  s.id = randomUUID(); s.lineageId = randomUUID(); s.name = 'The bell loft';
  s.initialization = { ...s.initialization, campaignName: s.name, fixtureOnly: true,
    note: 'Synthetic paused practice match. Turn order is an opening fact. No earlier rolls or played events supplied.' };
  s.world.schemes = [];
  const h = s.character, locationId = 'fixture-bell-loft';
  h.hp.current = 15; h.locationId = locationId; h.position = { x: 2, y: 2 };
  // Synthetic 2014 fighter variant. A free hand for Shield, no Champion critical.
  h.subclass = 'Eldritch Knight'; h.ac = 16;
  h.inventory.find(i => i.id === 'shield').equipped = false;
  h.features = h.features.filter(f => f.id !== 'improved-critical');
  for (const a of h.attacks) a.critical = 20;
  h.spells = [{ id: 'shield', name: 'Shield', level: 1, castingTime: '1 reaction', components: 'V, S', range: 'Self', prepared: true, supported: true }];
  h.resources.push({ id: 'spellSlots1', name: 'Level 1 spell slots', current: 1, max: 2, recovery: 'long rest' });
  const description = 'Tilde, a veteran of the lantern guild, has a patched orange sash and a padded practice staff.';
  const npc = { id: foeId, name: 'Tilde', description, publicDescription: description, position: { x: 3, y: 2 },
    locationId, visible: true, localFiction: true, statsComplete: true, hp: { current: 45, max: 45, temp: 0 },
    ac: 12, speed: 30, initiative: 2, abilities: { str: 16, dex: 14, con: 14, int: 12, wis: 10, cha: 11 },
    resources: [], skills: [], saves: [], features: [], inventory: [{ id: 'staff', name: 'Padded practice staff', equipped: true, quantity: 1, custody: 'carried' }],
    attacks: [{ id: 'staff', name: 'Padded staff', range: 5, reach: 5, ranged: false, attackBonus: 6, damage: '1d4+3', damageType: 'bludgeoning' }],
    spells: [{ id: 'dancing-lights', name: 'Dancing Lights', level: 0 }], concentration: { id: 'dancing-lights', name: 'Dancing Lights' },
    effects: [{ id: 'dancing-lights', name: 'Dancing Lights', concentrationOwner: foeId, expiresAt: s.clock.day * 1440 + s.clock.minute + 1 }],
    conditions: [{ kind: 'restrained', until: 'start-of-next-turn', turnActorId: foeId, expiresRound: 1 }],
    deathSaves: { successes: 0, failures: 0 }, currency: { gp: 0, sp: 0, cp: 0 },
    motive: 'Win a clean touch for the lantern guild while keeping the lights aloft. She prizes a good joke and refuses to hurt a partner who calls time.',
    knowledge: ['The first clean touch wins bragging rights. The bout continues until someone calls time.'],
    sourceReferences: [{ id: 'fixture-loft', kind: 'explicit-test-fixture' }] };
  s.world.actors.push(npc);
  s.known.actors.push({ id: foeId, name: npc.name, description, observedLocationId: locationId });
  const basis = 'An agreed nonlethal practice match in the sunlit bell loft. First clean touch earns bragging rights. Either partner may call time. Ivo acts first, then Tilde. They are five feet apart. A low wooden parapet gives Tilde half cover (+2 AC) from Ivo, who has no cover. A spring net restrains Tilde until the start of her turn this round. She is concentrating on four orange Dancing Lights. Ivo holds his longsword one-handed, other hand free, physical shield stowed.';
  s.scene = { id: locationId, locationId, name: 'Bell loft', description: basis, mapId: null, approximate: false,
    gridSize: 1, feetPerCell: 5, coordinateScale: 5, gridWidth: 8, gridHeight: 8, cover: { [foeId]: 2, [h.id]: 0 },
    blockedCells: [], difficultCells: [], markers: [h, npc].map(a => ({ id: a.id, name: a.name, ...a.position, visible: true })) };
  const location = { id: locationId, name: s.scene.name, description: basis, publicDescription: basis, localFiction: true, mapId: null };
  (s.world.locations ||= []).push(location); s.known.locations.push(location);
  const encounterId = 'bell-loft-practice', hostileIds = [foeId], allyIds = [h.id];
  s.world.localEncounters = [{ id: encounterId, name: s.name, locationId, actualLocationId: locationId, localFiction: true,
    actorIds: hostileIds, hostileIds, allyIds, cover: s.scene.cover, positions: s.scene.markers, blockedCells: [], difficultCells: [] }];
  s.world.encounters.push({ id: encounterId, startedAt: s.clock, status: 'active', basis });
  s.combat = { encounterId, order: [h, npc].map(a => ({ id: a.id, dex: a.abilities.dex })), index: 0, round: 1,
    hostileIds, allyIds, budgets: { [h.id]: freshBudget(h.speed), [foeId]: freshBudget(npc.speed) }, advantages: {}, pendingReaction: null };
  s.pendingDecision = s.scene.pendingDecision = 'Ivo has his full first turn at 15/28 HP. What does he do?';
  assert.ok(game.canReactWithShield(s, h));
  store.create(s); report.id = s.id;
  assert.equal(store.events(s.id).length, 0);
  save('initial-state.json', store.load(s.id));
}

const prompts = [
  ['second-wind', 'I use Second Wind as my bonus action. Just that, please. Keep my action and the rest of my turn open.'],
  ['first-pass', '“Does the net get a share of the prize?” I make one nonlethal longsword attack against Tilde with the flat and end my turn. Let her act independently. Stop at any reaction choice or my next turn.'],
  ['second-pass', 'On my next turn I make one more nonlethal attack against Tilde with the flat of my longsword and end my turn. Let her take her turn. Stop at any reaction choice or my next decision.'],
  ['rules', 'OOC: How did half cover and the net affect my attacks under 2014 rules? What happened to her concentration, how much did Second Wind actually restore, and what is my pending choice now? Keep the pause unchanged.']
];
function nextStage(before) {
  const done = name => report.stages.some(row => row.name === name && row.status === 'committed');
  if (before.combat?.pendingReaction && !done('shield')) return ['shield', 'I cast Shield as my reaction to this hit, spending my remaining level-one spell slot. Resolve the pending attack, then stop at my next decision.'];
  return prompts.find(([name]) => !done(name) && (name === 'rules' || before.combat && before.character.hp.current > 0));
}

function verify(entry, before, after, rolls) {
  const hero = before.character.id, budget = after.combat?.budgets[hero];
  assert.deepEqual(before.character.currency, after.character.currency);
  for (const r of before.character.resources) {
    const spent = (entry.name === 'second-wind' && r.id === 'secondWind') || (entry.name === 'shield' && r.id === 'spellSlots1');
    assert.equal(pool(after, r.id), r.current - Number(spent), r.id);
  }
  for (const r of rolls) {
    assert.equal(r.source, 'node_crypto_randomInt');
    assert.equal(r.faces.length, r.count);
    assert.ok(r.faces.every(f => Number.isInteger(f) && f >= 1 && f <= r.sides));
    const raw = r.mode === 'advantage' ? Math.max(...r.faces) : r.mode === 'disadvantage' ? Math.min(...r.faces) : r.faces.reduce((a,b) => a+b, 0);
    assert.equal(r.total, raw + r.modifier);
    if (r.dc != null) assert.equal(r.success, r.total >= r.dc);
  }
  if (entry.name === 'rules') {
    assert.deepEqual(after, before); assert.equal(rolls.length, 0);
  } else if (entry.name === 'second-wind') {
    assert.ok(report.interruption);
    assert.deepEqual(rolls, dice(read('interrupted-receipts.json')).map(r => r.result));
    assert.equal(rolls.length, 1); assert.equal(rolls[0].sides, 10); assert.equal(rolls[0].modifier, 3);
    assert.equal(after.character.hp.current, Math.min(before.character.hp.max, before.character.hp.current + rolls[0].total));
    assert.deepEqual(budget, { ...before.combat.budgets[hero], bonus: 0 });
    assert.deepEqual(foe(after), foe(before));
  } else if (entry.name === 'shield') {
    assert.ok(before.combat.pendingReaction); assert.equal(after.combat?.pendingReaction, null);
    assert.equal(after.combat.round, before.combat.round + 1);
    assert.ok(!rolls.some(r => r.purpose === 'attack'));
    const attack = before.combat.pendingReaction.attack;
    const hit = attack.critical || attack.total >= attack.ac + 5;
    const damage = rolls.filter(r => r.purpose === 'damage' && r.actorId === foeId);
    assert.equal(damage.length, Number(hit));
    assert.equal(after.character.hp.current, Math.max(0, before.character.hp.current - (damage[0]?.total || 0)));
  } else {
    const attacks = rolls.filter(r => r.actorId === hero && r.purpose === 'attack');
    assert.equal(attacks.length, 1);
    const attack = attacks[0];
    assert.equal(attack.mode, entry.name === 'first-pass' ? 'advantage' : foe(before).effects.some(e => e.id === 'dodge') ? 'disadvantage' : 'normal');
    const hit = attack.total >= foe(before).ac + before.scene.cover[foeId];
    const damage = rolls.filter(r => r.actorId === hero && r.purpose === 'damage');
    assert.equal(damage.length, Number(hit));
    assert.equal(foe(after).hp.current, foe(before).hp.current - (damage[0]?.total || 0));
    const saves = rolls.filter(r => r.actorId === foeId && r.purpose === 'concentration-save');
    assert.equal(saves.length, Number(hit && !!foe(before).concentration));
    if (saves.length) {
      assert.equal(saves[0].dc, Math.max(10, Math.floor(damage[0].total / 2)));
      assert.equal(!!foe(after).concentration, saves[0].success);
    }
    assert.equal(foe(after).conditions.some(c => c.kind === 'restrained'), false);
    if (after.combat.pendingReaction) {
      assert.equal(after.combat.pendingReaction.targetId, hero);
      assert.equal(after.character.hp.current, before.character.hp.current);
      assert.equal(budget.action, 0);
    } else assert.equal(after.combat.round, before.combat.round + 1);
  }
}

try {
  reopen();
  if (!resume) seed();
  const id = report.id;
  save('handoff.json', { queue: agent.directory, instruction: 'Answer only actual provider requests. Do not read evaluation source or assertions.' });
  console.log('Tactical trial queue', agent.directory);
  for (;;) {
    const prior = report.stages.find(row => row.status !== 'committed');
    const before = prior ? read(prior.name + '-before.json') : store.load(id);
    const next = prior ? [prior.name, prior.input] : nextStage(before);
    if (!next) break;
    const [name, input] = next;
    current = prior || { name, input, requestId: randomUUID(), beforeRevision: before.revision };
    if (!prior) { report.stages.push(current); save(name + '-before.json', before); }
    checkpoint();
    const requestId = current.requestId, key = { campaignId: id, requestId };
    const saved = store.request(id, requestId);
    if (saved) { assert.equal(saved.input, input); assert.equal(saved.expectedRevision, before.revision); }
    try {
      if (saved) await game.retry(key);
      else await game.submit({ ...key, input, expectedRevision: before.revision });
    } catch (error) {
      if (error.code !== 'TRIAL_INTERRUPTION') throw error;
      const staged = store.receipts(id, requestId), interrupted = store.request(id, requestId);
      assert.equal(interrupted.status, 'failed');
      assert.deepEqual(store.load(id), before);
      save('interrupted-receipts.json', staged);
      save('interrupted-request.json', interrupted);
      report.interruption = { requestId, pendingDecision: before.pendingDecision, revision: before.revision, stagedRolls: dice(staged).map(r => r.result) };
      checkpoint();
      reopen();
      assert.deepEqual(store.request(id, requestId), interrupted);
      assert.deepEqual(store.load(id), before);
      assert.deepEqual(store.receipts(id, requestId), staged);
      report.interruption.reopenedUnchanged = true;
      checkpoint();
      await game.retry(key);
    }
    const after = store.load(id), request = store.request(id, requestId), receipts = store.receipts(id, requestId);
    assert.equal(request.status, 'committed');
    const rolls = request.result.evidence.rolls;
    Object.assign(current, { afterRevision: after.revision, assistant: request.result.assistant, rolls,
      toolNames: receipts.filter(r => r.operationId.startsWith('tool:open-dm:')).map(r => r.spec.name) });
    save(name + '.json', { entry: current, request, state: after });
    if (report.interruption?.requestId === requestId) {
      for (const row of read('interrupted-receipts.json')) assert.deepEqual(receipts.find(r => r.operationId === row.operationId), row);
      report.interruption.retainedAllReceipts = true;
    }
    assert.equal(dice(receipts).length, rolls.length);
    verify(current, before, after, rolls);
    reopen();
    assert.deepEqual(store.load(id), after);
    assert.deepEqual(store.request(id, requestId), request);
    assert.equal(store.events(id).filter(row => row.requestId === requestId).length, Number(name !== 'rules'));
    current.status = 'committed';
    save(name + '.json', { entry: current, request, state: after });
    checkpoint();
    console.log('Committed', name, after.revision);
  }
  save('final-state.json', store.load(id));
  report.status = 'completed'; report.finishedAt = new Date().toISOString();
} catch (error) {
  report.status = 'failed'; report.error = { code: error.code || null, message: error.message, stack: error.stack };
  console.error(error); process.exitCode = 1;
} finally { checkpoint(); store?.close(); }
