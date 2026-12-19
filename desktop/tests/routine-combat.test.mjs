import {orderGuide} from '../src/combat-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {freshBudget} from '../src/mechanics-v5.mjs';
import {monster2014} from '../src/srd-2014.mjs';
import {creatureInstance} from '../src/regional-creatures.mjs';
import {companionBuild} from '../src/companions.mjs';
import {cast} from '../src/companion-cast.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {checkTurnFacts,verifiedCombatText} from '../src/turn-facts.mjs';
import {routineGuide} from '../src/routine-combat.mjs';

const catalog=loadCharacterCatalog(),content=loadBundledContent();
function fixture(t,role='ranger'){
 const root=mkdtempSync(join(tmpdir(),'sdnd-routine-'));
 const store=new CampaignStore(root),game=new GameService({store,content,conversationMode:'open'});
 t.after(()=>{store.close();rmSync(root,{recursive:true,force:true})});
 const id=game.createCampaign({name:'Training',characterName:'Wren',starterId:'fighter',delegateDice:true}).id;
 const state=store.load(id),hero=state.character;
 const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Resolve the test encounter.',command:{kind:'chat'}});
 const ctx={id,state,base:structuredClone(state),content,request,openDM:true,localTurns:true,trustVersion:1,
   evidence:{rolls:[],operations:[],outcomes:[],sources:[]}};
 const p=cast.find(p=>p.role===role);
 const ally={...companionBuild(p,6,catalog),recruitId:p.id,visible:true,ac:15};
 const ref='Giant Spider|MM',foe=creatureInstance(monster2014(ref,1),ref,'foe',state.scene.id);
 foe.visible=true;
 state.party=[ally];state.world.actors=[foe];state.known.actors=[{id:foe.id,name:foe.name}];
 const actors=[foe,ally,hero];
 state.combat={order:actors.map(a=>({id:a.id})),round:1,index:0,hostileIds:[foe.id],allyIds:[hero.id,ally.id],
    budgets:Object.fromEntries(actors.map(a=>[a.id,freshBudget(a.speed)]))};
 Object.assign(state.scene,{approximate:false,coordinateScale:5,feetPerCell:5,cover:{},solidAreas:[],
   markers:actors.map((a,i)=>({id:a.id,x:i,y:1,visible:true}))});
 const run=(a,b,action,key=randomUUID())=>game.execute(ctx,'npc_turn',{actorId:a.id,targetId:b?.id||null,action,operationId:key,basis:'Synthetic tactical choice.'});
 const draws=[];
 function scripted(...faces){
   game.draw=(_ctx,id,purpose,{sides,count=1,modifier=0,mode='normal',dc=null})=>{
     const dice=faces.splice(0,count);
     assert.ok(dice.length===count&&dice.every(n=>n>=1&&n<=sides),'Unexpected draw '+purpose+' '+count+'d'+sides);
     const total=(mode==='normal'?dice.reduce((n,m)=>n+m,0):mode==='advantage'?Math.max(...dice):Math.min(...dice))+modifier;
     const row={id,purpose,faces:dice,mode,sides,modifier,total,dc,success:dc!==null&&total>=dc};draws.push(row);return row;
   };
 }
 return {game,ctx,s:state,hero,foe,ally,run,scripted,draws};
}
test('verified spider bite handles critical, piercing, poison save and turn end in one command',t=>{
 const {s,foe,ally,run,scripted,draws}=fixture(t);
 scripted(20,3,4,20,3,4);
 const before=ally.hp.current,r=run(foe,ally,'bite');
 assert.equal(r.critical,true);assert.equal(r.poison.save.success,true);assert.equal(r.damage,13);
 assert.deepEqual(draws.map(d=>d.faces.length),[1,2,1,2]);
 assert.equal(ally.hp.current,before-13);assert.equal(r.nextActorId,ally.id);assert.equal(s.combat.budgets.foe.action,0);
 assert.throws(()=>run(foe,ally,'bite'),/NPC turn/);
});
test('only venom reducing HP to zero stabilizes and applies the hour-long effects',t=>{
 const {s,foe,ally,run,scripted}=fixture(t);
 ally.hp.current=6;scripted(15,1,1,3,3);
 const r=run(foe,ally,'bite');
 assert.equal(ally.hp.current,0);assert.equal(r.poison.stable,true);
 for(const k of ['paralyzed','poisoned'])assert.equal(ally.conditions.find(c=>c.kind===k).expiresAt,s.clock.day*1440+s.clock.minute+60);
});
test('a missed Web spends its use, rolling recharge only when the spider next acts',t=>{
 const {game,s,ctx,foe,ally,run,scripted,draws}=fixture(t);
 scripted(1,1,4,5);
 assert.equal(run(foe,ally,'web').hit,false);
 assert.equal(foe.resources[0].current,0);
 game.nextTurn(s,ctx);assert.equal(draws.length,1);
 game.nextTurn(s,ctx);assert.equal(foe.resources[0].current,0);
 assert.throws(()=>run(foe,ally,'web'),/recharged/);
 run(foe,null,'wait');game.nextTurn(s,ctx);game.nextTurn(s,ctx);
 assert.equal(foe.resources[0].current,1);assert.equal(draws.length,3);
});
test('Web uses range, cover and restraint, with no damage or duplicated action',t=>{
 const {s,foe,ally,run,scripted}=fixture(t);
 s.scene.markers[1].x=10;s.scene.cover[ally.id]=2;
 scripted(12,18);
 const hp=ally.hp.current,r=run(foe,ally,'web');
 assert.equal(r.ac,17);assert.equal(r.attack.mode,'disadvantage');
 assert.ok(r.restrained&&r.stop);assert.ok(ally.conditions.includes('restrained'));
 assert.equal(ally.hp.current,hp);assert.equal(foe.resources[0].current,0);
});
test('Shield pauses before Web lands and declining applies the original hit exactly once',t=>{
 const {s,hero,foe,game,ctx,run,scripted,draws}=fixture(t);
 hero.spells=[{id:'shield',level:1,prepared:true}];
 hero.resources.push({id:'spellSlots1',name:'Slots',current:1,max:1});
 hero.ac=15;hero.inventory=[];hero.classLevels={wizard:1};
 scripted(12,16);
 assert.ok(run(foe,hero,'web').pendingReaction);
 assert.equal(hero.conditions.includes('restrained'),false);
 assert.throws(()=>run(foe,hero,'bite'),/NPC turn/);
 const r=game.resolveReaction(ctx,'decline',{actionId:'decline-reaction'});
 assert.ok(r.restrained);assert.ok(hero.conditions.includes('restrained'));assert.equal(draws.length,1);
 assert.throws(()=>game.resolveReaction(ctx,'again',{actionId:'decline-reaction'}),/no pending/);
});
test('unsupported sheets, incorrect height, cover, targets and missing saves fail before a roll',t=>{
 const {foe,s,ally,run,draws,scripted}=fixture(t);scripted();
 const marker=s.scene.markers[0];marker.z=10;
 assert.throws(()=>run(foe,ally,'bite'),/elevation/);delete marker.z;
 s.scene.cover[ally.id]=99;assert.throws(()=>run(foe,ally,'bite'),/Cover/);s.scene.cover={};
 assert.throws(()=>run(ally,foe,'web'),/NPC turn/);
 assert.throws(()=>run(foe,foe,'web'),/opponent/);
 ally.saves=[];assert.throws(()=>run(foe,ally,'bite'),/saving throw/);
 foe.sourceReferences=[];assert.throws(()=>run(foe,ally,'web'),/verified/);
 assert.equal(draws.length,0);assert.equal(s.combat.budgets.foe.action,1);assert.equal(foe.resources[0].current,1);
});

test('a shield that turns a hit into a miss spends one slot and no damage roll',t=>{
 const {s,hero,foe,game,ctx,run,scripted,draws}=fixture(t);
 hero.spells=[{id:'shield',level:1,prepared:true}];
 hero.resources=[{id:'spellSlots1',name:'Slots',current:1,max:1}];
 hero.ac=15;hero.inventory=[];hero.classLevels={wizard:1};
 scripted(13,12);
 assert.ok(run(foe,hero,'web').pendingReaction);
 const r=game.resolveReaction(ctx,'cast',{actionId:'cast',spellId:'shield',options:{}});
 assert.ok(!r.hit&&!hero.conditions.includes('restrained'));
 assert.equal(draws.length,1);assert.equal(hero.resources[0].current,0);
 assert.equal(s.combat.budgets[hero.id].reaction,0);
});
for(const [hp,sides] of [[26,8],[25,12],[14,12]])test('Toll the Dead selects the right dice at '+hp+' HP and stops on a save',t=>{
 const {s,foe,ally,run,scripted,draws}=fixture(t,'wizard');
 ally.spells=[{id:'toll-the-dead',prepared:true,known:true,level:0}];ally.spellSaveDC=15;
 foe.hp.current=hp;s.combat.index=1;
 scripted(hp===14?15:6,2,3);
 assert.match(routineGuide(s),/toll-the-dead/);
 const result=run(ally,foe,'toll-the-dead');
 assert.equal(result.nextActorId,s.character.id);
 assert.equal(s.combat.budgets[ally.id].action,0);
 if(hp===14){assert.equal(draws.length,1);assert.equal(result.damage,0)}
 else{assert.equal(draws[1].sides,sides);assert.equal(draws[1].faces.length,2);assert.equal(result.damage,5)}
});
test('companion attacks require real equipment and spend one arrow per actual shot, including misses',t=>{
 const {s,foe,ally,run,scripted}=fixture(t);
 s.combat.index=1;s.scene.markers[1].x=5;
 const quiver=ally.inventory.find(x=>x.id==='arrows-20-phb');
 const bow=ally.inventory.find(x=>x.id==='longbow-phb');
 bow.equipped=false;
 assert.throws(()=>run(ally,foe,'extra-attack:longbow-phb'),/equipped/);
 bow.equipped=true;scripted(1,17,4);
 const r=run(ally,foe,'extra-attack:longbow-phb');
 assert.equal(r.strikes.length,2);assert.equal(r.strikes[0].hit,false);
 assert.equal(r.strikes[1].damage,8);
 assert.equal(quiver.quantity,18);assert.equal(quiver.costCp,5);assert.equal(quiver.weight,0.05);
 assert.equal(r.nextActorId,s.character.id);
});
test('extra attacks never fire or spend past a defeated target',t=>{
 const {s,foe,ally,run,scripted}=fixture(t);
 s.combat.index=1;s.scene.markers[1].x=5;foe.hp.current=2;
 scripted(18,4);
 const r=run(ally,foe,'extra-attack:longbow-phb');
 assert.equal(r.strikes.length,1);assert.equal(r.ammunitionRemaining,19);assert.equal(s.combat,null);
});
test('a turn cannot choose player tactics, cross sides or pre-spend a shield reaction',t=>{
 const {s,foe,ally,hero,run,scripted}=fixture(t);scripted();
 assert.throws(()=>run(foe,null,'bite'));
 s.combat.index=1;
 assert.throws(()=>run(ally,hero,'weapon:longbow-phb'),/opponent/);
 s.combat.index=2;
 assert.throws(()=>run(hero,foe,'bite'),/NPC turn/);
 s.combat.index=0;s.combat.pendingReaction={kind:'shield'};
 assert.throws(()=>run(foe,ally,'web'),/NPC turn/);
});
test('real rolls replay through the exact request without generating a second bite',t=>{
 const {s,ctx,foe,ally,run,game}=fixture(t);
 const initial=structuredClone(s),result=run(foe,ally,'bite','one-bite');
 const entries=game.store.receipts(ctx.id,ctx.request.requestId);
 assert.ok(entries.some(row=>row.operationId.startsWith('dice:')));
 ctx.state=initial;ctx.evidence.operations=[];ctx.evidence.outcomes=[];ctx.evidence.rolls=[];
 assert.deepEqual(run(foe,ally,'bite','one-bite'),result);
 assert.deepEqual(ctx.state,s);assert.deepEqual(game.store.receipts(ctx.id,ctx.request.requestId),entries);
});

test('Fire Bolt uses the recruited wizard’s own trained to-hit and scaled fire damage',t=>{
 const {s,foe,ally,run,scripted,draws}=fixture(t,'wizard');
 s.combat.index=1;s.scene.markers[1].x=8;foe.resistances=['fire'];
 scripted(13,4,5);
 assert.match(routineGuide(s),/fire-bolt/);
 const r=run(ally,foe,'fire-bolt');
 assert.equal(r.total,13+ally.spellAttackModifier);assert.equal(r.damage,4);
 assert.equal(draws[1].sides,10);assert.equal(draws[1].faces.length,2);
});
test('Eldritch Blast rolls a separate attack for each beam and uses Agonizing Blast when known',t=>{
 const {s,foe,ally,run,scripted}=fixture(t,'warlock');
 s.combat.index=1;s.scene.markers[1].x=8;
 assert.ok(ally.features.some(f=>f.name==='Agonizing Blast'));scripted(1,17,4);
 const r=run(ally,foe,'eldritch-blast');
 assert.equal(r.strikes.length,2);assert.equal(r.strikes[0].hit,false);
 assert.equal(r.strikes[1].damage,4+Math.floor((ally.abilities.cha-10)/2));
 assert.equal(r.nextActorId,s.character.id);
});
test('a missing spell or depleted ammunition cannot trigger a substitute attack',t=>{
 const {s,foe,ally,run,scripted}=fixture(t);
 s.combat.index=1;
 scripted();
 assert.throws(()=>run(ally,foe,'fire-bolt'),/casting profile/);
 ally.inventory.find(i=>i.id==='arrows-20-phb').quantity=0;
 assert.throws(()=>run(ally,foe,'weapon:longbow-phb'),/ammunition/);
 assert.equal(s.combat.budgets[ally.id].action,1);
});

test('combat reporting checks separate attack/save rows, repairing only a unique public venom die label',t=>{
 const {ctx}=fixture(t);
 const roll=(id,purpose,sides,faces,modifier,dc=null)=>({id,actorId:'foe',visibility:'public',source:'node_crypto_randomInt',
   purpose,sides,faces,count:faces.length,modifier,mode:'normal',total:faces.reduce((n,m)=>n+m,modifier),dc});
 const bite=roll('a','attack',20,[17],5);
 const venom=roll('p','poison-damage',8,[6,4],0);
 const save={...roll('s','poison-save',20,[2],5,11),success:false};
 ctx.changed=true;ctx.evidence.rolls=[bite,venom,save];
 ctx.evidence.outcomes=[{action:'bite',attack:bite,hit:true,poison:{dice:venom,save}}];
 const raw='- **Bite:** 17 + 5 = **22 vs AC 16 — Hit**\n- Constitution save: 2 + 5 = **7 vs DC 11 — Failure**\n- Poison: 2d6 (6, 4) = **10**';
 const fixed=verifiedCombatText(ctx,raw);
 assert.equal(fixed,raw.replace('2d6','2d8'));
 assert.equal(checkTurnFacts(ctx,fixed),null);
 for(const fake of [raw,fixed.replace('22 vs','21 vs'),fixed.replace('DC 11','DC 17'),
    fixed.replace('Failure','Success'),fixed.replace('6, 4','5, 5'),fixed.replace('**10**','**11**')]){
    assert.match(checkTurnFacts(ctx,fake),/receipts/);
 }
 const ambiguous=structuredClone(venom);
 ctx.evidence.rolls.push({...ambiguous,id:'second',sides:10});
 assert.equal(verifiedCombatText(ctx,raw),raw);
 ctx.evidence.rolls.pop();
 venom.visibility='dm';
 assert.equal(verifiedCombatText(ctx,raw),raw);
 assert.match(checkTurnFacts(ctx,fixed),/receipts/);
});

import {companionTactics} from '../src/companion-combat.mjs';
import {publicRollRecord} from '../src/roll-record.mjs';

function longtooth(t){
 const base=fixture(t);
 const {s,ctx,ally:a,foe}=base;
 ctx.alliedTurns=true;
 const prior=a.id;
 s.sourceImport={mode:'independent-local'};
 s.liveState={actors:{fenar:{controller:'dm',name:'Fenar'}}};
 s.combat.allyIds=s.combat.allyIds.map(x=>x===prior?'fenar':x);
 s.combat.encounterId='fixture';
 s.combat.order[1].id='fenar';
 s.combat.budgets.fenar=freshBudget(40);
 s.scene.markers[1].id='fenar';
 const pinned=sha256=>({sourceReferences:[{sha256}]});
 const owner=pinned('42a7da19168c0721ea0965912a269bff5b10663165520f718b2675b7cf442a85');
 const swing=(id,attackBonus,sides,modifier,type)=>({...owner,id:'source-fenar-'+id,attackBonus,
   range:5,reach:5,ranged:false,damage:{type,count:1,sides,modifier}});
 const axe={...pinned('6f32f62b4c98f922cfecf435f8b87aee9a876d2d95d09f1dcf800de47f5a4892'),
   id:'source-item-fenar-greataxe-visually-double-claw-rend',holder:'Fenar',custody:'source-recorded',quantity:1,equipped:false};
 const insignia={...pinned('68009df40ba97bcfa2a76b25732069ef39c78867f60b2da8a7a5fd7ddcaeeb81'),
   id:'source-item-fenar-insignia-of-claws',holder:'Fenar',custody:'source-recorded',quantity:1,equipped:true};
 const speciesId='shifter-longtooth-mpmm',pool={id:'shift',current:3,max:3,origin:{kind:'species',speciesId}};
 Object.assign(a,{...owner,name:'Fenar',id:'fenar',classLevels:{barbarian:7},speciesId,level:7,abilities:{str:20},
   proficiencyBonus:3,sourceController:'dm',sourceStatuses:{'Raging?':'No','Shifted?':'No','Beast form':'None'},
   resources:[pool],inventory:[axe,insignia],attacks:[swing('double-claw-rend-greataxe',8,12,5,'slashing'),
   swing('longtooth-fangs',9,6,6,'piercing')]});
 delete a.recruitId;
 const wrap=()=>{base.scripted(16,15);base.run(foe,a,'web');assert.ok(a.conditions.includes('restrained'));};
 return {...base,pool,axe,insignia,wrap};
}
test('the verified two-swing web escape and Shift bite preserve separate choices and a single bonus cost',t=>{
 const {ally,foe,hero,wrap,axe,run,scripted,s,pool,draws}=longtooth(t);
 wrap();scripted(1,2,5,3,9,4);
 const freed=run(ally,null,'reckless-cut-web');
 assert.deepEqual(freed.strikes.map(x=>x.total),[9,10]);
 assert.ok(freed.freed&&freed.stop&&axe.equipped);assert.equal(freed.nextActorId,ally.id);
 assert.equal(pool.current,3);assert.equal(s.combat.budgets.fenar.bonus,1);
 assert.throws(()=>run(ally,foe,'rend'),/action/);
 const r=run(ally,foe,'shift-fangs');
 assert.equal(r.nextActorId,hero.id);assert.equal(r.strikes[0].total,18);assert.equal(r.strikes[0].damage,10);
 assert.equal(r.strikes[0].attack.mode,'advantage');assert.equal(draws.length,6);
 assert.equal(ally.hp.temp,6);assert.equal(pool.current,2);assert.equal(s.combat.budgets.fenar.bonus,0);
});
test('a first-hit escape leaves exactly one attack, Reckless exposes her until her next turn',t=>{
 const {s,game,ctx,ally,foe,wrap,run,scripted}=longtooth(t);
 wrap();scripted(12,2,1,2,4,1,2);
 assert.equal(run(ally,null,'reckless-cut-web').attacksRemaining,1);
 assert.throws(()=>run(ally,foe,'reckless-rend'),/first attack/);
 const follow=run(ally,foe,'rend');assert.equal(follow.strikes.length,1);
 assert.equal(follow.strikes[0].attack.mode,'advantage');
 game.nextTurn(s,ctx);
 const bite=run(foe,ally,'bite');assert.equal(bite.attack.mode,'advantage');
 assert.ok(!ally.effects.some(e=>e.reckless));assert.equal(s.combat.budgets.fenar.action,1);
});
test('ordinary web cutting attacks at disadvantage and never fires a paid follow-up at a defeated enemy',t=>{
 const {ally,foe,wrap,run,scripted,pool}=longtooth(t);
 wrap();scripted(18,15,5,12,6);
 const cut=run(ally,null,'cut-web');
 assert.equal(cut.strikes[0].attack.mode,'disadvantage');assert.equal(cut.strikes.length,1);
 foe.hp.current=1;
 const strike=run(ally,foe,'rend+shift-fangs');
 assert.equal(strike.strikes.length,1);assert.ok(strike.defeated);assert.equal(pool.current,3);
});
test('burst uses a plain Strength check, not the proficient save, and consumes the action on failure',t=>{
 const {s,run,wrap,ally,scripted}=longtooth(t);
 wrap();scripted(6);
 const r=run(ally,null,'burst-web');
 assert.equal(r.check.total,11);assert.equal(r.check.dc,12);
 assert.equal(r.freed,false);assert.equal(s.combat.budgets.fenar.action,0);
 assert.throws(()=>run(ally,null,'burst-web'),/action/);
 assert.ok(ally.conditions.includes('restrained'));
});
test('only this Web is removed on success and arbitrary restraints cannot be burst',t=>{
 const {run,wrap,ally,scripted,draws}=longtooth(t);
 wrap();ally.conditions.push({kind:'restrained',source:'other'});
 assert.throws(()=>run(ally,null,'burst-web'),/binding/);assert.equal(draws.length,1);
 ally.conditions.pop();ally.conditions.push('prone');ally.effects.push({id:'unrelated'});
 scripted(7);assert.ok(run(ally,null,'burst-web').freed);
 assert.deepEqual(ally.conditions,['prone']);assert.deepEqual(ally.effects,[{id:'unrelated'}]);
 assert.throws(()=>run(ally,null,'burst-web'),/binding/);
});
test('Shift alone preserves better temporary HP, grants no extra bonus, and expires after ten rounds',t=>{
 const {game,ctx,ally,foe,s,pool,run,scripted}=longtooth(t);s.combat.index=1;ally.hp.temp=9;
 s.world.combatRounds=8;
 const shift=run(ally,null,'shift');assert.equal(shift.nextActorId,ally.id);assert.equal(shift.shift.tempHP,9);
 assert.throws(()=>run(ally,foe,'fangs'),/bonus/);
 for(let i=0;i<3;i++)game.nextTurn(s,ctx);
 scripted(1);run(ally,foe,'fangs');assert.equal(pool.current,2);
 for(let i=0;i<3*9-1;i++)game.nextTurn(s,ctx);
 assert.equal(s.combat.round,11);assert.ok(!ally.effects.some(e=>e.id==='longtooth-shift'));
 assert.throws(()=>run(ally,foe,'fangs'),/active Shift/);
});
test('Shift, attack and off-turn eligibility fail before dice, equipment changes or costs',t=>{
 const {s,ally,foe,hero,pool,run,axe,insignia,draws}=longtooth(t);
 assert.match(companionTactics(s),/reckless-rend/);
 assert.throws(()=>run(ally,foe,'shift-fangs'),/NPC turn/);s.combat.index=1;
 assert.throws(()=>run(ally,hero,'rend+shift-fangs'),/opponent/);
 pool.current=0;assert.throws(()=>run(ally,foe,'rend+shift-fangs'),/remaining Shift/);pool.current=2;
 insignia.equipped=false;assert.throws(()=>run(ally,foe,'shift-fangs'),/Insignia/);insignia.equipped=true;
 s.scene.markers[0].z=10;assert.throws(()=>run(ally,foe,'rend+shift-fangs'),/elevation/);delete s.scene.markers[0].z;
 axe.custodyUncertain=true;assert.throws(()=>run(ally,foe,'rend'),/greataxe/);delete axe.custodyUncertain;
 ally.attacks[0].damage.modifier=99;assert.throws(()=>run(ally,foe,'rend'),/greataxe/);
 ally.sourceReferences=[];assert.throws(()=>run(ally,foe,'shift-fangs'),/sheet/);
 assert.equal(draws.length,0);assert.equal(pool.current,2);assert.equal(axe.equipped,false);
 assert.equal(s.combat.budgets.fenar.action,1);assert.equal(s.combat.budgets.fenar.bonus,1);
});
test('real multi-strike receipts replay without extra dice and public results do not expose private strikes',t=>{
 const {game,ctx,s,foe,ally,run}=longtooth(t);s.combat.index=1;foe.hp={current:200,max:200};
 const initial=structuredClone(s),r=run(ally,foe,'reckless-rend+shift-fangs','three');
 assert.equal(r.strikes.length,3);assert.equal(r.strikes[0].attack.mode,'advantage');
 const before=game.store.receipts(ctx.id,ctx.request.requestId);
 const rows=publicRollRecord(ctx.evidence.rolls,ctx.evidence.outcomes);
 assert.equal(rows.filter(x=>x.result).length,3);
 assert.equal(publicRollRecord(ctx.evidence.rolls,[{...r,privateToDM:true}]).filter(x=>x.result).length,0);
 ctx.state=initial;ctx.evidence={rolls:[],operations:[],outcomes:[],sources:[]};
 assert.deepEqual(run(ally,foe,'reckless-rend+shift-fangs','three'),r);
 assert.deepEqual(ctx.state,s);assert.deepEqual(game.store.receipts(ctx.id,ctx.request.requestId),before);
});
test('a recruited companion can burst a web without access to an imported attack profile',t=>{
 const {s,ctx,ally,run,foe,scripted}=fixture(t);ctx.alliedTurns=true;
 scripted(18,17,20);run(foe,ally,'web');assert.ok(run(ally,null,'burst-web').freed);
 assert.equal(s.combat.budgets[ally.id].bonus,1);
 assert.throws(()=>run(ally,foe,'shift-fangs'),/sheet/);
});

test('a recruited barbarian can spend the remaining axe attack after destroying her binding',t=>{
 const {s,ctx,ally,run,foe,scripted}=fixture(t,'barbarian');ctx.alliedTurns=true;
 scripted(19,20,16,16,1,2);run(foe,ally,'web');
 assert.throws(()=>run(ally,null,'cut-web:unknown'),/weapon/);
 const cut=run(ally,null,'cut-web:greataxe-phb');
 assert.equal(cut.freed,true);assert.equal(cut.strikes.length,1);assert.equal(cut.attacksRemaining,1);
 assert.throws(()=>run(ally,foe,'extra-attack:greataxe-phb'),/action/);
 const swing=run(ally,foe,'weapon:greataxe-phb');
 assert.equal(swing.hit,false);assert.equal(s.combat.budgets[ally.id].attacksRemaining,0);
});
test('a damaged web keeps its remaining HP, without harming its occupant or giving another action',t=>{
 const {s,ctx,game,ally,run,foe,scripted}=fixture(t,'barbarian');ctx.alliedTurns=true;
 const weapon=ally.attacks.find(w=>w.id==='greataxe-phb');weapon.damage={count:1,sides:12,modifier:1,type:'slashing'};
 scripted(19,18,12,13,2,2,1,6,18,17,1);
 const before=ally.hp.current;run(foe,ally,'web');
 const cut=run(ally,null,'cut-web:greataxe-phb');assert.equal(cut.webHP,2);assert.equal(cut.freed,false);
 assert.throws(()=>run(ally,null,'burst-web'),/action/);
 run(ally,null,'wait');game.nextTurn(s,ctx);run(foe,null,'wait');
 const freed=run(ally,null,'cut-web:greataxe-phb');assert.ok(freed.freed);assert.equal(freed.strikes.length,1);
 assert.equal(ally.hp.current,before);assert.ok(!ally.conditions.includes('restrained'));
});

import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
function spiderMovement(t){
 const f=fixture(t),{game,ctx,s,foe}=f;
 ctx.spiderClimb=true;
 const marker=s.scene.markers[0];marker.z=10;foe.position={x:marker.x,y:marker.y,z:10};
 const ref='rules/synthetic-position';ctx.evidence.sources.push({path:ref});
 const move=(before,after)=>executeDMAdjudication(game,ctx,'apply_effects',{operationId:randomUUID(),
   sourceRefs:[ref],basis:'Verified climbable surface with an unobstructed route.',
   effectsJson:JSON.stringify({actorId:foe.id,budget:'none',effects:[{kind:'position',actorId:foe.id,before,after,mode:'walk'}]})});
 return {...f,move,marker};
}
test('a spider can reach the ground on a verified diagonal climb and bite only within reach',async t=>{
 const {s,foe,ally,run,move,marker,scripted}=spiderMovement(t);
 marker.x=6;foe.position.x=6;
 await move({x:6,y:1,z:10},{x:2,y:1,z:0});
 assert.deepEqual(foe.position,{x:2,y:1,z:0});assert.equal(marker.z,0);
 assert.equal(s.combat.budgets.foe.movement,10);
 scripted(1);assert.equal(run(foe,ally,'bite').hit,false);
});
test('a horizontal move retains height and a purely vertical move charges actual feet',async t=>{
 const {s,foe,ally,run,move,marker}=spiderMovement(t);
 await move({x:0,y:1},{x:0,y:2});
 assert.equal(foe.position.z,10);assert.equal(marker.z,10);
 assert.throws(()=>run(foe,ally,'bite'),/elevation/);
 await move({x:0,y:2,z:10},{x:0,y:2,z:0});
 assert.equal(foe.position.z,0);assert.equal(s.combat.budgets.foe.movement,15);
});
test('vertical movement fails closed on stale, unverified, blocked or out-of-budget climbs and old capability sets',async t=>{
 const {ctx,move}=spiderMovement(t);
 const before={x:0,y:1,z:10},after={x:0,y:2,z:0};
 await assert.rejects(move({...before,z:5},after),/height/);
 await assert.rejects(move(before,{...after,z:45}),/insufficient/);
 await assert.rejects(move(before,{x:0,y:2}),/field/);
 assert.equal(ctx.state.combat.budgets.foe.movement,30);
 ctx.state.scene.blockedCells=[{x:0,y:2}];await assert.rejects(move(before,after),/blocked/);
 ctx.state.scene.blockedCells=[];ctx.spiderClimb=false;await assert.rejects(move(before,after),/field/);
 ctx.spiderClimb=true;ctx.state.world.actors[0].sourceReferences=[];await assert.rejects(move(before,after),/field/);
 assert.equal(ctx.state.scene.markers[0].z,10);
});

import {ordersTool,orderSteps} from '../src/combat-orders.mjs';
import {validateOpenToolArguments} from '../src/open-dm.mjs';
import {rage} from '../src/rage.mjs';
import {savingThrow} from '../src/travel-exposure.mjs';

function beast(t){
 const v=longtooth(t),{s,ctx,foe,ally:a}=v;
 ctx.fastCombat=true;s.combat.index=1;s.rules.id='valenthia-2014-homebrew';
 a.sourceCharacterExceptions={rules:[{id:'fenar-rage',anchor:'D246-FENAR-RAGE-RECOVERY-REMOVED-001'}]};
 const pool={id:'rage',max:4,current:4,recovery:'long',origin:{classId:'barbarian'}};
 a.resources.push(pool);a.hp={current:68,max:68};a.ac=16;a.speed=40;
 a.saves=[{id:'str',modifier:8},{id:'con',modifier:5}];
 for(const key of ['claws','bite','tail'])a.attacks.push({...a.attacks[1],id:'source-fenar-beast-'+key,
   damage:{count:1,sides:key==='claws'?6:8,modifier:6,type:key==='claws'?'slashing':'piercing'}});
 foe.hp={current:150,max:150};
 return {...v,ragePool:pool};
}
test('Beast claws use three Strength attacks including Insignia and Rage, consuming one action and one bonus',t=>{
 const {s,run,scripted,ally,foe,axe,hero,ragePool,pool}=beast(t);
 axe.equipped=true;scripted(15,4,13,3,1);
 const r=run(ally,foe,'rage-claws');
 assert.deepEqual(r.strikes.map(x=>x.damage||0),[12,11,0]);
 assert.equal(r.nextActorId,hero.id);assert.equal(ragePool.current,3);assert.equal(pool.current,3);
 assert.equal(axe.equipped,false);const b=s.combat.budgets.fenar;assert.equal(b.action+b.bonus,0);
 assert.equal(rage(ally).expiresAt,s.clock.day*1440+s.clock.minute+10);
});
for(const hp of [33,34])test('Beast Bite checks half HP and heals only once, starting at '+hp,t=>{
 const {run,scripted,ally,foe}=beast(t);
 ally.hp.current=hp;scripted(11,3,12,8);
 const r=run(ally,foe,'rage-bite');assert.equal(r.strikes.length,2);
 assert.equal(ally.hp.current,hp===33?36:34);
});
test('Bite heals only on actual damage and cannot switch to claws during Rage',t=>{
 const {s,game,ctx,run,scripted,ally,foe,ragePool}=beast(t);
 ally.hp.current=14;foe.immunities.push('piercing');scripted(10,2,15,3);
 run(ally,foe,'rage-bite');assert.equal(ally.hp.current,14);
 game.nextTurn(s,ctx);game.nextTurn(s,ctx);
 assert.throws(()=>run(ally,foe,'beast-claws'),/chosen Beast/);
 assert.throws(()=>run(ally,foe,'rage-claws'),/chosen Beast/);
 assert.equal(ragePool.current,3);assert.equal(s.combat.budgets.fenar.bonus,1);
});
test('Tail uses the owned ten-foot reach and a preselected single d8 reaction to turn a hit into a miss',t=>{
 const {game,s,ctx,run,scripted,ally,foe,draws}=beast(t);
 s.scene.markers[0].x=3;scripted(1,2,12,3);
 run(ally,foe,'rage-tail+guard');game.nextTurn(s,ctx);
 s.scene.markers[0].x=0;
 const r=run(foe,ally,'bite');
 assert.equal(r.hit,false);assert.equal(r.ac,19);assert.equal(r.total,17);assert.equal(draws.at(-1).purpose,'tail-guard');
 assert.equal(ally.hp.current,68);assert.equal(s.combat.budgets.fenar.reaction,1); // refreshed at the start of Fenar's turn
 assert.equal(rage(ally).guard,false);
});
test('natural 20 and a Tail without an explicit guard do not spend a reaction',t=>{
 const {ctx,game,s,ally,foe,run,scripted,draws}=beast(t);
 run(ally,null,'rage-tail');scripted(12,20);
 const testHit=()=>game.attackRoll(ctx,'enemy',foe,ally,{id:'strike',attackBonus:5,reach:5,damage:'1d6'});
 assert.ok(testHit().hit);rage(ally).guard=true;assert.ok(testHit().critical);
 assert.equal(draws.length,2);assert.equal(s.combat.budgets.fenar.reaction,1);
});
test('Rage resists physical damage once, grants Strength advantage, blocks spells and ends on unconsciousness',t=>{
 const {game,ctx,run,ally}=beast(t);
 run(ally,null,'rage-claws');ally.resistances=['piercing'];
 assert.equal(game.damage(ctx,'p',ally,9,'piercing').damage,4);
 assert.equal(game.damage(ctx,'s',ally,9,'slashing').damage,4);
 assert.equal(game.damage(ctx,'f',ally,9,'fire').damage,9);
 assert.equal(savingThrow(game,ctx,'str-save',ally,'strength-save','str',15).mode,'advantage');
 assert.equal(savingThrow(game,ctx,'str-tired',ally,'strength-save','str',15,true).mode,'normal');
 assert.throws(()=>game.checkComponents(ctx.state,ally,{components:'V'}),/Rage/);
 assert.throws(()=>run(ally,null,'shift'),/bonus/);
 game.damage(ctx,'ko',ally,99,'force');assert.ok(!rage(ally));
});
test('campaign Rage survives inactivity and expires after ten minutes, with no automatic refund',t=>{
 const {game,ctx,s,run,ally,ragePool}=beast(t);
 run(ally,null,'rage-bite');run(ally,null,'wait');
 assert.ok(rage(ally));game.elapse(s,9,ctx);assert.ok(rage(ally));
 game.elapse(s,2,ctx);assert.ok(!rage(ally));assert.equal(ragePool.current,3);
});
test('unverified forms, unavailable Insignia, bad range and exhausted rage are rejected before rolling',t=>{
 const {s,run,ally,foe,ragePool,insignia,draws}=beast(t);
 s.scene.markers[0].x=4;assert.throws(()=>run(ally,foe,'rage-tail'),/beyond/);
 s.scene.markers[0].x=0;insignia.equipped=false;assert.throws(()=>run(ally,foe,'rage-tail'),/Insignia/);
 insignia.equipped=true;ragePool.current=0;assert.throws(()=>run(ally,foe,'rage-tail'),/pool/);
 ragePool.current=4;s.rules.id='different';assert.throws(()=>run(ally,foe,'rage-claws'),/campaign/);
 assert.equal(s.combat.budgets.fenar.bonus,1);assert.equal(ragePool.current,4);assert.equal(draws.length,0);
});
test('a recruited Berserker gets ordinary Rage and retains no inactive ten-minute exception',t=>{
 const {s,game,ctx,run,ally,foe,scripted}=fixture(t,'barbarian');ctx.fastCombat=true;s.combat.index=1;
 run(ally,null,'rage');assert.equal(rage(ally).extended,false);
 scripted(16,2);assert.equal(run(ally,foe,'weapon:greataxe-phb').damage,8);
 game.nextTurn(s,ctx);game.nextTurn(s,ctx);
 run(ally,null,'wait');assert.ok(!rage(ally));
});
function caster(t,role='bard'){
 const f=fixture(t,role);f.ctx.fastCombat=true;f.s.combat.index=1;
 return {...f,slot:f.ally.resources.find(r=>r.id==='spellSlots1')};
}
test('Healing Word restores an unconscious ally without advancing initiative and charges exactly one base slot',t=>{
 const {s,hero,ally,slot,scripted,run}=caster(t);
 hero.hp.current=0;hero.conditions=['prone','unconscious'];hero.deathSaves={successes:0,failures:2};
 const before=slot.current;scripted(3);const r=run(ally,hero,'healing-word');
 assert.equal(slot.current,before-1);assert.ok(hero.hp.current>0);assert.deepEqual(hero.conditions,['prone']);
 assert.equal(r.nextActorId,ally.id);assert.equal(s.combat.budgets[ally.id].bonus,0);
 assert.throws(()=>run(ally,hero,'healing-word'),/bonus|injured/);
});
test('Healing Word cannot heal a dead actor, an enemy or bypass bonus casting limits',t=>{
 const {s,hero,ally,foe,slot,run}=caster(t);
 const count=slot.current;hero.hp.current=1;hero.dead=true;
 assert.throws(()=>run(ally,hero,'healing-word'));hero.dead=false;
 assert.throws(()=>run(ally,foe,'healing-word'));
 s.combat.budgets[ally.id].actionSpellLevel=1;assert.throws(()=>run(ally,hero,'healing-word'));
 assert.equal(slot.current,count);
});
test('Cure Wounds respects touch range and caps healing at maximum HP',t=>{
 const {s,hero,ally,slot,run,scripted}=caster(t,'sorcerer');
 const before=slot.current;hero.hp.current=hero.hp.max-1;
 s.scene.markers[2].x=6;assert.throws(()=>run(ally,hero,'cure-wounds'),/range/);
 s.scene.markers[2].x=2;scripted(8);const r=run(ally,hero,'cure-wounds');
 assert.equal(r.healing,1);assert.equal(hero.hp.current,hero.hp.max);assert.equal(slot.current,before-1);
});
for(const shield of [false,true])test('Magic Missile spends one slot, resolving three darts unless blocked by Shield '+shield,t=>{
 const {ally,foe,slot,run,scripted}=caster(t,'wizard');const before=slot.current;
 if(shield)foe.effects.push({id:'shield'});scripted(1,2,4);
 const r=run(ally,foe,'magic-missile');
 assert.equal(slot.current,before-1);assert.equal(r.rolls.length,shield?0:3);assert.equal(r.damage,shield?0:10);
});
function priest(t){
 const f=caster(t),a=f.ally;delete a.recruitId;a.sourceController='dm';
 const old=a.id;a.id='cirren';f.s.combat.order[1].id=a.id;f.s.scene.markers[1].id=a.id;
 f.s.combat.allyIds.push(a.id);f.s.combat.budgets[a.id]=f.s.combat.budgets[old];
 a.abilities.wis=20;a.classLevels={cleric:7};a.level=7;a.inventory=[];a.spellAttackModifier=8;a.spellSaveDC=16;
 f.s.sourceImport={mode:'independent-local'};
 a.spells=['spiritual-weapon','toll-the-dead'].map((id,i)=>({id,level:i?0:2,prepared:true,known:true,classId:'cleric',castingAbility:'wis',
   sourceReferences:[{sha256:'bdd62e92bfb82ad18e3a1caf6876aa7588949bd1beb898d8c8444ef3e16268e7'}]}));
 return {...f,slot:a.resources.find(x=>x.id==='spellSlots2')};
}
test('Spiritual Weapon and Toll the Dead can share the turn, a later strike moves and costs no second slot',t=>{
 const {s,ctx,game,run,slot,ally,foe,scripted}=priest(t);
 const before=slot.current;scripted(14,4,20,12,2);
 const cast=run(ally,foe,'spiritual-weapon');assert.equal(cast.damage,9);assert.equal(cast.nextActorId,ally.id);
 assert.equal(slot.current,before-1);assert.equal(s.combat.budgets.cirren.bonusSpell,true);
 assert.equal(run(ally,foe,'toll-the-dead').save.success,true);
 game.nextTurn(s,ctx);game.nextTurn(s,ctx);s.scene.markers[0].x=6;
 assert.throws(()=>run(ally,foe,'spiritual-strike'),/reach/);
 s.scene.markers[0].x=4;const r=run(ally,foe,'spiritual-strike');assert.equal(r.travel,20);
 assert.equal(slot.current,before-1);assert.equal(s.combat.budgets.cirren.bonusSpell,false);
});
function walker(t){
 const f=beast(t);Object.assign(f.s.scene,{gridSize:1,gridWidth:20,gridHeight:20,blockedCells:[],difficultCells:[]});
 f.s.scene.markers[0].x=6;f.ally.position={x:1,y:1};
 return f;
}
test('an explicit ground route charges each difficult cell once before a same-turn melee attack',t=>{
 const {s,run,ally,foe,scripted}=walker(t);
 s.scene.difficultCells=[{x:3,y:2}];scripted(1,1);
 const r=run(ally,foe,'walk:2,2;5,2>rage-bite');
 assert.equal(r.movement.feet,25);assert.equal(s.combat.budgets.fenar.movement,15);
 assert.deepEqual(ally.position,{x:5,y:2});assert.equal(r.nextActorId,s.character.id);
});
test('movement stops before a hazard, blocked path, occupied cell, illegal departure or an unavailable attack',t=>{
 const {s,run,ally,foe}=walker(t);
 s.scene.blockedCells=[{x:3,y:2}];assert.throws(()=>run(ally,null,'walk:2,2;5,2'),/Blocked/);s.scene.blockedCells=[];
 assert.throws(()=>run(ally,null,'walk:2,1'),/occupancy/);
 assert.throws(()=>run(ally,foe,'walk:1,2>rend'),/beyond/);
 assert.throws(()=>run(ally,null,'walk:1,16'),/movement/);
 s.scene.markers[0].x=0;assert.throws(()=>run(ally,null,'walk:1,3'),/opportunity/);
 ally.conditions.push('restrained');assert.throws(()=>run(ally,null,'walk:1,3'),/restraint/);
 assert.deepEqual(ally.position,{x:1,y:1});assert.equal(s.combat.budgets.fenar.movement,40);
});
test('combat orders expand only into distinct normal checks, never custom player commands',()=>{
 const args={operationId:'plan',basis:'visible opponents',endTurn:true,orders:[
   {actorId:'a',action:'bite',via:null,targetId:'b'},{actorId:'b',action:'rage-claws',via:'4,3',targetId:'a'}]};
 validateOpenToolArguments(args,ordersTool.parameters);
 const steps=orderSteps({arguments:args},'test');
 assert.deepEqual(steps.map(x=>x.name),['resolve_action','npc_turn','npc_turn']);
 assert.deepEqual(JSON.parse(steps[0].arguments.commandJson),{kind:'action',actionId:'end-turn'});
 assert.equal(steps[2].arguments.action,'walk:4,3>rage-claws');
 assert.equal(new Set(steps.map(x=>x.arguments.operationId)).size,3);
 assert.throws(()=>validateOpenToolArguments({...args,commandJson:'{}'},ordersTool.parameters));
});

test('warm combat reads detect same-revision changes to state, original and accepted head', t=>{
  const {game,ctx:{id}}=fixture(t),store=game.store;
  const row=store._campaign(id),original=row.state_json;
  row.state_json='{}';
  assert.equal(store._campaign(id).state_json,original);
  // Simulate changed query results without disabling any SQLite protections.
  const campaign=store._campaign(id);
  let event;
  const db={isTransaction:true,prepare:sql=>({get:()=>sql.includes('accepted_events')?event:{...campaign}})};
  const read=()=>store._campaign(id,db);
  for(const key of ['state_json','initial_json']){
    read(); read();
    const value=campaign[key];
    campaign[key]+=' ';
    assert.throws(read,{code:'CORRUPT_SAVE'});
    campaign[key]=value;
  }
  read(); read();
  event={revision:0,event_hash:'changed'};
  assert.throws(read,{code:'CORRUPT_SAVE'});
  assert.equal(store._campaign(id).state_json,original);
});

test('the Silareth route guide and movement validator agree on every intervening silk square', t=>{
 const {s,run,ally}=walker(t);
 assert.doesNotMatch(orderGuide(s),/Silk occupies/);
 Object.assign(s.scene,{id:'silareth-final-approach',gridWidth:1400,gridHeight:900,gridSize:40,coordinateScale:0.125});
 const start={x:840,y:560};
 Object.assign(s.scene.markers[1],start);ally.position={...start};
 assert.doesNotMatch(orderGuide(s,3),/Silk occupies/);
 assert.match(orderGuide(s),/x=920\.\.1080 AND y=440\.\.520 inclusive.*y=400/);
 for(const y of [440,480,520])
   assert.throws(()=>run(ally,null,'walk:840,'+y+';1120,'+y),/silk crossing/);
 assert.deepEqual(ally.position,start);
 assert.equal(run(ally,null,'walk:840,400;960,400').movement.feet,35);
});

import {exactCombatConsent,proposedCombatAction} from '../src/dm-authority.mjs';
import {selectOrder,planTool,planStopped} from '../src/combat-plan.mjs';
import {battlefield,aftermath,tacticsFor} from '../src/combat-brief.mjs';
import {breathProfile,rechargeBreath} from '../src/monster-breath.mjs';
import {shieldReaction,turnMagic} from '../src/combat-magic.mjs';

test('local authority binds the whole message, exact proposal, identity and one current player step',t=>{
 const {ctx,s,hero,foe}=fixture(t);
 ctx.tactics=true;s.combat.index=2;s.pendingDecision='Your move.';
 const cmd={kind:'action',actionId:'end-turn'},op={kind:'mechanical-action',changes:cmd,actorId:hero.id};
 const yes=text=>{ctx.request={...ctx.request,input:text};return exactCombatConsent(ctx,op);};
 assert.ok(yes('I end my turn.'));
 for(const input of ['I might end my turn','Do not end my turn','I end my turn if she fires','She says "I end my turn."','I end my turn. Attack.'])assert.equal(yes(input),false);
 cmd.options={};assert.ok(!yes('I end my turn'));delete cmd.options;
 s.pendingDecision='Do you add Sneak Attack?';assert.ok(!yes('I end my turn.'));
 assert.ok(yes('I decline Sneak Attack for this hit. I end my turn.'));
 cmd.actionId='dodge';assert.ok(yes('I dodge.'));
 ctx.performed=true;assert.ok(!yes('I dodge.'));ctx.performed=false;
 cmd.actionId='attack';cmd.attackId=hero.attacks[0].id;cmd.targetId=foe.id;
 const input='I attack '+foe.name+' with my '+hero.attacks[0].name;
 assert.ok(yes(input));assert.deepEqual(proposedCombatAction(ctx,false),cmd);
 assert.ok(!yes('If it attacks, '+input));assert.equal(proposedCombatAction(ctx,false),undefined);
 assert.ok(!yes('I dodge.'));assert.equal(proposedCombatAction(ctx,false).actionId,'dodge');
 assert.ok(yes(input));cmd.targetId='other';assert.ok(!yes(input));
});
test('the conditional plan validates choices, stops before player control and keeps fallback adversarial',t=>{
 const {s,ally,foe,hero}=fixture(t);
 const o={actorId:foe.id,targetId:ally.id,action:'bite',fallbackId:hero.id,via:'close',when:'ready'};
 const request={operationId:'test',basis:'protect the nest',guardShield:null,endTurn:false,orders:[o]};
 validateOpenToolArguments(request,planTool.parameters);
 assert.equal(selectOrder(s,{},o).args.action,'approach:5>bite');
 ally.hp.current=0;assert.equal(selectOrder(s,{},o).args.targetId,hero.id);
 assert.ok(selectOrder(s,{},{...o,fallbackId:foe.id}).pause);
 assert.ok(selectOrder(s,{},{...o,actorId:hero.id}).pause);
 s.combat.index=2;assert.ok(planStopped(s,{nextActorId:hero.id}));
 s.combat.index=0;s.combat.pendingReaction={};assert.ok(planStopped(s,{nextActorId:foe.id}));
});
test('a web escape uses a conditional remaining attack only on a successful early cut',t=>{
 const {s,ally,foe}=walker(t);const b=s.combat.budgets.fenar;
 const o={actorId:ally.id,action:'rend',targetId:foe.id,when:'free'};
 ally.conditions=['restrained'];assert.ok(selectOrder(s,{},o).skip);
 ally.conditions=[];b.action=0;b.webRend=true;b.attacksRemaining=0;
 assert.ok(selectOrder(s,{},o).skip);b.attacksRemaining=1;
 assert.equal(selectOrder(s,o,o).args.action,'rend');
 assert.ok(selectOrder(s,o,{...o,action:'reckless-rend'}).pause);
});
test('shortest checked approach avoids occupied and blocked cells and preserves movement on failure',t=>{
 const {s,ctx,ally,foe,run,scripted}=walker(t);ctx.tactics=true;
 s.scene.blockedCells=[{x:3,y:1},{x:3,y:2}];
 s.combat.budgets.fenar.movement=5;
 assert.throws(()=>run(ally,foe,'approach:5>rend'),/route/);
 assert.equal(s.combat.budgets.fenar.movement,5);
 s.combat.budgets.fenar.movement=40;scripted(2,1);
 const v=run(ally,foe,'approach:5>rend');
 assert.ok(v.movement.feet<=40&&v.movement.feet>=20);
 assert.equal(v.nextActorId,s.character.id);
});
for(const mode of ['dash','disengage'])test('explicit '+mode+' spends the action and moves once',t=>{
 const {s,ctx,run,ally}=walker(t);ctx.tactics=true;
 const far=mode==='dash';if(!far)s.scene.markers[0].x=0;
 const v=run(ally,null,far?'walk:1,12>dash':'walk:1,4>disengage');
 assert.equal(s.combat.budgets.fenar.action,0);assert.equal(v.movement.feet,far?55:15);
});
test('the narrator sees verified ranges and resource changes without granting loot',t=>{
 const {s,ctx,ally}=fixture(t);assert.ok(battlefield(s).distancesAndClearLine.length);
 ctx.base=structuredClone(s);s.combat=null;ally.hp.current--;const frozen=structuredClone(s);
 assert.equal(aftermath(ctx).participants.at(-1).hp.current,ally.hp.current);assert.deepEqual(s,frozen);
 for(const p of cast)assert.ok(tacticsFor(s,{id:'companion-'+p.id,recruitId:p.id}).tendency);
 assert.equal(tacticsFor(s,s.character),undefined);
});
test('upcast Healing Word uses only the selected slot and restores the rolled amount',t=>{
 const {s,hero,ctx,run,ally,slot,scripted}=caster(t);ctx.tactics=true;
 const two=ally.resources.find(x=>x.id==='spellSlots2'),first=slot.current,before=two.current;
 hero.hp.current=1;hero.hp.max=40;scripted(2,3);
 const r=run(ally,hero,'healing-word:2');
 assert.equal(two.current,before-1);assert.equal(slot.current,first);assert.equal(r.roll.faces.length,2);
 assert.equal(r.healing,5+Math.floor((ally.abilities.cha-10)/2));
});
test('automatic Shield is restricted to an opted-in companion with a preventable hit',t=>{
 const {s,ctx,game,ally,slot}=caster(t,'wizard');ctx.tactics=true;
 const before=slot.current,hit={face:13,hit:true,ac:15,total:17};
 shieldReaction(game,ctx,ally,{...hit,face:20});assert.equal(slot.current,before);
 shieldReaction(game,ctx,ally,hit);assert.equal(hit.hit,false);assert.equal(slot.current,before-1);
 assert.equal(s.combat.budgets[ally.id].reaction,0);
});
test('a verified breath uses one damage roll, individual saves and one recharge per turn',t=>{
 const {s,ctx,game,ally,run,scripted,foe}=fixture(t);ctx.tactics=true;
 const ref='Hell Hound|MM',hound=creatureInstance(monster2014(ref,3),ref,foe.id,s.scene.id);
 Object.assign(foe,hound,{visible:true});assert.equal(breathProfile(foe).feet,15);
 s.scene.markers[2].y=5;
 scripted(1,1,1,1,1,1,20,6);const hit=run(foe,ally,'breath');
 assert.equal(hit.targets[0].damage,3);assert.equal(foe.resources.at(-1).current,0);
 game.nextTurn(s,ctx);game.nextTurn(s,ctx);
 assert.equal(foe.resources.at(-1).current,1);
 const other=creatureInstance(monster2014('Winter Wolf|MM',3),'Winter Wolf|MM',foe.id,s.scene.id);
 assert.equal(breathProfile(other),undefined);
});

test('an aimed blast checks the entire area before a single shared damage roll',t=>{
 const {s,ctx,ally,hero,foe,run,scripted,draws}=caster(t,'sorcerer');ctx.tactics=true;
 const pool=ally.resources.find(x=>x.id==='spellSlots3'),before=pool.current;
 ally.inventory.push({id:'component-pouch',quantity:1});
 assert.throws(()=>run(ally,foe,'fireball'),/allies/);
 assert.equal(pool.current,before);assert.equal(draws.length,0);
 s.scene.markers[0].x=10;
 const two=structuredClone(foe);two.id='second';s.world.actors.push(two);
 s.known.actors.push({id:two.id,name:'second'});s.combat.order.push({id:two.id});
 s.combat.hostileIds.push(two.id);s.scene.markers.push({id:two.id,x:11,y:1,visible:true});
 scripted(1,1,1,1,1,1,1,1,20,1);
 const result=run(ally,foe,'fireball');
 assert.equal(result.targets.length,2);
 assert.equal(result.targets[0].damage,4);assert.equal(result.targets[1].damage,8);assert.equal(pool.current,before-1);
});
test('Ray of Frost reduces actual movement only until the next caster turn',t=>{
 const {s,ctx,ally,foe,game,run,scripted}=caster(t,'wizard');ctx.tactics=true;
 scripted(17,13,2,3);const result=run(ally,foe,'ray-of-frost');assert.ok(result.hit);
 assert.equal(result.attack.mode,'disadvantage');
 game.nextTurn(s,ctx);assert.equal(s.combat.budgets[foe.id].movement,foe.speed-10);
 game.nextTurn(s,ctx);assert.ok(!foe.effects.some(e=>e.id==='ray-of-frost'));
});
test('an ongoing protective spell spends a single slot and ends with concentration',t=>{
 const {s,ctx,ally,hero,game,run}=caster(t,'paladin');ctx.tactics=true;
 ally.inventory.push({id:'component-pouch',quantity:1});
 assert.throws(()=>run(ally,hero,'shield-of-faith'),/free hand/);
 for(const item of ally.inventory)item.equipped=false;
 const r=run(ally,hero,'shield-of-faith');assert.equal(r.continueTurn,true);
 assert.equal(ally.concentration.id,'shield-of-faith');
 assert.ok(hero.effects.find(x=>x.id==='shield-of-faith'));
 game.endConcentration(s,ally);assert.ok(!hero.effects.some(x=>x.id==='shield-of-faith'));
});
test('controlled targets retry their own save at the end of their turn and release concentration',t=>{
 const {s,ctx,ally,foe,game,run,scripted}=caster(t,'warlock');ctx.tactics=true;
 foe.type='humanoid';ally.inventory.push({id:'component-pouch',quantity:1});
 // Use a single prepared second-level grant and pool to exercise the resolver.
 ally.resources.push({id:'spellSlots2',current:1,max:1});
 scripted(1,20);run(ally,foe,'hold-person');
 assert.ok(foe.conditions.some(x=>x.id==='paralyzed'));
 game.nextTurn(s,ctx);run(foe,null,'wait');
 assert.equal(ally.concentration,null);assert.ok(!foe.conditions.some(x=>x.id==='paralyzed'));
});
test('Spirit Guardians has no on-cast damage, uses the caster turn and respects concentration loss',t=>{
 const {s,ctx,ally,foe,game,run,scripted,draws}=priest(t);ctx.tactics=true;
 ally.alignment='neutral good';ally.inventory.push({id:'component-pouch',quantity:1});
 ally.spells.push({...ally.spells[0],id:'spirit-guardians',level:3});
 scripted(1,2,3,20);
 const before=foe.hp.current;
 assert.throws(()=>run(ally,ally,'spirit-guardians'),/material component/);
 ally.inventory[0].custody='carried';
 run(ally,ally,'spirit-guardians');
 assert.equal(draws.length,0);assert.equal(foe.hp.current,before);
 game.nextTurn(s,ctx);assert.equal(foe.hp.current,before-3);
 turnMagic(game,ctx,foe,'start');assert.equal(draws.length,2);
 game.endConcentration(s,ally);assert.ok(!ally.effects.some(x=>x.id==='spirit-guardians'));
});

import {decodePlan,shortPlan} from '../src/combat-plan.mjs';
import {narrativeIntroductions} from '../src/visual-introductions.mjs';
test('compact orders preserve explicit targets and fail closed on unknown syntax',()=>{
 const args={operationId:'p',guardShield:null,endTurn:true,basis:'protect the wounded',
   orders:['foe web ally charged','ally cut-web - webbed','ally rend foe|other close free']};
 validateOpenToolArguments(args,shortPlan.parameters);
 const plan=decodePlan(args);
 assert.deepEqual(plan.orders[2],{actorId:'ally',action:'rend',targetId:'foe',fallbackId:'other',via:'close',when:'free'});
 assert.equal(plan.orders[1].targetId,null);
 for(const bad of ['actor','a hit b|c|d','a hit b free ready','a hit b x','a hit b close close'])
   assert.throws(()=>decodePlan({orders:[bad]}),{code:'INVALID_TOOL_ARGUMENTS'});
});
test('a toll is not a physical introduction, but a visible new bell still needs art',()=>{
 const words='A second funeral bell rolls through the ravine. You see a silver bell hanging from a hook.';
 const rows=narrativeIntroductions(words,{spellBell:true});
 assert.equal(rows.length,1);assert.equal(rows[0].label,'silver bell');
 assert.ok(narrativeIntroductions(words).length>1);
});
test('a DM-authorized pursuit may Dash but cannot also attack when normal speed is insufficient',t=>{
 const {s,ctx,ally,foe,draws,run}=walker(t);ctx.tactics=true;
 s.scene.markers[0].x=14;
 assert.throws(()=>run(ally,foe,'approach:5>rend'),/route/);
 assert.equal(s.combat.budgets.fenar.action,1);
 const r=run(ally,foe,'chase:5>rend');
 assert.equal(r.action,'dash');assert.equal(draws.length,0);
 assert.equal(s.combat.budgets.fenar.action,0);assert.equal(r.movement.feet,60);
});

test('a known attack is not a discovery, while physical and unfamiliar blades are still reviewed',()=>{
 const combatAttacks=['Psychic Blade (thrown)','Psychic Blade (melee)'];
 const brief='Fenar is close enough that a ranged Psychic Blade hit qualifies for Sneak Attack.';
 assert.equal(narrativeIntroductions(brief,{combatAttacks}).length,0);
 assert.equal(narrativeIntroductions(brief).length,1);
 assert.equal(narrativeIntroductions('You see a silver blade hanging from a belt.',{combatAttacks})[0].label,'silver blade');
 assert.equal(narrativeIntroductions('You find a Psychic Blade at the foot of the stairs.',{combatAttacks})[0].label,'Psychic Blade');
});

test('a verified attack at normal range or a second attack option is not an item reveal',()=>{
 const options={combatAttacks:['Psychic Blade (thrown)','Bonus Blade (thrown)'],combatOptions:true};
 for(const phrase of ['Fenar is beside the spider, so a thrown Psychic Blade is within normal range and eligible for Sneak Attack on a hit.',
    'You can still throw a second blade as a bonus action.','Throw a second Psychic Blade as a bonus action at Giant Spider 3?']){
   assert.equal(narrativeIntroductions(phrase,options).length,0);
   assert.ok(narrativeIntroductions(phrase,{...options,combatOptions:false}).length);
 }
 for(const phrase of ['You find a thrown Psychic Blade in the dust.', 'You see a thrown Psychic Blade is within normal range.',
    'A silver blade is within normal range.', 'You can throw a second blade as a bonus action. You spot a second blade in the grass.'])
   assert.equal(narrativeIntroductions(phrase,options).length,1);
});
