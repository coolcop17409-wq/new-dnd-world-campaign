import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService, GAME_TOOLS } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { prepareSourceImport } from '../src/campaign-import.mjs';
import { sourceFixture } from './fixtures/source-import-fixture.mjs';
import { runOpenDM, isOpenDMRequest, validateOpenToolArguments } from '../src/open-dm.mjs';

// These are isolated protocol/replay fixtures. They do not claim a live account
// session or unscripted play quality; separate agent-driven scenarios test that.
const field = type => ({ type });
const tool = (name, properties) => ({ type: 'function', name, strict: true, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } });
const TOOLS = [tool('lookup', { query: field('string') }), tool('record', { operationId: field('string'), event: field('string') }),
  tool('check', { operationId: field('string'), purpose: field('string') }),
  tool('finish_turn', { pendingDecision: field('string'), changed: field('boolean') })];
const call = (name, args, id = randomUUID()) => ({ id, name, namespace: 'game', arguments: args });
const finish = question => call('finish_turn', { pendingDecision: question, changed: true });
const response = (text, calls = []) => ({ id: randomUUID(), text, toolCalls: calls,
  output: calls.length ? calls.map(c => ({ type: 'function_call', name: c.name, namespace: c.namespace, call_id: c.id, arguments: JSON.stringify(c.arguments) })) : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }] });

function fixture(t, { rounds = [], delegateDice = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'solo-open-dm-'));
  const store = new CampaignStore(directory), content = loadBundledContent();
  const provider = { calls: [], rounds, async respond(input) {
    this.calls.push(input);
    const item = this.rounds.shift(); assert.ok(item, 'Missing synthetic provider round');
    if (item instanceof Error) throw item;
    return typeof item === 'function' ? item(input) : item;
  } };
  const service = new GameService({ store, content, provider, model: 'synthetic-model' });
  service.reasoningEffort = 'high';
  const campaignId = service.createCampaign({ name: 'Synthetic open DM', characterName: 'Tarin', starterId: 'fighter', delegateDice }).id;
  let builds = 0, preparations = 0, lookups = 0, mutations = 0;
  const base = store.load(campaignId);
  const buildContext = async ctx => {
    builds++;
    return { instructions: 'You are the DM. Public prose only; all tool data remains private. This is a synthetic test.',
      input: [{ role: 'user', content: ctx.request.input }], packet: { worldPin: ctx.worldPin }, coverage: { savedMessages: store.history(campaignId).length }, sourceReferences: [] };
  };
  const prepare = ctx => {
    preparations++;
    ctx.worldPin = store.receipt(campaignId, ctx.request.requestId, 'world:pin', { kind: 'world-pin' }, () => ({ commit: 'a'.repeat(40) }));
    ctx.worldSnapshot = { read: () => 'An in-memory capability must never be serialized.' };
  };
  const executeTool = async (ctx, name, args) => {
    if (name === 'lookup') { lookups++; ctx.evidence.sources.push({ path: 'world/outer-road.md', commit: ctx.worldPin.commit }); return { privateToDM: true, text: 'The outer road reaches the river ferry. SECRET: an unseen rival watches elsewhere.' }; }
    if (name === 'record') {
      mutations++; ctx.state.world.events.push({ id: args.operationId, text: args.event, at: structuredClone(ctx.state.clock) });
      ctx.evidence.operations.push({ id: args.operationId, kind: name, result: { event: args.event } });
      ctx.changed = true; ctx.performed = true; return { ok: true, event: args.event };
    }
    if (name === 'check') {
      const roll = service.draw(ctx, args.operationId, args.purpose, { actorId: ctx.state.character.id, sides: 20, modifier: 3, dc: 12 });
      (ctx.state.world.checks ||= []).push({ skillId: 'investigation', roll }); ctx.changed = true; ctx.performed = true;
      return { ok: true, total: roll.total, success: roll.success };
    }
    if (name === 'finish_turn') {
      assert.equal(args.changed, ctx.changed);
      if (ctx.changed) ctx.state.pendingDecision = args.pendingDecision;
      else ctx.replyDecision = args.pendingDecision;
      ctx.finished = true; return { ok: true, nextDecision: args.pendingDecision };
    }
    throw new Error('Unexpected synthetic tool');
  };
  const begin = (input, requestId = randomUUID()) => store.beginRequest(campaignId, { requestId, expectedRevision: store.load(campaignId).revision, input, command: { kind: 'chat', conversationVersion: 1 } });
  const invoke = async (request, options = {}) => {
    try { return await runOpenDM({ service, campaignId, request, tools: TOOLS, prepare, buildContext, executeTool, readOnlyTools: ['lookup'], ...options }); }
    catch (error) { store.failRequest(campaignId, request.requestId, error); throw error; }
  };
  t.after(() => { store.close(); rmSync(directory, { recursive: true, force: true }); });
  return { directory, store, content, provider, service, campaignId, base, begin, invoke, buildContext, prepare, executeTool,
    counts: () => ({ builds, preparations, lookups, mutations }) };
}

test('an unanswered check needs a recorded result before a new decision and retains the original die',async t=>{
  const f=fixture(t,{rounds:[
    response('',[call('check',{operationId:'search',purpose:'Search the near side'})]),
    response('Which end do you move to?'),
    ({input})=>{
      assert.match(input.at(-1).content,/Keep the existing die/);
      return response('',[call('record',{operationId:'outcome',event:'The near side has been searched.'}),finish('Cross the bridge?')]);
    },response('The search is complete. Cross the bridge?')
  ]});
  const request=f.begin('Check the bridge.');
  const accepted=await f.invoke(request,{executeTool:async(ctx,name,args)=>{
    if(name!=='check')return f.executeTool(ctx,name,args);
    const roll=f.service.draw(ctx,args.operationId,args.purpose,{actorId:ctx.state.character.id,sides:20,modifier:2,dc:15});
    return {ok:true,roll};
  }});
  assert.equal(accepted.revision,1);
  assert.equal(accepted.evidence.rolls.length,1);
  assert.equal(f.store.receipts(f.campaignId,request.requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
  assert.equal(accepted.state.pendingDecision,'Cross the bridge?');
});

test('a missing finish keeps a private draft for validation only across successful completion',async t=>{
  for(const extra of [false,true]){
    const original='The bell rings.',replacement='The bell rings twice.';
    const event=n=>call('record',{operationId:'ring-'+n,event:'A bell rings.'});
    const f=fixture(t,{rounds:[response('',[event(1)]),response(original),
      response('',[...(extra?[event(2)]:[]),finish('What next?')]),...(extra?[response(replacement)]:[])]});
    const checked=[];
    await f.invoke(f.begin('Listen.'),{
      buildContext:async ctx=>{const c=await f.buildContext(ctx);c.coverage.resumeNarration=2;return c;},
      beforeReply:(ctx,text)=>{assert.equal(ctx.finished,true);checked.push(text);}
    });
    assert.deepEqual(checked,[extra?replacement:original]);
    assert.equal(f.provider.calls.length,extra?4:3);
    assert.equal(f.store.history(f.campaignId).at(-1).content,extra?replacement:original);
  }
});

test('only presentation tools may resume a checked draft and the visual gate runs again',async t=>{
  for(const extra of [false,true]){
    const original='The river slips past the quay.',replacement='The north bank curves out of sight.';
    const f=fixture(t,{rounds:[response(original),response('',[
      ...(extra?[call('lookup',{query:'north bank'})]:[]),call('show_visual',{})
    ]),...(extra?[response(replacement)]:[])]});
    const checked=[];
    await f.invoke(f.begin('What is the view?'),{
      tools:[...TOOLS,tool('show_visual',{})],
      buildContext:async ctx=>{const c=await f.buildContext(ctx);c.coverage.resumeNarration=1;return c;},
      beforeReply:(_ctx,text)=>{
        checked.push(text);
        if(checked.length===1)throw Object.assign(new Error('Need a river scene'),{code:'VISUAL_REVIEW_REQUIRED'});
      },
      executeTool:(ctx,name,args)=>name==='show_visual'?{ok:true,attached:true}:f.executeTool(ctx,name,args)
    });
    assert.deepEqual(checked,[original,extra?replacement:original]);
    assert.equal(f.provider.calls.length,extra?3:2);
    assert.equal(f.store.history(f.campaignId).at(-1).content,extra?replacement:original);
  }
});

test('raw open-ended message reaches one DM directly; no action parser or narrator request', async t => {
  const f = fixture(t, { rounds: [response('The map shows the ferry road. What do you want to know about it?')] });
  const input = 'Before choosing a direction, I unfold the map and ask what people say about the road beyond the city.\nCould a caravan guide know more?';
  const request = f.begin(input), original = f.store.load(f.campaignId);
  await f.invoke(request);
  assert.equal(f.provider.calls.length, 1);
  assert.equal(f.provider.calls[0].input.at(-1).content, input);
  assert.equal(f.provider.calls[0].reasoningEffort, 'high');
  assert.equal(f.provider.calls[0].tools.some(t => t.name === 'extract_intent'), false);
  assert.deepEqual(f.store.load(f.campaignId), original);
  assert.equal(f.store.history(f.campaignId).at(-1).content, 'The map shows the ferry road. What do you want to know about it?');
  assert.equal(f.store.receipts(f.campaignId, request.requestId).some(r => r.operationId === 'provider:narration' || r.operationId === 'provider:intent'), false);
  const evidence = f.store.request(f.campaignId, request.requestId).result.evidence;
  assert.equal(evidence.turnStatus.conversationVersion, 1);
  assert.equal(evidence.turnStatus.decision, null, 'A reference reply does not repeat the stale campaign decision.');
  assert.equal(evidence.nextDecision, null);
});

test('one DM retrieves a broader source, records several grounded events and releases its final reply only after one verified commit', async t => {
  const f = fixture(t, { rounds: [response('', [call('lookup', { query: 'outer road ferry' })]), response('', [
    call('record', { operationId: 'meet-guide', event: 'At the ferry road, the party meets a local guide.' }),
    call('record', { operationId: 'negotiate-offer', event: 'The guide offers a lower fare; the player has not accepted or paid.' }), finish('Do you accept the guide’s offer?')]),
    input => { input.onDelta('The guide considers your counteroffer. '); input.onDelta('“Two silver,” she says.'); return response('The guide considers your counteroffer. “Two silver,” she says.'); } ] });
  const request = f.begin('I head to the ferry road, find someone who knows it, and ask whether they would lower their fee.');
  const updates = [];
  await f.invoke(request, { onDelta: (text, meta) => updates.push({ text, meta, revision: f.store.load(f.campaignId).revision }) });
  assert.equal(f.provider.calls.length, 3, 'No separate narration request occurs.');
  assert.equal(f.store.load(f.campaignId).revision, 1);
  assert.equal(f.store.load(f.campaignId).world.events.length, f.base.world.events.length + 2);
  assert.deepEqual(f.store.load(f.campaignId).character, f.base.character);
  assert.ok(updates.slice(0,-1).every(x=>x.text===''));
  assert.equal(updates.at(-1).revision,1);
  assert.equal(updates.at(-1).meta.phase, 'saved');
  assert.equal(updates.at(-1).revision, 1);
  assert.equal(updates.map(x => x.text).join('').includes('SECRET'), false);
  assert.equal(f.store.events(f.campaignId).length, 1);
  assert.equal(f.store.request(f.campaignId, request.requestId).result.evidence.sources[0].path, 'world/outer-road.md');
  assert.equal(f.store.request(f.campaignId, request.requestId).result.evidence.turnStatus.decision, 'Do you accept the guide’s offer?');
});

test('interrupted request reuses exact context, retrieval and tool receipts with the original model and reasoning', async t => {
  const lookup = call('lookup', { query: 'ferry' }), recorded = call('record', { operationId: 'offer', event: 'The guide states terms without acceptance.' });
  const f = fixture(t, { rounds: [response('', [lookup, recorded, finish('What do you offer?')]), new Error('Synthetic connection interrupted')] });
  const request = f.begin('I ask the guide to name a price.'), updates = [];
  await assert.rejects(f.invoke(request, { onDelta: (text, meta) => updates.push({ text, meta }) }), /Synthetic connection/);
  assert.equal(f.store.load(f.campaignId).revision, 0);
  assert.equal(updates.at(-1).text, ''); assert.equal(updates.at(-1).meta.phase, 'interrupted');
  const receipts = f.store.receipts(f.campaignId, request.requestId);
  f.service.model = 'different-selected-model'; f.service.reasoningEffort = 'low';
  f.provider.rounds.push(response('The guide names her terms and waits for your answer.'));
  await f.invoke(f.store.request(f.campaignId, request.requestId));
  assert.deepEqual(f.counts(), { preparations: 2, builds: 1, lookups: 1, mutations: 2 });
  assert.ok(f.provider.calls.every(c => c.model === 'synthetic-model' && c.reasoningEffort === 'high'));
  assert.equal(f.store.events(f.campaignId).length, 1);
  assert.equal(f.store.load(f.campaignId).world.events.length, f.base.world.events.length + 1);
  for (const original of receipts) assert.deepEqual(f.store.receipts(f.campaignId, request.requestId).find(r => r.operationId === original.operationId), original);
});

test('same semantic mutation repeated under another provider call is applied once', async t => {
  const args = { operationId: 'one-offer', event: 'A single actual offer is made.' };
  const f = fixture(t, { rounds: [response('', [call('record', args), call('record', args), finish('Do you accept?')]), response('She waits for your answer.')] });
  const request = f.begin('I ask what she offers.'); await f.invoke(request);
  assert.equal(f.counts().mutations, 1); assert.equal(f.store.load(f.campaignId).world.events.length, f.base.world.events.length + 1);
  assert.equal(f.store.receipts(f.campaignId, request.requestId).filter(r => r.result.duplicateOf === 'one-offer').length, 1);
});

test('a missing world source returns a recoverable tool result; retries preserve it without repeating the failed lookup', async t => {
  const f = fixture(t, { rounds: [response('', [call('lookup', { query: 'mistyped path' })]), new Error('Synthetic interruption')] });
  let attempts = 0;
  const executeTool = async () => { attempts++; throw Object.assign(new Error('That path is not in this world snapshot.'), { code: 'WORLD_SOURCE_MISSING' }); };
  const request = f.begin('What does the source say?'); await assert.rejects(f.invoke(request, { executeTool }), /Synthetic interruption/);
  f.provider.rounds.push(response('That particular source is unavailable; I have not changed the scene.'));
  await f.invoke(f.store.request(f.campaignId, request.requestId), { executeTool });
  assert.equal(attempts, 1); assert.equal(f.store.load(f.campaignId).revision, 0);
  assert.ok(f.provider.calls.at(-1).input.some(x => x.type === 'function_call_output' && JSON.parse(x.output).code === 'WORLD_SOURCE_MISSING'));
});

test('player dice keep the original completed tool round and exact reported face through retry', async t => {
  const f = fixture(t, { delegateDice: false, rounds: [response('', [call('check', { operationId: 'examine-lock', purpose: 'check-investigation' }), finish('The lock has been examined. What next?')])] });
  const request = f.begin('I examine the unusual lock for a way to open it without damage.');
  await assert.rejects(f.invoke(request), e => e.code === 'PLAYER_ROLL_REQUIRED');
  const waiting = f.store.request(f.campaignId, request.requestId), required = waiting.error.details;
  assert.equal(f.store.load(f.campaignId).revision, 0);
  f.store.receipt(f.campaignId, request.requestId, `player-input:${required.operationId}:${required.purpose}`, required, () => ({ faces: [14], source: 'player_reported' }));
  f.provider.rounds.push(response('With your roll of 14 + 3 = 17 against DC 12, you identify how the lock catches.'));
  await f.invoke(waiting);
  assert.equal(f.provider.calls.length, 2);
  assert.equal(f.store.events(f.campaignId).length, 1);
  const dice = f.store.receipts(f.campaignId, request.requestId).filter(r => r.operationId.startsWith('dice:'));
  assert.equal(dice.length, 1); assert.deepEqual(dice[0].result.faces, [14]);
});

test('finish feedback goes to the same DM and never becomes invented player authority', async t => {
  const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'scene-detail', event: 'A visible scene detail is established.' })]), response('A visible detail appears.'), response('', [finish('What do you examine?')]), response('A visible detail appears. What do you examine?')] });
  const request = f.begin('I look around.'); await f.invoke(request);
  assert.equal(f.provider.calls.length, 4);
  assert.ok(f.provider.calls[2].input.some(x => x.role === 'developer' && /not saved yet/.test(x.content)));
  assert.deepEqual(f.provider.calls[2].input.filter(x => x.role === 'user').map(x => x.content), [request.input]);
  assert.equal(f.store.events(f.campaignId).length, 1);
});

test('tool argument schema and read-only mutation boundaries reject hidden extra fields and side effects', async t => {
  assert.throws(() => validateOpenToolArguments({ query: 'road', spend: 100 }, TOOLS[0].parameters), e => e.code === 'INVALID_TOOL_ARGUMENTS');
  assert.throws(() => validateOpenToolArguments({ amount: 1.5 }, { type: 'object', properties: { amount: { type: 'integer' } }, required: ['amount'] }), e => e.code === 'INVALID_TOOL_ARGUMENTS');
  const f = fixture(t, { rounds: [response('', [call('lookup', { query: 'road' })])] });
  const request = f.begin('What is on the road?');
  await assert.rejects(f.invoke(request, { executeTool: ctx => { ctx.state.clock.minute++; return { text: 'Should not mutate.' }; } }), e => e.code === 'READ_TOOL_MUTATION');
  assert.deepEqual(f.store.load(f.campaignId), f.base);
});

test('legacy requests never enter the new conversation loop', async t => {
  const f = fixture(t), request = f.store.beginRequest(f.campaignId, { requestId: randomUUID(), expectedRevision: 0, input: 'Old pending input.', command: { kind: 'chat', intentVersion: 1 } });
  assert.equal(isOpenDMRequest(request), false);
  await assert.rejects(f.invoke(request), e => e.code === 'CONVERSATION_VERSION');
  assert.equal(f.provider.calls.length, 0);
});

test('per-attempt processing budget can continue the same durable request without replaying effects', async t => {
  const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'one-detail', event: 'One actual visible detail.' }), finish('What next?')]), response('You see the detail.')] });
  const request = f.begin('I inspect the room.');
  await assert.rejects(f.invoke(request, { maxNewRounds: 1 }), e => e.code === 'TURN_TOOL_LIMIT');
  assert.equal(f.store.load(f.campaignId).revision, 0);
  await f.invoke(f.store.request(f.campaignId, request.requestId), { maxNewRounds: 1 });
  assert.equal(f.store.load(f.campaignId).world.events.length, f.base.world.events.length + 1);
  assert.equal(f.provider.calls.length, 2);
});

// Model the staged action economy separately from a particular encounter.
// The final record closes the synthetic fight before campaign validation.
function longFight(t, steps) {
  const rounds = steps.map((event, i) => response('', [event === 'read'
    ? call('lookup', { query: 'detail-' + i })
    : call('record', { operationId: 'step-' + i, event })]));
  rounds.push(response('', [finish('What now?')]), response('The fight is over. What now?'));
  const f = fixture(t, { rounds });
  const executeTool = async (ctx, name, args) => {
    const result = await f.executeTool(ctx, name, args);
    if (name !== 'record') return result;
    const s = ctx.state;
    switch (args.event) {
      case 'start': s.combat = { encounterId: 'test', round: 1, index: 0, budgets: { guard: { action: 1 } } }; break;
      case 'attack': s.combat.budgets.guard.action = 0; break;
      case 'advance': s.combat.index++; break;
      case 'end': s.combat = f.base.combat; break;
    }
    return result;
  };
  const request = f.begin('I attack and wait for my next choice.');
  return { ...f, run: opts => f.invoke(request, { executeTool, ...opts }) };
}

test('a long fight continues through in-place action costs and initiative without a manual retry', async t => {
  const reads = Array(13).fill('read');
  const f = longFight(t, ['start', ...reads, 'attack', ...reads, 'advance', ...reads, 'end']);
  await f.run();
  assert.equal(f.provider.calls.length, 45);
  assert.equal(f.store.load(f.campaignId).revision, 1);
  assert.equal(f.store.load(f.campaignId).world.events.length, f.base.world.events.length + 4);
  assert.equal(f.store.load(f.campaignId).pendingDecision, 'What now?');
});

test('active initiative alone does not extend repeated reads or unrelated records', async t => {
  const f = longFight(t, ['start', ...Array(12).fill('read'), ...Array(12).fill('detail'), 'end']);
  await assert.rejects(f.run(), { code: 'TURN_TOOL_LIMIT' });
  assert.equal(f.provider.calls.length, 25);
  assert.deepEqual(f.store.load(f.campaignId), f.base);
});

test('combat progress respects explicit attempt, request history and tool limits', async t => {
  for (const [limits, count] of [[{maxNewRounds: 2}, 2], [{maxTotalRounds: 3}, 3], [{maxToolCalls: 2}, 3]]) {
    const f = longFight(t, ['start', 'advance', 'advance', 'end']);
    await assert.rejects(f.run(limits), { code: 'TURN_TOOL_LIMIT' });
    assert.equal(f.provider.calls.length, count);
    assert.deepEqual(f.store.load(f.campaignId), f.base);
  }
});

test('changes after finish require a fresh completion and actual next decision', async t => {
  const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'first-detail', event: 'The doorway is open.' }),
    finish('Do you enter?'), call('record', { operationId: 'second-detail', event: 'Someone calls from within the room.' })]),
    response('Someone calls to you.'), response('', [finish('What do you say to the caller?')]), response('Someone calls to you. What do you say?')] });
  const request = f.begin('I approach the doorway and listen.'); await f.invoke(request);
  assert.equal(f.provider.calls.length, 4);
  assert.equal(f.store.load(f.campaignId).pendingDecision, 'What do you say to the caller?');
  assert.equal(f.store.request(f.campaignId, request.requestId).result.evidence.completionFeedback.length, 1);
});

test('replayed reducers must recreate the exact staged state, even if their public result is unchanged', async t => {
  const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'offer', event: 'The guide makes an offer.' }), finish('Do you accept?')]), new Error('Synthetic interruption')] });
  const request = f.begin('I ask the guide her price.'); await assert.rejects(f.invoke(request), /Synthetic interruption/);
  await assert.rejects(f.invoke(f.store.request(f.campaignId, request.requestId), { executeTool: async (ctx, name, args) => {
    const result = await f.executeTool(ctx, name, args);
    if (name === 'record') ctx.state.world.events.at(-1).text = 'A changed reducer improperly records acceptance.';
    return result;
  } }), e => e.code === 'REPLAY_MISMATCH');
  assert.deepEqual(f.store.load(f.campaignId), f.base);
  assert.equal(f.store.events(f.campaignId).length, 0);
});

test('a lost save acknowledgement is recovered by request identity without a second event or DM request', async t => {
  const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'one-answer', event: 'The guide answers.' }), finish('What do you ask next?')]), response('The guide gives her answer.')] });
  const request = f.begin('I ask the guide for directions.'), commit = f.store.commit.bind(f.store), updates = [];
  f.store.commit = (...args) => ({ ...commit(...args), saved: false });
  await assert.rejects(f.invoke(request, { onDelta: (text, meta) => updates.push({ text, meta }) }), e => e.code === 'SAVE_UNVERIFIED');
  assert.equal(f.store.request(f.campaignId, request.requestId).status, 'committed');
  assert.equal(updates.at(-1).meta.phase, 'interrupted');
  f.store.commit = commit;
  const recovered = await f.service.submit({ campaignId: f.campaignId, requestId: request.requestId, expectedRevision: request.expectedRevision, input: request.input });
  assert.equal(recovered.revision, 1);
  assert.equal(f.store.events(f.campaignId).length, 1);
  assert.equal(f.provider.calls.length, 2);
});

test('portable saves retain a pending conversation and exact tool checkpoints under a new local campaign identity', async t => {
  const f = fixture(t, { rounds: [response('', [call('lookup', { query: 'ferry' }), call('record', { operationId: 'offer', event: 'The guide names a price.' }), finish('Do you accept?')]), new Error('Synthetic interruption')] });
  const request = f.begin('I ask the guide how much the crossing costs.'); await assert.rejects(f.invoke(request), /Synthetic interruption/);
  const path = join(f.directory, 'pending-campaign.solo'); f.store.exportCampaign(f.campaignId, path);
  const imported = f.store.importCampaign(path, { validateState: state => f.service.validateImport(state) });
  assert.notEqual(imported.id, f.campaignId);
  const pending = f.store.request(imported.id, request.requestId);
  f.provider.rounds.push(response('She names her price and waits for your answer.'));
  await runOpenDM({ service: f.service, campaignId: imported.id, request: pending, tools: TOOLS,
    prepare: ctx => { ctx.worldPin = f.store.receipts(imported.id, request.requestId).find(row => row.operationId === 'world:pin').result; ctx.worldSnapshot = { read: () => 'rehydrated capability' }; },
    buildContext: () => { throw new Error('Completed context must be reused.'); }, executeTool: f.executeTool, readOnlyTools: ['lookup'] });
  assert.equal(f.store.load(imported.id).revision, 1);
  assert.equal(f.store.load(f.campaignId).revision, 0);
  assert.equal(f.store.events(imported.id).length, 1);
  assert.equal(f.provider.calls.length, 3);
  assert.equal(f.counts().lookups, 1);
});

test('Stop during retrieval ends the whole request before another provider round and preserves completed lookup for retry', async t => {
  const controller = new AbortController();
  const f = fixture(t, { rounds: [response('', [call('lookup', { query: 'outer road' })]), response('The road reaches the ferry.')] });
  const request = f.begin('What lies beyond this road?');
  await assert.rejects(f.invoke(request, { signal: controller.signal, executeTool: async (ctx, name, args) => {
    const result = await f.executeTool(ctx, name, args); controller.abort(); return result;
  } }), e => e.code === 'TURN_CANCELLED');
  assert.equal(f.provider.calls.length, 1);
  assert.equal(f.store.events(f.campaignId).length, 0);
  assert.ok(f.store.receipts(f.campaignId, request.requestId).some(row => row.result.readOnly === true));
  await f.invoke(f.store.request(f.campaignId, request.requestId));
  assert.equal(f.provider.calls.length, 2);
  assert.equal(f.counts().lookups, 1);
});

test('Stop after completed output preserves that response while preventing the local commit', async t => {
  const controller = new AbortController();
  const f = fixture(t, { rounds: [() => { controller.abort(); return response('The river is quiet.'); }] });
  const request = f.begin('I listen to the river.');
  await assert.rejects(f.invoke(request, { signal: controller.signal }), e => e.code === 'TURN_CANCELLED');
  assert.equal(f.store.history(f.campaignId).length, 0);
  assert.ok(f.store.receipts(f.campaignId, request.requestId).some(row => row.operationId === 'provider:open-dm:round:0'));
  await f.invoke(f.store.request(f.campaignId, request.requestId));
  assert.equal(f.provider.calls.length, 1);
  assert.equal(f.store.history(f.campaignId).at(-1).content, 'The river is quiet.');
});

test('immutable source snapshots preserve real digest fields in every staged copy', async t => {
  const f = fixture(t, { rounds: [response('The imported pause remains exactly where you left it.')] });
  const archive = sourceFixture(), imported = prepareSourceImport(archive, { reviewedDigest: archive.manifestSha256 });
  f.store.create(imported);
  const original = f.store.load(imported.id);
  const request = f.store.beginRequest(imported.id, { requestId: randomUUID(), expectedRevision: imported.revision,
    input: 'OOC: remind me that the original pause is preserved.', command: { kind: 'chat', conversationVersion: 1 } });
  await runOpenDM({ service: f.service, campaignId: imported.id, request, tools: TOOLS,
    buildContext: ctx => {
      assert.equal(ctx.state.sourceImport.archiveDigest, imported.sourceImport.archiveDigest);
      assert.deepEqual(ctx.state.sourceImport.archive, imported.sourceImport.archive);
      return { instructions: 'Inspect the imported pause without advancing play.', input: [{ role: 'user', content: request.input }] };
    }, executeTool: f.executeTool });
  assert.deepEqual(f.store.load(imported.id), original);
});

test('a rejected proposed spend followed by a proper explanation commits an unchanged or reference reply', async t => {
  for (const [input, kind] of [['What does Second Wind do?', 'unchanged'], ['OOC: What does Second Wind do?', 'reference']]) {
    const f = fixture(t, { rounds: [response('', [call('record', { operationId: 'unwanted-spend', event: 'Spend Second Wind.' })]),
      response('Second Wind restores hit points when you choose to use it. You have not used it.')] });
    const request = f.begin(input);
    await f.invoke(request, { executeTool: () => { throw Object.assign(new Error('The player asked for an explanation and did not choose this spend.'), { code: 'ACTION_AUTHORITY_REQUIRED' }); } });
    const accepted = f.store.request(f.campaignId, request.requestId).result;
    assert.equal(accepted.evidence.turnStatus.kind, kind);
    assert.equal(accepted.evidence.turnStatus.decision, null);
    assert.equal(accepted.evidence.turnStatus.changed, false);
    assert.deepEqual(f.store.load(f.campaignId), f.base);
    assert.equal(f.store.events(f.campaignId).length, 0);
    assert.ok(f.store.receipts(f.campaignId, request.requestId).some(row => row.result.failed === true && row.result.result.code === 'ACTION_AUTHORITY_REQUIRED'));
  }
});

test('an explicit current clarification is awaiting choice without repeating an old decision', async t => {
  const question = 'Which doorway do you mean?';
  const f = fixture(t, { rounds: [response('', [call('finish_turn', { changed: false, pendingDecision: question })]), response(question)] });
  const request = f.begin('I examine that doorway.'); await f.invoke(request);
  assert.deepEqual(f.store.request(f.campaignId, request.requestId).result.evidence.turnStatus,
    { conversationVersion: 1, changed: false, kind: 'awaiting-choice', decision: question });
  assert.deepEqual(f.store.load(f.campaignId), f.base);
});

test('interrupted conversations accept the exact pre-removal NPC tool menu hash without offering the retired tool',async t=>{
 const f=fixture(t,{rounds:[response('The crossing is quiet.')]});
 const request=f.begin('What can I see at the crossing?');
 // Original alpha.14 menu restricted to the two NPC calls.
 f.store.receipt(f.campaignId,request.requestId,'provider:open-dm:context',
   {kind:'open-dm-context',version:1,revision:0,toolSchemaHash:'875797e7dbfc1099e093c503fb73211b63942fe5e694389451c6b15493b8e327'},
   ()=>({instructions:'Read the saved scene only.',input:[{role:'user',content:request.input}]}));
 const tools=GAME_TOOLS.filter(tool=>tool.name.startsWith('npc_'));
 await f.invoke(request,{tools,readOnlyTools:[]});
 assert.deepEqual(f.provider.calls[0].tools.map(t=>t.name),['npc_turn']);
 assert.equal(f.store.events(f.campaignId).length,0);
});
