import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { refreshPlayerView } from '../src/local-maintenance.mjs';

function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'sdw-maintenance-'));
  const store = new CampaignStore(directory);
  t.after(() => { try { store.close(); } catch {} rmSync(directory, { recursive: true, force: true }); });
  store.create({ schemaVersion: 1, id: 'fixture', name: 'Synthetic maintenance test', revision: 0,
    clock: { day: 1, minute: 480 }, pendingDecision: 'Synthetic unchanged choice',
    character: { id: 'hero', hp: 12 }, known: { facts: [] } });
  const service = { view: id => ({ ...store.load(id), journal: store.events(id).map(event => ({ requestId: event.requestId, revision: event.revision, text: event.assistant })) }) };
  return { directory, store, service };
}
function turn(store, id = 'fixture') {
  const state = store.load(id), requestId = 'turn:' + (state.revision + 1);
  store.beginRequest(id, { requestId, expectedRevision: state.revision, input: 'Synthetic event' });
  store.commit(id, { requestId, expectedRevision: state.revision, state: { ...state, revision: state.revision + 1 }, evidence: { fixture: true }, assistant: 'Synthetic event observed.' });
}

test('reconstruction covers current and older queued views without changing accepted state or time', t => {
  const { store, service } = setup(t); turn(store); turn(store); turn(store);
  const before = store.load('fixture'), history = store.history('fixture'), events = store.events('fixture');
  const result = refreshPlayerView({ store, service, campaignId: 'fixture' });
  assert.equal(result.maintenance.status, 'complete'); assert.equal(result.maintenance.completedCount, 3); assert.equal(result.maintenance.pendingCount, 0);
  assert.equal(result.view.revision, 3); assert.equal(result.view.journal.length, 3);
  for (const projection of store.projections('fixture')) {
    assert.equal(projection.status, 'complete'); assert.equal(projection.receipt.reconstructedAtRevision, 3);
    assert.equal(projection.receipt.coveredRevision, projection.revision); assert.deepEqual(projection.receipt.tasks, ['player-view','campaign-journal']);
  }
  assert.deepEqual(store.load('fixture'), before); assert.deepEqual(store.history('fixture'), history); assert.deepEqual(store.events('fixture'), events);
});

test('repeated refresh is idempotent and later acceptance covers only the new suffix', t => {
  const { store, service } = setup(t); turn(store);
  refreshPlayerView({ store, service, campaignId: 'fixture' });
  const original = store.projections('fixture')[0].receipt;
  assert.equal(refreshPlayerView({ store, service, campaignId: 'fixture' }).maintenance.completedCount, 0);
  turn(store);
  const next = refreshPlayerView({ store, service, campaignId: 'fixture' });
  assert.equal(next.maintenance.completedCount, 1); assert.deepEqual(store.projections('fixture')[0].receipt, original);
  assert.equal(store.projections('fixture')[1].receipt.reconstructedAtRevision, 2);
});

test('projection write failure reports pending separately and retries without replaying a turn', t => {
  const { store, service } = setup(t); turn(store); turn(store);
  const before = store.load('fixture'), events = store.events('fixture');
  let writes = 0;
  store.failureHook = stage => { if (stage === 'beforeCommit' && ++writes === 2) throw new Error('Injected projection write failure'); };
  const interrupted = refreshPlayerView({ store, service, campaignId: 'fixture' });
  assert.equal(interrupted.maintenance.status, 'pending'); assert.equal(interrupted.maintenance.completedCount, 1); assert.equal(interrupted.maintenance.pendingCount, 1);
  assert.equal(interrupted.view.revision, 2); assert.ok(interrupted.maintenance.error.message.includes('accepted campaign is preserved'));
  store.failureHook = null;
  const retry = refreshPlayerView({ store, service, campaignId: 'fixture' });
  assert.equal(retry.maintenance.status, 'complete'); assert.equal(retry.maintenance.completedCount, 1);
  assert.deepEqual(store.load('fixture'), before); assert.deepEqual(store.events('fixture'), events);
});

test('reconstruction failure or stale view never acknowledges queued work', t => {
  const { store } = setup(t); turn(store);
  assert.throws(() => refreshPlayerView({ store, service: { view() { throw new Error('Projection failed'); } }, campaignId: 'fixture' }), /Projection failed/);
  assert.throws(() => refreshPlayerView({ store, service: { view: () => ({ id: 'fixture', revision: 0, journal: [] }) }, campaignId: 'fixture' }), error => error.code === 'VIEW_STALE');
  assert.throws(() => refreshPlayerView({ store, service: { view: () => ({ id: 'fixture', revision: 1 }) }, campaignId: 'fixture' }), error => error.code === 'VIEW_INCOMPLETE');
  assert.equal(store.projections('fixture')[0].status, 'queued'); assert.equal(store.load('fixture').revision, 1);
});

test('imported queued coverage resumes locally without affecting the original or inventing elapsed time', t => {
  const { store, service, directory } = setup(t); turn(store); turn(store);
  const exported = join(directory, 'fixture.sdndsave'); store.exportCampaign('fixture', exported);
  const restored = store.importCampaign(exported);
  const before = store.load(restored.id), history = store.history(restored.id);
  const result = refreshPlayerView({ store, service, campaignId: restored.id });
  assert.equal(result.maintenance.completedCount, 2); assert.equal(result.maintenance.status, 'complete');
  assert.deepEqual(store.load(restored.id), before); assert.deepEqual(store.history(restored.id), history);
  assert.equal(store.projections('fixture').every(row => row.status === 'queued'), true);
});

test('initialization has no fabricated projection event or game-time advance', t => {
  const { store, service } = setup(t), before = store.load('fixture');
  const result = refreshPlayerView({ store, service, campaignId: 'fixture' });
  assert.equal(result.maintenance.status, 'complete'); assert.equal(result.maintenance.completedCount, 0);
  assert.deepEqual(store.events('fixture'), []); assert.deepEqual(store.projections('fixture'), []); assert.deepEqual(store.load('fixture'), before);
});

test('the completed turn view can be used once without skipping current revision and journal validation',t=>{
  const {store,service}=setup(t);
  const old=service.view('fixture');
  turn(store);
  const completedView=service.view('fixture');
  service.view=()=>assert.fail('Rebuilt the just-completed view');
  store.projections=()=>assert.fail('Loaded the entire completed projection history');
  const run=view=>refreshPlayerView({store,service,campaignId:'fixture',completedView:view});
  assert.throws(()=>run(old),{code:'VIEW_STALE'});
  assert.throws(()=>run({...completedView,id:'different'}),{code:'VIEW_STALE'});
  assert.throws(()=>run({...completedView,journal:null}),{code:'VIEW_INCOMPLETE'});
  assert.equal(store.queuedRevisions('fixture').length,1);
  assert.equal(run(completedView).view,completedView);
  assert.equal(store.queuedRevisions('fixture').length,0);
  assert.equal(run(completedView).maintenance.completedCount,0);
});
