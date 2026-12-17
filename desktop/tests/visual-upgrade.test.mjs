import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {publicModelEntry} from '../src/model-settings.mjs';
import {ReferenceImages,REFERENCE_SOURCES} from '../src/reference-images.mjs';
import {reviewReferences} from '../src/visual-review.mjs';
import {narrativeIntroductions} from '../src/visual-introductions.mjs';
import {assertVisualCoverage,executeVisualTool,publicVisualAttachments,visualNotes} from '../src/visual-delivery.mjs';
import {safeVisualSource} from '../src/visual-projection.mjs';

// Synthetic 96x64 grayscale gradient, no third-party image or live campaign.
const jpg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAcFBQYFBAcGBgYIBwcICxILCwoKCxYPEA0SGhYbGhkWGRgcICgiHB4mHhgZIzAkJiorLS4tGyIyNTEsNSgsLSz/wAALCABAAGABAREA/8QAFgABAQEAAAAAAAAAAAAAAAAAAAYI/8QAFhAAAwAAAAAAAAAAAAAAAAAAABRh/9oACAEBAAA/ANAv0P0P0P0P0P0P0P0P0P0P0P0mn6H6H6H6H6H6H6H6H6H6H6H6TT9D9D9D9D9D9D9D9D9D9D9D9Jp+h+h+h+h+h+h+h+h+h+h+h+k0/Q/Q/Q/Q/Q/Q/Q/Q/Q/Q/Q/SafofofofofofofofofofofofpNP0P0P0P0P0P0P0P0P0P0P0P0mn6H6H6H6H6H6H6H6H6H6H6H6f/9k=','base64');
const sha=data=>createHash('sha256').update(data).digest('hex');
const download='https://openaccess-cdn.clevelandart.org/1901.123/1901.123_web.jpg';
const row={title:'A brass key',share_license_status:'CC0',accession_number:'1901.123',updated_at:'2026-05-03 10:20:01.000000',
 images:{web:{url:download,width:'96',height:'64',filesize:String(jpg.length)}}};
function setup(t,rows=[row]){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-visual-review-')),calls=[];
 const referenceImages=new ReferenceImages({cacheDir:join(dir,'images'),fetchImpl:async(url,opts)=>{
   calls.push(url);assert.equal(opts.redirect,'error');
   assert.equal(opts.headers.Authorization,undefined);
   if(url.startsWith('https://commons.wikimedia.org/'))throw Error('Commons offline');
   if(url.startsWith('https://openaccess-api.clevelandart.org/api/artworks?'))return Response.json({data:rows});
   assert.equal(url,download);
   return new Response(jpg,{headers:{'content-type':'image/jpeg'}});
 }});
 const store=new CampaignStore(join(dir,'db'));
 const state={schemaVersion:1,id:'one',name:'Visual test',revision:0,rules:{edition:'2014'},clock:{day:1,minute:480},
   pendingDecision:'Next?',character:{id:'hero',name:'Ari',inventory:[]},party:[],world:{actors:[],objects:[]},
   scene:{id:'street',name:'Old Street'},known:{actors:[],locations:[],facts:[]}};
 store.create(state);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const ctx={id:state.id,state:store.load(state.id),base:store.load(state.id),evidence:{sources:[],outcomes:[]},
   request:{input:'A glance around'},requestModel:'fixture',visualSnapshot:{search:()=>[]}};
 return {service:{store,referenceImages},dir,calls,ctx,tool:(name,args)=>executeVisualTool({store,referenceImages},ctx,name,args)};
}

test('CC0 collection works during Commons outage and streams from a portable reference after transfer',async t=>{
 const {service,ctx,tool,dir,calls}=setup(t);
 const text='A porter shows a brass key.';
 assert.throws(()=>assertVisualCoverage(service,ctx,text),{code:'VISUAL_REVIEW_REQUIRED'});
 const query={kind:'object',query:'brass key'};
 const search=await tool('search_visuals',query);
 assert.equal(calls.length,2);
 assert.equal(search.results[0].provider,'cleveland-art');
 assert.ok(!JSON.stringify(search).includes('openaccess-cdn'));
 const key=search.requiredSubjects.find(x=>x.kind==='object');
 assert.match(key.id,/^illustration:/);
 await assert.rejects(tool('show_visual',{assetId:search.results[0].id,subjects:[{...key,label:'Hidden jewel'}],caption:'Forged'}),{code:'VISUAL_SUBJECT_PRIVATE'});
 await tool('show_visual',{assetId:search.results[0].id,subjects:[key],caption:'Reference for the key.'});
 assert.equal(calls.length,3);
 const photo=publicVisualAttachments(ctx.evidence)[0];
 assert.equal(photo.sha256,sha(jpg));
 assert.equal(photo.license,'CC0 1.0');
 assert.equal(safeVisualSource(service.store.getMedia('one',photo.sha256).asset),photo.sourceUrl);
 assert.equal(safeVisualSource({provider:'cleveland-art',sourceUrl:photo.sourceUrl+'?redirect=http://invalid'}),null);
 assert.equal(assertVisualCoverage(service,ctx,text,2).complete,true);
 assert.ok(visualNotes(ctx.evidence).some(n=>n.text.includes('porter')));
 assert.deepEqual(ctx.state,ctx.base);
 const requestId='visual';
 service.store.beginRequest('one',{requestId,expectedRevision:0,input:ctx.request.input,command:{kind:'fixture'}});
 service.store.commit('one',{requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:text,changed:false});
 const path=join(dir,'portable.sdndsave');service.store.exportCampaign('one',path);
 const restored=service.store.importCampaign(path);
 const saved=service.store.getMedia(restored.id,photo.sha256);
 assert.equal(saved.data,null);
 assert.equal(readFileSync(path,'utf8').includes(jpg.toString('base64')),false);
 assert.equal(existsSync(join(dir,'images','images')),false);
 const fresh=new ReferenceImages({cacheDir:join(dir,'fresh'),fetchImpl:async url=>{
   assert.equal(url,download);return new Response(jpg,{headers:{'content-type':'image/jpeg'}});
 }});
 assert.deepEqual((await fresh.load(saved.asset.id,saved.asset)).data,jpg);
 assert.equal(service.store.events(restored.id).length,0);
 ctx.evidence={sources:[],outcomes:[]};
 assert.equal(assertVisualCoverage(service,ctx,text).complete,true);
 const reuse=await tool('search_visuals',query);
 assert.equal(reuse.results[0].sha256,photo.sha256);
 assert.equal(calls.length,3);
});

test('new registry entries require real CC0 flags, strict paths, valid pins and exact image bytes',async t=>{
 const {service,dir}=setup(t,[{...row,share_license_status:'Copyrighted'},
   {...row,title:'AI-generated'}, {...row,images:{web:{...row.images.web,url:download+'?x'}}},
   {...row,accession_number:'../1927.123'}, {...row,images:{web:{...row.images.web,url:'https://evil.invalid/x.jpg'}}},row]);
 const ref=service.referenceImages;
 const {results}=await ref.search('key',{providers:REFERENCE_SOURCES});
 assert.equal(results.length,1);
 const asset=results[0];
 for(const override of [{sourceUrl:asset.sourceUrl+'#evil'},{license:'Other'},{name:'Changed'},{downloadUrl:'http://127.0.0.1'}]){
   await assert.rejects(ref.load(asset.id,{...asset,...override}),{code:'VISUAL_SOURCE_INVALID'});
 }
 await assert.rejects(ref.search('key',{providers:['https://test.invalid']}),{code:'VISUAL_SOURCE_INVALID'});
 const {asset:pinned}=await ref.load(asset.id);
 const different=Buffer.from(jpg);different[different.length-5]^=1;
 const changed=new ReferenceImages({cacheDir:join(dir,'fresh'),fetchImpl:async()=>new Response(different,{headers:{'content-type':'image/jpeg'}})});
 await assert.rejects(changed.load(asset.id,pinned),{code:'VISUAL_SOURCE_INVALID'});
});

test('untrusted thumbnails go to an isolated non-tool image request and only in-range matches come back',async t=>{
 const {service,ctx}=setup(t);
 const {results}=await service.referenceImages.search('key',{providers:REFERENCE_SOURCES});
 const requests=[];
 const auth={models:async()=>[publicModelEntry({slug:'fixture',display_name:'Fixture',input_modalities:['image','text']})],accessToken:async()=> 'fixture'};
 let answer='{"matches":[1]}';
 service.provider=new ChatGPTProvider({auth,fetchImpl:async(url,options)=>{
  const body=JSON.parse(options.body);requests.push(body);
  const message={type:'message',role:'assistant',content:[{type:'output_text',text:answer}]};
  return new Response('data: '+JSON.stringify({type:'response.completed',response:{id:'fixture',status:'completed',output:[message]}})+'\n\n',{headers:{'content-type':'text/event-stream'}});
 }});
 const preview=async loaded=>({jpeg:loaded.data,framing:'wide',light:'dark'});
 const run=()=>reviewReferences(service,ctx,'brass key','object',results,preview);
 const review=await run();
 assert.deepEqual(review.matches,[results[0].id]);
 assert.equal(review.status,'reviewed');
 assert.equal(requests[0].tools,undefined);
 assert.equal(requests[0].input[0].content[1].image_url,'data:image/jpeg;base64,'+jpg.toString('base64'));
 assert.ok(!JSON.stringify(requests).includes('Old Street'));
 assert.ok(!JSON.stringify(review).includes('base64'));
 answer='{"matches":[15]}';
 assert.equal((await run()).status,'inconclusive');
 auth.models=async()=>[publicModelEntry({slug:'fixture',input_modalities:['text']})];
 assert.equal((await run()).status,'unsupported');
 assert.equal(requests.length,2);
});

test('first on-screen prose subjects include transitions and discoveries and exclude rumors and already-seen art',()=>{
 const draft='You enter a torchlit chamber. A hooded merchant opens a brass box. “I once saw a dragon,” he says. A pale wolf paces.';
 const candidates=narrativeIntroductions(draft,{location:'a'});
 assert.deepEqual(candidates.map(x=>x.kind),['scene','person','object','creature']);
 assert.equal(narrativeIntroductions(draft,{location:'a',seen:new Set(candidates.map(x=>x.id))}).length,0);
 assert.equal(narrativeIntroductions('If you find a key, ask about a goblin.').length,0);
});

test('a withheld introduction cannot leak through the final attachment',async t=>{
 const {service,ctx,tool}=setup(t);
 assert.throws(()=>assertVisualCoverage(service,ctx,'A bronze key falls.'),{code:'VISUAL_REVIEW_REQUIRED'});
 const result=await tool('search_visuals',{kind:'object',query:'bronze key'});
 await tool('show_visual',{assetId:result.results[0].id,subjects:[result.requiredSubjects.find(s=>s.kind==='object')],caption:'Key'});
 assertVisualCoverage(service,ctx,'Just a sound.',2);
 assert.equal(publicVisualAttachments(ctx.evidence).length,0);
});


test('a hidden name, local likeness or URL never becomes an external search',async t=>{
 const {ctx,tool,calls}=setup(t);
 ctx.state.world.actors.push({id:'counsel',name:'Counsellor Amber'});
 ctx.state.known.actors.push({id:'counsel',name:'Masked traveler'});
 ctx.state.party.push({id:'ally',name:'Sam'});
 for(const query of ['portrait of Counsellor Amber','Sam portrait','https://example.invalid/query']){
   await tool('search_visuals',{query,kind:'person'});
 }
 assert.equal(calls.length,0);
});

test('a thumbnail mismatch or a model rejecting image inputs cannot authorize a replacement',async t=>{
 const {service,ctx,tool}=setup(t);
 const found=await tool('search_visuals',{kind:'scene',query:'a street'});
 const [asset]=found.results;
 ctx.evidence.sources.at(-1).review={status:'reviewed',matches:[],checked:[{id:asset.id,sha256:sha(jpg)}]};
 await assert.rejects(tool('show_visual',{assetId:asset.id,subjects:found.requiredSubjects,caption:'A street'}),{code:'VISUAL_UNAVAILABLE'});
 let attempted=0;
 const auth={models:async()=>[{slug:'test'}],accessToken:async()=>'fixture'};
 const provider=new ChatGPTProvider({auth,fetchImpl:async()=>{attempted++;return Response.json({error:{code:'image_input_unsupported'}},{status:400});}});
 const options={model:'test',brief:'key',thumbnails:[jpg]};
 assert.equal((await provider.reviewImages(options)).status,'unsupported');
 assert.equal((await provider.reviewImages(options)).status,'unsupported');
 assert.equal(attempted,1);
 assert.equal(service.store.events('one').length,0);
});

test('Cleveland permits small first-use metadata size drift but stores exact bytes and rejects large changes',async t=>{
 for(const delta of [1, -1, 50, -50]){
  const {service}=setup(t,[{...row,images:{web:{...row.images.web,filesize:String(jpg.length+delta)}}}]);
  const [asset]=(await service.referenceImages.search('key',{providers:['cleveland-art']})).results;
  if(Math.abs(delta)>1)await assert.rejects(service.referenceImages.load(asset.id),{code:'VISUAL_SOURCE_INVALID'});
  else{
    const result=await service.referenceImages.load(asset.id);
    assert.equal(result.asset.bytes,jpg.length);
    assert.equal(result.asset.sha256,sha(jpg));
    assert.equal(service.store.putMedia('one',result).sha256,sha(jpg));
  }
 }
});

test('a shopkeeper showing a specific object counts once, without turning a request into a discovery',()=>{
 const reply='Jessa holds the bottles still till they stop rattling on the counter. “Two copper for a dab.”';
 const subjects=narrativeIntroductions(reply,{location:'quay'});
 assert.deepEqual(subjects.map(s=>[s.kind,s.label]),[['object','bottles']]);
 assert.deepEqual(narrativeIntroductions(reply,{location:'quay',seen:new Set([subjects[0].id])}),[]);
 assert.deepEqual(narrativeIntroductions('She asks about the bottles. “He holds the bottles.” If he shows you the ring, do you accept?'),[]);
 assert.deepEqual(narrativeIntroductions('Jessa reveals the wax seal.').map(s=>s.label),['wax seal']);
});
