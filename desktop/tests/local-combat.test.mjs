import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {LOCAL_COMBAT_TOOL,END_LOCAL_COMBAT_TOOL,startLocalEncounter,endLocalEncounter} from '../src/local-combat.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {validateOpenToolArguments} from '../src/open-dm.mjs';
import {prepareSourceImport,sourceCampaignView,validateSourceState} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';

// Actual local mechanics and crypto dice with explicitly synthetic actor/stat
// fixtures. The permission callback is synthetic; no live campaign is touched.
function fixture(t,{delegateDice=true,imported=false,configure=null}={}){
 const directory=mkdtempSync(join(tmpdir(),'solo-local-combat-')),store=new CampaignStore(directory),content=loadBundledContent();
 const service=new GameService({store,content,model:'synthetic'});let id;
 if(imported){const archive=sourceFixture({configure}),state=prepareSourceImport(archive,{reviewedDigest:archive.manifestSha256});state.authority.delegateDice=delegateDice;store.create(state);id=state.id;}
 else id=service.createCampaign({name:'Local combat test',characterName:'Ari',starterId:'fighter',delegateDice}).id;
 const state=store.load(id),hero=state.character;state.scene.approximate=true;
 for(const [actorId,name]of [['local-foe','Sparring opponent'],['local-friend','Sparring ally']]){
  const actor={...structuredClone(hero),id:actorId,name,localFiction:true,statsComplete:true,visible:true,locationId:state.scene.locationId||state.scene.id,hp:{current:30,max:30,temp:0},ac:12,speed:30,initiative:0,abilities:{str:12,dex:10,con:10,int:10,wis:10,cha:10},attacks:[{id:'practice-blade',name:'Practice blade',attackBonus:2,range:5,ranged:false,damage:'1d4+1',damageType:'bludgeoning'}],conditions:[],effects:[],spells:[],resources:[],concentration:null};
  state.world.actors.push(actor);state.known.actors.push({id:actorId,name,description:'Explicitly synthetic local sparring actor.'});
 }
 const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:state.revision,input:'I attack the opponent in this synthetic sparring scene.',command:{kind:'chat',conversationVersion:1}});
 const ctx={id,request,base:store.load(id),state,content:service.contentFor(state),openDM:true,intentEnabled:true,ooc:false,changed:false,performed:false,evidence:{operations:[],outcomes:[],rolls:[],sources:[],proposals:[]}};
 const reviews=[];service.authorizeDMOperation=async(_ctx,operation)=>{reviews.push(structuredClone(operation));return{authorized:true}};
 const args={operationId:'start-spar',encounterId:'local-spar',name:'The sparring circle',triggerKind:'npc',triggerActorId:'local-foe',participants:[{actorId:hero.id,side:'ally',x:2,y:2},{actorId:'local-foe',side:'hostile',x:3,y:2},{actorId:'local-friend',side:'ally',x:1,y:2}],gridWidth:12,gridHeight:8,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis:'The known present opponent begins the explicitly synthetic sparring bout; these are their established current positions.',sourceRefs:[]};
 t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true});});
 return{store,service,ctx,args,reviews,id,hero};
}

test('local combat uses real initiative and exact budgets without a prepared encounter or content rewrite',async t=>{
 const f=fixture(t),before=structuredClone(f.ctx.state.contentSnapshot),resources=structuredClone(f.hero.resources),hp=f.hero.hp.current;
 validateOpenToolArguments(f.args,LOCAL_COMBAT_TOOL.parameters);
 const result=await startLocalEncounter(f.service,f.ctx,f.args);
 assert.equal(result.noAttackResolved,true);assert.deepEqual(result.hostileIds,['local-foe']);assert.equal(f.reviews.length,0);
 assert.equal(f.ctx.evidence.rolls.length,3);assert.ok(f.ctx.evidence.rolls.every(roll=>roll.source==='node_crypto_randomInt'&&roll.faces.length===1&&roll.total===roll.faces[0]+roll.modifier));
 for(const row of f.ctx.state.combat.order)assert.equal(row.initiative,f.ctx.evidence.rolls.find(roll=>roll.actorId===row.id).total);
 assert.deepEqual(f.ctx.state.combat.budgets[f.hero.id],{action:1,bonus:1,reaction:1,movement:30,bonusSpell:false,actionSpellLevel:0});
 assert.deepEqual(f.ctx.state.contentSnapshot,before);assert.deepEqual(f.hero.resources,resources);assert.equal(f.hero.hp.current,hp);
 assert.equal(f.ctx.state.scene.coordinateScale,5/40);assert.equal(f.ctx.state.scene.approximate,false);assert.equal(f.ctx.state.world.localTacticalMaps[0].asset,undefined);assert.equal(f.ctx.state.world.localTacticalMaps[0].schematic,true);
 assert.equal(f.ctx.state.world.events.at(-1).kind,'combat-start');assert.equal(f.ctx.changed,true);
 assert.throws(()=>validateOpenToolArguments({...f.args,initiative:20},LOCAL_COMBAT_TOOL.parameters),/not an exposed/);
});

test('player initiation needs real authority; absent or unknown actors and forged terrain cannot start combat',async t=>{
 const f=fixture(t),before=structuredClone(f.ctx.state);f.service.authorizeDMOperation=async()=>{throw Object.assign(new Error('No actual instruction.'),{code:'ACTION_AUTHORITY_REQUIRED'})};
 await assert.rejects(startLocalEncounter(f.service,f.ctx,{...f.args,triggerKind:'player',triggerActorId:f.hero.id}),{code:'ACTION_AUTHORITY_REQUIRED'});assert.deepEqual(f.ctx.state,before);
 const foe=f.ctx.state.world.actors.find(actor=>actor.id==='local-foe');foe.hp=null;
 await assert.rejects(startLocalEncounter(f.service,f.ctx,f.args),/do not guess unknown/);assert.equal(f.ctx.state.combat,null);foe.hp={current:30,max:30};foe.locationId='elsewhere';
 await assert.rejects(startLocalEncounter(f.service,f.ctx,f.args),/absent actor/);foe.locationId=f.ctx.state.scene.locationId||f.ctx.state.scene.id;
 await assert.rejects(startLocalEncounter(f.service,f.ctx,{...f.args,blockedCells:[{x:2,y:2}]}),/impassable terrain/);
 await assert.rejects(startLocalEncounter(f.service,f.ctx,{...f.args,sourceRefs:['invented-source']}),{code:'SOURCE_REQUIRED'});
 assert.equal(f.store.receipts(f.id,f.ctx.request.requestId).length,0);
});

test('manual initiative pauses before setup and exact retry reuses every original die',async t=>{
 const f=fixture(t,{delegateDice:false}),baseline=structuredClone(f.ctx.state);let required;
 await assert.rejects(startLocalEncounter(f.service,f.ctx,f.args),error=>{required=error.details;return error.code==='PLAYER_ROLL_REQUIRED'});
 assert.deepEqual(f.ctx.state,baseline);assert.equal(required.count,1);assert.equal(required.sides,20);
 f.store.receipt(f.id,f.ctx.request.requestId,`player-input:${required.operationId}:${required.purpose}`,required,()=>({faces:[12],source:'player_reported'}));
 const first=await startLocalEncounter(f.service,f.ctx,f.args),rolls=structuredClone(f.ctx.evidence.rolls);
 assert.equal(rolls.find(roll=>roll.actorId===f.hero.id).faces[0],12);
 const retry={...f.ctx,state:structuredClone(baseline),changed:false,performed:false,evidence:{operations:[],outcomes:[],rolls:[],sources:[],proposals:[]}};
 const second=await startLocalEncounter(f.service,retry,f.args);assert.deepEqual(second,first);assert.deepEqual(retry.evidence.rolls,rolls);assert.equal(retry.state.world.events.filter(row=>row.kind==='combat-start').length,1);
 await assert.rejects(startLocalEncounter(f.service,retry,f.args),/already active/);
});

test('new combat supports real NPC and player actions; friendly participants do not prolong defeated opposition',async t=>{
 const f=fixture(t);await startLocalEncounter(f.service,f.ctx,f.args);
 while(f.ctx.state.combat.order[f.ctx.state.combat.index].id!==f.hero.id){const actorId=f.ctx.state.combat.order[f.ctx.state.combat.index].id;f.service.execute(f.ctx,'npc_turn',{operationId:`wait-${actorId}`,actorId,targetId:null,action:'wait',basis:'The actual synthetic participant waits its initiative turn.'});}
 f.ctx.request={...f.ctx.request,command:{kind:'action',actionId:'attack',targetId:'local-foe',attackId:f.hero.attacks[0].id}};
 f.ctx.performed=false;
 const action=f.service.execute(f.ctx,'perform_action',{operationId:'player-attack',actionId:'attack',targetId:'local-foe',attackId:f.hero.attacks[0].id,dc:null,basis:'The explicit test player attacks the actual adjacent opponent.'});
 assert.equal(action.ok,true);assert.equal(f.ctx.state.combat.budgets[f.hero.id].action,0);assert.ok(f.ctx.evidence.rolls.some(roll=>roll.originalPurpose==='attack'));
 f.ctx.request={...f.ctx.request,command:{kind:'action',actionId:'end-turn'}};f.ctx.performed=false;
 f.service.execute(f.ctx,'perform_action',{operationId:'player-end-turn',actionId:'end-turn',dc:null,basis:'The explicit test player ends this turn.'});assert.notEqual(f.ctx.state.combat.order[f.ctx.state.combat.index].id,f.hero.id);
 const foe=f.ctx.state.world.actors.find(actor=>actor.id==='local-foe'),friend=f.ctx.state.world.actors.find(actor=>actor.id==='local-friend');
 f.hero.effects.push({id:'shield',until:'start-of-next-turn'},{id:'lasting-light',expiresAt:999999});foe.effects.push({id:'dodge',until:'start-of-next-turn'});
 f.service.damage(f.ctx,'fixed-fixture-ending',foe,30,'force');f.service.maybeEndCombat(f.ctx.state);
 assert.equal(foe.defeated,true);assert.equal(friend.defeated,undefined);assert.equal(f.ctx.state.combat,null);assert.equal(f.ctx.state.world.encounters.at(-1).status,'resolved');assert.equal(f.hero.effects.some(effect=>effect.id==='shield'),false);assert.equal(foe.effects.some(effect=>effect.id==='dodge'),false);assert.equal(f.hero.effects.some(effect=>effect.id==='lasting-light'),true);
});

test('friendly proximity does not impose ranged disadvantage or block movement; Dodge does and expires',async t=>{
 const f=fixture(t);f.args.participants.find(row=>row.actorId==='local-foe').x=8;await startLocalEncounter(f.service,f.ctx,f.args);
 const state=f.ctx.state,foe=state.world.actors.find(actor=>actor.id==='local-foe'),friend=state.world.actors.find(actor=>actor.id==='local-friend');
 while(state.combat.order[state.combat.index].id!==f.hero.id)f.service.npcTurn(f.ctx,{operationId:`wait-${state.combat.order[state.combat.index].id}`,actorId:state.combat.order[state.combat.index].id,targetId:null,action:'wait',basis:'Actual test initiative wait.'});
 const bow={id:'test-bow',attackBonus:3,range:80,ranged:true,damage:'1d6',damageType:'piercing'};
 let attack=f.service.attackRoll(f.ctx,'friendly-nearby',f.hero,foe,bow,{player:true});assert.equal(attack.roll.count,1);
 const p=f.service.position(state,f.hero.id);f.service.move(f.ctx,{options:{destination:{x:p.x+40,y:p.y+40}}});assert.equal(state.combat.budgets[f.hero.id].movement,25);assert.deepEqual(f.hero.position,{x:p.x,y:p.y});
 f.ctx.evidence.sources.push({path:'rules/synthetic-position'});await executeDMAdjudication(f.service,f.ctx,'apply_effects',{operationId:'continue-helper-movement',effectsJson:JSON.stringify({actorId:f.hero.id,budget:'none',effects:[{kind:'position',actorId:f.hero.id,before:{x:p.x,y:p.y},after:{x:p.x+40,y:p.y},mode:'walk'}]}),basis:'Continue the actual adjacent legal movement after the old exact calculator; the before-position must agree.',sourceRefs:['rules/synthetic-position']});assert.equal(state.combat.budgets[f.hero.id].movement,20);assert.deepEqual(f.hero.position,{x:p.x,y:p.y});
 while(state.combat.order[state.combat.index].id!==foe.id)f.service.nextTurn(state);
 f.service.npcTurn(f.ctx,{operationId:'dodge-foe',actorId:foe.id,targetId:null,action:'dodge',basis:'The independent opponent actually takes the Dodge action.'});assert.ok(foe.effects.some(effect=>effect.id==='dodge'));
 attack=f.service.attackRoll(f.ctx,'attack-dodger',f.hero,foe,bow,{player:true});assert.equal(attack.roll.mode,'disadvantage');assert.equal(attack.roll.total,Math.min(...attack.roll.faces)+3);
 foe.conditions.push('grappled');attack=f.service.attackRoll(f.ctx,'attack-grappled-dodger',f.hero,foe,bow,{player:true});assert.equal(attack.roll.mode,'normal');foe.conditions=[];
 while(state.combat.order[state.combat.index].id!==foe.id)f.service.nextTurn(state);assert.equal(foe.effects.some(effect=>effect.id==='dodge'),false);assert.equal(friend.hp.current,30);
 f.service.npcTurn(f.ctx,{operationId:'npc-approach-position',actorId:foe.id,targetId:f.hero.id,action:'attack',basis:'The actual distant opponent approaches and attacks through its initiative turn.'});const foeMarker=f.service.position(state,foe.id);assert.deepEqual(foe.position,{x:foeMarker.x,y:foeMarker.y});
});

test('player Dodge spends one action, protects both strikes, then expires at the start of the next turn',async t=>{
 const {ctx,service,args,hero}=fixture(t);
 const command={kind:'action',actionId:'dodge'};
 service.validateCommand(command);
 await startLocalEncounter(service,ctx,args);
 const {state}=ctx;
 const current=()=>state.combat.order[state.combat.index].id;
 while(current()!==hero.id)service.nextTurn(state,ctx);
 ctx.request.command=command;
 ctx.performed=false; // new authorized calculator action, after initiative
 const budget=state.combat.budgets[hero.id],move=budget.movement;
 service.perform(ctx,{operationId:'dodge-once',actionId:'dodge'});
 assert.equal(budget.action,0);
 assert.equal(budget.movement,move);
 assert.equal(hero.effects.filter(e=>e.id==='dodge').length,1);
 ctx.performed=false;
 assert.throws(()=>service.perform(ctx,{operationId:'dodge-twice',actionId:'dodge'}),/action/i);
 while(current()!=='local-foe')service.nextTurn(state,ctx);
 const foe=state.world.actors.find(a=>a.id==='local-foe');
 for(const strike of ['bite','claws']){
   const {roll}=service.attackRoll(ctx,strike,foe,hero,{id:strike,attackBonus:5,range:5,ranged:false,damage:'1d6',damageType:'piercing'});
   assert.equal(roll.mode,'disadvantage');
   assert.equal(roll.faces.length,2);
   assert.equal(roll.total,Math.min(...roll.faces)+5);
 }
 while(current()!==hero.id)service.nextTurn(state,ctx);
 assert.ok(!hero.effects.some(e=>e.id==='dodge'));
});
test('a descriptive Dodging condition cannot replace the mechanical player action',async t=>{
 const {ctx,service,args,hero}=fixture(t);
 await startLocalEncounter(service,ctx,args);
 while(ctx.state.combat.order[ctx.state.combat.index].id!==hero.id)service.nextTurn(ctx.state,ctx);
 ctx.evidence.sources.push({path:'rules/test-dodge'});
 const effect={kind:'condition',actorId:hero.id,name:'Dodging',add:true,until:'start-of-next-turn',turnActorId:hero.id};
 await assert.rejects(executeDMAdjudication(service,ctx,'apply_effects',{operationId:'label-only',
   effectsJson:JSON.stringify({actorId:hero.id,budget:'action',effects:[effect]}),
   basis:'The player attempts to Dodge.',sourceRefs:['rules/test-dodge']}),/resolve_action/);
 assert.equal(ctx.state.combat.budgets[hero.id].action,1);
});

test('Dodge Dexterity saving throws gain advantage, cancel armor disadvantage and stop when speed becomes zero',t=>{
 const f=fixture(t);f.hero.effects.push({id:'dodge'});
 let roll=f.service.draw(f.ctx,'dodge-save','dexterity-save',{actorId:f.hero.id,sides:20,count:1,modifier:2,dc:12,ability:'dex'});assert.equal(roll.mode,'advantage');assert.equal(roll.total,Math.max(...roll.faces)+2);
 f.hero.castingBlockedByArmor=true;roll=f.service.draw(f.ctx,'dodge-armor-save','dexterity-save',{actorId:f.hero.id,sides:20,count:1,modifier:2,dc:12,ability:'dex'});assert.equal(roll.mode,'normal');assert.equal(roll.count,1);
 f.hero.castingBlockedByArmor=false;f.hero.conditions.push('grappled');roll=f.service.draw(f.ctx,'grappled-save','dexterity-save',{actorId:f.hero.id,sides:20,count:1,modifier:2,dc:12,ability:'dex'});assert.equal(roll.mode,'normal');
});

test('a new combat preserves imported originals and unknown companions; setup cannot teleport known positions',async t=>{
 const f=fixture(t,{imported:true}),archive=structuredClone(f.ctx.state.sourceImport.archive),baseline=structuredClone(f.ctx.state.liveState);await startLocalEncounter(f.service,f.ctx,f.args);
 assert.deepEqual(f.ctx.state.sourceImport.archive,archive);assert.deepEqual(f.ctx.state.liveState,baseline);assert.equal(f.ctx.state.party.find(actor=>actor.id==='mara').hp,null);f.service.validateOpenState(f.ctx.state);
 const g=fixture(t);g.ctx.state.scene.approximate=false;g.ctx.state.scene.coordinateScale=5;g.ctx.state.scene.markers=[{id:g.hero.id,x:0,y:0},{id:'local-foe',x:5,y:0}];
 await assert.rejects(startLocalEncounter(g.service,g.ctx,g.args),/cannot alter already established/);
});

const recordFiction=(f,id,event)=>executeDMAdjudication(f.service,f.ctx,'record_fiction',{operationId:id,eventJson:JSON.stringify(event),basis:'Actual isolated test interaction after initiative.',sourceRefs:[]});
const ending=(f,resolution,ids)=>({operationId:'end-spar',encounterId:f.args.encounterId,resolution,evidence:ids.map(operationId=>({requestId:f.ctx.request.requestId,operationId})),basis:'The actually recorded outcome ends this isolated practice encounter without moving or healing anyone.'});

test('typed NPC ceasefire plus player authority ends initiative without healing, moving or spending',async t=>{
 const f=fixture(t);await startLocalEncounter(f.service,f.ctx,f.args);
 await recordFiction(f,'ceasefire',{kind:'relationship',fromId:'local-foe',toId:f.hero.id,disposition:'Actually agrees to stop the practice bout.',agreement:{kind:'ceasefire',encounterId:f.args.encounterId},public:true});
 f.hero.effects.push({id:'shield',until:'start-of-next-turn'},{id:'lasting-light',expiresAt:999999});f.hero.concentration={id:'lasting-light',operationId:'previous-cast'};const foe=f.ctx.state.world.actors.find(actor=>actor.id==='local-foe');foe.effects.push({id:'dodge',until:'start-of-next-turn'});
 const before=structuredClone({hero:f.hero,actors:f.ctx.state.world.actors,clock:f.ctx.state.clock,scene:f.ctx.state.scene});before.hero.effects=before.hero.effects.filter(effect=>effect.id!=='shield');before.actors.find(actor=>actor.id==='local-foe').effects=before.actors.find(actor=>actor.id==='local-foe').effects.filter(effect=>effect.id!=='dodge');
 const args=ending(f,'ceasefire',['ceasefire']);validateOpenToolArguments(args,END_LOCAL_COMBAT_TOOL.parameters);
 const result=await endLocalEncounter(f.service,f.ctx,args);
 assert.equal(result.resolution,'ceasefire');assert.equal(f.ctx.state.combat,null);assert.equal(f.ctx.state.world.encounters.at(-1).resolution,'ceasefire');assert.equal(f.reviews.at(-1).kind,'combat-conclusion');
 assert.deepEqual({hero:f.hero,actors:f.ctx.state.world.actors,clock:f.ctx.state.clock,scene:f.ctx.state.scene},before);
 await startLocalEncounter(f.service,f.ctx,{...f.args,operationId:'start-next-bout',encounterId:'next-bout'});assert.equal(f.hero.effects.some(effect=>effect.id==='shield'),false);assert.equal(foe.effects.some(effect=>effect.id==='dodge'),false);assert.equal(f.hero.concentration.id,'lasting-light');
});

test('NPC refusal, unrelated success and failed withdrawal cannot end an encounter',async t=>{
 const f=fixture(t);await startLocalEncounter(f.service,f.ctx,f.args);
 await recordFiction(f,'refusal',{kind:'dialogue',speakerId:'local-foe',statement:'No. I intend to continue this fight.',audienceIds:[f.hero.id]});
 await assert.rejects(endLocalEncounter(f.service,f.ctx,ending(f,'ceasefire',['refusal'])),/typed agreement/);
 await recordFiction(f,'balance',{kind:'attempt',actorId:f.hero.id,description:'Balances on the spot.',outcome:'succeeded'});
 await assert.rejects(endLocalEncounter(f.service,f.ctx,ending(f,'player-withdrawal',['balance'])),/actual successful withdrawal/);
 await recordFiction(f,'failed-escape',{kind:'attempt',actorId:f.hero.id,description:'The attempted withdrawal failed.',outcome:'failed',combatPurpose:'withdrawal',encounterId:f.args.encounterId});
 await assert.rejects(endLocalEncounter(f.service,f.ctx,ending(f,'player-withdrawal',['failed-escape'])),/actual successful withdrawal/);assert.ok(f.ctx.state.combat);
 await assert.rejects(recordFiction(f,'wrong-epoch',{kind:'relationship',fromId:'local-foe',toId:f.hero.id,disposition:'Wrong encounter.',agreement:{kind:'ceasefire',encounterId:'another-encounter'},public:true}),/exact active encounter/);
});

test('withdrawal and surrender retain player choice; rejected conclusion leaves exact state intact',async t=>{
 const f=fixture(t);await startLocalEncounter(f.service,f.ctx,f.args);
 await recordFiction(f,'actual-escape',{kind:'attempt',actorId:f.hero.id,description:'Actual withdrawal completed after its resolved opposition.',outcome:'succeeded',combatPurpose:'withdrawal',encounterId:f.args.encounterId});
 const before=structuredClone(f.ctx.state);f.service.authorizeDMOperation=async()=>{throw Object.assign(new Error('The player did not choose this conclusion.'),{code:'ACTION_AUTHORITY_REQUIRED'});};
 await assert.rejects(endLocalEncounter(f.service,f.ctx,ending(f,'player-withdrawal',['actual-escape'])),{code:'ACTION_AUTHORITY_REQUIRED'});assert.deepEqual(f.ctx.state,before);
 f.service.authorizeDMOperation=async()=>({authorized:true});await endLocalEncounter(f.service,f.ctx,ending(f,'player-withdrawal',['actual-escape']));assert.equal(f.ctx.state.combat,null);assert.deepEqual(f.hero,before.character);
 const g=fixture(t);await startLocalEncounter(g.service,g.ctx,g.args);
 await recordFiction(g,'npc-surrender',{kind:'relationship',fromId:'local-foe',toId:g.hero.id,disposition:'Actually yields the bout and awaits the player’s response.',agreement:{kind:'surrender',encounterId:g.args.encounterId},public:true});
 await endLocalEncounter(g.service,g.ctx,ending(g,'npc-surrender',['npc-surrender']));assert.equal(g.ctx.state.world.encounters.at(-1).resolution,'npc-surrender');assert.equal(g.ctx.state.world.actors.find(actor=>actor.id==='local-foe').hp.current,30);
});

test('Known positions include the visible practice partner at row zero and withhold hidden or unverified positions',async t=>{
 const {service,store,ctx,args,hero}=fixture(t);
 const state=ctx.state;
 const partner=state.world.actors.find(actor=>actor.id==='local-foe');
 partner.name='Ren';
 state.known.actors.find(row=>row.id===partner.id).name=partner.name;
 const participants=[{actorId:hero.id,side:'ally',x:0,y:0},{actorId:partner.id,side:'hostile',x:1,y:0}];
 state.scene={...state.scene,approximate:false,coordinateScale:5,markers:participants.map(({actorId,x,y})=>({id:actorId,x,y,visible:true}))};
 await startLocalEncounter(service,ctx,{...args,participants});
 const project=()=>{
   const snapshot=structuredClone(state);
   snapshot.id=randomUUID();
   store.create(snapshot);
   return service.view(snapshot.id).scene;
 };
 const visible=project();
 assert.equal(visible.map.scaleFeet,5);
 assert.equal(visible.map.gridSize,40);
 assert.deepEqual(visible.markers.map(({id,name,x,y,approximate})=>[id,name,x,y,approximate]),
    [[hero.id,'Ari',0,0,false],[partner.id,'Ren',40,0,false]]);
 // A previously known partner is now out of sight. An undisclosed third
 // actor's private position and a known bystander's mere presence are not pins.
 state.scene.markers.find(marker=>marker.id===partner.id).visible=false;
 state.world.actors.push({...structuredClone(partner),id:'unseen-local',name:'Undisclosed visitor',visible:false});
 state.scene.markers.push({id:'unseen-local',name:'Undisclosed visitor',x:120,y:0,visible:true});
 assert.deepEqual(project().markers.map(m=>m.id),[hero.id]);
 assert.equal(state.scene.markers.length,3);
});

function importedNest(t,delegateDice=true){
 const f=fixture(t,{imported:true,delegateDice,configure({state}){
   for(const n of [1,2,3]){
     const id='nest-'+n;
     state.actors[id]={name:'Giant Spider '+n,controller:'dm',hp:{current:20,max:26},ac:14,resources:{},
       statblock_source:'MM (2014) p.328, source pinned in SCENE_CACHE.md',web:'ready'};
     state.scene.present.push(id);state.positions[id]={x:n*5,y:5,z:n===3?10:0};
   }
 }});
 const {state}=f.ctx;
 state.scene.approximate=false;state.character.classLevels={barbarian:7};
 f.args.triggerKind='player';f.args.triggerActorId=f.hero.id;f.args.participants.splice(1);
 for(const n of [1,2,3]){
   const id='nest-'+n,a=state.world.actors.find(row=>row.id===id);
   state.known.actors.push({id,name:a.name});
   state.scene.markers.push({id,...state.liveState.positions[id],visible:true});
   f.args.participants.push({actorId:id,side:'hostile',x:2+n,y:1});
 }
 return f;
}

test('pinned imported spiders enter initiative without a sheet rewrite, attack or resource spend',async t=>{
 const f=importedNest(t),{state}=f.ctx,before=structuredClone(state);
 const result=await startLocalEncounter(f.service,f.ctx,f.args);
 assert.equal(f.reviews.length,1);assert.equal(result.noAttackResolved,true);
 assert.equal(f.ctx.evidence.rolls.length,2);
 const [hero,group]=f.ctx.evidence.rolls;
 assert.equal(hero.mode,'advantage');assert.equal(hero.faces.length,2);
 assert.equal(group.modifier,3);
 assert.equal(result.order.length,4);
 for(const foe of state.world.actors.filter(a=>a.id.startsWith('nest-'))){
   assert.equal(result.order.find(o=>o.id===foe.id).initiative,group.total);
   assert.equal(foe.hp.current,20);assert.equal(foe.speed,30);assert.equal(foe.abilities.dex,16);
   assert.ok(foe.features.some(f=>f.name==='Web'));assert.equal(foe.resources[0].current,1);
   assert.ok(foe.sourceReferences.some(r=>r.key==='monsters/giant-spider'));
 }
 assert.deepEqual(state.liveState,before.liveState);assert.deepEqual(state.character.resources,before.character.resources);
 assert.deepEqual(state.clock,before.clock);
 validateSourceState(state);
 const view=sourceCampaignView(state);
 assert.equal(view.scene.markers.find(m=>m.id==='nest-3').z,10);
 assert.ok(view.scene.markers.every(m=>m.name));
 assert.equal(view.combat.order.length,4);
 assert.equal(view.combat.currentActorId,result.currentActorId);
 assert.doesNotMatch(JSON.stringify(view.combat),/monsters|statblock|abilities|armor/);
});

test('missing provenance, hidden actors, authority refusals and manual dice leave no partial imported stats',async t=>{
 const f=importedNest(t,false),{state}=f.ctx;
 const foe=state.world.actors.find(a=>a.id==='nest-2');
 const reject=async pattern=>{
   const snapshot=structuredClone(state);
   await assert.rejects(startLocalEncounter(f.service,f.ctx,f.args),pattern);
   assert.deepEqual(state,snapshot);assert.equal(f.ctx.evidence.rolls.length,0);
 };
 foe.ac=16;await reject(/do not guess unknown/);foe.ac=14;
 const original=state.liveState.actors[foe.id],pin=original.statblock_source;
 original.statblock_source='unknown';await reject(/do not guess unknown/);original.statblock_source=pin;
 const hidden=state.known.actors.pop();await reject(/Disclose/);state.known.actors.push(hidden);
 await reject({code:'PLAYER_ROLL_REQUIRED'});
 f.service.authorizeDMOperation=async()=>{throw Error('No authority')};
 await reject(/No authority/);
});
