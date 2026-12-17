// Verify actual packaged seed files after npm run build. With no arguments this
// exercises public GitHub over HTTPS. For an isolated environment supply a
// separately verified immutable Git checkout and its exact channel revision.
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {WorldRepository,WORLD_REPOSITORY} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {VisualRepository} from '../src/visual-repository.mjs';
import {CampaignStore} from '../src/store.mjs';
import {currentWorldPin,releaseSelection,ReferenceReleases,restoreRelease} from '../src/shared-release.mjs';

const release=fileURLToPath(new URL('../release-content/',import.meta.url));
const root=mkdtempSync(join(tmpdir(),'sdnd-released-'));
const channel='desktop/shared-references',id='release-test';
const store=new CampaignStore(join(root,'saves'));
const calls=[],args=process.argv.slice(2);
let transport='live GitHub HTTPS',offline=false;
let localRead;
if(args[0]==='--readback'){
  const ref=args[2];
  assert.match(ref,/^[a-f0-9]{40}$/);
  const cwd=resolve(args[1]);
  const git=(...params)=>execFileSync('git',params,{cwd,maxBuffer:12*1024*1024});
  assert.equal(git('rev-parse',ref+'^{commit}').toString().trim(),ref);
  transport='isolated transport with actual Git readback '+ref;
  localRead=url=>{
    if(url==='https://api.github.com/repos/'+WORLD_REPOSITORY+'/commits/'+encodeURIComponent(channel))return new Response(JSON.stringify({sha:ref}));
    const prefix='https://raw.githubusercontent.com/'+WORLD_REPOSITORY+'/'+ref+'/desktop/release-content/';
    const filename=url.slice(prefix.length);
    if(!url.startsWith(prefix))return fetch(url,{redirect:'error'}); // separate atlas verification
    assert.ok(['shared-changes.json.gz','shared-release.json'].includes(filename));
    return new Response(git('show',ref+':desktop/release-content/'+filename));
  };
}
async function fetchImpl(url,options){
  assert.equal(options.method,'GET');
  assert.equal(options.redirect,'error');
  if(offline)throw new Error('This test is offline');
  const start=performance.now();
  const response=await (localRead?localRead(url):fetch(url,options));
  calls.push({request:new URL(url).pathname,ms:Math.round(performance.now()-start),status:response.status});
  return response;
}
function environment(name) {
  const options=kind=>({seedPath:join(release,kind+'.seed.json'),cacheDir:join(root,name,kind),fetchImpl});
  return {store,worldRepository:new WorldRepository(options('world-repository')),projectGuidance:new ProjectGuidance(options('project-guidance')),visualRepository:new VisualRepository(options('visual-repository'))};
}
const client=env=>new ReferenceReleases(env.worldRepository,env.projectGuidance,{channel,visual:env.visualRepository});
try{
  const env=environment('first'),releases=client(env);
  const example={schemaVersion:1,id,name:'Release fixture',revision:0,content:{id:'fixture',version:'1',sha256:'0'.repeat(64)},
    rules:{edition:'2014'},clock:{day:1,minute:480},pendingDecision:'Fixture decision',character:{id:'hero',name:'Fixture',hp:12},
    scene:{mapId:'map',markers:[]},known:{facts:[]},world:{},combat:null};
  store.create(example);
  const start=performance.now(),review=await releases.preview(store,id);
  assert.ok(review.available,review.message);
  assert.equal(releaseSelection(store,id),null);
  const preview=performance.now()-start;
  await releases.adopt(store,id,review.token);
  const adopted=performance.now()-start-preview;
  const pin=currentWorldPin(store,id);
  const exact=await env.worldRepository.open({...pin,offline:true});
  assert.ok(exact.status().complete);
  const updates=Object.keys(exact.index.editions);
  for(const path of updates){
    const r=await exact.read(path,{sharedOnly:true});
    assert.equal(r.source.sha256,exact.index.editions[path].sha256);
    assert.equal(r.source.commit,pin.commit);
  }
  const exported=join(root,'fixture.solo');store.exportCampaign(id,exported);
  const restored=store.importCampaign(exported);
  const fresh=environment('cold');
  await restoreRelease(fresh,restored.id);
  assert.deepEqual((await fresh.worldRepository.open({...pin,offline:true})).pin,pin);
  offline=true;
  const restarted=environment('first');
  await restoreRelease(restarted,id);
  const previous=client(restarted);
  const back=await previous.preview(store,id,{rollback:true});
  await previous.adopt(store,id,back.token);
  assert.equal(currentWorldPin(store,id).commit,review.from);
  assert.deepEqual(store.load(id),example);assert.equal(store.events(id).length,0);
  console.log(JSON.stringify({transport,review:{sequence:review.sequence,source:review.to,publication:review.channel,changes:review.changes},
    scopedUpdatesRead:updates.length,previewMs:Math.round(preview),adoptionMs:Math.round(adopted),
    recovery:'restored independent portable save, reopened and rolled back offline',calls},null,2));
}finally{store.close();rmSync(root,{recursive:true,force:true});}
