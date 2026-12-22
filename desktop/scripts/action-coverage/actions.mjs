// End-to-end mechanical calls through the same calculators the DM uses.
import {catalog,fixture,classRow,rows} from './fixtures.mjs';
import {arena,service,hero,report} from './arena.mjs';
import {enemy} from './scene.mjs';
import assert from 'node:assert/strict';
const run=report('actions'),ogre=enemy('Ogre','yard');
for(const [id,cls,l,sub]of rows('Subclass paths'))await run.test('strike.'+id,()=>{
 const h=hero(cls,l,sub);
 const ctx=arena(h,[ogre]),s=ctx.state,b=s.combat.budgets.hero;
 const strike=()=>service.playerAttack(ctx,'hit-'+ctx.evidence.rolls.length,{attackId:'unarmed',targetId:ogre.id});
 assert.throws(()=>service.playerAttack(ctx,'wrong',{attackId:'unarmed',targetId:'unseen'}));
 assert.equal(ctx.evidence.rolls.length,0);assert.equal(b.action,1);
 ctx.face=20;const r=strike();
 assert.equal(r.hit,true);assert.equal(r.critical,true);
 assert.equal(b.action,0);assert.equal(b.bonus,1);assert.equal(b.reaction,1);
 assert.equal(s.world.actors[0].hp.current,ogre.hp.current-r.damage);
 if(h.classLevels.monk)assert.equal(r.damageRoll.sides,l>=5?6:4);
 assert.equal(b.attacksRemaining||0,h.attackCount-1);
 if(h.attackCount===2){ctx.face=1;assert.equal(strike().hit,false);assert.equal(b.attacksRemaining,0)}
 const count=ctx.evidence.rolls.length;assert.throws(strike);assert.equal(ctx.evidence.rolls.length,count);
 return {attempts:h.attackCount};
});
const offense=['magic-missile','fire-bolt'];
for(let level=1;level<=8;level++){
 for(const id of [...offense,'light','mage-hand','shield','mage-armor','misty-step']){
  const sp=catalog.spells.find(x=>x.runtimeId===id);
  await run.test('wizard.'+level+'.'+id,()=>{
   const a=fixture([classRow('wizard',level)],{focus:sp.id}).character;
   const ctx=arena(a,[ogre]),s=ctx.state,b=s.combat.budgets.hero;
   const cast=()=>service.cast(ctx,'spell',{spellId:id,targetId:offense.includes(id)?ogre.id:a.id,options:id==='misty-step'?{destination:{x:2,y:8}}:{}});
   const resource=s.character.resources.find(p=>p.id==='spellSlots'+sp.level);
   if(id==='misty-step'&&level<3){assert.throws(cast,/not known/);return {blocked:'pre-unlock'}}
   if(id==='shield'){assert.throws(cast,/reaction/);assert.equal(b.reaction,1);return {blocked:'no reaction trigger'}}
   ctx.face=20;const result=cast();
   assert.equal(result.spellId,id);assert.equal(b[id==='misty-step'?'bonus':'action'],0);
   if(sp.level)assert.equal(resource.current,resource.max-1);
   if(id==='magic-missile'){assert.equal(result.damage,6);assert.equal(result.rolls.length,3)}
   if(id==='fire-bolt'){assert.equal(result.damage,level>=5?4:2);assert.equal(result.critical,true)}
   if(id==='misty-step'){assert.equal(b.movement,a.speed);assert.equal(s.scene.markers[0].y,8)}
   if(id==='mage-armor')assert.equal(s.character.ac,13+Math.floor((a.abilities.dex-10)/2));
   if(['light','mage-hand'].includes(id))assert.equal(s.character.effects.at(-1).id,id);
   const before=structuredClone(s);assert.throws(cast);assert.deepEqual(s,before);
   if(sp.level){
    const empty=arena(a,[ogre]);empty.state.character.resources.filter(p=>p.id.startsWith('spellSlots')).forEach(p=>p.current=0);
    const old=structuredClone(empty.state);
    assert.throws(()=>service.cast(empty,'no-slot',{spellId:id,targetId:ogre.id,options:{}}),/slot/i);
    assert.deepEqual(empty.state,old);assert.equal(empty.evidence.rolls.length,0);
   }
   return {cast:id};
  });
 }
}
for(const [id,cls,l]of rows('Level grid')){
 for(const actionId of ['second-wind','action-surge'])await run.test(id+'.'+actionId,()=>{
  const ctx=arena(hero(cls,l)),s=ctx.state,a=s.character,b=s.combat.budgets.hero;
  const act=()=>{ctx.request.command={kind:'action',actionId};return service.perform(ctx,{operationId:actionId,actionId})};
  const wind=actionId==='second-wind',allowed=cls==='Fighter'&&(wind||l>=2);
  a.hp.current-=4;
  if(!allowed){
   const original=structuredClone(s);assert.throws(act);assert.deepEqual(s,original);
   assert.equal(ctx.evidence.rolls.length,0);return {refusal:true};
  }
  const result=act();assert.equal(result.action,actionId);
  if(wind){assert.equal(result.healed,Math.min(l+1,4));assert.equal(b.bonus,0)}
  else assert.equal(b.action,2);
  ctx.performed=false;const n=ctx.evidence.rolls.length;
  assert.throws(act);assert.equal(ctx.evidence.rolls.length,n);
  return {refusal:false};
 });
}
for(const [id,cls,l]of rows('Level grid'))for(const prefix of ['','wind-','cunning-'])for(const action of ['dash','disengage']){
 const actionId=prefix+action;
 await run.test(id+'.'+actionId,()=>{
  const ctx=arena(hero(cls,l)),s=ctx.state,a=s.character,b=s.combat.budgets.hero;
  ctx.request.command={kind:'action',actionId};service.validateCommand(ctx.request.command);
  const act=()=>service.perform(ctx,{operationId:actionId,actionId});
  const eligible=!prefix||l>=2&&cls===(prefix==='wind-'?'Monk':'Rogue');
  const ki=a.resources.find(x=>x.id==='ki'),old=ki?.current;
  if(!eligible){assert.throws(act);assert.deepEqual(s,ctx.base);return {refusal:true}}
  const result=act();assert.equal(result.action,actionId);
  assert.equal(b.action,prefix?1:0);assert.equal(b.bonus,prefix?0:1);
  assert.equal(b.movement,a.speed*(action==='dash'?2:1));assert.equal(!!b.disengaged,action==='disengage');
  if(ki)assert.equal(ki.current,old-(prefix==='wind-'?1:0));
  ctx.performed=false;const state=structuredClone(s);assert.throws(act);assert.deepEqual(s,state);
  return {refusal:false};
 });
}
run.finish();
