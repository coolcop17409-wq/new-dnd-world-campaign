import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {attemptWaterCrossing} from '../src/crossing.mjs';
// These are isolated synthetic campaigns and scripted DM responses, not a real
// account playtest. Delegated rolls below use the application's real RNG receipt.
const quay='atlas.north-quay.182513b3',gallery='desktop.glasshouse.silt-gallery';
const call=(name,args,id=name)=>({id,name,namespace:'game',arguments:args});
const output=(calls=[])=>({id:randomUUID(),text:'Synthetic fixture response.',toolCalls:calls,output:calls.length?calls.map(c=>({type:'function_call',namespace:'game',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text:'Synthetic fixture response.'}]}]});
const finish=changed=>call('finish_turn',{changed,pendingDecision:'Choose the next action.'});
const travelCall=()=>call('perform_action',{operationId:'crossing-attempt',actionId:'travel',targetId:null,itemId:null,spellId:null,attackId:null,locationId:gallery,skillId:null,dc:null,basis:'Explicit synthetic fixture water-hatch attempt with disclosed means.'});
const command=()=>({kind:'action',actionId:'travel',locationId:gallery,options:{approach:'water-hatch',guideId:'tammel-vane',escortIds:[]}});
function setup(t,delegateDice=false){
 const dir=mkdtempSync(join(tmpdir(),'solo-crossing-'));const store=new CampaignStore(dir),rounds=[],publicPackets=[];
 const provider={respond:async request=>{if(request.instructions.includes('You are the narrator')){publicPackets.push(JSON.parse(request.instructions.split('Verified player-visible packet (JSON data):\n')[1]));return output();}const next=rounds.shift();if(next instanceof Error)throw next;assert.ok(next,'Missing fixture provider round');return next;}};
 const content=loadBundledContent(),game=new GameService({store,provider,content,model:'fixture-model'}),id=game.createCampaign({name:'Synthetic water crossing',characterName:'Test hero',starterId:'fighter',delegateDice}).id;
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {store,game,rounds,content,id,publicPackets};
}
async function disclose(f){
 f.rounds.push(output([call('reveal',{operationId:'meet-guide',kind:'actor',id:'tammel-vane',basis:'Synthetic conversation with the actual diver at his prepared quay.'}),call('reveal',{operationId:'learn-hatch',kind:'fact',id:'water-hatch-access',basis:'The present disclosed diver gives actual directions in this fixture.'},'fact'),call('adventure_effect',{operationId:'guide-agrees',kind:'relationship',id:'tammel-vane',targetId:null,quantity:null,status:'crossing-ready',basis:'The synthetic diver explicitly agrees to guide this chosen safe crossing.'}),finish(true)]),output());
 await f.game.submit({campaignId:f.id,requestId:randomUUID(),expectedRevision:0,input:'I discuss the water route and ask whether you will guide me.',command:{kind:'chat'}});
}
async function start(f){f.rounds.push(output([travelCall(),finish(true)]),output());const requestId=randomUUID();await assert.rejects(f.game.submit({campaignId:f.id,requestId,expectedRevision:1,input:'I attempt the disclosed crossing with the consenting guide.',command:command()}),e=>e.code==='PLAYER_ROLL_REQUIRED');return requestId;}

test('actual disclosure and consent permit a player-rolled water route without forced guardian combat',async t=>{
 const f=setup(t);assert.equal(f.game.view(f.id).actions.some(a=>a.id==='crossing-quay-water-hatch'),false);await disclose(f);
 const before=f.store.load(f.id),requestId=await start(f),required=f.game.view(f.id).pending[0].requiredRoll;
 assert.equal(required.dc,10);assert.equal(required.sides,20);assert.equal(required.modifier,before.character.skills.find(s=>s.id==='athletics').modifier);
 await f.game.provideRolls({campaignId:f.id,requestId,purpose:required.purpose,faces:[15]});
 const after=f.store.load(f.id);assert.equal(after.scene.id,gallery);assert.equal(after.world.actors.find(a=>a.id==='tammel-vane').locationId,gallery);assert.equal(after.clock.minute,before.clock.minute+10);
 assert.equal(after.combat,null);assert.deepEqual(after.world.encounters,[]);assert.equal(after.world.actors.find(a=>a.id==='yard-guardian-1').hp.current,before.world.actors.find(a=>a.id==='yard-guardian-1').hp.current);
 assert.deepEqual(after.character.currency,before.character.currency);assert.deepEqual(after.world.actors.find(a=>a.id==='tammel-vane').inventory,before.world.actors.find(a=>a.id==='tammel-vane').inventory);
 assert.equal(after.world.crossings[0].completed,true);assert.equal(after.world.routeAccess,undefined);const publicRoll=f.publicPackets.at(-1).actionResults.find(r=>r.purpose==='water-hatch-quay-water-hatch');assert.deepEqual(publicRoll.faces,[15]);assert.equal(publicRoll.dc,10);
 await f.game.retry({campaignId:f.id,requestId});assert.equal(f.store.events(f.id).length,2);assert.equal(f.store.load(f.id).world.crossings.length,1);
});
test('failed crossing spends actual time, keeps people and gear at departure, and cannot reroll the same tide',async t=>{
 const f=setup(t);await disclose(f);const before=f.store.load(f.id),requestId=await start(f),required=f.game.view(f.id).pending[0].requiredRoll;
 await f.game.provideRolls({campaignId:f.id,requestId,purpose:required.purpose,faces:[1]});const after=f.store.load(f.id);
 assert.equal(after.scene.id,quay);assert.equal(after.world.crossings[0].completed,false);assert.equal(after.clock.minute,before.clock.minute+10);assert.deepEqual(after.character.hp,before.character.hp);assert.deepEqual(after.world.encounters,[]);
 const route=f.content.adventure.routes.find(r=>r.waterHatch),ctx={state:after,request:{requestId:'new-fixture-attempt',command:command()}};
 assert.throws(()=>attemptWaterCrossing(ctx,'new-id',route,{draw:()=>assert.fail('No second die before actual changed time'),elapse:()=>assert.fail('No invalid attempt time')}),/same tide/);
 assert.equal(f.publicPackets.at(-1).outcomes[0].status,'held-at-departure');await f.game.retry({campaignId:f.id,requestId});assert.equal(f.store.load(f.id).world.crossings.length,1);
});
test('delegated crossing RNG persists before interruption and resumes the exact real outcome',async t=>{
 const f=setup(t,true);await disclose(f);f.rounds.push(output([travelCall(),finish(true)]),Object.assign(new Error('Synthetic disconnect after real RNG'),{code:'connection_error'}));const requestId=randomUUID();
 await assert.rejects(f.game.submit({campaignId:f.id,requestId,expectedRevision:1,input:'I choose the water-hatch attempt.',command:command()}),/Synthetic disconnect/);
 const receipt=f.store.receipts(f.id,requestId).find(r=>r.operationId.startsWith('dice:'));assert.equal(receipt.result.source,'node_crypto_randomInt');assert.equal(f.store.load(f.id).revision,1);
 f.rounds.push(output());await f.game.retry({campaignId:f.id,requestId});const after=f.store.load(f.id);assert.deepEqual(f.store.receipts(f.id,requestId).find(r=>r.operationId===receipt.operationId).result,receipt.result);
 assert.equal(after.world.crossings.length,1);assert.equal(after.scene.id,receipt.result.success?gallery:quay);assert.deepEqual(after.world.encounters,[]);
});
test('missing disclosure, consent, guide or serviceable equipment rejects before any roll or time',async t=>{
 const f=setup(t);await disclose(f);const original=f.store.load(f.id),route=f.content.adventure.routes.find(r=>r.waterHatch);
 const cases=[s=>s.known.facts=[],s=>s.world.relationships['tammel-vane'].crossingReady=false,s=>s.world.actors.find(a=>a.id==='tammel-vane').locationId=gallery,s=>s.world.actors.find(a=>a.id==='tammel-vane').inventory[0].serviceable=false];
 for(const mutate of cases){const state=structuredClone(original);mutate(state);const before=JSON.stringify(state);assert.throws(()=>attemptWaterCrossing({state,request:{requestId:'fixture-prerequisite',command:command()}},'op',route,{draw:()=>assert.fail('No unauthorized die'),elapse:()=>assert.fail('No unauthorized elapsed time')}));assert.equal(JSON.stringify(state),before);}
});
test('a disclosed safe water crossing can return with an actual consenting rescued passenger',async t=>{
 const f=setup(t);await disclose(f);const state=f.store.load(f.id),guide=state.world.actors.find(a=>a.id==='tammel-vane'),iven=state.world.actors.find(a=>a.id==='iven-marr');state.scene.id=gallery;guide.locationId=gallery;state.known.actors.push({id:iven.id,name:iven.name});state.world.relationships[iven.id]={escortReady:true};
 const cmd=command();cmd.locationId=quay;cmd.options.escortIds=[iven.id];const ctx={state,request:{requestId:'fixture-return',command:cmd},evidence:{rolls:[]},content:f.content};
 let draws=0;f.game.draw=(_ctx,_id,_purpose,spec)=>{draws++;return {id:'explicit-fixture-die',faces:[15],total:15+spec.modifier,success:true,...spec};};
 const result=f.game.travel(ctx,cmd,'return');assert.equal(result.completed,true);assert.equal(draws,1);assert.equal(state.scene.id,quay);assert.equal(iven.locationId,quay);assert.equal(guide.locationId,quay);assert.deepEqual(state.world.encounters,[]);
});
