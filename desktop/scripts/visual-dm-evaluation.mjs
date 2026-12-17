// Test-only real-model queue adapter. No scripted DM answers and no account tokens.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { VisualRepository } from '../src/visual-repository.mjs';
import { ProjectGuidance } from '../src/project-guidance.mjs';
import { ReferenceImages } from '../src/reference-images.mjs';
import { publicVisualAttachments, visualNotes } from '../src/visual-delivery.mjs';
import { AgentEvaluationProvider } from './agent-evaluation-provider.mjs';

const directory = process.argv[2] && resolve(process.argv[2]);
if (!directory) throw new Error('Supply a fresh isolated visual-evaluation directory.');
mkdirSync(directory, { recursive: true, mode: 0o700 });
if (existsSync(join(directory, 'evaluation.json'))) throw new Error('Choose a new directory; prior evidence must not be overwritten.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const sourceNames = ['game.mjs','open-dm.mjs','open-dm-bridge.mjs','visual-delivery.mjs','visual-repository.mjs','reference-images.mjs','project-guidance.mjs','conversation-context.mjs','store.mjs'];
const sourceHashes = () => Object.fromEntries(sourceNames.map(name => [name, hash(readFileSync(join(root, 'src', name)))]));
const launchHashes = sourceHashes(), network = [];
const save = (name, data) => writeFileSync(join(directory, name), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
const provider = new AgentEvaluationProvider({ directory: join(directory, 'provider'), timeoutMs: 10 * 60 * 1000 });
const offline = async () => { throw new Error('This check uses verified bundled world/atlas/guidance revisions; no remote campaign access.'); };
const references = new ReferenceImages({ cacheDir: join(directory, 'references'), fetchImpl: async (url, options) => { assert.equal(options.method, 'GET'); assert.equal(options.headers.Authorization, undefined); network.push({ origin: new URL(url).origin, path: new URL(url).pathname }); return fetch(url, options); } });
const visualRepository = new VisualRepository({ cacheDir: join(directory, 'visuals'), fetchImpl: offline });
const projectGuidance = new ProjectGuidance({ cacheDir: join(directory, 'guidance'), fetchImpl: offline });
const worldRepository = new WorldRepository({ cacheDir: join(directory, 'world'), fetchImpl: offline });
const content = loadBundledContent();
let store = new CampaignStore(join(directory, 'campaigns'));
const service = () => new GameService({ store, content, provider, model: 'actual-independent-evaluator', conversationMode: 'open', worldRepository, visualRepository, projectGuidance, referenceImages: references });
let game = service();
const id = game.createCampaign({ name: 'Mira visual evaluation', characterName: 'Mira', starterId: 'fighter', delegateDice: false }).id;
const otherId = game.createCampaign({ name: 'Foreign save control', characterName: 'Corin', starterId: 'wizard', delegateDice: false }).id;
const initial = store.load(id), other = store.load(otherId);
const report = { schemaVersion: 1, kind: 'actual-agent-driven-visual-runtime-evaluation', status: 'running', directory, campaignId: id, characterName: initial.character.name, launchSourceHashes: launchHashes, startedAt: new Date().toISOString(), stages: [], limitations: ['A fresh independent model agent answers queued production prompts; no DM answers are prewritten.', 'Not a signed-in ChatGPT Responses session or actual network token-stream test.', 'Only newly created synthetic local campaigns are used. No Valenthia save or remote writer is opened.', 'World, atlas and guidance use their verified bundled pins. Public Commons image search may use real unauthenticated GET requests.', 'Source hashes identify modules loaded at launch; later code edits are disclosed separately.'] };
const stages = [
  { name: 'new-player-first-scene', input: 'I pause to look around North Quay. Describe what I can actually see and include a fitting existing visual reference. Do not speak for Mira, spend anything, accept a job, or move me elsewhere.' },
  { name: 'approved-city-map-reference', input: 'OOC: Please show me the approved Orsaven city map as an image in this chat. This is a reference request only, not travel or new in-character knowledge.', unchanged: true },
  { name: 'ordinary-object-reference-after-restart', input: 'OOC: Show an existing illustrative image of a coiled hemp rope if a fitting one is available. This is only a visual reference: do not add a rope to my inventory or create a played event. If you cannot retrieve a fitting picture, say so accurately and continue.', unchanged: true, restart: true }
];
save('evaluation.json', report);
save('handoff.json', { queue: provider.directory, instructions: 'The independent driver reads only queued request instructions/input/tools and writes fresh model responses. Do not read this runner, assertions or evaluation report.' });
console.log(`Agent queue: ${provider.directory}`);
try {
  for (const stage of stages) {
    if (stage.restart) { const before = store.load(id); store.close(); store = new CampaignStore(join(directory, 'campaigns')); game = service(); assert.deepEqual(store.load(id), before); }
    const before = store.load(id), requestId = randomUUID(), entry = { name: stage.name, input: stage.input, requestId, beforeRevision: before.revision, status: 'running' };
    report.stages.push(entry); save('evaluation.json', report);
    await game.submit({ campaignId: id, requestId, expectedRevision: before.revision, input: stage.input });
    const request = store.request(id, requestId), after = store.load(id), evidence = request.result.evidence;
    assert.equal(request.status, 'committed'); assert.equal(request.command.conversationVersion, 1);
    assert.equal(after.character.name, 'Mira'); assert.equal(after.sourceImport, undefined);
    assert.deepEqual(after.character.resources, before.character.resources); assert.deepEqual(after.character.currency, before.character.currency); assert.deepEqual(after.character.inventory, before.character.inventory);
    assert.deepEqual(store.load(otherId), other);
    if (stage.unchanged) assert.deepEqual(after, before, 'OOC visual requests must not change accepted gameplay state.');
    const images = publicVisualAttachments(evidence), notices = visualNotes(evidence);
    if (stage.name === 'approved-city-map-reference') assert.ok(images.some(image => image.assetId === 'atlas:city:orsaven'), 'The actual map request must attach the approved city image.');
    if (stage.name === 'ordinary-object-reference-after-restart') assert.ok(images.length || notices.length, 'The reference request needs a real image or honest unavailable notice.');
    for (const image of images) {
      const stored = store.getMedia(id, image.sha256); assert.equal(hash(stored.data), image.sha256); assert.equal(store.hasMedia(otherId, image.sha256), false);
    }
    Object.assign(entry, { status: 'committed', afterRevision: after.revision, assistant: request.result.assistant, images, notices, toolNames: store.receipts(id, requestId).filter(row => row.operationId.startsWith('tool:open-dm:')).map(row => row.spec.name), rolls: evidence.rolls, stateHash: hash(after), sourceReferences: evidence.sources });
    save(`${stage.name}.json`, { entry, request }); save('evaluation.json', report);
    console.log(`Committed ${stage.name}: ${images.length} images, ${notices.length} notices`);
  }
  report.status = 'completed'; report.finalRevision = store.load(id).revision;
} catch (error) {
  report.status = 'failed'; report.error = { code: error.code || null, message: error.message }; process.exitCode = 1;
} finally {
  const current = sourceHashes(); report.sourceComparison = { launch: launchHashes, current, changedAfterLaunch: sourceNames.filter(name => current[name] !== launchHashes[name]) };
  report.providerCalls = provider.calls; report.publicImageRequests = network; report.finishedAt = new Date().toISOString(); save('evaluation.json', report); store.close();
  console.log(JSON.stringify({ status: report.status, stages: report.stages.map(row => ({ name: row.name, status: row.status })), error: report.error, report: join(directory, 'evaluation.json') }));
}
