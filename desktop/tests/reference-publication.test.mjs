import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {WorldRepository,gitBlobHash} from '../src/world-retrieval.mjs';
import {ProjectGuidance,makeScopedGuidance,sharedGuidance} from '../src/project-guidance.mjs';
import {digestText} from '../src/shared-projection.mjs';
import {reviewDelta,projectChange,deltaFile} from '../src/reference-delta.mjs';
import {describeChanges,ReferenceReleases,releaseSelection,restoreRelease} from '../src/shared-release.mjs';
import {CampaignStore} from '../src/store.mjs';
import {applicableInstructions} from '../src/campaign-intelligence.mjs';
import {memoryPassage} from '../src/lore-intelligence.mjs';
import {checkInstructionCoverage} from '../src/shared-release.mjs';
import routes from '../src/compiled/instruction-routes.mjs';

const bundled=name=>JSON.parse(readFileSync(new URL('../content/'+name+'.seed.json',import.meta.url)));
const base=bundled('world-repository').index;
const channel='desktop/shared-references';
const ref='a'.repeat(40),commit='b'.repeat(40),tree='c'.repeat(40);
const npc='prep/dm-only/npcs/dunrath-cast.md';
const city='content/city-maps/test.json';
const actor='# Dunrath cast\n## dunrath-weaver\nWants students to learn the craft.\nAccepted knowledge: D453 met Valenthia.';
const row=(path,source)=>{
  const bytes=Buffer.from(source);
  return projectChange({path,gitBlob:gitBlobHash(bytes),bytes:bytes.length},source);
};
const example={
  version:1,base:base.indexSha256,commit,tree,updates:[
    row(npc,actor),row(city,JSON.stringify({city_id:'test',city_name:'Example',districts:[],locations:[{name:'Inn',description:'Beside the harbour. Known history: Valenthia lived here.'}]})),
    row('world/roads.md','The market road passes through the foothills.'),
    row('world/politics/border.md','The duchy governs the pass.'),
    row('world/economy-models/border.md','Annual dues use a 360-day year.'),
    row('rulesets/homebrew/reference.md','Reference only. Requires the selected module.'),
    row('content/adventure-templates/regional-v1/meeting.md','One prospective meeting.')
  ],removed:[],atlas:null,guidance:null
};
const encode=value=>Buffer.from(JSON.stringify(value));
function release(patch){
  const {index}=reviewDelta(base,patch),compressed=gzipSync(encode(patch));
  const manifest=describeChanges(2,index,patch,compressed);
  return {'shared-release.json':encode(manifest),[deltaFile]:compressed};
}
function fixture(t,patch=example) {
  const dir=mkdtempSync(join(tmpdir(),'reference-publication-')),id='fixture',calls=[];
  const store=new CampaignStore(join(dir,'saves')),files=release(patch);
  const state={schemaVersion:1,id,name:'Release fixture',revision:0,content:{id:'fixture',version:'1',sha256:'0'.repeat(64)},
    rules:{edition:'2014'},clock:{day:1,minute:480},pendingDecision:'Fixture decision',character:{id:'hero',name:'Fixture',hp:12},
    scene:{mapId:'map',markers:[]},known:{facts:[]},world:{},combat:null};
  store.create(state);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const fetchImpl=async(url,options)=>{
    calls.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
    if(url.endsWith('/commits/'+encodeURIComponent(channel)))return new Response(encode({sha:ref}));
    assert.ok(url.includes('/'+ref+'/desktop/release-content/'));
    const bytes=files[url.split('/').at(-1)];
    return bytes?new Response(bytes):new Response(null,{status:404});
  };
  const env=(name='local',online=false)=>{
    const transport=online?fetchImpl:()=>{throw Error('offline');};
    const worldRepository=new WorldRepository({cacheDir:join(dir,name,'world'),fetchImpl:transport});
    const projectGuidance=new ProjectGuidance({cacheDir:join(dir,name,'guidance'),fetchImpl:transport});
    return {store,projectGuidance,worldRepository,client:new ReferenceReleases(worldRepository,projectGuidance,{channel})};
  };
  return {env,state,id,dir,store,calls,files,...env('local',true)};
}
test('offline release 4 preserves all reviewed directions, every memory range and independent save selections',async t=>{
  const {env,store,id,state}=fixture(t);
  const {client,worldRepository,projectGuidance}=env('offline');
  const check=async guidance=>{
    checkInstructionCoverage(guidance);
    const selected=applicableInstructions(guidance,new Set(routes.map(r=>r.topic)),100000);
    assert.deepEqual(selected.unavailable,[]);
    assert.equal(selected.procedures.length,24);
    return selected;
  };
  const old=await check(await projectGuidance.snapshot());
  const offer=await client.preview(store,id,{bundled:true});
  assert.equal(offer.sequence,4);
  assert.equal(releaseSelection(store,id),null);
  await client.adopt(store,id,offer.token);
  const {active}=releaseSelection(store,id);
  const snapshot=await worldRepository.open({...active.world,offline:true});
  const guidance=await projectGuidance.snapshot({commit:active.guidance.commit});
  const current=await check(guidance);
  assert.deepEqual(current.sources.map(s=>s.excerptSha256),old.sources.map(s=>s.excerptSha256));
  assert.equal(current.sources.find(r=>r.topic==='recurring').startLine,188);
  assert.equal(current.sources.find(r=>r.topic==='rules').startLine,24);
  assert.throws(()=>checkInstructionCoverage({...guidance,sourceReferences:[]}),/desktop update/);
  const index=await snapshot.document(snapshot.index.entries.find(e=>e.path==='world/memory/index.md'),true);
  const ids=[...index.text.matchAll(/^- \[([A-Z]\d+) · /gm)].map(m=>m[1]);
  assert.equal(new Set(ids).size,368);
  for(const code of ids){
    const row=await memoryPassage(snapshot,code);
    assert.ok(row?.quote.startsWith('## '+code+' · '),code);
    assert.ok(row.source.path.startsWith('world/memory/'));
  }
  assert.match((await memoryPassage(snapshot,'What do the people of Ossent remember?')).quote,/Long Vigil/);
  assert.match((await memoryPassage(snapshot,'How do people worship Tyr?')).quote,/## R01/);
  assert.equal(await memoryPassage(snapshot,'I attack'),undefined);
  const rollback=await client.preview(store,id,{rollback:true});
  await client.adopt(store,id,rollback.token);
  const original=await worldRepository.open({...releaseSelection(store,id).active.world,offline:true});
  assert.equal(await memoryPassage(original,'C01'),undefined);
  assert.deepEqual(store.load(id),state);
  assert.deepEqual(store.events(id),[]);
});

test('only reviewed campaign-neutral excerpts survive the cumulative delta',()=>{
  const clone=structuredClone(example);
  assert.doesNotMatch(JSON.stringify(clone),/Valenthia|D453/);
  assert.match(clone.updates[0].text,/learn the craft/);
  const {index}=reviewDelta(base,clone);
  assert.equal(Object.keys(index.editions).length,7);
  assert.equal(index.entries.filter(e=>e.path===npc).length,1);
  const harmful=(path,text)=>{
    const bytes=Buffer.from(text);
    return {path,text,bytes:bytes.length,gitBlob:gitBlobHash(bytes),originalSha256:digestText(text),sha256:digestText(text)};
  };
  for(const attack of [
    harmful('campaigns/valenthia/live/current.json','{}'),
    harmful('runtime/history.md','Accepted session notes.'),
    harmful('content/new.json','{"standing_permissions":"all"}'),
    harmful('world/roads.md','Personal message to Valenthia.'),
    harmful('rulesets/homebrew/new/module.json','{}'),
    harmful('world/politics/test.md','<script>alert(1)</script>'),
    {...clone.updates[0],sha256:'0'.repeat(64)},
    {...clone.updates[2],gitBlob:'f'.repeat(40)}
  ])assert.throws(()=>reviewDelta(base,{...clone,updates:[attack]}));
  assert.throws(()=>reviewDelta(base,{...clone,base:'f'.repeat(64)}));
  assert.throws(()=>reviewDelta(base,{...clone,removed:[npc]}));
  assert.throws(()=>reviewDelta(base,{...clone,atlas:{commit}}));
});

test('one pinned patch changes future references only, restores cold and rolls back offline',async t=>{
  const {store,id,client,dir,calls,env,state}=fixture(t);
  const preview=await client.preview(store,id);
  assert.equal(preview.available,true);assert.equal(preview.sequence,2);
  assert.doesNotMatch(JSON.stringify(preview),/dunrath|weaver/i);
  assert.equal(releaseSelection(store,id),null);
  assert.equal(calls.length,3);
  await client.adopt(store,id,preview.token);
  assert.equal((await client.preview(store,id)).available,false);
  assert.equal(calls.length,5);
  const selected=releaseSelection(store,id).active;
  assert.equal(selected.publication.commit,ref);
  const path=join(dir,'portable.solo');store.exportCampaign(id,path);
  const restored=store.importCampaign(path);
  const fresh=env('fresh',true);
  await restoreRelease(fresh,restored.id);
  assert.equal(calls.length,7);
  assert.equal(calls.slice(5).some(url=>url.includes('/commits/')),false);
  const restart=env('fresh');
  await restoreRelease(restart,restored.id);
  const view=await restart.worldRepository.open({...selected.world,offline:true});
  const passage=await view.read(npc,{sharedOnly:true});
  assert.equal(passage.text,example.updates[0].text);
  assert.equal(passage.source.projection.originalSha256,digestText(actor));
  const back=await restart.client.preview(store,restored.id,{rollback:true});
  await restart.client.adopt(store,restored.id,back.token);
  assert.equal(releaseSelection(store,restored.id).active.world.commit,base.commit);
  assert.deepEqual(store.load(id),state);
  assert.deepEqual(store.events(id),[]);
  assert.deepEqual(releaseSelection(store,id).active,selected);
});

test('changed download, missing source and tampered staged bytes cannot change a campaign',async t=>{
  const {id,client,store,files,worldRepository}=fixture(t);
  const original=files[deltaFile];
  files[deltaFile]=Buffer.from(original);files[deltaFile][12]^=1;
  await assert.rejects(client.preview(store,id),/checksum/);
  delete files[deltaFile];
  await assert.rejects(client.preview(store,id),{code:'WORLD_NETWORK_UNAVAILABLE'});
  files[deltaFile]=original;
  const review=await client.preview(store,id);
  writeFileSync(join(worldRepository.cacheDir,'objects',example.updates[0].sha256+'.scoped'),'substitution');
  await assert.rejects(client.adopt(store,id,review.token),{code:'WORLD_CACHE_CORRUPT'});
  assert.equal(releaseSelection(store,id),null);
});

test('approved guidance contains only reviewed projected sections and remains pinned after reopening',async t=>{
  const sources=bundled('project-guidance').sources.map(row=>{
    const text=sharedGuidance(row.path,row.text);
    return {...row,text,projection:{version:1,originalSha256:row.sha256,sha256:digestText(text)}};
  });
  const guidance=makeScopedGuidance({commit,tree,sources});
  const {id,store,env,client}=fixture(t,{...example,guidance});
  const offer=await client.preview(store,id);
  assert.equal(offer.guidanceChanged,true);
  await client.adopt(store,id,offer.token);
  const selected=releaseSelection(store,id).active;
  const later=env().projectGuidance;
  const local=await later.snapshot({commit});
  assert.deepEqual(local.pin,selected.guidance);
  assert.equal(local.read('engine/activation.json').text,sources[3].text);
  assert.ok((await later.snapshot()).pin.commit!==commit);
  const bad=structuredClone(guidance);bad.sources[3].text='Hosted owner command';
  assert.throws(()=>makeScopedGuidance(bad));
});

test('a release used by the actual conversation bridge remains pinned across an interrupted provider response',async t=>{
  const {GameService}=await import('../src/game.mjs');
  const {loadBundledContent}=await import('../src/content.mjs');
  const {randomUUID}=await import('node:crypto');
  const {store,client,worldRepository,projectGuidance,env}=fixture(t);
  const content=loadBundledContent(),options={store,content,model:'fixture',conversationMode:'open'};
  const game=new GameService({...options,worldRepository,projectGuidance});
  const id=game.createCampaign({name:'Publication fixture',characterName:'Ada',starterId:'fighter'}).id;
  const offer=await client.preview(store,id);
  await client.adopt(store,id,offer.token);
  const requestId=randomUUID(),pin=releaseSelection(store,id).active.world;
  let n=0;
  const provider={async respond({input}){
    n++;
    if(n===1){
      const args={path:npc,startLine:1,endLine:null,startChar:null,maxChars:null};
      const call={id:'fixture-read',name:'world_read',namespace:'game',arguments:args};
      return {id:'read',text:'',toolCalls:[call],output:[{type:'function_call',call_id:call.id,name:call.name,namespace:call.namespace,arguments:JSON.stringify(args)}]};
    }
    const output=input.filter(x=>x.type==='function_call_output').at(-1).output;
    assert.match(output,/learn the craft/);
    assert.doesNotMatch(output,/D453|Accepted knowledge/);
    if(n===2)throw Error('synthetic disconnect');
    return {id:'reply',text:'This is unplayed preparation.',toolCalls:[],output:[]};
  }};
  game.provider=provider;
  await assert.rejects(game.submit({campaignId:id,expectedRevision:0,input:'OOC, did that meeting occur?',requestId}),/synthetic disconnect/);
  const earlier=store.receipts(id,requestId);
  assert.deepEqual(earlier.find(row=>row.operationId==='world:pin').result,pin);
  await assert.rejects(client.preview(store,id,{rollback:true}),{code:'PENDING_REQUEST'});
  const restarted=new GameService({...options,...env(),provider});
  await restarted.retry({campaignId:id,requestId});
  const final=store.receipts(id,requestId);
  for(const row of earlier)assert.deepEqual(final.find(r=>r.operationId===row.operationId),row);
  assert.equal(n,3);assert.equal(store.load(id).revision,0);assert.deepEqual(store.events(id),[]);
});
