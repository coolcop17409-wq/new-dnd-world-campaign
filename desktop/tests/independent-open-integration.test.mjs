import {freshBudget} from '../src/mechanics-v5.mjs';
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

const sceneBatch=(...items)=>call('record_scene',{narration:null,events:items.map(item=>item.arguments),pendingDecision:'Where next?'});
test('a routine verified scene can finish in a single DM round with independent authority',async t=>{
  const f=fixture(t,[]),before=f.store.load(f.id);
  const call=sceneBatch(fiction('pause',{kind:'time',minutes:5,description:'Watch the light change for five minutes.'}));
  call.arguments.narration='For five minutes the light shifts across the water. Where next?';
  f.provider.rounds.push(response([call]));
  await submit(f.game,f.id,'I stay here for five minutes watching the light.');
  assert.equal(f.store.load(f.id).clock.minute,before.clock.minute+5);
  assert.equal(f.store.history(f.id,10).at(-1).content,call.arguments.narration);
  assert.equal(f.provider.calls.filter(r=>r.tools[0]?.name!=='review_player_authority').length,1);
  assert.equal(f.provider.calls.filter(r=>r.tools[0]?.name==='review_player_authority').length,1);
});
test('one scene round preserves individual authority, mutation receipts, the next choice and retry',async t=>{
  const f=fixture(t,[]),s=f.store.load(f.id),id='walk-batch';
  const places=fiction('place',{kind:'location',id:'park',name:'Park',description:'A quiet public garden.',localFiction:true});
  const walk=fiction('walk',{kind:'travel',fromId:s.scene.locationId||s.scene.id,toId:'park',minutes:5,
    actorIds:[s.character.id],description:'Walk across the square.'});
  const see=fiction('see',{kind:'discovery',subject:'location',id:'park',text:'The public sign gives directions to the park.'});
  f.provider.rounds.push(response([sceneBatch(places,see,walk)]),new Error('Disconnect after staging'));
  await assert.rejects(submit(f.game,f.id,'I walk to the park.',id));
  assert.equal(f.store.load(f.id).revision,0);
  f.provider.rounds.push(r=>{
    const result=JSON.parse(r.input.find(i=>i.type==='function_call_output').output);
    assert.equal(result.finished,true,JSON.stringify(result));
    assert.equal(result.results.length,4);
    return response([],'You reach the quiet park.');
  });
  await f.game.retry({campaignId:f.id,requestId:id});
  const after=f.store.load(f.id);
  assert.equal(after.revision,1);
  assert.equal(after.clock.minute,s.clock.minute+5);
  assert.equal(after.pendingDecision,'Where next?');
  assert.equal(f.provider.calls.filter(r=>r.tools[0]?.name==='review_player_authority').length,1);
});
test('a rejected scene step skips the remaining work and never finishes it silently',async t=>{
  const f=fixture(t,[],{decision:'clarify'}),s=f.store.load(f.id);
  const walk=fiction('walk',{kind:'travel',fromId:s.scene.locationId||s.scene.id,toId:'park',minutes:5,
    actorIds:[s.character.id],description:'Walk to the park.'});
  const draft=sceneBatch(walk,fiction('forbidden',{kind:'location',id:'park',name:'Park',description:'A park.',localFiction:true}));
  draft.arguments.narration='The park gate shuts behind you.';
  f.provider.rounds.push(response([draft]),
    r=>{
      const outcome=JSON.parse(r.input.at(-1).output);
      assert.equal(outcome.results[0].ok,false);
      assert.equal(outcome.unapplied,2);
      assert.equal(outcome.finished,false);
      return response([],'Which place do you mean?');
    });
  await submit(f.game,f.id,'Can I walk there?');
  assert.deepEqual(f.store.load(f.id),s);
});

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

test('imported companion can answer in one guarded scene with no change of time or player rolls',async t=>{
  const f=fixture(t,[],{imported:true}),before=f.store.load(f.id);
  const speech=sceneBatch(fiction('reply',{kind:'dialogue',speakerId:'mara',audienceIds:['v'],statement:'I am listening.'}));
  speech.arguments.narration='“I am listening.” Where next?';
  f.provider.rounds.push(response([speech]));
  const view=await submit(f.game,f.id,'Fixture companion, are you there?');
  const after=f.store.load(f.id);
  assert.equal(view.revision,1);
  assert.deepEqual(before.clock,after.clock);
  assert.equal(after.known.facts.at(-1).text,'I am listening.');
  assert.equal(f.provider.calls.length,1);
  assert.ok(f.provider.calls[0].tools.some(t=>t.name==='record_scene'));
  assert.ok(!f.provider.calls[0].tools.some(t=>t.name==='npc_turn'));
  assert.equal(f.store.history(f.id,10).at(-1).content,speech.arguments.narration);
});
test('the imported dialogue shortcut rejects a hidden time advance before executing even the first event',async t=>{
  const f=fixture(t,[],{imported:true}),before=f.store.load(f.id);
  const batch=sceneBatch(fiction('speak',{kind:'dialogue',speakerId:'mara',audienceIds:['v'],statement:'Yes.'}),
    fiction('skip',{kind:'time',minutes:40,description:'Skip ahead.'}));
  batch.arguments.narration='Time passed.';
  f.provider.rounds.push(response([batch]),response([],'What would you like to ask?'));
  await submit(f.game,f.id,'Fixture companion, are you there?');
  assert.deepEqual(f.store.load(f.id),before);
  assert.equal(f.provider.calls.length,2);
});

test('two adjacent NPCs can act together and the next action stops at the player',async t=>{
  const f=fixture(t,[]),state=f.store.load(f.id);
  state.id=randomUUID();state.lineageId=state.id;
  const ids=['spar-a','spar-b',state.character.id];
  for(const id of ids.slice(0,2)){
    state.world.actors.push({...structuredClone(state.character),id,name:id,localFiction:true,statsComplete:true,visible:true,locationId:state.scene.id});
    state.known.actors.push({id,name:id,description:'Practice opponent.'});
  }
  state.combat={id:'practice',index:0,round:1,order:ids.map((id,i)=>({id,initiative:18-i})),
    budgets:Object.fromEntries(ids.map(id=>[id,freshBudget(30)])),hostileIds:ids.slice(0,2),pendingReaction:null};
  f.store.create(state);
  const step=(actorId,i)=>call('npc_turn',{actorId,targetId:null,operationId:'spar-'+i,action:'dodge',basis:'Independent sparring turn.'});
  f.provider.rounds.push(response([ids[0],ids[1],ids[0]].map(step)),request=>{
    const results=request.input.filter(o=>o.type==='function_call_output').map(o=>JSON.parse(o.output));
    assert.equal(results[0].nextActorId,ids[1]);
    assert.equal(results[1].nextActorId,ids[2]);
    assert.equal(results[2].applied,false);
    return response([finish(true)]);
  },response([],'Both sparring partners guard their positions. What do you do next?'));
  const v=await submit(f.game,state.id,'Resolve the other turns in order.');
  assert.equal(v.combat.currentActorId,ids[2]);
  assert.equal(v.combat.round,1);
  assert.equal(v.combat.playerBudget.action,1);
  assert.equal(f.store.load(state.id).combat.budgets['spar-a'].action,0);
});
