import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {encodeSourceFile,prepareSourceImport} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {resolveRouteChat,guardRouteTool,approachCorrection} from '../src/source-scene-chat.mjs';
import {sourceSceneActions,executeSourceSceneTool,performSourceSceneAction,validateSourceSceneCompletion} from '../src/source-scene-tools.mjs';

const ROUTE='silareth-lower-track-bypass',quote='Fenar can see the start of a lower route, estimates one or two extra hours with the horses, and has yet to verify its clearance.';
function fixture(t,{face=20,scout='v'}={}){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-source-scene-')),store=new CampaignStore(dir);
 const game=new GameService({store,content:loadBundledContent(),provider:{},model:'SYNTHETIC source scene'});
 const view=game.createCampaign({name:'SYNTHETIC source scene',characterName:'SYNTHETIC V',starterId:'fighter'}),state=store.load(view.id);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 state.character.id='v';state.character.skills=[{id:'survival',name:'Survival',ability:'wis',modifier:2,proficient:false}];
 const fenar=structuredClone(state.character);fenar.id='fenar';fenar.name='SYNTHETIC Fenar';
 const mara=structuredClone(state.character);mara.id='mara';mara.name='SYNTHETIC Mara';mara.hp=null;
 state.party=[fenar,mara];state.world.schemes=[];state.world.actors=[];state.clock={day:462,minute:660};
 state.scene={id:'silareth-final-approach',name:'SYNTHETIC Silareth approach',description:'SYNTHETIC visible nest pause',phase:'precombat',markers:[{id:'v',x:0,y:0},{id:'fenar',x:5,y:0},{id:'mara',x:-10,y:-5}],safeShortRest:false,safeLongRest:false};
 state.liveState={scene:{id:state.scene.id,phase:'precombat',description:quote},clock:structuredClone(state.clock),travel:{mounted:true,daily_debit_pending:true,rest_pending:true},supplies:{ration_days:12,feed_days:16}};
 const path='campaigns/synthetic/live/current.json',bytes=Buffer.from(JSON.stringify(state.liveState));
 state.sourceImport={archive:{source:{headPath:path,repository:'synthetic/source',commit:'1'.repeat(40)},files:[encodeSourceFile(path,bytes)]},localAcceptedTurns:0};
 const command={kind:'action',actionId:'source-scout-route',options:{routeId:ROUTE,actorId:scout},...(face==null?{}:{rolls:[{purpose:`source-scout-${ROUTE}`,faces:[face]}]})};
 const request=store.beginRequest(view.id,{requestId:'synthetic-scout',expectedRevision:0,input:'SYNTHETIC explicit selected scout',command});
 const ctx={id:view.id,state,base:structuredClone(state),request,evidence:{rolls:[],outcomes:[],sources:[],operations:[]},changed:false,ooc:false};
 const prepared={operationId:'prepare-survey',routeId:ROUTE,scoutActorId:scout,skillId:'survival',dc:15,scoutingMinutes:20,travelMinutes:90,sourcePath:path,sourceQuote:quote,basis:'SYNTHETIC cautious horse-clearance survey; failure leaves clearance unresolved.',actorAgrees:true,actorAgreement:scout==='v'?null:'SYNTHETIC Fenar independently agrees to survey the visible lower route.'};
 return {game,store,state,ctx,command,prepared};
}
function prepare(f){return executeSourceSceneTool(f.game,f.ctx,'prepare_source_route',f.prepared);}

for(const [extent,face,status] of [['approach',20,'partial'],['bypass',1,'unresolved'],['bypass',20,'verified']]){
 test('open chat survey records one interval, one check and '+status+' clearance',async t=>{
  const {game,ctx,state,prepared}=fixture(t,{scout:'fenar',face:null});
  ctx.request={...ctx.request,input:'I ask Fenar to scout the lower route while we wait.',command:{kind:'chat'}};
  let reviews=0;
  game.authorizeDMOperation=async(c,proposal)=>{
   reviews++;
   assert.equal(c.request.input,ctx.request.input);
   assert.equal(proposal.actorId,'v');
   assert.deepEqual(proposal.routeParticipation,{scoutActorId:'fenar',actorAgreement:prepared.actorAgreement,roundTripMinutes:20,partyMovement:false});
  };
  game.draw=(c,id,purpose,spec)=>{
   const result={...spec,purpose,faces:[face],total:face+spec.modifier,success:face+spec.modifier>=spec.dc};
   c.evidence.rolls.push(result);return result;
  };
  assert.throws(()=>guardRouteTool(ctx,'roll_dice',{actorId:'fenar',purpose:'Footing'}),/survey_lower_track/);
  assert.throws(()=>guardRouteTool(ctx,'record_fiction',{eventJson:JSON.stringify({kind:'attempt',actorId:'fenar'})}),/survey_lower_track/);
  const result=await resolveRouteChat(game,ctx,'survey_lower_track',{...prepared,extent});
  const route=state.world.sourceRoutes[ROUTE];
  assert.equal(reviews,1);assert.equal(ctx.request.command.kind,'chat');
  assert.equal(result.confirmed,status==='verified');assert.equal(route.status,status);
  assert.deepEqual(route.survey.startedAt,{day:462,minute:660});assert.deepEqual(route.survey.completedAt,{day:462,minute:680});
  assert.deepEqual(state.clock,route.survey.completedAt);
  assert.deepEqual(state.scene.markers,ctx.base.scene.markers);
  assert.deepEqual(state.liveState,ctx.base.liveState);
  assert.equal(ctx.evidence.rolls.length,1);assert.equal(ctx.changed,true);
  assert.equal(sourceSceneActions(state).some(row=>row.command.actionId==='source-travel-route'),status==='verified');
  await assert.rejects(resolveRouteChat(game,ctx,'take_lower_track',prepared));
  await assert.rejects(resolveRouteChat(game,ctx,'survey_lower_track',{...prepared,extent}));
  assert.equal(ctx.evidence.rolls.length,1);
 });
}

test('a conditional scouting request needs actual companion agreement before review or a roll',async t=>{
 const {game,ctx,prepared}=fixture(t,{scout:'fenar',face:null});
 ctx.request={...ctx.request,input:'I ask Fenar to scout the lower route for the horses, if she agrees. The rest of us wait here. I am not taking the bypass yet.',command:{kind:'chat'}};
 let reviewed=false;
 game.authorizeDMOperation=async()=>{reviewed=true;};
 for(const actorAgreement of [null,'','   ','x'.repeat(2001)])
  await assert.rejects(resolveRouteChat(game,ctx,'survey_lower_track',{...prepared,actorAgreement,extent:'bypass'}),/independently agree/);
 assert.equal(reviewed,false);assert.deepEqual(ctx.state,ctx.base);assert.equal(ctx.evidence.rolls.length,0);
});

test('advice and OOC are distinct from attack or survey declarations',async t=>{
 const {game,ctx,prepared}=fixture(t,{scout:'fenar'});
 ctx.request.input='Fenar, what can you see from here?';
 assert.equal(approachCorrection(ctx),undefined);
 ctx.request.input='I attack the nearest visible giant spider with a ranged Psychic Blade.';
 assert.match(approachCorrection(ctx),/unresolved/);
 ctx.evidence.operations.push({kind:'start-local-encounter'});
 assert.equal(approachCorrection(ctx),undefined);
 ctx.request.input='I ask Fenar to scout the lower route for the horses, if she agrees.';
 assert.match(approachCorrection(ctx),/survey_lower_track/);
 game.authorizeDMOperation=async()=>{throw Error('No authority');};
 await assert.rejects(resolveRouteChat(game,ctx,'survey_lower_track',prepared),/No authority/);
 ctx.ooc=true;assert.equal(approachCorrection(ctx),undefined);
 await assert.rejects(resolveRouteChat(game,ctx,'survey_lower_track',prepared));
 assert.deepEqual(ctx.state,ctx.base);assert.equal(ctx.evidence.rolls.length,0);
});
function scout(f){return performSourceSceneAction(f.game,f.ctx,{operationId:'perform-survey'},f.command);}
test('a verified bypass still needs a separate choice with all companion decisions attached',async t=>{
 const f=fixture(t,{scout:'v',face:20});
 prepare(f);assert.equal(scout(f).confirmed,true);
 const {ctx,args}=travelContext(f);
 ctx.request={...ctx.request,input:'We take the lower route now if everyone agrees.',command:{kind:'chat'}};
 const before=structuredClone(ctx.state);
 let reviews=0;
 f.game.authorizeDMOperation=async(c,proposal)=>{
  reviews++;assert.deepEqual(proposal.routeParticipation.decisions,JSON.parse(args.consentsJson));
  assert.equal(proposal.changes.actionId,'source-travel-route');throw Error('Simulated denial');
 };
 await assert.rejects(resolveRouteChat(f.game,ctx,'take_lower_track',{...args,consentsJson:'[]'}),/independent decision/);
 await assert.rejects(resolveRouteChat(f.game,ctx,'take_lower_track',args),/Simulated denial/);
 assert.equal(reviews,1);assert.deepEqual(ctx.state,before);
});
function travelContext(f,decline=false){
 const command={kind:'action',actionId:'source-travel-route',options:{routeId:ROUTE,actorIds:['v','fenar','mara']}};
 const ctx={...f.ctx,request:{...f.ctx.request,requestId:'synthetic-travel',command},evidence:{rolls:[],outcomes:[],sources:[],operations:[]}};
 const args={operationId:'party-decisions',kind:'route-party',routeId:ROUTE,restContext:null,safeShortRest:false,safeLongRest:false,sourcePath:f.prepared.sourcePath,sourceQuote:quote,basis:'SYNTHETIC independent decisions about the now-verified bypass.',consentsJson:JSON.stringify([{actorId:'fenar',decision:decline?'decline':'join',basis:'SYNTHETIC Fenar decision.'},{actorId:'mara',decision:'join',basis:'SYNTHETIC Mara decision.'}])};
 return {ctx,command,args};
}

test('source scene cards and grounded preparation do not move, reveal clearance, spend or roll',t=>{
 const f=fixture(t),before=structuredClone(f.state);assert.equal(sourceSceneActions(f.state).length,2);assert.deepEqual(f.state,before);
 const result=prepare(f);assert.equal(result.changed,false);assert.equal(f.ctx.changed,false);assert.deepEqual(f.state.clock,before.clock);assert.deepEqual(f.state.known,before.known);assert.deepEqual(f.state.character,before.character);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);assert.equal(f.store.events(f.ctx.id).length,0);
 assert.throws(()=>executeSourceSceneTool(f.game,f.ctx,'prepare_source_route',{...f.prepared,operationId:'change-stakes',dc:2}),/already been fixed/);
});
test('preparation cannot be labeled played after an unsupported action or a finish-turn assertion',t=>{
 const f=fixture(t);prepare(f);f.ctx.changed=true;f.ctx.finished=true;f.ctx.actionErrors=[{code:'UNSUPPORTED_ACTION',message:'SYNTHETIC failed action'}];
 assert.throws(()=>validateSourceSceneCompletion(f.ctx),/without resolving/);
 assert.equal(f.store.events(f.ctx.id).length,0);assert.equal(f.store.load(f.ctx.id).revision,0);
});
test('GameService rejects prepare, unsupported action, finish-turn as a phantom accepted event',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'sdnd-preparation-integration-')),store=new CampaignStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const state=prepareSourceImport(sourceFixture(),{localId:'synthetic-preparation-integration'});store.create(state);const accepted=store.load(state.id);
 const call=(name,args)=>({id:name,namespace:'game',name,arguments:args});
 const calls=[call('configure_source_scene',{operationId:'stage-rest',kind:'rest',routeId:null,restContext:'wilderness',safeShortRest:true,safeLongRest:true,consentsJson:'[]',sourcePath:'owners/checkpoint.md',sourceQuote:'Fixture owner',basis:'SYNTHETIC actual site classification.'}),call('perform_action',{operationId:'attempt-rest',actionId:'overnight-rest',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'SYNTHETIC overnight request without the selected weighted module.'}),call('finish_turn',{changed:true,pendingDecision:'SYNTHETIC attempted preparation-only event.'})];
 let round=0;
 const provider={async respond(){const next=round++===0?calls:[];return {id:`synthetic-round-${round}`,text:'SYNTHETIC completed response.',toolCalls:next,output:next.length?next.map(c=>({type:'function_call',namespace:c.namespace,name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text:'SYNTHETIC completed response.'}]}]};}};
 const game=new GameService({store,content:loadBundledContent(),provider,model:'synthetic-test'});
 await assert.rejects(game.submit({campaignId:state.id,requestId:'phantom-preparation',expectedRevision:0,input:'SYNTHETIC overnight request',command:{kind:'action',actionId:'overnight-rest',options:{}}}),{code:'ACTION_NOT_RESOLVED'});
 assert.equal(store.events(state.id).length,0);assert.deepEqual(store.load(state.id),accepted);assert.equal(store.pending(state.id).length,1);
});
test('successful actual scout verifies only the bypass, preserves party pause and records original player faces',t=>{
 const f=fixture(t),markers=structuredClone(f.state.scene.markers),baseline=structuredClone(f.state.liveState);prepare(f);const result=scout(f);
 assert.equal(result.confirmed,true);assert.equal(result.roll.source,'player_reported');assert.deepEqual(result.roll.faces,[20]);assert.deepEqual(f.state.clock,{day:462,minute:680});assert.deepEqual(f.state.scene.markers,markers);assert.equal(f.state.scene.id,'silareth-final-approach');assert.deepEqual(f.state.liveState,baseline);
 assert.ok(f.state.known.locations.some(row=>row.id==='silareth-beyond-spider-nest'));assert.equal(sourceSceneActions(f.state)[0].command.actionId,'source-travel-route');assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,1);
});
test('failed scout leaves route unresolved, never forces spiders, and cannot reroll a resolved question',t=>{
 const f=fixture(t,{face:1});prepare(f);const result=scout(f);assert.equal(result.confirmed,false);assert.equal(f.state.combat,null);assert.equal(f.state.world.sourceRoutes[ROUTE].status,'unresolved');assert.equal(sourceSceneActions(f.state).length,0);assert.ok(!f.state.known.locations.some(row=>row.id==='silareth-beyond-spider-nest'));
 const after=structuredClone(f.state);assert.throws(()=>scout(f),/must be prepared/);assert.deepEqual(f.state,after);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,1);
});
test('V dice remain player-owned without global delegation; NPC survey uses persistent genuine RNG',t=>{
 const f=fixture(t,{face:null});prepare(f);const before=structuredClone(f.state);assert.throws(()=>scout(f),{code:'PLAYER_ROLL_REQUIRED'});assert.deepEqual(f.state,before);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
 const n=fixture(t,{face:null,scout:'fenar'});prepare(n);const prepared=structuredClone(n.state);const result=scout(n);assert.equal(result.roll.source,'node_crypto_randomInt');assert.ok(result.roll.faces[0]>=1&&result.roll.faces[0]<=20);
 n.ctx.state=prepared;n.state=prepared;assert.deepEqual(scout(n).roll,result.roll);assert.equal(n.store.receipts(n.ctx.id,n.ctx.request.requestId).length,1);
});
test('unverified travel and absent NPC consent cannot advance the party',t=>{
 const f=fixture(t);prepare(f);const travel=travelContext(f);assert.throws(()=>performSourceSceneAction(f.game,travel.ctx,{operationId:'travel'},travel.command),/failed or unperformed/);scout(f);
 assert.throws(()=>performSourceSceneAction(f.game,travel.ctx,{operationId:'travel'},travel.command),/companions/);const declined=travelContext(f,true);executeSourceSceneTool(f.game,declined.ctx,'configure_source_scene',declined.args);const before=structuredClone(f.state);assert.throws(()=>performSourceSceneAction(f.game,declined.ctx,{operationId:'travel'},declined.command),/declined/);assert.deepEqual(f.state,before);
});
test('separately selected agreed travel uses fixed time, preserves unknown HP and does not imply arrival or rest',t=>{
 const f=fixture(t);prepare(f);scout(f);const next=travelContext(f);executeSourceSceneTool(f.game,next.ctx,'configure_source_scene',next.args);const baseline=structuredClone(f.state.liveState),result=performSourceSceneAction(f.game,next.ctx,{operationId:'travel'},next.command);
 assert.equal(result.minutes,90);assert.deepEqual(f.state.clock,{day:462,minute:770});assert.equal(f.state.scene.id,'silareth-beyond-spider-nest');assert.equal(f.state.scene.approximate,true);assert.deepEqual(f.state.scene.markers,[]);assert.equal(f.state.scene.safeLongRest,false);assert.equal(f.state.party.find(row=>row.id==='mara').hp,null);assert.equal(f.state.travel.daily_debit_pending,true);assert.equal(f.state.travel.rest_pending,true);assert.deepEqual(f.state.liveState,baseline);assert.match(f.state.scene.description,/remaining journey/);
});
test('an interrupted Silareth bypass retains consent and records arrival only after the final minute',async t=>{
 const f=fixture(t);prepare(f);scout(f);
 const next=travelContext(f),ctx=next.ctx;
 executeSourceSceneTool(f.game,ctx,'configure_source_scene',next.args);
 ctx.modern=true;f.game.authorizeDMOperation=async()=>{};
 const original=structuredClone(ctx.state.liveState);
 ctx.state.world.schemes=[{id:'rival',status:'pending',resolver:'open-dm',nextDue:462*1440+710}];
 const stop=performSourceSceneAction(f.game,ctx,{operationId:'bypass'},next.command);
 assert.equal(stop.minutes,30);
 assert.equal(stop.remainingMinutes,60);
 assert.equal(ctx.state.world.sourceRoutes[ROUTE].status,'verified');
 assert.equal(ctx.state.travel?.lastAcceptedRoute,undefined);
 ctx.state.world.schemes[0].status='resolved';
 const resume=()=>executeDMAdjudication(f.game,ctx,'record_fiction',{operationId:'resume',sourceRefs:[],
   basis:'Continue the surveyed bypass with the agreed party.',
   eventJson:JSON.stringify({kind:'journey',action:'advance',id:stop.journeyId,version:stop.version})});
 ctx.state.world.sourceRoutes[ROUTE].status='blocked';
 await assert.rejects(resume(),/clearance/);
 ctx.state.world.sourceRoutes[ROUTE].status='verified';
 const end=await resume();
 assert.equal(end.completed,true);
 assert.equal(end.minutes,60);
 assert.equal(ctx.state.world.sourceRoutes[ROUTE].status,'traversed');
 assert.equal(ctx.state.travel.lastAcceptedRoute.minutes,90);
 assert.deepEqual(ctx.state.world.journeys[0].actorIds,['v','fenar','mara']);
 assert.equal(ctx.state.travel.daily_debit_pending,true);
 assert.deepEqual(ctx.state.liveState,original);
});
test('false source quotes, missing independent agreement, OOC mutation and resting at the unresolved nest are rejected',t=>{
 const f=fixture(t,{scout:'fenar'});assert.throws(()=>executeSourceSceneTool(f.game,f.ctx,'prepare_source_route',{...f.prepared,sourceQuote:'SYNTHETIC false lower route assertion'}),/quotation/);assert.throws(()=>executeSourceSceneTool(f.game,f.ctx,'prepare_source_route',{...f.prepared,actorAgreement:null}),/independently agree/);
 f.ctx.ooc=true;assert.throws(()=>prepare(f),/OOC/);f.ctx.ooc=false;f.ctx.request.command={kind:'action',actionId:'overnight-rest',options:{}};
 const args={operationId:'unsafe-rest',kind:'rest',routeId:null,restContext:'secure',safeShortRest:true,safeLongRest:true,consentsJson:'[]',sourcePath:f.prepared.sourcePath,sourceQuote:quote,basis:'SYNTHETIC unsupported rest assertion'};
 assert.throws(()=>executeSourceSceneTool(f.game,f.ctx,'configure_source_scene',args),/no established safe rest/);assert.equal(f.state.scene.safeLongRest,false);assert.equal(f.store.receipts(f.ctx.id,f.ctx.request.requestId).length,0);
});
