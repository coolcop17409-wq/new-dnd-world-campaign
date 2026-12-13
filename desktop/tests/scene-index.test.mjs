import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sceneLeads} from '../src/local-research.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {WorldRepository,gitBlobHash} from '../src/world-retrieval.mjs';
import {VisualRepository} from '../src/visual-repository.mjs';
import {sharedText,digestText} from '../src/shared-projection.mjs';
const dir=fileURLToPath(new URL('../release-content/',import.meta.url));
const state={world:{actors:[],schemes:[],locations:[]},known:{quests:[]},scene:{locationId:'atlas.north-quay.182513b3'},clock:{day:1,minute:10}};
const temp=t=>{const p=realpathSync(mkdtempSync(join(tmpdir(),'scene-index-')));t.after(()=>rmSync(p,{force:true,recursive:true}));return p;};
const fail=()=>{throw Error('Offline only');};
async function exercise(t,release=false){
 const create=(T,n)=>new T({cacheDir:temp(t),fetchImpl:fail,...(release?{seedPath:join(dir,n+'.seed.json')}:{})});
 const world=create(WorldRepository,'world-repository'),snap=await world.open({offline:true});
 const g=await create(ProjectGuidance,'project-guidance').snapshot();
 const v=await create(VisualRepository,'visual-repository').snapshot();
 assert.equal(v.catalogue().length,35);
 for(const path of g.sourceReferences.map(r=>r.path)){
   const page=g.read(path,{sharedOnly:true});
   assert.doesNotMatch(page.text,/\b(?:Valenthia|Cirren|Fenar|Mara Venn|Day\s*\d+)\b/i);
   assert.ok(page.sourceReferences[0].projection);
 }
 const before=structuredClone(state);
 const a=await sceneLeads(snap,state,null,'city','The Five Broken Crowns');
 assert.equal(a.atlasAsset,'atlas:city:orsaven');
 assert.ok(a.candidates.find(c=>c.id==='city-orsaven-v1')?.rootAndDirectBlobsVerified,JSON.stringify(a.candidates));
 assert.ok(a.candidates.some(c=>c.scope==='global'));
 assert.ok(a.candidates.some(c=>c.id==='regional-or-os-or-a-v1'&&c.rootAndDirectBlobsVerified));
 assert.ok(a.candidates.some(c=>c.scope==='continental'));
 assert.deepEqual(a.trackIds,['OR-C01','OR-C02','OR-C03']);
 const b=await sceneLeads(snap,state,'city.orsaven.site.existing-040');
 assert.equal(b.hierarchy[0].name,'Orsaven / North Quay Glazier');
 const elf=await sceneLeads(snap,state,'Ilarath');
 assert.deepEqual(elf.hierarchy.map(r=>r.name),['Ilarath','Ilvaran','Orath']);
 const c=await sceneLeads(snap,state,'geo.polity.ilvaran');
 assert.equal(c.hierarchy[0].kind,'state');
 assert.notEqual(c.atlasAsset,'atlas:city:ilarath');
 assert.deepEqual(state,before);
 const read=await snap.read('content/city-maps/orsaven.json',{sharedOnly:true,startLine:1617,endLine:1700});
 assert.ok(read.source.projection);
 assert.equal(read.source.offsetBasis,'scoped edition');
 assert.equal(new URL(read.source.url).hash,'','Scoped line numbers cannot be used as links into the longer original owner.');
 assert.doesNotMatch(read.text,/Known history|Valenthia|Day\s*\d+/i);
 await assert.rejects(snap.read('prep/dm-only/adventures/campaign-arcs.md',{sharedOnly:true}),{code:'WORLD_SCOPE_DENIED'});
 const exact=await snap.read('content/adventure-templates/city-v1/orsaven.md',{sharedOnly:true});
 assert.equal(exact.source.gitBlob,'417733d50ac1e9aa33460795b89a8a246dbda94d');
 const results=[];
 for(const [q,owner]of [['North Quay Glazier','content/city-maps/orsaven.json'],['city.orsaven.site.existing-040','content/city-maps/orsaven.json'],['Ilarath','content/city-maps/ilarath.json'],['geo.polity.ilvaran','world/politics/elves-underdark.md'],['The Five Broken Crowns','content/adventure-templates/continental-v1/global-great-wyrms.md']]){
   const match=await snap.search(q,{sharedOnly:true,state});
   const rank=match.results.findIndex(r=>r.path===owner)+1;
   results.push([q,rank]);assert.ok(rank&&rank<=3,JSON.stringify([q,match.results.map(r=>r.path)]));
   const hit=match.results[rank-1];const doc=await snap.document(snap.index.entries.find(e=>e.path===owner),true);
   assert.equal(new URL(hit.source.url).hash,doc.projection?'':'#L'+hit.source.startLine);
   assert.equal(digestText(doc.text),hit.source.sha256);
   assert.equal(doc.text.slice(hit.source.startChar,hit.source.endChar),hit.excerpt);
   assert.equal(snap.index.entries.find(e=>e.path===owner).gitBlob,hit.source.gitBlob);
 }
 console.log('Source ranking',results,a.candidates.map(c=>[c.id,c.rootAndDirectBlobsVerified]));
 if(release){
  for(const [path,doc]of snap.documents){
    assert.doesNotMatch(doc.text,/\b(?:Valenthia|Cirren|Fenar|Mara Venn|Day\s*\d{2,})\b|known history:/i,path);
    if(!doc.projection)assert.equal(gitBlobHash(Buffer.from(doc.text)),snap.index.entries.find(e=>e.path===path).gitBlob);
  }
  console.log('Shared release',Object.keys(world.projections).length,'projections,', [...snap.documents.values()].filter(d=>d.text).length,'readable shared docs');
 }
}
test('real GitHub sources resolve aliases, cities, track dependencies and scoped rankings',t=>exercise(t));
if(process.env.SDND_TEST_RELEASE==='1')test('shipping reference pack restores offline with the same ranks',t=>exercise(t,true));
test('personal evidence cannot be discovered via an offset into a mixed record',()=>{
 assert.equal(sharedText('world/politics/fable.md','Neutral\nValenthia personally acquired 300 crowns.\nNeutral'),'Neutral\n\nNeutral');
 assert.equal(sharedText('prep/dm-only/adventures/campaign-arcs.md','secret'),'');
});
