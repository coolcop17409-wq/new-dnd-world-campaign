import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {saveMapNote} from '../src/map-notes.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {makeExercise,decline,refusal} from './fixtures/recovery.mjs';
import {fixtureAuthority,fixtureTools,fixtureMessage,fixtureCall,assertFixtureResults} from '../scripts/open-dm-fixture-helpers.mjs';
import {replyParts} from '../src/renderer/reply-tables.ts';
import {encounterBoard} from '../src/renderer/map-routing.ts';

async function fixture(t,battle=false){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-recovery-'));
 const provider={calls:0,async respond(options){
   this.calls++;
   const auth=fixtureAuthority(options,input=>input===decline);if(auth)return auth;
   if(!options.input.some(r=>r.type==='function_call_output'))return fixtureTools([
    fixtureCall('record_fiction',{operationId:'decline',basis:'The player explicitly declines the red barge offer.',eventJson:JSON.stringify(refusal),sourceRefs:[]}),
    fixtureCall('finish_turn',{changed:true,pendingDecision:'Where next?'})]);
   assertFixtureResults(options.input);return fixtureMessage('The warden accepts your refusal. Where next?');
 }};
 const game=new GameService({store:new CampaignStore(dir),content:loadBundledContent(),conversationMode:'open',model:'fixture',provider,
   worldRepository:new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline');}})});
 t.after(()=>{game.store.close();rmSync(dir,{recursive:true,force:true});});
 const id=await makeExercise(game,battle);
 const reopen=(readOnly=false)=>{game.store.close();game.store=new CampaignStore(dir,{readOnly});};
 const send=()=>game.submit({campaignId:id,expectedRevision:1,input:decline,requestId:'decline-once'});
 return {game,id,dir,send,reopen,provider};
}
for(const mode of ['read-only','query-only'])test('A20 '+mode+' first write preserves offer and retry accepts exactly one refusal',async t=>{
 const {game,id,dir,send,reopen,provider}=await fixture(t);
 const before=game.store._exportPayload(id);
 game.store.backupDatabase(join(dir,'verified.sqlite'));
 if(mode==='read-only')reopen(true);else game.store.db.exec('PRAGMA query_only=ON');
 await assert.rejects(send(),e=>['STORAGE_UNAVAILABLE','STORE_FAILURE'].includes(e.code));
 assert.equal(provider.calls,0);assert.deepEqual(game.store.pending(id),[]);
 assert.deepEqual(game.store._exportPayload(id),before);
 reopen();assert.equal(game.store.load(id).known.quests.find(q=>q.id==='escort').status,'offered');
 await send();const calls=provider.calls;await send();assert.equal(provider.calls,calls);
 reopen();assert.equal(game.store.load(id).known.quests.find(q=>q.id==='escort').status,'declined');
 assert.equal(game.store.events(id).length,2);
 assert.deepEqual(game.store.history(id).filter(r=>r.requestId==='decline-once').map(r=>r.role),['user','assistant']);
 assert.equal(game.store.pending(id).length,0);
});
test('A18 no model, disconnected and retired model stay editable without receipts or a lock',async t=>{
 const {game,id,provider,send,reopen}=await fixture(t);
 const before=game.store._exportPayload(id);game.model=null;
 await assert.rejects(send(),{code:'MODEL_REQUIRED'});
 game.model='configured';provider.auth={status:()=>({connected:false,planEnabled:false})};
 await assert.rejects(send(),{code:'CONNECTION_REQUIRED'});
 delete provider.auth;game.modelAvailable=false;await assert.rejects(send(),{code:'MODEL_REQUIRED'});
 assert.equal(provider.calls,0);assert.deepEqual(game.store._exportPayload(id),before);
 game.store.saveNote(id,{id:'note',title:'Private',body:'Read the map',tags:[],expectedRevision:0});
 reopen();assert.equal(game.store.notes(id).length,1);assert.equal(game.view(id).pending.length,0);
 game.modelAvailable=true;await send();assert.equal(game.store.load(id).revision,2);
});
test('A18 old setup-only failure can be edited but a roll or unresolved intent prevents withdrawal',async t=>{
 const {game,id,reopen}=await fixture(t);
 for(const requestId of ['setup','rolled']){
   const s=game.store;
   s.beginRequest(id,{requestId,expectedRevision:1,input:decline,command:{kind:'chat',conversationVersion:1}});
   s.receipt(id,requestId,'presentation:profile',{kind:'local-presentation-profile',version:1},()=>({version:1}));
   s.receipt(id,requestId,'dm:capabilities',{version:1},()=>({version:1}));
   if(requestId==='rolled')s.receipt(id,requestId,'dice:1',{sides:20},()=>({executed:true}));
   s.failRequest(id,requestId,{code:'MODEL_REQUIRED'});
   reopen();
   const next=game.store;
   if(requestId==='setup')next.abandonRequest(id,requestId);
   else assert.throws(()=>next.abandonRequest(id,requestId),{code:'RECOVERY_REQUIRED'});
 }
});
test('A13 and A15 budget, C3/D3 and private map notes survive reopen without changing accepted state',async t=>{
 const {game,id,reopen}=await fixture(t,true);
 const before=game.store.load(id),mapId=before.scene.mapId;
 const wind=()=>game.view(id).actions.find(a=>a.id==='second-wind');
 assert.equal(wind().status,'Unavailable');assert.match(wind().reason,/bonus action/);
 assert.throws(()=>game.checkBudget(before,'bonus'),/No bonus/);
 const map=game.view(id).scene.map;
 const positions=()=>encounterBoard(map,game.view(id).scene.markers).pieces.map(p=>p.cell).sort();
 assert.deepEqual(positions(),['C3','D3']);
 const note={mapId,x:.25,y:.25,text:'Possible route'};
 game.store.savePreferences(id,{sceneMap:{mapId,zoom:1.4,grid:true}});
 saveMapNote(game.store,id,note);reopen();
 assert.deepEqual(game.view(id).preferences.battleNotes,[note]);
 assert.deepEqual(positions(),['C3','D3']);assert.equal(wind().status,'Unavailable');
 assert.throws(()=>saveMapNote(game.store,id,{...note,mapId:'other'}));
 saveMapNote(game.store,id,{...note,remove:true});reopen();
 assert.deepEqual(game.view(id).preferences.battleNotes,[]);assert.equal(game.view(id).preferences.sceneMap.zoom,1.4);
 assert.deepEqual(game.store.load(id),before);
 const next=structuredClone(before);
 do{game.nextTurn(next,{state:next,evidence:{rolls:[],outcomes:[]}});}while(next.combat.order[next.combat.index].id!==next.character.id);
 assert.equal(game.actions(next).find(a=>a.id==='second-wind').status,'Available');
});
test('saved Markdown tables render without separators and retain game links and narrative',()=>{
 const text='Harbor\n| Item | Price |\n|:---|---:|\n| [[parcel|Parcel]] | 4 gp |\nWhere next?';
 assert.deepEqual(replyParts(text),['Harbor',{headers:['Item','Price'],body:[['[[parcel|Parcel]]','4 gp']]},'Where next?']);
 assert.deepEqual(replyParts('[[hero|Look]]'),['[[hero|Look]]']);
});
