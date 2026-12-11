import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { CampaignStore, json } from '../src/store.mjs';

test('large immutable source bytes are stored/exported once across accepted turns and restored exactly',t=>{
  const dir=mkdtempSync(join(tmpdir(),'sdnd-objects-'));let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const archive={fixture:'SYNTHETIC source archive',bytes:'q'.repeat(700000)};
  const initial={schemaVersion:1,id:'source-test',name:'SYNTHETIC source test',revision:0,rules:{edition:'2014'},clock:{day:1,minute:0},sourceImport:{archive,archiveDigest:'fixture'},campaignDomains:{sourceRecords:{original:'SYNTHETIC owner'},revision:0}};
  store.create(initial);
  for(let n=0;n<40;n++){
    const state=store.load(initial.id),requestId=`turn-${n}`;state.revision++;
    store.beginRequest(initial.id,{requestId,expectedRevision:n,input:'SYNTHETIC fixture'});
    const result=store.commit(initial.id,{requestId,expectedRevision:n,state,evidence:{fixture:true},assistant:'SYNTHETIC turn'});
    assert.deepEqual(result.state.sourceImport.archive,archive);
  }
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,2);
  const stored=JSON.parse(store.db.prepare('SELECT state_json FROM campaigns').get().state_json);
  assert.equal(stored.sourceImport.archive,undefined);assert.match(stored.sourceImport.archiveRef,/^[a-f0-9]{64}$/);
  const out=join(dir,'backup.sdndsave');store.exportCampaign(initial.id,out);
  assert.ok(statSync(out).size<1500000,'source bytes must not scale with turn count');
  store.close();store=new CampaignStore(dir);
  let sawArchive=false;const imported=store.importCampaign(out,{validateState:s=>{sawArchive=s.sourceImport.archive.bytes===archive.bytes;}});
  assert.equal(sawArchive,true);assert.deepEqual(imported.state.sourceImport.archive,archive);assert.equal(imported.state.revision,40);
  assert.equal(store.events(imported.id).length,40);assert.equal(store.db.prepare('SELECT count(*) AS n FROM immutable_objects').get().n,2);
  assert.deepEqual(store.request(imported.id,'turn-39').result.state.sourceImport.archive,archive);
  const damaged=JSON.parse(readFileSync(out));damaged.payload.immutable_objects=[];damaged.sha256=createHash('sha256').update(json(damaged.payload)).digest('hex');
  const bad=join(dir,'missing.sdndsave');writeFileSync(bad,JSON.stringify(damaged));
  assert.throws(()=>store.importCampaign(bad),{code:'CORRUPT_EXPORT'});
});

test('accepted actions cannot replace source bytes even with a new checksum',t=>{
  const dir=mkdtempSync(join(tmpdir(),'sdnd-objects-'));const store=new CampaignStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  store.create({schemaVersion:1,id:'one',name:'SYNTHETIC archive',revision:0,sourceImport:{archive:{original:'kept'}}});
  store.beginRequest('one',{requestId:'one',expectedRevision:0,input:'fixture'});
  const state=store.load('one');state.revision++;state.sourceImport.archive.original='replaced';delete state.sourceImport.archiveRef;
  assert.throws(()=>store.commit('one',{requestId:'one',expectedRevision:0,state}),{code:'SOURCE_OBJECT_CHANGED'});
  assert.equal(store.load('one').revision,0);assert.equal(store.load('one').sourceImport.archive.original,'kept');
});
