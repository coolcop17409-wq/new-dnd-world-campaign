import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomInt, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { CampaignStore, json } from '../src/store.mjs';

const modulePath = fileURLToPath(new URL('../src/store.mjs', import.meta.url));
const fixture = id => ({ schemaVersion: 1, id, name: 'Synthetic storage fixture', revision: 0,
  content: { id: 'fixture', version: '1', sha256: '0'.repeat(64) }, contentSnapshot: { assets: [{ id: 'map', data: '<svg/>', sha256: 'fixture-only' }] },
  rules: { edition: '2014' }, clock: { day: 1, minute: 480 }, pendingDecision: 'Fixture decision',
  character: { id: 'hero', name: 'Fixture', hp: 12, resource: 2 }, scene: { mapId: 'map', markers: [] },
  known: { facts: [] }, world: { private: 'fixture secret' }, combat: null });
const throwsCode = (fn, code) => assert.throws(fn, error => error?.code === code);
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sdw-store-test-'));
  const stores = [];
  t.after(() => { for (const store of stores) { try { store.close(); } catch {} } rmSync(dir, { recursive: true, force: true }); });
  const open = (options = {}) => { const s = new CampaignStore(dir, options); stores.push(s); return s; };
  return { dir, open, store: open() };
}
function start(store, id = 'one', requestId = 'turn-1') { return store.beginRequest(id, { requestId, expectedRevision: store.load(id).revision, input: 'Synthetic requested action', command: { kind: 'fixture' } }); }
function finish(store, id = 'one', requestId = 'turn-1') {
  const state = store.load(id), expectedRevision = state.revision;
  return store.commit(id, { requestId, expectedRevision, state: { ...state, revision: expectedRevision + 1, character: { ...state.character, resource: state.character.resource - 1 } }, evidence: { basis: 'synthetic-test-only' }, assistant: 'Synthetic fixture response.' });
}

test('reopening checks canonical state and rejects unsafe fields even outside the committed hash',t=>{
  const {store,open}=setup(t);
  const s=fixture('one');
  s.world.test={'2':'β','10':'\n😀','z':1,'1e3':'quote " and slash \\'};
  store.create(s);start(store);finish(store);
  const initial=store.db.prepare('SELECT result_json FROM requests').get().result_json;
  const rewrite=value=>store.db.prepare('UPDATE requests SET result_json=?').run(value);
  const asObject=JSON.parse(initial);
  rewrite(JSON.stringify(Object.fromEntries(Object.entries(asObject).reverse())));
  assert.deepEqual(open({readOnly:true}).load('one').world.test,s.world.test);
  for(const [key,code]of [['authorization','CREDENTIAL_DATA'],['__proto__','INVALID_DATA'],['constructor','INVALID_DATA']]){
    rewrite(JSON.stringify({...asObject,extra:[{[key]:'prohibited'}]}));
    throwsCode(()=>open({readOnly:true}),code);
  }
  rewrite(initial.replace('"saved":true','"saved":1e999'));
  throwsCode(()=>open({readOnly:true}),'INVALID_DATA');
  rewrite(initial);
  assert.throws(()=>store.db.exec("UPDATE accepted_events SET state_json=' '||state_json"),/immutable/);
  rewrite(JSON.stringify({...asObject,state:{...asObject.state,revision:2}}));
  throwsCode(()=>open({readOnly:true}),'CORRUPT_EXPORT');
});

test('independent campaigns use separate state, requests, notes and history', t => {
  const { store } = setup(t);
  store.create(fixture('one')); store.create(fixture('two'));
  start(store); finish(store);
  store.saveNote('one', { id: 'note-1', title: 'Hypothesis', body: 'I suspect the captain.', tags: ['suspect'], expectedRevision: 0 });
  assert.equal(store.load('one').revision, 1);
  assert.equal(store.load('two').character.resource, 2);
  assert.equal(store.history('two').length, 0);
  assert.equal(store.notes('two').length, 0);
  assert.deepEqual(store.load('one').known.facts, []);
});

test('deletion is atomic, scoped by campaign ID and revision, and preserves shared originals and backups', t => {
  const {store,open,dir}=setup(t);
  for(const id of ['one','two']){
    store.create({...fixture(id),sourceImport:{archive:{id}}});
    start(store,id);
    store.receipt(id,'turn-1','observation',{kind:'test'},()=>({value:id}));
    finish(store,id);
    store.saveNote(id,{id:'memo',title:'For later',body:id,tags:[],expectedRevision:0});
  }
  const backup=join(dir,'one.sdndsave');
  store.exportCampaign('one',backup);
  const retained=store._exportPayload('two');
  start(store,'one','unfinished');
  throwsCode(()=>store.deleteCampaign('one',0),'STALE_REVISION');
  throwsCode(()=>store.deleteCampaign('missing',1),'CAMPAIGN_MISSING');
  store.failureHook=stage=>{if(stage==='beforeCommit')throw Error('interrupted');};
  throwsCode(()=>store.deleteCampaign('one',1),'STORE_FAILURE');
  store.failureHook=null;
  assert.equal(store.events('one').length,1);
  assert.throws(()=>store.db.exec('DELETE FROM accepted_events'),/immutable/);
  store.deleteCampaign('one',1);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM immutable_objects').get().n,2);
  for(const table of ['receipt_intents','receipts','accepted_events','transcript','notes','note_history','preferences','projections','media_assets','requests','turn_timings']){
    assert.equal(store.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE campaign_id=?`).get('one').n,0);
  }
  assert.throws(()=>store.db.exec('DELETE FROM transcript'),/immutable/);
  assert.throws(()=>store.db.exec('DELETE FROM immutable_objects'),/immutable/);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(),[]);
  store.close();
  const reopened=open();
  assert.deepEqual(reopened._exportPayload('two'),retained);
  assert.deepEqual(reopened.list().map(c=>c.id),['two']);
  const restored=reopened.importCampaign(backup);
  assert.equal(reopened.history(restored.id).length,2);
  reopened.deleteCampaign(restored.id,1);
  reopened.deleteCampaign('two',1);
  assert.equal(reopened.db.prepare('SELECT COUNT(*) AS n FROM immutable_objects').get().n,0);
});

test('an accepted request is idempotent and cannot be replaced with another result', t => {
  const { store } = setup(t); store.create(fixture('one')); start(store);
  const original = finish(store), payload = { requestId: original.requestId, expectedRevision: 0, ...original };
  assert.deepEqual(store.commit('one', payload), original);
  assert.equal(store.events('one').length, 1); assert.equal(store.history('one').length, 2);
  throwsCode(() => store.commit('one', { ...payload, assistant: 'Different outcome' }), 'COMMIT_COLLISION');
  throwsCode(() => store.beginRequest('one', { requestId: 'turn-1', expectedRevision: 0, input: 'Different' }), 'REQUEST_COLLISION');
});

test('durable requests and genuine executed RNG receipts survive a failed response and restart', t => {
  const { store, open } = setup(t); store.create(fixture('one')); start(store);
  let executions = 0;
  const roll = store.receipt('one', 'turn-1', 'dice:check:1', { count: 1, sides: 20, modifier: 2, dc: 14 }, () => ({ faces: [randomInt(1, 21)], executions: ++executions }));
  store.failRequest('one', 'turn-1', { code: 'DISCONNECTED', message: 'Connection interrupted.' });
  store.close();
  const resumed = open();
  assert.equal(resumed.pending('one')[0].status, 'failed');
  assert.equal(resumed.load('one').revision, 0);
  assert.deepEqual(resumed.receipt('one', 'turn-1', 'dice:check:1', { count: 1, sides: 20, modifier: 2, dc: 14 }, () => { executions++; return {}; }), roll);
  assert.equal(executions, 1);
  throwsCode(() => resumed.receipt('one', 'turn-1', 'dice:check:1', { sides: 20, dc: 9 }, () => ({})), 'RECEIPT_COLLISION');
  throwsCode(() => resumed.abandonRequest('one', 'turn-1'), 'RECOVERY_REQUIRED');
});

test('a failed receipt write cannot silently execute or roll the operation again', t => {
  const { store, open } = setup(t); store.create(fixture('one')); start(store);
  let executed = 0, transactions = 0;
  store.failureHook = stage => { if (stage === 'beforeCommit' && ++transactions === 2) throw Object.assign(new Error('database or disk is full'), { code: 'ERR_SQLITE_ERROR' }); };
  throwsCode(() => store.receipt('one', 'turn-1', 'dice:uncertain', { sides: 20 }, () => { executed++; return { faces: [randomInt(1, 21)] }; }), 'STORAGE_UNAVAILABLE');
  store.failureHook = null; store.close();
  const resumed = open();
  throwsCode(() => resumed.receipt('one', 'turn-1', 'dice:uncertain', { sides: 20 }, () => { executed++; return { faces: [1] }; }), 'OPERATION_UNCERTAIN');
  throwsCode(() => resumed.abandonRequest('one', 'turn-1'), 'RECOVERY_REQUIRED');
  throwsCode(() => finish(resumed), 'OPERATION_UNCERTAIN');
  assert.equal(executed, 1); assert.equal(resumed.load('one').revision, 0);
});

test('state cannot be changed outside its accepted evidence even with a recalculated state checksum', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); start(store); finish(store); store.close();
  const db = new DatabaseSync(join(dir, 'campaigns.sqlite'));
  const row = db.prepare('SELECT state_json FROM campaigns').get(); const state = JSON.parse(row.state_json); state.character.resource = 99;
  const encoded = json(state); db.prepare('UPDATE campaigns SET state_json=?,state_hash=?').run(encoded, createHash('sha256').update(encoded).digest('hex')); db.close();
  throwsCode(() => new CampaignStore(dir), 'CORRUPT_SAVE');
});

test('pending exclusivity and expected revisions protect competing database handles', t => {
  const { store, open } = setup(t); store.create(fixture('one'));
  const other = open(); start(store);
  throwsCode(() => other.beginRequest('one', { requestId: 'competing', expectedRevision: 0, input: 'other action' }), 'PENDING_REQUEST');
  finish(store);
  throwsCode(() => other.beginRequest('one', { requestId: 'competing', expectedRevision: 0, input: 'other action' }), 'STALE_REVISION');
  assert.equal(other.load('one').revision, 1);
});

test('failed request keeps ownership until retry or explicit receipt-free withdrawal', t => {
  const { store } = setup(t); store.create(fixture('one')); start(store);
  store.failRequest('one', 'turn-1', { code: 'NO_ACCOUNT', message: 'Connect ChatGPT.' });
  throwsCode(() => store.beginRequest('one', { requestId: 'next', expectedRevision: 0, input: 'next' }), 'PENDING_REQUEST');
  store.abandonRequest('one', 'turn-1');
  assert.equal(store.pending('one').length, 0);
  start(store, 'one', 'next'); finish(store, 'one', 'next');
  assert.equal(store.load('one').revision, 1);
});

test('manual dice continuation preserves only bounded allowlisted error details', t => {
  const { store } = setup(t); store.create(fixture('one')); start(store);
  const result = store.failRequest('one', 'turn-1', { code: 'PLAYER_ROLL_REQUIRED', message: 'Enter your check.', details: {
    operationId: 'roll:check', purpose: 'Athletics check', sides: 20, count: 1, modifier: 3, dc: 12,
    accessToken: 'never-persist', private: 'not part of the prompt', shell: 'unrelated' } });
  assert.deepEqual(result.error.details, { operationId: 'roll:check', purpose: 'Athletics check', sides: 20, count: 1, modifier: 3, dc: 12 });
  const ordinary = store.failRequest('one', 'turn-1', { code: 'NETWORK', message: 'Offline', details: { operationId: 'roll:check' } });
  assert.equal(ordinary.error.details, undefined);
});

test('out-of-character exchange persists transcript without game events or revision', t => {
  const { store } = setup(t); store.create(fixture('one')); start(store);
  const state = store.load('one');
  const result = store.commit('one', { requestId: 'turn-1', expectedRevision: 0, state, changed: false, assistant: 'An explanation.' });
  assert.equal(result.revision, 0); assert.equal(store.events('one').length, 0); assert.equal(store.history('one').length, 2);
  start(store, 'one', 'turn-2');
  throwsCode(() => store.commit('one', { requestId: 'turn-2', expectedRevision: 0, state: { ...state, pendingDecision: 'changed' }, changed: false, assistant: 'No' }), 'OOC_STATE_CHANGE');
});

test('state, transcript, accepted evidence and projection work commit atomically', t => {
  const { store } = setup(t); store.create(fixture('one')); start(store);
  store.failureHook = stage => { if (stage === 'beforeCommit') throw new Error('Injected storage failure'); };
  throwsCode(() => finish(store), 'STORE_FAILURE');
  store.failureHook = null;
  assert.equal(store.load('one').revision, 0); assert.equal(store.events('one').length, 0); assert.equal(store.history('one').length, 0); assert.equal(store.projections('one').length, 0);
  finish(store);
  assert.deepEqual(store.projections('one'), [{ revision: 1, status: 'queued', receipt: null }]);
  store.completeProjection('one', 1, { sourceRevision: 1, derived: 'journal' });
  assert.equal(store.load('one').revision, 1);
});

for (const crashAt of ['beforeCommit', 'afterCommit']) test(`process crash ${crashAt} recovers a whole prior or next state with stable receipts`, t => {
  const { store, dir, open } = setup(t); store.create(fixture('one')); store.close();
  const script = `import {CampaignStore} from ${JSON.stringify(pathToFileURL(modulePath).href)};
    import {writeSync} from 'node:fs';
    const s = new CampaignStore(${JSON.stringify(dir)});
    s.beginRequest('one',{requestId:'crash-turn',expectedRevision:0,input:'Synthetic crash test'});
    s.receipt('one','crash-turn','dice:1',{sides:20},()=>({faces:[13],fixture:true}));
    const state=s.load('one');
    s.failureHook=stage=>{if(stage===${JSON.stringify(crashAt)}) {
      writeSync(1,'CRASH_HOOK:'+stage+'\\n');
      try { process.kill(process.pid,'SIGKILL'); }
      catch { writeSync(1,'CRASH_KILL_FAILED\\n'); process.exit(98); }
      writeSync(1,'CRASH_KILL_RETURNED\\n'); process.exit(99);
    }};
    s.commit('one',{requestId:'crash-turn',expectedRevision:0,state:{...state,revision:1,pendingDecision:'next'},assistant:'Fixture crash response',evidence:{fixture:true}});
    writeSync(1,'CRASH_COMMIT_RETURNED\\n'); process.exit(97);`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(run.error, undefined, run.error?.message);
  // Reaching the selected transaction hook is essential: an import/startup error
  // is not a crash-recovery test. writeSync cannot be lost in a JS stream buffer.
  assert.equal(run.stdout, `CRASH_HOOK:${crashAt}\n`, run.stderr);
  assert.ok(![0,97,98,99].includes(run.status), `Child did not terminate abruptly: ${run.status}\n${run.stderr}`);
  if (process.platform === 'win32') {
    // Windows implements SIGKILL with TerminateProcess and may report an exit
    // status instead of a POSIX signal. Both must still show actual termination.
    assert.ok(run.signal === 'SIGKILL' || (run.signal === null && Number.isInteger(run.status) && run.status !== 0), `Expected forced process termination: ${JSON.stringify({signal:run.signal,status:run.status})}\n${run.stderr}`);
  } else assert.equal(run.signal, 'SIGKILL', run.stderr);
  const resumed = open();
  assert.equal(resumed.load('one').revision, crashAt === 'beforeCommit' ? 0 : 1);
  assert.equal(resumed.history('one').length, crashAt === 'beforeCommit' ? 0 : 2);
  assert.deepEqual(resumed.receipts('one','crash-turn')[0].result, { faces: [13], fixture: true });
  if (crashAt === 'afterCommit') assert.equal(resumed.request('one', 'crash-turn').status, 'committed');
});

test('portable export restores exact state, full evidence, notes, map preferences and pending receipts with a new identity', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); start(store); finish(store);
  store.saveNote('one', { id: 'n', title: 'Secret theory', body: 'A personal hypothesis', tags: ['map'], expectedRevision: 0 });
  store.savePreferences('one', { map: { zoom: 2, x: 40, y: 80 }, tab: 'notes' });
  start(store, 'one', 'turn-2'); store.receipt('one', 'turn-2', 'provider:round:0', { model: 'fixture', round: 0 }, () => ({ output: [{ type: 'function_call', id: 'call-1', name: 'inspect' }] }));
  const target = join(dir, 'portable.sdw.json');
  const exported = store.exportCampaign('one', target);
  assert.equal(exported.containsCredentials, false);
  const imported = store.importCampaign(target);
  assert.notEqual(imported.id, 'one');
  assert.deepEqual({ ...store.load(imported.id), id: 'one' }, store.load('one'));
  assert.deepEqual(store.events(imported.id), store.events('one'));
  assert.deepEqual(store.notes(imported.id), store.notes('one'));
  assert.deepEqual(store.preferences(imported.id), store.preferences('one'));
  assert.deepEqual(store.receipts(imported.id, 'turn-2'), store.receipts('one', 'turn-2'));
  assert.equal(store.load(imported.id).contentSnapshot.assets[0].data, '<svg/>');
  finish(store, imported.id, 'turn-2');
  assert.equal(store.load(imported.id).revision, 2); assert.equal(store.load('one').revision, 1);
  const second = join(dir, 'portable-again.json');
  store.exportCampaign(imported.id, second);
  assert.equal(store.importCampaign(second).revision, 2);
});

test('reused operation names stay scoped to their own request across reopen and export verification', t => {
  const {store,dir,open}=setup(t);
  store.create(fixture('one'));
  for(const id of ['first','second']){
    start(store,'one',id);
    store.receipt('one',id,'attack',{id},()=>({id}));
    finish(store,'one',id);
  }
  const save=join(dir,'valid.sdndsave'),bad=join(dir,'invalid.sdndsave');
  store.exportCampaign('one',save);
  const reopened=open({readOnly:true});
  assert.equal(reopened.load('one').revision,2);
  assert.equal(reopened.receipts('one','second')[0].result.id,'second');
  assert.equal(store.importCampaign(save).revision,2);
  const corrupt=change=>{
    const e=JSON.parse(readFileSync(save,'utf8'));
    change(e.payload);
    e.sha256=createHash('sha256').update(json(e.payload)).digest('hex');
    writeFileSync(bad,json(e));
    throwsCode(()=>store.importCampaign(bad),'CORRUPT_EXPORT');
    assert.equal(store.list().length,2);
  };
  corrupt(p=>{p.receipts[0].spec_json=p.receipts[1].spec_json});
  corrupt(p=>{p.receipts.pop()});
  corrupt(p=>{p.receipt_intents.push(p.receipt_intents[0])});
  corrupt(p=>{p.receipts.push(p.receipts[0])});
  corrupt(p=>{p.accepted_events[0].state_json=p.accepted_events[1].state_json});
  corrupt(p=>{p.accepted_events.push(p.accepted_events[0])});
  corrupt(p=>{p.transcript[0].revision=999});
});

test('tampered exports and incomplete accepted chains are rejected before any import', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); start(store); finish(store);
  const path = join(dir, 'valid.json'); store.exportCampaign('one', path);
  const envelope = JSON.parse(readFileSync(path, 'utf8'));
  envelope.payload.campaign.name = 'tampered';
  const damaged = join(dir, 'damaged.json'); writeFileSync(damaged, JSON.stringify(envelope));
  throwsCode(() => store.importCampaign(damaged), 'CORRUPT_EXPORT');
  envelope.payload.accepted_events = [];
  envelope.sha256 = createHash('sha256').update(json(envelope.payload)).digest('hex');
  writeFileSync(damaged, JSON.stringify(envelope));
  throwsCode(() => store.importCampaign(damaged), 'CORRUPT_EXPORT');
  assert.equal(store.list().length, 1);
});

test('application-specific content validation runs before import mutates the store', t => {
  const { store, dir } = setup(t); store.create(fixture('one'));
  const path = join(dir, 'export.json'); store.exportCampaign('one', path);
  assert.throws(() => store.importCampaign(path, { validateState: state => { assert.equal(state.content.id, 'fixture'); throw Object.assign(new Error('Content snapshot mismatch'), { code: 'CONTENT_INVALID' }); } }), e => e.code === 'CONTENT_INVALID');
  assert.equal(store.list().length, 1);
  throwsCode(() => store.importCampaign(path, { validateState: async () => true }), 'INVALID_VALIDATOR');
  assert.equal(store.list().length, 1);
});

test('import rejects hostile columns even with recalculated outer checksum', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); start(store);
  const path = join(dir, 'export.json'); store.exportCampaign('one', path);
  const envelope = JSON.parse(readFileSync(path, 'utf8'));
  envelope.payload.requests[0]['id) VALUES (1); DROP TABLE campaigns; --'] = 'x';
  envelope.sha256 = createHash('sha256').update(json(envelope.payload)).digest('hex');
  const hostile = join(dir, 'hostile.json'); writeFileSync(hostile, JSON.stringify(envelope));
  throwsCode(() => store.importCampaign(hostile), 'INVALID_EXPORT');
  assert.equal(store.list().length, 1);
});

test('credentials, prototype keys, unsupported schemas and non-JSON values cannot enter campaign data', t => {
  const { store } = setup(t);
  throwsCode(() => store.create({ ...fixture('one'), accessToken: 'never-store-this' }), 'CREDENTIAL_DATA');
  throwsCode(() => store.create({ ...fixture('one'), nested: { refresh_token: 'secret' } }), 'CREDENTIAL_DATA');
  throwsCode(() => store.create({ ...fixture('one'), schemaVersion: 999 }), 'SCHEMA_UNSUPPORTED');
  throwsCode(() => json(JSON.parse('{"__proto__":{}}')), 'INVALID_DATA');
  throwsCode(() => json({ missing: undefined }), 'INVALID_DATA');
  throwsCode(() => json({ number: NaN }), 'INVALID_DATA');
  assert.equal(store.list().length, 0);
});

test('notes have independent optimistic revisions and cannot change campaign truth', t => {
  const { store } = setup(t); store.create(fixture('one')); const before = store.load('one');
  const first = store.saveNote('one', { id: 'n', title: 'Theory', body: 'The duke might lie', expectedRevision: 0 });
  assert.equal(first.revision, 1);
  throwsCode(() => store.saveNote('one', { id: 'n', title: 'Stale', body: 'overwrite', expectedRevision: 0 }), 'STALE_NOTE');
  store.saveNote('one', { id: 'n', title: 'Theory', body: 'Still uncertain', expectedRevision: 1 });
  assert.deepEqual(store.load('one'), before);
  assert.equal(store.notes('one')[0].revision, 2);
});

test('read-only storage returns honest write failure and retains state', t => {
  const { store, open } = setup(t); store.create(fixture('one')); store.close();
  const readonly = open({ readOnly: true });
  assert.equal(readonly.load('one').revision, 0);
  throwsCode(() => start(readonly), 'STORAGE_UNAVAILABLE');
  assert.equal(readonly.pending('one').length, 0);
});

test('unknown database schema is never migrated implicitly', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); store.close();
  const db = new DatabaseSync(join(dir, 'campaigns.sqlite')); db.exec('PRAGMA user_version=999'); db.close();
  throwsCode(() => new CampaignStore(dir), 'SCHEMA_UNSUPPORTED');
  const verify = new DatabaseSync(join(dir, 'campaigns.sqlite'), { readOnly: true });
  assert.equal(verify.prepare('PRAGMA user_version').get().user_version, 999); assert.equal(verify.prepare('SELECT revision FROM campaigns').get().revision, 0); verify.close();
});

test('verified SQLite backup contains WAL commits without copying an open database file', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); start(store); finish(store);
  const backup = join(dir, 'snapshot.sqlite');
  assert.equal(store.backupDatabase(backup).verified, true);
  const verify = new DatabaseSync(backup, { readOnly: true }); assert.equal(verify.prepare('SELECT revision FROM campaigns').get().revision, 1); verify.close();
  throwsCode(() => store.backupDatabase(backup), 'FILE_EXISTS');
});

test('existing export files are never overwritten', t => {
  const { store, dir } = setup(t); store.create(fixture('one')); const path = join(dir, 'backup.json');
  store.exportCampaign('one', path); const original = readFileSync(path, 'utf8');
  throwsCode(() => store.exportCampaign('one', path), 'FILE_EXISTS');
  assert.equal(readFileSync(path, 'utf8'), original);
});

test('exact combat pause and long transcript survive restart without reconstruction from summaries', t => {
  const { store, open } = setup(t); const state = fixture('one');
  state.combat = { round: 3, initiative: ['hero', 'guard'], active: 'hero', reactions: { hero: true, guard: false }, effects: [{ id: 'smoke', remaining: 2 }] };
  state.scene.markers = [{ id: 'hero', x: 10, y: 15, visible: true }];
  store.create(state);
  for (let n = 0; n < 40; n++) {
    store.beginRequest('one', { requestId: `ooc:${n}`, expectedRevision: 0, input: `Fixture question ${n}` });
    store.commit('one', { requestId: `ooc:${n}`, expectedRevision: 0, state, changed: false, assistant: `Fixture answer ${n}` });
  }
  store.close(); const resumed = open();
  assert.deepEqual(resumed.load('one'), state); assert.equal(resumed.history('one', 1000).length, 80);
  assert.equal(resumed.events('one').length, 0);
});

test('full transcript search finds decoded text older than the recent 1000-entry view without mutation', t => {
  const { store } = setup(t), state = fixture('one'); store.create(state); store.create(fixture('two'));
  const needle = 'An old clue\n"the glass bell" at 100%_literal';
  for (let n = 0; n < 502; n++) {
    const requestId = `search:${n}`;
    store.beginRequest('one', { requestId, expectedRevision: 0, input: n === 0 ? needle : `Fixture conversation ${n}` });
    store.commit('one', { requestId, expectedRevision: 0, state, changed: false, assistant: `Fixture answer ${n}` });
  }
  assert.equal(store.history('one', 1000).some(row => row.content === needle), false);
  const changes = store.db.prepare('SELECT total_changes() AS count').get().count;
  const results = store.searchTranscript('one', 'CLUE\n"the glass bell"');
  assert.equal(results.length, 1); assert.equal(results[0].requestId, 'search:0'); assert.equal(results[0].content, needle);
  assert.deepEqual(Object.keys(results[0]).sort(), ['id','requestId','role','content','revision','createdAt'].sort());
  assert.equal(store.searchTranscript('one', '100%_literal').length, 1);
  assert.equal(store.searchTranscript('one', "%') OR 1=1 --").length, 0);
  assert.equal(store.searchTranscript('two', 'glass bell').length, 0);
  assert.deepEqual(store.searchTranscript('one', '   '), []);
  const bounded = store.searchTranscript('one', 'Fixture answer', 2);
  assert.deepEqual(bounded.map(row => row.content), ['Fixture answer 500','Fixture answer 501']);
  throwsCode(() => store.searchTranscript('one', 'x'.repeat(501)), 'INVALID_QUERY');
  throwsCode(() => store.searchTranscript('one', 'anything', 1001), 'INVALID_LIMIT');
  assert.equal(store.db.prepare('SELECT total_changes() AS count').get().count, changes);
  assert.deepEqual(store.load('one'), state); assert.equal(store.events('one').length, 0);
});

test('journal pages are bounded, searchable across all turns and exclude other campaigns and administration', t=>{
 const {store}=setup(t);
 for(const id of ['one','two'])store.create(fixture(id));
 for(let i=1;i<=66;i++){
   const requestId='entry-'+i, expectedRevision=i-1;
   store.beginRequest('one',{requestId,expectedRevision,input:i===2?'old personal question':'I wait',command:{kind:'fixture'}});
   store.commit('one',{requestId,expectedRevision,state:{...store.load('one'),revision:i},evidence:{gameplayChanged:i!==4,secret:'DM-only'},assistant:'reply '+i});
 }
 start(store,'two');finish(store,'two');
 const first=store.journalPage('one');
 assert.equal(first.entries.length,20);assert.equal(first.nextBefore,47);
 assert.equal(store.journalPage('one',{query:'personal question'}).entries[0].revision,2);
 assert.equal(store.journalPage('one',{query:'reply 12'}).entries.length,1);
 assert.equal(store.journalPage('two',{query:'reply'}).entries.length,0);
 assert(!JSON.stringify(first).includes('DM-only'));
 start(store,'one','newer');finish(store,'one','newer');
 let page=first, turns=[];
 do{turns.push(...page.entries.map(e=>e.revision));page=page.nextBefore?store.journalPage('one',{before:page.nextBefore}):null;}while(page);
 assert.deepEqual(turns,Array.from({length:66},(_,i)=>66-i).filter(i=>i!==4));
 assert.equal(store.events('one').length,67);
});
test('remove personal notes only at their exact local revision and retain history on restore', t=>{
 const {store,dir}=setup(t);store.create(fixture('one'));store.create(fixture('two'));
 const n=store.saveNote('one',{title:'test',body:'old'});
 store.saveNote('one',{id:n.id,body:'current',expectedRevision:1});
 const del=(id,expectedRevision)=>store.removeNote(id,{id:n.id,expectedRevision});
 throwsCode(()=>del('two',2),'STALE_NOTE');throwsCode(()=>del('one',1),'STALE_NOTE');
 del('one',2);assert.deepEqual(store.notes('one'),[]);
 throwsCode(()=>store.saveNote('one',{id:n.id,body:'late'}),'STALE_NOTE');
 assert.equal(store.load('one').revision,0);
 const file=join(dir,'notes.sdndsave');store.exportCampaign('one',file);
 const restored=store.importCampaign(file);
 assert.deepEqual(store.notes(restored.id),[]);
});

test('large starter snapshot has one verified copy across turns, restart, export and import', t => {
  const { store, dir, open } = setup(t);
  const initial = fixture('one');
  initial.contentSnapshot.text = 'starter material • '.repeat(20000);
  store.create(initial);
  for (let i=0;i<6;i++) {
    start(store,'one','saved-'+i);
    assert.deepEqual(finish(store,'one','saved-'+i).state.contentSnapshot, initial.contentSnapshot);
  }
  const hash = createHash('sha256').update(json(initial.contentSnapshot)).digest('hex');
  const file=join(dir,'portable.sdndsave');
  store.exportCampaign('one',file);
  const raw=readFileSync(file);
  assert.ok(raw.length < Buffer.byteLength(json(initial.contentSnapshot)) * 1.3);
  const { payload }=JSON.parse(raw);
  assert.equal(payload.immutable_objects.length,1);
  for (const event of payload.accepted_events) {
    const packed=JSON.parse(event.state_json);
    assert.equal(packed.contentSnapshotRef,hash);
    assert.ok(!('contentSnapshot' in packed));
  }
  store.close();
  const restored=open();
  const second=restored.importCampaign(file).id;
  assert.deepEqual(restored.load(second).contentSnapshot,initial.contentSnapshot);
  assert.equal(restored.request(second,'saved-3').result.state.contentSnapshot.text,initial.contentSnapshot.text);
  start(restored,second,'mutate');
  const forged=restored.load(second);
  forged.contentSnapshot.text='replacement';
  forged.revision++;
  throwsCode(()=>restored.commit(second,{requestId:'mutate',state:forged,expectedRevision:6}), 'SOURCE_OBJECT_CHANGED');
  assert.equal(restored.load(second).revision,6);
  assert.equal(restored.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,1);
});

test('legacy inline starter stays byte-exact across OOC, next change, old retry and portable recovery', t => {
  const { store, dir, open }=setup(t);
  const original=fixture('one'), bytes=json(original);
  const hash=createHash('sha256').update(bytes).digest('hex');
  // Reproduce the previous adapter’s inline initialization, without altering an accepted event.
  const {contentSnapshot,...without}=original;
  store.create(without);
  store.db.prepare('UPDATE campaigns SET initial_json=?,state_json=?,initial_hash=?,state_hash=?,head_hash=? WHERE id=?')
    .run(bytes,bytes,hash,hash,hash,'one');
  const ooc={requestId:'note',expectedRevision:0,changed:false,state:original,assistant:'Checking a rule.'};
  start(store,'one','note');
  store.commit('one',ooc);
  const before=store.db.prepare("SELECT result_json FROM requests WHERE id='note'").get().result_json;
  assert.deepEqual(JSON.parse(before).state,original);
  start(store);
  finish(store);
  assert.deepEqual(store.commit('one',ooc).state,original);
  assert.equal(store.db.prepare("SELECT result_json FROM requests WHERE id='note'").get().result_json,before);
  const after=store.db.prepare('SELECT initial_json,state_json FROM campaigns').get();
  assert.equal(after.initial_json,bytes);
  assert.ok(JSON.parse(after.state_json).contentSnapshotRef);
  const file=join(dir,'adopted.sdndsave');
  store.exportCampaign('one',file);
  store.close();
  const newer=open();
  const copy=newer.importCampaign(file);
  assert.deepEqual(newer.load(copy.id).contentSnapshot,contentSnapshot);
  assert.equal(newer.events(copy.id)[0].predecessorHash,hash);
});

test('speech context returns only public names without loading source objects or chat, and checks the accepted head', t=>{
  const {store}=setup(t);
  const state=fixture('one');
  state.party=Array.from({length:10},(_,i)=>({name:'Ally '+i,knowledge:'private'}));
  state.scene={name:'North Quay',notes:'private'};
  state.sourceImport={archive:{files:['private']}};
  store.create(state);
  store._object=store.history=store.request=()=>assert.fail('Speech must not load historical content');
  assert.deepEqual(store.speechContext('one'),{
    character:{name:'Fixture'},scene:{name:'North Quay'},
    party:state.party.slice(0,8).map(({name})=>({name}))
  });
  throwsCode(()=>store.speechContext('missing'),'CAMPAIGN_MISSING');
  store.db.exec("UPDATE campaigns SET state_hash='damaged' WHERE id='one'");
  throwsCode(()=>store.speechContext('one'),'CORRUPT_SAVE');
});

test('paged reply lookups match individual checks, isolate campaigns and reject corrupted results',t=>{
  const {store}=setup(t);
  for(const id of ['one','two']){
    store.create(fixture(id)); start(store,id);
    for(const n of [2,1])store.receipt(id,'turn-1','player-input-chat:'+n,{n},()=>({input:id+' '+n}));
    store.receipt(id,'turn-1','provider:private',{},()=>({input:'private'}));
    finish(store,id);
  }
  const ids=Array.from({length:830},(_,i)=>'absent-'+i).concat('turn-1','turn-1');
  const batch=store.chatReplies('one',ids);
  assert.equal(batch.size,1);
  assert.deepEqual(batch.get('turn-1'),store.receipts('one','turn-1',{chatRepliesOnly:true}));
  assert.equal(batch.get('turn-1').length,2);
  assert.ok(batch.get('turn-1').every(row=>row.result.input.startsWith('one ')));
  assert.equal(store.chatReplies('one',[]).size,0);
  throwsCode(()=>store.chatReplies('one',["invalid'"]),'INVALID_ID');
  throwsCode(()=>store.chatReplies('one',Array(2001).fill('turn-1')),'INVALID_LIMIT');
  store.db.exec("DROP TRIGGER immutable_receipts_update; UPDATE receipts SET result_hash='broken' WHERE campaign_id='one' AND operation_id='player-input-chat:1'");
  throwsCode(()=>store.chatReplies('one',ids),'CORRUPT_SAVE');
  assert.equal(store.chatReplies('two',ids).get('turn-1').length,2);
});

test('a volume without hard links restores into a fresh profile and refuses an overwrite race',async t=>{
  const {default:fs}=await import('node:fs');
  const {syncBuiltinESMExports}=await import('node:module');
  const {dir,store}=setup(t);
  store.create(fixture('one'));start(store);finish(store);
  const original=store.load('one');
  const link=fs.linkSync,copy=fs.copyFileSync;
  const destination=join(dir,'portable.sdndsave');
  const race=join(dir,'winner.sdndsave');
  try{
    let exclusive=false;
    fs.linkSync=(_from,to)=>{
      if(to===race)writeFileSync(to,'earlier backup',{flag:'wx'});
      throw Object.assign(Error('No links'),{code:'ENOTSUP'});
    };
    fs.copyFileSync=(from,to,mode)=>{
      exclusive=mode===fs.constants.COPYFILE_EXCL;
      return copy(from,to,mode);
    };
    syncBuiltinESMExports();
    const proof=store.exportCampaign('one',destination);
    assert.ok(exclusive);
    assert.equal(createHash('sha256').update(readFileSync(destination)).digest('hex'),proof.sha256);
    const second=new CampaignStore(join(dir,'fresh'));
    try{
      const restored=second.importCampaign(destination);
      assert.deepEqual({...second.load(restored.id),id:'one'},original);
    }finally{second.close();}
    throwsCode(()=>store.exportCampaign('one',race),'FILE_EXISTS');
    assert.equal(readFileSync(race,'utf8'),'earlier backup');
    fs.copyFileSync=()=>{throw Object.assign(Error('Restricted'),{code:'EACCES'});};
    syncBuiltinESMExports();
    const restricted=join(dir,'readonly.sdndsave');
    assert.throws(()=>store.exportCampaign('one',restricted),e=>e.code==='STORAGE_UNAVAILABLE'&&/writable folder/.test(e.message));
    assert.equal(existsSync(restricted),false);
    assert.deepEqual(store.load('one'),original);
    assert.ok(!fs.readdirSync(dir).some(f=>f.endsWith('.partial')));
  }finally{
    fs.linkSync=link;fs.copyFileSync=copy;syncBuiltinESMExports();
  }
});
