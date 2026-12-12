import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {CampaignStore} from '../src/store.mjs';

const modulePath=fileURLToPath(new URL('../src/store.mjs',import.meta.url));
const sourceState=()=>({schemaVersion:1,id:'source',name:'Synthetic immutable object audit',revision:0,sourceImport:{archive:{format:'synthetic-object-audit',bytes:'original-source-evidence'}},campaignDomains:{sourceRecords:{basis:'synthetic original ledger'},revision:0}});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'source-object-audit-'));const stores=[];const open=(options)=>{const s=new CampaignStore(dir,options);stores.push(s);return s;};t.after(()=>{for(const s of stores)s.close();rmSync(dir,{recursive:true,force:true});});return {dir,open,store:open()};}
function commitOne(s){const state=s.load('source');state.revision++;s.beginRequest('source',{requestId:'turn',expectedRevision:0,input:'Synthetic audit transaction'});s.commit('source',{requestId:'turn',expectedRevision:0,state,assistant:'Synthetic accepted fixture',evidence:{synthetic:true}});}

test('missing source reference rejects creation atomically without poisoning subsequent opens',t=>{
 const {store,open}=fixture(t);const bad={schemaVersion:1,id:'bad',name:'Synthetic missing object',revision:0,sourceImport:{archiveRef:'a'.repeat(64)}};
 assert.throws(()=>store.create(bad),{code:'SOURCE_OBJECT_MISSING'});assert.equal(store.list().length,0);assert.equal(store.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,0);
 store.close();const recovered=open();assert.equal(recovered.list().length,0);assert.doesNotThrow(()=>recovered.create(sourceState()));
});
test('read-only source store hydrates exact objects and rejects all writes without byte changes',t=>{
 const {store,open,dir}=fixture(t);store.create(sourceState());commitOne(store);store.close();
 const before=readFileSync(join(dir,'campaigns.sqlite'));const readonly=open({readOnly:true});
 assert.deepEqual(readonly.load('source').sourceImport.archive,sourceState().sourceImport.archive);assert.equal(readonly.request('source','turn').result.state.campaignDomains.sourceRecords.basis,'synthetic original ledger');
 assert.throws(()=>readonly.beginRequest('source',{requestId:'forbidden',expectedRevision:1,input:'Synthetic forbidden write'}),{code:'STORAGE_UNAVAILABLE'});
 assert.equal(readonly.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,2);readonly.close();assert.deepEqual(readFileSync(join(dir,'campaigns.sqlite')),before);
});
test('SQLite snapshot backup includes exact source objects and accepted WAL head',t=>{
 const {store,dir}=fixture(t);store.create(sourceState());commitOne(store);
 const snapshot=join(dir,'snapshot');mkdirSync(snapshot);const file=join(snapshot,'campaigns.sqlite');assert.equal(store.backupDatabase(file).verified,true);
 const reader=new CampaignStore(snapshot,{readOnly:true});try{assert.equal(reader.load('source').revision,1);assert.deepEqual(reader.load('source').sourceImport.archive,sourceState().sourceImport.archive);assert.equal(reader.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,2);assert.equal(reader.events('source').length,1);}finally{reader.close();}
});
test('source hash corruption is rejected on immediate load and startup despite SQLite structural integrity',t=>{
 const {store,dir}=fixture(t);store.create(sourceState());
 store.db.exec('DROP TRIGGER immutable_objects_update');store.db.prepare("UPDATE immutable_objects SET value_json=? WHERE kind='sourceImport.archive'").run('{"forged":"synthetic corrupt bytes"}');
 assert.equal(store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.throws(()=>store.load('source'),{code:'SOURCE_OBJECT_MISSING'});store.close();assert.throws(()=>new CampaignStore(dir),{code:'CORRUPT_EXPORT'});
});
for(const crashAt of ['beforeCommit','afterCommit'])test(`source objects and accepted state survive actual process crash ${crashAt}`,t=>{
 const {store,open,dir}=fixture(t);store.create(sourceState());store.close();
 const script=`import {CampaignStore} from ${JSON.stringify(pathToFileURL(modulePath).href)};import {writeSync} from 'node:fs';const s=new CampaignStore(${JSON.stringify(dir)});s.beginRequest('source',{requestId:'crash',expectedRevision:0,input:'Synthetic source object crash'});s.receipt('source','crash','draw',{sides:20},()=>({face:13,synthetic:true}));const state=s.load('source');state.revision++;s.failureHook=stage=>{if(stage===${JSON.stringify(crashAt)}){writeSync(1,'HOOK:'+stage+'\\n');process.kill(process.pid,'SIGKILL');process.exit(98);}};s.commit('source',{requestId:'crash',expectedRevision:0,state,assistant:'Synthetic crash outcome'});process.exit(99);`;
 const run=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});assert.equal(run.error,undefined);assert.equal(run.stdout,`HOOK:${crashAt}\n`,run.stderr);assert(![0,98,99].includes(run.status));if(process.platform!=='win32')assert.equal(run.signal,'SIGKILL');
 const resumed=open();assert.equal(resumed.load('source').revision,crashAt==='afterCommit'?1:0);assert.deepEqual(resumed.load('source').sourceImport.archive,sourceState().sourceImport.archive);assert.equal(resumed.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,2);assert.deepEqual(resumed.receipts('source','crash')[0].result,{face:13,synthetic:true});assert.equal(resumed.events('source').length,crashAt==='afterCommit'?1:0);
});
test('read-only legacy schema needs no new object table and preserves its original payload',t=>{
 const {store,open}=fixture(t);const ordinary={schemaVersion:1,id:'plain',name:'Synthetic pre-object ordinary save',revision:0};store.create(ordinary);
 store.db.exec('DROP TRIGGER immutable_objects_update; DROP TRIGGER immutable_objects_delete; DROP TABLE immutable_objects');store.close();
 const readonly=open({readOnly:true});assert.equal(readonly.hasObjects,false);assert.deepEqual(readonly.load('plain'),ordinary);assert.equal(readonly.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='immutable_objects'").get().n,0);
});
test('backup cannot report verified when a source hash is corrupt despite valid SQLite pages',t=>{
 const {store,dir}=fixture(t);store.create(sourceState());store.db.exec('DROP TRIGGER immutable_objects_update');store.db.prepare("UPDATE immutable_objects SET value_json=? WHERE kind='sourceImport.archive'").run('{"forged":"synthetic corruption"}');
 assert.equal(store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.throws(()=>store.backupDatabase(join(dir,'corrupt-backup.sqlite')),error=>['BACKUP_UNVERIFIED','CORRUPT_EXPORT','SOURCE_OBJECT_MISSING'].includes(error.code));
});
