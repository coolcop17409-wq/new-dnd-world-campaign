import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadBundledContent} from '../src/content.mjs';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {freshBudget} from '../src/mechanics-v5.mjs';

const source='actor:hero:spell:magic-missile',basis='Isolated practice encounter with explicit choices.';
const content=loadBundledContent();
// Deterministic setup and a synthetic authority decision only. Dice and their
// persistence go through the same code as a desktop conversation.
function fixture(t,delegateDice=true){
  const dir=mkdtempSync(join(tmpdir(),'combat-boundaries-')),store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const service=new GameService({store,content,provider:null,model:'synthetic'});
  service.authorizeDMOperation=async()=>({authorized:true});
  const id=service.createCampaign({name:'Combat integrity',characterName:'Yara',starterId:'wizard',delegateDice}).id;
  const state=store.load(id),hero=state.character;
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'I take my turn.',command:{kind:'action',actionId:'end-turn'}});
  const ctx={id,request,state,content,base:store.load(id),openDM:true,trustVersion:1,performed:false,
    evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'rules/practice'}],proposals:[]}};
  const order=['hero','foe','ally'];
  for(const actorId of order.slice(1)){
    state.world.actors.push({...structuredClone(hero),id:actorId,name:actorId,hp:{current:40,max:40,temp:0},
      locationId:state.scene.locationId||state.scene.id,conditions:[],effects:[],visible:true});
    state.known.actors.push({id:actorId,name:actorId,description:basis});
  }
  state.scene={...state.scene,approximate:false,gridWidth:60,gridHeight:12,feetPerCell:5,gridSize:1,coordinateScale:5,
    markers:order.map((id,i)=>({id,x:i*5+1,y:4,visible:true})),cover:{},solidAreas:[],blockedCells:[]};
  state.combat={order:order.map(id=>({id})),index:0,round:1,hostileIds:['foe'],allyIds:['hero','ally'],
    budgets:Object.fromEntries(order.map(id=>[id,freshBudget(30)])),pendingReaction:null};
  const apply=(actorId,effects,extra={},refs=['rules/practice'])=>executeDMAdjudication(service,ctx,'apply_effects',{
    operationId:randomUUID(),basis,sourceRefs:refs,effectsJson:JSON.stringify({actorId,budget:'action',effects,...extra})});
  const roll=(extra={},operationId=randomUUID())=>executeDMAdjudication(service,ctx,'roll_dice',{
    operationId,basis,actorId:'hero',sourceRefs:[source],purpose:'Magic Missile darts',sides:4,count:3,
    modifier:3,dc:null,mode:'normal',visibility:'public',...extra});
  const actor=id=>id==='hero'?ctx.state.character:ctx.state.world.actors.find(row=>row.id===id);
  const slot=(resourceId='spellSlots1')=>({kind:'resource',actorId:'hero',resourceId,
    before:actor('hero').resources.find(row=>row.id===resourceId).current,delta:-1});
  const hit=(roll,extra={})=>({kind:'hp',actorId:'foe',before:actor('foe').hp.current,mode:'damage',damageType:'force',
    amount:roll.total,rollIds:[roll.id],...extra});
  const cast=(effects,extra={})=>apply('hero',effects,{sourceId:source,...extra},[source]);
  return {actor,apply,cast,ctx,hit,roll,service,slot,store};
}
const command={spellId:'magic-missile',targetId:'foe'};

test('An incapacitated player passes and both boundaries fire even on incapacitated turns',async t=>{
  const {ctx,service,actor,apply}=fixture(t);
  actor('hero').conditions.push({id:'stunned',until:'end-of-turn'});
  actor('foe').conditions.push('stunned');
  actor('foe').effects.push({id:'dodge',until:'start-of-next-turn'});
  await apply('ally',[{kind:'condition',actorId:'hero',name:'restrained',add:true,
    concentration:true,until:'end-of-next-turn',turnActorId:'foe'}],{budget:'reaction'});
  assert.throws(()=>service.cast(ctx,'stunned',command),/cannot currently cast/);
  ctx.performed=false; // The explicit pass has its own authorization.
  service.perform(ctx,{actionId:'end-turn',operationId:'pass'});
  assert.deepEqual(actor('foe').effects,[]);
  assert.equal(actor('hero').conditions.length,1);
  assert.ok(actor('ally').concentration);
  assert.throws(()=>service.npcTurn(ctx,{actorId:'foe',action:'dodge'}),/cannot act/);
  service.npcTurn(ctx,{actorId:'foe',action:'wait',basis,operationId:'wait'});
  assert.deepEqual(actor('hero').conditions,[]);
  assert.equal(actor('ally').concentration,null);
  assert.equal(ctx.state.combat.index,2);
  assert.equal(ctx.evidence.rolls.length,0);
});

test('After general effects an NPC can wait but cannot spend its action again on movement, Dodge or an attack',async t=>{
  const {ctx,service,apply}=fixture(t);
  service.nextTurn(ctx.state);
  await apply('foe',[{kind:'hp',mode:'temporary',actorId:'foe',before:40,amount:1}]);
  const before=structuredClone(ctx.state);
  for(const action of ['attack','dodge','disengage']){
    assert.throws(()=>service.npcTurn(ctx,{actorId:'foe',action,targetId:'hero'}),/No action/);
    assert.deepEqual(ctx.state,before);
  }
  assert.equal(ctx.evidence.rolls.length,0);
  service.npcTurn(ctx,{actorId:'foe',action:'wait',basis,operationId:'spent-pass'});
  assert.equal(ctx.state.combat.index,2);
});

test('Downed actors keep their own order and prone condition, rejoining only after actual healing',async t=>{
  const {ctx,service,actor,apply}=fixture(t);
  await apply('hero',[{kind:'hp',mode:'damage',actorId:'ally',before:40,amount:40,damageType:'force'}]);
  actor('ally').effects.push({id:'dodge',until:'start-of-next-turn'},{id:'test',until:'end-of-turn'});
  service.nextTurn(ctx.state);
  await apply('foe',[{kind:'hp',mode:'temporary',actorId:'ally',before:0,amount:3}]);
  service.nextTurn(ctx.state);
  assert.equal(ctx.state.combat.index,0);
  assert.deepEqual(actor('ally').effects,[]);
  assert.equal(actor('ally').defeated,true);
  await apply('hero',[{kind:'hp',mode:'healing',actorId:'ally',before:0,amount:6}]);
  service.nextTurn(ctx.state);service.nextTurn(ctx.state);
  assert.equal(ctx.state.combat.index,2);
  assert.deepEqual(actor('ally').conditions,['prone']);
  assert.equal(actor('ally').defeated,false);
  assert.equal(ctx.state.combat.budgets.ally.action,1);
});

test('Damage breaks stability, keeps nonstable successes and handles critical and massive damage at zero',t=>{
  const {ctx,service,actor}=fixture(t);
  const hero=actor('hero');hero.hp.current=0;
  hero.conditions=['unconscious','prone','stable'];hero.deathSaves={successes:3,failures:1};
  service.damage(ctx,'critical',hero,1,'force',true);
  assert.deepEqual(hero.deathSaves,{successes:0,failures:2});
  assert.ok(!hero.conditions.includes('stable'));
  assert.equal(service.deathSave(ctx,'save').roll.sides,20);
  hero.hp.current=0;hero.deathSaves={successes:2,failures:0};
  service.damage(ctx,'damage',hero,1,'force');
  assert.deepEqual(hero.deathSaves,{successes:2,failures:1});
  service.damage(ctx,'massive',hero,hero.hp.max,'force');
  assert.equal(hero.deathSaves.failures,3);
});

test('A manual cast requires each player die, then spends exactly once and keeps all three receipts',t=>{
  const {ctx,service,slot,store,actor}=fixture(t,false);
  const before=structuredClone(ctx.state);
  for(const face of [1,3,4]){
    assert.throws(()=>service.cast(ctx,'manual',command),error=>{
      assert.equal(error.code,'PLAYER_ROLL_REQUIRED');
      const d=error.details;
      assert.equal(d.sides,4);
      store.receipt(ctx.id,ctx.request.requestId,'player-input:'+d.operationId+':'+d.purpose,d,()=>({faces:[face],source:'player_reported'}));
      return true;
    });
    assert.deepEqual(ctx.state,before);
  }
  const result=service.cast(ctx,'manual',command);
  assert.deepEqual(result.rolls.map(r=>r.total),[2,4,5]);
  assert.ok(result.rolls.every(r=>r.source==='player_reported'));
  assert.equal(ctx.evidence.rolls.length,3);
  assert.equal(actor('foe').hp.current,29);
  assert.equal(slot().before,3);assert.equal(ctx.state.combat.budgets.hero.action,0);
});

test('General effects require an owned source and real dice, even if the actor omitted the spell ID',async t=>{
  const {ctx,cast,slot,apply}=fixture(t,false);
  const flat={kind:'hp',actorId:'foe',before:40,mode:'damage',damageType:'force',amount:12};
  const before=structuredClone(ctx.state);
  await assert.rejects(cast([slot(),flat]),/dice/);
  await assert.rejects(apply('hero',[slot(),flat]),/source/);
  await assert.rejects(apply('hero',[flat],{},[source]),/source/);
  assert.deepEqual(ctx.state,before);
});

test('Both casting routes reject obscured, silenced and out-of-range casts before charges are spent',async t=>{
  const {ctx,service,slot,roll,cast,hit,actor}=fixture(t);
  const receipt=await roll();
  const clean=structuredClone(ctx.state);
  for(const prepare of [
    ()=>actor('hero').conditions.push('silenced'),
    ()=>actor('hero').conditions.push('blinded'),
    ()=>actor('foe').conditions.push('invisible'),
    ()=>{ctx.state.scene.markers[1].visible=false;},
    ()=>{ctx.state.scene.markers[1].x=40;},
    ()=>ctx.state.scene.blockedCells.push({x:4,y:4}),
    ()=>ctx.state.scene.solidAreas.push({x:2.02,y:3,width:0.005,height:2})
  ]){
    ctx.state=structuredClone(clean);prepare();
    const before=structuredClone(ctx.state);
    assert.throws(()=>service.cast(ctx,'blocked',command),/verbal|see|range|cover/);
    await assert.rejects(cast([slot(),hit(receipt)]),/verbal|see|range|cover/);
    assert.deepEqual(ctx.state,before);assert.equal(ctx.evidence.rolls.length,1);
  }
});

test('General Magic Missile enforces caster, dice shape, slot scaling, action, arithmetic and unique receipts',async t=>{
  const {ctx,service,slot,roll,cast,hit,actor}=fixture(t);
  const receipt=await roll();
  const wrongCaster=await roll({actorId:'ally',purpose:'Ally Magic Missile darts'});
  const wrongDie=await roll({sides:6,purpose:'Magic Missile test die mismatch'});
  const before=structuredClone(ctx.state);
  await assert.rejects(cast([slot(),hit(wrongCaster)]),/caster/);
  await assert.rejects(cast([slot(),hit(wrongDie)]),/1d4/);
  await assert.rejects(cast([slot('spellSlots2'),hit(receipt)]),/darts/);
  await assert.rejects(cast([slot(),slot(),hit(receipt)]),/exactly/);
  await assert.rejects(cast([slot(),hit(receipt)],{budget:'none'}),/action/);
  await assert.rejects(cast([slot(),hit(receipt,{amount:receipt.total+1,add:1})]),/1d4/);
  assert.deepEqual(ctx.state,before);
  await cast([slot(),hit(receipt)]);
  assert.equal(actor('foe').hp.current,40-receipt.total);
  assert.equal(slot().before,3);assert.equal(ctx.state.combat.budgets.hero.action,0);
  for(let n=0;n<3;n++)service.nextTurn(ctx.state);
  await assert.rejects(cast([slot(),hit(receipt)]),/unused/);
  assert.equal(slot().before,3);
});

test('Fixed spell effects and approved component-free, at-will grants remain legal',async t=>{
  const {ctx,actor,apply,slot}=fixture(t);
  const hero=actor('hero');hero.conditions.push('silenced');
  hero.spells.push({id:'heal',level:6,known:true,prepared:true,components:[],atWill:true,castingTime:'action'});
  const sourceId='actor:hero:spell:heal';
  hero.hp.current=4;hero.hp.max=80;
  const healing={kind:'hp',mode:'healing',amount:70,actorId:'hero',before:4};
  await assert.rejects(apply('hero',[{...healing,amount:7}],{sourceId},[sourceId]),/fixed/);
  await apply('hero',[healing],{sourceId},[sourceId]);
  assert.equal(actor('hero').hp.current,74);
  assert.equal(slot('spellSlots2').before,2);
  assert.equal(ctx.evidence.rolls.length,0);
});

test('Previously receipted old operations replay with their original effects, then subsequent calls use current checks',async t=>{
  const {ctx,actor,cast,slot}=fixture(t);
  ctx.trustVersion=0;ctx.reviewAttempt={replay:true};
  const flat={kind:'hp',actorId:'foe',before:40,mode:'damage',damageType:'force',amount:12};
  await cast([slot(),flat]);
  assert.equal(actor('foe').hp.current,28);
  ctx.reviewAttempt={replay:false};ctx.state.combat.budgets.hero.action=1;
  await assert.rejects(cast([slot(),{...flat,before:28}]),/dice/);
  assert.equal(actor('foe').hp.current,28);
});

test('General casting accepts a player-reported batch of three dice and handles the slot and budget once',async t=>{
  const {ctx,service,store,actor,cast,slot,hit,roll}=fixture(t,false);
  const requestId=ctx.request.requestId;
  await assert.rejects(roll({},'manual-batch'),error=>{
    const d=error.details;
    assert.equal(error.code,'PLAYER_ROLL_REQUIRED');
    assert.equal(d.count,3);
    store.receipt(ctx.id,requestId,'player-input:'+d.operationId+':'+d.purpose,d,
      ()=>({faces:[4,4,1],source:'player_reported'}));
    return true;
  });
  const receipt=await roll({},'manual-batch');
  assert.equal(receipt.source,'player_reported');
  await cast([slot(),hit(receipt)]);
  assert.equal(slot().before,3);
  assert.equal(actor('foe').hp.current,28);
  assert.equal(ctx.state.combat.budgets.hero.action,0);
  assert.throws(()=>service.cast(ctx,'second',command),/No action/);
  assert.equal(ctx.evidence.rolls.length,1);
});

test('Reaction pauses block other turn and effect costs and a silenced Shield cannot consume a slot',async t=>{
  const {ctx,service,actor,apply}=fixture(t);
  ctx.state.combat.pendingReaction={kind:'shield',actorId:'foe',targetId:'hero',attack:{ac:12,total:13}};
  actor('hero').conditions.push('silenced');
  const before=structuredClone(ctx.state);
  assert.throws(()=>service.resolveReaction(ctx,'shield',{actionId:'cast',spellId:'shield'}),/verbal/);
  assert.throws(()=>service.nextTurn(ctx.state),/pending reaction/);
  await assert.rejects(apply('hero',[{kind:'hp',mode:'temporary',actorId:'hero',before:20,amount:3}]),/pending reaction/);
  assert.deepEqual(ctx.state,before);
});
