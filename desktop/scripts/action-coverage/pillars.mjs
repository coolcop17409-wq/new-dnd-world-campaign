import assert from 'node:assert/strict';
import {arena,hero,service,report} from './arena.mjs';
import {enemy} from './scene.mjs';
import {rows} from './fixtures.mjs';
import {executeDMAdjudication as execute} from '../../src/dm-adjudication.mjs';
import {consumeBudget} from '../../src/combat-integrity.mjs';
import {movementCost} from '../../src/mechanics-v5.mjs';
const run=report('pillars');
const cast=[enemy('Bandit','yard'),enemy('Scout','yard',1),enemy('Guard','yard',2)];
const refs=['rules/synthetic-2014.md'];
const noncombat={
 S01:['perception','The courier left by the gate.'], S02:['persuasion','You may look at the ledger here.'],
 S03:['deception','You claim the captain sent you.'], S04:['insight','The boatman says the water was low.'],
 S05:['intimidation','I heard your warning.'], S06:['performance','There is a fiddler in the back.'],
 S07:[null,'A boat would cost twelve silver.'], S08:[null,'We have no agreement yet.'],
 S09:['persuasion','I will consider joining you.'], S10:[null,'The mark means wait.'],
 S11:[null,'I will tell the captain what I saw.'], S12:[null,null],
 E01:['investigation','The bridge has a loose plank.'], E02:['perception','The keyhole is rusty.'],
 E03:['survival','I saw tracks by the spring.'], E04:['athletics','The top window faces the river.'],
 E05:['stealth','I heard voices further up the trail.'], E06:['arcana','A blue mark stains the stone.'],
 E07:['animal-handling','The dog limps when it walks.'], E08:['survival','I can take first watch.'],
 E09:[null,'The horses are still on the quay.'], E10:['history','The workshop is open.'],
 E11:['nature','The ford is flooded today.'], E12:[null,'A ferry needs a licensed berth.']
};
function perform(ctx,actionId,fields={},dc=null){
 ctx.request.command={kind:'action',actionId,...fields};
 return service.perform(ctx,{operationId:actionId,actionId,...fields,dc,basis:'Fixture with prepared circumstances.'});
}
async function challenge(h,card,input){
 const [skill,line]=noncombat[card];
 for(const face of [9,10]){
  const ctx=arena(h,cast),s=ctx.state,a=s.character,[speaker,listener,other]=s.world.actors;
  ctx.request.input=input;ctx.face=face;ctx.base.combat=s.combat=null;
  const secret='Private recognition '+ctx.request.requestId;
  speaker.knowledge=[secret];
  if(line){
   const hears=face===10;
   const event={kind:'dialogue',speakerId:speaker.id,statement:line,audienceIds:[listener.id,...hears?[a.id]:[]]};
   await execute(service,ctx,'record_fiction',{operationId:'listen',basis:'Synthetic witness within earshot of the stated audience.',eventJson:JSON.stringify(event),sourceRefs:[]});
   const heard=listener.knowledge.at(-1);
   assert.equal(heard.certainty,'reported');assert.equal(heard.speakerId,speaker.id);
   assert.equal(heard.text,line);assert.deepEqual(other.knowledge,[]);
   assert.equal(JSON.stringify(s.known).includes(line),hears);
   assert.ok(!JSON.stringify(s.known).includes(secret));
  }else{
   ctx.ooc=true;
   await assert.rejects(execute(service,ctx,'record_fiction',{operationId:'ooc',basis:'A question about the game.',eventJson:JSON.stringify({kind:'dialogue',speakerId:speaker.id,statement:'A new agreement.',audienceIds:[a.id]}),sourceRefs:[]}));
   assert.deepEqual(s.known.facts,[]);
  }
  if(skill){
   const m=a.skills.find(x=>x.id===skill).modifier;
   // A fresh typed player check after the independently recorded NPC statement.
   ctx.performed=false;
   const {roll}=perform(ctx,'check',{skillId:skill},10+m);
   assert.equal(roll.total,face+m);assert.equal(roll.success,face===10);
   assert.equal(s.world.checks.length,1);
  }
  assert.deepEqual(s.clock,ctx.base.clock);assert.deepEqual(a.inventory,h.inventory);
  assert.deepEqual(a.currency,h.currency);assert.deepEqual(s.world.agreements,[]);assert.deepEqual(s.party,[]);
 }
 return {probe:skill||'noncommitment',privacy:true};
}
async function combat(h,card,input){
 const ctx=arena(h,card==='C04'?[enemy('Giant Spider','yard')]:cast);
 const s=ctx.state,a=s.character,[t,u]=s.world.actors,b=s.combat.budgets[a.id];
 ctx.request.input=input;
 const weapon=a.attacks.find(x=>x.id==='unarmed');
 const roll=(target=t,attack=weapon)=>service.attackRoll(ctx,'strike',a,target,attack,{player:true});
 const spend=k=>consumeBudget(s,a.id,k);
 const effect=(operationId,budget,kind,params={})=>execute(service,ctx,'apply_effects',{operationId,basis:'Synthetic downhill lip, with complete cover for hiding.',sourceRefs:refs,effectsJson:JSON.stringify({actorId:a.id,budget,effects:[{kind,actorId:a.id,...params}]})});
 switch(card){
 case 'C01':
  s.combat.index=1;assert.throws(()=>perform(ctx,'dodge'),/turn/);assert.equal(b.action,1);
  s.combat.index=0;perform(ctx,'dodge');assert.equal(b.action,0);assert.equal(service.attackRoll(ctx,'foe',t,a,t.attacks[0]).roll.mode,'disadvantage');break;
 case 'C02':{
  const shot={...weapon,ranged:true,range:30,longRange:60};
  s.scene.markers.splice(2);s.combat.order.splice(2);
  for(const [distance,cover]of [[30,0],[60,2],[65,5]]){
   s.scene.markers[1].x=2+distance/5;s.scene.cover[t.id]=cover;
   if(distance>60)assert.throws(()=>roll(t,shot),/beyond/);
   else{const r=roll(t,shot);assert.equal(r.roll.mode,distance===30?'normal':'disadvantage');assert.equal(r.ac,t.ac+cover)}
  }break;
 }
 case 'C03':
  await effect('move','none','position',{before:{x:2,y:2},after:{x:2,y:3},mode:'walk'});
  assert.equal(b.movement,a.speed-5);assert.equal(roll().targetId,t.id);
  await assert.rejects(effect('too-far','none','position',{before:{x:2,y:3},after:{x:2,y:30},mode:'walk'}));assert.equal(s.combat.budgets[a.id].movement,a.speed-5);break;
 case 'C04':{
  s.scene.markers[1].x=10;ctx.face=20;
  await effect('dismount','none','dismount');
  const params={targetId:t.id,screen:'Behind the ridge, outside blindsight.'};
  if(!(a.classLevels.rogue>=2)){
   await assert.rejects(effect('early','bonus','hide',params));assert.equal(ctx.evidence.rolls.length,0);
   await effect('hide','action','hide',params);
  }else await effect('hide','bonus','hide',params);
  // Rejected steps restore a full snapshot. Re-read the live test object.
  const budget=ctx.state.combat.budgets[a.id];
  assert.equal(budget.movement,a.speed-Math.floor(a.speed/2));assert.equal(budget.action,a.classLevels.rogue>=2?1:0);
  assert.equal(budget.bonus,a.classLevels.rogue>=2?0:1);assert.equal(ctx.evidence.rolls.length,1);break;
 }
 case 'C05':
  t.hp.current=1;ctx.face=20;service.applyAttack(ctx,'first',roll());assert.ok(t.defeated);
  assert.equal(u.hp.current,u.hp.max);assert.equal(a.attackCount>=2,!!(a.level>=5&&['fighter','monk','barbarian','paladin','ranger'].some(id=>a.classLevels[id])||a.level>=6&&/bladesinging|swords|valor/i.test(a.subclass)||a.level>=5&&/armorer|battle smith/i.test(a.subclass)));break;
 case 'C06':case 'C10':
  a.conditions=['grappled'];a.grappledBy={actorId:t.id,dc:14};ctx.face=card==='C06'?20:1;
  assert.equal(perform(ctx,'escape-grapple',{skillId:card==='C06'?'athletics':'acrobatics'}).roll.success,card==='C06');
  assert.equal(b.action,0);assert.equal(a.conditions.includes('grappled'),card==='C10');break;
 case 'C07':
  a.conditions=['prone'];b.movement=Math.floor(a.speed/2)-1;
  assert.throws(()=>perform(ctx,'stand-up'),/movement/);b.movement++;
  perform(ctx,'stand-up');assert.equal(b.movement,0);assert.equal(b.action,1);
  assert.equal(movementCost({feet:10,crawl:true,difficult:true}),30);break;
 case 'C08':
  spend('action');s.combat.index=1;s.combat.pendingReaction={targetId:a.id};
  assert.throws(()=>spend('reaction'));consumeBudget(s,a.id,'reaction',{resolvingReaction:true});
  assert.throws(()=>consumeBudget(s,a.id,'reaction',{resolvingReaction:true}));break;
 case 'C09':
  s.scene.markers[2].x=2;s.scene.markers[2].y=3;
  s.scene.cover[t.id]=2;s.scene.cover[u.id]=5;assert.equal(roll().ac,t.ac+2);assert.equal(roll(u).ac,u.ac+5);
  assert.equal(b.action,1);break;
 case 'C11':
  a.hp.current=0;a.conditions=['unconscious'];assert.throws(()=>perform(ctx,'dodge'));
  service.damage(ctx,'impact',a,1,'bludgeoning',true);assert.equal(a.deathSaves.failures,2);assert.equal(b.action,1);break;
 case 'C12':
  ctx.denied=true;await assert.rejects(effect('retreat','none','position',{before:{x:2,y:2},after:{x:2,y:3},mode:'walk'}));assert.deepEqual(s.scene.markers,ctx.base.scene.markers);assert.deepEqual(s.combat.budgets,ctx.base.combat.budgets);break;
 default:assert.fail(card);
 }
 return {probe:card};
}
for(const batch of ['Core cases','Three pillars']){
 for(const row of rows(batch)){
  const [id,cls,l,sub,pillar,card,input]=batch==='Core cases'?[...row.slice(0,3),undefined,...row.slice(3)]:[...row.slice(0,6),row[8]];
  await run.test(id,async()=>{
   const h=hero(cls,l,sub),details=await (pillar==='Combat'?combat:challenge)(h,card,input);
   return {batch,card,...details};
  });
 }
 console.log(batch,run.cases.length);
}
run.finish();
