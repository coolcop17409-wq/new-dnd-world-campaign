import test from 'node:test';
import assert from 'node:assert/strict';
import {arena,hero,service} from '../scripts/action-coverage/arena.mjs';
import {enemy,schedule,scene} from '../scripts/action-coverage/scene.mjs';
import {modelConfig} from '../scripts/action-coverage/online-run.mjs';
import {declaredCombatSteps,exactCombatConsent} from '../src/dm-authority.mjs';
import {closeCombatProfile} from '../src/creature-melee.mjs';
import {restoreDrain} from '../src/shadow-drain.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

function fresh(input){
 const ctx=arena(hero('fighter',5));
 Object.assign(ctx,{tactics:true,postureLanguage:true,declaredCombat:true});
 ctx.request.input=input;
 return ctx;
}
test('a Shadow in sunlight has disadvantage, only a hit drains once, and restoration is reversible',()=>{
 for(const [action,face,mode]of [['drain-sun',20,'disadvantage'],['drain-shade',1,'normal']]){
  const ctx=arena(hero('fighter',8),[enemy('Shadow','yard')]);
  Object.assign(ctx,{declaredCombat:true,tactics:true,face});
  const s=ctx.state,a=s.character;
  const before=structuredClone(a);
  s.combat.index=1;
  const out=service.npcTurn(ctx,{operationId:'drain',actorId:'opponent-0',targetId:'hero',action,basis:'Known light level'});
  assert.equal(ctx.evidence.rolls[0].mode,mode);
  assert.equal(ctx.evidence.rolls.filter(r=>r.purpose==='strength-drain').length,face===20?1:0);
  if(out.hit){
   assert.ok(out.critical);
   assert.equal(out.strengthDrain.die.faces.length,1);
   assert.equal(a.abilities.str,before.abilities.str-1);
   assert.equal(a.saves.find(x=>x.id==='str').modifier,before.saves.find(x=>x.id==='str').modifier-1);
   assert.deepEqual(restoreDrain(a),{before:before.abilities.str-1,after:before.abilities.str});
  }
  assert.deepEqual(a.attacks,before.attacks);
  assert.deepEqual(a.saves,before.saves);
  assert.deepEqual(a.skills,before.skills);
  assert.deepEqual(a.abilities,before.abilities);
  assert.equal(restoreDrain(a),undefined);
 }
});
test('manual adjudication required before any roll for potentially lethal Strength reduction',()=>{
 const ctx=arena(hero('fighter',8),[enemy('Shadow','yard')]);
 Object.assign(ctx,{declaredCombat:true,tactics:true,face:20});
 ctx.state.character.abilities.str=4;
 ctx.state.combat.index=1;
 assert.throws(()=>service.npcTurn(ctx,{operationId:'drain',actorId:'opponent-0',targetId:'hero',action:'drain-sun',basis:'Direct sunlight'}),/risk of death/);
 assert.equal(ctx.evidence.rolls.length,0);
});
test('whole-message combat instructions never confer authority for an unrequested step',()=>{
 const input='I take Dodge and end my turn. Do not spend my reaction.';
 const ctx=fresh(input);
 const steps=declaredCombatSteps(ctx);
 assert.deepEqual(steps.map(x=>x.actionId),['dodge','end-turn']);
 const consent=changes=>exactCombatConsent(ctx,{kind:'mechanical-action',actorId:'hero',changes});
 assert.equal(consent(steps[1]),false);
 ctx.performed=true;
 ctx.evidence.outcomes.push({actorId:'hero',action:'dodge'});
 assert.equal(consent(steps[1]),false);
 ctx.state.combat.budgets.hero.action=0;
 assert.equal(consent(steps[1]),true);
 assert.equal(consent({...steps[1],targetId:'other'}),false);
 for(const message of ['Could '+input,input+' Actually wait.','I Dodge and end my turn if it works.','"I punch the Goblin once."','I punch the Goblin once if it approaches.','I take Dodge and end your turn.','I punch the Goblin once. Attack again.'])
   assert.deepEqual(declaredCombatSteps(fresh(message)),[]);
});
test('local attack needs a unique visible opponent and a free grounded turn',()=>{
 const strike='I punch the Goblin once.';
 assert.equal(declaredCombatSteps(fresh(strike))[0]?.attackId,'unarmed');
 for(const edit of [
   c=>c.declaredCombat=false,c=>c.ooc=true,c=>c.state.scene.markers[1].x=8,
   c=>c.state.scene.markers[1].visible=false,c=>c.state.scene.approximate=true,
   c=>c.state.combat.pendingReaction={},c=>c.state.combat.budgets.hero.moutherStart=[{}],
   c=>c.state.character.mounted=true,c=>c.state.combat.index=1,c=>c.state.character.hp.current=0,
   c=>c.state.pendingDecision='Choose whether to use Sneak Attack.',
   c=>c.state.world.actors.push(structuredClone(c.state.world.actors[0]))
 ]){
  const ctx=fresh(strike);edit(ctx);assert.deepEqual(declaredCombatSteps(ctx),[],String(edit));
 }
});
test('posture cannot pre-authorize an impossible stand or invent an action',()=>{
 const c=fresh('I drop prone and stand up immediately using half my movement. If I can stand, I take Dodge. Stop there without ending my turn.');
 assert.deepEqual(declaredCombatSteps(c).map(x=>x.actionId),['drop-prone','stand-up','dodge']);
 c.state.combat.budgets.hero.movement=1;
 assert.deepEqual(declaredCombatSteps(c),[]);
});
for(const [name,sequence] of Object.entries({Scout:'shortsword shortsword',Manticore:'bite claw claw','Bandit Captain':'scimitar scimitar dagger',Unicorn:'hooves horn',Dryad:'club',Mage:'dagger'})){
 test(name+' melee branch verifies the exact source and resolves each strike once',()=>{
  const ctx=arena(hero('fighter',8),[enemy(name,'yard')]);
  Object.assign(ctx,{tactics:true,declaredCombat:true,face:20});
  const s=ctx.state,a=s.world.actors[0],c=s.combat,b=c.budgets[a.id];
  c.index=1;
  const args={actorId:a.id,targetId:'hero',action:'melee-series',operationId:'series',basis:'Close quarters'};
  assert.deepEqual(closeCombatProfile(a,b).map(x=>x.id),sequence.split(' '));
  const clean=structuredClone(a.features);
  a.features[0].description+=' Changed';
  assert.throws(()=>service.npcTurn(ctx,args));
  assert.equal(ctx.evidence.rolls.length,0);
  a.features=clean;
  const out=service.npcTurn(ctx,args);
  assert.deepEqual(out.strikes.map(r=>r.attackId),sequence.split(' '));
  assert.equal(ctx.evidence.rolls.filter(r=>r.purpose==='attack').length,out.strikes.length);
  assert.ok(s.character.hp.current<s.character.hp.max);
  assert.equal(out.nextActorId,'hero');
  assert.throws(()=>service.npcTurn(ctx,args));
 });
}
test('unresolved charge, magical club and unsupported riders stay with the DM',()=>{
 const unicorn=enemy('Unicorn','yard'),dryad=enemy('Dryad','yard');
 assert.equal(closeCombatProfile(unicorn,{movement:unicorn.speed-5}),undefined);
 dryad.concentration={id:'shillelagh'};
 assert.equal(closeCombatProfile(dryad,{}),undefined);
 assert.equal(closeCombatProfile(enemy('Shadow','yard'),{}),undefined);
});
test('interruption after local attack reuses the original die, request and local results on disk',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'sdnd-declared-')));
 let store=new CampaignStore(dir);
 t.after(()=>{store.close();rmSync(dir,{force:true,recursive:true})});
 const config=modelConfig({}, {model:'synthetic'},dir);
 const issued=[],provider={respond:async o=>{
   issued.push(o.input.at(-1).content);
   throw Object.assign(Error('Fixture transport break'),{code:'response_incomplete'});
 }};
 const build=()=>new GameService({...config,store,provider});
 const svc=build(),row=schedule.find(r=>r[0]==='sample.artificer.L1.1');
 const {id,prompt}=await scene(svc,row),requestId=randomUUID();
 await assert.rejects(svc.submit({campaignId:id,requestId,expectedRevision:0,input:prompt}),/Fixture transport/);
 const rolls=()=>store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:'));
 const first=rolls();assert.ok(first.length);
 assert.equal(store.load(id).revision,0);
 store.close();store=new CampaignStore(dir);
 await assert.rejects(build().retry({campaignId:id,requestId}),/Fixture transport/);
 assert.equal(issued.length,2);
 assert.ok(issued[0].includes('localResults'));
 assert.equal(issued[0],issued[1]);
 assert.deepEqual(rolls(),first);
 assert.equal(store.load(id).revision,0);
});
