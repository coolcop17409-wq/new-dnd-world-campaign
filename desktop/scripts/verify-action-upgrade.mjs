import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CampaignStore, json } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

// Uses the actual shipped 0.3 source, an isolated synthetic campaign and a
// synthetic provider. Never touches an installed app's data or a real account.
// Historical history is intentionally not required in shallow CI checkouts.
const OLD_COMMIT=process.argv[2]||'a1f6921ad859aab6f102538d77eb98244c31ec91';
const EXPECTED_TREE='b229c158dd75aac5e07549d4d1bb153c37530734';
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const repo=resolve(desktop,'..');
assert.match(OLD_COMMIT,/^[a-f0-9]{40}$/);
assert.equal(execFileSync('git',['rev-parse',`${OLD_COMMIT}^{tree}`],{cwd:repo,encoding:'utf8'}).trim(),EXPECTED_TREE);
const dir=mkdtempSync(join(tmpdir(),'sdnd-action-upgrade-')),stores=[];
const hash=value=>createHash('sha256').update(json(value)).digest('hex');
const dialogue='Approach the woman and ask if there is anything to do';
const actorId='nessa-reed',destination='atlas.north-quay-glazier.a8e604f7';
const tool=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
const response=(calls=[],text='Synthetic upgrade fixture.')=>({id:randomUUID(),text,toolCalls:calls,output:calls.length?calls.map(c=>({type:'function_call',namespace:'game',name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
const action=(actionId,fields={})=>({operationId:'player-approach',actionId,targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'The synthetic player explicitly asks to approach the observed woman.',...fields});
const finish=(changed,pendingDecision)=>tool('finish_turn',{changed,pendingDecision});
function provider(rounds,{narration='Synthetic upgrade fixture.',extract=false}={}) {
 return {async respond(request){
  if(request.tools?.some(t=>t.name==='extract_intent')){
   assert.equal(extract,true,'No old-version intent extraction expected.');
   return response([tool('extract_intent',{disposition:'action',action:'approach-talk',bindings:[{field:'verb',start:0,end:8,text:'Approach'},{field:'target',start:9,end:18,text:'the woman'}]})]);
  }
  if(request.instructions.includes('You are the narrator'))return response([],narration);
  const next=rounds.shift();assert.ok(next,'Unexpected provider round.');return next;
 }};
}
try {
 const extracted=join(dir,'source-0.3');mkdirSync(extracted);
 const archive=execFileSync('git',['archive','--format=tar',OLD_COMMIT,'desktop/src','desktop/content','desktop/package.json'],{cwd:repo,maxBuffer:32*1024*1024});
 execFileSync('tar',['-x','--no-same-owner','-C',extracted],{input:archive});
 const oldRoot=join(extracted,'desktop');
 const [{CampaignStore:OldStore},{GameService:OldGame},{loadBundledContent:loadOld}]=await Promise.all(['store','game','content'].map(name=>import(pathToFileURL(join(oldRoot,'src',`${name}.mjs`)).href)));
 assert.equal(JSON.parse(readFileSync(join(oldRoot,'package.json'),'utf8')).version,'0.3.0-alpha.1');
 const oldStore=new OldStore(join(dir,'save'));stores.push(oldStore);
 const oldGame=new OldGame({store:oldStore,content:loadOld(),model:'synthetic-upgrade',provider:provider([
  response([finish(true,'Will you approach the woman posting a charcoal likeness, or pursue another interest?')]),response(),
  response([
   tool('reveal',{operationId:'observe-woman',kind:'actor',id:actorId,basis:'The woman posting a likeness outside the nearby workshop.'}),
   tool('perform_action',action('travel',{locationId:destination})),
   finish(false,'You could go to the glazier workshop.'),
  ]),response(),
 ])});
 const initial=oldGame.createCampaign({name:'SYNTHETIC 0.3 action failure',characterName:'Test',starterId:'fighter',delegateDice:false});
 const id=initial.id;
 oldStore.saveNote(id,{id:'original-note',title:'Original note',body:'Preserve this speculative private note.',tags:[],expectedRevision:0});
 await oldGame.submit({campaignId:id,requestId:randomUUID(),expectedRevision:0,input:'I try to find something to do'});
 const failedId=randomUUID();
 await oldGame.submit({campaignId:id,requestId:failedId,expectedRevision:1,input:dialogue});
 const oldErrors=oldStore.receipts(id,failedId).filter(r=>r.operationId.startsWith('tool:')).map(r=>r.result).filter(r=>r.ok===false);
 assert.deepEqual(oldErrors.map(r=>r.code),['INVALID_ACTION','ACTION_AUTHORITY_REQUIRED']);
 assert.equal(oldStore.request(id,failedId).command.kind,'chat');
 const oldHead=oldStore.load(id),oldEvents=oldStore.events(id),oldHistory=oldStore.history(id,100);
 assert.equal(oldHead.revision,1);assert.equal(oldHead.known.actors.length,0);
 const originalExport=join(dir,'original.sdndsave');oldStore.exportCampaign(id,originalExport);
 const originalPayload=JSON.parse(readFileSync(originalExport,'utf8')).payload;
 oldStore.close();stores.splice(stores.indexOf(oldStore),1);

 const store=new CampaignStore(join(dir,'save'));stores.push(store);
 const game=new GameService({store,content:loadBundledContent(),model:'synthetic-upgrade',provider:provider([
  response([
   tool('reveal',{operationId:'fresh-observation',kind:'actor',id:actorId,publicReference:'woman pinning a charcoal likeness',basis:'Actual visible frontage in the pinned North Quay opening, from the disclosed district and workshop.'}),
   tool('perform_action',action('approach-talk',{targetId:actorId})),
   tool('testimony',{operationId:'work-offer',speakerId:actorId,statement:'My apprentice Iven is missing. Ten gold to find him and fifteen more for his safe return.',basis:'The player has approached and asked about work; Nessa offers her prepared request and funded terms.'}),
   tool('reveal',{operationId:'offer',kind:'quest',id:'find-iven',publicReference:null,basis:'The present Nessa has actually made this offer. No acceptance.'}),
   finish(true,'Nessa has explained her offer. What do you ask or choose?'),
  ]),response(),
 ],{extract:true,narration:'Synthetic upgrade fixture: you reach the glazier and hear her offer; it remains unaccepted.'})});
 assert.deepEqual(store.load(id),oldHead);game.view(id);
 const reopenedExport=join(dir,'reopened.sdndsave');store.exportCampaign(id,reopenedExport);
 const reopenedPayload=JSON.parse(readFileSync(reopenedExport,'utf8')).payload;
 assert.deepEqual(reopenedPayload,originalPayload,'Opening the updated app must not rewrite the old campaign.');
 const requestId=randomUUID();
 const view=await game.submit({campaignId:id,requestId,expectedRevision:1,input:dialogue});
 const after=store.load(id);
 assert.equal(after.revision,2);assert.equal(after.scene.id,destination);
 assert.equal(after.clock.day*1440+after.clock.minute-(oldHead.clock.day*1440+oldHead.clock.minute),5);
 assert.equal(after.world.actors.find(a=>a.id===actorId).locationId,oldHead.world.actors.find(a=>a.id===actorId).locationId);
 assert.deepEqual(after.character,oldHead.character);assert.deepEqual(after.contentSnapshot,oldHead.contentSnapshot);
 assert.equal(after.known.quests.find(q=>q.id==='find-iven').status,'offered');
 assert.deepEqual(store.events(id).slice(0,oldEvents.length),oldEvents);
 assert.deepEqual(store.history(id,100).slice(0,oldHistory.length),oldHistory);
 assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
 assert.equal(view.turnStatus.kind,'resolved');assert.equal(view.proposals.length,0);
 await game.retry({campaignId:id,requestId});assert.deepEqual(store.load(id),after);assert.equal(store.events(id).length,oldEvents.length+1);
 const restoredStore=new CampaignStore(join(dir,'restore'));stores.push(restoredStore);
 const exportAfter=join(dir,'after.sdndsave');store.exportCampaign(id,exportAfter);
 const restoredGame=new GameService({store:restoredStore,content:loadBundledContent()});
 const restored=restoredStore.importCampaign(exportAfter,{validateState:s=>restoredGame.validateImport(s)});
 assert.deepEqual(restoredStore.load(restored.id),{...after,id:restored.id});
 console.log(JSON.stringify({passed:true,syntheticOnly:true,realAccount:false,historicalVersion:'0.3.0-alpha.1',historicalCommit:OLD_COMMIT,historicalTree:EXPECTED_TREE,currentVersion:JSON.parse(readFileSync(join(desktop,'package.json'),'utf8')).version,beforeFailureCodes:oldErrors.map(e=>e.code),checks:{actualOldWriterReproducedFailure:true,oldPayloadUnchangedOnReopen:true,continuedExistingCampaignWithoutRestart:true,originalEventsAndTranscriptExact:true,originalEmbeddedContentExact:true,plainChatApproachAndDialogue:true,actualTravelMinutes:5,npcNotRelocated:true,offerNotAccepted:true,characterResourcesAndHoldingsUnchanged:true,noDiceInvented:true,retryNoDuplicateEffect:true,portableRestoreExact:true},originalPayloadSHA256:hash(originalPayload),reopenedPayloadSHA256:hash(reopenedPayload)},null,2));
}finally{for(const store of stores)store.close();rmSync(dir,{recursive:true,force:true});}
