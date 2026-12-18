import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

// Isolated synthetic play only. No production saves, account or remote writer.
const quay='atlas.north-quay.182513b3',shop='atlas.north-quay-glazier.a8e604f7';
const call=(name,args,id=`${name}-${randomUUID()}`)=>({id,name,namespace:'game',arguments:args});
const finish=(changed,pendingDecision='What do you ask Nessa?')=>call('finish_turn',{changed,pendingDecision});
const observe=(extra={})=>call('reveal',{operationId:'observe-woman',kind:'actor',id:'nessa-reed',publicReference:'woman pinning a charcoal likeness',basis:'The prepared public workshop frontage is visible from North Quay; she is posting the likeness.',...extra});
const perform=(extra={})=>call('perform_action',{operationId:'approach-woman',actionId:'approach-talk',targetId:'nessa-reed',itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'The player explicitly approaches the observed woman and asks about work.',...extra});
const testimony=()=>call('testimony',{operationId:'nessa-request',speakerId:'nessa-reed',statement:'My apprentice Iven is missing. Will you help find him?',basis:'Nessa answers the actual question at her frontage.'});
const offer=()=>call('reveal',{operationId:'offer-search',kind:'quest',id:'find-iven',publicReference:null,basis:'Nessa actually offers the prepared search and stated terms.'});
const output=(toolCalls=[],text='Synthetic completed reply.')=>({id:randomUUID(),text,toolCalls,output:toolCalls.length?toolCalls.map(c=>({type:'function_call',name:c.name,namespace:c.namespace,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
class Provider {
 constructor(rounds=[]){this.rounds=rounds;this.packets=[];this.calls=0;}
 async respond(request){this.calls++;if(request.instructions.includes('You are the narrator')){this.packets.push(JSON.parse(request.instructions.split('Verified player-visible packet (JSON data):\n')[1]));return output([],this.packets.at(-1).turnStatus?.decision||'Synthetic current reply.');}if(request.tools?.[0]?.name==='extract_intent')return output([call('extract_intent',{disposition:'chat',action:null,bindings:[]})]);const next=this.rounds.shift();if(next instanceof Error)throw next;assert.ok(next,'Missing synthetic provider round');return next;}
}
function fixture(t,{rounds=[],delegateDice=true,martial=false}={}){const dir=mkdtempSync(join(tmpdir(),'solo-dialogue-flow-'));const store=new CampaignStore(dir),content=loadBundledContent(),provider=new Provider(rounds),game=new GameService({store,content,provider,model:'synthetic'});const id=game.createCampaign({name:'Synthetic dialogue',characterName:'Ari',starterId:'fighter',delegateDice,...(martial?{homebrewSelection:{martialPoints:true},martialEnrollment:true}:{})}).id;t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {dir,store,content,provider,game,id};}
const submit=(f,input,extra={})=>f.game.submit({campaignId:f.id,requestId:randomUUID(),expectedRevision:f.store.load(f.id).revision,input,...extra});
const observedRounds=()=>[output([observe(),finish(true,'Do you approach the woman or continue along the quay?')]),output()];

test('source-grounded observation then ordinary approach and question follows the authored five-minute route',async t=>{
 const f=fixture(t,{rounds:[...observedRounds(),output([perform(),testimony(),offer(),finish(true)]),output()]});const initial=f.store.load(f.id);
 await submit(f,'I try to find something to do');const seen=f.store.load(f.id);assert.equal(seen.scene.id,quay);assert.deepEqual(seen.clock,initial.clock);assert.equal(seen.known.quests.length,0);assert.equal(seen.known.actors[0].observedLocationId,shop);assert.equal(seen.world.actors.find(a=>a.id==='nessa-reed').locationId,shop);
 const requestId=randomUUID(),result=await submit(f,'Approach the woman and ask if there is anything to do',{requestId});const after=f.store.load(f.id);assert.equal(after.scene.id,shop);assert.equal(after.clock.minute,initial.clock.minute+5);assert.equal(after.world.interactions.length,1);assert.equal(after.world.actors.find(a=>a.id==='nessa-reed').locationId,shop);assert.deepEqual(after.character,initial.character);assert.equal(after.known.quests[0].status,'offered');assert.equal(after.known.facts[0].certainty,'reported');assert.equal(result.proposals.length,0);assert.equal(result.turnStatus.kind,'resolved');assert.equal(f.provider.packets.at(-1).errors.length,0);assert.equal(f.store.receipts(f.id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
 const calls=f.provider.calls;await f.game.retry({campaignId:f.id,requestId});assert.equal(f.provider.calls,calls);assert.deepEqual(f.store.load(f.id),after);
 const path=join(f.dir,'dialogue.solo');f.store.exportCampaign(f.id,path);const imported=f.store.importCampaign(path,{validateState:s=>f.game.validateImport(s)});const importedId=typeof imported==='string'?imported:imported.id;assert.deepEqual(f.store.load(importedId).world.interactions,after.world.interactions);assert.equal(f.game.view(importedId).turnStatus.kind,'resolved');
});

test('unknown reference can bind only after actual current observation without rewriting older accepted dialogue',async t=>{
 const f=fixture(t,{rounds:[output([finish(false,'What do you do?')]),output(),output([perform(),observe(),perform({operationId:'approach-after-observation'}),testimony(),offer(),finish(true)]),output()]});
 await submit(f,'I try to find something to do');const prior=f.store.history(f.id);const requestId=randomUUID();await submit(f,'Approach the woman and ask if there is anything to do',{requestId});const after=f.store.load(f.id);assert.equal(after.scene.id,shop);assert.equal(after.world.interactions.length,1);assert.deepEqual(f.store.history(f.id).slice(0,prior.length),prior);assert.ok(f.store.receipts(f.id,requestId).some(r=>r.operationId==='intent:staged-binding'));assert.equal(f.provider.packets.at(-1).errors.length,0);
});

test('failed disclosure followed by successful same-person observation clears only its own error',async t=>{
 const f=fixture(t,{rounds:[output([observe({publicReference:null}),observe({operationId:'observe-again'}),call('reveal',{operationId:'remote-person',kind:'actor',id:'iven-marr',publicReference:'missing apprentice',basis:'Unestablished remote identity.'}),finish(true)]),output()]});await submit(f,'I try to find something to do');const errors=f.provider.packets.at(-1).errors;assert.equal(errors.length,1);assert.match(errors[0].message,/not within|not been publicly|discovery/);assert.equal(f.store.load(f.id).known.actors.length,1);
});

test('blocked interaction changes only conversation status and does not create a gameplay event or stale prompt',async t=>{
 const f=fixture(t,{rounds:[output([perform(),finish(true,'Invented changed pause'),finish(false,'Which observed person do you mean?')]),output()]});const before=f.store.load(f.id);const result=await submit(f,'Should I approach the woman?');assert.deepEqual(f.store.load(f.id),before);assert.equal(f.store.events(f.id).length,0);assert.equal(result.turnStatus.kind,'unresolved');assert.equal(result.turnStatus.decision,'Which observed person do you mean?');assert.equal(result.pendingDecision,before.pendingDecision);assert.equal(f.provider.packets.at(-1).pendingDecision,undefined);
});

test('old pending request replays original failed cross-site reveal and finish receipts without new intent semantics',async t=>{
 const f=fixture(t);const requestId=randomUUID(),input='I try to find something to do';f.store.beginRequest(f.id,{requestId,expectedRevision:0,input,command:{kind:'chat'}});const legacyReveal=call('reveal',{operationId:'observe-woman',kind:'actor',id:'nessa-reed',basis:'Visible at the workshop.'});const done=finish(false,'Do you approach the woman?');const round=output([legacyReveal,done]);f.store.receipt(f.id,requestId,'provider:configuration',{kind:'provider-configuration'},()=>({model:'synthetic'}));f.store.receipt(f.id,requestId,'provider:round:0',{kind:'completed-provider-round',round:0,model:'synthetic'},()=>round);f.store.receipt(f.id,requestId,`tool:0:${legacyReveal.id}`,{name:'reveal',arguments:legacyReveal.arguments},()=>({ok:false,code:'INVALID_ACTION',message:'The actor is not at this location.'}));const before=f.store.load(f.id);f.store.receipt(f.id,requestId,`tool:0:${done.id}`,{name:'finish_turn',arguments:done.arguments},()=>({ok:true,nextDecision:before.pendingDecision,pendingSave:true}));f.store.failRequest(f.id,requestId,{code:'connection_error',message:'Synthetic interruption after completed original provider round.'});const receipts=f.store.receipts(f.id,requestId);f.provider.rounds.push(output());await f.game.retry({campaignId:f.id,requestId});assert.deepEqual(f.store.load(f.id),before);assert.deepEqual(f.store.request(f.id,requestId).command,{kind:'chat'});assert.equal(f.store.receipts(f.id,requestId).some(r=>r.operationId==='provider:intent'||r.operationId.startsWith('intent:')),false);for(const old of receipts)assert.deepEqual(f.store.receipts(f.id,requestId).find(r=>r.operationId===old.operationId),old);
});

test('ordinary chat reports player dice and retries the exact original request once',async t=>{
 const f=fixture(t,{delegateDice:false,rounds:[output([perform({actionId:'second-wind',targetId:null}),finish(true)]),output()]});const original=randomUUID(),replyId=randomUUID();await assert.rejects(submit(f,'Please use Second Wind',{requestId:original}),e=>e.code==='PLAYER_ROLL_REQUIRED');const before=f.store.load(f.id),waiting=f.store.pending(f.id)[0];
 await assert.rejects(submit(f,'I rolled 0'),e=>e.code==='PLAYER_ROLL_REQUIRED');assert.deepEqual(f.store.load(f.id),before);assert.equal(f.store.pending(f.id)[0].requestId,waiting.requestId);assert.equal(f.store.receipts(f.id,original).some(r=>r.operationId.startsWith('dice:')),false);
 const view=await submit(f,'I rolled 7',{requestId:replyId});assert.equal(view.revision,1);assert.equal(f.store.events(f.id).length,1);assert.equal(f.store.request(f.id,replyId),null);const roll=f.store.receipts(f.id,original).find(r=>r.operationId.startsWith('dice:')).result;assert.deepEqual(roll.faces,[7]);assert.equal(roll.source,'player_reported');assert.ok(view.transcript.some(row=>row.requestId===replyId&&row.parentRequestId===original&&row.content==='I rolled 7'));assert.equal(f.store.request(f.id,original).result.evidence.playerReplies[0].input,'I rolled 7');
 const calls=f.provider.calls;await submit(f,'I rolled 7',{requestId:replyId,expectedRevision:0});assert.equal(f.provider.calls,calls);assert.equal(f.store.events(f.id).length,1);await assert.rejects(submit(f,'I rolled 8',{requestId:replyId,expectedRevision:0}),e=>e.code==='REQUEST_COLLISION');assert.deepEqual(f.store.receipts(f.id,original).find(r=>r.operationId.startsWith('dice:')).result,roll);
 const path=join(f.dir,'dice-chat.solo');f.store.exportCampaign(f.id,path);const imported=f.store.importCampaign(path,{validateState:s=>f.game.validateImport(s)});const importedId=typeof imported==='string'?imported:imported.id;assert.ok(f.game.view(importedId).transcript.some(row=>row.content==='I rolled 7'));await f.game.submit({campaignId:importedId,requestId:replyId,expectedRevision:0,input:'I rolled 7'});assert.equal(f.provider.calls,calls);
});

test('campaign-wide receipt lookup rejects duplicate aliases and validates checksum',t=>{
 const f=fixture(t),a=randomUUID(),b=randomUUID(),state=f.store.load(f.id),operationId='player-input-chat:duplicate';
 f.store.beginRequest(f.id,{requestId:a,expectedRevision:0,input:'Synthetic first reference',command:{kind:'chat'}});f.store.receipt(f.id,a,operationId,{input:'7'},()=>({faces:[7]}));assert.equal(f.store.receiptByOperation(f.id,operationId).requestId,a);f.store.commit(f.id,{requestId:a,expectedRevision:0,state,evidence:{},assistant:'Synthetic reference only.',changed:false});f.store.beginRequest(f.id,{requestId:b,expectedRevision:0,input:'Synthetic second reference',command:{kind:'chat'}});f.store.receipt(f.id,b,operationId,{input:'7'},()=>({faces:[7]}));assert.throws(()=>f.store.receiptByOperation(f.id,operationId),e=>e.code==='RECEIPT_COLLISION');assert.equal(f.store.receiptByOperation(f.id,'missing'),null);
 const bad='player-input-chat:bad-checksum';f.store.receipt(f.id,b,bad,{input:'8'},()=>({faces:[8]}));const trigger=f.store.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='receipts' AND sql LIKE '%BEFORE UPDATE%'").get();f.store.db.exec(`DROP TRIGGER ${trigger.name}`);f.store.db.prepare('UPDATE receipts SET result_hash=? WHERE campaign_id=? AND request_id=? AND operation_id=?').run('invalid',f.id,b,bad);assert.throws(()=>f.store.receiptByOperation(f.id,bad),e=>e.code==='CORRUPT_SAVE');
});

test('a retired spend cannot create a pending roll or authorize a bare number',async t=>{
 const f=fixture(t,{delegateDice:false,martial:true,rounds:[output([finish(false,'What next?')]),output(),output([finish(false,'What next?')]),output()]});
 const initial=f.store.load(f.id);
 for(const input of ['I use Martial Points on Arcana','2']){
   const view=await submit(f,input);assert.equal(view.revision,0);assert.equal(view.pending.length,0);
   assert.deepEqual(f.store.load(f.id),initial);
 }
});

test('ordinary search permits one relevant DM-selected check but no resource expenditure or invented discovery',async t=>{
 const f=fixture(t,{delegateDice:false,rounds:[output([perform({actionId:'check',targetId:null,skillId:'investigation',dc:12}),finish(true,'You have searched the desk. What next?')]),output()]});const before=f.store.load(f.id),requestId=randomUUID();await assert.rejects(submit(f,'I search the desk for clues',{requestId}),e=>e.code==='PLAYER_ROLL_REQUIRED');assert.deepEqual(f.store.load(f.id),before);assert.ok(f.store.receipts(f.id,requestId).some(r=>r.operationId==='intent:scoped-check'));
 await submit(f,'I rolled 14');const after=f.store.load(f.id);assert.deepEqual(after.character,before.character);assert.deepEqual(after.clock,before.clock);assert.equal(after.world.checks.length,1);assert.equal(after.world.checks[0].skillId,'investigation');assert.deepEqual(after.world.checks[0].roll.faces,[14]);assert.equal(after.known.facts.length,0);assert.equal(f.store.request(f.id,requestId).result.evidence.authority.effectiveCommand.actionId,'check');
});

test('ordinary attempt scope cannot authorize an unrelated skill, limited resource or a hypothetical check',async t=>{
 for(const input of ['I search the desk for clues','Should I search the desk for clues?']){
  const f=fixture(t,{rounds:[output([perform({actionId:'check',targetId:null,skillId:'athletics',dc:12}),perform({operationId:'unrelated-resource',actionId:'second-wind',targetId:null}),finish(false,'Describe the action you want to attempt.')]),output()]});const before=f.store.load(f.id);await submit(f,input);assert.deepEqual(f.store.load(f.id),before);assert.equal(f.store.events(f.id).length,0);assert.equal(f.store.receipts(f.id,f.store.history(f.id)[0].requestId).some(r=>r.operationId.startsWith('dice:')),false);
 }
});

test('a fully specified action actually reviewed in chat can be accepted with yes',async t=>{
 const proposal=call('propose_action',{actionId:'second-wind',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,options:null});const f=fixture(t,{rounds:[output([proposal,finish(false,'Do you want to use Second Wind?')]),output(),output([perform({actionId:'second-wind',targetId:null}),finish(true)]),output()]});const question=await submit(f,'What could I use to recover?');assert.equal(question.revision,0);assert.match(question.transcript.at(-1).content,/Proposed action: Second Wind/);assert.match(question.transcript.at(-1).content,/Cost:/);const view=await submit(f,'Yes');assert.equal(view.revision,1);assert.equal(view.character.resources.find(r=>r.id==='secondWind').current,0);
});

test('ordinary testimony allows explicit awake unknown-HP companions and rejects known incapacity',t=>{
 const f=fixture(t),base=f.store.load(f.id);for(const [properties,allowed] of [[{hp:null},true],[{hp:null,conditions:['stunned']},true],[{hp:null,conditions:['incapacitated']},true],[{hp:{current:0,max:10}},false],[{hp:null,conditions:['unconscious']},false],[{hp:null,dead:true},false]]){
  const state=structuredClone(base),actor={id:'synthetic-companion',name:'Companion',locationId:state.scene.locationId,conditions:[],...properties};state.party.push(actor);const ctx={state,content:f.content,intentEnabled:true,request:{kind:'chat'},evidence:{operations:[],outcomes:[]}};const args={operationId:'speech',speakerId:actor.id,statement:'I can answer that.',basis:'The known present companion answers directly.'};if(allowed){f.game.execute(ctx,'testimony',args);assert.equal(state.known.facts.at(-1).speakerId,actor.id);}else assert.throws(()=>f.game.execute(ctx,'testimony',args),/speaking NPC/);
 }
});

function alteredInitialization(f,change){const state=f.store.load(f.id);state.id=randomUUID();state.name='Synthetic conversion regression';change(state);f.store.create(state);f.id=state.id;return f.store.load(f.id);}

test('chat preserves motionless Reborn and agreed group rest with exact per-actor Hit Dice',async t=>{
 const f=fixture(t,{rounds:[output([perform({actionId:'short-rest',targetId:null,basis:'The synthetic secure rest site and companion agreement are established; the player requests these exact participants and dice.'}),finish(true)]),output()]});
 const before=alteredInitialization(f,s=>{s.world.schemes=[];s.rules.homebrew.weightedRests=true;s.rules.homebrew.restRecovery=true;s.scene.safeShortRest=true;s.scene.restContext='secure';s.character.hp.current=1;s.character.homebrew||={};s.character.homebrew.rebornShortRest=true;s.character.hitDice={current:3,max:3,sides:10,pools:[{classId:'fighter',sides:10,current:3,max:3}]};const companion=structuredClone(s.character);companion.id='synthetic-nima';companion.name='Nima';companion.locationId=s.scene.id;companion.homebrew={restConsent:{sceneId:s.scene.id,granted:true}};s.party.push(companion);});
 const requestId=randomUUID();await submit(f,'I remain motionless for a short rest with Nima, spending one fighter hit die for me and one hit die for Nima.',{requestId});const after=f.store.load(f.id),evidence=f.store.request(f.id,requestId).result.evidence;
 assert.equal(after.revision,1);assert.equal(after.clock.minute-before.clock.minute,240,'The ordinary companion needs the full secure group duration.');assert.equal(after.character.hitDice.current,2);assert.equal(after.party[0].hitDice.current,2);assert.equal(after.character.homebrew.rest.units,0);assert.equal(after.party[0].homebrew.rest.units,0);assert.equal(evidence.rolls.length,2);for(const actor of [after.character,...after.party]){const roll=evidence.rolls.find(r=>r.actorId===actor.id);assert.equal(roll.source,'node_crypto_randomInt');assert.equal(actor.hp.current,1+Math.max(0,roll.total));}assert.equal(evidence.authority.effectiveCommand.options.motionless,true);assert.deepEqual(evidence.authority.effectiveCommand.options.actorIds,['hero','synthetic-nima']);
});

test('chat preserves explicit multiclass long-rest Hit Dice recovery allocation',async t=>{
 const f=fixture(t,{rounds:[output([perform({actionId:'long-rest',targetId:null,basis:'The synthetic site is safe for an uninterrupted long rest and both chosen class dice are depleted.'}),finish(true)]),output()]});const before=alteredInitialization(f,s=>{s.world.schemes=[];s.scene.safeLongRest=true;s.character.level=4;s.character.classes=[{id:'fighter',name:'Fighter',level:2,hitDie:10},{id:'wizard',name:'Wizard',level:2,hitDie:6}];s.character.classLevels={fighter:2,wizard:2};s.character.hitDice={current:0,max:4,sides:null,pools:[{classId:'fighter',sides:10,current:0,max:2},{classId:'wizard',sides:6,current:0,max:2}]};Object.assign(s.character.resources.find(r=>r.id==='hitDice'),{current:0,max:4});s.character.hp.current=1;});const requestId=randomUUID();await submit(f,'I take a long rest, recovering one fighter hit die and one wizard hit die.',{requestId});const after=f.store.load(f.id),evidence=f.store.request(f.id,requestId).result.evidence;
 assert.equal(after.revision,1);assert.equal(after.clock.minute-before.clock.minute,480);assert.equal(after.character.hp.current,after.character.hp.max);assert.equal(after.character.hitDice.current,2);assert.deepEqual(after.character.hitDice.pools.map(p=>[p.classId,p.current]),[['fighter',1],['wizard',1]]);assert.deepEqual(evidence.authority.effectiveCommand.options.recoverHitDiceByClass,{fighter:1,wizard:1});assert.equal(evidence.rolls.length,0);
});

test('chat preserves an already agreed ordinary escort route without granting consent or rescue outcome',async t=>{
 const f=fixture(t,{rounds:[output([perform({actionId:'travel',targetId:null,locationId:quay,basis:'The authored glazier-to-quay route is open, and Iven already independently agreed to accompany the player.'}),finish(true)]),output()]});const before=alteredInitialization(f,s=>{s.world.schemes=[];s.scene.id=shop;s.scene.locationId=shop;s.scene.name='North Quay Glazier';const iven=s.world.actors.find(a=>a.id==='iven-marr');iven.locationId=shop;s.known.actors.push({id:iven.id,name:iven.name,description:iven.publicDescription});s.world.relationships={'iven-marr':{escortReady:true}};});const requestId=randomUUID();await submit(f,'I travel to North Quay with Iven Marr.',{requestId});const after=f.store.load(f.id),evidence=f.store.request(f.id,requestId).result.evidence;
 assert.equal(after.scene.id,quay);assert.equal(after.world.actors.find(a=>a.id==='iven-marr').locationId,quay);assert.equal(after.clock.minute-before.clock.minute,5);assert.deepEqual(after.character,before.character);assert.deepEqual(after.world.relationships,before.world.relationships);assert.deepEqual(after.known.quests,before.known.quests);assert.deepEqual(evidence.authority.effectiveCommand.options.escortIds,['iven-marr']);assert.equal(evidence.rolls.length,0);
});
