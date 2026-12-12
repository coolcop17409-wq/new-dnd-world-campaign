import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

// Isolated fake provider and campaign only. No real player save or account.
const call = (name, args) => ({ id: randomUUID(), name, namespace: 'game', arguments: args });
const finish = changed => call('finish_turn', { changed, pendingDecision: 'What do you do next?' });
const output = (toolCalls = []) => ({ id: randomUUID(), text: 'Synthetic reply.', toolCalls,
  output: toolCalls.length ? toolCalls.map(c => ({ type: 'function_call', name: c.name, namespace: c.namespace, call_id: c.id, arguments: JSON.stringify(c.arguments) }))
    : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Synthetic reply.' }] }] });

test('chat dice replies preserve request identity and cannot replace earlier messages or reroll', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'solo-chat-dice-boundary-'));
  const store = new CampaignStore(dir), content = loadBundledContent();
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  const rounds = [output([finish(false)]), output(), output([call('perform_action', {
    operationId: 'second-wind', actionId: 'second-wind', targetId: null, itemId: null, spellId: null,
    attackId: null, locationId: null, skillId: null, dc: null, basis: 'Explicit synthetic player instruction.'
  }), finish(true)]), output()];
  let calls = 0;
  const provider = { async respond(request) {
    calls++;
    if (request.instructions.includes('You are the narrator')) return output();
    const next = rounds.shift(); assert.ok(next, 'Unexpected synthetic provider inference'); return next;
  } };
  const game = new GameService({ store, content, provider, model: 'synthetic' });
  const campaignId = game.createCampaign({ name: 'Synthetic chat dice', characterName: 'Ari', starterId: 'fighter', delegateDice: false }).id;
  const oldRequest = { campaignId, requestId: randomUUID(), expectedRevision: 0, input: 'OOC: Show the current scene.' };
  await game.submit(oldRequest);
  const requestId = randomUUID(), input = 'I use Second Wind.';
  await assert.rejects(game.submit({ campaignId, requestId, expectedRevision: 0, input }), { code: 'PLAYER_ROLL_REQUIRED' });
  const before = store.load(campaignId), oldReceipts = store.receipts(campaignId, requestId), beforeCalls = calls;
  await game.submit(oldRequest);
  assert.equal(calls, beforeCalls);
  await assert.rejects(game.submit({ ...oldRequest, input: '7' }), { code: 'REQUEST_COLLISION' });
  for (const input of ['Maybe 7?', 'I rolled 7 if that is enough.', '7 and cast Mage Armor', '11', '7, 8']) {
    await assert.rejects(game.submit({ campaignId, requestId: randomUUID(), expectedRevision: 0, input }), { code: 'PLAYER_ROLL_REQUIRED' });
    assert.deepEqual(store.load(campaignId), before);
    assert.deepEqual(store.receipts(campaignId, requestId), oldReceipts);
  }
  const reply = { campaignId, requestId: randomUUID(), expectedRevision: 0, input: 'I rolled 7.' };
  await game.submit(reply);
  const accepted = store.load(campaignId), afterCalls = calls;
  assert.equal(accepted.revision, 1);
  assert.equal(accepted.character.resources.find(r => r.id === 'secondWind').current, 0);
  assert.equal(store.request(campaignId, requestId).input, input);
  const rolls = store.receipts(campaignId, requestId).filter(r => r.operationId.startsWith('dice:'));
  assert.equal(rolls.length, 1); assert.deepEqual(rolls[0].result.faces, [7]); assert.equal(rolls[0].result.source, 'player_reported');
  await game.submit(reply);
  assert.equal(calls, afterCalls); assert.deepEqual(store.load(campaignId), accepted);
  await assert.rejects(game.submit({ ...reply, input: 'I rolled 9.' }), { code: 'REQUEST_COLLISION' });
  assert.deepEqual(store.load(campaignId), accepted);
  const history = game.conversationHistory(campaignId);
  assert.ok(history.some(r => r.parentRequestId === requestId && r.content === reply.input));
});
