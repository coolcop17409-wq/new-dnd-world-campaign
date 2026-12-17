import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBundledContent} from '../src/content.mjs';
import {preparationIndex,applyAdventureEffect} from '../src/adventure-effects.mjs';
const content=loadBundledContent();
const quay='atlas.north-quay.182513b3',glazier='atlas.north-quay-glazier.a8e604f7',gallery='desktop.glasshouse.silt-gallery',yard='desktop.glasshouse.yard',lens='desktop.glasshouse.lens-chamber';
function fixture() {
 const character=structuredClone(content.starters.find(s=>s.id==='fighter').character);character.id='hero';
 const state={id:'synthetic-adventure-review',schemaVersion:1,revision:0,clock:{day:1,minute:480},character,party:[],scene:{id:quay,mapId:'north-quay-landing'},combat:null,known:{actors:[],locations:[],quests:[],facts:[]},world:{actors:content.adventure.actors.map(a=>({...structuredClone(a),...structuredClone(a.stats),id:a.id,name:a.name,inventory:[]})),schemes:[],encounters:[]}};
 return {state,content,command:{kind:'chat'},input:'SYNTHETIC FIXTURE ONLY'};
}
function know(ctx,id){const a=ctx.state.world.actors.find(a=>a.id===id);ctx.state.known.actors.push({id:a.id,name:a.name});return a;}
function offered(ctx){const d=content.adventure.quests[0];const q={id:d.id,title:d.title,status:'offered',offeredTermsId:d.standardTermsId,offeredTerms:d.standardTerms};ctx.state.known.quests.push(q);return q;}
let sequence=0;
function effect(ctx,kind,id,status=null,extra={}){return applyAdventureEffect(ctx,{operationId:`fixture-${++sequence}`,kind,id,status,targetId:null,quantity:null,basis:'Actual synthetic test evidence; this is not campaign play.',...extra});}
function accept(ctx){ctx.command={kind:'action',actionId:'quest-choice',options:{questId:'find-iven',status:'accepted'}};return effect(ctx,'quest-choice','find-iven','accepted');}
function discover(ctx){ctx.state.scene={id:gallery};know(ctx,'iven-marr');effect(ctx,'quest-progress','find-iven','found');}
function report(ctx){ctx.state.scene={id:glazier};know(ctx,'nessa-reed');effect(ctx,'quest-progress','find-iven','located');}
function claim(ctx,id){ctx.command={kind:'action',actionId:'claim-reward',options:{questId:'find-iven',rewardId:id}};return effect(ctx,'claim-reward',id);}

test('scoped preparation index discovers real starter without contact, events or offers',()=>{
 const ctx=fixture(),before=JSON.stringify(ctx.state),index=preparationIndex(ctx.state,content);
 assert.equal(index.privateToDM,true);assert.equal(index.candidateOnly,true);
 assert.ok(index.chapters.some(c=>c.id==='quay'));assert.ok(index.actors.some(a=>a.id==='nessa-reed'));
 assert.ok(index.quests.some(q=>q.id==='find-iven'));assert.ok(!index.actors.some(a=>a.id==='orlan-voss'));
 assert.equal(JSON.stringify(ctx.state),before);
});
test('initialization or a model permission claim cannot accept a quest or silently choose terms',()=>{
 const ctx=fixture();assert.throws(()=>accept(ctx),/disclosed offer/);const q=offered(ctx);
 ctx.command={kind:'chat'};assert.throws(()=>effect(ctx,'quest-choice',q.id,'accepted'),/explicit/);
 delete q.offeredTerms;assert.throws(()=>accept(ctx),/disclose these terms/);
});
test('explicit offered choice accepts only standard disclosed terms and records no completed history',()=>{
 const ctx=fixture(),q=offered(ctx);accept(ctx);
 assert.equal(q.status,'accepted');assert.equal(q.termsId,'standard-10-plus-15');assert.deepEqual(q.rewards.map(r=>r.status),['unearned','unearned']);
 assert.equal(ctx.state.character.currency.gp,15);assert.equal(q.milestones,undefined);
 assert.ok(ctx.state.world.questEvidence[0].basis);assert.ok(!JSON.stringify(q).includes('synthetic test evidence'));
});
test('declined quest remains declined after actual found milestone and cannot pay reward',()=>{
 const ctx=fixture(),q=offered(ctx);ctx.command={kind:'action',actionId:'quest-choice',options:{questId:q.id,status:'declined'}};effect(ctx,'quest-choice',q.id,'declined');discover(ctx);
 assert.equal(q.status,'declined');assert.throws(()=>claim(ctx,'locate-iven'),/accepted terms/);
});
test('found, delivered report and finite payment are distinct; repeated reward cannot mint money',()=>{
 const ctx=fixture(),q=offered(ctx);accept(ctx);
 assert.throws(()=>claim(ctx,'locate-iven'),/milestone/);
 discover(ctx);assert.throws(()=>effect(ctx,'quest-progress',q.id,'located'),/disclosed actor|location/);
 report(ctx);const payer=ctx.state.world.actors.find(a=>a.id==='nessa-reed');claim(ctx,'locate-iven');
 assert.equal(ctx.state.character.currency.gp,25);assert.equal(payer.currency.gp,25);assert.equal(q.rewards[0].status,'paid');
 assert.throws(()=>claim(ctx,'locate-iven'),/already been paid/);
});
test('knowing Iven and returning alone is not a rescue; actual escort arrival is required',()=>{
 const ctx=fixture(),q=offered(ctx);accept(ctx);discover(ctx);report(ctx);
 assert.throws(()=>effect(ctx,'quest-progress',q.id,'rescued'),/actually present/);
 const iven=ctx.state.world.actors.find(a=>a.id==='iven-marr');iven.locationId=glazier;
 assert.throws(()=>effect(ctx,'quest-progress',q.id,'rescued'),/agreement/);
 effect(ctx,'relationship',iven.id,'escort-ready');iven.hp.current=0;assert.throws(()=>effect(ctx,'quest-progress',q.id,'rescued'),/alive/);iven.hp.current=4;effect(ctx,'quest-progress',q.id,'rescued');claim(ctx,'rescue-iven');
 assert.equal(ctx.state.character.currency.gp,30);assert.equal(ctx.state.world.actors.find(a=>a.id==='nessa-reed').currency.gp,20);
});
test('insufficient actual payer money rejects reward without changing either purse',()=>{
 const ctx=fixture();offered(ctx);accept(ctx);discover(ctx);report(ctx);
 const payer=ctx.state.world.actors.find(a=>a.id==='nessa-reed');payer.currency={gp:0,sp:0,cp:0};const before=JSON.stringify([payer.currency,ctx.state.character.currency]);
 assert.throws(()=>claim(ctx,'locate-iven'),/cannot fund/);assert.equal(JSON.stringify([payer.currency,ctx.state.character.currency]),before);
});
test('NPC gift requires actual offer and explicit receipt; transfers preserve owned quantities and secret properties',()=>{
 const ctx=fixture();ctx.state.scene={id:glazier};const nessa=know(ctx,'nessa-reed');nessa.inventory=[{id:'glass-token',definitionId:'glass-token',name:'Blue glass token',quantity:2,equipped:false,attunement:false,secret:'unrevealed maker'}];
 const args={status:nessa.id,targetId:'hero',quantity:1};ctx.command={kind:'action',actionId:'transfer',options:{itemId:'glass-token',fromId:nessa.id,toId:'hero',quantity:1}};
 assert.throws(()=>effect(ctx,'transfer','glass-token',nessa.id,args),/not actually offered/);
 effect(ctx,'offer-transfer','glass-token',nessa.id,args);assert.equal(nessa.inventory[0].quantity,2);
 effect(ctx,'transfer','glass-token',nessa.id,args);
 assert.equal(nessa.inventory[0].quantity,1);const received=ctx.state.character.inventory.find(i=>i.definitionId==='glass-token');assert.equal(received.quantity,1);assert.equal(received.secret,undefined);assert.equal(ctx.state.world.itemRecords['glass-token'].secret,'unrevealed maker');
 assert.throws(()=>effect(ctx,'transfer','glass-token',nessa.id,args),/not actually offered/);
});
test('player gifts require exact quantity and cannot mint funds or move absent people',()=>{
 const ctx=fixture();ctx.state.scene={id:glazier};const nessa=know(ctx,'nessa-reed');ctx.command={kind:'action',actionId:'transfer',options:{itemId:'currency:cp',fromId:'hero',toId:nessa.id,quantity:200}};
 assert.throws(()=>effect(ctx,'transfer','currency:cp','hero',{targetId:nessa.id,quantity:300}),/exact player choices/);
 effect(ctx,'transfer','currency:cp','hero',{targetId:nessa.id,quantity:200});assert.equal(ctx.state.character.currency.gp,13);assert.equal(nessa.currency.gp,37);
 nessa.locationId=gallery;assert.throws(()=>effect(ctx,'relationship',nessa.id,'friendly'),/present/);
});
test('NPC relationship changes do not assign player feelings or automatically add a companion',()=>{
 const ctx=fixture();ctx.state.scene={id:glazier};know(ctx,'nessa-reed');const before=JSON.stringify(ctx.state.character);
 const result=effect(ctx,'relationship','nessa-reed','cooperative');assert.equal(result.privateToDM,true);assert.equal(JSON.stringify(ctx.state.character),before);assert.deepEqual(ctx.state.party,[]);
 assert.equal(ctx.state.world.relationships['nessa-reed'].disposition,'cooperative');
});
test('route-access cannot turn a selected journey into an unearned hazard bypass',()=>{
 const ctx=fixture();ctx.state.scene={id:gallery};ctx.command={kind:'action',actionId:'travel',locationId:lens};
 assert.throws(()=>effect(ctx,'route-access',`${gallery}->${lens}`,'open'),/not actually succeeded/);
 ctx.state.world.checks=[{locationId:gallery,skillId:'athletics',dc:12,success:true,roll:{faces:[17],success:true},requestId:'synthetic-check'}];
 effect(ctx,'route-access',`${gallery}->${lens}`,'open');assert.equal(ctx.state.world.routeAccess[`${gallery}->${lens}`].open,true);
 ctx.state.scene={id:yard};ctx.command.locationId=gallery;assert.throws(()=>effect(ctx,'route-access',`${yard}->${gallery}`,'open'),/alternate approach/);
 ctx.state.world.encounters=[{id:'yard-guardian',status:'resolved'}];effect(ctx,'route-access',`${yard}->${gallery}`,'open');
});
