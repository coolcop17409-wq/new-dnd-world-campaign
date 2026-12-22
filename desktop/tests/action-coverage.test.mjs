import test from 'node:test';
import assert from 'node:assert/strict';
import {classRow,fixture,build,rows,catalog} from '../scripts/action-coverage/fixtures.mjs';
import {arena,hero,service} from '../scripts/action-coverage/arena.mjs';
import {enemy,team} from '../scripts/action-coverage/scene.mjs';
import {protectionBonus,gazeReminder} from '../src/combat-traits.mjs';
import {stageMouther,resolveMouther,moutherOpportunity} from '../src/mouther-turn.mjs';
import {combatDiceGuide} from '../src/dm-contract.mjs';
import {freshBudget} from '../src/mechanics-v5.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {exactCombatConsent} from '../src/dm-authority.mjs';
import {dismount} from '../src/combat-hide.mjs';
import {previewCharacter} from '../src/character-creator.mjs';

function use(ctx,actionId,options){
 ctx.performed=false;
 ctx.request.command={kind:'action',actionId,...options?{options}:{}};
 return service.perform(ctx,{operationId:actionId,actionId});
}
function exposed(){
 const ctx=arena(hero('sorcerer',8),[enemy('Gibbering Mouther','yard')]);
 ctx.moutherTurns=true;
 return ctx;
}
test('both Mouther saves precede posture, Dodge and ending the turn and cannot be repeated',()=>{
 for(const face of [1,20]){
  const ctx=exposed(),s=ctx.state,b=s.combat.budgets.hero;
  ctx.face=face;stageMouther(service,ctx,s);
  for(const id of ['drop-prone','dodge','end-turn'])assert.throws(()=>use(ctx,id),/turn-start/);
  assert.equal(ctx.evidence.rolls.length,0);
  const result=resolveMouther(service,ctx);
  assert.deepEqual(result.checks.map(x=>x.trait),['Aberrant Ground','Gibbering']);
  assert.deepEqual(result.checks.map(x=>x.save.dc),[10,10]);
  assert.equal(result.requestedActionPerformed,false);
  assert.equal(result.voluntaryActions,face===20);
  assert.throws(()=>resolveMouther(service,ctx),/No pending/);
  assert.equal(ctx.evidence.rolls.length,face===1?3:2);
  if(face===1){
   assert.equal(b.gibbering,1);
   assert.equal(b.movement+b.action+b.bonus+b.reaction,0);
   assert.throws(()=>use(ctx,'dodge'),/Gibbering/);
  }else{
   assert.equal(b.action,1);
   use(ctx,'drop-prone');use(ctx,'stand-up');use(ctx,'dodge');
   assert.equal(b.action,0);
  }
  service.nextTurn(s,ctx);service.nextTurn(s,ctx);
  assert.equal(s.combat.budgets.hero.gibbering,undefined);
  assert.ok(s.combat.budgets.hero.moutherStart);
 }
});
test('Mouther range, hearing, source integrity and replay gate apply at turn start only',()=>{
 for(const [distance,deaf,blocked,traits] of [[10,true,false,['Aberrant Ground']],[15,false,false,['Gibbering']],[20,false,false,['Gibbering']],[25,false,false,[]],[20,false,true,[]]]){
  const ctx=exposed(),s=ctx.state;
  s.scene.markers[1].x=2+distance/5;
  if(deaf)s.character.conditions.push('deafened');
  if(blocked)s.world.actors[0].conditions.push('blinded');
  stageMouther(service,ctx,s);
  s.scene.markers[1].x=3;
  if(traits.length)assert.deepEqual(resolveMouther(service,ctx).checks.map(x=>x.trait),traits);
  else assert.throws(()=>resolveMouther(service,ctx),/No pending/);
 }
 const ctx=exposed(),s=ctx.state;
 ctx.moutherTurns=false;stageMouther(service,ctx,s);
 assert.equal(s.combat.budgets.hero.moutherStart,undefined);
 ctx.moutherTurns=true;s.world.actors[0].sourceReferences=[];stageMouther(service,ctx,s);
 assert.equal(s.combat.budgets.hero.moutherStart,undefined);
});
test('failed Aberrant Ground stops standing and Dash without consuming the action',()=>{
 const ctx=exposed(),s=ctx.state;
 ctx.face=1;s.character.conditions.push('deafened','prone');
 stageMouther(service,ctx,s);resolveMouther(service,ctx);
 for(const id of ['stand-up','dash','move'])assert.throws(()=>use(ctx,id),/Aberrant Ground/);
 assert.equal(s.combat.budgets.hero.action,1);
});
test('all eight Gibbering results restrict voluntary actions, preserve dice and distinguish forced behavior',()=>{
 for(let value=1;value<=8;value++){
  const ctx=exposed(),s=ctx.state;
  ctx.face=1;s.scene.markers[1].x=5;stageMouther(service,ctx,s);
  const stub=Object.create(service);
  stub.draw=(c,id,p,spec)=>{const roll=service.draw(c,id,p,spec);if(spec.sides===8){roll.faces=[value];roll.total=value}return roll};
  const result=resolveMouther(stub,ctx);
  assert.equal(result.checks[0].die.total,value);
  assert.match(result.checks[0].compulsory,value<=4?/nothing/:value<=6?/random direction/:/melee attack/);
  assert.equal(result.movement,[5,6].includes(value)?s.character.speed:0);
  assert.equal(s.combat.budgets.hero.reaction,0);
  assert.throws(()=>use(ctx,'drop-prone'),/Gibbering/);
  assert.equal(ctx.evidence.rolls.length,2);
 }
});
test('walking through the outer edge of Aberrant Ground costs only the affected steps, even on overlapping terrain',async()=>{
 const ctx=exposed(),s=ctx.state;
 s.scene.markers[1].x=4; s.scene.difficultCells=[{x:2,y:3}];
 ctx.face=20;stageMouther(service,ctx,s);resolveMouther(service,ctx);
 use(ctx,'disengage');
 const start=s.character.speed;
 use(ctx,'move',{destination:{x:2,y:3}});
 assert.equal(s.combat.budgets.hero.movement,start-10);
 const effect={kind:'position',actorId:'hero',before:{x:2,y:3},after:{x:2,y:5},mode:'walk'};
 await executeDMAdjudication(service,ctx,'apply_effects',{operationId:'walk',basis:'The sorcerer walks two squares away on the open ground.',sourceRefs:['rules/synthetic-2014.md'],effectsJson:JSON.stringify({actorId:'hero',budget:'none',effects:[effect]})});
 assert.equal(s.combat.budgets.hero.movement,start-25);
});
test('general player effects cannot bypass the pending saves',async()=>{
 const ctx=exposed(),s=ctx.state;
 stageMouther(service,ctx,s);
 const effect={kind:'position',actorId:'hero',before:{x:2,y:2},after:{x:2,y:3},mode:'walk'};
 await assert.rejects(executeDMAdjudication(service,ctx,'apply_effects',{operationId:'walk',basis:'The sorcerer walks on the open ground.',sourceRefs:['rules/synthetic-2014.md'],effectsJson:JSON.stringify({actorId:'hero',budget:'none',effects:[effect]})}),/turn-start/);
 assert.equal(s.combat.budgets.hero.movement,s.character.speed);
 assert.equal(ctx.evidence.rolls.length,0);
});
test('a conscious Paladin adds Aura of Protection once to nearby allies and self at level six',()=>{
 const ctx=arena(hero('paladin',6),[enemy('Gibbering Mouther','yard')]),s=ctx.state;
 const a=s.character;
 ctx.moutherTurns=true;ctx.turnTraits=true;
 assert.equal(protectionBonus(ctx,a),2);
 stageMouther(service,ctx,s);
 const checks=resolveMouther(service,ctx).checks;
 for(const [i,ability]of ['str','wis'].entries())assert.equal(checks[i].save.modifier,a.saves.find(x=>x.id===ability).modifier+2);
 const pal={...hero('paladin',6),id:'ally'};pal.abilities.cha=18;
 s.party.push(pal);s.combat.order.push({id:'ally',initiative:8});
 const marker={id:'ally',x:4,y:2};s.scene.markers.push(marker);
 assert.equal(protectionBonus(ctx,a),4);
 assert.equal(protectionBonus(ctx,s.world.actors[0]),0);
 marker.x=5;assert.equal(protectionBonus(ctx,a),2);
 marker.x=4;pal.conditions.push('unconscious');assert.equal(protectionBonus(ctx,a),2);
 a.hp.current=0;assert.equal(protectionBonus(ctx,a),0);
 pal.conditions=[];assert.equal(protectionBonus(ctx,a),4);
 ctx.turnTraits=false;assert.equal(protectionBonus(ctx,a),0);
 ctx.turnTraits=true;s.sourceImport={};assert.equal(protectionBonus(ctx,a),0);
});
test('Gibbering checks a recruit before their own turn, and releases the turn on wait',()=>{
 const ctx=exposed(),s=ctx.state;
 ctx.turnTraits=true;
 const [ally]=team(s.character,1,'yard');
 s.party.push(ally);s.combat.order.splice(1,0,{id:ally.id,initiative:18});
 s.scene.markers.push({id:ally.id,x:4,y:2,visible:true});
 const npc=action=>service.npcTurn(ctx,{operationId:'ally-act',actorId:ally.id,action,basis:'The recruit waits.'});
 service.nextTurn(s,ctx);
 assert.throws(()=>npc('wait'),/turn-start/);
 ctx.face=1;
 const result=resolveMouther(service,ctx);
 assert.equal(result.actorId,ally.id);assert.equal(result.checks.length,2);
 assert.equal(result.voluntaryActions,false);
 assert.throws(()=>npc('dodge'),/Gibbering/);
 npc('wait');
 assert.equal(s.combat.order[s.combat.index].id,'opponent-0');
});
test('Petrifying Gaze prompts a decision on mutual sight, without spending or choosing for the player',()=>{
 const ctx=arena(hero('cleric',5),[enemy('Basilisk','yard')]),s=ctx.state;
 assert.equal(gazeReminder(service,ctx),'');
 ctx.turnTraits=true;
 assert.match(gazeReminder(service,ctx),/avert their eyes/);
 assert.deepEqual(s,ctx.base);assert.equal(ctx.evidence.rolls.length,0);
 s.scene.markers[1].x=9;assert.equal(gazeReminder(service,ctx),'');
 s.scene.markers[1].x=8;assert.ok(gazeReminder(service,ctx));
 s.character.conditions.push('blinded');assert.equal(gazeReminder(service,ctx),'');
 s.character.conditions=[];s.world.actors[0].conditions.push('incapacitated');
 assert.equal(gazeReminder(service,ctx),'');
});
test('compulsory movement records exactly one direction, charges terrain and stops before reactions',()=>{
 const directions=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
 for(const index of [1,2,3,4,5,6,7,8])for(const mode of ['clear','reaction','zero','blocked','legacy']){
  const ctx=exposed(),s=ctx.state,b=s.combat.budgets.hero;
  ctx.gibberingWalk=mode!=='legacy';
  Object.assign(s.scene,{gridWidth:30,gridHeight:30});
  const [dx,dy]=directions[index-1];
  Object.assign(s.scene.markers[0],{x:12,y:12});
  Object.assign(s.scene.markers[1],{x:12-dx,y:12-dy});
  if(mode==='blocked')s.scene.blockedCells=[{x:12+dx,y:12+dy}];
  if(mode!=='reaction')s.combat.budgets['opponent-0'].reaction=0;
  stageMouther(service,ctx,s);
  const stub=Object.create(service);
  stub.draw=(c,id,p,spec)=>{
   c.face=mode!=='zero'&&p==='aberrant-ground-save'?20:1;
   const roll=service.draw(c,id,p,spec);
   if(spec.sides===8){roll.total=p==='gibbering-table'?5:index;roll.faces=[roll.total]}
   return roll;
  };
  const {walk}=resolveMouther(stub,ctx).checks[1];
  assert.equal(ctx.evidence.rolls.filter(x=>x.purpose==='gibbering-direction').length,['zero','legacy'].includes(mode)?0:1);
  if(mode==='legacy'){assert.equal(walk,undefined);continue}
  if(mode==='clear'){
   assert.equal(walk.cost,30);
   assert.equal(walk.steps.length,5);
   assert.deepEqual(s.character.position,{x:12+5*dx,y:12+5*dy});
   assert.equal(b.movement,0);
  }else{
   assert.equal(walk.cost,0);assert.equal(s.scene.markers[0].x,12);
   assert.match(walk.stop,mode==='reaction'?/opportunity/:mode==='zero'?/No movement/:/Blocked/);
  }
  assert.throws(()=>resolveMouther(stub,ctx),/No pending/);
  assert.equal(b.action+b.bonus+b.reaction,0);
 }
});
test('the DM chooses an opportunity bite or pass without changing the saved direction or repeating a roll',()=>{
 for(const mode of ['pass','miss','prone','save']){
  const ctx=exposed(),s=ctx.state,b=s.combat.budgets.hero;
  ctx.moutherReaction=ctx.gibberingWalk=true;
  Object.assign(s.scene,{gridWidth:20,gridHeight:20});
  s.scene.markers[0].x=10;s.scene.markers[1].x=11;
  stageMouther(service,ctx,s);
  const stub=Object.create(service);
  stub.draw=(c,id,p,spec)=>{
   c.face=p==='aberrant-ground-save'||p==='knockdown-save'&&mode==='save'?20:p==='attack'&&mode!=='miss'?19:1;
   const roll=service.draw(c,id,p,spec);
   if(spec.sides===8){roll.total=p==='gibbering-table'?6:7;roll.faces=[roll.total]}
   return roll;
  };
  const start=resolveMouther(stub,ctx).checks[1];
  assert.ok(start.walk.reaction);
  assert.throws(()=>use(ctx,'end-turn'),/mouther-bite/);
  const result=moutherOpportunity(stub,ctx,'reaction',mode!=='pass');
  assert.equal(s.combat.budgets['opponent-0'].reaction,mode==='pass'?1:0);
  assert.equal(result.walk.direction,'west');
  assert.equal(ctx.evidence.rolls.filter(r=>r.purpose==='gibbering-direction').length,1);
  assert.equal(!!result.bite?.hit,['prone','save'].includes(mode));
  if(result.bite?.hit){
   assert.equal(result.bite.damage,5);
   assert.equal(result.bite.proneSave.dc,10);
   assert.equal(s.character.conditions.includes('prone'),mode==='prone');
  }
  assert.ok(b.movement<10);assert.ok(s.scene.markers[0].x<10);
  assert.throws(()=>moutherOpportunity(stub,ctx,'again',true),/No pending/);
 }
});
test('compulsory melee chooses a target once and permits only one explicitly selected melee attack',()=>{
 const ctx=exposed(),s=ctx.state;
 ctx.moutherReaction=true;ctx.face=1;
 stageMouther(service,ctx,s);
 const stub=Object.create(service);
 stub.draw=(c,id,p,spec)=>{
  const r=service.draw(c,id,p,spec);
  if(p==='gibbering-table'){r.total=7;r.faces=[7]}
  return r;
 };
 const result=resolveMouther(stub,ctx);
 assert.equal(result.checks[1].targetId,'opponent-0');
 const hit=(targetId,attackId)=>{
  ctx.performed=false;ctx.request.command={kind:'action',actionId:'attack',attackId,targetId};
  return service.perform(ctx,{operationId:'compulsory',actionId:'attack',targetId,attackId});
 };
 assert.throws(()=>hit('hero','unarmed'),/compulsory target/);
 assert.throws(()=>hit('opponent-0','light-crossbow-phb'),/compulsory target/);
 assert.equal(hit('opponent-0','unarmed').hit,false);
 assert.equal(s.combat.budgets.hero.attacksRemaining,0);
 assert.throws(()=>hit('opponent-0','unarmed'),/Gibbering/);
});
test('paraphrased stand and Dodge needs a successful rise and cannot authorize an extra operation',()=>{
 const ctx=arena(hero('sorcerer',8));
 ctx.postureLanguage=ctx.tactics=true;
 const consent=actionId=>exactCombatConsent(ctx,{kind:'mechanical-action',actorId:'hero',changes:{kind:'action',actionId}});
 for(const text of ['I drop flat and immediately try to stand. Only after I stand, take the Dodge action. No other actions.',
  'Drop prone, rise again using half my movement, then take Dodge only if I am upright. Do not pass my turn.',
  'I go prone, then try to get back on my feet right away. If I can stand, I Dodge. Keep my turn open.']){
  ctx.request.input=text;ctx.performed=false;ctx.evidence.outcomes=[];
  assert.ok(consent('drop-prone'));assert.ok(!consent('dodge'));
  ctx.performed=true;ctx.evidence.outcomes=[{action:'stand-up',actorId:'hero',cost:15}];
  assert.ok(consent('dodge'));assert.ok(!consent('end-turn'));
  for(const other of ['If I can escape, '+text,text+' Actually wait.',text.replace(/dodge/i,'do not dodge')]){
   ctx.request.input=other;assert.ok(!consent('dodge'));
  }
 }
});
test('leaving reach needs a decision until Disengage, even with a spare bonus action',()=>{
 const ctx=arena(hero('rogue',2)),s=ctx.state;
 const step=()=>use(ctx,'move',{destination:{x:1,y:2}});
 assert.throws(step,/opportunity/);assert.deepEqual(s,ctx.base);
 use(ctx,'cunning-disengage');
 assert.equal(s.combat.budgets.hero.action,1);
 s.world.actors[0].features.push({name:'Sentinel'});
 assert.throws(step,/opportunity/);s.world.actors[0].features.pop();
 step();assert.equal(s.combat.budgets.hero.movement,s.character.speed-5);
 service.nextTurn(s,ctx);service.nextTurn(s,ctx);
 assert.equal(s.combat.index,0);assert.ok(!s.combat.budgets.hero.disengaged);
});
test('walking via a DM effect also checks reach along the route and respects spent reactions',async()=>{
 for(const option of ['ordinary','spent','disengage']){
  const ctx=arena(hero('fighter',3));
  const s=ctx.state,foe=s.world.actors[0];
  foe.attacks=[{range:10,ranged:false}];s.scene.markers[0].x=1;
  if(option==='spent')s.combat.budgets[foe.id].reaction=0;
  if(option==='disengage')use(ctx,'disengage');
  const effect={kind:'position',actorId:'hero',before:{x:1,y:2},after:{x:0,y:2},mode:'walk'};
  const walk=()=>executeDMAdjudication(service,ctx,'apply_effects',{operationId:'walk',basis:'The fighter walks away from a visible guard with a long reach.',sourceRefs:['rules/synthetic-2014.md'],effectsJson:JSON.stringify({actorId:'hero',budget:'none',effects:[effect]})});
  if(option==='ordinary'){
   await assert.rejects(walk,/opportunity/);assert.equal(ctx.state.scene.markers[0].x,1);
   assert.equal(ctx.state.combat.budgets.hero.movement,s.character.speed);
  }else{await walk();assert.equal(ctx.state.scene.markers[0].x,0)}
 }
});
test('Dash uses current speed and Step of the Wind needs both permission and ki',()=>{
 const ctx=arena(hero('monk',3)),s=ctx.state,a=s.character;
 const ki=a.resources.find(x=>x.id==='ki'),b=s.combat.budgets.hero;
 a.effects.push({id:'ray-of-frost',localMagic:true,speedPenalty:10});
 a.conditions.push('grappled');assert.throws(()=>use(ctx,'dash'));a.conditions.pop();
 const before=b.movement;
 use(ctx,'dash');assert.equal(b.movement,before+a.speed-10);assert.equal(ki.current,ki.max);
 ki.current=0;assert.throws(()=>use(ctx,'wind-dash'));assert.equal(b.bonus,1);
 ki.current=1;use(ctx,'wind-dash');assert.equal(b.movement,before+2*(a.speed-10));
 assert.equal(ki.current,0);assert.equal(b.bonus,0);
 assert.ok(a.effects.some(x=>x.id==='step-of-the-wind'));
 service.nextTurn(s,ctx);assert.ok(!a.effects.some(x=>x.id==='step-of-the-wind'));
});
test('named weapon proficiencies use singular item names on all starting sheets',()=>{
 for(const c of catalog.classes)for(const a of hero(c.id,1).attacks)assert.ok(a.proficient,c.id+' '+a.name);
 for(const [cls,weapon]of [['rogue','rapier-phb'],['bard','rapier-phb'],['monk','shortsword-phb']]){
  for(const l of [1,5,8]){
   const h=hero(cls,l),a=h.attacks.find(w=>w.id===weapon);
   assert.equal(a.attackBonus,Math.floor((h.abilities[a.ability]-10)/2)+(l<5?2:3));
  }
 }
});
function shadow(){
 const h=hero('barbarian',2),ctx=arena(h,[enemy('Shadow','yard')]),s=ctx.state;
 ctx.localTurns=ctx.alliedTurns=ctx.tactics=ctx.fastCombat=true;
 s.party=team(h,2,'yard');
 for(const [i,a] of s.party.entries()){
  s.known.actors.push({id:a.id,name:a.name});s.combat.allyIds.push(a.id);s.combat.order.push({id:a.id});s.scene.markers.push({id:a.id,x:3+i,y:3,visible:true});s.combat.budgets[a.id]=freshBudget(a.speed);
 }
 s.combat.index=2;
 const kit=s.party[0],foe=s.world.actors[0],attack=(action='sneak:rapier-phb')=>service.npcTurn(ctx,{operationId:'strike',actorId:kit.id,targetId:foe.id,action,basis:'An ally is engaging the Shadow.'});
 return {s,kit,ctx,foe,attack};
}
test('Kit combines rapier and Sneak Attack before one resistance, then control passes to Sela',()=>{
 for(const face of [1,12,20]){
  const {s,ctx,kit,foe,attack}=shadow();ctx.face=face;
  assert.equal(kit.attacks.find(a=>a.id==='rapier-phb').attackBonus,5);
  const result=attack();
  assert.equal(result.hit,face>1);
  if(result.hit){
   const count=face===20?2:1;
   assert.equal(result.sneakAttackRoll.faces.length,count);
   assert.equal(result.damageRoll.faces.length,count);
   assert.equal(result.damage,Math.floor((3+2*count)/2));
   assert.equal(foe.hp.current,foe.hp.max-result.damage);
  }
  assert.equal(ctx.evidence.rolls.length,face===1?1:3);
  assert.equal(s.combat.budgets[kit.id].action,0);
  assert.equal(result.nextActorId,s.party[1].id);assert.throws(()=>attack());
 }
});
test('recruit Sneak Attack requires an eligible hit and verified weapon identity',()=>{
 for(const reason of ['far','disadvantage','used','magic','wrong','nonfinesse']){
  const {s,ctx,kit,attack}=shadow(),item=kit.inventory.find(i=>i.id==='rapier-phb');
  if(reason==='far'){s.scene.markers[0].x=10;s.scene.markers[3].x=10}
  if(reason==='disadvantage')kit.conditions.push('poisoned');
  if(reason==='used')s.combat.budgets[kit.id].sneakAttackUsed=true;
  if(reason==='magic')item.magical=true;
  if(reason==='wrong')item.catalogueId='dagger-phb';
  if(reason==='nonfinesse')item.properties=[];
  const before=structuredClone(s);
  assert.throws(attack,{code:'UNSUPPORTED_ACTION'},reason);assert.deepEqual(s,before);assert.equal(ctx.evidence.rolls.length,0);
 }
 const {attack}=shadow();assert.equal(attack('weapon:rapier-phb').sneakAttackRoll,undefined);
});
test('player weapon damage type codes respect nonmagical resistance and immunity',()=>{
 for(const [name,expected]of [['Shadow',1],['Werebear, Hybrid Form',0]]){
  const h=hero('rogue',1),ctx=arena(h,[enemy(name,'yard')]),s=ctx.state;
  const rapier=s.character.inventory.find(i=>i.id==='rapier-phb');rapier.equipped=true;
  const result=service.playerAttack(ctx,'hit',{attackId:rapier.id,targetId:s.world.actors[0].id});
  assert.equal(result.damage,expected);
 }
});
test('Imp resistance applies to ordinary unarmed damage until verified Ki-Empowered Strikes',()=>{
 for(const [cls,level,magic]of [['fighter',3,false],['monk',5,false],['monk',6,true],['monk',8,true]]){
  const ctx=arena(hero(cls,level),[enemy('Imp','yard')]),s=ctx.state;
  ctx.face=20;
  const result=service.playerAttack(ctx,'punch',{attackId:'unarmed',targetId:s.world.actors[0].id});
  const raw=result.damageRoll?.total??result.flatDamage;
  assert.equal(result.damage,magic?raw:Math.floor(raw/2));
  assert.equal(ctx.evidence.rolls.filter(x=>x.purpose==='attack').length,1);
  assert.equal(s.combat.budgets.hero.action,0);
 }
});
test('adjacent contact damage applies to a hit once, separately from weapon damage and critical dice',()=>{
 for(const [name,count,sides]of [['Fire Elemental',1,10],['Azer',1,10],['Balor',3,6],['Black Pudding',1,8],['Remorhaz',3,6],['Salamander',2,6]]){
  for(const face of [1,20]){
   const ctx=arena(hero('fighter',8),[enemy(name,'yard')]),s=ctx.state,h=s.character;
   ctx.face=face;
   const result=service.playerAttack(ctx,'hit',{attackId:'unarmed',targetId:s.world.actors[0].id});
   if(face===1){assert.equal(result.contact,undefined);assert.equal(h.hp.current,h.hp.max);continue}
   assert.equal(result.contact.roll.faces.length,count);assert.equal(result.contact.roll.sides,sides);
   assert.equal(h.hp.current,h.hp.max-count);assert.equal(result.contact.damage,count);
   assert.equal(ctx.evidence.rolls.filter(x=>x.purpose==='contact-damage').length,1);
  }
 }
});
test('contact damage needs a verified close hit and preserves the attacker’s reaction option',()=>{
 for(const reason of ['range','reach','reaction','source','resistance']){
  const ctx=arena(hero('fighter',8),[enemy('Fire Elemental','yard')]),s=ctx.state,h=s.character,foe=s.world.actors[0];
  const attack={id:'fixture',attackBonus:7,range:10,reach:10,damage:{count:1,sides:8,type:'force'},ranged:reason==='range'};
  if(reason==='reach')s.scene.markers[1].x=4;
  if(reason==='reaction')h.spells.push({id:'absorb-elements',prepared:true});
  if(reason==='source')foe.sourceReferences=[];
  if(reason==='resistance')h.resistances=['fire'];
  const strike=()=>service.attackRoll(ctx,'hit',h,foe,attack,{player:true});
  ctx.face=20;
  if(['source','reaction'].includes(reason)){
   assert.throws(strike,{code:'UNSUPPORTED_ACTION'});assert.equal(ctx.evidence.rolls.length,0);
  }else{
   const result=service.applyAttack(ctx,'hit',strike());
   if(reason==='resistance')assert.equal(result.contact.damage,0);else assert.equal(result.contact,undefined);
   assert.equal(h.hp.current,h.hp.max);
  }
 }
});
test('mandatory follow-up dice respect the current setting and a manual roll cannot be auto-filled',async()=>{
 const ctx=arena(hero('sorcerer',8),[enemy('Gibbering Mouther','yard')]);
 const receipts=new Map(),svc=Object.create(service);
 svc.store={receipts:()=>[...receipts.values()],receipt:(id,rid,operationId,spec,create)=>{
  if(!receipts.has(operationId))receipts.set(operationId,{operationId,result:create()});
  return receipts.get(operationId).result;
 }};
 const roll=()=>executeDMAdjudication(svc,ctx,'roll_dice',{operationId:'forced-die',actorId:'hero',purpose:'Gibbering table',sides:8,count:1,modifier:0,dc:null,mode:'normal',visibility:'public',basis:'Follow the failed Wisdom save in the isolated fixture.',sourceRefs:['rules/synthetic-2014.md']});
 ctx.state.authority.delegateDice=false;
 assert.match(combatDiceGuide(ctx.state),/manual/);assert.match(combatDiceGuide({}),/manual/);
 await assert.rejects(roll,{code:'PLAYER_ROLL_REQUIRED'});assert.equal(ctx.evidence.rolls.length,0);
 ctx.state.authority.delegateDice=true;
 assert.match(combatDiceGuide(ctx.state),/follow-up dice/);
 const die=await roll();assert.ok(die.total>=1&&die.total<=8);
 assert.deepEqual(await roll(),die);assert.equal(ctx.evidence.rolls.length,1);
 assert.equal(ctx.state.combat.budgets.hero.action,1);
});
test('recorded pre-fix resistance failures replay unchanged without changing fresh attacks',()=>{
 const ctx=arena(hero('fighter',6),[enemy('Succubus/Incubus','yard')]);
 const strike=()=>service.playerAttack(ctx,'strike',{attackId:'unarmed',targetId:ctx.state.world.actors[0].id});
 ctx.tacticalVersion=10;ctx.reviewAttempt={replay:true,failureCode:'UNSUPPORTED_ACTION'};ctx.face=19;
 assert.throws(strike,{code:'UNSUPPORTED_ACTION',message:'Check the conditional defense on the exact creature sheet before applying this damage.'});
 assert.equal(ctx.evidence.rolls.length,1);assert.deepEqual(ctx.state,ctx.base);
 const fresh=arena(hero('fighter',6),[enemy('Succubus/Incubus','yard')]);
 fresh.face=19;fresh.reviewAttempt={replay:true};
 assert.equal(service.playerAttack(fresh,'strike',{attackId:'unarmed',targetId:fresh.state.world.actors[0].id}).damage,1);
});
test('2014 action plan pins all classes and levels without duplicating assignments',()=>{
 for(const [table,n] of Object.entries({'Level grid':104,'Core cases':3744,'Three pillars':2568,'Class matchups':689,'Multiclass':4368,'Signed-in schedule':520})){
  assert.equal(rows(table).length,n);assert.equal(new Set(rows(table).map(x=>x[0])).size,n);
 }
});
test('Druid starting focus has four real options, each usable by a new Druid',()=>{
 const classes=[classRow('Druid',1)];
 const group=fixture(classes).requirements.groups.find(g=>g.options.some(x=>x.id==='yew-wand-phb'));
 assert.deepEqual(group.options.map(x=>x.id).sort(),['sprig-of-mistletoe-phb','totem-phb','wooden-staff-phb','yew-wand-phb']);
 for(const {id}of group.options){
  const item=fixture(classes,{picks:{[group.id]:[id]}}).character.inventory.find(i=>i.id===id);
  assert.equal(item.quantity,1);assert.equal(item.kind,'druidic-focus');assert.ok(item.allowedClassIds.includes('druid'));
 }
 assert.ok(build(classes,{picks:{[group.id]:['shield-phb']}}).issues.length);
});
test('Ranger and Paladin count for multiclass spell slots only once they learn Spellcasting',()=>{
 for(const [a,b]of [['paladin','ranger'],['ranger','paladin']]){
  for(const n of [1,2]){
   for(const classes of [[classRow(a,3),classRow(b,n)],[classRow(b,n),classRow(a,3)]]){
    const {character,input}=fixture(classes);
    assert.deepEqual(character.resources.filter(r=>/^spellSlots/.test(r.id)).map(r=>r.max),[3]);
    input.abilities.wis=8;assert.ok(previewCharacter(input,catalog).issues.some(i=>/MULTICLASS/.test(i.code)));
   }
  }
 }
});
test('stand then Dodge uses only a completed stand in this request and cannot grant any extra action',()=>{
 const ctx=arena(hero('fighter',1)),a=ctx.state.character,c=ctx.state.combat;
 ctx.tactics=true;
 const input='I drop prone and stand up immediately using half my movement. If I can stand, I take Dodge. Stop there without ending my turn.';
 const consent=(input,actionId='dodge',fields={})=>{
  ctx.request.input=input;
  return exactCombatConsent(ctx,{kind:'mechanical-action',actorId:a.id,changes:{kind:'action',actionId,...fields}});
 };
 assert.equal(consent(input),false);
 a.conditions.push('prone');ctx.request.command={kind:'action',actionId:'stand-up'};
 a.speed=0;assert.throws(()=>service.perform(ctx,{operationId:'rise',actionId:'stand-up'}),/movement/);
 assert.equal(consent(input),false);
 a.speed=30;service.perform(ctx,{operationId:'rise',actionId:'stand-up'});
 assert.equal(c.budgets.hero.movement,15);assert.equal(consent(input),true);
 for(const line of [input+' Actually wait.',input.replace('If I can stand','If they run'),input.replace('I take','I do not take'),'I take Dodge.','Can I stand up and dodge?'])assert.equal(consent(line),false);
 assert.equal(consent(input,'end-turn'),false);assert.equal(consent(input,'dodge',{targetId:'other'}),false);
 c.pendingReaction={targetId:a.id};assert.equal(consent(input),false);c.pendingReaction=null;
 ctx.performed=false;ctx.request.command={kind:'action',actionId:'dodge'};
 service.perform(ctx,{operationId:'defend',actionId:'dodge'});assert.equal(c.budgets.hero.action,0);assert.equal(c.budgets.hero.bonus,1);
 assert.equal(consent(input),false);
});
test('a voluntary drop and rise authorizes no attached costs, other targets or incidental steps',async()=>{
 const ctx=arena(hero('cleric',4)),a=ctx.state.character;
 ctx.tactics=true;ctx.request.input='I drop prone, then I stand up and Dodge.';
 const changes={kind:'action',actionId:'drop-prone'};
 const drop={actorId:a.id,kind:'mechanical-action',changes};
 const rise={actorId:a.id,kind:'mechanical-action',changes:{kind:'action',actionId:'stand-up'}};
 assert.equal(exactCombatConsent(ctx,drop),true);
 assert.equal(exactCombatConsent(ctx,rise),false);
 for(const extra of [{targetId:'other'},{budget:'bonus'},{elapsedMinutes:5},{sourceId:'unrelated'},{effects:[]}])
  assert.equal(exactCombatConsent(ctx,{...drop,changes:{...changes,...extra}}),false);
 for(const input of ['If anyone comes I drop prone, then stand up.','I do not drop prone.','He says I drop prone then stand up.','I drop prone and wait.'])
  assert.equal(exactCombatConsent({...ctx,request:{...ctx.request,input}},drop),false);
 ctx.request.command=service.validateCommand(changes);
 const perform=()=>service.perform(ctx,{operationId:'drop',actionId:'drop-prone'});
 const before=structuredClone(ctx.state.combat.budgets.hero);
 ctx.state.scene.markers[0].z=10;assert.throws(perform,/elevation/);
 ctx.state.scene.markers[0].z=0;a.mounted=true;assert.throws(perform,/dismount/);delete a.mounted;
 assert.equal(perform().cost,0);
 assert.deepEqual(ctx.state.combat.budgets.hero,before);
 assert.equal(exactCombatConsent(ctx,drop),false);
 assert.equal(exactCombatConsent(ctx,rise),true);
 assert.equal(exactCombatConsent(ctx,{...rise,changes:{...rise.changes,actionId:'dodge'}}),false);
});
test('Spell Sniper offers only lists with qualifying cantrips and preserves previously saved list IDs',()=>{
 const key='feat.spell-sniper-phb.spell-set',feat='spell-sniper-phb';
 const f=fixture([classRow('wizard',8)],{feat,picks:{[key]:['option-6']}});
 assert.deepEqual(f.requirements.groups.find(g=>g.id===key).options.map(o=>o.id),['option-3','option-4','option-5','option-6']);
 assert.deepEqual(f.input.choices[key],['option-6']);
 const choices=f.requirements.groups.find(g=>g.id.startsWith('feat.spell-sniper-phb.spells.'));
 assert.ok(choices.options.some(o=>o.id==='fire-bolt-phb'));
 const bad=structuredClone(f.input);bad.choices[key]=['option-1'];
 assert.ok(previewCharacter(bad,catalog).issues.length);
});
test('odd-speed dismount rounds down and preserves prior fractional replays',()=>{
 for(const legacy of [false,true]){
  const {state:s}=arena(hero('monk',6)),a=s.character;
  assert.equal(a.speed,45);assert.equal(dismount(s,a,a,legacy).cost,legacy?22.5:22);
  assert.throws(()=>dismount(s,a,a,legacy),/Already/);
 }
});

test('origin spell lists expand only eligible class ranks without teaching or preparing spells',()=>{
 const classes=[classRow('wizard',1),classRow('warlock',3)];
 const opts={backgroundId:'dimir-operative-ggr',speciesId:'halfling-mark-of-healing-erlw'};
 const f=fixture(classes,opts);
 const [wizard,warlock]=f.requirements.classes;
 for(const r of [wizard,warlock]){
  assert.ok(r.spellOptions.includes('encode-thoughts-ggr'));
  assert.ok(r.spellOptions.includes('healing-word-phb'));
 }
 for(const id of ['pass-without-trace-phb','prayer-of-healing-phb']){
  assert.ok(!wizard.spellOptions.includes(id));assert.ok(warlock.spellOptions.includes(id));
  assert.ok(!f.character.spells.some(x=>x.catalogueId===id));
 }
 const other=fixture(classes);assert.ok(other.requirements.classes.every(r=>!r.spellOptions.includes('encode-thoughts-ggr')));
});
test('Lore choices match the selected source policy including Strixhaven, exclusions and rank',()=>{
 const key='class.bard.magical-secrets.6';
 const f=fixture([classRow('bard',6,'College of Lore')],{picks:{[key]:['silvery-barbs-scc','vortex-warp-scc']}});
 const list=f.requirements.groups.find(g=>g.id===key).options.map(x=>x.id);
 assert.ok(catalog.spells.filter(s=>s.source==='SCC').every(s=>list.includes(s.id)));
 assert.ok(f.character.spells.some(x=>x.id==='vortex-warp'&&x.grantId===key));
 for(const s of catalog.spells.filter(s=>s.level>3||catalog.policy.bannedSpellIds.includes(s.runtimeId)))assert.ok(!list.includes(s.id));
});
test('the two source-based wizard schools see eligible Dunamancy spells at the right level',()=>{
 for(const school of ['wizard-chronurgy-magic-egw','wizard-graviturgy-magic-egw']){
  const list=l=>fixture([classRow('wizard',l,school)]).requirements.classes[0].spellOptions;
  assert.ok(!list(1).includes('gift-of-alacrity-egw'));
  assert.ok(list(2).includes('gift-of-alacrity-egw'));
  assert.ok(!list(6).includes('gravity-sinkhole-egw'));
  assert.ok(list(7).includes('gravity-sinkhole-egw'));
  assert.ok(!list(8).includes('temporal-shunt-egw'));
 }
 const ordinary=fixture([classRow('wizard',8,'wizard-school-of-evocation-phb')]);
 assert.ok(!ordinary.requirements.classes[0].spellOptions.includes('gift-of-alacrity-egw'));
});
