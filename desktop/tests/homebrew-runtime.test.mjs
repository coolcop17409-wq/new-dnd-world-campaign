import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';

// Synthetic isolated scenes only: these checks never adjudicate or rewrite V.
function fixture(t,{selection={preset:'campaign-homebrew'},enroll=true,delegateDice=false}={}){
 const dir=mkdtempSync(join(tmpdir(),'homebrew-runtime-')),store=new CampaignStore(dir),game=new GameService({store,content:loadBundledContent(),provider:{},model:'fixture'});
 const view=game.createCampaign({name:'Synthetic homebrew',characterName:'Test actor',starterId:'fighter',homebrewSelection:selection,martialEnrollment:enroll,delegateDice});
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const state=store.load(view.id);state.character.homebrew??={};state.world.schemes=[];state.scene.safeShortRest=true;state.scene.safeLongRest=true;state.scene.restContext='wilderness';state.clock={day:1,minute:1200};
 return {game,store,state,id:view.id};
}
function context(f,command,requestId=randomUUID()){
 const request=f.store.beginRequest(f.id,{requestId,expectedRevision:0,input:'Synthetic explicit test action',command});
 return {id:f.id,state:f.state,content:f.game.contentFor(f.state),request,evidence:{rolls:[],outcomes:[],sources:[],operations:[]}};
}
function action(actionId,extra={}){return {operationId:'explicit-synthetic-action',actionId,basis:'Synthetic fixture fixed stakes.',dc:null,...extra};}
const pool=(actor,id)=>actor.resources.find(r=>r.id===id);
const short=(extra={})=>({kind:'action',actionId:'short-rest',options:extra});
const overnight=(extra={})=>({kind:'action',actionId:'overnight-rest',options:extra});

test('retired enrollment and preset flags never create a pool',t=>{
 const f=fixture(t,{enroll:false});assert.equal(pool(f.state.character,'martialPoints'),undefined);assert.equal(f.state.revision,0);assert.equal(f.store.events(f.id).length,0);
 const v=f.game.createCampaign({name:'Enrolled fixture',characterName:'Martial fixture',starterId:'fighter',homebrewSelection:{martialPoints:true},martialEnrollment:true});
 assert.equal(pool(v.character,'martialPoints'),undefined);assert.equal(v.character.homebrew?.martialEnrolled,undefined);assert.equal(v.rules.homebrew.martialPoints,undefined);
 const before=f.store.load(f.id);f.game.view(f.id);assert.deepEqual(f.store.load(f.id),before);
});

test('short rests use exact selected durations and recharge species without class or dawn chaining',t=>{
 const f=fixture(t);f.state.scene.restContext='secure';const actor=f.state.character;actor.hp.current=10;
 actor.resources.push({id:'shift',current:0,max:1,recovery:'long',origin:{kind:'species'}},{id:'rage',current:0,max:4,recovery:'long',origin:{kind:'class'}},{id:'speciesDawn',current:0,max:1,recovery:'dawn',origin:{kind:'species'},recharge:{mode:'full'}});
 actor.resources.push({id:'martialPoints',name:'Martial Points',current:0,max:3,recovery:'short'});pool(actor,'secondWind').current=0;
 const command=short({context:'secure'}),result=f.game.rest(context(f,command),'one',command);
 assert.equal(result.minutes,240);assert.equal(actor.homebrew.rest.units,0);assert.equal(actor.hp.current,10);
 assert.equal(pool(actor,'shift').current,1);assert.equal(pool(actor,'rage').current,0);assert.equal(pool(actor,'speciesDawn').current,0);assert.equal(pool(actor,'martialPoints').current,0);
});

test('six consecutive wilderness overnights recover once, count each night once and retain gaps',t=>{
 const f=fixture(t),actor=f.state.character;actor.hp.current=10;actor.resources.push({id:'slots',current:0,max:2,recovery:'long'});
 const command=overnight(),ctx=context(f,command);
 for(let day=1;day<=6;day++){f.state.clock={day,minute:1200};const result=f.game.rest(ctx,'night',command);assert.equal(result.participants[0].completedLongRest,day===6);assert.equal(actor.homebrew.rest.units,day===6?0:day);assert.equal(actor.hp.current,day===6?28:10);}
 assert.equal(pool(actor,'slots').current,2);assert.equal(actor.homebrew.rest.countedOvernightIds.length,6);
 f.state.clock={day:6,minute:1200};assert.throws(()=>f.game.rest(ctx,'duplicate',command),/already counted/);
 f.state.clock={day:8,minute:1200};f.game.rest(ctx,'gap',command);assert.equal(actor.homebrew.rest.units,1);
});

test('mixed secure/wilderness progress uses 1/2 units and short rests never add overnight units',t=>{
 const f=fixture(t),actor=f.state.character,command=overnight(),ctx=context(f,command);
 for(const [day,place,expected] of [[1,'wilderness',1],[2,'secure',3],[3,'wilderness',4],[4,'secure',0]]){f.state.clock={day,minute:1200};f.state.scene.restContext=place;f.game.rest(ctx,'night',command);assert.equal(actor.homebrew.rest.units,expected);}
 assert.equal(actor.homebrew.lastLongRest,4*1440+1200);
});

test('wilderness damage and actual adventuring spend reset progress while secure-day activity does not',t=>{
 const f=fixture(t),actor=f.state.character;actor.homebrew.rest={units:3,context:'wilderness'};
 f.game.damage(context(f,short()),'damage',actor,1,'force');assert.equal(actor.homebrew.rest.units,0);
 actor.homebrew.rest.units=3;f.game.spend(actor,'secondWind',1,f.state);assert.equal(actor.homebrew.rest.units,0);
 actor.homebrew.rest.units=3;f.state.scene.restContext='secure';f.game.spend(actor,'actionSurge',1,f.state);assert.equal(actor.homebrew.rest.units,3);
});

test('activity after leaving a secure rest keeps uncertain classification pending until the actual new site is established',t=>{
 const f=fixture(t),actor=f.state.character;actor.homebrew.rest={units:3,context:'secure',locationId:'old-secure-site'};delete f.state.scene.restContext;
 const ctx=context(f,short());f.game.damage(ctx,'new-place-damage',actor,1,'force');assert.equal(actor.homebrew.rest.units,3);assert.equal(actor.homebrew.rest.pendingInterruptions.length,1);
 f.state.scene.restContext='wilderness';f.game.rest(ctx,'actual-wilderness-rest',short());assert.equal(actor.homebrew.rest.units,0);assert.equal(actor.homebrew.rest.pendingInterruptions,undefined);
 actor.homebrew.rest={units:3,context:'wilderness',locationId:'previous-camp'};delete f.state.scene.restContext;f.game.damage(ctx,'new-secure-place-damage',actor,1,'force');f.state.scene.restContext='secure';f.game.rest(ctx,'actual-secure-rest',short());assert.equal(actor.homebrew.rest.units,3);
});

test('Reborn V exception and standing pre-rest priorities are actor-specific and retain interrupted spends',t=>{
 const f=fixture(t),actor=f.state.character;actor.homebrew={...actor.homebrew,rebornShortRest:true,preShortRest:{psiRecovery:true,secondWind:true},rest:{units:2,context:'wilderness'}};actor.hp.current=10;
 actor.resources.push({id:'psiRecovery',current:1,max:1,recovery:'short'},{id:'psionicEnergyDice',current:2,max:6,recovery:'long'});
 f.state.scene.restWindow={minutesAvailable:60,basis:'Synthetic accepted disturbance after one hour',sourceRefs:['synthetic:disturbance']};
 const command=short({motionless:true});command.rolls=[{purpose:'pre-rest-second-wind-hero',faces:[7]}];
 const ctx=context(f,command),result=f.game.rest(ctx,'interrupted',command);
 assert.equal(result.minutes,60);assert.equal(result.completed,false);assert.ok(actor.hp.current>=14&&actor.hp.current<=23);assert.equal(pool(actor,'secondWind').current,0);assert.equal(pool(actor,'psiRecovery').current,0);assert.equal(pool(actor,'psionicEnergyDice').current,3);assert.equal(actor.homebrew.rest.units,2);
 assert.equal(f.store.receipts(f.id,ctx.request.requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
});

test('companion participation requires actual consent and uses its own Hit Dice and recovery',t=>{
 const f=fixture(t),hero=f.state.character,companion=structuredClone(hero);companion.id='companion';companion.name='Synthetic companion';companion.hp.current=8;companion.homebrew={restConsent:{sceneId:f.state.scene.id,granted:true}};pool(companion,'secondWind').current=0;f.state.party.push(companion);
 const command=short({actorIds:['hero','companion'],hitDiceByActor:{companion:{hitDice:1}}});f.state.authority.delegateDice=true;
 const ctx=context(f,command),result=f.game.rest(ctx,'party',command);assert.equal(result.participants.length,2);assert.equal(pool(companion,'hitDice').current,2);assert.equal(pool(hero,'hitDice').current,3);assert.equal(pool(companion,'secondWind').current,1);assert.ok(companion.hp.current>8);
 delete companion.homebrew.restConsent;assert.throws(()=>f.game.rest(ctx,'absent-consent',command),/independently agree/);
});

test('dawn charges require completed long rest, exact die, custody and attunement; die receipt repeats identically',t=>{
 const f=fixture(t,{selection:{restRecovery:true},enroll:false}),actor=f.state.character;actor.homebrew={rest:{units:5,lastOvernightDay:2,context:'wilderness'}};f.state.clock={day:2,minute:1200};actor.inventory.push({id:'helm',quantity:1,attuned:true});actor.resources.push({id:'helmCharges',name:'Helm charges',current:0,max:3,recovery:'dawn',recharge:{sides:3,count:1,itemId:'helm',requiresAttunement:true}});
 const command={kind:'action',actionId:'overnight-rest',rolls:[{purpose:'rest-recharge-helmCharges',faces:[2]}]},before=structuredClone(f.state),ctx=context(f,command);
 f.game.rest(ctx,'rest',command);assert.equal(pool(actor,'helmCharges').current,2);assert.equal(f.store.receipts(f.id,ctx.request.requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
 ctx.state=structuredClone(before);f.game.rest(ctx,'retry',command);assert.equal(pool(ctx.state.character,'helmCharges').current,2);assert.equal(f.store.receipts(f.id,ctx.request.requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
 ctx.state=structuredClone(before);ctx.state.character.inventory.find(i=>i.id==='helm').attuned=false;f.game.rest(ctx,'unattuned',command);assert.equal(pool(ctx.state.character,'helmCharges').current,0);
});

test('interruption after a recharge die preserves the receipt without granting a partial recovery',t=>{
 const f=fixture(t,{selection:{restRecovery:true},enroll:false}),actor=f.state.character;
 actor.homebrew={rest:{units:5,lastOvernightDay:2,context:'wilderness'}};f.state.clock={day:2,minute:1200};
 actor.inventory.push({id:'helm',quantity:1,attuned:true});
 actor.resources.push({id:'helmCharges',name:'Helm charges',current:0,max:3,recovery:'dawn',recharge:{sides:3,count:1,itemId:'helm',requiresAttunement:true}});
 const command={kind:'action',actionId:'overnight-rest',rolls:[{purpose:'rest-recharge-helmCharges',faces:[2]}]};
 const ctx=context(f,command),before=structuredClone(f.state),draw=f.game.draw.bind(f.game);
 ctx.state=structuredClone(before);
 f.game.draw=(...args)=>{const r=draw(...args);if(args[2]==='rest-recharge-helmCharges')throw Error('synthetic interruption');return r};
 assert.throws(()=>f.game.rest(ctx,'rest',command),/synthetic interruption/);
 assert.equal(pool(actor,'helmCharges').current,0);
 const receipts=()=>f.store.receipts(f.id,ctx.request.requestId).filter(r=>r.operationId.startsWith('dice:'));
 const first=receipts();assert.equal(first.length,1);assert.equal(f.store.events(f.id).length,0);
 f.game.draw=draw;
 for(let i=0;i<2;i++){
   ctx.state=structuredClone(before);ctx.evidence={rolls:[],outcomes:[],sources:[],operations:[]};
   f.game.rest(ctx,'rest',command);assert.equal(pool(ctx.state.character,'helmCharges').current,2);
   assert.deepEqual(receipts(),first);
 }
});

test('legacy player exploits cannot spend or roll even if a historical pool survives',t=>{
 const f=fixture(t),hero=f.state.character;
 hero.resources.push({id:'martialPoints',current:2,max:3});hero.homebrew.martialEnrolled=true;
 const ctx=context(f,{kind:'action',actionId:'martial-exploit',skillId:'arcana',options:{exploitId:'figure-it-out',points:2}});
 assert.throws(()=>f.game.perform(ctx,action('martial-exploit',{skillId:'arcana',dc:11})),{code:'UNSUPPORTED_ACTION'});
 assert.equal(pool(hero,'martialPoints').current,2);assert.equal(ctx.evidence.rolls.length,0);
});

function prepareRevival(f){const hero=f.state.character;hero.hp.current=0;hero.deathSaves.failures=3;hero.conditions=['unconscious'];const priest=structuredClone(hero);priest.id='provider';priest.hp.current=20;priest.conditions=[];priest.deathSaves={successes:0,failures:0};priest.inventory=[{id:'diamond',quantity:1}];f.state.party.push(priest);f.state.world.revivalOpportunities=[{id:'eligible',targetId:hero.id,providerId:'provider',eligible:true,locationId:f.state.scene.id,basis:'Synthetic approved method and cost',sourceRefs:['synthetic:revival'],interactionsResolved:true,durationMinutes:1,expiresAt:100000,providerConsent:true,result:{hp:1},costs:[{actorId:'provider',itemId:'diamond',count:1}]}];return priest;}
test('eligible revival honors ties, raises only this recipient DC and consumes agreed cost exactly once',t=>{
 const f=fixture(t),priest=prepareRevival(f),command={kind:'action',actionId:'revival-attempt',targetId:'hero',options:{attemptId:'eligible',acceptRevival:true,authorizeCosts:true},rolls:[{purpose:'revival-eligible',faces:[10]}]},ctx=context(f,command);
 const result=f.game.perform(ctx,action('revival-attempt',{targetId:'hero'}));assert.equal(result.success,true);assert.equal(f.state.character.hp.current,1);assert.deepEqual(f.state.character.homebrew.revival,{dc:12,requiresWish:false});assert.equal(priest.inventory[0].quantity,0);assert.equal(priest.homebrew.revival,undefined);
 ctx.performed=false;assert.throws(()=>f.game.perform(ctx,action('revival-attempt',{targetId:'hero'})),/eligible revival/);assert.equal(priest.inventory[0].quantity,0);
});

test('failed revival retains death, records Wish gate, and cannot be retried as a fresh ordinary attempt',t=>{
 const f=fixture(t);prepareRevival(f);const command={kind:'action',actionId:'revival-attempt',targetId:'hero',options:{attemptId:'eligible',acceptRevival:true,authorizeCosts:true},rolls:[{purpose:'revival-eligible',faces:[9]}]},ctx=context(f,command);
 const result=f.game.perform(ctx,action('revival-attempt',{targetId:'hero'}));assert.equal(result.success,false);assert.equal(f.state.character.hp.current,0);assert.deepEqual(f.state.character.homebrew.revival,{dc:10,requiresWish:true});
 f.state.world.revivalOpportunities[0].used=false;ctx.performed=false;assert.throws(()=>f.game.perform(ctx,action('revival-attempt',{targetId:'hero'})),/requires Wish/);
});

test('unresolved revival interaction and missing explicit cost authority do not roll or spend',t=>{
 const f=fixture(t),priest=prepareRevival(f),command={kind:'action',actionId:'revival-attempt',targetId:'hero',options:{attemptId:'eligible'}},ctx=context(f,command);
 assert.throws(()=>f.game.perform(ctx,action('revival-attempt',{targetId:'hero'})),/Explicitly accept/);assert.equal(priest.inventory[0].quantity,1);
 command.options.acceptRevival=true;command.options.authorizeCosts=true;ctx.request.command=command;f.state.world.revivalOpportunities[0].interactionsResolved=false;
 assert.throws(()=>f.game.perform(ctx,action('revival-attempt',{targetId:'hero'})),/source-grounded/);assert.equal(f.store.receipts(f.id,ctx.request.requestId).length,0);
});

test('a former NPC exploit cannot be invoked',t=>{
 const f=fixture(t),ctx=context(f,{kind:'chat'});
 assert.throws(()=>f.game.execute(ctx,'npc_martial_exploit',{operationId:'retired',actorId:'companion',basis:'Synthetic stale request.'}),/Unsupported game tool/);
 assert.equal(ctx.evidence.rolls.length,0);
});

test('revival retry after narration interruption reuses exact die and commits one cost and one future DC increase',async t=>{
 const f=fixture(t);prepareRevival(f);f.state.id=randomUUID();f.state.name='Synthetic atomic revival';f.store.create(f.state);const id=f.state.id,requestId=randomUUID();
 const command={kind:'action',actionId:'revival-attempt',targetId:'hero',options:{attemptId:'eligible',acceptRevival:true,authorizeCosts:true},rolls:[{purpose:'revival-eligible',faces:[10]}]};
 const call=(name,args)=>({id:name,name,namespace:'game',arguments:args});
 const response=(calls=[],text='The reviewed attempt is resolved.')=>({id:randomUUID(),text,toolCalls:calls,output:calls.map(c=>({type:'function_call',namespace:'game',name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)}))});
 let stage=0,narrations=0;
 f.game.provider={async respond(request){if(request.instructions.includes('You are the narrator')){if(narrations++===0)throw new Error('Synthetic narration interruption');return response([],'You return to consciousness. What do you do?');}if(stage++===0)return response([call('perform_action',action('revival-attempt',{targetId:'hero'})),call('finish_turn',{changed:true,pendingDecision:'What do you do after returning?'})]);return response();}};
 await assert.rejects(f.game.submit({campaignId:id,requestId,expectedRevision:0,input:'Attempt this reviewed revival and pay its displayed cost.',command}),/interruption/);
 assert.equal(f.store.load(id).character.hp.current,0);assert.equal(f.store.load(id).party[0].inventory[0].quantity,1);const original=f.store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result;
 await f.game.retry({campaignId:id,requestId});const saved=f.store.load(id);assert.equal(saved.revision,1);assert.equal(saved.party[0].inventory[0].quantity,0);assert.deepEqual(saved.character.homebrew.revival,{dc:12,requiresWish:false});assert.equal(f.store.events(id).length,1);assert.deepEqual(f.store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result,original);
 const repeat=await f.game.retry({campaignId:id,requestId});assert.equal(repeat.revision,1);assert.equal(f.store.events(id).length,1);
});
