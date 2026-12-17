import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { previewHomebrewChange, applyHomebrewChange, retryHomebrewChange } from '../src/campaign-settings.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sdnd-independent-audit-'));
  const handles = [];
  const open = () => { const store = new CampaignStore(dir); handles.push(store); return store; };
  const store = open();
  t.after(() => { for (const handle of handles) handle.close(); rmSync(dir, { recursive:true, force:true }); });
  store.create({ schemaVersion:1, id:'audit', name:'SYNTHETIC independent settings audit', revision:0,
    rules:{ edition:'2014', retainedRuling:'SYNTHETIC owner exception' },
    clock:{day:462,minute:660}, pendingDecision:'SYNTHETIC unanswered decision',
    character:{hp:{current:3,max:54,temp:2},resources:[{id:'martialPoints',current:1,max:8},{id:'species-feature',current:0,max:3}],homebrew:{martialEnrolled:true,restProgress:{units:4,countedOvernightIds:['synthetic-prior-night']},revival:{dc:14,requiresWish:true}}},
    party:[{id:'unknown-hp',hp:null,health_note:'SYNTHETIC unknown numerical HP',resources:[]}],
    world:{schemes:[{id:'private-plan',private:true,lastOutcome:'SYNTHETIC unresolved private fact'}],lastLongRest:null},
    preservedEvidence:{raw:'SYNTHETIC immutable original\nwith exact whitespace',source:'synthetic/source.json'} });
  return {store,open,dir};
}
const gameplay = state => { const copy=structuredClone(state); delete copy.revision; delete copy.rules; return copy; };

test('independent audit: enabling then disabling every toggle preserves exact gameplay and unknowns', t => {
  const {store}=fixture(t), before=store.load('audit');
  for (const [revision,preset] of [[0,'campaign-homebrew'],[1,'standard-2014']]) {
    const review=previewHomebrewChange(store,{campaignId:'audit',expectedRevision:revision,homebrewSelection:{preset}});
    const result=applyHomebrewChange(store,review,{requestId:`toggle-${revision}`});
    assert.deepEqual(gameplay(result.state),gameplay(before));
    assert.equal(result.state.rules.retainedRuling,before.rules.retainedRuling);
  }
  assert.equal(store.events('audit').length,2);
  assert.ok(store.events('audit').every(event=>event.evidence.gameplayChanged===false&&event.evidence.clockChanged===false));
});

test('independent audit: interrupted configuration resumes after database reopen and colliding identity fails', t => {
  const {store,open,dir}=fixture(t);
  const review=previewHomebrewChange(store,{campaignId:'audit',expectedRevision:0,homebrewSelection:{revival:true}});
  let commits=0;
  store.failureHook=stage=>{if(stage==='beforeCommit'&&++commits===2)throw new Error('SYNTHETIC interrupted write');};
  assert.throws(()=>applyHomebrewChange(store,review,{requestId:'durable-retry'}));
  store.close();
  const reopened=open();
  assert.equal(reopened.load('audit').revision,0);
  assert.equal(reopened.pending('audit').length,1);
  const result=retryHomebrewChange(reopened,'audit','durable-retry');
  assert.equal(result.state.revision,1);
  assert.deepEqual(retryHomebrewChange(reopened,'audit','durable-retry'),result);
  assert.equal(reopened.events('audit').length,1);
  assert.equal(readdirSync(join(dir,'backups')).length,1);
  assert.throws(()=>applyHomebrewChange(reopened,{...review,after:{martialPoints:true}},{requestId:'durable-retry'}),{code:'REQUEST_COLLISION'});
});

test('independent audit: no-op selection and failed validation create no administrative event or backup', t => {
  const {store,dir}=fixture(t), before=store.load('audit');
  const noop=previewHomebrewChange(store,{campaignId:'audit',expectedRevision:0,homebrewSelection:{preset:'standard-2014'}});
  const result=applyHomebrewChange(store,noop,{requestId:'noop'});
  assert.equal(result.changed,false);
  assert.equal(store.request('audit','noop'),null);
  const changed=previewHomebrewChange(store,{campaignId:'audit',expectedRevision:0,homebrewSelection:{weightedRests:true}});
  assert.throws(()=>applyHomebrewChange(store,changed,{requestId:'invalid',validateState:()=>{throw new Error('SYNTHETIC invalid imported state');}}),/invalid imported state/);
  assert.deepEqual(store.load('audit'),before);
  assert.equal(store.events('audit').length,0);
  assert.equal(store.pending('audit').length,0);
  assert.equal(existsSync(join(dir,'backups')),false);
});

function revivalFixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'sdnd-revival-audit-')),store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const game=new GameService({store,content:loadBundledContent(),provider:{},model:'SYNTHETIC audit'});
  const view=game.createCampaign({name:'SYNTHETIC revival audit',characterName:'Audit recipient',starterId:'fighter',homebrewSelection:{revival:true}});
  const state=store.load(view.id),target=state.character;
  target.hp.current=0;target.deathSaves.failures=3;target.conditions=['unconscious'];
  const provider=structuredClone(target);provider.id='provider';provider.name='SYNTHETIC provider';provider.hp.current=20;provider.deathSaves={successes:0,failures:0};provider.conditions=[];provider.inventory=[{id:'diamond',quantity:1}];
  state.party.push(provider);
  const opportunity={id:'audit-opportunity',targetId:target.id,providerId:provider.id,eligible:true,locationId:state.scene.id,basis:'SYNTHETIC grounded revival method',sourceRefs:['synthetic:revival'],interactionsResolved:true,durationMinutes:1,expiresAt:100000,providerConsent:true,result:{hp:1},costs:[]};
  state.world.revivalOpportunities=[opportunity];
  const command={kind:'action',actionId:'revival-attempt',targetId:target.id,options:{attemptId:opportunity.id,acceptRevival:true,authorizeCosts:true},rolls:[{purpose:`revival-${opportunity.id}`,faces:[10]}]};
  const request=store.beginRequest(view.id,{requestId:'audit-revival',expectedRevision:0,input:'SYNTHETIC exact revival attempt',command});
  return {game,store,state,provider,opportunity,command,ctx:{id:view.id,state,content:game.contentFor(state),request,evidence:{rolls:[],outcomes:[],sources:[]}}};
}

test('independent audit: repeated revival material costs cannot overdraw inventory or roll',t=>{
  const f=revivalFixture(t);
  f.opportunity.costs=[{actorId:f.provider.id,itemId:'diamond',count:1},{actorId:f.provider.id,itemId:'diamond',count:1}];
  const before=structuredClone(f.state);
  assert.throws(()=>f.game.revive(f.ctx,'audit',f.command));
  assert.deepEqual(f.state,before);
  assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});

test('independent audit: revival provider consent cannot spend an unrelated companion inventory',t=>{
  const f=revivalFixture(t),companion=structuredClone(f.provider);companion.id='unconsenting-companion';f.state.party.push(companion);
  f.opportunity.costs=[{actorId:companion.id,itemId:'diamond',count:1}];
  const before=structuredClone(f.state);
  assert.throws(()=>f.game.revive(f.ctx,'audit',f.command));
  assert.deepEqual(f.state,before);
  assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});
