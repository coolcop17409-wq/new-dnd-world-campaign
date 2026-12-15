import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { prepareSourceImport } from '../src/campaign-import.mjs';
import { sourceFixture } from './fixtures/source-import-fixture.mjs';

// Synthetic provider responses test integration boundaries, not model behavior.
// The separate unscripted-dm-evaluation runner tests actual model decisions.
const call = (name, args, id = randomUUID()) => ({ id, name, namespace: 'game', arguments: args });
const response = (calls = [], text = '') => ({ id: randomUUID(), text, toolCalls: calls, output: [...calls.map(c => ({ type: 'function_call', call_id: c.id, namespace: c.namespace, name: c.name, arguments: JSON.stringify(c.arguments) })), ...(text ? [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }] : [])] });
const fiction = (operationId, event) => call('record_fiction', { operationId, eventJson: JSON.stringify(event), basis: 'Explicit synthetic integration fixture circumstances.', sourceRefs: [] });
const finish = changed => call('finish_turn', { changed, pendingDecision: 'What do you do next?' });

class SyntheticProvider {
  constructor(rounds, decision = 'authorized') { this.rounds = rounds; this.decision = decision; this.calls = []; }
  async respond(request) {
    this.calls.push(request);
    if (request.tools?.length === 1 && request.tools[0].name === 'review_player_authority') {
      const input = JSON.parse(request.input[0].content).currentPlayerMessage;
      return response([call('review_player_authority', { decision: this.decision, playerQuote: input, previousQuestionQuote: null, finding: this.decision === 'authorized' ? 'The fixture explicitly authorizes this operation.' : 'The fixture asks only for an explanation.', clarification: this.decision === 'authorized' ? null : 'Do you actually want to use it?' })]);
    }
    assert.ok(!request.instructions.includes('You are the narrator'), 'An extra narrator was invoked.');
    assert.ok(!request.tools?.some(tool => tool.name === 'resolve_player_intent'), 'A semantic intent gate was invoked.');
    const next = this.rounds.shift();
    assert.ok(next, 'No synthetic response configured.');
    if (next instanceof Error) throw next;
    const result = typeof next === 'function' ? next(request) : next;
    if (result.text) request.onDelta?.(result.text);
    return result;
  }
}

function fixture(t, rounds, { decision, imported = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'independent-open-audit-'));
  const store = new CampaignStore(directory), content = loadBundledContent(), provider = new SyntheticProvider(rounds, decision);
  const worldRepository = new WorldRepository({ cacheDir: join(directory, 'world-cache'), fetchImpl: async () => { throw new Error('Offline regression fixture'); } });
  const game = new GameService({ store, content, provider, model: 'fixture-initial-model', reasoningEffort: null, conversationMode: 'open', worldRepository });
  let id;
  if (imported) { const archive = sourceFixture(); const state = prepareSourceImport(archive, { reviewedDigest: archive.manifestSha256 }); store.create(state); id = state.id; }
  else id = game.createCampaign({ name: 'Independent synthetic audit', characterName: 'Ari', starterId: 'fighter', delegateDice: true }).id;
  t.after(() => { store.close(); rmSync(directory, { recursive: true, force: true }); });
  return { directory, store, content, provider, game, worldRepository, id };
}
const submit = (game, id, input, requestId = randomUUID(), onDelta = () => {}) => game.submit({ campaignId: id, expectedRevision: game.store.load(id).revision, requestId, input }, onDelta);

test('novel raw chat reaches one direct DM without parser or narrator and displays only committed text', async t => {
  const words = 'What would happen if I tried to whistle the tune backwards while watching the rain?';
  const { game, provider, store, id } = fixture(t, [request => { assert.equal(request.input.at(-1).content, words); return response([], 'You can try; the rain offers no opinion yet.'); }]);
  const before = store.load(id), chunks = [];
  const result = await submit(game, id, words, 'raw-novel-chat', (text, metadata) => chunks.push({ text, ...metadata }));
  assert.equal(provider.calls.length, 1);
  assert.deepEqual(store.load(id), before);
  assert.equal(store.request(id, 'raw-novel-chat').command.conversationVersion, 1);
  assert.equal(result.transcript.at(-1).content, 'You can try; the rain offers no opinion yet.');
  assert.ok(chunks.slice(0,-1).every(row=>row.text===''));
  assert.match(chunks.at(-1).text,/rain/);
  assert.equal(chunks.at(-1).phase, 'saved');
});

test('general local NPC and journey are persisted beyond fixed routes without invented HP or leaked motives', async t => {
  const f = fixture(t, []), before = f.store.load(f.id), here = before.scene.locationId || before.scene.id;
  f.provider.rounds.push(response([
    fiction('new-person', { kind: 'actor', id: 'local-rope-mender', name: 'Tovin', description: 'A rope-mender with chalky hands.', locationId: here, motive: 'PRIVATE AUDIT MOTIVE', knowledge: ['PRIVATE AUDIT KNOWLEDGE'], visible: true, localFiction: true }),
    fiction('new-place', { kind: 'location', id: 'local-open-courtyard', name: 'Open Courtyard', description: 'A quiet courtyard off the quay.', parentId: here, localFiction: true }),
    fiction('see-place', { kind: 'discovery', subject: 'location', id: 'local-open-courtyard' }),
    fiction('walk-there', { kind: 'travel', fromId: here, toId: 'local-open-courtyard', minutes: 2, actorIds: [before.character.id], description: 'Walk the visible public lane to the adjacent courtyard.' }), finish(true)
  ]), response([], 'You reach the quiet courtyard. Tovin remains by the quay.'));
  const result = await submit(f.game, f.id, 'I greet the rope-mender, then walk alone to that visible courtyard.');
  const after = f.store.load(f.id), npc = after.world.actors.find(actor => actor.id === 'local-rope-mender');
  assert.equal(after.scene.id, 'local-open-courtyard');
  assert.equal(after.revision, 1);
  assert.equal(npc.hp, null);
  assert.equal(npc.statsComplete, false);
  assert.equal(npc.locationId, here);
  assert.deepEqual(after.character.resources, before.character.resources);
  assert.deepEqual(after.character.currency, before.character.currency);
  assert.ok(!JSON.stringify(result).includes('PRIVATE AUDIT'));
  assert.ok(!before.contentSnapshot.adventure.routes.some(route => route.to === 'local-open-courtyard'));
});

test('a mechanical question cannot spend even when the first DM proposes a source-backed effect', async t => {
  const f = fixture(t, [], { decision: 'declined' }), before = f.store.load(f.id), actorId = before.character.id;
  f.provider.rounds.push(response([call('apply_effects', { operationId: 'unwanted-spend', effectsJson: JSON.stringify({ actorId, budget: 'bonus', effects: [{ kind: 'resource', actorId, resourceId: 'secondWind', before: 1, delta: -1 }] }), basis: 'Proposed synthetic Second Wind spend.', sourceRefs: [`actor:${actorId}:resource:secondWind`] })]), response([], 'Second Wind restores health when you choose to use it. You have not used it.'));
  const view = await submit(f.game, f.id, 'What does Second Wind do?');
  assert.deepEqual(f.store.load(f.id), before);
  assert.equal(view.turnStatus.kind, 'unchanged', 'A corrected internal tool proposal must not label a pure explanation as an unresolved player action.');
  assert.equal(f.provider.calls.filter(request => request.tools.length === 1 && request.tools[0].name === 'review_player_authority').length, 1);
  assert.equal(f.store.events(f.id).length, 0);
});

test('retry retains original model, explicit default effort, actual dice and one accepted spend', async t => {
  const f = fixture(t, [response([call('resolve_action', { operationId: 'second-wind-once', commandJson: JSON.stringify({ kind: 'action', actionId: 'second-wind' }), dc: null, basis: 'The player explicitly uses their existing Second Wind feature.' }), finish(true)]), Object.assign(new Error('Synthetic transport interruption after tools'), { code: 'connection_error' })]);
  const requestId = 'pinned-retry';
  await assert.rejects(submit(f.game, f.id, 'Use Second Wind now.', requestId), /interruption/);
  const originalRolls = f.store.receipts(f.id, requestId).filter(row => row.operationId.startsWith('dice:'));
  assert.equal(originalRolls.length, 1);
  assert.equal(f.store.load(f.id).character.resources.find(row => row.id === 'secondWind').current, 1);
  f.game.model = 'later-different-model'; f.game.reasoningEffort = 'high';
  f.provider.rounds.push(response([], 'You use Second Wind. Its charge is now spent.'));
  await f.game.retry({ campaignId: f.id, requestId });
  assert.deepEqual(f.store.receipts(f.id, requestId).filter(row => row.operationId.startsWith('dice:')), originalRolls);
  assert.equal(f.store.load(f.id).character.resources.find(row => row.id === 'secondWind').current, 0);
  assert.equal(f.store.events(f.id).length, 1);
  assert.ok(f.provider.calls.every(request => request.model === 'fixture-initial-model'));
  assert.ok(f.provider.calls.every(request => request.reasoningEffort === null));
  const count = f.provider.calls.length;
  await f.game.retry({ campaignId: f.id, requestId });
  assert.equal(f.provider.calls.length, count);
});

test('an imported local continuation can introduce an unknown-stat NPC without changing immutable originals', async t => {
  const f = fixture(t, [], { imported: true }), before = f.store.load(f.id), here = before.scene.locationId || before.scene.id;
  f.provider.rounds.push(response([fiction('source-local-person', { kind: 'actor', id: 'local-walker', name: 'A passerby', description: 'A traveler on the visible path.', locationId: here, visible: true, localFiction: true }), finish(true)]), response([], 'A traveler pauses on the visible path.'));
  const result = await submit(f.game, f.id, 'I look along the visible path for anyone passing.');
  const after = f.store.load(f.id);
  assert.equal(after.revision, 1);
  assert.equal(after.world.actors.find(row => row.id === 'local-walker').hp, null);
  assert.deepEqual(after.liveState, before.liveState);
  assert.deepEqual(after.sourceImport.archive, before.sourceImport.archive);
  assert.deepEqual(after.character.resources, before.character.resources);
  assert.ok(!JSON.stringify(result).includes('PRIVATE PREPARATION SENTINEL'));
  assert.ok(!JSON.stringify(result).includes('PRIVATE PROFILE SENTINEL'));
});
