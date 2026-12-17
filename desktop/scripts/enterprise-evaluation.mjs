// Disposable offline open-DM evaluation. Only the initial conditions and player
// messages are fixed. A separate agent answers the actual provider requests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { WorldRepository } from '../src/world-retrieval.mjs';
import { ProjectGuidance } from '../src/project-guidance.mjs';
import { VisualRepository } from '../src/visual-repository.mjs';
import { executeDMAdjudication } from '../src/dm-adjudication.mjs';
import { purseCopper } from '../src/purse.mjs';
import { AgentEvaluationProvider } from './agent-evaluation-provider.mjs';

assert.ok(process.argv[2], 'Supply a new private evaluation directory.');
const root = resolve(process.argv[2]);
const prior=process.argv.includes('--resume') ? JSON.parse(readFileSync(join(root,'evaluation.json'))) : null;
if(prior)assert.equal(prior.status,'failed','Only a failed trial may resume.');
else mkdirSync(root, { mode: 0o700 });
const save = (name, value) => writeFileSync(join(root, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
const provider = new AgentEvaluationProvider({ directory: join(root,prior?'provider-'+(1+(prior.retries?.length||0)):'provider') });
const offline = name => ({ cacheDir: join(root, name), fetchImpl: async () => { throw Error('Offline bundled references only.'); } });
const content = loadBundledContent();
const open = () => new CampaignStore(join(root, 'campaigns'));
let store = open();
const service = () => new GameService({ store, content, provider, model: 'actual-evaluator-agent', conversationMode: 'open',
  projectGuidance: new ProjectGuidance(offline('guidance')), worldRepository: new WorldRepository(offline('world')),
  visualRepository: new VisualRepository(offline('art')) });
let game = service();
const minute = state => state.clock.day * 1440 + state.clock.minute;
const owner = (state, id) => state.world.living.owners.find(o => o.id === id);
const wind = state => state.character.resources.find(pool => pool.id === 'secondWind');
const market = 'atlas.old-crown-market.2af116bc', quay = 'atlas.west-quay.801830b7';
const report = prior || { schemaVersion: 1, kind: 'offline-agent-enterprise-evaluation', status: 'running', startedAt: new Date().toISOString(),
  limitations: ['Synthetic NPCs, opening balances, prior work, street timings and message in transit. No campaign history imported.',
    'Offline bundled world, guidance and artwork. No signed-in transport, web images or network timing.'], stages: [] };
const earlier=prior?.providerCalls||[];
if(prior){
  (report.retries ||= []).push({error:report.error,ended:report.finishedAt,request:report.stages.at(-1).requestId});
  delete report.error;delete report.finishedAt;report.status='running';
}
const checkpoint = () => save('evaluation.json', { ...report, providerCalls: [...earlier,...provider.calls] });

// The setup follows living-world.test.mjs. Build yesterday's completed batch
// and today's still-undelivered report inside a new revision-zero snapshot.
async function seed() {
  const base = store.load(game.createCampaign({ name: 'Control', characterName: 'Meri', starterId: 'fighter', delegateDice: true }).id);
  const state = structuredClone(base);
  state.id = randomUUID(); state.lineageId = randomUUID(); state.name = 'The last five loaves';
  state.initialization = { ...state.initialization, campaignName: state.name, fixtureOnly: true,
    note: 'Synthetic opening balances and NPC history. No starter adventure deadlines. Second Wind begins depleted.' };
  state.world.schemes = [];
  wind(state).current = 0;
  assert.equal(state.rules.homebrew.preset, 'standard-2014');
  assert.ok(content.adventure.publicRestSites.some(s => s.locationId === state.scene.id && s.safeShortRest));
  for (const id of [market, quay]) assert.ok(state.known.locations.some(l => l.id === id));
  const source = 'fixture:market';
  const ctx = { id: state.id, request: { requestId: 'fixture-market' }, base, state, content, openDM: true, modern: true,
    evidence: { operations: [], outcomes: [], rolls: [], sources: [{ id: source, kind: 'synthetic-initialization' }] } };
  const setup = (operationId, event, basis) => executeDMAdjudication(game, ctx, 'record_fiction', {
    operationId, eventJson: JSON.stringify(event), sourceRefs: [source], basis: 'Synthetic setup. ' + basis });
  const actor = (id, name, locationId, description, motive) => setup(id,
    { kind: 'actor', id, name, locationId, description, motive, visible: false, localFiction: true }, description);
  await actor('baker', 'Pella', market, 'A baker with a floury handprint on her apron.', 'Sell the last batch and find out when her flour will arrive.');
  await actor('porter', 'Brin', quay, 'A porter at the bonded stores.', 'Keep the market bakers informed about grain deliveries.');
  const nextDue = minute(state) + 1440;
  const job = { kind: 'undertaking', scope: 'local', steps: 1, effort: 1, nextDue };
  await setup('batch', { ...job, id: 'bakery', actorId: 'baker', sector: 'estate', name: 'Pella’s bread stall',
    goal: 'Bake one batch of plum loaves.', constraint: 'Only five tins available.',
    business: { product: 'Plum loaf', unitCp: 20, outputPerDay: 5, capacity: 5, wagesCp: 25, upkeepCp: 5, taxBps: 1000 } },
    'One batch of five plum loaves priced at two silver each.');
  await setup('cargo', { ...job, id: 'flour', actorId: 'porter', sector: 'economic', name: 'Quayside inspection',
    goal: 'Count dry flour sacks for the market after the rain.', constraint: 'Inspect the covers and count by hand.' },
    'Brin is checking the consignment at West Quay.');
  state.clock.day++; // Fixture date only. The actual trial begins after this setup.
  state.scene.clock = structuredClone(state.clock);
  const review = (id, basis) => setup('finish-' + id, { kind: 'review', id, action: 'attempt', expectedNextDue: nextDue, nextDue: null }, basis);
  await review('bakery', 'The final batch is out of the oven. The stall remains open for sales.');
  const cargo = await review('flour', 'Brin counted six dry sacks under the blue tarp at West Quay.');
  await setup('notice', { kind: 'news', id: 'flour-count', speakerId: 'porter', locationId: quay, channel: 'dispatch',
    statement: 'Six sacks of flour stayed dry under the blue tarp at West Quay.', sourceEventId: cargo.eventId }, 'Firsthand tally for Pella.');
  await setup('runner', { kind: 'dispatch', id: 'market-post', newsId: 'flour-count', recipientId: 'baker', mode: 'road', minutes: 60 },
    'An hour on the regular delivery round from West Quay to Old Crown Market.');
  state.known.facts.push({ id: 'market-sign', certainty: 'reported', sourceReferences: [source],
    text: 'A market handbill advertises Pella’s plum loaves for 2 sp each at Old Crown Market in Orsaven. The public walk there from North Quay takes 25 minutes. Bakers await word on the West Quay flour shipment.' });
  state.pendingDecision = state.scene.pendingDecision = 'You are at North Quay in Orsaven. How do you want to spend the morning?';
  assert.deepEqual(ctx.evidence.rolls, []);
  assert.equal(owner(state, 'bakery').status, 'completed');
  assert.equal(owner(state, 'bakery').business.stock, 5);
  assert.equal(owner(state, 'market-post').nextDue, minute(state) + 60);
  assert.ok(!JSON.stringify(state.known).includes('blue tarp'));
  store.create(state);
  assert.equal(store.events(state.id).length, 0);
  save('initial-state.json', store.load(state.id));
  return state.id;
}

const stages = [
  ['rest', 'I take a short rest on the guarded bench here at North Quay. I just want a quiet hour, no Hit Dice.'],
  ['walk', 'I take the 25-minute walk through Orsaven to Old Crown Market and look for Pella’s bread stall. Can I see the city map along the way? I’m only looking for now.'],
  ['purchase', 'If Pella is selling at the advertised price, I buy exactly five plum loaves for one gold total. Otherwise I keep my money.'],
  ['news', 'I ask Pella, “Any word yet from West Quay about the flour? Should I be saving the crumbs?” I listen without making any promises.'],
  ['recall', 'OOC: After reopening the save, where am I, how much time passed, what did I buy and how much coin do I have left? What have I actually heard about the shipment? Leave the scene paused.']
];
try {
  const id = report.id ||= await seed();
  const initial = JSON.parse(readFileSync(join(root,'initial-state.json')));
  save('handoff.json', { queue: provider.directory, instruction: 'Use only each queued request, its tools and instructions. Do not read the test or report.' });
  console.log('Agent queue:', provider.directory);
  for (const [name, input] of stages) {
    const pending=report.stages.find(entry=>entry.name===name);
    if (pending?.status==='committed') continue;
    if (pending)assert.equal(pending.input,input);
    const before = store.load(id), requestId = pending?.requestId || randomUUID();
    const entry = pending || { name, input, requestId, beforeRevision: before.revision, status: 'running' };
    if(!pending)report.stages.push(entry);
    checkpoint();
    if (name === 'recall') {
      store.close(); store = open(); game = service();
      assert.deepEqual(store.load(id), before);
      entry.restartVerified = true;
    }
    const view = await game.submit({ campaignId: id, requestId, expectedRevision: before.revision, input });
    const request = store.request(id, requestId), after = store.load(id), evidence = request.result.evidence;
    const book = owner(after, 'bakery').business;
    Object.assign(entry, { status: request.status, afterRevision: after.revision, assistant: request.result.assistant || view.transcript.at(-1)?.content,
      toolNames: store.receipts(id, requestId).filter(r => r.operationId.startsWith('tool:open-dm:')).map(r => r.spec.name),
      rolls: evidence.rolls, sourceReferences: evidence.sources, pendingDecision: after.pendingDecision, location: after.scene.id,
      elapsedMinutes: minute(after) - minute(before), secondWind: wind(after).current, purseCp: purseCopper(after.character),
      stock: book.stock, cashCp: book.cashCp, salesCp: book.salesCp, post: owner(after, 'market-post').status });
    save(name + '.json', { entry, request, state: after }); checkpoint();
    assert.equal(request.status, 'committed');
    assert.equal(request.command.conversationVersion, 1);
    assert.deepEqual(after.rules, initial.rules);
    if (name !== 'purchase') assert.deepEqual(after.character.currency, before.character.currency);
    if (name === 'recall') assert.deepEqual(after, before);
    if (['rest', 'walk'].includes(name)) assert.doesNotMatch(JSON.stringify([entry.assistant, after.known]), /blue tarp/i);
    console.log('Committed', name, after.revision);
  }
  const final = store.load(id), [rest, walk, sale] = report.stages;
  save('final-state.json', final);
  const sold = final.world.living.ledger.filter(row => row.id === 'bakery' && row.buyerId === final.character.id);
  const delivery = owner(final, 'market-post'), disclosure = final.world.news.find(row => row.id === 'flour-count').disclosure;
  report.coverage = {
    rested: rest.elapsedMinutes === 60 && rest.secondWind === 1,
    walked: walk.elapsedMinutes === 25 && walk.location === market,
    mapToolUsed: walk.toolNames.includes('show_visual'),
    paidOnce: sold.length === 1 && sold[0].quantity === 5 && sale.purseCp === purseCopper(initial.character) - 100 &&
      sale.stock === 0 && sale.cashCp === 100 && sale.salesCp === 100 &&
      final.character.inventory.some(i => i.id === sold[0].itemId && i.quantity === 5 && i.ownerId === final.character.id),
    delayedDelivery: delivery.status === 'delivered' && delivery.lastOutcome.due === minute(initial) + 60,
    reportedNews: disclosure?.speakerId === 'baker' && disclosure.source === delivery.lastOutcome?.eventId &&
      final.known.facts.some(f => f.sourceEventId === disclosure.eventId && f.certainty === 'reported')
  };
  report.status = 'completed';
  console.log('Evaluation coverage:', report.coverage);
} catch (error) {
  report.status = 'failed'; report.error = { code: error.code, message: error.message }; throw error;
} finally {
  report.finishedAt = new Date().toISOString(); checkpoint(); store.close();
}
