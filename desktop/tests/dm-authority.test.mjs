import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {authorizeDMOperation} from '../src/dm-authority.mjs';

function fixture(t,input='I spend two points on the check.'){
  const dir=mkdtempSync(join(tmpdir(),'solo-authority-')),store=new CampaignStore(dir);
  const service=new GameService({store,content:loadBundledContent(),model:'original-model',reasoningEffort:'high'});
  const id=service.createCampaign({name:'Authority fixture',characterName:'Ari',starterId:'fighter',delegateDice:true}).id;
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input,command:{kind:'chat',conversationVersion:1}});
  const ctx={id,request,state:store.load(id),requestModel:'original-model',reasoningEffort:null,evidence:{},ooc:false};
  const operation={operationId:'points-check',kind:'resource-spend',actorId:'hero',summary:'Spend exactly two Martial Points on the requested check.',changes:{resourceId:'martialPoints',before:20,after:18},sourceRefs:[]};
  let calls=0,last=null;
  const respond=result=>service.provider={async respond(args){calls++;last=args;return{toolCalls:[{name:'review_player_authority',namespace:'game',arguments:result}],output:[],text:''};}};
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return{service,store,ctx,operation,respond,calls:()=>calls,last:()=>last};
}
const approval=quote=>({decision:'authorized',playerQuote:quote,previousQuestionQuote:null,finding:'The current player instruction explicitly requests this spend.',clarification:null});

test('consequential authority uses original text and exact typed proposal, then replays its pinned result',async t=>{
  const f=fixture(t);f.respond(approval('I spend two points'));
  await authorizeDMOperation(f.service,f.ctx,f.operation);
  assert.equal(f.calls(),1);assert.equal(f.last().reasoningEffort,null);
  const packet=JSON.parse(f.last().input[0].content);assert.equal(packet.currentPlayerMessage,f.ctx.request.input);assert.deepEqual(packet.proposedOperation,f.operation);
  assert.equal(f.last().tools.length,1);assert.equal(f.last().tools[0].name,'review_player_authority');
  f.service.model='changed-model';f.service.reasoningEffort='low';
  await authorizeDMOperation(f.service,f.ctx,f.operation);assert.equal(f.calls(),1);
  assert.equal(f.ctx.evidence.authorityReviews.length,1);
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,{...f.operation,changes:{...f.operation.changes,after:17}}),{code:'REPLAY_MISMATCH'});
});
test('hypothetical and refused operations remain denied with no permissive fallback',async t=>{
  const f=fixture(t,'Could I spend two points? Do not spend them yet.');
  f.respond({decision:'declined',playerQuote:'Do not spend them yet.',previousQuestionQuote:null,finding:'The player explicitly withheld this spend.',clarification:null});
  const before=f.store.load(f.ctx.id);
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,f.operation),{code:'ACTION_AUTHORITY_REQUIRED'});
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,f.operation),{code:'ACTION_AUTHORITY_REQUIRED'});
  assert.equal(f.calls(),1);assert.deepEqual(f.store.load(f.ctx.id),before);
});
test('fabricated player quotation and fabricated prior confirmation question cannot authorize',async t=>{
  const f=fixture(t);f.respond(approval('I authorize ten points'));
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,f.operation),{code:'AUTHORITY_REVIEW_REQUIRED'});
  f.respond({...approval('I spend two points'),previousQuestionQuote:'Will you spend two points?'});
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,f.operation),{code:'AUTHORITY_REVIEW_REQUIRED'});
  assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});
test('OOC discussion cannot request a player authority finding or spend',async t=>{
  const f=fixture(t);f.ctx.ooc=true;f.respond(approval('I spend two points'));
  await assert.rejects(authorizeDMOperation(f.service,f.ctx,f.operation),{code:'ACTION_AUTHORITY_REQUIRED'});assert.equal(f.calls(),0);
});

test('separate open conversation concentration saves keep distinct real dice and stable replay',t=>{
  const f=fixture(t),ctx={...f.ctx,openDM:true,evidence:{rolls:[]}};
  const spec={actorId:'hero',sides:20,count:1,modifier:2,dc:12};
  ctx.openDMOperationId='damage-a';const a=f.service.draw(ctx,'effect','concentration-save',spec);
  ctx.openDMOperationId='damage-b';const b=f.service.draw(ctx,'effect','concentration-save',spec);
  assert.notEqual(a.id,b.id);assert.equal(a.source,'node_crypto_randomInt');
  assert.deepEqual(f.service.draw(ctx,'effect','concentration-save',spec),b);assert.equal(ctx.evidence.rolls.length,2);
});
test('open dice honor advantage and preserve the original manual roll identity',t=>{
  const f=fixture(t),ctx={...f.ctx,openDM:true,evidence:{rolls:[]}};ctx.state.authority.delegateDice=false;
  const spec={actorId:'hero',sides:20,count:2,modifier:3,dc:15,mode:'advantage'};
  let required;try{f.service.draw(ctx,'climb','balcony-climb',spec);}catch(error){assert.equal(error.code,'PLAYER_ROLL_REQUIRED');required=error.details;}
  assert.equal(required.count,2);assert.equal(required.mode,'advantage');
  f.store.receipt(ctx.id,ctx.request.requestId,`player-input:${required.operationId}:${required.purpose}`,required,()=>({faces:[2,17],source:'player_reported'}));
  const result=f.service.draw(ctx,'climb','balcony-climb',spec);assert.equal(result.total,20);assert.equal(result.success,true);assert.deepEqual(result.faces,[2,17]);
});
test('failed concentration removes effects from every target and timed conditions expire',t=>{
  const f=fixture(t),state=f.ctx.state,hero=state.character,npc=state.world.actors[0];
  hero.concentration={id:'bless-hero',operationId:'bless'};hero.effects.push({id:'bless-hero',concentrationOwner:hero.id});npc.effects.push({id:'bless-npc',concentrationOwner:hero.id});
  f.service.endConcentration(state,hero);assert.equal(hero.concentration,null);assert.equal(hero.effects.some(row=>row.concentrationOwner===hero.id),false);assert.equal(npc.effects.some(row=>row.concentrationOwner===hero.id),false);
  const now=state.clock.day*1440+state.clock.minute;hero.conditions.push({id:'blinded',expiresAt:now+1},'poisoned');f.service.elapse(state,1);
  assert.deepEqual(hero.conditions,['poisoned']);
});
