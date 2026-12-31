import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { previewHomebrewChange, applyHomebrewChange, retryHomebrewChange } from '../src/campaign-settings.mjs';
import {importedDice} from '../src/campaign-import.mjs';
test('only explicit dice delegation imports and revocation is prospective and durable',t=>{
  for(const text of ['No dice delegated','Dice remain delegated unless revoked','Dice delegated. I revoke permission.','Do not assume dice delegated','Dice not delegated.',''])
    assert.equal(importedDice(text),false);
  assert.equal(importedDice('Dice remain delegated; no wider player agency delegated by this fact.'),true);
  const {store}=fixture(t);
  const before={...store.load('fixture'),id:'dice',authority:{delegateDice:true}};
  store.create(before);
  const review=previewHomebrewChange(store,{campaignId:'dice',expectedRevision:0,homebrewSelection:before.rules.homebrew,delegateDice:false});
  assert.equal(store.load('dice').authority.delegateDice,true);
  applyHomebrewChange(store,review,{requestId:'revoke-dice'});
  assert.deepEqual(store.load('dice'),{...before,revision:1,authority:{delegateDice:false}});
});

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'sdnd-settings-'));
  const store = new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  store.create({schemaVersion:1,id:'fixture',name:'SYNTHETIC rules fixture',revision:0,rules:{edition:'2014'},clock:{day:5,minute:730},character:{hp:{current:3,max:12},resources:[{id:'martialPoints',current:1,max:5}],homebrew:{martialEnrolled:true,restProgress:{units:4},revival:{dc:14,requiresWish:false}}},world:{private:'unchanged'},pendingDecision:'Fixture unresolved decision'});
  return {store,dir};
}
test('prospective homebrew change backs up and preserves exact gameplay with immutable administrative evidence',t=>{
  const {store,dir}=fixture(t),before=store.load('fixture');
  const review=previewHomebrewChange(store,{campaignId:'fixture',expectedRevision:0,homebrewSelection:{preset:'campaign-homebrew'}});
  assert.equal(review.changes.length,2);assert.equal(store.load('fixture').revision,0);
  const result=applyHomebrewChange(store,review,{requestId:'settings-1'});
  assert.equal(result.state.revision,1);assert.deepEqual(result.state.character,before.character);assert.deepEqual(result.state.clock,before.clock);assert.equal(result.state.pendingDecision,before.pendingDecision);
  assert.equal(store.events('fixture')[0].evidence.gameplayChanged,false);
  assert.equal(readdirSync(join(dir,'backups')).length,1);
  assert.deepEqual(applyHomebrewChange(store,review,{requestId:'settings-1'}),result);
  assert.deepEqual(retryHomebrewChange(store,'fixture','settings-1'),result);
  assert.equal(store.events('fixture').length,1);
});
test('stale review and pending gameplay prevent configuration changes',t=>{
  const {store}=fixture(t);
  const review=previewHomebrewChange(store,{campaignId:'fixture',expectedRevision:0,homebrewSelection:{revival:true}});
  store.beginRequest('fixture',{requestId:'pending',expectedRevision:0,input:'SYNTHETIC action'});
  assert.throws(()=>applyHomebrewChange(store,review),{code:'PENDING_REQUEST'});
  store.abandonRequest('fixture','pending');
  applyHomebrewChange(store,review,{requestId:'settings'});
  assert.throws(()=>applyHomebrewChange(store,review,{requestId:'different'}),{code:'STALE_REVISION'});
});
test('an interrupted configuration request resumes the exact review without a model call',t=>{
  const {store}=fixture(t);
  const review=previewHomebrewChange(store,{campaignId:'fixture',expectedRevision:0,homebrewSelection:{dawnToLongRest:true}});
  let hit=0;
  store.failureHook=stage=>{if(stage==='beforeCommit'&&++hit===2)throw new Error('SYNTHETIC write failure');};
  assert.throws(()=>applyHomebrewChange(store,review,{requestId:'interrupted'}));
  store.failureHook=null;
  assert.equal(store.load('fixture').revision,0);
  assert.equal(store.pending('fixture').length,1);
  const result=retryHomebrewChange(store,'fixture','interrupted');
  assert.equal(result.state.revision,1);assert.equal(store.events('fixture').length,1);
});
