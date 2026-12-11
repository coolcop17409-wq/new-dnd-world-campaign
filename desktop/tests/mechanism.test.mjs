import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBundledContent} from '../src/content.mjs';
import {performMechanism,mechanismHazardDue,resolveMechanismHazard} from '../src/mechanism.mjs';
const content=loadBundledContent();
const room='desktop.glasshouse.lens-chamber';
function fixture(){
 const hero=structuredClone(content.starters.find(s=>s.id==='fighter').character);hero.id='hero';
 const helper={id:'tammel-vane',name:'Tammel',hp:{current:12,max:12,temp:0},conditions:[],abilities:{dex:12},saves:[],locationId:room};
 const ctx={content,request:{requestId:'synthetic-mechanism-fixture',command:{kind:'action',actionId:'mechanism',options:{}}},evidence:{rolls:[]},state:{character:hero,party:[],clock:{day:1,minute:600},scene:{id:room,mapId:'lens-chamber',approximate:false,markers:[{id:'hero',x:240,y:240,visible:true}],blockedCells:[]},combat:null,known:{actors:[{id:helper.id,name:helper.name}]},world:{actors:[helper],combatRounds:0,playerActionSequence:0,relationships:{[helper.id]:{disposition:'cooperative',mechanismHelp:true}}}}};
 let draws=0;const receipts=new Map();
 const helpers={
  checkBudget:kind=>{if(ctx.state.combat)assert.ok(ctx.state.combat.budgets.hero[kind]>0);},
  spendBudget:kind=>{if(ctx.state.combat)ctx.state.combat.budgets.hero[kind]--;},
  elapse:minutes=>{assert.ok(Number.isInteger(minutes)&&minutes>=0);const total=ctx.state.clock.day*1440+ctx.state.clock.minute+minutes;ctx.state.clock={day:Math.floor(total/1440),minute:total%1440};},
  draw:(operationId,purpose,spec)=>{const id=`${operationId}:${purpose}`;if(!receipts.has(id)){draws++;const faces=Array(spec.count||1).fill(spec.sides===20?15:4);const total=faces.reduce((a,b)=>a+b,0)+spec.modifier;receipts.set(id,{id,...spec,faces,total,...(spec.dc==null?{}:{success:total>=spec.dc}),source:'explicit_test_fixture_faces'});}const r=structuredClone(receipts.get(id));ctx.evidence.rolls.push(r);return r;},
  damage:(operationId,target,amount)=>{target.hp.current=Math.max(0,target.hp.current-amount);return {damage:amount};},
 };
 return {ctx,helpers,drawCount:()=>draws};
}
let sequence=0;
function use(f,step,options={}){
 f.ctx.request.command={kind:'action',actionId:'mechanism',options:{step,...options}};
 const result=performMechanism(f.ctx,{operationId:`synthetic-operation-${++sequence}`,basis:'Explicit fixture action at the prepared machinery.'},f.helpers);
 f.ctx.state.world.playerActionSequence++;return result;
}
function safe(f){use(f,'cover-left');use(f,'cover-right');use(f,'vent');use(f,'vent');}
function arm(f){use(f,'lift-active');return f.ctx.state.world.mechanism.hazard;}
function resolve(f,id='synthetic-pressure'){return resolveMechanismHazard(f.ctx,{operationId:id,basis:'The actual two-round warning elapsed in this fixture.'},f.helpers);}

test('prepared sequence closes shutters, vents, and lifts with actual agreed help and unresolved title',()=>{
 const f=fixture();safe(f);assert.equal(f.ctx.state.world.mechanism.pressureActive,false);
 const before=f.ctx.state.character.inventory.length;const result=use(f,'lift',{helperIds:['tammel-vane']});
 assert.equal(result.itemId,'inert-prism');assert.equal(result.ownership,'unresolved');assert.equal(f.ctx.state.character.inventory.length,before+1);assert.equal(f.drawCount(),0);
 assert.equal(f.ctx.state.world.mechanism.prismRemoved,true);assert.throws(()=>use(f,'lift',{helperIds:['tammel-vane']}),/already removed/);
});
test('mechanism intent, control prerequisites, helpers and capacity cannot be supplied by model alone',()=>{
 const f=fixture();f.ctx.request.command={kind:'chat'};assert.throws(()=>performMechanism(f.ctx,{operationId:'x',basis:'fixture'},f.helpers),/player must choose/);
 assert.throws(()=>use(f,'vent'),/both shutters/);safe(f);assert.throws(()=>use(f,'lift'),/required worker/);
 f.ctx.state.world.relationships['tammel-vane'].mechanismHelp=false;assert.throws(()=>use(f,'lift',{helperIds:['tammel-vane']}),/agreed/);
 f.ctx.state.world.relationships['tammel-vane'].mechanismHelp=true;f.ctx.state.world.actors[0].conditions=['paralyzed'];assert.throws(()=>use(f,'lift',{helperIds:['tammel-vane']}),/able to work/);
 f.ctx.state.world.actors[0].conditions=[];f.ctx.state.character.abilities.str=1;assert.throws(()=>use(f,'lift',{helperIds:['tammel-vane']}),/carrying capacity/);
});
test('control coordinates convert from authored grid cells to actual 40-pixel display positions',()=>{
 const f=fixture();use(f,'cover-left');const p=f.ctx.state.scene.markers[0];assert.deepEqual({x:p.x,y:p.y},{x:120,y:80});
 f.ctx.state.combat={budgets:{hero:{action:1}}};assert.throws(()=>use(f,'cover-right'),/Reach the actual control/);
 p.x=640;p.y=80;use(f,'cover-right');assert.equal(f.ctx.state.combat.budgets.hero.action,0);
});
test('intervening player action interrupts the required consecutive vent operations',()=>{
 const f=fixture();use(f,'cover-left');use(f,'cover-right');use(f,'vent');assert.equal(f.ctx.state.world.mechanism.ventActions,1);
 f.ctx.state.world.playerActionSequence++;use(f,'vent');assert.equal(f.ctx.state.world.mechanism.ventActions,1);assert.equal(f.ctx.state.world.mechanism.pressureActive,true);
 use(f,'vent');assert.equal(f.ctx.state.world.mechanism.pressureActive,false);
});
test('unsafe extraction warns for two actual rounds and neither pre-rolls nor grants the prism',()=>{
 const f=fixture();const result=use(f,'lift-active');assert.equal(result.delayRounds,2);assert.equal(result.triggerEncounterId,'lens-guardian');assert.equal(f.drawCount(),0);
 assert.equal(f.ctx.state.character.inventory.some(i=>i.id==='inert-prism'),false);assert.equal(mechanismHazardDue(f.ctx.state),false);
 assert.throws(()=>resolve(f),/not due/);f.ctx.state.world.combatRounds=1;assert.equal(mechanismHazardDue(f.ctx.state),false);
 f.ctx.state.world.combatRounds=2;assert.equal(mechanismHazardDue(f.ctx.state),true);
});
test('due flood uses actual shared area damage, a DEX save, half damage and 10-foot forced movement once',()=>{
 const f=fixture();arm(f);f.ctx.state.world.combatRounds=2;const hp=f.ctx.state.character.hp.current,result=resolve(f);
 assert.equal(result.damageRoll.total,8);assert.equal(result.targets[0].save.success,true);assert.equal(result.targets[0].damage,4);assert.equal(result.targets[0].pushedFeet,10);
 assert.equal(f.ctx.state.character.hp.current,hp-4);assert.equal(f.ctx.state.scene.markers[0].x,320);assert.equal(f.drawCount(),2);
 assert.equal(f.ctx.evidence.rolls.find(r=>r.actorId==='glass-pressure-engine').visibility,'public');
 assert.equal(mechanismHazardDue(f.ctx.state),false);assert.throws(()=>resolve(f,'new-id'),/not due/);assert.equal(f.drawCount(),2);
});
test('upper bridge and actual full cover prevent exposure; anchors prevent movement without negating damage',()=>{
 const protectedF=fixture();arm(protectedF);protectedF.ctx.state.scene.markers[0]={id:'hero',x:400,y:240};protectedF.ctx.state.world.combatRounds=2;const protectedResult=resolve(protectedF);
 assert.equal(protectedResult.targets.length,0);assert.equal(protectedF.drawCount(),0);
 const covered=fixture();arm(covered);covered.ctx.state.world.combatRounds=2;covered.ctx.state.scene.hazardProtection={hero:{fullCover:true}};assert.equal(resolve(covered).targets.length,0);assert.equal(covered.drawCount(),0);
 const anchored=fixture();arm(anchored);anchored.ctx.state.world.combatRounds=2;anchored.ctx.state.scene.hazardProtection={hero:{anchored:true}};const result=resolve(anchored);
 assert.equal(result.targets[0].pushedFeet,0);assert.equal(result.targets[0].damage,4);
});
test('retreating is allowed: elapsed travel resolves the room flood without harming or revealing absent player',()=>{
 const f=fixture();arm(f);f.ctx.state.scene={id:'elsewhere',markers:[]};f.helpers.elapse(10);
 assert.equal(mechanismHazardDue(f.ctx.state),true);const hp=f.ctx.state.character.hp.current,result=resolve(f);
 assert.equal(result.privateToDM,true);assert.equal(result.targets.length,0);assert.equal(f.ctx.state.character.hp.current,hp);assert.equal(f.drawCount(),0);
 assert.equal(f.ctx.state.world.siteConditions[room].flooded,true);
});
test('off-scene NPC damage uses held actual positions and private receipts, not player disclosure',()=>{
 const f=fixture();const h=arm(f);h.snapshot.push({id:'tammel-vane',x:240,y:320});f.ctx.state.scene={id:'elsewhere',markers:[]};f.helpers.elapse(1);
 const result=resolve(f);assert.equal(result.privateToDM,true);assert.equal(result.targets[0].actorId,'tammel-vane');assert.ok(f.ctx.evidence.rolls.every(r=>r.visibility==='dm'));
});
test('unseen occupants keep private dice and actual off-scene anchors continue to prevent forced movement',()=>{
 const f=fixture();f.ctx.state.known.actors=[];f.ctx.state.scene.hazardProtection={'tammel-vane':{anchored:true}};
 const h=arm(f);h.snapshot.push({id:'tammel-vane',x:240,y:320});f.ctx.state.scene={id:'elsewhere',markers:[]};f.helpers.elapse(1);
 const result=resolve(f);assert.equal(result.targets[0].pushedFeet,0);assert.ok(f.ctx.evidence.rolls.every(r=>r.visibility==='dm'));
 const hidden=fixture();hidden.ctx.state.known.actors=[];arm(hidden);hidden.ctx.state.scene.markers=[{id:'tammel-vane',x:240,y:320}];hidden.ctx.state.world.combatRounds=2;
 resolve(hidden);assert.ok(hidden.ctx.evidence.rolls.every(r=>r.visibility==='dm'));
});
test('zero-HP/unconscious creature automatically fails the Dexterity save without an invented d20',()=>{
 const f=fixture();arm(f);f.ctx.state.world.combatRounds=2;f.ctx.state.character.conditions=['unconscious'];const result=resolve(f);
 assert.equal(result.targets[0].save.automatic,true);assert.equal(result.targets[0].damage,8);assert.equal(f.drawCount(),1);
});
