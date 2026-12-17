import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {CampaignStore} from '../src/store.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {recall,clearMemoryIndex} from '../src/campaign-memory.mjs';
import {selectTools} from '../src/dm-contract.mjs';
import {research,sceneLeads} from '../src/local-research.mjs';
import {redactedDiagnostics} from '../src/turn-diagnostics.mjs';
import {lookup2014} from '../src/srd-2014.mjs';
import {attack,movementCost,check} from '../src/mechanics-v5.mjs';
import {revivalOutcome,advanceRestProgress,HOME_BREW_RULESET} from '../src/homebrew-rules.mjs';
import {portraitAsset} from '../src/portrait.mjs';
import {publicVisualAttachments,executeVisualTool} from '../src/visual-delivery.mjs';

function memory(t){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-memory-'));
 const store=new CampaignStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const state={schemaVersion:1,id:'local-fixture',lineageId:'fixture',revision:0,name:'PRIVATE',clock:{day:1,minute:30},scene:{id:'atlas.north-quay.182513b3',name:'Harbor'},character:{id:'hero',name:'Kip'},party:[],known:{actors:[]},world:{actors:[{id:'vera',name:'Vera Moss',aliases:['Sunfish']},{id:'veran',name:'Vera Hill'}]}};
 store.create(state);
 function say(key,input,assistant,operations=null){
  const expectedRevision=state.revision;
  store.beginRequest(state.id,{requestId:key,expectedRevision,input,command:{kind:'chat',conversationVersion:1}});
  if(operations)state.revision++;
  store.commit(state.id,{requestId:key,expectedRevision,state,changed:!!operations,assistant,evidence:operations?{operations}:{}});
 }
 return {dir,store,state,say};
}

const labeled=[
 ['debt','I promised the boatman to deliver his amber seal.','What am I meant to give the ferryman?'],
 ['loom','Vera Moss lent the blue scarf to Olan.','Who borrowed the azure muffler from Sunfish?'],
 ['clue','The metalworker witnessed a theft of a letter.','Was a message stolen near the smith?'],
 ['favor','I owe the apothecary a favor for the poultice.','What debt do I have to the physician?'],
 ['location','The tavern by the ford closed.','Is the inn at the crossing shut?'],
 ['ruling','Correction approved for the standing lantern ruling.','Was the lantern override corrected?']
];
test('six labeled paraphrases after a long gap, top-one recall and precision, exact originals and cold rebuild', t=>{
 const {dir,state,store,say}=memory(t);
 for (const [key,input] of labeled)say(key,input,'Reference acknowledged.');
 for (let i=0;i<110;i++)say('gap'+i,'Quiet weather '+i,'The rain continues.');
 const actual=labeled.map(([, ,query])=>recall(store,state,query,{limit:1}).results[0]);
 assert.deepEqual(actual.map(r=>r.requestId),labeled.map(r=>r[0]));
 for(const [i,row] of actual.entries()){assert.equal(row.text,labeled[i][1]);assert.equal(row.certainty,'reference-only');assert.ok(row.sourceReference.sha256);}
 const r=recall(store,state,'Vera');
 assert.deepEqual(r.candidates.sort(),['vera','veran']);
 clearMemoryIndex(store);
 const second=new CampaignStore(dir);
 try{assert.deepEqual(recall(second,state,'Vera'),r);}finally{second.close();}
 const other={...state,id:'other'};store.create(other);
 assert.equal(recall(store,other,'Vera Moss owes a scarf').total,0);
});
test('private hearing receipts are holder-specific, tied to the accepted event, and ordered by latest correction',t=>{
 const {store,state,say}=memory(t);
 for (const [n,audience] of [['first','vera'],['second','veran']])
  say(n,'I wait.','No audible words.',[{id:n,kind:'dialogue',privateToDM:true,result:{speakerId:'speaker',audienceIds:[audience],statement:'The salt price is '+n}}]);
 const older=recall(store,state,'salt',{actorId:'vera'});
 assert.equal(older.total,1);assert.equal(older.results[0].visibility,'dm-only');
 assert.equal(older.results[0].certainty,'reported');assert.equal(older.results[0].at.minute,30);
 assert.ok(older.results[0].sourceReference.eventHash);
 assert.equal(recall(store,state,'salt').results[0].requestId,'second');
 assert.equal(recall(store,state,'salt',{actorId:'stranger'}).total,0);
});
test('diagnostics retain counts, duration and usage, dropping personal data, secrets and raw tool arguments',t=>{
 const {store,state}=memory(t);
 const requestId='private-request';
 store.beginRequest(state.id,{requestId,expectedRevision:0,input:'Private conversation',command:{kind:'chat',conversationVersion:1}});
 for(const [op,value] of [['configuration',{model:'gpt-6.2-sol',reasoningEffort:'high'}],['round:0',{text:'PRIVATE narration',metrics:{ms:14,inputTokens:700,secret:'PRIVATE'}}]])
  store.receipt(state.id,requestId,'provider:open-dm:'+op,{},()=>value);
 store.receipt(state.id,requestId,'tool:open-dm:0:a',{arguments:'PRIVATE'},()=>({failed:true,result:{code:'HIDDEN_POWER',message:'PRIVATE'}}));
 const report=redactedDiagnostics(store,state.id,'0.6');
 assert.doesNotMatch(JSON.stringify(report),/private|hidden_power|secret/i);
 assert.equal(report.turns[0].modelCalls[0].inputTokens,700);assert.equal(report.turns[0].effort,'high');
 assert.deepEqual(report.turns[0].errors,['other']);assert.equal(report.turns[0].gameplayEvent,false);
});
test('scoping omits import-only functions, preserves ordinary tools and does not use player intent',()=>{
 const tools=['roll_dice','campaign_source_read','apply_source_domains','record_fiction','local_research'].map(name=>({name}));
 assert.deepEqual(selectTools(tools,{}).map(t=>t.name),['roll_dice','record_fiction','local_research']);
 assert.deepEqual(selectTools(tools,{sourceImport:{}}),tools);
});
test('2014 licensed reference resolves stat blocks and conditions, provides exact pin and rejects unverified keys',()=>{
 const found=lookup2014({query:'Giant Spider'});
 assert.equal(found.key,'monsters/giant-spider');assert.equal(JSON.parse(found.text).hit_points,26);
 assert.ok(found.sourceReferences[0].path.includes('/2014/'));
 assert.equal(lookup2014({query:'restrained'}).key,'conditions/restrained');
 assert.ok(lookup2014({query:'Shield',key:'spells/shield'}).text);
 assert.equal(lookup2014({query:'unverified fiendxyz'}).matches.length,0);
 assert.throws(()=>lookup2014({query:'x',key:'../../test'}));
});
test('location aliases find the same city hierarchy, scoped preparation only, with no new discovery',async t=>{
 const {dir,state}=memory(t), before=structuredClone(state);
 const snap=await new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('offline');}}).open();
 const a=await sceneLeads(snap,state),b=await sceneLeads(snap,state,'city.orsaven.district.north-quay');
 assert.deepEqual(a.hierarchy,b.hierarchy);assert.equal(b.atCurrentPlace,true);
 assert.ok(a.leads.some(e=>e.path.endsWith('city-v1/orsaven.md')));
 assert.ok(a.sourceReferences[0].gitBlob);
 assert.equal((await sceneLeads(snap,state,'Allhaven')).atCurrentPlace,false);assert.deepEqual(state,before);
});
test('local arithmetic rejects code, divide by zero and overflow',async()=>{
 const calc=(operation,values)=>research(null,null,'calculate',{operation,values});
 assert.equal((await calc('multiply',[5,3,7])).result,105);
 await assert.rejects(calc('divide',[9,0]));await assert.rejects(calc('eval',[1]));
 await assert.rejects(calc('multiply',[1e10,1e10]));
});
test('approved portrait stays local, skips external lookup and cannot represent a different person',async t=>{
 const {store,state}=memory(t),id=state.id;
 const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const img=portraitAsset(state,'hero',data,'image/png');
 assert.throws(()=>portraitAsset(state,'stranger',data,'image/png'));
 store.putMedia(id,img);
 const ctx={state,id,visualSnapshot:{search:()=>[]},evidence:{sources:[],outcomes:[]}};
 let network=false;const service={store,referenceImages:{search:async()=>{network=true;return {results:[]};}}};
 await executeVisualTool(service,ctx,'search_visuals',{query:'Kip',kind:'person'});
 assert.equal(network,false);
 const args={assetId:img.asset.id,caption:'Kip',subjects:[{kind:'person',id:'hero',label:'Kip'}]};
 await executeVisualTool(service,ctx,'show_visual',args);
 const [visible]=publicVisualAttachments(ctx.evidence);
 assert.equal(visible.localPortrait,true);assert.equal(visible.sourceUrl,undefined);
 await assert.rejects(executeVisualTool(service,ctx,'show_visual',{...args,subjects:[{kind:'reference',id:args.assetId,label:'Kip'}]}));
 assert.equal(store.events(id).length,0);
});
test('V5 differential corpus for attack, cover, check, movement, recovery, revival and invalid input',()=>{
 const code=readFileSync(new URL('../../engine/mechanics.js',import.meta.url),'utf8');
 const rules={edition:'2014',characters:{},parameters:{rest:HOME_BREW_RULESET.modules['weighted-resting'].settings.rest,revival:HOME_BREW_RULESET.modules.revival.settings.revival}};
 const v5=runInNewContext(code,{})(rules),clone=x=>JSON.parse(JSON.stringify(x));
 for(const face of [1,10,19,20])for(const mode of ['normal','advantage','disadvantage'])for(const cover of [0,2,5]){
   const x={faces:mode==='normal'?[face]:[face,8],mode,ac:14,cover,modifier:5,dc:14};
   assert.deepEqual(attack(x),clone(v5.attack(x)));assert.deepEqual(check(x),clone(v5.check(x)));
 }
 for(const difficult of [true,false])for(const crawl of [true,false]){
   const x={feet:5,difficult,crawl};assert.equal(movementCost(x),v5.movementCost(x));
 }
 for(const fn of [attack,v5.attack])assert.throws(()=>fn({faces:[21],ac:15,modifier:5}));
 for(const face of [1,9,10,11,20]){
  const d=revivalOutcome({selection:{revival:true},eligible:true,die:face,dc:10});
  const v=v5.revival({personal_dc:10,face});
  assert.deepEqual([d.success,d.nextDC,d.requiresWish],[v.success,v.next_dc,v.wish_required]);
 }
 for(const units of [0,3,4,5])for(const context of ['secure','wilderness']){
   const d=advanceRestProgress({selection:{restRecovery:true},progress:{units},context,overnightId:'night',durationMinutes:480,qualifyingOvernight:true});
   const v=v5.restUnits({progress:units,setting:context==='secure'?'secure_town':context,completed_overnight:true});
   assert.deepEqual([d.progress.units,d.completedLongRest,d.unitsEarned],[v.progress,v.complete,v.earned]);
 }
});

test('diagnostics distinguish completed combat cycles, model calls and actual elapsed minutes across midnight',t=>{
 const {store,state,say}=memory(t);
 say('talk','Hello','Hello back',[]);
 state.clock.minute=1438;
 say('work','Spend the day working','It is late',[]);
 state.clock={day:2,minute:11};
 say('walk','Walk to the pier','The tide turns',[]);
 state.world.combatRounds=1;
 say('battle','Finish my turn','A combat cycle ends',[]);
 say('ooc','OOC, why?','Explanation');
 const report=redactedDiagnostics(store,state.id,'0.6.2');
 assert.deepEqual(report.turns.map(r=>[r.fictionalMinutes,r.completedCombatRounds]),[[0,0],[0,1],[13,0],[1408,0],[0,0]]);
 assert.ok(report.turns.every(r=>r.modelCalls.length===0));
});

test('terse prose still retrieves exact local payments and packing evidence through names and aliases, never as overheard speech',t=>{
 const {store,state,say}=memory(t);
 state.character.inventory=[{id:'st-402',name:'Salt crystal'}];
 say('transfer','Do it.','Settled.',[{id:'money',kind:'mechanical-resolution',result:{effects:[
   {kind:'currency',fromId:'hero',toId:'vera',amountCp:204,privateDescription:'hidden invoice'},
   {kind:'storage',actorId:'hero',itemId:'st-402',containerId:'backpack'}
 ]}}]);
 say('proposal','Maybe.','Perhaps.',[{id:'no',kind:'sale',preparationOnly:true,result:{kind:'sale',buyerId:'vera',priceCp:908}}]);
 const ledger=recall(store,state,'What did I pay Sunfish in copper?').results;
 assert.equal(ledger[0].sourceReference.effectIndex,0);assert.equal(ledger[0].sourceReference.operationId,'money');
 assert.match(ledger[0].text,/204 copper/);assert.doesNotMatch(JSON.stringify(ledger),/hidden invoice|908/);
 assert.equal(recall(store,state,'Where is my salt crystal?').results[0].sourceReference.effectIndex,1);
 assert.deepEqual(recall(store,state,'payment',{actorId:'vera'}).results,[]);
});
