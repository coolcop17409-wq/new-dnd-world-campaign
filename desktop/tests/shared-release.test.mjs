import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository,gitBlobHash,makeWorldIndex} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {ReferenceReleases,releaseSelection,describeRelease,validateRelease,currentWorldPin} from '../src/shared-release.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const encoded=x=>Buffer.from(JSON.stringify(x));
const fixture=(commit,documents)=>{
 const chunks=[],files={},entries=[];
 for(const [path,text] of Object.entries(documents)){
   const bytes=Buffer.from(text),gitBlob=gitBlobHash(bytes);
   entries.push({path,mode:'100644',type:'blob',sha:gitBlob,size:bytes.length});
   const compressed=gzipSync(encoded([{gitBlob,text}]));
   const file='world-repository.part-'+String(chunks.length+1).padStart(3,'0')+'.json.gz';
   chunks.push({file,bytes:compressed.length,sha256:sha(compressed),blobs:[gitBlob]});
   files[file]=compressed;
 }
 const index=makeWorldIndex({commit,tree:'e'.repeat(40),entries});
 const seed=encoded({schemaVersion:1,index,chunks,projections:{}});
 files['world-repository.seed.json']=seed;
 files['shared-release.json']=encoded(describeRelease(2,seed));
 return {index,files};
};
const road='world/road.md',present={[road]:'The road crosses the estuary.'};
function prepare(t,next={...present,'content/adventure-templates/regional-v1/coast.md':'Unplayed coastal adventure.'}){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'shared-release-'))),store=new CampaignStore(join(root,'saves'));
 const previous=fixture('a'.repeat(40),present),candidate=fixture('b'.repeat(40),next);
 const requests=[],channel='c'.repeat(40);
 const network=async(url,opts)=>{
   requests.push(url);
   assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
   if(url.endsWith('/commits/main'))return new Response(JSON.stringify({sha:channel}));
   assert.ok(url.includes('/'+channel+'/desktop/release-content/'),url);
   const bytes=candidate.files[url.split('/').at(-1)];
   return new Response(bytes||null,{status:bytes?200:404});
 };
 const world=new WorldRepository({cacheDir:join(root,'world'),seedPath:null,fetchImpl:network});
 world.cacheIndex(previous.index);
 writeFileSync(join(world.cacheDir,'latest.json'),encoded({commit:previous.index.commit}));
 writeFileSync(join(world.cacheDir,'objects',previous.index.entries[0].gitBlob+'.txt'),present[road]);
 const guidance=new ProjectGuidance({cacheDir:join(root,'guidance'),fetchImpl:network});
 const releases=new ReferenceReleases(world,guidance);
 const game=new GameService({store,content:loadBundledContent(),worldRepository:world,projectGuidance:guidance,conversationMode:'open',model:'fixture'});
 const id=game.createCampaign({name:'Shared release A',characterName:'Ari',starterId:'fighter'}).id;
 t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
 return {root,store,id,world,guidance,releases,previous,candidate,requests,game};
}
test('bundled release descriptor locks the original reference bytes and installed 2014 dependencies',()=>{
 const file=JSON.parse(readFileSync(new URL('../content/shared-release.json',import.meta.url)));
 assert.deepEqual(validateRelease(file),describeRelease(file.sequence));
 for(const key of ['creator','homebrew','engine','rules','edition']){
  assert.throws(()=>validateRelease({...file,dependencies:{...file.dependencies,[key]:'bad'}}),{code:'RELEASE_INCOMPATIBLE'});
 }
});
test('scoped incremental preview, explicit selection, portable per-save pin and offline rollback leave gameplay untouched',async t=>{
 const {root,store,id,world,guidance,releases,previous,candidate,requests,game}=prepare(t);
 const initial=store.load(id),second=game.createCampaign({name:'Shared release B',characterName:'Bea',starterId:'wizard'}).id;
 const preview=await releases.preview(store,id);
 assert.deepEqual(preview.changes,{added:1,changed:0,removed:0});assert.equal(preview.fetched,1);
 assert.equal(requests.length,4);assert.equal(requests.at(-1).endsWith('part-002.json.gz'),true);
 assert.equal(releaseSelection(store,id),null);assert.deepEqual(store.load(id),initial);
 await assert.rejects(releases.adopt(store,second,preview.token),{code:'STALE_RELEASE'});
 await assert.rejects(releases.adopt(store,id,'incorrect'),{code:'STALE_RELEASE'});
 await releases.adopt(store,id,preview.token);
 await assert.rejects(releases.adopt(store,id,preview.token),{code:'STALE_RELEASE'});
 assert.equal(currentWorldPin(store,id).commit,candidate.index.commit);assert.equal(releaseSelection(store,second),null);
 const path=join(root,'test.solo');store.exportCampaign(id,path);const copy=store.importCampaign(path);
 assert.deepEqual(releaseSelection(store,copy.id),releaseSelection(store,id));
 world.fetch=()=>{throw Error('offline');};
 const restarted=new ReferenceReleases(world,guidance);
 const prior=await restarted.preview(store,id,{rollback:true});
 assert.equal(prior.to,previous.index.commit);await restarted.adopt(store,id,prior.token);
 assert.equal(currentWorldPin(store,id).commit,previous.index.commit);
 assert.deepEqual(store.load(id),initial);assert.equal(store.history(id).length,0);assert.equal(store.pending(id).length,0);
});
test('pending requests block adoption even after review and keep exact world and guidance receipts',async t=>{
 const {store,id,releases,previous}=prepare(t);
 const preview=await releases.preview(store,id);
 const request=store.beginRequest(id,{requestId:randomUUID(),input:'Hello',expectedRevision:0,command:{kind:'chat'}});
 store.receipt(id,request.requestId,'world:pin',{},()=>({commit:previous.index.commit}));
 store.receipt(id,request.requestId,'project-guidance:pin',{},()=>({commit:'d'.repeat(40)}));
 const before=store.receipts(id,request.requestId);
 await assert.rejects(releases.adopt(store,id,preview.token),{code:'PENDING_REQUEST'});
 await assert.rejects(releases.preview(store,id),{code:'PENDING_REQUEST'});
 assert.deepEqual(store.receipts(id,request.requestId),before);assert.equal(releaseSelection(store,id),null);
});
test('network failure, rate limit, missing channel and corrupted part leave the local campaign and source intact',async t=>{
 const {world,store,id,releases,candidate,previous}=prepare(t),initial=store.load(id);
 const online=world.fetch;
 world.fetch=()=>{throw Error('offline')};await assert.rejects(releases.preview(store,id),{code:'WORLD_NETWORK_UNAVAILABLE'});
 world.fetch=()=>new Response('',{status:429});await assert.rejects(releases.preview(store,id),{code:'WORLD_RATE_LIMITED'});
 world.fetch=online;const saved=candidate.files['shared-release.json'];delete candidate.files['shared-release.json'];
 assert.equal((await releases.preview(store,id)).available,false);
 candidate.files['shared-release.json']=saved;
 candidate.files['world-repository.part-002.json.gz'][3]^=1;
 await assert.rejects(releases.preview(store,id),/checksum/);
 assert.equal(world.cachedIndex(candidate.index.commit),null);assert.equal(releaseSelection(store,id),null);
 assert.equal((await world.open({offline:true})).pin.commit,previous.index.commit);assert.deepEqual(store.load(id),initial);
});
test('explicit releases reject extra mechanics, private campaign bytes and modifications to accepted sources',async t=>{
 const a=prepare(t,{...present,'rulesets/new.json':'{}'});
 await assert.rejects(a.releases.preview(a.store,a.id),/rules change/);
 const b=prepare(t,{...present,'world/copy.md':'Valenthia private history'});
 await assert.rejects(b.releases.preview(b.store,b.id),/scope review/);
 const c=prepare(t,{[road]:'There is no estuary.'});
 const state=c.store.load(c.id),requestId=randomUUID();
 c.store.beginRequest(c.id,{requestId,expectedRevision:0,input:'Look at the road.',command:{kind:'chat'}});
 state.revision=1;
 c.store.commit(c.id,{requestId,expectedRevision:0,state,evidence:{sources:[{path:road,gitBlob:c.previous.index.entries[0].gitBlob,indexSha256:c.previous.index.indexSha256}]},assistant:'The road crosses the estuary.',changed:true});
 await assert.rejects(c.releases.preview(c.store,c.id),{code:'RELEASE_CONFLICT'});
 assert.equal(releaseSelection(c.store,c.id),null);
});
test('the open DM reads new references from the selected release and a retry retains the exact source bytes',async t=>{
 const {id,store,releases,game,world,candidate}=prepare(t);
 const review=await releases.preview(store,id);await releases.adopt(store,id,review.token);
 const requestId=randomUUID();let n=0;
 const path='content/adventure-templates/regional-v1/coast.md';
 game.provider={async respond({input}){
   n++;
   if(n===1){
     const args={path,startLine:1,endLine:null,startChar:null,maxChars:null},call={id:'read',name:'world_read',namespace:'game',arguments:args};
     return {id:'read',text:'',toolCalls:[call],output:[{type:'function_call',call_id:call.id,name:call.name,namespace:call.namespace,arguments:JSON.stringify(args)}]};
   }
   assert.match(JSON.stringify(input),/Unplayed coastal adventure/);
   if(n===2)throw Error('isolated transport interruption');
   return {id:'reply',text:'That adventure has not been played.',toolCalls:[],output:[]};
 }};
 world.fetch=()=>{throw Error('offline');};
 await assert.rejects(game.submit({campaignId:id,expectedRevision:0,input:'OOC, is the regional adventure played?',requestId}),/isolated transport interruption/);
 const before=store.receipts(id,requestId);
 assert.equal(before.find(r=>r.operationId==='world:pin').result.commit,candidate.index.commit);
 await assert.rejects(releases.preview(store,id,{rollback:true}),{code:'PENDING_REQUEST'});
 await game.retry({campaignId:id,requestId});
 const after=store.receipts(id,requestId);
 for(const receipt of before)assert.deepEqual(after.find(r=>r.operationId===receipt.operationId),receipt);
 assert.equal(n,3);assert.equal(store.load(id).revision,0);
});
test('starter updates use the curated channel, disallow downgrade, and recover from a missing local cache',async t=>{
 const {checkForContentUpdate,starterAtStartup}=await import('../src/content.mjs');
 const current=loadBundledContent(),head='a'.repeat(40);
 const fetchImpl=async url=>{
   if(url.endsWith('commits/main'))return new Response(encoded({sha:head}));
   assert.ok(url.endsWith('/'+head+'/desktop/release-content/manifest.json'));
   return new Response(current.sourceBytes.manifest);
 };
 const offer=await checkForContentUpdate({current,fetchImpl,curated:true});
 assert.equal(offer.available,false);
 await assert.rejects(checkForContentUpdate({current:{...current,version:'9.8.7',sha256:'0'.repeat(64)},fetchImpl,curated:true}),/newer package/);
 const backup=realpathSync(mkdtempSync(join(tmpdir(),'starter-')));t.after(()=>rmSync(backup,{recursive:true,force:true}));
 const recovered=starterAtStartup(backup,'0'.repeat(64));
 assert.equal(recovered.content.sha256,current.sha256);assert.ok(recovered.notice);
});
