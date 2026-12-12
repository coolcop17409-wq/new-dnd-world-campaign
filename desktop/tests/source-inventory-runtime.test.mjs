import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';

// Synthetic reducer fixtures isolate custody enforcement; no imported live
// campaign, player action, source item transfer or genuine play is performed.
function fixture(t,{starterId='fighter',source=true}={}){
 const dir=mkdtempSync(join(tmpdir(),'source-custody-')),store=new CampaignStore(dir),content=loadBundledContent(),game=new GameService({store,content,provider:{},model:'SYNTHETIC custody check'});
 const initial=game.createCampaign({name:'SYNTHETIC custody check',characterName:'Synthetic hero',starterId,delegateDice:true}),state=store.load(initial.id);
 if(source)state.sourceImport={};
 const friend=structuredClone(state.character);friend.id='friend';friend.name='Synthetic companion';friend.inventory=[];state.party=[friend];
 const item={id:'reference-item',name:'Historical equipment row',quantity:1,category:'weapon',equipped:false,custody:'source-recorded'};state.character.inventory.push(item);
 state.character.attacks.push({id:'reference-attack',name:'Reference weapon',itemId:item.id,supported:true,attackBonus:5,damage:{count:1,sides:6,modifier:3,type:'piercing'},range:5});
 const request=store.beginRequest(initial.id,{requestId:'synthetic-custody',expectedRevision:0,input:'Synthetic explicit operation',command:{kind:'chat'}});
 const ctx={id:initial.id,state,content,request,evidence:{rolls:[],outcomes:[],operations:[],sources:[],proposals:[]},actionErrors:[],ooc:false};
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {game,store,state,ctx,item,friend};
}
function run(f,actionId,extra={}){f.ctx.request.command={kind:'action',actionId,...extra};return f.game.perform(f.ctx,{operationId:'synthetic-perform',actionId,basis:'Synthetic explicit intent against a source record.',...extra});}
function transfer(f,item=f.item){f.ctx.request.command={kind:'action',actionId:'transfer',options:{fromId:'hero',toId:'friend',itemId:item.id,quantity:1}};return f.game.execute(f.ctx,'adventure_effect',{operationId:'synthetic-transfer',kind:'transfer',status:'hero',targetId:'friend',id:item.id,quantity:1,basis:'Synthetic explicit reviewed handover.'});}

test('historical, stored, gifted and uncertain source quantities cannot equip or consume',t=>{
 for(const custody of ['source-recorded','stored','gifted','carried']){
  const f=fixture(t);f.item.custody=custody;if(custody==='carried')f.item.custodyUncertain=true;
  const before=structuredClone(f.state);
  assert.throws(()=>run(f,'equip',{itemId:f.item.id}),/currently carried and available/);assert.deepEqual(f.state,before);
  assert.throws(()=>run(f,'use-item',{itemId:f.item.id}),/currently carried and available/);assert.deepEqual(f.state,before);
  assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
 }
});

test('unavailable source weapon cannot attack or roll despite numeric quantity and equipped flag',t=>{
 const f=fixture(t);f.item.equipped=true;f.state.combat={order:[{id:'hero'},{id:'friend'}],index:0,round:1,budgets:{hero:{action:1,bonus:1,reaction:1,movement:30}},pendingReaction:null};const before=structuredClone(f.state);
 assert.throws(()=>run(f,'attack',{attackId:'reference-attack',targetId:'friend'}),/currently carried and available/);assert.deepEqual(f.state,before);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});

test('source transfers reject historical possession, uncertain custody and linked resource owners before changes',t=>{
 for(const patch of [{custody:'source-recorded'},{custody:'carried',custodyUncertain:true},{custody:'carried',transferable:false},{custody:'carried',attuned:true},{custody:'carried',resourceId:'shared-charge'}]){
  const f=fixture(t);Object.assign(f.item,patch);const before=structuredClone(f.state);assert.throws(()=>transfer(f));assert.deepEqual(f.state,before);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
 }
});

test('ordinary verified carried item may equip or transfer with recipient custody preserved',t=>{
 const f=fixture(t);f.item.custody='carried';run(f,'equip',{itemId:f.item.id});assert.equal(f.item.equipped,true);
 f.item.equipped=false;f.ctx.performed=false;transfer(f);assert.equal(f.state.character.inventory.some(i=>i.id===f.item.id),false);assert.equal(f.friend.inventory[0].quantity,1);assert.equal(f.friend.inventory[0].custody,'carried');assert.equal(f.friend.inventory[0].holder,f.friend.name);
});

test('historical source focus cannot enable a material spell or spend its slot',t=>{
 const f=fixture(t,{starterId:'wizard'});for(const item of f.state.character.inventory)item.custody='source-recorded';const before=structuredClone(f.state);
 assert.throws(()=>run(f,'cast',{spellId:'mage-armor'}),/material component is unavailable/);assert.deepEqual(f.state,before);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});

test('private companion rest consent and interruption rationale stay out of panels and narration',t=>{
 const f=fixture(t,{source:false}),secret='SYNTHETIC PRIVATE NPC MOTIVE';f.state.character.homebrew={martialEnrolled:true,rest:{units:2,context:'wilderness',pendingInterruptions:[{reason:secret}],lastInterruption:{reason:secret}},restConsent:{sceneId:f.state.scene.id,granted:true,basis:secret},futurePrivateKey:secret};f.friend.homebrew=structuredClone(f.state.character.homebrew);
 f.state.id=randomUUID();f.store.create(f.state);const view=f.game.view(f.state.id);assert.equal(view.character.homebrew.rest.units,2);assert.equal(JSON.stringify(view).includes(secret),false);assert.equal(JSON.stringify(f.game.narrationPacket(f.ctx)).includes(secret),false);assert.equal(f.store.load(f.state.id).party[0].homebrew.restConsent.basis,secret);
});
