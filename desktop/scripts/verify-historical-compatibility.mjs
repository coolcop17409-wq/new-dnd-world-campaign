import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { buildConversationContext, readCampaignContextTool } from '../src/conversation-context.mjs';
import { normalizeHomebrew } from '../src/homebrew-rules.mjs';
import { sourceBytes, validateSourceState } from '../src/campaign-import.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';

// Actual historical implementation, not a current-code imitation of an old
// save. All database writes and synthetic continuation stay in a temporary
// directory. The supplied Valenthia backup is only read, never played.
const BASELINE_COMMIT = '0da7dd1da6d608d3c6927b0b7b822d2b4119275a';
const BASELINE_TREE = 'b651ca04816667d05618b3c864a125554143808d';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repository = resolve(root, '..');
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? null : args[at + 1]; };
const savePath = option('--save') ? resolve(option('--save')) : null;
const outputPath = resolve(option('--output') || join(root, 'test-results/historical-compatibility.json'));
const markdownPath = resolve(option('--markdown') || join(root, 'docs/HISTORICAL_COMPATIBILITY.md'));
if (!savePath || !existsSync(savePath)) throw new Error('Supply --save with an existing verified Valenthia portable backup. The file is read only.');
const bytesHash = value => createHash('sha256').update(value).digest('hex');
const hash = value => bytesHash(JSON.stringify(value));
const clone = value => structuredClone(value);
const fileHash = path => bytesHash(readFileSync(path));
const tree = execFileSync('git', ['-C', repository, 'rev-parse', `${BASELINE_COMMIT}^{tree}`], { encoding: 'utf8' }).trim();
assert.equal(tree, BASELINE_TREE, 'Historical desktop source must come from the independently specified Git tree.');
const temporary = mkdtempSync(join(tmpdir(), 'solo-historical-compatibility-'));
const originalFileHash = fileHash(savePath);
const stores = new Set();
const track = store => { stores.add(store); return store; };
const close = store => { store.close(); stores.delete(store); };
const report = {
  format: 'solo-dnd-world-historical-compatibility', version: 1, status: 'running',
  baseline: { commit: BASELINE_COMMIT, tree: BASELINE_TREE, origin: 'git archive of the actual historical desktop source' },
  inputBackup: { name: basename(savePath), sha256: originalFileHash },
  limits: ['No signed-in account or model behavior claim.', 'New conversation provider replies are deterministic protocol fixtures.', 'Valenthia receives no gameplay, conversation, dice, time or resource changes.', 'All writes occur in disposable isolated databases; no network or GitHub writer is available.'],
};

function preservation(state) {
  return {
    fullState: hash(state), revision: state.revision,
    clock: hash(state.clock), pendingDecision: hash(state.pendingDecision),
    scene: hash(state.scene), combat: hash(state.combat), rules: hash(state.rules),
    character: hash(state.character), party: hash(state.party), world: hash(state.world),
    knowledge: hash(state.known), domains: hash(state.campaignDomains ?? null),
    liveState: hash(state.liveState ?? null), sourceArchive: hash(state.sourceImport?.archive ?? null),
  };
}

function assertCurrentPacket(context, state) {
  for (const key of ['clock', 'pendingDecision', 'authority', 'scene', 'combat']) assert.deepEqual(context.packet.current[key], state[key], `Exact current ${key} is required.`);
  const original = [state.character, ...state.party], supplied = [context.packet.current.character, ...context.packet.current.party];
  assert.deepEqual(supplied.map(row => row.id), original.map(row => row.id));
  for (let index = 0; index < original.length; index++) {
    const actor = original[index], packet = supplied[index];
    for (const key of ['hp', 'ac', 'conditions', 'effects', 'concentration', 'position', 'sourceRest', 'currency', 'deathSaves', 'sourceCharacterExceptions']) if (Object.hasOwn(actor, key)) assert.deepEqual(packet[key], actor[key], `Exact ${key} for ${actor.id} is required.`);
    assert.deepEqual(packet.resources.map(({ effectiveRecovery, ...pool }) => pool), actor.resources);
    for (const key of ['inventory', 'spells', 'features', 'attacks']) if (Array.isArray(actor[key])) assert.equal(packet[key].length, actor[key].length);
  }
  assert.deepEqual(context.packet.rules.homebrew, normalizeHomebrew(state.rules.homebrew));
  assert.equal(context.coverage.currentStateClipped, false);
}

function providerResponse(text, calls = []) {
  const toolCalls = calls.map((call, index) => ({ id: `compat-${index}-${randomUUID()}`, namespace: 'game', ...call }));
  return { id: randomUUID(), text, toolCalls, output: toolCalls.length ? toolCalls.map(call => ({ type: 'function_call', call_id: call.id, namespace: call.namespace, name: call.name, arguments: JSON.stringify(call.arguments) })) : [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }] };
}

try {
  const archivePath = join(temporary, 'historical-desktop.tar');
  execFileSync('git', ['-C', repository, 'archive', '--format=tar', `--output=${archivePath}`, BASELINE_COMMIT, 'desktop']);
  execFileSync('tar', ['-xf', archivePath, '-C', temporary]);
  const historicalRoot = join(temporary, 'desktop');
  const oldStoreModule = await import(pathToFileURL(join(historicalRoot, 'src/store.mjs')).href);
  const oldGameModule = await import(pathToFileURL(join(historicalRoot, 'src/game.mjs')).href);
  const oldContentModule = await import(pathToFileURL(join(historicalRoot, 'src/content.mjs')).href);
  report.baseline.version = JSON.parse(readFileSync(join(historicalRoot, 'package.json'), 'utf8')).version;
  report.baseline.storeSHA256 = fileHash(join(historicalRoot, 'src/store.mjs'));
  report.baseline.gameSHA256 = fileHash(join(historicalRoot, 'src/game.mjs'));

  // Import the genuine backup using the genuine historical store, then open
  // that same SQLite database read-only using the new implementation.
  const vDirectory = join(temporary, 'historical-valenthia');
  const oldVStore = track(new oldStoreModule.CampaignStore(vDirectory));
  const imported = oldVStore.importCampaign(savePath);
  const vId = imported.id, historicalState = oldVStore.load(vId);
  const historicalPayload = hash(oldVStore._exportPayload(vId));
  const historicalPreservation = preservation(historicalState);
  close(oldVStore);

  let vStore = track(new CampaignStore(vDirectory, { readOnly: true }));
  const state = vStore.load(vId);
  assert.deepEqual(preservation(state), historicalPreservation);
  assert.equal(hash(vStore._exportPayload(vId)), historicalPayload);
  validateSourceState(state);
  let verifiedSourceFiles = 0, verifiedSourceBytes = 0;
  for (const file of state.sourceImport.archive.files) { verifiedSourceBytes += sourceBytes(state.sourceImport.archive, file.path).length; verifiedSourceFiles++; }
  for (const file of state.sourceImport.archive.baselineFiles || []) { verifiedSourceBytes += sourceBytes({ files: [file] }, file.path).length; verifiedSourceFiles++; }
  const rawInput = 'OOC verification only: retain the exact current pause and resources. Do not play, advance time, draw dice or change any campaign record.';
  const context = buildConversationContext({ store: vStore, state, input: rawInput, model: 'compatibility-context-only', reasoningEffort: 'high' });
  assertCurrentPacket(context, state);
  assert.equal(context.input.at(-1).content, rawInput);
  for (const actor of [state.character, ...state.party]) {
    let start = 0, exact = '';
    do { const part = readCampaignContextTool({ store: vStore, state, name: 'campaign_record_read', args: { collection: 'actor', id: actor.id, start, maxChars: 24000 } }); exact += part.text; start = part.nextStart; } while (start !== null);
    assert.deepEqual(JSON.parse(exact), actor);
  }
  assert.equal(hash(vStore._exportPayload(vId)), historicalPayload, 'Context and source reads must not write any table.');
  assert.deepEqual(preservation(vStore.load(vId)), historicalPreservation);
  const originalEventCount = vStore.events(vId).length, originalHistoryCount = vStore.history(vId, 100000).length;
  close(vStore);
  vStore = track(new CampaignStore(vDirectory, { readOnly: true }));
  assert.equal(hash(vStore._exportPayload(vId)), historicalPayload, 'Reopen must preserve every original database record.');
  assert.deepEqual(preservation(vStore.load(vId)), historicalPreservation);
  report.valenthia = {
    status: 'passed', readOnlyReopen: true, allHistoricalTablesUnchanged: true,
    preserved: historicalPreservation, archiveManifestSHA256: state.sourceImport.archive.manifestSha256,
    sourceCommit: state.sourceImport.archive.source.commit, sourceRevision: state.sourceImport.sourceRevision,
    verifiedSourceFiles, verifiedSourceBytes, partyActorsIncludingPlayer: 1 + state.party.length,
    actorsWithUnknownHP: [state.character, ...state.party].filter(actor => actor.hp === null).length,
    contextCharacters: JSON.stringify(context.input).length + context.instructions.length,
    contextCoverage: context.coverage, originalEventCount, originalHistoryCount,
    newGameplayEvents: 0, newConversationMessages: 0, providerCalls: 0,
    checks: ['Historical import and new read-only open retain the full inflated state and every original table.', 'All archived source blobs and baseline blobs pass their size, SHA-256 and Git blob checks.', 'Exact scene, pause, clock, party HP/resources/conditions and selected rules enter the new context.', 'All player and companion full records remain retrievable without clipping.', 'Unknown source HP remains unknown.', 'Context retrieval and restart preserve every original state and database hash.'],
  };
  close(vStore);

  // Historical fresh campaigns are also tested, including one old accepted
  // fixture event, a note, settings and saved receipts. Only this synthetic
  // campaign receives a new open-DM continuation.
  const fixtureDirectory = join(temporary, 'historical-synthetic');
  const historicalStore = track(new oldStoreModule.CampaignStore(fixtureDirectory));
  const historicalGame = new oldGameModule.GameService({ store: historicalStore, content: oldContentModule.loadBundledContent() });
  const fixtureId = historicalGame.createCampaign({ name: 'Historical compatibility fixture', characterName: 'Synthetic player', starterId: 'fighter', delegateDice: false }).id;
  const initial = historicalStore.load(fixtureId), changed = clone(initial), oldRequestId = 'historical-fixture-turn';
  changed.revision++;
  changed.known.facts.push({ id: 'historical-fixture-fact', text: 'Synthetic historical note: the seal belongs to the ferryman.', certainty: 'reported' });
  historicalStore.beginRequest(fixtureId, { requestId: oldRequestId, expectedRevision: 0, input: 'Synthetic old conversation fixture.', command: { kind: 'chat', intentVersion: 1 } });
  historicalStore.receipt(fixtureId, oldRequestId, 'historical-fixture-receipt', { kind: 'synthetic-test-evidence' }, () => ({ fixtureOnly: true, event: 'historical synthetic record' }));
  historicalStore.commit(fixtureId, { requestId: oldRequestId, expectedRevision: 0, state: changed, evidence: { fixtureOnly: true, gameplayChanged: true }, assistant: 'Synthetic historical response, not real campaign play.', changed: true });
  historicalStore.saveNote(fixtureId, { id: 'historical-note', title: 'Fixture note', body: 'The ferryman might know more; this is a hypothesis.', tags: ['fixture'], expectedRevision: 0 });
  historicalStore.savePreferences(fixtureId, { fixtureOnly: true, panel: 'notes' });
  const fixtureBefore = historicalStore._exportPayload(fixtureId), fixtureStateBefore = historicalStore.load(fixtureId);
  const fixtureExport = join(temporary, 'historical-fixture.sdndsave');
  historicalStore.exportCampaign(fixtureId, fixtureExport);
  close(historicalStore);

  const restoredDirectory = join(temporary, 'portable-restore');
  const restoredStore = track(new CampaignStore(restoredDirectory));
  const restoredId = restoredStore.importCampaign(fixtureExport).id;
  assert.deepEqual({ ...restoredStore.load(restoredId), id: fixtureId }, fixtureStateBefore);
  assert.equal(restoredStore.request(restoredId, oldRequestId).result.assistant, 'Synthetic historical response, not real campaign play.');
  assert.deepEqual(restoredStore.notes(restoredId).map(({ updatedAt, ...note }) => note), [{ id: 'historical-note', title: 'Fixture note', body: 'The ferryman might know more; this is a hypothesis.', tags: ['fixture'], revision: 1 }]);
  close(restoredStore);

  let currentStore = track(new CampaignStore(fixtureDirectory));
  assert.equal(hash(currentStore._exportPayload(fixtureId)), hash(fixtureBefore), 'New writable startup must leave old records exact.');
  assert.deepEqual(currentStore.load(fixtureId), fixtureStateBefore);
  let networkCalls = 0;
  const worldRepository = new WorldRepository({ cacheDir: join(temporary, 'shared-cache'), fetchImpl: async () => { networkCalls++; throw new Error('Network is disabled in historical compatibility verification.'); } });
  const snapshot = await worldRepository.open({ offline: true });
  const place = fixtureStateBefore.scene.locationId || fixtureStateBefore.scene.id;
  const scriptedCalls = [
    { name: 'record_fiction', arguments: { operationId: 'compat-npc', eventJson: JSON.stringify({ kind: 'actor', id: 'compat-local-guide', name: 'Synthetic guide', description: 'A synthetic local guide used solely by this compatibility fixture.', locationId: place, visible: true, localFiction: true }), basis: 'Synthetic compatibility continuation: establish a present local NPC without changing old history.', sourceRefs: [] } },
    { name: 'record_fiction', arguments: { operationId: 'compat-dialogue', eventJson: JSON.stringify({ kind: 'dialogue', speakerId: 'compat-local-guide', statement: 'I can describe the road when you are ready.', audienceIds: [fixtureStateBefore.character.id] }), basis: 'The newly established synthetic NPC speaks independently in the current scene.', sourceRefs: [] } },
    { name: 'finish_turn', arguments: { pendingDecision: 'What do you ask the synthetic guide?', changed: true } },
  ];
  const provider = { calls: [], async respond(request) { this.calls.push(request); return this.calls.length === 1 ? providerResponse('', scriptedCalls) : providerResponse('The synthetic guide says, “I can describe the road when you are ready.” What do you ask?'); } };
  const service = new GameService({ store: currentStore, content: loadBundledContent(), provider, model: 'deterministic-compatibility-fixture', reasoningEffort: 'high', conversationMode: 'open', worldRepository });
  const newRequestId = 'new-open-compatibility-turn', newInput = '  I ask whether a local guide can tell me about the road.\nI wait for their answer.  ';
  await service.submit({ campaignId: fixtureId, requestId: newRequestId, expectedRevision: fixtureStateBefore.revision, input: newInput });
  const after = currentStore.load(fixtureId), newRequest = currentStore.request(fixtureId, newRequestId);
  assert.equal(newRequest.command.conversationVersion, 1);
  assert.equal(newRequest.input, newInput);
  assert.equal(after.revision, fixtureStateBefore.revision + 1);
  assert.equal(currentStore.events(fixtureId).length, fixtureBefore.accepted_events.length + 1);
  for (const key of ['character', 'party', 'clock', 'rules', 'initialization', 'contentSnapshot']) assert.deepEqual(after[key], fixtureStateBefore[key], `Synthetic continuation preserves existing ${key}.`);
  for (const fact of fixtureStateBefore.known.facts) assert.deepEqual(after.known.facts.find(row => row.id === fact.id), fact);
  assert.equal(after.world.actors.some(actor => actor.id === 'compat-local-guide'), true);
  assert.equal(after.known.facts.some(fact => fact.text === 'I can describe the road when you are ready.'), true);
  const currentPayload = currentStore._exportPayload(fixtureId);
  assert.deepEqual(currentPayload.accepted_events.slice(0, fixtureBefore.accepted_events.length), fixtureBefore.accepted_events);
  assert.deepEqual(currentPayload.transcript.slice(0, fixtureBefore.transcript.length), fixtureBefore.transcript);
  for (const table of ['notes', 'note_history', 'preferences']) assert.deepEqual(currentPayload[table], fixtureBefore[table]);
  assert.deepEqual(currentStore.receipts(fixtureId, oldRequestId), fixtureBefore.receipts.map(row => ({ operationId: row.operation_id, spec: JSON.parse(row.spec_json), result: JSON.parse(row.result_json), createdAt: row.created_at })));
  const afterHash = hash(after), eventCount = currentStore.events(fixtureId).length, providerCalls = provider.calls.length;
  await service.retry({ campaignId: fixtureId, requestId: newRequestId });
  assert.equal(provider.calls.length, providerCalls);
  assert.equal(currentStore.events(fixtureId).length, eventCount);
  close(currentStore);
  currentStore = track(new CampaignStore(fixtureDirectory, { readOnly: true }));
  assert.equal(hash(currentStore.load(fixtureId)), afterHash);
  assert.equal(currentStore.request(fixtureId, oldRequestId).result.assistant, 'Synthetic historical response, not real campaign play.');
  assert.equal(networkCalls, 0);
  report.historicalSynthetic = {
    status: 'passed', historicalVersion: report.baseline.version, priorRevision: fixtureStateBefore.revision,
    finalRevision: after.revision, historicalPayloadSHA256: hash(fixtureBefore), finalStateSHA256: afterHash,
    originalEventsPreserved: fixtureBefore.accepted_events.length, originalTranscriptRowsPreserved: fixtureBefore.transcript.length,
    portableRestore: true, newConversationVersion: 1, syntheticProviderCalls: providerCalls,
    sharedRevision: snapshot.pin.commit, networkCalls,
    checks: ['Actual 0.3.1 code creates the old campaign, event, transcript, receipt, note and preferences.', 'New startup and portable restore retain exact old state, records and original evidence.', 'The integrated open conversation accepts raw input and adds one synthetic NPC interaction as one event.', 'Character, party, clock, resources, selected rules and source definitions remain exact.', 'Retry does not repeat the provider or create another event.', 'Restart preserves the new result and every historical original.'],
  };
  close(currentStore);
  assert.equal(fileHash(savePath), originalFileHash, 'The original Valenthia backup must remain byte-for-byte unchanged.');
  report.inputBackup.unchanged = true;
  report.status = 'passed';
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  mkdirSync(dirname(markdownPath), { recursive: true });
  writeFileSync(markdownPath, `# Historical save compatibility verification

**Result: passed.** The actual historical implementation imported the existing Valenthia backup; the new implementation reopened that isolated database read-only, retained every original table and full state, and built the complete current DM context. No Valenthia play or conversation occurred.

| Evidence | Verified value |
| --- | --- |
| Historical desktop version | ${report.baseline.version} |
| Actual baseline commit | \`${BASELINE_COMMIT}\` |
| Actual baseline tree | \`${BASELINE_TREE}\` |
| Input backup | ${report.inputBackup.name} |
| Input backup SHA-256, unchanged after verification | \`${originalFileHash}\` |
| Source archive manifest SHA-256 | \`${report.valenthia.archiveManifestSHA256}\` |
| Source commit preserved | \`${report.valenthia.sourceCommit}\` |
| Archived and historical source blobs verified | ${report.valenthia.verifiedSourceFiles} |
| Source bytes independently checked | ${report.valenthia.verifiedSourceBytes} |
| Player and companion actors retained | ${report.valenthia.partyActorsIncludingPlayer} |
| Actors whose unknown HP remains unknown | ${report.valenthia.actorsWithUnknownHP} |
| Complete prompt characters, including instructions | ${report.valenthia.contextCharacters} |
| Current scene/mechanical values clipped | None |
| Valenthia gameplay events, messages, provider calls added | 0 / 0 / 0 |
| Network calls | 0 |

The context checks compare the exact pending decision, clock, authority, scene, combat, HP, AC, resources, conditions, effects, concentration, positions, rest counters, currency and actor exceptions against the historical state. Full inventory, spells, features, attacks and actor originals remain retrievable. Source files pass their byte length, SHA-256 and Git blob checks. Whole-state and every-table hashes remain unchanged after retrieval and reopening.

A separate **synthetic** campaign created by the actual historical code includes an accepted event, transcript, durable receipt, note and preferences. The new implementation opens its SQLite database and restores its portable export without losing those originals. One integrated open-DM continuation creates a synthetic local NPC and records that NPC’s dialogue as one new event. Existing character, party, clock, resources, rules and content definitions remain exact. Retry creates no duplicate event or provider call; reopening preserves both old and new records.

This verifies storage compatibility, context preservation and integrated protocol behavior. The provider replies for the synthetic continuation are deterministic fixtures; this is not a signed-in account or unscripted model-quality test. The actual Valenthia save is never submitted to a provider. All temporary databases are removed, and the supplied backup is never modified.

Reproduce with Node, Git and tar available:

\`\`\`sh
node scripts/verify-historical-compatibility.mjs --save /absolute/path/to/Valenthia-Desktop-0.3.0.sdndsave
\`\`\`

The script verifies the exact historical Git tree before loading its code and emits machine-readable evidence to \`test-results/historical-compatibility.json\`. The private backup is supplied separately and is not packaged or added to Git.
`, { mode: 0o600 });
  console.log(`PASS: actual historical saves, Valenthia context preservation and isolated new open conversation. Report: ${outputPath}`);
} finally {
  for (const store of stores) try { store.close(); } catch {}
  rmSync(temporary, { recursive: true, force: true });
  assert.equal(fileHash(savePath), originalFileHash, 'The supplied backup changed during verification.');
}
