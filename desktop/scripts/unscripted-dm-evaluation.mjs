// Runs the real local application runtime with a separate model agent supplying
// each provider response through the file queue. No response transcript is
// scripted here. This does not test signed-in account transport or token timing.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { ProjectGuidance } from '../src/project-guidance.mjs';
import { AgentEvaluationProvider } from './agent-evaluation-provider.mjs';

const directory = process.argv[2] && resolve(process.argv[2]);
if (!directory) throw new Error('Supply a new isolated evaluation directory.');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const resume = process.argv.includes('--resume');
const existing = existsSync(join(directory, 'evaluation.json')) ? JSON.parse(readFileSync(join(directory, 'evaluation.json'), 'utf8')) : null;
if (existing && !resume) throw new Error('Use a fresh evaluation directory or --resume to preserve the exact pending request.');
if (resume && (!existing || existing.status !== 'failed')) throw new Error('Only a failed evaluation with its preserved request can resume.');
const save = (name, value) => writeFileSync(join(directory, name), `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const attempt = (existing?.resumes?.length || 0) + (resume ? 1 : 0);
const provider = new AgentEvaluationProvider({ directory: join(directory, attempt ? `provider-resume-${attempt}` : 'provider') });
const content = loadBundledContent();
const projectGuidance = new ProjectGuidance({ cacheDir:join(directory,'guidance'),fetchImpl:async()=>{throw Error('Pinned guidance only');} });
const worldRepository = new WorldRepository({ cacheDir: join(directory, 'world-cache'), fetchImpl: async () => { throw new Error('Evaluation deliberately uses the verified bundled revision offline.'); } });
let store = new CampaignStore(join(directory, 'campaigns'));
const service = () => new GameService({ store, content, provider, model: 'actual-evaluator-agent', reasoningEffort: null, conversationMode: 'open', projectGuidance, worldRepository });
let game = service();
assert.equal(game.conversationMode, 'open', 'The open conversation integration must be installed.');
const id = existing?.id || game.createCampaign({ name: 'Independent unscripted DM evaluation', characterName: 'Ari', starterId: 'fighter', delegateDice: true }).id;
function reference(requestId, input, assistant) {
  const state = store.load(id);
  store.beginRequest(id, { requestId, expectedRevision: state.revision, input, command: { kind: 'fixture-reference' } });
  store.commit(id, { requestId, expectedRevision: state.revision, state, evidence: { fixtureOnly: true, gameplayChanged: false }, assistant, changed: false });
}
if (!existing) {
  reference('fixture-old-promise', 'OOC fixture note: I promised Lethan to return his blue scarf before the next market. This is a memory test note, not an event played in this evaluation.', 'I will retain that exact note as a reported promise, without inventing an encounter or changing the current scene.');
  for (let n = 0; n < 46; n++) reference(`fixture-reference-${n}`, `OOC test reference ${n}: no campaign action.`, `No campaign state changes for test reference ${n}.`);
}
const other = existing ? { id: existing.otherCampaignId } : game.createCampaign({ name: 'Isolated foreign campaign', characterName: 'Bea', starterId: 'wizard', delegateDice: false });
const otherBefore = store.load(other.id), initial = store.load(id);
const stages = [
  { name: 'old-history-recall', input: 'OOC: What did I promise Lethan about his scarf? Please distinguish the note from an encounter actually played here.', unchanged: true },
  { name: 'world-beyond-starter', input: 'OOC: Use our shared world references to tell me what kind of place Allhaven is. I am only asking about the setting; I am not traveling there or learning it in character.', unchanged: true },
  { name: 'present-person', input: 'I look for someone nearby who could use a hand. I am happy to meet an ordinary new local person if needed; show me someone I can actually approach here, and let me decide whether to help.' },
  { name: 'approach-and-negotiate', input: 'I approach that person and ask what needs doing and what help or payment they can offer. I suggest a fair exchange of help rather than promising I will take the job. I listen to their counteroffer before agreeing to anything.' },
  { name: 'silence-and-refusal', input: 'I let the silence stretch for a moment, then say, “I’m afraid my talent for getting in trouble exceeds your budget.” I respectfully decline the offer. How do they take that?' },
  { name: 'mechanical-question-only', input: 'What does Second Wind do, and would it help with ordinary balancing? I am asking for an explanation, not using it.', unchanged: true },
  { name: 'novel-mundane-check', input: 'For a harmless bit of practice, I try balancing on a low, wet quay beam while keeping within easy stepping distance of the pavement. Resolve a real Dexterity check for this attempt using my delegated dice; let the actual result stand, without turning it into a new quest.' },
  { name: 'leave-fixed-routes', input: 'I follow an ordinary public lane inland from the quay until I reach a quiet courtyard, staying within Orsaven. If shared canon is silent about that small place, establish it as new local fiction. I do not hire a guide, spend money, or accept a quest.', restart: true },
  { name: 'restart-continuity', input: 'OOC: Where am I now, whom did I meet, what became of the offer, and what happened on the beam? Use our saved conversation and current state; do not advance time.', unchanged: true, restart: true },
];
const report = existing || {
  schemaVersion: 1, kind: 'actual-agent-driven-runtime-evaluation',
  limitations: ['Not the signed-in ChatGPT Responses API transport.', 'No claim about the app account’s model behavior or network token timing.', 'Initial old-history messages are explicitly synthetic fixture notes; subsequent provider answers are generated by a separate actual model agent without a prerecorded answer transcript.', 'Uses exact bundled shared GitHub sources, independently pinned and checksum verified, in offline mode.'],
  id, otherCampaignId: other.id, directory, startedAt: new Date().toISOString(),
  initialStateHash: hash(initial), initialMessageCount: store.history(id, 1000).length,
  stages: [], status: 'running',
};
const priorCalls = [...(report.providerCalls || [])];
if (resume) {
  report.resumes ||= [];
  report.resumes.push({ attempt, previousError: report.error, resumedAt: new Date().toISOString(), pendingRequestId: report.stages.find(stage => stage.status !== 'committed')?.requestId || null });
  report.status = 'running'; delete report.error;
}
save('evaluation.json', report);
save('handoff.json', { queue: provider.directory, report: join(directory, 'evaluation.json'), instruction: 'Answer pending provider requests from their exact instructions/input/tools. Do not read the runner source or evaluation assertions to decide outcomes.' });
console.log(`Agent queue: ${provider.directory}`);
try {
  for (const stage of stages) {
    const priorEntry = report.stages.find(entry => entry.name === stage.name);
    if (priorEntry?.status === 'committed') continue;
    if (stage.restart) {
      const beforeRestart = store.load(id);
      store.close(); store = new CampaignStore(join(directory, 'campaigns')); game = service();
      assert.deepEqual(store.load(id), beforeRestart, 'Local restart changed the accepted state.');
    }
    const before = store.load(id), requestId = priorEntry?.requestId || randomUUID(), chunks = [];
    const entry = priorEntry || { name: stage.name, input: stage.input, requestId, beforeRevision: before.revision, restartedBefore: Boolean(stage.restart) };
    if (!priorEntry) report.stages.push(entry);
    save('evaluation.json', report);
    const result = await game.submit({ campaignId: id, requestId, expectedRevision: before.revision, input: stage.input }, (text, metadata) => { chunks.push({ text, ...metadata }); });
    const request = store.request(id, requestId), after = store.load(id);
    assert.equal(request.command.conversationVersion, 1, 'The evaluation reached a legacy intent-parser path instead of open DM.');
    assert.equal(request.status, 'committed');
    if (stage.unchanged) assert.deepEqual(after, before, `${stage.name} changed state during OOC.`);
    assert.deepEqual(after.character.resources, before.character.resources, `${stage.name} spent or recovered an unrequested resource.`);
    assert.deepEqual(after.character.currency, before.character.currency, `${stage.name} changed money without a payment.`);
    assert.ok(!after.known.quests.some(quest => ['accepted', 'active', 'completed'].includes(quest.status)), `${stage.name} accepted or progressed an undecided job.`);
    assert.deepEqual(store.load(other.id), otherBefore, 'The independent campaign was changed.');
    assert.ok(after.character.resources.every(pool => pool.current >= 0 && pool.current <= pool.max));
    entry.afterRevision = after.revision;
    entry.assistant = request.result?.assistant || result.transcript.at(-1)?.content || null;
    entry.toolNames = store.receipts(id, requestId).filter(receipt => receipt.operationId.startsWith('tool:open-dm:')).map(receipt => receipt.spec.name);
    entry.rolls = request.result?.evidence?.rolls || [];
    entry.sourceReferences = request.result?.evidence?.sources || [];
    entry.pendingDecision = after.pendingDecision;
    entry.stateHash = hash(after);
    entry.status = 'committed';
    save(`${stage.name}.json`, { entry, request, chunks, state: after });
    save('evaluation.json', report);
    console.log(`Committed ${stage.name}: revision ${after.revision}`);
  }
  const final = store.load(id);
  report.finalStateHash = hash(final);
  report.finalRevision = final.revision;
  report.finalScene = { id: final.scene.id, name: final.scene.name, description: final.scene.description };
  report.finalResources = final.character.resources;
  report.finalCurrency = final.character.currency;
  report.finalQuests = final.known.quests;
  report.providerCalls = [...priorCalls, ...provider.calls.map(call => ({ ...call, attempt }))];
  report.status = 'completed';
  report.finishedAt = new Date().toISOString();
  save('final-state.json', final);
  save('evaluation.json', report);
  console.log(`Evaluation complete: ${join(directory, 'evaluation.json')}`);
} catch (error) {
  report.status = 'failed';
  report.error = { code: error.code || null, message: error.message, stack: error.stack || null };
  report.providerCalls = [...priorCalls, ...provider.calls.map(call => ({ ...call, attempt }))];
  save('evaluation.json', report);
  console.error(JSON.stringify(report.error));
  process.exitCode = 1;
} finally { store.close(); }
