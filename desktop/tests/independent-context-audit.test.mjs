import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { buildConversationContext, readCampaignContextTool } from '../src/conversation-context.mjs';

// Independent regression audit. These fixtures contain no Valenthia records,
// make no provider calls, and represent no actual player campaign history.
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'independent-context-audit-'));
  const store = new CampaignStore(directory);
  const game = new GameService({ store, content: loadBundledContent(), provider: null });
  const create = name => game.createCampaign({ name, characterName: name, starterId: 'fighter' }).id;
  t.after(() => { store.close(); rmSync(directory, { recursive: true, force: true }); });
  return { store, game, create };
}

function transcript(store, id, requestId, input, assistant) {
  const state = store.load(id);
  store.beginRequest(id, { requestId, expectedRevision: state.revision, input, command: { kind: 'fixture-reference' } });
  store.commit(id, { requestId, expectedRevision: state.revision, state, evidence: { fixtureOnly: true, gameplayChanged: false }, assistant, changed: false });
}

const read = (store, state, name, args) => readCampaignContextTool({ store, state, name, args });

test('old exact conversation remains searchable beyond eighty messages and across campaign isolation', t => {
  const { store, create } = fixture(t), a = create('Audit A'), b = create('Audit B');
  const promise = 'OOC fixture note: I promised Lethan to return the blue scarf before the next market.';
  transcript(store, a, 'old-promise', promise, 'This is a fixture-only note about a promise, not a newly played event.');
  for (let n = 0; n < 50; n++) transcript(store, a, `later-${n}`, `OOC reference ${n}`, `Reference response ${n}.`);
  transcript(store, b, 'separate-secret', 'OOC fixture note: the secret passphrase is amber sundial.', 'Private to Audit B.');
  const beforeA = store.load(a), beforeB = store.load(b);
  const context = buildConversationContext({ store, state: beforeA, input: 'OOC: What did I promise Lethan about the scarf?' });
  assert.equal(context.packet.memory.totalTranscriptMessages, 102);
  assert.equal(context.coverage.historyComplete, false);
  assert.ok(context.packet.memory.entries.some(row => row.text === promise));
  assert.ok(!JSON.stringify(context).includes('amber sundial'));
  const results = read(store, beforeA, 'campaign_history_search', { query: 'blue scarf', limit: 10 });
  assert.equal(results.rows.length, 1);
  const exact = read(store, beforeA, 'campaign_history_read', { sequence: results.rows[0].sequence, start: 0, maxChars: 24000 });
  assert.equal(exact.text, promise);
  const foreign = read(store, beforeB, 'campaign_history_search', { query: 'amber sundial', limit: 10 }).rows[0];
  assert.throws(() => read(store, beforeA, 'campaign_history_read', { sequence: foreign.sequence }), error => error.code === 'CONTEXT_RECORD_MISSING');
  assert.equal(read(store, beforeA, 'campaign_history_search', { query: 'amber sundial', limit: 10 }).rows.length, 0);
  assert.deepEqual(store.load(a), beforeA);
  assert.deepEqual(store.load(b), beforeB);
  assert.equal(store.events(a).length, 0);
});

test('complete transcript pagination preserves order without omissions or repeats', t => {
  const { store, create } = fixture(t), id = create('History pages');
  for (let n = 0; n < 53; n++) transcript(store, id, `page-${n}`, `User ${n}`, `Assistant ${n}`);
  const state = store.load(id), sequences = [], texts = [];
  let afterSequence = null;
  do {
    const page = read(store, state, 'campaign_history_page', { direction: 'oldest', afterSequence, limit: 9 });
    sequences.push(...page.rows.map(row => row.sequence));
    texts.push(...page.rows.map(row => row.text));
    afterSequence = page.nextAfterSequence;
  } while (afterSequence !== null);
  assert.equal(sequences.length, 106);
  assert.equal(new Set(sequences).size, 106);
  assert.deepEqual(texts, Array.from({ length: 53 }, (_, n) => [`User ${n}`, `Assistant ${n}`]).flat());
});

test('long original messages can be retrieved exactly through bounded continuation', t => {
  const { store, create } = fixture(t), id = create('Long original');
  const original = 'ORIGINAL START\n' + 'A lengthy exact original sentence. '.repeat(1800) + '\nORIGINAL END';
  transcript(store, id, 'long-message', 'OOC fixture original', original);
  const state = store.load(id), hit = read(store, state, 'campaign_history_search', { query: 'ORIGINAL END', limit: 10 }).rows[0];
  assert.ok(hit.totalChars > 24000);
  let start = 0, reconstructed = '';
  do {
    const part = read(store, state, 'campaign_history_read', { sequence: hit.sequence, start, maxChars: 7000 });
    reconstructed += part.text;
    start = part.nextStart;
  } while (start !== null);
  assert.equal(reconstructed, original);
});

test('full current state is retained or explicitly rejected, never silently clipped', t => {
  const { store, create } = fixture(t), id = create('Current packet');
  const state = store.load(id);
  state.scene.description = 'Current scene evidence. '.repeat(1800) + 'EXACT CURRENT TAIL';
  const context = buildConversationContext({ store, state, input: 'Describe my surroundings.', maxContextChars: 196000 });
  assert.ok(JSON.stringify(context.packet).includes('EXACT CURRENT TAIL'));
  assert.throws(() => buildConversationContext({ store, state, input: 'Describe my surroundings.', maxContextChars: 32000 }), error => error.code === 'CONTEXT_CURRENT_STATE_TOO_LARGE');
});
