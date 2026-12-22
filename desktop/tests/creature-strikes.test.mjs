import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hero,arena,service} from '../scripts/action-coverage/arena.mjs';
import {enemy,scene,schedule} from '../scripts/action-coverage/scene.mjs';
import {modelConfig} from '../scripts/action-coverage/online-run.mjs';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {creatureChoice} from '../src/creature-strikes.mjs';
import {holdPlayerReaction,exactCombatConsent} from '../src/dm-authority.mjs';
import {combatOptions,draftAction} from '../src/renderer/play-options.ts';
import {pendingGazeText} from '../src/combat-traits.mjs';
import {checkTurnFacts} from '../src/turn-facts.mjs';
test('contradictory result drafts still leave the gaze choice playable after reopening',async()=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'sdnd-gaze-')));
 let store=new CampaignStore(dir);
 try{
  let calls=0;
  const provider={respond:async()=>{
    const narration='You rolled 19 on your Constitution save and succeeded.';
    if(++calls===2)return {text:narration,output:[{type:'message',role:'assistant',content:[{type:'output_text',text:narration}]}],toolCalls:[]};
    assert.equal(calls,1);
    const args={pendingDecision:'Before Dodge, do you avert your eyes or face the basilisk’s gaze?',changed:false,milestone:null,narration};
    return {text:'',output:[{type:'function_call',call_id:'gaze',name:'finish_turn',arguments:JSON.stringify(args)}],
      toolCalls:[{namespace:'game',name:'finish_turn',id:'gaze',arguments:args}]};
  }};
  const service=new GameService({...modelConfig({},{model:'synthetic'},dir),store,provider});
  const {id,prompt}=await scene(service,schedule.find(r=>r[0]==='sample.barbarian.L5.3'));
  const before=store.load(id),requestId=randomUUID();
  await service.submit({campaignId:id,requestId,input:prompt,expectedRevision:0});
  store.close();store=new CampaignStore(dir);
  const reply=store.history(id,4).at(-1).content;
  assert.match(reply,/avert your eyes or face its gaze/);
  assert.doesNotMatch(reply,/19|couldn.t verify/);
  assert.equal(calls,2);
  assert.deepEqual(store.load(id),before);
  assert.equal(store.request(id,requestId).result.evidence.rolls.length,0);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
test('a rejected gaze description retains the verified DM choice without assuming a save',()=>{
 const ctx=arena(hero('barbarian',5),[enemy('Basilisk','yard')]);
 Object.assign(ctx,{turnTraits:true,creatureStrikes:true,finished:true,
   replyDecision:'Before Dodge, do you avert your eyes or face the basilisk’s gaze?'});
 const prompt=pendingGazeText(service,ctx);
 assert.match(prompt,/DC 12 Constitution/);
 assert.ok(!checkTurnFacts(ctx,prompt));
 for(const mod of [{changed:true},{performed:true},{replyDecision:'Do you Dodge?'},{finished:false},
    {creatureStrikes:false},{evidence:{rolls:[{}]}},{ooc:true}]){
   assert.equal(pendingGazeText(service,{...ctx,...mod}),undefined);
 }
 assert.deepEqual(ctx.evidence.rolls,[]);
});

test('a reopened hit accepts the exact slot choice via the DM tools without another attack or die',async()=>{
const dir=realpathSync(mkdtempSync(join(tmpdir(),'sdnd-contact-')));let db=new CampaignStore(dir);
try{
 const config=modelConfig({},{model:'synthetic'},dir);
 const svc=new GameService({...config,store:db});svc.draw=service.draw;
 const {id,prompt}=await scene(svc,schedule.find(r=>r[0]==='sample.druid.L6.1'));const state=db.load(id);
 const ctx={id,state,request:{input:prompt},evidence:{operations:[],outcomes:[],rolls:[]},creatureStrikes:true,declaredCombat:true,tactics:true,face:20};
 const r=svc.playerAttack(ctx,'test',{attackId:'unarmed',targetId:'opponent-0'});svc.validateOpenState(state);
 const requestId=randomUUID();db.beginRequest(id,{requestId,input:prompt,expectedRevision:0});db.commit(id,{requestId,expectedRevision:0,state:{...state,revision:1},assistant:'Your attack landed. Cast Absorb Elements or decline?',evidence:ctx.evidence});db.close();db=new CampaignStore(dir);svc.store=db;
 const view=svc.view(id);const act=view.actions.find(a=>a.id==='cast-absorb-elements-spellSlots1');
 let calls=0;const again=new GameService({...config,store:db,provider:{respond:async o=>{calls++;
 if(calls>1)assert.equal(JSON.parse(o.input.at(-1).output).ok,true);
 if(calls>2)throw Error('Too many calls');
 const name=calls===1?'resolve_action':'finish_turn';
 const args=calls===1?{operationId:'choice',commandJson:JSON.stringify(act.command),dc:null,basis:'Contact damage'}:{pendingDecision:'What next?',changed:true,milestone:null,narration:'You cast Absorb Elements. Your ward turns the acid aside. What next?'};
 const id='call_'+calls;
 return {text:'',output:[{type:'function_call',name,arguments:JSON.stringify(args),call_id:id}],toolCalls:[{name,id,namespace:'game',arguments:args}]};}}});
 const res=await again.submit({campaignId:id,requestId:randomUUID(),expectedRevision:1,input:'I cast '+act.name+'.'});
 assert.equal(calls,2);assert.equal(res.pending.length,0);
 const after=db.load(id);
 assert.equal(after.revision,2);assert.equal(after.combat.pendingReaction,null);
 assert.equal(after.combat.budgets.hero.action,0);assert.equal(after.combat.budgets.hero.reaction,0);
 assert.equal(after.character.resources.find(r=>r.id==='spellSlots1').current,
    state.character.resources.find(r=>r.id==='spellSlots1').current-1);
 assert.equal(db.request(id,res.transcript.at(-1).requestId).result.evidence.rolls.length,0);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});

function contact(classId,face=20){
 const foe=enemy('Black Pudding','yard'),ctx=arena(hero(classId,6),[foe]);
 Object.assign(ctx,{creatureStrikes:true,tactics:true,localTurns:true,alliedTurns:true,fastCombat:true,face});
 const {state:s}=ctx,h=s.character,b=s.combat.budgets[h.id];
 const attack=()=>service.playerAttack(ctx,'strike',{attackId:'unarmed',targetId:foe.id});
 return {ctx,s,h,b,attack};
}
for(const id of ['druid','artificer']){
 test(id+' only gets a reaction after contact, and decline applies the same die once',()=>{
  const miss=contact(id,1);
  assert.equal(miss.attack().hit,false);
  assert.ok(!miss.s.combat.pendingReaction);
  const {ctx,s,h,b,attack}=contact(id),hp=h.hp.current,slots=structuredClone(h.resources),hit=attack();
  assert.equal(hit.hit,true);assert.equal(hit.pendingReaction,true);
  assert.equal(b.action,0);assert.equal(b.reaction,1);assert.equal(h.hp.current,hp);
  assert.throws(()=>service.nextTurn(s,ctx),/pending reaction/);
  assert.throws(()=>service.resolveReaction(ctx,'wrong',{actionId:'cast',spellId:'shield'}),/Absorb Elements/);
  const count=ctx.evidence.rolls.length,decline={actionId:'decline-reaction'};
  const result=service.resolveReaction(ctx,'decline',decline);
  assert.deepEqual(result.heldRoll,hit.contact.roll);
  assert.equal(h.hp.current,hp-hit.contact.roll.total);assert.equal(b.reaction,1);
  assert.deepEqual(h.resources,slots);assert.equal(ctx.evidence.rolls.length,count);
  assert.throws(()=>service.resolveReaction(ctx,'duplicate',decline),/no pending/);
 });
 test(id+' chooses the slot, gets correct resistance and charges the next melee hit once',()=>{
  const {ctx,s,h,b,attack}=contact(id),pool=h.resources.find(x=>x.id==='spellSlots2'),before=pool.current;
  attack();
  const command={kind:'action',actionId:'cast',spellId:'absorb-elements',options:{slotResourceId:pool.id,slotLevel:2}};
  ctx.request.input='I cast Absorb Elements using a level 2 spell slot.';
  const consent=()=>exactCombatConsent(ctx,{kind:'mechanical-action',actorId:h.id,changes:command});
  assert.equal(consent(),true);ctx.request.input='What if '+ctx.request.input;assert.equal(consent(),false);
  const r=service.resolveReaction(ctx,'accept',command);
  assert.equal(r.action,'cast');assert.equal(r.spellId,'absorb-elements');assert.equal(r.slotLevel,2);
  assert.equal(r.damage,0);assert.equal(pool.current,before-1);assert.equal(b.reaction,0);
  h.resistances=['acid'];assert.equal(service.damage(ctx,'acid',h,7,'acid').damage,3);
  h.resistances=[];assert.equal(service.damage(ctx,'more',h,7,'acid').damage,3);
  service.nextTurn(s,ctx);service.nextTurn(s,ctx);
  assert.equal(service.damage(ctx,'later',h,7,'acid').damage,7);
  const second=attack();
  assert.equal(second.secondary.type,'acid');assert.equal(second.secondary.roll.faces.length,4);
  assert.ok(!h.effects.some(e=>e.contactWard));
 });
}
test('unavailable spell never holds contact damage or spends a reaction',()=>{
 for(const id of ['fighter','druid']){
  const {h,b,attack}=contact(id);
  if(id==='druid')for(const r of h.resources)if(r.id.startsWith('spellSlots'))r.current=0;
  const before=h.hp.current;
  assert.ok(!attack().pendingReaction);assert.equal(b.reaction,1);assert.equal(h.hp.current,before-1);
 }
});
test('contact prompt shows just the relevant spell slot choices and decline',()=>{
 const cast={id:'cast-absorb-elements-spellSlots1',name:'Absorb Elements using a level 1 spell slot',command:{kind:'action',actionId:'cast'}};
 const skip={id:'decline-reaction',name:'Decline Absorb Elements',command:{kind:'action',actionId:'decline-reaction'}};
 const {actions}=combatOptions({combat:{pendingReaction:{kind:'absorb-elements'}},
   actions:[cast,skip,{id:'cast-shield',command:{kind:'action',actionId:'cast'}}]});
 assert.deepEqual(actions,[cast,skip]);
 assert.equal(draftAction(skip),'I decline Absorb Elements.');
 assert.equal(draftAction(cast),'I cast Absorb Elements using a level 1 spell slot');
});

test('reaction waiver is explicit, request-scoped and conditional on the handoff actually happening',()=>{
 const {ctx,target}=fight('Imp');
 const input='I Dodge and end my turn. Do not spend my reaction.';
 ctx.request.input=input;
 assert.equal(holdPlayerReaction(ctx),false);
 ctx.evidence.outcomes.push({action:'dodge',actorId:target.id},{action:'end-turn'});
 assert.equal(holdPlayerReaction(ctx),true);
 for(const line of ['I Dodge and end my turn.','Ask before you spend my reaction.',input+' Unless it is a critical hit.','What if '+input]){
  ctx.request.input=line;assert.equal(holdPlayerReaction(ctx),false);
 }
 ctx.request.input=input;ctx.creatureStrikes=false;assert.equal(holdPlayerReaction(ctx),false);
});

for(const [name,mode,dc,damage] of [['Young White Dragon','normal',15,5],['Hell Hound','advantage',12,3]]){
 test(name+' checks the cone once and applies Dodge only to Dexterity saves',()=>{
  const {ctx,foe,target,rolls}=fight(name);
  service.applyDodge(target);
  const result=service.npcTurn(ctx,{operationId:'breath',actorId:foe.id,targetId:target.id,action:'breath',basis:'Open ground'});
  assert.equal(result.targets.length,1);
  assert.equal(result.targets[0].save.mode,mode);assert.equal(result.targets[0].save.dc,dc);
  assert.equal(result.targets[0].damage,damage);
  assert.equal(rolls.filter(x=>x.purpose==='breath-damage').length,1);
  assert.equal(foe.resources.find(x=>x.id==='breath-weapon').current,0);
  service.nextTurn(ctx.state,ctx);
  assert.equal(rolls.filter(x=>x.purpose.startsWith('breath-recharge')).length,1);
 });
}
test('conflicting breath save, stale capability or changed white dragon source fail before rolling',()=>{
 for(const variant of ['old','conflict','changed']){
   const {ctx,foe,target,rolls}=fight(variant==='conflict'?'Green Dragon Wyrmling':'Young White Dragon');
   if(variant==='old')ctx.creatureStrikes=false;
   if(variant==='changed')foe.features.find(x=>x.name==='Cold Breath').description+=' New condition.';
   assert.throws(()=>service.npcTurn(ctx,{operationId:'breath',actorId:foe.id,targetId:target.id,action:'breath',basis:'Open ground'}),/source/);
   assert.equal(rolls.length,0);
 }
});
function fight(name,face=20){
 const actor=enemy(name,'yard'),ctx=arena(hero('fighter',8),[actor]);
 Object.assign(ctx,{creatureStrikes:true,tactics:true,localTurns:true,alliedTurns:true,fastCombat:true,face});
 const s=ctx.state,c=s.combat,foe=s.world.actors[0],target=s.character;
 c.index=1;
 const run=()=>service.npcTurn(ctx,{actorId:foe.id,targetId:'hero',operationId:'try',action:creatureChoice(actor).action,basis:'Close quarters'});
 return {ctx,s,c,foe,target,run,rolls:ctx.evidence.rolls};
}
for(const [name,value] of Object.entries({'Mimic':7,'Hell Hound':9,'Green Dragon Wyrmling':6,'Ochre Jelly':8})){
 test(name+' critical damage combines both types into one concentration and temporary HP check',()=>{
   const {run,rolls,target}=fight(name);
   target.hp.temp=3;target.concentration={id:'fixture'};
   const before=target.hp.current,result=run();
   assert.equal(result.damage,value);
   assert.equal(result.absorbed,3);
   assert.equal(target.hp.current,before-value+3);
   assert.equal(rolls.filter(x=>x.purpose==='concentration-save').length,1);
   assert.equal(rolls.filter(x=>x.purpose==='elemental-damage').length,1);
 });
}
test('one immunity never suppresses a separate attack component',()=>{
 const {run,target}=fight('Mimic');
 target.immunities=['acid'];
 assert.equal(run().damage,5);
});
test('a dragon can select Bite and two Claws with fresh rolls for every strike',()=>{
 const {run,rolls}=fight('Young White Dragon');
 const result=run();
 assert.equal(result.strikes.length,3);
 assert.deepEqual(result.strikes.map(s=>s.damage),[10,8,8]);
 assert.equal(rolls.filter(x=>x.purpose==='elemental-damage').length,1);
 assert.equal(rolls.filter(x=>x.purpose==='attack').length,3);
});
test('an imp sting misses cleanly or applies its separate save and poison once',()=>{
 for(const face of [1,20]){
  const {run,rolls}=fight('Imp',face);
  const result=run();
  assert.equal(result.hit,face===20);
  assert.deepEqual(rolls.map(x=>x.purpose),face===20?['attack','damage','poison-save','poison-damage']:['attack']);
  if(result.hit)assert.equal(rolls.at(-1).faces.length,3);
 }
});
test('a swarm needs its target square and sufficient movement before rolling',()=>{
 const blocked=fight('Swarm of Rats');
 blocked.c.budgets[blocked.foe.id].movement=5;
 const before=structuredClone(blocked.s);
 assert.throws(blocked.run,/ten feet/);
 assert.deepEqual(blocked.s,before);
 assert.equal(blocked.rolls.length,0);
 for(const half of [true,false]){
   const {s,foe,run}=fight('Swarm of Rats');
   if(half)foe.hp.current=Math.floor(foe.hp.max/2);
   const hit=run();
   assert.equal(hit.move.cost,10);
   assert.equal(hit.damageRoll.faces.length,half?2:4);
   assert.equal(s.scene.markers[0].x,s.scene.markers[1].x);
 }
});
test('changed sources and armor-damaging attacks do not become simple dual damage',()=>{
 const {foe,run,rolls}=fight('Mimic');
 foe.features[0].description+=' Change.';
 assert.throws(run);
 assert.deepEqual(rolls,[]);
 assert.equal(creatureChoice(enemy('Black Pudding','yard')),undefined);
});

for(const [name,dc]of [['Couatl',15],['Giant Constrictor Snake',16]]){
 test(name+' coils restrain only on hit. Escape releases only the two matching conditions.',()=>{
   const {ctx,target,run}=fight(name);
   assert.equal(run().constrict.escapeDC,dc);
   assert.equal(target.grappledBy.dc,dc);
   target.conditions.push('prone');
   ctx.request.command={kind:'action',actionId:'escape-grapple',skillId:'athletics'};
   service.perform(ctx,{operationId:'escape',actionId:'escape-grapple',skillId:'athletics'});
   assert.deepEqual(target.conditions,['prone']);
   assert.equal(target.grappledBy,undefined);
   const miss=fight(name,1);miss.run();assert.equal(miss.target.grappledBy,undefined);
 });
}
test('a Couatl cannot constrict a large opponent or a second target, and defeat ends the restraint',()=>{
 const large=fight('Couatl');large.target.size='L';
 assert.throws(large.run,/Medium/);
 assert.equal(large.rolls.length,0);
 const f=fight('Couatl');f.run();
 f.c.index=1;f.c.budgets[f.foe.id].action=1;
 assert.throws(f.run,/occupied/);
 service.damage(f.ctx,'rescue',f.foe,450,'force');
 assert.deepEqual(f.target.conditions,[]);
 assert.equal(f.target.grappledBy,undefined);
});
test('the Wight must choose weapon grip and lighting before the first die',()=>{
 for(const grip of ['one','two'])for(const light of ['sun','shade']){
   const {ctx,foe,rolls}=fight('Wight');
   const args={operationId:'swords',actorId:foe.id,targetId:'hero',basis:'Melee in known lighting'};
   assert.throws(()=>service.npcTurn(ctx,{...args,action:'swords'}));
   assert.equal(rolls.length,0);
   const result=service.npcTurn(ctx,{...args,action:'swords-'+grip+'-'+light});
   assert.equal(result.strikes.length,2);
   for(const r of rolls){
     if(r.purpose==='attack')assert.equal(r.mode,light==='sun'?'disadvantage':'normal');
     if(r.purpose==='damage')assert.equal(r.sides,grip==='two'?10:8);
   }
 }
});
