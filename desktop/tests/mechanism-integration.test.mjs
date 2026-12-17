import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
// Isolated fixture campaigns and scripted provider output. Genuine runtime RNG
// is executed only inside these temporary tests; no real campaign is touched.
const call=(name,arguments_)=>({id:name,name,namespace:'game',arguments:arguments_});
const complete=(calls=[])=>({id:randomUUID(),text:'Fixture adjudication complete.',toolCalls:calls,output:calls.length?calls.map(c=>({type:'function_call',namespace:'game',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text:'Fixture adjudication complete.'}]}]});
function setup(t,{manual=false}={}){
 const dir=mkdtempSync(join(tmpdir(),'solo-mechanism-integration-'));const store=new CampaignStore(dir);const rounds=[],narrations=[];
 const provider={respond:async request=>{if(request.instructions.includes('You are the narrator')){narrations.push(JSON.parse(request.instructions.split('Verified player-visible packet (JSON data):\n')[1]));return complete();}const next=rounds.shift();assert.ok(next,'No scripted fixture round');return next;}};
 const game=new GameService({store,provider,content:loadBundledContent(),model:'fixture-model'});const initial=game.createCampaign({name:'Synthetic mechanism integration',characterName:'Test actor',starterId:'fighter',delegateDice:!manual});
 const state=store.load(initial.id);state.id=randomUUID();state.scene={id:'desktop.glasshouse.lens-chamber',name:'Lens chamber',description:'Synthetic initialized tactical scene',mapId:'lens-chamber',approximate:false,gridSize:40,feetPerCell:5,markers:[{id:'hero',name:'Test actor',x:240,y:240,visible:true}],blockedCells:[]};
 store.create(state);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {dir,store,rounds,narrations,game,id:state.id,state};
}
function scripted(rounds,operation){rounds.push(complete([operation,call('finish_turn',{changed:true,pendingDecision:'Choose your next actual action.'})]),complete());}
test('mechanism action travels through actual runtime, single atomic local writer and exact retry',async t=>{
 const f=setup(t);scripted(f.rounds,call('perform_action',{operationId:'cover-left',actionId:'mechanism',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'Synthetic actor explicitly operates the left shutter.'}));
 const requestId=randomUUID();const view=await f.game.submit({campaignId:f.id,requestId,expectedRevision:0,input:'Cover the left shutter.',command:{kind:'action',actionId:'mechanism',options:{step:'cover-left'}}});
 assert.equal(view.revision,1);assert.equal(f.store.load(f.id).world.mechanism.covered.left,true);assert.equal(f.store.load(f.id).world.playerActionSequence,1);assert.equal(f.store.events(f.id).length,1);
 await f.game.retry({campaignId:f.id,requestId});assert.equal(f.store.events(f.id).length,1);assert.equal(f.rounds.length,0);
});
test('manual hazard save resumes the same area-damage receipt and commits effects once',async t=>{
 const f=setup(t,{manual:true}),s=f.store.load(f.id);s.id=randomUUID();s.world.combatRounds=2;s.world.mechanism={id:'glass-pressure-engine',locationId:s.scene.id,pressureActive:true,flooded:false,history:[],hazard:{id:'synthetic-prior-risk',dueRound:2,dueSeconds:(s.clock.day*1440+s.clock.minute)*60,snapshot:structuredClone(s.scene.markers),resolved:false}};f.store.create(s);f.id=s.id;
 scripted(f.rounds,call('resolve_hazard',{operationId:'pressure',basis:'The synthetic accepted two-round warning has elapsed.'}));
 const requestId=randomUUID();await assert.rejects(f.game.submit({campaignId:f.id,requestId,expectedRevision:0,input:'Resolve the water already coming through the chamber.',command:{kind:'chat'}}),e=>e.code==='PLAYER_ROLL_REQUIRED');
 const damage=f.store.receipts(f.id,requestId).find(r=>r.operationId.includes('pressure-release-damage'));
 assert.ok(damage);assert.equal(damage.result.source,'node_crypto_randomInt');assert.equal(f.store.load(f.id).revision,0);
 const required=f.game.view(f.id).pending[0].requiredRoll;assert.equal(required.sides,20);assert.equal(required.dc,12);
 await f.game.provideRolls({campaignId:f.id,requestId,purpose:required.purpose,faces:[15]});
 const saved=f.store.load(f.id);assert.equal(saved.revision,1);assert.equal(saved.world.mechanism.flooded,true);assert.equal(saved.character.hp.current,28-Math.floor(damage.result.total/2));
 const publicDamage=f.narrations[0].actionResults.find(r=>r.purpose==='pressure-release-damage');assert.ok(publicDamage);assert.equal(publicDamage.actor,'Pressure release');assert.deepEqual(publicDamage.faces,damage.result.faces);
 const publicSave=f.narrations[0].actionResults.find(r=>r.purpose==='pressure-release-save-hero');assert.equal(publicSave.dc,12);assert.equal(publicSave.success,true);
 assert.deepEqual(f.store.receipts(f.id,requestId).find(r=>r.operationId===damage.operationId).result,damage.result);
 await f.game.retry({campaignId:f.id,requestId});assert.equal(f.store.events(f.id).length,1);
});

test('nonproficient armor Dexterity hazard save retains prior damage and uses the lower reported d20',async t=>{
 const f=setup(t,{manual:true}),s=f.store.load(f.id);s.id=randomUUID();s.character.castingBlockedByArmor=true;s.world.combatRounds=2;s.world.mechanism={id:'glass-pressure-engine',locationId:s.scene.id,pressureActive:true,flooded:false,history:[],hazard:{id:'synthetic-armor-risk',dueRound:2,dueSeconds:(s.clock.day*1440+s.clock.minute)*60,snapshot:structuredClone(s.scene.markers),resolved:false}};f.store.create(s);f.id=s.id;
 scripted(f.rounds,call('resolve_hazard',{operationId:'pressure',basis:'The synthetic accepted warning has elapsed.'}));
 const requestId=randomUUID();await assert.rejects(f.game.submit({campaignId:f.id,requestId,expectedRevision:0,input:'Resolve the established pressure release.',command:{kind:'chat'}}),e=>e.code==='PLAYER_ROLL_REQUIRED'&&e.details.count===2&&e.details.mode==='disadvantage');
 const damage=f.store.receipts(f.id,requestId).find(r=>r.operationId.includes('pressure-release-damage')),required=f.game.view(f.id).pending[0].requiredRoll;
 assert.equal(required.dc,12);await f.game.provideRolls({campaignId:f.id,requestId,purpose:required.purpose,faces:[19,1]});
 const save=f.store.receipts(f.id,requestId).find(r=>r.operationId.startsWith('dice:')&&r.operationId.includes('pressure-release-save-hero')).result;
 assert.equal(save.mode,'disadvantage');assert.equal(save.total,3);assert.equal(save.success,false);assert.equal(f.store.load(f.id).character.hp.current,28-damage.result.total);
 assert.deepEqual(f.store.receipts(f.id,requestId).find(r=>r.operationId===damage.operationId).result,damage.result);assert.equal(f.store.events(f.id).length,1);
});
