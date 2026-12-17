import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {prepareSourceImport,sourceReference} from '../src/campaign-import.mjs';

// Synthetic independent source fixture. No live campaign, account or network is used.
const call=(name,args)=>({id:name,namespace:'game',name,arguments:args});
const output=(calls=[],text='The independent check is complete.')=>({id:randomUUID(),text,toolCalls:calls,output:calls.length?calls.map(c=>({type:'function_call',namespace:c.namespace,name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
function setup(t,{signal=false}={}){
 const directory=mkdtempSync(join(tmpdir(),'domain-integration-')),store=new CampaignStore(directory),archive=sourceFixture();
 const state=prepareSourceImport(archive,{localId:'synthetic-domain-local'}),ref=sourceReference(archive,'owners/npcs.md');
 state.campaignDomains.sourceRefs[ref.path]=ref;
 state.campaignDomains.schemes.letter={scheme_id:'letter',actor_id:'mara',objective:'Synthetic private correspondence',next_check:signal?'signal':'D5T11:00',wake_on:'letter-arrival',last_review:'synthetic-original/1'};
 store.create(state);
 const provider={rounds:[],calls:[],async respond(request){this.calls.push(request);if(request.instructions.includes('You are the narrator'))return output([],'Your companion finishes her own business. Which visible path do you choose?');const next=this.rounds.shift();assert(next,'Unplanned fixture inference');if(next instanceof Error)throw next;return typeof next==='function'?next(request):next;}};
 const game=new GameService({store,content:loadBundledContent(),provider,model:'synthetic-test'});
 t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true});});
 const rollArgs={operationId:'independent-check',kind:'scheme',id:'letter',at:'D5T11:00',sides:20,modifier:0,dc:10,sourcePath:'owners/npcs.md',sourceQuote:'PRIVATE PROFILE SENTINEL',basis:'Synthetic source-grounded uncertainty.',signalsJson:signal?'["letter-arrival"]':null};
 const resolve=request=>{
  const result=request.input.filter(row=>row.type==='function_call_output').map(row=>JSON.parse(row.output)).find(row=>row.roll);
  assert(result?.roll);
  const op={type:'scheme_review',schemeId:'letter',previous:'synthetic-original/1',at:'D5T11:00',outcome:'blocked',nextCheck:'signal',basis:'Actual synthetic result retained; local route still unavailable.',sourceRefs:[ref],authority:{kind:'dm_independent',evidence:'The independent fixture actor controls her correspondence.'},uncertain:true,rollIds:[result.roll.id],checkSucceeded:result.roll.success};
  return output([call('apply_source_domains',{operationId:'resolve-domain',through:null,operationsJson:JSON.stringify([op]),signalsJson:signal?'["letter-arrival"]':'[]',basis:'Complete only this actual independent check.'}),call('finish_turn',{changed:true,pendingDecision:'Which visible path do you choose?'})]);
 };
 return {directory,store,provider,game,state,ref,rollArgs,resolve};
}

test('actual GameService submission saves one private domain transaction and exact retry',async t=>{
 const {store,provider,game,state,rollArgs,resolve}=setup(t);
 provider.rounds.push(output([call('roll_source_domain',rollArgs)]),resolve,output());
 const requestId=randomUUID();const view=await game.submit({campaignId:state.id,requestId,expectedRevision:0,input:'Continue the eligible independent correspondence check.',command:{kind:'chat'}});
 assert.equal(view.revision,1);assert.equal(store.events(state.id).length,1);assert.equal(store.load(state.id).campaignDomains.revision,1);assert.deepEqual(store.load(state.id).clock,{day:5,minute:660});
 assert.equal(Object.keys(store.load(state.id).campaignDomains.pendingChecks).length,0);assert.equal(store.load(state.id).sourceImport.localAcceptedTurns,1);
 const receipt=store.receipts(state.id,requestId).find(row=>row.operationId.startsWith('domain-check:'));assert(receipt.result.face>=1&&receipt.result.face<=20);
 const beforeCalls=provider.calls.length;await game.retry({campaignId:state.id,requestId});assert.equal(provider.calls.length,beforeCalls);assert.equal(store.events(state.id).length,1);
 assert(!JSON.stringify(view).includes('PRIVATE PROFILE SENTINEL'));assert(!JSON.stringify(view).includes('synthetic-original'));assert(!JSON.stringify(view).includes('domain-check:'));
});
test('interruption after a signal-only die retains original receipt and accepted head until retry',async t=>{
 const {store,provider,game,state,rollArgs,resolve}=setup(t,{signal:true});
 provider.rounds.push(output([call('roll_source_domain',rollArgs)]),Object.assign(new Error('Synthetic disconnect after draw'),{code:'connection_error'}));
 const requestId=randomUUID();await assert.rejects(game.submit({campaignId:state.id,requestId,expectedRevision:0,input:'The synthetic letter arrival triggers her own check.',command:{kind:'chat'}}),/disconnect/);
 assert.equal(store.load(state.id).revision,0);assert.equal(store.events(state.id).length,0);
 const original=structuredClone(store.receipts(state.id,requestId).find(row=>row.operationId.startsWith('domain-check:')).result);
 provider.rounds.push(resolve,output());await game.retry({campaignId:state.id,requestId});
 assert.equal(store.load(state.id).revision,1);assert.equal(store.events(state.id).length,1);assert.deepEqual(store.receipts(state.id,requestId).find(row=>row.operationId.startsWith('domain-check:')).result,original);
});
