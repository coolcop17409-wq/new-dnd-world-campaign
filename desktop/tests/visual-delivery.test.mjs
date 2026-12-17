import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CampaignStore, json, validateMediaRaster } from '../src/store.mjs';
import { executeVisualTool, publicVisualAttachments, visualNotes, visualRequirements, assertVisualCoverage } from '../src/visual-delivery.mjs';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1kAAAAASUVORK5CYII=','base64');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const atlas={id:'atlas:city:orsaven',name:'Orsaven city map',kind:'city-map',subject:'Orsaven',locationName:'Orsaven',mediaType:'image/png',width:1,height:1,sha256:hash(png),bytes:png.length,sourceUrl:'https://github.com/example/world/blob/abc/atlas/orsaven.png',sourceCommit:'a'.repeat(40),sourcePath:'atlas/orsaven.png',gitBlob:'b'.repeat(40),approvalSource:[{path:'atlas/README.md',gitBlob:'c'.repeat(40),sha256:'d'.repeat(64)}],referenceOnly:true};
const common={...atlas,id:'commons:42:'+ 'e'.repeat(40),name:'Existing quay reference',kind:'scene',subject:'quay',sourceUrl:'https://commons.wikimedia.org/wiki/File:Quay.png',sourcePath:'File:Quay.png',sourceCommit:'e'.repeat(40),originalSha1:'e'.repeat(40),downloadUrl:'https://upload.wikimedia.org/wikipedia/commons/1/12/Quay.png',attribution:'Example author',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',provider:'wikimedia-commons'};
const state=id=>({schemaVersion:1,id,name:'Independent synthetic campaign',revision:0,rules:{edition:'2014'},clock:{day:1,minute:480},pendingDecision:'What do you do?',character:{id:'ari',name:'Ari',inventory:[]},party:[],world:{actors:[],objects:[]},scene:{id:'quay',locationId:'quay',name:'North Quay'},known:{actors:[],locations:[{id:'quay',name:'North Quay',parentId:'orsaven'},{id:'orsaven',name:'Orsaven'}],facts:[]}});
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-visual-')),stores=[];
 const open=(options={})=>{const store=new CampaignStore(dir,options);stores.push(store);return store;};
 t.after(()=>{for(const s of stores)try{s.close();}catch{}rmSync(dir,{recursive:true,force:true});});
 const store=open();store.create(state('one'));store.create(state('two'));
 let networkLoads=0;
 const snapshot={pin:{commit:'a'.repeat(40)},catalogue:()=>[atlas],search:query=>query.toLowerCase().includes('orsaven')?[atlas]:[],get:id=>id===atlas.id?atlas:null,load:async id=>{assert.equal(id,atlas.id);networkLoads++;return{asset:atlas,data:png};}};
 const service={store},ctx={id:'one',state:store.load('one'),base:store.load('one'),evidence:{sources:[],outcomes:[]},request:{input:'OOC show the map'},ooc:true,visualSnapshot:snapshot};
 return{dir,open,store,service,ctx,snapshot,networkLoads:()=>networkLoads};
}
const reference={kind:'reference',id:atlas.id,label:'Orsaven'};
const scene={kind:'scene',id:'quay',label:'North Quay'};
const show=(service,ctx,subject=reference,assetId=atlas.id)=>executeVisualTool(service,ctx,'show_visual',{assetId,subjects:[subject],caption:'An approved map reference.'});
const commit=(store,ctx,requestId='picture-1')=>{
 store.beginRequest(ctx.id,{requestId,expectedRevision:0,input:ctx.request.input,command:{kind:'visual-fixture'}});
 return store.commit(ctx.id,{requestId,expectedRevision:0,state:store.load(ctx.id),evidence:ctx.evidence,assistant:'Here is the reference.',changed:false});
};
function rewriteExport(path,change){const value=JSON.parse(readFileSync(path,'utf8'));change(value.payload);value.sha256=hash(json(value.payload));writeFileSync(path,json(value));}

test('verified chat image is deduplicated, changes no game state and survives restart and portable import',async t=>{
 const f=setup(t),before=f.store.load('one');
 await show(f.service,f.ctx);await show(f.service,f.ctx);
 assert.equal(f.networkLoads(),1);assert.equal(f.store.listMedia('one').length,1);assert.equal(f.ctx.evidence.outcomes.length,1);
 assert.deepEqual(f.store.load('one'),before);assert.equal(f.store.events('one').length,0);assert.equal(f.store.hasMedia('two',atlas.sha256),false);assert.equal(f.store.getMedia('two',atlas.sha256),null);
 commit(f.store,f.ctx);assert.equal(f.store.load('one').revision,0);
 const originalHash=f.store.db.prepare('SELECT head_hash FROM campaigns WHERE id=?').get('one').head_hash;
 const file=join(f.dir,'portable.sdndsave');f.store.exportCampaign('one',file);const payload=JSON.parse(readFileSync(file)).payload;
 assert.equal(payload.media_assets.length,1);assert.equal(payload.accepted_events.length,0);assert.equal(payload.transcript.length,2);
 f.store.close();const restarted=f.open();assert.ok(restarted.getMedia('one',atlas.sha256).data.equals(png));
 assert.equal(restarted.db.prepare('SELECT head_hash FROM campaigns WHERE id=?').get('one').head_hash,originalHash);
 const imported=restarted.importCampaign(file);assert.ok(restarted.getMedia(imported.id,atlas.sha256).data.equals(png));assert.equal(restarted.visualHistory(imported.id).length,1);
 assert.deepEqual(publicVisualAttachments(restarted.request(imported.id,'picture-1').result.evidence),publicVisualAttachments(f.ctx.evidence));
});

test('old schema-1 campaign database and portable save remain valid without image tables or payload fields',t=>{
 const f=setup(t),before=f.store.load('one'),file=join(f.dir,'old.sdndsave');f.store.exportCampaign('one',file);
 assert.equal(JSON.parse(readFileSync(file)).payload.media_assets,undefined);
 f.store.db.exec('DROP TRIGGER immutable_media_update; DROP TRIGGER immutable_media_delete; DROP TABLE media_assets;');f.store.close();
 const read=f.open({readOnly:true});assert.deepEqual(read.load('one'),before);assert.deepEqual(read.listMedia('one'),[]);assert.equal(read.getMedia('one',atlas.sha256),null);read.close();
 const migrated=f.open();assert.deepEqual(migrated.load('one'),before);assert.equal(migrated.events('one').length,0);assert.equal(migrated.importCampaign(file).state.revision,0);
});

test('portable images reject tampering, missing delivered bytes and foreign campaign records before import',async t=>{
 const f=setup(t);await show(f.service,f.ctx);commit(f.store,f.ctx);
 for(const [suffix,mutate,code] of [
  ['tampered',p=>{p.media_assets[0].data_base64=Buffer.from('not an image, but a forged download').toString('base64');},'MEDIA_INVALID'],
  ['missing',p=>{delete p.media_assets;},'MEDIA_MISSING'],
  ['unsafe-presentation',p=>{const r=p.requests[0],result=JSON.parse(r.result_json);result.evidence.outcomes[0].asset.sourceUrl='file:///private-file';r.result_json=json(result);r.payload_hash=hash(json({expectedRevision:r.expected_revision,state:result.state,evidence:result.evidence,assistant:result.assistant,changed:result.changed}));},'MEDIA_INVALID'],
  ['foreign',p=>{p.media_assets[0].campaign_id='two';},'INVALID_EXPORT'],
  ['duplicate',p=>{p.media_assets.push({...p.media_assets[0]});},'INVALID_EXPORT']
 ]){
  const file=join(f.dir,suffix+'.sdndsave');f.store.exportCampaign('one',file);rewriteExport(file,mutate);
  assert.throws(()=>f.store.importCampaign(file),error=>error.code===code);
 }
 assert.equal(f.store.list().length,2);
});

test('public image projection rejects unsafe URLs and malformed imported presentation records',()=>{
 const valid={kind:'visual',schemaVersion:1,asset:atlas,subjects:[reference],caption:'Approved map reference.',referenceOnly:true};
 assert.equal(publicVisualAttachments({outcomes:[valid]}).length,1);
 assert.deepEqual(publicVisualAttachments({outcomes:[{...valid,asset:{...atlas,sourceUrl:'javascript:alert(1)'}},{...valid,caption:{private:'not text'}}]}),[]);
 assert.deepEqual(visualNotes({outcomes:[{kind:'visual-unavailable',schemaVersion:1,subjects:[reference],reason:{private:'not text'}}]}),[]);
});

test('image store rejects markup, forged dimensions, arbitrary origins and credentials',t=>{
 const f=setup(t);
 assert.throws(()=>f.store.putMedia('one',{asset:{...atlas,mediaType:'image/svg+xml'},data:Buffer.from('<svg><script>bad()</script></svg>')}),e=>e.code==='MEDIA_INVALID');
 assert.throws(()=>f.store.putMedia('one',{asset:{...atlas,width:999},data:png}),e=>e.code==='MEDIA_INTEGRITY');
 assert.throws(()=>f.store.putMedia('one',{asset:{...atlas,sourceUrl:'file:///private-file'},data:png}),e=>e.code==='MEDIA_INVALID');
 assert.throws(()=>f.store.putMedia('one',{asset:{...atlas,accessToken:'secret'},data:png}),e=>e.code==='CREDENTIAL_DATA');
 assert.deepEqual(f.store.listMedia('one'),[]);
 assert.throws(()=>validateMediaRaster(Buffer.alloc(12*1024*1024+1),'image/png'),e=>e.code==='MEDIA_TOO_LARGE');
});

test('licensed public references retain valid GNU/FAL credits and omit an absent optional license URL',t=>{
 const f=setup(t);
 for(const licenseUrl of ['', 'https://www.gnu.org/licenses/fdl-1.3.html','https://artlibre.org/licence/lal/en/']){
  const metadata=f.store.putMedia('one',{asset:{...common,licenseUrl},data:png});
  if(licenseUrl)assert.equal(metadata.licenseUrl,licenseUrl);else assert.equal(metadata.licenseUrl,undefined);
 }
 assert.equal(f.store.listMedia('one').length,1);
 assert.equal(f.store.listMedia('one')[0].attribution,common.attribution);
});

test('media bytes and metadata are immutable even after an unrelated save',t=>{
 const f=setup(t);f.store.putMedia('one',{asset:atlas,data:png});
 assert.throws(()=>f.store.db.prepare('UPDATE media_assets SET data_base64=? WHERE campaign_id=?').run('AAAA','one'),/immutable/);
 assert.throws(()=>f.store.db.prepare('DELETE FROM media_assets WHERE campaign_id=?').run('one'),/immutable/);
 assert.equal(f.store.load('one').revision,0);
 const backup=join(f.dir,'media-backup.sqlite');assert.equal(f.store.backupDatabase(backup).verified,true);
});

test('private actors, hidden identities and map-as-person substitutions cannot be attached',async t=>{
 const f=setup(t);f.ctx.state.world.actors.push({id:'secret',name:'Hidden Enemy',locationId:'quay'});
 await assert.rejects(show(f.service,f.ctx,{kind:'person',id:'secret',label:'Hidden Enemy'}),e=>e.code==='VISUAL_SUBJECT_PRIVATE');
 f.ctx.state.known.actors.push({id:'guide',name:'The guide'});f.ctx.state.world.actors.push({id:'guide',name:'The guide',locationId:'quay'});
 await assert.rejects(show(f.service,f.ctx,{kind:'person',id:'guide',label:'Secret royal heir'}),e=>e.code==='VISUAL_SUBJECT_PRIVATE');
 await assert.rejects(show(f.service,f.ctx,{kind:'person',id:'guide',label:'The guide'}),e=>e.code==='VISUAL_INVALID');
 assert.deepEqual(f.store.listMedia('one'),[]);
});

test('internet candidates retain pinned receipts and load only that verified descriptor',async t=>{
 const f=setup(t);let supplied;
 f.ctx.visualSnapshot={...f.snapshot,get:id=>{if(id!==atlas.id)throw Object.assign(new Error('Not an atlas asset'),{code:'VISUAL_ASSET_NOT_FOUND'});return atlas;}};
 f.service.referenceImages={search:async()=>({results:[common]}),load:async(id,pinned)=>{assert.equal(id,common.id);supplied=pinned;return{asset:common,data:png};}};
 const result=await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'quay',kind:'scene'});
 assert.equal(result.results[0].downloadUrl,undefined);assert.equal(result.delivered,false);
 assert.equal(f.ctx.evidence.sources.find(s=>s.kind==='visual-candidate').asset.downloadUrl,common.downloadUrl);
 f.ctx.ooc=false;await show(f.service,f.ctx,scene,common.id);
 assert.equal(supplied.originalSha1,common.originalSha1);assert.equal(publicVisualAttachments(f.ctx.evidence)[0].referenceOnly,true);
 assert.equal(f.store.getMedia('one',atlas.sha256).asset.downloadUrl,undefined);
 const continued={...f.ctx,evidence:{sources:[],outcomes:[]}};
 f.service.referenceImages.load=async()=>{throw new Error('A saved reference must not be downloaded again');};
 await show(f.service,continued,scene,common.id);
 assert.equal(publicVisualAttachments(continued.evidence)[0].sha256,common.sha256);
});

test('an OOC reference with no candidate can receive an honest source-checked unavailable notice',async t=>{
 const f=setup(t);
 const found=await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'coiled rope',kind:'object'});
 assert.deepEqual(found.results,[]);assert.equal(found.reference.kind,'reference');
 await executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[found.reference],reason:'No fitting existing image was found in the available sources.'});
 assert.match(visualNotes(f.ctx.evidence)[0].text,/coiled rope/);
 assert.deepEqual(f.store.load('one'),f.ctx.base);
 await assert.rejects(executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[{...found.reference,id:'visual-search:invented'}],reason:'Not available.'}),e=>e.code==='VISUAL_INVALID');
});

test('coverage and image notices use only the disclosed identity of a known masked actor',async t=>{
 const f=setup(t);f.ctx.ooc=false;
 f.ctx.state.world.actors.push({id:'masked',name:'Lord Secret',publicName:'Masked sailor',creatureType:'fiend'});
 f.ctx.state.known.actors.push({id:'masked',name:'Masked sailor'});
 const required=visualRequirements(f.service,f.ctx);
 assert.ok(required.some(s=>s.id==='masked'&&s.label==='Masked sailor'&&s.kind==='person'));
 assert.equal(JSON.stringify(required).includes('Lord Secret'),false);
 await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'Masked sailor',kind:'person'});
 await assert.rejects(executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[{kind:'person',id:'masked',label:'Lord Secret'}],reason:'No image.'}),e=>e.code==='VISUAL_SUBJECT_PRIVATE');
 await executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[{kind:'person',id:'masked',label:'Masked sailor'}],reason:'A fitting image is unavailable.'});
 assert.equal(JSON.stringify(visualNotes(f.ctx.evidence)).includes('Lord Secret'),false);
});

test('a player or companion likeness cannot be replaced by an internet reference',async t=>{
 const f=setup(t);f.service.referenceImages={search:async()=>({results:[{...common,kind:'person'}]}),load:async()=>({asset:common,data:png})};
 await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'elf portrait',kind:'person'});
 await assert.rejects(show(f.service,f.ctx,{kind:'person',id:'ari',label:'Ari'},common.id),e=>e.code==='VISUAL_CANONICAL_REQUIRED');
 const notice=await executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[{kind:'person',id:'ari',label:'Ari'}],reason:'The approved portrait is not available in this local campaign.'});
 assert.equal(notice.ok,true);assert.match(visualNotes(f.ctx.evidence)[0].text,/Ari/);assert.equal(f.store.listMedia('one').length,0);
});

test('new scene and first introductions require actual image delivery or a checked honest notice',async t=>{
 const f=setup(t);f.ctx.ooc=false;
 assert.deepEqual(visualRequirements(f.service,f.ctx),[scene]);
 assert.throws(()=>assertVisualCoverage(f.service,f.ctx),e=>e.code==='VISUAL_REVIEW_REQUIRED'&&e.message.includes('Missing subjects: [{"kind":"scene"'));
 await assert.rejects(executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[scene],reason:'No image.'}),e=>e.code==='VISUAL_SEARCH_REQUIRED');
 await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'North Quay',kind:'scene'});
 await executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[scene],reason:'No fitting approved scene image is available.'});
 assert.deepEqual(assertVisualCoverage(f.service,f.ctx),{complete:true});
 const original=f.store.load('one');assert.deepEqual(f.ctx.state,original);commit(f.store,f.ctx);
 const next={...f.ctx,state:f.store.load('one'),base:f.store.load('one'),evidence:{sources:[],outcomes:[]}};
 assert.deepEqual(visualRequirements(f.service,next),[scene],'an unchanged scene remains eligible for retry');
 assert.equal(f.ctx.evidence.outcomes[0].status,'missing');
 assert.deepEqual(assertVisualCoverage(f.service,next,'Rain falls.'),{complete:true});
 assert.deepEqual(next.evidence.outcomes,[],'dialogue must not repeat missing-image notices');
 next.state.world.actors.push({id:'goblin',name:'The sentry',localFiction:true});next.state.known.actors.push({id:'goblin',name:'The sentry'});
 assert.deepEqual(visualRequirements(f.service,next),[scene,{kind:'person',id:'goblin',label:'The sentry'}]);
 next.evidence.outcomes.push({kind:'visual-unavailable',schemaVersion:1,subjects:[{kind:'creature',id:'goblin',label:'The sentry'}],reason:'A fitting image is unavailable.'});
 assert.equal(assertVisualCoverage(f.service,next).complete,true,'person/creature classification cannot create a retry loop');
});

test('first discovered objects and new inventory are covered while old personal facts stay scoped',t=>{
 const f=setup(t);f.ctx.ooc=false;f.ctx.state.world.objects=[{id:'cup',name:'Silver cup',discovered:true},{id:'hidden',name:'Secret treasure',discovered:false}];f.ctx.state.character.inventory.push({id:'cloak',name:'Travel cloak'});
 assert.deepEqual(visualRequirements(f.service,f.ctx).map(s=>s.id),['quay','cup','cloak']);
 f.ctx.ooc=true;assert.deepEqual(visualRequirements(f.service,f.ctx),[]);
});

test('corrupt media cannot be served after bypassing immutable storage protection',t=>{
 const f=setup(t);f.store.putMedia('one',{asset:atlas,data:png});f.store.db.exec('DROP TRIGGER immutable_media_update;');f.store.db.prepare('UPDATE media_assets SET data_base64=? WHERE campaign_id=?').run(png.subarray(0,50).toString('base64'),'one');
 assert.throws(()=>f.store.getMedia('one',atlas.sha256),e=>e.code==='MEDIA_INVALID');
});

test('batched visual evidence reads no state or imported originals and excludes pending and foreign rows',async t=>{
 const f=setup(t);await show(f.service,f.ctx);commit(f.store,f.ctx,'same-request');
 const other={...f.ctx,id:'two',state:f.store.load('two'),base:f.store.load('two'),evidence:{outcomes:[{kind:'visual-unavailable',schemaVersion:1,subjects:[scene],reason:'Only the second campaign saw this notice.'},{kind:'private-fact',value:'Never a presentation record'}]}};
 commit(f.store,other,'same-request');
 f.store.beginRequest('one',{requestId:'pending-image',expectedRevision:0,input:'Pending request',command:{kind:'fixture'}});
 const imported=state('with-originals');imported.sourceImport={archive:{originalEvidence:'x'.repeat(2*1024*1024)}};f.store.create(imported);
 const importedContext={...f.ctx,id:'with-originals',state:f.store.load('with-originals'),base:f.store.load('with-originals'),evidence:{outcomes:[{kind:'visual-unavailable',schemaVersion:1,subjects:[scene],reason:'An approved picture is not available.'}]}};
 commit(f.store,importedContext,'archive-request');
 for(const name of ['load','request','_object','_campaign'])f.store[name]=()=>{throw new Error(`Visual projection must not call ${name}`);};
 const result=f.store.visualEvidence('one',['same-request','pending-image','missing-request','same-request']);
 assert.deepEqual([...result.keys()],['same-request']);assert.equal(result.get('same-request').outcomes[0].kind,'visual');
 assert.equal(JSON.stringify(result.get('same-request')).includes('second campaign'),false);
 const archived=f.store.visualEvidence('with-originals',['archive-request']);assert.equal(archived.get('archive-request').outcomes.length,1);
 const foreign=f.store.visualEvidence('two',['same-request']);assert.equal(foreign.get('same-request').outcomes.length,1);assert.equal(foreign.get('same-request').outcomes[0].kind,'visual-unavailable');
 const many=[...Array.from({length:1999},(_,i)=>`missing-${i}`),'same-request'];assert.equal(f.store.visualEvidence('one',many).size,1);
 assert.equal(f.store.visualEvidence('one',[]).size,0);
 assert.throws(()=>f.store.visualEvidence('one',Array(2001).fill('same-request')),e=>e.code==='INVALID_LIMIT');
 assert.throws(()=>f.store.visualEvidence('one',["bad');DROP TABLE requests;--"]),e=>e.code==='INVALID_ID');
 assert.throws(()=>f.store.visualEvidence('absent',[]),e=>e.code==='CAMPAIGN_MISSING');
});

test('in-play searches return exact disclosed subject IDs for notices without offering an OOC identity',async t=>{
 const f=setup(t);
 f.ctx.ooc=false;
 f.ctx.state.world={...f.ctx.state.world,objects:[
  {id:'rope',name:'Coiled line',discovered:true},
  {id:'sealed',name:'Sealed orders',discovered:false}
 ]};
 const found=await executeVisualTool(f.service,f.ctx,'search_visuals',{query:'coiled rope',kind:'object'});
 assert.equal(found.reference,undefined);
 const item=found.requiredSubjects.find(s=>s.kind==='object');
 assert.deepEqual(item,{kind:'object',id:'rope',label:'Coiled line'});
 assert.ok(!JSON.stringify(found).includes('Sealed orders'));
 await executeVisualTool(f.service,f.ctx,'visual_unavailable',{subjects:[item],reason:'No suitable existing image was available.'});
 assert.match(visualNotes(f.ctx.evidence)[0].text,/Coiled line/);
 assert.deepEqual(f.store.load('one'),f.ctx.base);
});

test('mixed history keeps artwork from accepted events and no-change replies in the same page',async t=>{
 const {service,ctx,store}=setup(t);
 await show(service,ctx);
 commit(store,ctx,'no-change');
 store.beginRequest('one',{requestId:'played',expectedRevision:0,input:'A synthetic observation'});
 const state=store.load('one');
 store.commit('one',{requestId:'played',expectedRevision:0,state:{...state,revision:1},
   evidence:{outcomes:[{kind:'private-fact',value:'hidden'},{kind:'visual-unavailable',schemaVersion:1,subjects:[scene],reason:'Fixture notice'}]},
   assistant:'Synthetic change'});
 const rows=store.visualEvidence('one',['played','no-change']);
 assert.deepEqual(rows.get('played').outcomes.map(row=>row.kind),['visual-unavailable']);
 assert.equal(rows.get('no-change').outcomes[0].kind,'visual');
});

const yard={kind:'scene',id:'desktop.glasshouse.yard',label:'Abandoned glasshouse yard'};
test('reviewed waterfront links need no extra search and remain site specific',async t=>{
 const {service,store,ctx}=setup(t);
 const {riversideArt}=await import('../src/scene-artwork.mjs');
 const {sceneReference,sceneReferenceFits}=await import('../src/scene-references.mjs');
 const {projectVisualRows,mediaResponse}=await import('../src/visual-projection.mjs');
 let searches=0;
 service.referenceImages={search:async()=>{searches++;return {results:[]};}};
 ctx.ooc=false;
 for(const [id,row] of riversideArt){
   const subject={kind:'scene',id,label:row.label};
   ctx.state.scene={id,locationId:id,name:row.label};
   ctx.evidence={sources:[],outcomes:[]};
   const result=await executeVisualTool(service,ctx,'search_visuals',{kind:'scene',query:row.label});
   assert.equal(result.results[0].id,row.asset.id);
   assert.equal(sceneReference({...subject,label:'Elsewhere'}),null);
   assert.equal(sceneReferenceFits(row.asset,{...subject,id:'other'}),false);
   ctx.evidence.outcomes.push({kind:'visual-unavailable',schemaVersion:1,subjects:[subject],reason:'No external match.'});
   assertVisualCoverage(service,ctx,'The water is quiet.');
   assertVisualCoverage(service,ctx,'The water is quiet.');
   assert.equal(ctx.evidence.outcomes.length,1);
   assert.equal(publicVisualAttachments(ctx.evidence)[0].sha256,row.asset.sha256);
   const saved=store.getMedia('one',row.asset.sha256);
   assert.equal(saved.data,null);
   assert.equal(new URL(saved.asset.streamUrl).hostname,'upload.wikimedia.org');
   assert.throws(()=>store.putMedia('one',{asset:{...saved.asset,sha256:'0'.repeat(64)},data:null}),{code:'MEDIA_INVALID'});
 }
 assert.equal(searches,0);
 const subject={kind:'scene',id:'slip',label:'River slip'};
 ctx.evidence={sources:[],outcomes:[{kind:'visual-unavailable',schemaVersion:1,subjects:[subject,{id:'clerk',kind:'person',label:'Clerk'}],reason:'No images.'}]};
 commit(store,ctx);
 const row=projectVisualRows(store,'one',store.history('one')).at(-1);
 assert.equal(row.visuals.length,1);
 assert.equal(row.visualNotices.length,1);
 assert.equal(mediaResponse(store,'one',new Request(row.visuals[0].url,{method:'HEAD'})).status,200);
 assert.equal((await mediaResponse(store,'one',new Request(row.visuals[0].url))).status,404);
});
test('curated portrait links require selection, remain bound and never replace an approved likeness',async t=>{
 const {service,ctx,store}=setup(t);
 const {sceneReference}=await import('../src/scene-references.mjs');
 assert.ok(sceneReference({id:'atlas.north-quay.182513b3',kind:'scene',label:'North Quay, Orsaven'}));
 ctx.state.known.actors.push({id:'worker',name:'Worker'});
 let searches=0;
 service.referenceImages={search:async()=>{searches++;return {results:[]};}};
 const search=query=>executeVisualTool(service,ctx,'search_visuals',{kind:'person',query});
 const result=await search('older woman with weathered face and grey hair');
 assert.equal(searches,0);
 assert.equal(result.results.length,1);
 assert.equal(store.listMedia('one').length,0);
 const subject={id:'worker',kind:'person',label:'Worker'};
 const assetId=result.results[0].id;
 await assert.rejects(show(service,ctx,{id:'ari',kind:'person',label:'Ari'},assetId),{code:'VISUAL_CANONICAL_REQUIRED'});
 await show(service,ctx,subject,assetId);
 assert.deepEqual(store.listMedia('one')[0].depicts,[subject]);
 assert.equal(store.getMedia('one',store.listMedia('one')[0].sha256).data,null);
 ctx.state.known.actors.push({id:'neighbor',name:'Neighbor'});
 await assert.rejects(show(service,ctx,{id:'neighbor',kind:'person',label:'Neighbor'},assetId),{code:'VISUAL_SOURCE_INVALID'});
 assert.equal((await search('bearded merchant working at a ledger')).results.length,1);
 assert.equal((await search('young merchant with a ledger')).results.length,0);
 assert.equal(searches,1);
});
test('a long trade portrait brief uses a single short collection query and stays subject to review',async t=>{
 const {service,ctx}=setup(t);
 const queries=[];
 service.referenceImages={search:async q=>{queries.push(q);return {results:[]};}};
 const result=await executeVisualTool(service,ctx,'search_visuals',{kind:'person',query:'Medieval scribe with a quill at work behind a desk'});
 assert.deepEqual(queries,['scribe writing painting']);
 assert.equal(result.results.length,0);
});
test('the glasshouse yard works offline and only visible introductions require art',async t=>{
 const {service,ctx,store}=setup(t);
 ctx.ooc=false;ctx.state.scene={id:yard.id,name:yard.label};ctx.base=structuredClone(ctx.state);
 assertVisualCoverage(service,ctx,'You hear a man whisper. A glass-covered skeleton Iven described might be nearby.');
 const images=publicVisualAttachments(ctx.evidence);
 assert.equal(images.length,1);assert.equal(images[0].subjects[0].id,yard.id);
 assert.ok(store.getMedia('one',images[0].sha256));assert.equal(visualNotes(ctx.evidence).length,0);
 assert.throws(()=>assertVisualCoverage(service,ctx,'A glass-covered skeleton steps into view.'),e=>e.code==='VISUAL_REVIEW_REQUIRED');
 assert.equal(store.events('one').length,0);
});
test('old glasshouse and unseen-subject notices recover on read without modifying the campaign',async t=>{
 const {projectVisualRows,mediaResponse}=await import('../src/visual-projection.mjs');
 const {store,ctx}=setup(t);
 ctx.evidence.outcomes=[
  {schemaVersion:1,kind:'visual-unavailable',subjects:[yard],reason:'No matching reference image was available for the old kiln yard.'},
  {schemaVersion:1,kind:'visual-unavailable',subjects:[{kind:'person',id:'illustration:x',label:'man'},{kind:'creature',id:'illustration:y',label:'glass-covered skeleton'}],reason:'No fitting reference art was available for the unseen speaker or the glass-covered skeleton Iven described.'}
 ];
 commit(store,ctx);
 const before=store.request('one','picture-1'),row=projectVisualRows(store,'one',store.history('one')).at(-1);
 assert.equal(row.visuals.length,1);assert.equal(row.visualNotices.length,0);
 assert.equal(mediaResponse(store,'one',new Request(row.visuals[0].url)).status,200);
 assert.equal(mediaResponse(store,'two',new Request(row.visuals[0].url)).status,404);
 assert.equal(store.listMedia('one').length,0);assert.deepEqual(store.request('one','picture-1'),before);
});
test('web art streams after restart and export without saving raster bytes or displaying a changed source',async t=>{
 const {ReferenceImages,inspectReferenceRaster}=await import('../src/reference-images.mjs');
 const {collectWebImages}=await import('../src/web-images.mjs');
 const {safeVisualSource,mediaResponse,mediaURL}=await import('../src/visual-projection.mjs');
 const {service,store,ctx,dir}=setup(t);ctx.ooc=false;
 const data=readFileSync(new URL('../src/scene-art/PitkinRuinsManchesterCT.png',import.meta.url));
 service.referenceImages=new ReferenceImages({cacheDir:join(dir,'web-cache')});
 const queries=[];service.referenceImages.search=async q=>{queries.push(q);return {results:[]};};
 service.referenceImages.webCandidates=(rows,q,k,signal)=>collectWebImages(rows,q,k,signal,inspectReferenceRaster,async()=>({data,mediaType:'image/png'}));
 service.referencePreview=async()=>({jpeg:Buffer.from('test'),light:'dark',framing:'wide'});
 let choice=[],web=0;
 const source='https://art.example.org/page';
 service.provider={
  searchReferenceImages:async({query})=>{web++;return {status:'results',results:[{type:'image_result',image_url:'https://cdn.example.org/a.png',source_website_url:source}]};},
  reviewImages:async()=>({status:'reviewed',matches:choice})
 };
 const search=query=>executeVisualTool(service,ctx,'search_visuals',{kind:'scene',query});
 await search('https://example.org/private');assert.equal(web,0);
 const rejected=await search('abandoned kiln yard');
 assert.equal(queries.length,2);assert.equal(rejected.results.length,0);assert.equal(store.listMedia('one').length,0);
 choice=[1];
 const found=await search('old stone port');
 assert.equal(found.results.length,1);assert.doesNotMatch(JSON.stringify(found),/example\.org/);
 assert.equal(ctx.evidence.sources.at(-1).web.approved,1);
 await show(service,ctx,scene,found.results[0].id);commit(store,ctx);
 const [image]=publicVisualAttachments(ctx.evidence);assert.equal(image.sourceUrl,source);
 // A non-collection host must remain valid in the campaign media index.
 assert.equal(store.listMedia('one')[0].sourceUrl,source);
 const {projectAtlasImages}=await import('../src/visual-projection.mjs');
 const page=projectAtlasImages(store,'one',{scene:ctx.state.scene,transcript:store.history('one')},null);
 assert.equal(page.scene.illustration.url,'sdnd://app/media/'+image.sha256);
 assert.equal(page.transcript.at(-1).visuals[0].sourceUrl,source);
 assert.equal(safeVisualSource(store.getMedia('one',image.sha256).asset),source);
 const file=join(dir,'web.sdndsave');store.exportCampaign('one',file);
 assert.equal(store.getMedia('one',image.sha256).data,null);
 assert.equal(existsSync(join(dir,'web-cache','images')),false);
 const contents=readFileSync(file,'utf8');
 assert.equal(JSON.parse(contents).payload.media_assets[0].data_base64,'');
 assert.equal(contents.includes(data.toString('base64')),false);
 const imported=store.importCampaign(file);assert.equal(store.getMedia(imported.id,image.sha256).data,null);
 assert.equal(store.listMedia(imported.id)[0].sourceUrl,source);
 assert.equal(store.events('one').length,0);assert.equal(web,2);
 store.close();const reopened=new CampaignStore(dir,{readOnly:true});
 try{
  assert.equal(reopened.listMedia('one')[0].sourceUrl,source);
  assert.equal(reopened.listMedia(imported.id)[0].sourceUrl,source);
  assert.equal(reopened.listMedia('two').length,0);
  let loads=0;
  const fresh=new ReferenceImages({cacheDir:join(dir,'new-session')});
  fresh.webCandidates=(rows,q,k,signal)=>{
    loads++;
    assert.equal(rows[0].source_website_url,source);
    assert.equal(rows[0].image_url,'https://cdn.example.org/a.png');
    return service.referenceImages.webCandidates(rows,q,k,signal);
  };
  const view=(images=fresh,id=imported.id,method='GET',active)=>mediaResponse(reopened,id,new Request(mediaURL(image.sha256),{method}),images,active);
  assert.equal((await view(fresh,'two')).status,404);
  assert.equal((await view(fresh,imported.id,'HEAD')).status,200);
  assert.equal(loads,0);
  const [card,lightbox]=await Promise.all([view(),view()]);
  assert.equal(loads,1);
  assert.equal(card.status,200);assert.equal(lightbox.status,200);
  assert.match(card.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await card.arrayBuffer()),data);
  assert.equal((await view(fresh,imported.id,'GET',()=>false)).status,404);
  assert.equal((await view({load:async()=>{throw Error('offline');}})).status,404);
  const altered=Buffer.from(data);altered[altered.length-8]^=1;
  assert.equal((await view({load:async()=>({data:altered})})).status,404);
  assert.equal(existsSync(join(dir,'new-session','images')),false);
 }finally{reopened.close()}
});

test('the same portrait appears once per reply and keeps the named subject in current and historical views',async t=>{
 const {store,ctx,service}=setup(t);
 const {projectVisualRows}=await import('../src/visual-projection.mjs');
 const asset=store.putMedia('one',{asset:{...common,kind:'person',name:'Portrait',subject:'woman'},data:png});
 const attached={kind:'visual',schemaVersion:1,asset,referenceOnly:true};
 const older={...attached,subjects:[{id:'illustration:woman',label:'middle-aged woman',kind:'person'}],caption:'The middle-aged woman.'};
 const named={...attached,subjects:[{id:'known.fenn',label:'Martha Fenn',kind:'person'}],caption:'Martha Fenn keeps the accounts.'};
 ctx.evidence.outcomes=[older,named];commit(store,ctx);
 const historical=projectVisualRows(store,'one',store.history('one')).at(-1);
 assert.equal(historical.visuals.length,1);assert.equal(historical.visuals[0].alt,'Martha Fenn');
 const ordered=publicVisualAttachments({outcomes:[named,older]});
 const current=projectVisualRows(store,'one',[{role:'assistant',visuals:ordered}]);
 assert.deepEqual(current[0].visuals,historical.visuals);
 assert.equal(store.request('one','picture-1').result.evidence.outcomes.length,2);
});

test('a named introduction and an explicit alias do not request a second portrait, a different woman still does',async t=>{
 const {service,ctx}=setup(t);ctx.ooc=false;
 ctx.state.world.actors.push({id:'known.fenn',name:'Martha Fenn',visible:true});
 ctx.state.known.actors.push({id:'known.fenn',name:'Martha Fenn'});
 for(const draft of ['Martha Fenn, a middle-aged woman, checks the daybook.','A middle-aged woman named Martha Fenn looks up.']){
  assert.throws(()=>assertVisualCoverage(service,ctx,draft),{code:'VISUAL_REVIEW_REQUIRED'});
  assert.deepEqual(visualRequirements(service,ctx).filter(s=>s.kind==='person').map(s=>s.label),['Martha Fenn']);
 }
 assert.throws(()=>assertVisualCoverage(service,ctx,'Martha Fenn greets another woman.'),{code:'VISUAL_REVIEW_REQUIRED'});
 assert.equal(visualRequirements(service,ctx).filter(s=>s.kind==='person').length,2);
});

test('scene art comes only from the same location and campaign and excludes maps and portraits',async t=>{
 const {store,ctx,service,snapshot}=setup(t);
 const {projectAtlasImages}=await import('../src/visual-projection.mjs');
 ctx.ooc=false;ctx.state.scene={id:yard.id,name:yard.label};
 assertVisualCoverage(service,ctx,'Wind across the stone.');
 commit(store,ctx);
 const project=(id,place)=>projectAtlasImages(store,id,{scene:place,transcript:store.history(id),atlas:{maps:[]}},snapshot).scene.illustration;
 const illustration=project('one',ctx.state.scene);assert.equal(illustration.sha256,ctx.evidence.outcomes[0].asset.sha256);
 assert.match(illustration.url,/^sdnd:\/\/app\/media\//);
 assert.equal(project('one',{...ctx.state.scene,id:'other'}),undefined);
 assert.equal(project('one',{...ctx.state.scene,name:'Different site'}),undefined);
 assert.equal(project('two',ctx.state.scene),undefined);
 assert.equal(store.events('one').length,0);
});

test('all three web pictures receive review before an unrelated archive picture can crowd one out',async t=>{
 const {store,ctx,service}=setup(t);
 const staged=[1,2,3].map(i=>({asset:{id:'web:test-'+i,provider:'openai-web',sha256:String(i).repeat(64),bytes:1000,width:600,height:400,referenceOnly:true,kind:'scene',name:'Web image reference',subject:'medieval waterworks'},data:Buffer.from([i])}));
 service.referenceImages={
   search:async()=>({results:[{...common,bytes:1000,width:600,height:400}]}),
   webCandidates:async()=>staged,pinReviewedWeb:()=>{}
 };
 service.provider={searchReferenceImages:async()=>({status:'results',results:staged}),reviewImages:async({thumbnails})=>({status:'reviewed',matches:thumbnails[2]?.[0]===3?[3]:[]})};
 service.referencePreview=async row=>({jpeg:row.data,light:'dark',framing:'wide'});
 const r=await executeVisualTool(service,ctx,'search_visuals',{kind:'scene',query:'medieval waterworks'});
 assert.deepEqual(r.results.map(x=>x.id),['web:test-3']);
 assert.deepEqual(r.review.matches,['web:test-3']);
 assert.equal(store.listMedia('one').length,0);
});

test('undiscovered cities stay hidden through OOC, search, legacy evidence and re-opened cache paths',async t=>{
 const {knownAtlasAssets,mediaResponse,mediaURL,projectVisualRows,safeVisualSource}=await import('../src/visual-projection.mjs');
 const f=setup(t),hidden=state('hidden');
 hidden.known.locations=[{id:'district.orsaven.quay',name:'North Quay',kind:'district',parentId:'orsaven',mapId:'atlas-orsaven'}];
 hidden.scene.city='Orsaven'; // private source field outside the public scene
 f.store.create(hidden);
 const asset={...atlas,sourceUrl:'https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/'+atlas.sourceCommit+'/atlas/orsaven.png'};
 f.store.putMedia(hidden.id,{asset,data:png});
 const old={kind:'visual',schemaVersion:1,asset,subjects:[reference],caption:'City plan',referenceOnly:true};
 const notice={kind:'visual-unavailable',schemaVersion:1,subjects:[reference],reason:'Missing city plan.'};
 commit(f.store,{...f.ctx,id:hidden.id,evidence:{sources:[],outcomes:[old,notice]}});
 f.store.close();
 const store=f.open(),view=store.load(hidden.id);
 let remote=0;
 const service={store,referenceImages:{search:async()=>{remote++;return {results:[]};}}};
 for(const ooc of [false,true]){
  const ctx={...f.ctx,id:hidden.id,state:view,base:view,ooc,evidence:{sources:[],outcomes:[]}};
  assert.deepEqual(knownAtlasAssets(view,f.snapshot),[]);
  for(const kind of ['city-map',null,'reference']){
   const result=await executeVisualTool(service,ctx,'search_visuals',{query:'Orsaven',kind});
   assert.deepEqual(result.results,[]);
   if(ooc)await assert.rejects(executeVisualTool(service,ctx,'visual_unavailable',{subjects:[result.reference],reason:'No image.'}),{code:'VISUAL_SUBJECT_PRIVATE'});
  }
  await assert.rejects(show(service,ctx),{code:'VISUAL_SUBJECT_PRIVATE'});
  await assert.rejects(executeVisualTool(service,ctx,'visual_unavailable',{subjects:[reference],reason:'No image.'}),{code:'VISUAL_SUBJECT_PRIVATE'});
  assert.deepEqual(ctx.evidence.outcomes,[]);
 }
 assert.equal(remote,0);assert.equal(f.networkLoads(),0);
 assert.equal(mediaResponse(store,hidden.id,new Request(mediaURL(asset.sha256))).status,404);
 assert.equal(safeVisualSource(asset,store,hidden.id),null);
 const evidence=store.request(hidden.id,'picture-1').result.evidence;
 assert.deepEqual(publicVisualAttachments(evidence,view),[]);assert.deepEqual(visualNotes(evidence,view),[]);
 assert.equal(projectVisualRows(store,hidden.id,store.history(hidden.id)).at(-1).visuals?.length||0,0);
 const fromPage=[{role:'assistant',visuals:publicVisualAttachments(evidence),visualNotices:visualNotes(evidence)}];
 const row=projectVisualRows(store,hidden.id,fromPage).at(-1);
 assert.deepEqual(row.visuals,[]);assert.deepEqual(row.visualNotices,[]);
 assert.deepEqual(store.request(hidden.id,'picture-1').result.evidence.outcomes,[old,notice]);
 assert.deepEqual(store.load(hidden.id),hidden);assert.equal(store.events(hidden.id).length,0);
});

test('a discovered city remains a navigation reference and cannot satisfy a scene illustration',async t=>{
 const {service,ctx,store}=setup(t);
 ctx.ooc=false;
 const result=await executeVisualTool(service,ctx,'search_visuals',{kind:'scene',query:'Orsaven'});
 assert.deepEqual(result.results,[]);
 await show(service,ctx);
 await assert.rejects(show(service,ctx,scene),{code:'VISUAL_INVALID'});
 const stale={...ctx.evidence.outcomes[0],subjects:[scene]};
 ctx.evidence.outcomes.push(stale);
 assert.equal(publicVisualAttachments(ctx.evidence,ctx.state).length,1);
 assert.throws(()=>assertVisualCoverage(service,ctx,'The rain stops.'),{code:'VISUAL_REVIEW_REQUIRED'});
 commit(store,ctx);
 const next={...ctx,evidence:{sources:[],outcomes:[]}};
 assert.deepEqual(visualRequirements(service,next),[scene]);
 assert.equal(store.events('one').length,0);
});

test('scene art cannot change kind or site using an old candidate or a cached ID',async t=>{
 const {sceneReference}=await import('../src/scene-references.mjs');
 const {service,ctx,store}=setup(t);
 const art=sceneReference(yard);store.putMedia('one',art);
 ctx.ooc=false;
 ctx.state.known.actors.push({id:'eli',name:'Eli'});
 const person={kind:'person',id:'eli',label:'Eli'};
 for(const subject of [person,scene]){
  const search=await executeVisualTool(service,ctx,'search_visuals',{query:art.asset.subject,kind:subject.kind});
  assert.deepEqual(search.results,[]);
  await assert.rejects(show(service,ctx,subject,art.asset.id),{code:'VISUAL_UNAVAILABLE'});
 }
 service.referenceImages={search:async()=>({results:[common]}),load:async()=>({asset:common,data:png})};
 await executeVisualTool(service,ctx,'search_visuals',{kind:'scene',query:'quay'});
 ctx.state.scene={id:'landing',name:'Landing'};
 const landing={kind:'scene',id:'landing',label:'Landing'};
 await assert.rejects(show(service,ctx,landing,common.id),{code:'VISUAL_UNAVAILABLE'});
 assert.deepEqual(ctx.evidence.outcomes,[]);
 assert.equal(store.listMedia('one').length,1);
});

test('a portrait keeps its actor identity across a name change, restart and portable import',async t=>{
 const f=setup(t),record=state('people');
 record.known.actors=[{id:'eli',name:'The clerk'},{id:'wen',name:'Wen'}];
 record.world.actors=record.known.actors.map(actor=>({...actor,visible:true,locationId:'quay'}));
 f.store.create(record);
 const portrait={...common,name:'A clerk',kind:'person',subject:'clerk at a desk'};
 const service={store:f.store,referenceImages:{search:async()=>({results:[portrait]}),load:async()=>({asset:portrait,data:png})}};
 const ctx={...f.ctx,id:record.id,state:f.store.load(record.id),base:f.store.load(record.id),ooc:false};
 await executeVisualTool(service,ctx,'search_visuals',{query:'clerk at a desk',kind:'person'});
 const clerk={kind:'person',id:'eli',label:'The clerk'};
 await show(service,ctx,clerk,portrait.id);
 assert.deepEqual(f.store.listMedia(record.id)[0].depicts,[clerk]);
 commit(f.store,ctx);
 const backup=join(f.dir,'portraits.sdndsave');f.store.exportCampaign(record.id,backup);f.store.close();
 const store=f.open(),imported=store.importCampaign(backup);
 for(const id of [record.id,imported.id]){
  const state=store.load(id),next={...ctx,id,state,base:store.load(id),evidence:{sources:[],outcomes:[]}};
  state.known.actors[0].name='Eli';
  const found=await executeVisualTool({store},next,'search_visuals',{query:'Eli',kind:'person'});
  assert.equal(found.results[0].id,portrait.id);
  await show({store},next,{...clerk,label:'Eli'},portrait.id);
  await assert.rejects(show({store},next,{kind:'person',id:'wen',label:'Wen'},portrait.id),{code:'VISUAL_UNAVAILABLE'});
  assert.equal(next.evidence.outcomes.length,1);
  assert.equal(store.events(id).length,0);
 }
});

test('a deferred scene can be retried through chat after restart without replaying play or repeating warnings',async t=>{
 const f=setup(t);f.ctx.ooc=false;
 const before=f.store.load('one');
 assert.equal(assertVisualCoverage(f.service,f.ctx,'Rain falls.',2).complete,true);
 assert.equal(f.ctx.evidence.outcomes[0].status,'deferred');
 commit(f.store,f.ctx,'deferred');
 f.store.close();
 const store=f.open(),service={store,referenceImages:{search:async()=>({results:[common]}),load:async()=>({asset:common,data:png})}};
 const next={...f.ctx,state:store.load('one'),base:store.load('one'),evidence:{sources:[],outcomes:[]}};
 assert.deepEqual(visualRequirements(service,next),[scene]);
 assert.equal(assertVisualCoverage(service,next,'The rain continues.').complete,true);
 assert.deepEqual(next.evidence.outcomes,[]);
 next.ooc=true;next.request={input:'OOC: Please try the quay picture again.'};
 const result=await executeVisualTool(service,next,'search_visuals',{kind:'scene',query:'quay'});
 assert.deepEqual(result.requiredSubjects,[scene]);assert.equal(result.results[0].id,common.id);
 await show(service,next,scene,common.id);
 assert.equal(next.evidence.outcomes[0].status,'delivered');
 commit(store,next,'retry');
 assert.equal(store.request('one','deferred').result.evidence.outcomes[0].status,'deferred');
 assert.deepEqual(visualRequirements(service,{...next,ooc:false,evidence:{sources:[],outcomes:[]}}),[]);
 assert.deepEqual(store.load('one'),before);assert.equal(store.events('one').length,0);
 const moved=store.load('one');moved.scene={id:'new-quay',name:'North Quay'};
 const elsewhere={...next,state:moved,evidence:{sources:[],outcomes:[]}};
 const wrong=await executeVisualTool({store},elsewhere,'search_visuals',{kind:'scene',query:'quay'});
 assert.deepEqual(wrong.results,[]);
 await assert.rejects(show({store},elsewhere,{...scene,id:'new-quay'},common.id),{code:'VISUAL_UNAVAILABLE'});
});
