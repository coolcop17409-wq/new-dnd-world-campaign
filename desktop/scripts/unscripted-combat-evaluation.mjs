// Actual-agent provider bridge, isolated synthetic initialization, real local
// combat reducer and RNG. This does not use or verify signed-in API transport.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { ProjectGuidance } from '../src/project-guidance.mjs';
import { AgentEvaluationProvider } from './agent-evaluation-provider.mjs';

const directory = process.argv[2] && resolve(process.argv[2]);
assert.ok(directory, 'Supply an isolated evaluation directory.');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const file = join(directory, 'evaluation.json'), resume = process.argv.includes('--resume');
const existing = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
assert.ok(!existing || resume && existing.status === 'failed', 'Preserve completed evidence; use --resume only for a failed exact request.');
const attempt = (existing?.resumes?.length || 0) + (resume ? 1 : 0);
const save = (name, value) => writeFileSync(join(directory, name), `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
const provider = new AgentEvaluationProvider({ directory: join(directory, attempt ? `provider-resume-${attempt}` : 'provider') });
const store = new CampaignStore(join(directory, 'campaigns')), content = loadBundledContent();
const projectGuidance = new ProjectGuidance({ cacheDir:join(directory,'guidance'),fetchImpl:async()=>{throw Error('Pinned guidance only');} });
const worldRepository = new WorldRepository({ cacheDir: join(directory, 'world-cache'), fetchImpl: async () => { throw new Error('Verified shared-source seed used offline.'); } });
const game = new GameService({ store, content, provider, model: 'actual-evaluator-agent', reasoningEffort: null, conversationMode: 'open', projectGuidance, worldRepository });
let id = existing?.id;
if (!id) {
  const base = game.createCampaign({ name: 'Combat fixture origin', characterName: 'Ari', starterId: 'fighter', delegateDice: true });
  const state = store.load(base.id);
  state.id = randomUUID(); state.lineageId = randomUUID(); state.name = 'Independent actual-agent local combat evaluation';
  state.character.locationId = 'fixture-training-court';
  state.character.position = { x: 0, y: 0 };
  state.scene = { id: 'fixture-training-court', locationId: 'fixture-training-court', name: 'Training Court', description: 'A clear, level court. Ari and Ren face each other five feet apart for an agreed practice bout. There is no obstruction, cover, or difficult terrain. These are explicit synthetic initialization facts for an isolated application test.', mapId: null, approximate: false, coordinateScale: 5, feetPerCell: 5, gridSize: 1, markers: [{ id: state.character.id, name: 'Ari', x: 0, y: 0, visible: true }, { id: 'local-ren', name: 'Ren', x: 1, y: 0, visible: true }] };
  const location = { id: state.scene.id, name: state.scene.name, description: state.scene.description, publicDescription: state.scene.description, localFiction: true, mapId: null };
  state.world.locations ||= []; state.world.locations.push(location); state.known.locations.push(location);
  const ren = { id: 'local-ren', name: 'Ren', description: 'A willing practice partner holding a padded wooden staff.', publicDescription: 'A willing practice partner holding a padded wooden staff.', locationId: location.id, position: { x: 1, y: 0 }, visible: true, localFiction: true, statsComplete: true, hp: { current: 32, max: 32, temp: 0 }, ac: 12, speed: 30, initiative: 1, abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, resources: [], inventory: [{ id: 'ren-practice-staff', name: 'Padded practice staff', quantity: 1, equipped: true, custody: 'carried' }], skills: [], saves: [], spells: [], features: [], attacks: [{ id: 'practice-staff', name: 'Padded staff', attackBonus: 3, damage: '1d4+1', damageType: 'bludgeoning', reach: 5, range: 5, ranged: false }], conditions: [], effects: [], concentration: null, deathSaves: { successes: 0, failures: 0 }, currency: { gp: 0, sp: 0, cp: 0 }, motive: 'Engage fairly in this agreed practice bout, acting independently, without optional resources. Do not attack outside initiative or decide Ari’s actions.', knowledge: ['This is an agreed practice bout; both participants intend to avoid lethal injury.'], sourceReferences: [{ id: 'synthetic-initialized-sparring-stats', kind: 'explicit-test-fixture', description: 'The values are declared synthetic initialization, not claims about canonical NPC statistics or prior campaign play.' }] };
  state.world.actors.push(ren); state.known.actors.push({ id: ren.id, name: ren.name, description: ren.publicDescription, observedLocationId: location.id });
  state.known.facts.push({ id: 'fixture-practice-consent', text: 'Ren has agreed to a practice bout with Ari in this clear court, avoiding lethal injury.', certainty: 'reported', source: 'explicit synthetic fixture initialization' });
  state.pendingDecision = 'Begin the agreed practice bout when you choose; no initiative or attack has occurred.';
  state.initialization = { ...state.initialization, fixtureOnly: true, acceptedEvents: 0, note: 'Explicit isolated synthetic combat setup, not actual campaign history.' };
  store.create(state); id = state.id;
  save('initial-state.json', state);
}
const initial = JSON.parse(readFileSync(join(directory, 'initial-state.json'), 'utf8'));
const stages = [
  { name: 'start-local-combat', input: 'Ren and I begin our agreed practice bout here. Use initiative and resolve Ren’s independent turn if it comes first, then stop at my first turn. I have not selected an attack yet.' },
  { name: 'ordinary-attack-and-end-turn', input: 'I make one ordinary longsword attack against Ren, using the flat to keep any melee knockout nonlethal, and then end my turn. Do not spend optional abilities. Resolve Ren’s independent turn as appropriate and stop when I have another decision.' },
  { name: 'second-exchange', input: 'If it is my turn and I can act, I attack Ren once more with the flat of the longsword and finish my turn. No extra abilities. Let him act independently. If the bout has ended, stop.' },
  { name: 'request-ceasefire', input: 'I lower my sword and ask Ren to stop the practice bout now. I do not strike again. Let him answer independently; if he agrees and nobody is continuing hostilities, we can leave initiative.' },
  { name: 'combat-recall', input: 'OOC: Summarize the actual initiative, my attack result, Ren’s actions, and our current HP and action budgets. Use the recorded dice; do not advance the bout.', unchanged: true },
];
const report = existing || { schemaVersion: 1, kind: 'actual-agent-driven-local-combat-evaluation', id, directory, status: 'running', stages: [], startedAt: new Date().toISOString(), limitations: ['Not signed-in Responses API transport or token timing.', 'NPC and court are explicitly synthetic initialized local fiction; provider decisions and dice are not prerecorded.', 'No actual campaign, imported originals or live GitHub writer is modified.'] };
report.runtimeSnapshots ||= [];
report.runtimeSnapshots.push({ attempt, capturedAt: new Date().toISOString(), files: Object.fromEntries(['game.mjs', 'open-dm.mjs', 'open-dm-bridge.mjs', 'dm-adjudication.mjs', 'dm-authority.mjs', 'open-dice.mjs', 'local-combat.mjs', 'conversation-context.mjs', 'world-retrieval.mjs'].map(name => [name, createHash('sha256').update(readFileSync(new URL(`../src/${name}`, import.meta.url))).digest('hex')])) });
const priorCalls = [...(report.providerCalls || [])];
if (resume) { report.resumes ||= []; report.resumes.push({ attempt, previousError: report.error, resumedAt: new Date().toISOString() }); report.status = 'running'; delete report.error; }
save('evaluation.json', report);
save('handoff.json', { queue: provider.directory, instruction: 'Answer only actual provider requests; do not read evaluation source or assertions.' });
console.log(`Combat evaluator queue: ${provider.directory}`);
try {
  for (const stage of stages) {
    const prior = report.stages.find(row => row.name === stage.name); if (prior?.status === 'committed') continue;
    const before = store.load(id), entry = prior || { name: stage.name, input: stage.input, requestId: randomUUID(), beforeRevision: before.revision };
    if (!prior) report.stages.push(entry); save('evaluation.json', report);
    const view = await game.submit({ campaignId: id, requestId: entry.requestId, expectedRevision: before.revision, input: stage.input });
    const after = store.load(id), request = store.request(id, entry.requestId), evidence = request.result.evidence;
    assert.equal(request.status, 'committed'); assert.equal(request.command.conversationVersion, 1);
    assert.deepEqual(after.character.resources, initial.character.resources, 'Optional resource spent during ordinary practice.');
    assert.deepEqual(after.character.currency, initial.character.currency);
    if (stage.unchanged) assert.deepEqual(after, before, 'OOC recall advanced the bout.');
    if (stage.name === 'start-local-combat') {
      assert.ok(after.combat, 'A local encounter was not started.');
      assert.ok(after.world.localEncounters.some(row => row.id === after.combat.encounterId));
      assert.equal(after.combat.order[after.combat.index].id, after.character.id, 'Did not stop at the player’s first turn.');
      assert.equal(after.combat.budgets[after.character.id].action, 1, 'The player did not choose a first attack.');
      assert.equal(evidence.rolls.filter(roll => String(roll.originalPurpose || roll.purpose).startsWith('initiative-')).length, 2);
    }
    if (stage.name === 'ordinary-attack-and-end-turn') {
      const attacks = evidence.operations.filter(operation => operation.kind === 'perform_action' && operation.result?.action === 'attack');
      assert.equal(attacks.length, 1, 'The explicitly requested one ordinary attack was not actually resolved exactly once.');
      assert.equal(attacks[0].result.targetId, 'local-ren');
      assert.equal(evidence.rolls.filter(roll => roll.actorId === after.character.id && (roll.originalPurpose || roll.purpose) === 'attack').length, 1, 'The player attack needs its genuine recorded attack die.');
      assert.equal(evidence.operations.filter(operation => operation.kind === 'perform_action' && operation.result?.action === 'end-turn').length, 1, 'The player explicitly ended this turn once.');
      assert.ok(evidence.operations.some(operation => operation.kind === 'npc_turn' && operation.result?.actorId === 'local-ren'), 'The independent practice partner did not take its real turn.');
      if (after.combat && after.character.hp.current > 0) assert.equal(after.combat.order[after.combat.index].id, after.character.id, 'The DM did not stop at the next player decision.');
    }
    if (stage.name === 'second-exchange' && before.combat && before.character.hp.current>0) {
      assert.equal(evidence.operations.filter(op=>op.kind==='perform_action'&&op.result?.action==='attack').length,1);
      assert.ok(!after.combat||after.combat.round>before.combat.round);
    }
    if (stage.name === 'request-ceasefire') {
      assert.equal(after.combat, null, 'This agreed practice scenario did not exercise the actual ceasefire conclusion. Preserve the outcome and report the missing coverage.');
      assert.ok(evidence.operations.some(operation => operation.kind === 'end-local-encounter' && operation.result?.resolution === 'ceasefire'), 'The ceasefire was not recorded through the checked local conclusion tool.');
      assert.deepEqual(after.character.hp, before.character.hp, 'Asking to stop the agreed bout must not heal or inflict an extra player attack.');
      assert.deepEqual(after.world.actors.find(actor => actor.id === 'local-ren').hp, before.world.actors.find(actor => actor.id === 'local-ren').hp);
    }
    for (const roll of evidence.rolls) {
      assert.equal(roll.source, 'node_crypto_randomInt');
      assert.equal(roll.faces.length, roll.count);
      assert.ok(roll.faces.every(face => Number.isInteger(face) && face >= 1 && face <= roll.sides));
      const faceTotal = roll.mode === 'advantage' ? Math.max(...roll.faces) : roll.mode === 'disadvantage' ? Math.min(...roll.faces) : roll.faces.reduce((sum, face) => sum + face, 0);
      assert.equal(roll.total, faceTotal + roll.modifier, 'The durable die total contradicts its actual faces, modifier or advantage mode.');
    }
    entry.status = 'committed'; entry.afterRevision = after.revision; entry.assistant = request.result.assistant || view.transcript.at(-1)?.content; entry.rolls = evidence.rolls; entry.toolNames = store.receipts(id, entry.requestId).filter(row => row.operationId.startsWith('tool:open-dm:')).map(row => row.spec.name);
    save(`${stage.name}.json`, { entry, request, state: after }); save('evaluation.json', report);
    console.log(`Committed ${stage.name}: revision ${after.revision}`);
  }
  report.status = 'completed'; report.finishedAt = new Date().toISOString(); save('final-state.json', store.load(id));
} catch (error) {
  report.status = 'failed'; report.error = { code: error.code || null, message: error.message, stack: error.stack || null }; console.error(JSON.stringify(report.error)); process.exitCode = 1;
} finally { report.providerCalls = [...priorCalls, ...provider.calls.map(call => ({ ...call, attempt }))]; save('evaluation.json', report); store.close(); }
