import test from 'node:test';
import {installVisualCoverageFixture} from '../scripts/visual-ui-coverage-fixture.mjs';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {VisualRepository} from '../src/visual-repository.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {projectAtlasImages,projectVisualRows,mediaResponse,safeVisualSource} from '../src/visual-projection.mjs';

const call=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
const response=(calls=[],text='')=>({id:randomUUID(),text,toolCalls:calls,output:[...calls.map(c=>({type:'function_call',call_id:c.id,name:c.name,namespace:'game',arguments:JSON.stringify(c.arguments)})),...(text?[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]:[])]});
function fixture(t,enhanced=true){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'visual-integrated-'))),store=new CampaignStore(join(dir,'saves')),content=loadBundledContent();
 const rounds=[],requests=[],offline=async()=>{throw new Error('Offline isolated fixture');};
 const provider={async respond(request){requests.push(request);if(request.tools?.[0]?.name==='review_player_authority'&&request.tools.length===1)return response([call('review_player_authority',{decision:'authorized',playerQuote:JSON.parse(request.input[0].content).currentPlayerMessage,previousQuestionQuote:null,finding:'The fixture explicitly requests the owned feature.',clarification:null})]);const next=rounds.shift();assert.ok(next,'Missing synthetic response');if(next instanceof Error)throw next;return typeof next==='function'?next(request):next;}};
 const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:offline});
 const visualRepository=new VisualRepository({cacheDir:join(dir,'visual'),fetchImpl:offline});
 const projectGuidance=new ProjectGuidance({cacheDir:join(dir,'guidance'),fetchImpl:offline});
 const game=new GameService({store,content,provider,worldRepository,model:'synthetic-visual',conversationMode:'open',...(enhanced?{visualRepository,projectGuidance}:{})});
 const id=game.createCampaign({name:'Synthetic visual integration',characterName:'Ari',starterId:'fighter',delegateDice:true}).id;
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 return {dir,store,game,id,rounds,requests,visualRepository,projectGuidance};
}
const submit=(f,input,requestId=randomUUID())=>f.game.submit({campaignId:f.id,expectedRevision:f.store.load(f.id).revision,input,requestId});

test('old pending 0.4 turn keeps its exact tools and dice when image capabilities are installed',async t=>{
 const f=fixture(t,false),requestId='old-pending';
 f.rounds.push(response([call('resolve_action',{operationId:'second-wind-once',commandJson:JSON.stringify({kind:'action',actionId:'second-wind'}),dc:null,basis:'The player explicitly uses Second Wind.'}),call('finish_turn',{changed:true,pendingDecision:'What do you do next?'})]),new Error('Fixture transport interrupted'));
 await assert.rejects(submit(f,'I use Second Wind.',requestId),/interrupted/);
 const rolls=f.store.receipts(f.id,requestId).filter(row=>row.operationId.startsWith('dice:'));
 assert.equal(rolls.length,1);
 f.game.visualRepository={snapshot(){throw new Error('Old turn must not select new visuals');}};
 f.game.projectGuidance={snapshot(){throw new Error('Old turn must not change guidance');}};
 f.rounds.push(response([],'You catch your breath.'));
 await f.game.retry({campaignId:f.id,requestId});
 assert.deepEqual(f.store.receipts(f.id,requestId).filter(row=>row.operationId.startsWith('dice:')),rolls);
 assert.equal(f.store.load(f.id).character.resources.find(row=>row.id==='secondWind').current,0);
 assert.equal(f.store.events(f.id).length,1);
 assert.ok(!f.store.receipts(f.id,requestId).some(row=>row.operationId==='presentation:profile'));
 assert.ok(f.requests.every(row=>!row.tools.some(tool=>tool.name==='show_visual')));
});

test('a verified chat image survives interrupted reply, portable restore and offline retry without an event',async t=>{
 const f=fixture(t),before=f.store.load(f.id),requestId='image-retry';
 f.rounds.push(request=>{assert.ok(request.instructions.includes('player character'));assert.ok(request.tools.some(tool=>tool.name==='project_guidance_read'));return response([call('show_visual',{assetId:'atlas:city:orsaven',subjects:[{kind:'reference',id:'atlas:city:orsaven',label:'Orsaven'}],caption:'Orsaven city map — a reference.'})]);},new Error('Interrupted after verified image'));
 await assert.rejects(submit(f,'OOC: Show the approved Orsaven city map.',requestId),/Interrupted/);
 assert.deepEqual(f.store.load(f.id),before);
 assert.equal(f.store.listMedia(f.id).length,1);
 const backup=join(f.dir,'portable.sdndsave');f.store.exportCampaign(f.id,backup);
 const restored=f.store.importCampaign(backup,{validateState:state=>f.game.validateImport(state)});f.id=restored.id||restored.state?.id||restored.campaignId;
 f.rounds.push(response([],'Here is the approved Orsaven map. No travel or discovery has occurred.'));
 await f.game.retry({campaignId:f.id,requestId});
 const view=projectAtlasImages(f.store,f.id,f.game.view(f.id),await f.visualRepository.snapshot());
 assert.equal(view.revision,0);assert.equal(f.store.events(f.id).length,0);
 const image=view.transcript.at(-1).visuals[0];assert.match(image.url,/^sdnd:\/\/app\/media\/[a-f0-9]{64}$/);
 const served=mediaResponse(f.store,f.id,new Request(image.url));assert.equal(served.status,200);assert.equal(served.headers.get('content-type'),'image/png');
 assert.equal((await served.arrayBuffer()).byteLength,f.store.getMedia(f.id,image.sha256).data.length);
 const searched=projectVisualRows(f.store,f.id,f.store.searchTranscript(f.id,'approved Orsaven'));
 assert.equal(searched.at(-1).visuals[0].sha256,image.sha256);
 assert.equal(f.store.receipts(f.id,requestId).filter(row=>row.operationId==='visual:pin').length,1);
});

test('atlas projection cannot add unknown cities, private state or wrong-coordinate pins',async t=>{
 const f=fixture(t),snapshot=await f.visualRepository.snapshot(),before=f.store.load(f.id);
 const map=await snapshot.load('atlas:city:orsaven');f.store.putMedia(f.id,map);
 assert.equal(projectAtlasImages(f.store,f.id,f.game.view(f.id),snapshot).atlas.maps[0].assetId,'atlas:city:orsaven');
 const original=f.game.view(f.id);original.known.locations=original.known.locations.filter(row=>row.name==='Orsaven'||row.id===original.scene.id);
 const view=projectAtlasImages(f.store,f.id,original,snapshot),maps=view.atlas.maps.filter(row=>row.referenceOnly);
 assert.deepEqual(maps.map(row=>row.assetId).sort(),['atlas:city:orsaven','atlas:world']);
 assert.ok(!maps.some(row=>row.assetId==='atlas:city:allhaven'));
 assert.ok(maps.every(row=>!row.areas&&!row.labels&&!row.markers));
 assert.deepEqual(f.store.load(f.id),before);
 const second=f.game.createCampaign({name:'Separate campaign',characterName:'Bryn',starterId:'fighter'}).id;
 const url=view.atlas.maps.find(row=>row.assetId==='atlas:city:orsaven').asset;
 assert.equal(mediaResponse(f.store,second,new Request(url)).status,404);
 assert.equal(mediaResponse(f.store,f.id,new Request(url+'?file=private')).status,404);
 assert.equal(mediaResponse(f.store,f.id,new Request(url,{method:'POST'})).status,404);
 assert.equal(safeVisualSource({sourceUrl:'https://github.com.evil.example/source'}),null);
 assert.equal(safeVisualSource({sourceUrl:'file:///private'}),null);
 assert.ok(safeVisualSource(map.asset)?.startsWith('https://github.com/'));
});

test('a first visual observation retains its public description until the NPC actually discloses a name',async t=>{
 const f=fixture(t),state=f.store.load(f.id),ctx={state,content:f.game.contentFor(state),intentEnabled:true,visualSnapshot:await f.visualRepository.snapshot()};
 const originalScene=structuredClone(state.scene),actor=state.world.actors.find(row=>row.id==='nessa-reed'),beforeActor=structuredClone(actor);
 state.scene.locationId=actor.locationId;
 assert.throws(()=>f.game.reveal(ctx,{kind:'actor',id:actor.id,publicReference:null,basis:'I can see a woman here, but she has not introduced herself.'}),{code:'INVALID_ACTION'});
 assert.equal(state.known.actors.some(row=>row.id===actor.id),false);
 assert.deepEqual(actor,beforeActor,'Rejected name disclosure changes no actor state.');
 state.scene=originalScene;
 f.game.reveal(ctx,{kind:'actor',id:'nessa-reed',publicReference:'Woman pinning a charcoal likeness',basis:'She is visibly posting the likeness outside the adjoining workshop.'});
 assert.equal(state.known.actors.find(actor=>actor.id==='nessa-reed').name,'Woman pinning a charcoal likeness');
 f.game.reveal(ctx,{kind:'actor',id:'nessa-reed',publicReference:'Nessa Reed',basis:'The NPC explicitly introduces herself by this name during the conversation.'});
 assert.equal(state.known.actors.find(actor=>actor.id==='nessa-reed').name,'Nessa Reed');
 assert.equal(f.store.load(f.id).known.actors.some(actor=>actor.id==='nessa-reed'),false,'A test observation cannot write an accepted campaign event.');
});

test('prose-only introductions are checked and missing art cannot hold an otherwise valid reply hostage',async t=>{
 const f=fixture(t),requestId='visual-fallback';
 const text='A messenger holds up a brass key.';
 f.rounds.push(response([],text),request=>{
   assert.match(request.input.at(-1).content,/VISUAL_REVIEW_REQUIRED/);
   assert.match(request.input.at(-1).content,/brass key/);
   return response([],text);
 },response([],text));
 await submit(f,'I take a moment to look around.',requestId);
 const view=projectAtlasImages(f.store,f.id,f.game.view(f.id),await f.visualRepository.snapshot());
 assert.equal(view.transcript.at(-1).content,text);
 assert.ok(view.transcript.at(-1).visualNotices.some(n=>n.subjects.some(s=>s.label==='brass key')));
 assert.equal(f.store.pending(f.id).length,0);
 assert.equal(f.store.events(f.id).length,0);
 assert.equal(f.store.load(f.id).character.inventory.some(i=>i.name==='brass key'),false);
 assert.equal(f.rounds.length,0);
});

test('the desktop fixture repairs missing artwork without repeating the draft or inventing a turn',async t=>{
 const f=fixture(t);
 const text='A merchant shows a lantern.';
 f.game.referenceImages={search:async()=>({results:[]})};
 class UIProvider {
  respond(){assert.fail('The UI fixture missed a visual correction request.');}
 }
 installVisualCoverageFixture(UIProvider);
 const provider=new UIProvider();
 f.rounds.push(response([],text),request=>provider.respond(request));
 await submit(f,'I look around the quay.');
 const {redactedDiagnostics}=await import('../src/turn-diagnostics.mjs');
 const [turn]=redactedDiagnostics(f.store,f.id,'test').turns;
 assert.deepEqual(turn.errors,[]);
 assert.equal(turn.visuals.attached,1);
 assert.equal(turn.visuals.corrections,1);
 assert.equal(turn.visuals.searches.length,2);
 assert.equal(turn.visuals.unavailable,1);
 assert.equal(turn.modelCalls.length,2,'One narration and one presentation repair');
 const saved=projectVisualRows(f.store,f.id,f.store.history(f.id)).at(-1);
 assert.equal(saved.content,text);
 const subjects=saved.visualNotices.flatMap(row=>row.subjects.map(s=>s.label));
 assert.ok(subjects.includes('merchant')&&subjects.includes('lantern'));
 assert.equal(f.store.events(f.id).length,0);
});

test('retry reconstructs the same narrative-only visual identities, with no repeated search or event',async t=>{
 const f=fixture(t),requestId='visual-resume';
 const text='A bell rings. A merchant shows a lantern.';
 // A successful visual repair no longer needs a second narration request.
 // Interrupt after the actual presentation receipt, before the turn commits.
 const receipt=f.store.receipt.bind(f.store);
 let interrupted=false;
 f.store.receipt=(...args)=>{
   const saved=receipt(...args);
   if(!interrupted&&args[1]===requestId&&args[3]?.name==='visual_unavailable'){
     interrupted=true;
     throw Error('interrupted after presentation');
   }
   return saved;
 };
 let searches=0;
 f.game.referenceImages={search:async()=>{searches++;return {results:[]};}};
 f.rounds.push(response([],text),response([call('search_visuals',{kind:'scene',query:'street with merchant and lantern'})]),request=>{
   const result=JSON.parse(request.input.at(-1).output);
   assert.ok(result.requiredSubjects.some(s=>s.label==='lantern'));
   return response([call('visual_unavailable',{subjects:result.requiredSubjects,reason:'The fixture has no matching images.'})]);
 });
 await assert.rejects(submit(f,'I glance down the road.',requestId),/interrupted/);
 const before=f.store.receipts(f.id,requestId);
 assert.ok(before.some(r=>r.spec.name==='visual_unavailable'));
 assert.equal(f.store.history(f.id).length,0);
 await f.game.retry({campaignId:f.id,requestId});
 await f.game.retry({campaignId:f.id,requestId});
 const after=f.store.receipts(f.id,requestId);
 for(const prior of before)assert.deepEqual(after.find(r=>r.operationId===prior.operationId),prior);
 assert.equal(searches,1);
 assert.equal(f.requests.length,3);
 assert.equal(f.store.events(f.id).length,0);
 assert.equal(f.store.history(f.id).at(-1).content,text);
});

test('the local DM diagnostic records search failures and alternate collection attempts without disclosing the query',async t=>{
 const f=fixture(t);
 f.game.referenceImages={search:async()=>({results:[],collections:{'wikimedia-commons':'empty','cleveland-art':'unavailable'}})};
 f.rounds.push(response([call('search_visuals',{kind:'scene',query:'unusual abandoned kiln yard'})]),req=>{
  const r=JSON.parse(req.input.findLast(x=>x.type==='function_call_output').output);
  return response([call('visual_unavailable',{subjects:r.requiredSubjects,reason:'No matching artwork.'})]);
 },response([],'The gulls cry.'));
 await submit(f,'I wait here.');
 const {redactedDiagnostics}=await import('../src/turn-diagnostics.mjs');
 const report=redactedDiagnostics(f.store,f.id,'test');
 const [search]=report.turns[0].visuals.searches;
 assert.equal(search.attempts.length,2);assert.equal(search.attempts[0].commons,'empty');
 assert.equal(search.attempts[0].museum,'unavailable');assert.equal(search.web.status,'disabled');
 assert.doesNotMatch(JSON.stringify(report),/unusual|kiln|gulls|I wait here/);
});

test('undisclosed city diagrams and atlas bytes remain unavailable even when an old save pins the map ID',async t=>{
 const f=fixture(t),state=f.store.load(f.id),snapshot=await f.visualRepository.snapshot();
 const map=await snapshot.load('atlas:city:orsaven');
 const before=f.game.view(f.id);
 assert.ok(before.atlas.maps.some(m=>m.id==='atlas-orsaven'));
 state.id=randomUUID();
 state.known.locations=[{id:state.scene.id,name:'North Quay',kind:'district',mapId:'atlas-orsaven'}];
 state.scene.mapId='atlas-orsaven';
 f.store.create(state);
 f.store.putMedia(state.id,map);
 const current=f.game.view(state.id);
 assert.equal(current.scene.map,null);
 assert.equal(current.scene.mapId,null);
 assert.equal(current.known.locations[0].mapId,undefined);
 assert.equal(current.atlas.locations[0].mapId,undefined);
 assert.equal(current.atlas.maps.some(m=>m.id==='atlas-orsaven'),false);
 const page=projectAtlasImages(f.store,state.id,current,snapshot);
 assert.equal(page.atlas.maps.some(m=>m.assetId===map.asset.id),false);
 assert.ok(page.atlas.maps.some(m=>m.assetId==='atlas:world'));
 const request=new Request('sdnd://app/media/'+map.asset.sha256);
 assert.equal(mediaResponse(f.store,state.id,request).status,404);
 assert.equal(safeVisualSource(map.asset,f.store,state.id),null);
 assert.equal(f.store.events(state.id).length,0);
 assert.equal(f.store.load(state.id).scene.mapId,'atlas-orsaven');
});
