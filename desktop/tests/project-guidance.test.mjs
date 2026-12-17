import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,symlinkSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {ProjectGuidance,GUIDANCE_PATHS,GUIDANCE_REPOSITORY,makeGuidancePack} from '../src/project-guidance.mjs';

const seed=JSON.parse(readFileSync(new URL('../content/project-guidance.seed.json',import.meta.url),'utf8'));
const git=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
function temp(t){const dir=mkdtempSync(join(tmpdir(),'sdnd-guidance-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
function updated(){const sources=structuredClone(seed.sources),row=sources.find(r=>r.path==='AGENTS.md');row.text=row.text.replace('DM voice:','Keep every new ordinary character independent.\n\nDM voice:');row.gitBlob=git(Buffer.from(row.text));return makeGuidancePack({commit:'a'.repeat(40),tree:'b'.repeat(40),sources});}
function remote(pack,{corrupt=null,redirect=false}={}){
 const calls=[];return {calls,fetchImpl:async(url,options)=>{
  calls.push({url,options});const prefix='https://api.github.com/repos/'+GUIDANCE_REPOSITORY;
  let body;
  if(url.startsWith(prefix+'/commits/'))body=JSON.stringify({sha:pack.commit,commit:{tree:{sha:pack.tree}}});
  else if(url===prefix+'/git/trees/'+pack.tree+'?recursive=1')body=JSON.stringify({sha:pack.tree,truncated:false,tree:pack.sources.map(row=>({path:row.path,type:'blob',mode:'100644',sha:row.gitBlob,size:row.bytes}))});
  else{const row=pack.sources.find(r=>url==='https://raw.githubusercontent.com/'+GUIDANCE_REPOSITORY+'/'+pack.commit+'/'+r.path);assert.ok(row,'Unexpected request '+url);body=row.text+(row.path===corrupt?'corruption':'');}
  const response=new Response(body,{status:200});if(redirect)Object.defineProperty(response,'url',{value:'https://other.invalid/source'});return response;
 }};
}

test('bundled guidance verifies all original bytes, scopes behavior to any character and remains offline',async t=>{
 let calls=0;const repo=new ProjectGuidance({cacheDir:temp(t),fetchImpl:async()=>{calls++;throw new Error('No network expected');}}),s=await repo.snapshot();
 assert.equal(calls,0);assert.equal(s.pin.commit,seed.commit);assert.equal(s.sourceReferences.length,GUIDANCE_PATHS.length);assert.ok(s.instructions.length<16000);
 assert.doesNotMatch(s.instructions,/\b(?:V|Valenthia|Mara|Fenar|Cirren|Elara|Soulknife|Reborn)\b/);
 assert.match(s.instructions,/player character of THIS local campaign/);assert.match(s.instructions,/single atomic local SQLite/);assert.match(s.instructions,/never through real-world maintenance/);
 assert.match(s.instructions,/search_visuals/);assert.match(s.instructions,/show_visual/);assert.match(s.instructions,/visual_unavailable/);assert.match(s.instructions,/No invented or fudged rolls/);assert.match(s.instructions,/Never import 2024/);
 for(const source of seed.sources){let text='',start=0;do{const r=s.read(source.path,{start,maxChars:1379});text+=r.text;start=r.nextStart;}while(start!==null);assert.equal(text,source.text);assert.equal(git(Buffer.from(text)),source.gitBlob);}
 assert.match(s.read('engine/LIVE_RUNTIME.md').instruction,/no authorization/i);
});

test('guidance cannot read campaign current state, credentials or arbitrary paths',async t=>{
 const s=await new ProjectGuidance({cacheDir:temp(t)}).snapshot();
 for(const path of ['campaigns/valenthia/live/current.json','data/npcs/private.json','../AGENTS.md','auth.json','https://example.invalid/README.md'])assert.throws(()=>s.read(path),{code:'PROJECT_GUIDANCE_SCOPE_DENIED'});
 assert.throws(()=>s.read('README.md',{start:-1}));assert.throws(()=>s.read('README.md',{maxChars:24001}));assert.throws(()=>s.read('README.md',{start:999999}));
});

test('network refresh validates source tree and every blob, then restores exactly offline',async t=>{
 const dir=temp(t),pack=updated(),network=remote(pack),repo=new ProjectGuidance({cacheDir:dir,fetchImpl:network.fetchImpl});
 const s=await repo.snapshot({refresh:true});assert.equal(s.pin.commit,pack.commit);assert.equal(s.status.source,'github');assert.match(s.instructions,/Keep every new ordinary character independent/);
 assert.equal(network.calls.length,GUIDANCE_PATHS.length+2);
 for(const {options}of network.calls){assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,undefined);}
 const offline=new ProjectGuidance({cacheDir:dir,fetchImpl:async()=>{throw new Error('offline');}});const restored=await offline.snapshot();
 assert.deepEqual(restored.pin,s.pin);assert.equal(restored.instructions,s.instructions);assert.deepEqual(restored.sourceReferences,s.sourceReferences);
});

test('a refresh with corrupt source bytes retains the previously verified snapshot',async t=>{
 const network=remote(updated(),{corrupt:'AGENTS.md'}),repo=new ProjectGuidance({cacheDir:temp(t),fetchImpl:network.fetchImpl});
 const before=await repo.snapshot(),after=await repo.snapshot({refresh:true});assert.deepEqual(after.pin,before.pin);assert.equal(after.instructions,before.instructions);assert.equal(after.status.source,'retained');assert.ok(after.status.refreshError);
});

test('redirects and failed requests cannot change the accepted guidance snapshot',async t=>{
 for(const fetchImpl of [remote(updated(),{redirect:true}).fetchImpl,async()=>new Response('denied',{status:403}),async()=>{throw new Error('offline');}]){
  const repo=new ProjectGuidance({cacheDir:temp(t),fetchImpl});const before=await repo.snapshot(),after=await repo.snapshot({refresh:true});assert.deepEqual(after.pin,before.pin);assert.equal(after.status.source,'retained');
 }
});

test('explicit request pins remain independently readable after latest guidance refresh',async t=>{
 const dir=temp(t),network=remote(updated()),repo=new ProjectGuidance({cacheDir:dir,fetchImpl:network.fetchImpl}),original=await repo.snapshot();
 await repo.snapshot({refresh:true});const calls=network.calls.length,pinned=await repo.snapshot({commit:original.pin.commit});
 assert.equal(network.calls.length,calls);assert.deepEqual(pinned.pin,original.pin);assert.equal(pinned.instructions,original.instructions);
 assert.notEqual((await repo.snapshot()).pin.commit,pinned.pin.commit);
});

test('unavailable explicit pin does not silently substitute latest guidance',async t=>{
 const repo=new ProjectGuidance({cacheDir:temp(t),fetchImpl:async()=>new Response('missing',{status:404})});
 await assert.rejects(repo.snapshot({commit:'c'.repeat(40)}),{code:'PROJECT_GUIDANCE_UNAVAILABLE'});assert.equal((await repo.snapshot()).pin.commit,seed.commit);
});

test('explicit verified revision adoption updates future requests without changing an older snapshot',async t=>{
 const dir=temp(t),network=remote(updated()),repo=new ProjectGuidance({cacheDir:dir,fetchImpl:network.fetchImpl}),original=await repo.snapshot();
 const fetched=await repo.snapshot({commit:'a'.repeat(40)});assert.equal((await repo.snapshot()).pin.commit,seed.commit);
 const calls=network.calls.length,adopted=await repo.snapshot({commit:fetched.pin.commit,refresh:true});assert.equal(network.calls.length,calls);assert.deepEqual((await repo.snapshot()).pin,adopted.pin);
 assert.equal(original.pin.commit,seed.commit);assert.equal(original.read('README.md').sourceReferences[0].commit,seed.commit);
 assert.deepEqual((await new ProjectGuidance({cacheDir:dir,fetchImpl:null}).snapshot()).pin,adopted.pin);
});

test('source and pack tampering fail independently of generated instruction text',t=>{
 const source=structuredClone(seed);source.sources[0].text+='hidden tamper';assert.throws(()=>makeGuidancePack(source));
 const dir=temp(t);new ProjectGuidance({cacheDir:dir});const path=join(dir,'snapshots',seed.commit+'.json');const bytes=JSON.parse(readFileSync(path));bytes.sources[0].sha256='0'.repeat(64);writeFileSync(path,JSON.stringify(bytes));
 assert.throws(()=>new ProjectGuidance({cacheDir:dir}),{code:'PROJECT_GUIDANCE_CORRUPT'});
});

test('symlink cache targets are rejected without writing through them',t=>{
 const dir=temp(t),target=join(dir,'outside');mkdirSync(target);const sentinel=join(target,'sentinel');writeFileSync(sentinel,'untouched');
 const pointer=join(dir,'cache');symlinkSync(target,pointer,'junction');
 assert.throws(()=>new ProjectGuidance({cacheDir:pointer}),{code:'PROJECT_GUIDANCE_CACHE_UNSAFE'});assert.equal(readFileSync(sentinel,'utf8'),'untouched');
});

test('removing an expected behavior section blocks unreviewed guidance replacement',t=>{
 const pack=structuredClone(seed),row=pack.sources.find(r=>r.path==='AGENTS.md');row.text=row.text.replace('## Authority and agency','## Removed behavior');row.gitBlob=git(Buffer.from(row.text));
 assert.throws(()=>makeGuidancePack(pack),/required project behavior section is missing/);
});
