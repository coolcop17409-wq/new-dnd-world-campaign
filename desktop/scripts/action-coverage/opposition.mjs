import {resolveMouther} from '../../src/mouther-turn.mjs';
import {arena,hero,service,report} from './arena.mjs';
import {rows,rules} from './fixtures.mjs';
import {enemy} from './scene.mjs';
import assert from 'node:assert/strict';
const run=report('opposition'),byName=new Map(rules.monsters.rows.map(r=>[r.name,r]));
function engagement(name,cls,level,override){
 const foe=enemy(name,'yard'),ctx=arena(hero(cls,level),[foe]),s=ctx.state,a=s.character;
 ctx.moutherTurns=ctx.localTurns=ctx.tactics=true;
 const act=action=>service.npcTurn(ctx,{actorId:foe.id,action,operationId:'foe',targetId:a.id,basis:'The sentry guards the narrow route to the gate.'});
 assert.throws(()=>act('attack'),/NPC turn/);assert.deepEqual(ctx.state,ctx.base);assert.equal(ctx.evidence.rolls.length,0);
 s.combat.index=1;ctx.face=1;
 const blocked=foe.specialTurn||!foe.attacks.length;
 if(blocked){
  const old=structuredClone(s);assert.throws(()=>act('attack'),{code:'UNSUPPORTED_ACTION'});
  assert.deepEqual(s,old);assert.equal(ctx.evidence.rolls.length,0);
 }
 const action=override||(name==='Giant Spider'?'web':blocked?'dodge':foe.multiattack?.length?'multiattack':'attack');
 const result=act(action);
 assert.equal(s.combat.round,2);assert.equal(s.combat.index,0);assert.equal(result.nextActorId,a.id);
 if(action==='dodge')assert.ok(s.world.actors[0].effects.some(x=>x.id==='dodge'));
 else if(action==='breath'){
  assert.ok(a.hp.current<a.hp.max);
  assert.equal(s.world.actors[0].resources.find(x=>x.id==='breath-weapon').current,0);
 }else{
  assert.equal(a.hp.current,a.hp.max);
  assert.equal(ctx.evidence.rolls.length,action==='multiattack'?foe.multiattack.length:1);
 }
 assert.throws(()=>act('attack'),/NPC turn/);
 ctx.request.command={kind:'action',actionId:'disengage'};
 let saves;
 if(name==='Gibbering Mouther'){
  assert.throws(()=>service.perform(ctx,{operationId:'early',actionId:'disengage'}),/turn-start/);
  ctx.face=20;
  saves=resolveMouther(service,ctx).checks.map(x=>x.trait);
  assert.deepEqual(saves,['Aberrant Ground','Gibbering']);
 }
 service.perform(ctx,{operationId:'reply',actionId:'disengage'});
 const b=s.combat.budgets[a.id];
 assert.equal(b.action,0);assert.equal(b.movement,a.speed);assert.equal(b.reaction,1);
 assert.equal(s.combat.index,0);assert.equal(s.combat.round,2);
 assert.equal(b.disengaged,true);
 return {action,blocked,reply:'disengage',saves};
}
function bypass(name,cls,level){
 // Study the sentry from a concealed route. The actor stays outside its
 // special senses. This tests a check threshold, not automatic invisibility.
 const foe=enemy(name,'yard'),ctx=arena(hero(cls,level),[foe]),s=ctx.state,a=s.character;
 const dc=byName.get(name).senses.passive_perception;
 assert.equal(foe.senses.passive_perception,dc);assert.ok(Number.isInteger(dc));
 ctx.base.combat=s.combat=null;
 s.scene.markers[1].x=52;s.world.actors[0].knowledge=['A hidden order.'];
 const skillId='stealth',mod=a.skills.find(x=>x.id===skillId).modifier;
 ctx.request.command={kind:'action',actionId:'check',skillId};
 ctx.face=Math.max(1,Math.min(20,dc-mod));
 const {roll}=service.perform(ctx,{operationId:'avoid',actionId:'check',skillId,dc,basis:'A concealed approach by a noisy river, well outside special senses.'});
 assert.equal(roll.total,ctx.face+mod);assert.equal(roll.success,ctx.face+mod>=dc);
 assert.equal(s.combat,null);assert.equal(a.hp.current,a.hp.max);assert.deepEqual(a.inventory,ctx.base.character.inventory);
 assert.deepEqual(s.known,ctx.base.known);assert.equal(s.world.agreements.length,0);
 return {dc,success:roll.success};
}
for(const [id,name] of rows('Bestiary'))await run.test('handoff.'+id,()=>engagement(name,'Fighter',8));
for(const [id,cls,name,,cr]of rows('Class matchups'))await run.test('response.'+id,()=>{
 const level=Math.min(8,Math.max(1,(Number(cr)||1)+1));
 return {level,...engagement(name,cls,level),avoid:bypass(name,cls,level)};
});
for(const name of ['Chimera','Half-Red Dragon Veteran','Hell Hound','Red Dragon Wyrmling','Young Red Dragon'])await run.test('cone.'+name,()=>engagement(name,'Fighter',8,'breath'));
await run.test('bite',()=>engagement('Giant Spider','Fighter',8,'bite'));
// Reproduce the scheduled single-strike encounters locally with real
// character profiles. The pilot uses service dice, this test uses a critical
// and a miss to exercise both paths without spending a signed-in request.
for(const [id,cls,level,sub,,category,name]of rows('Signed-in schedule').filter(r=>r[5]==='Player action'))await run.test('strike.'+id,()=>{
 const foe=enemy(name,'yard');
 for(const face of [1,20]){
  const ctx=arena(hero(cls,level,sub),[foe]),s=ctx.state;ctx.face=face;
  const budget=s.combat.budgets.hero;
  const strike=()=>service.playerAttack(ctx,'hit',{attackId:'unarmed',targetId:foe.id});
  if(['Black Pudding','Fire Elemental'].includes(name)&&s.character.spells.some(x=>x.id==='absorb-elements'&&x.prepared!==false)){
   const before=structuredClone(s);assert.throws(strike,/Absorb Elements/);
   assert.equal(ctx.evidence.rolls.length,0);assert.deepEqual(s,before);
   budget.reaction=0; // Separate precondition for the forced face tests.
  }
  const result=strike();
  assert.equal(result.hit,face===20);assert.equal(budget.action,0);
  if(!s.combat)assert.ok(s.world.actors[0].defeated&&s.world.actors[0].hp.current===0);
  assert.equal(ctx.evidence.rolls.filter(r=>r.purpose==='attack').length,1);
  if(face===1)continue;
  const base=result.damageRoll?.total??result.flatDamage;
  const magic=cls==='Monk'&&level>=6;
  const applies=rules=>rules.some(r=>r==='bludgeoning'||!magic&&r.includes('bludgeoning')&&r.includes('nonmagical'));
  const expected=applies(foe.immunities)?0:applies(foe.resistances)?Math.floor(base/2):applies(foe.vulnerabilities)?base*2:base;
  assert.equal(result.damage,expected);
 }
 return {category,name,level,action:'unarmed'};
});
run.finish();
