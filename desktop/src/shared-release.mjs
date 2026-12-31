// Shared definitions are optional, revisioned DM references. Nothing here creates an
// accepted event, mutates a world instance or imports a downloaded executable.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as same } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { WorldRepository, WORLD_REPOSITORY, WORLD_POLICY_VERSION, makeWorldIndex, gitBlobHash } from './world-retrieval.mjs';
import { deltaFile,reviewDelta,lockedRule } from './reference-delta.mjs';
import {matchesSupplement} from './npc-release-supplement.mjs';
import { sharedText,sharedPath } from './shared-projection.mjs';
import routes from './compiled/instruction-routes.mjs';

// Keep the original seed for pinned saves and use the same verified cumulative
// publication as the online channel. No automatic migration of existing games.
const installed='e3c7b7c61bf334c518c632923ff54d0f9d05c72c';
function offlineFile(name,limit){
  need(['shared-release.json',deltaFile].includes(name),'Unknown reference file.');
  const bytes=readFileSync(new URL('../references/'+name,import.meta.url));
  need(bytes.length<=limit,'Invalid bundled reference size.');
  if(name==='shared-release.json')
    need(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')==='0ac08e749310ee7417c7fbd716f32ecde8e5c47c','Bundled manifest changed.');
  return bytes;
}
export function checkInstructionCoverage(snapshot){
  const blobs=new Map(snapshot.sourceReferences.map(s=>[s.path,s.gitBlob]));
  need(routes.every(r=>[r,...r.editions].some(e=>e.gitBlob===blobs.get(r.path))),
    'This world release needs a desktop update to verify changed DM instructions. Your current selection is unchanged.');
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex40 = /^[0-9a-f]{40}$/, hex64 = /^[0-9a-f]{64}$/;
const local = name => readFileSync(new URL('../content/' + name,import.meta.url));
const mb = 1024*1024;
function need(test,message,code='RELEASE_INCOMPATIBLE') {
  if(!test) throw Object.assign(new Error(message),{code});
}
function json(bytes) {
  try {
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),(key,value)=>{
      if(['__proto__','prototype','constructor'].includes(key))throw Error();
      return value;
    });
  } catch { need(false,'The release contains invalid JSON.'); }
}

// The release generator and updater use this same dependency contract. New
// mechanics or rules require a reviewed app upgrade, not a text refresh.
export function releaseDependencies(){
  return {edition:'2014',engine:'v5-desktop-references-1',policy:WORLD_POLICY_VERSION,
    homebrew:sha(local('homebrew-rules.json')),rules:sha(local('rules.json')),
    creator:sha(local('character-options.manifest.json'))};
}
export function describeRelease(sequence,worldBytes=local('world-repository.seed.json'),guidanceBytes=local('project-guidance.seed.json')){
  const {index}=json(worldBytes),pack=json(guidanceBytes);
  return {schema:1,repository:WORLD_REPOSITORY,sequence,kind:'dm-reference',dependencies:releaseDependencies(),
    world:{commit:index.commit,indexSha256:index.indexSha256,sha256:sha(worldBytes)},
    guidance:{commit:pack.commit,packSha256:pack.packSha256,sha256:sha(guidanceBytes)}};
}
export function validateRelease(value){
  need([1,2].includes(value?.schema)&&value.repository===WORLD_REPOSITORY&&value.kind==='dm-reference'&&Number.isSafeInteger(value.sequence)&&value.sequence>0,'Choose an official world reference release.');
  need(same(value.dependencies,releaseDependencies()),'This release needs a different desktop or rules version. Existing selections are unchanged.');
  const {world,guidance}=value;
  if(value.schema===2){
    const {delta}=value;
    need(hex64.test(value.base)&&hex40.test(world?.commit)&&hex40.test(world?.tree)&&hex64.test(world?.indexSha256)&&
      delta?.file===deltaFile&&hex64.test(delta.sha256)&&Number.isSafeInteger(delta.bytes)&&delta.bytes>0&&delta.bytes<=8*mb,
      'Invalid reviewed release.');
    return value;
  }
  need(hex40.test(world?.commit)&&hex64.test(world?.indexSha256)&&hex64.test(world?.sha256)&&hex40.test(guidance?.commit)&&hex64.test(guidance?.packSha256)&&hex64.test(guidance?.sha256),'Incomplete reference release.');
  return value;
}

function validateSeed(bytes,descriptor){
  need(sha(bytes)===descriptor.world.sha256,'The world package changed after publication.');
  const {schemaVersion,index,chunks,projections}=json(bytes);
  need(projections&&typeof projections==='object'&&!Array.isArray(projections),'Only curated shared releases can be adopted.');
  need(schemaVersion===1&&index?.commit===descriptor.world.commit&&index.indexSha256===descriptor.world.indexSha256&&index.repository===WORLD_REPOSITORY&&index.policyVersion===WORLD_POLICY_VERSION&&index.schemaVersion===1,'Wrong world revision.');
  const {indexSha256,...body}=index;
  need(sha(JSON.stringify(body))===indexSha256&&Array.isArray(index.entries)&&index.entries.length<=3000,'World catalogue checksum mismatch.');
  const checked=makeWorldIndex({commit:index.commit,tree:index.tree,entries:index.entries.map(x=>({path:x.path,sha:x.gitBlob,size:x.bytes,type:'blob',mode:'100644'}))});
  need(same(index.entries,checked.entries)&&index.totalBytes===checked.totalBytes,'The release exceeds the allowed document scope.');
  const blobs=new Set(index.entries.map(e=>e.gitBlob));
  need(Array.isArray(chunks)&&chunks.length>0&&chunks.length<=100,'Invalid world part count.');
  let bytesTotal=0;
  for(const [i,part] of chunks.entries()){
    need(part.file==='world-repository.part-'+String(i+1).padStart(3,'0')+'.json.gz'&&hex64.test(part.sha256)&&Number.isSafeInteger(part.bytes)&&part.bytes>0&&part.bytes<=2*mb,'Invalid reference part.');
    need(Array.isArray(part.blobs)&&part.blobs.length&&part.blobs.every(id=>blobs.delete(id)),'Duplicate or unknown reference object.');
    bytesTotal+=part.bytes;
  }
  need(!blobs.size&&bytesTotal<=64*mb,'Missing or oversized reference objects.');
  return {index,chunks,projections};
}

function changedEntries(oldIndex,index){
  const prior=new Map(oldIndex.entries.map(x=>[x.path,x.gitBlob]));
  const change={added:0,changed:0,removed:0};
  for(const row of index.entries){
    if(prior.get(row.path)!==row.gitBlob){
      need(!lockedRule(row.path),'A rules change requires a reviewed upgrade.');
      change[prior.has(row.path)?'changed':'added']++;
    }
    prior.delete(row.path);
  }
  need(![...prior.keys()].some(lockedRule),'Existing rules cannot be removed.');
  change.removed=prior.size;
  return change;
}

// On explicit review only, compare which GitHub definitions were cited by
// accepted local events. Search results, cached pages and previews are not play.
export function checkContinuity(store,id,index){
  const current=new Map(index.entries.map(x=>[x.path,x.gitBlob]));
  const rows=store.db.prepare(`SELECT DISTINCT
    json_extract(s.value,'$.path') AS path, json_extract(s.value,'$.gitBlob') AS blob, json_extract(s.value,'$.sha256') AS digest
    FROM accepted_events a, json_each(a.evidence_json,'$.sources') s
    WHERE a.campaign_id=? AND s.type='object' AND json_extract(s.value,'$.indexSha256') IS NOT NULL`).iterate(id);
  for(const {path,blob,digest} of rows){
    const replacement=index.editions?.[path];
    need(current.get(path)===blob&&(!replacement||!digest||digest===replacement.sha256||matchesSupplement(path,blob,replacement,digest)),'This release changes a source already cited in play. Keep the current revision pending reconciliation.','RELEASE_CONFLICT');
  }
}
export function releaseSelection(store,id){
  const selection=store.preferences(id).referenceRelease;
  if(!selection)return null;
  const valid=p=>p?.world?.repository===WORLD_REPOSITORY&&hex40.test(p.world.commit)&&hex64.test(p.world.indexSha256)&&
    p.world.policyVersion===WORLD_POLICY_VERSION&&hex40.test(p.world.tree)&&p.guidance?.repository===WORLD_REPOSITORY&&hex40.test(p.guidance.commit)&&hex64.test(p.guidance.packSha256)&&Number.isSafeInteger(p.sequence)&&p.sequence>=0&&
    (!p.publication||(hex40.test(p.publication.commit)&&hex64.test(p.publication.sha256)))&&
    (!p.atlas||(p.atlas.repository===WORLD_REPOSITORY&&hex40.test(p.atlas.commit)&&hex64.test(p.atlas.catalogueSha256)));
  need(selection.schema===1&&valid(selection.active)&&(!selection.previous||valid(selection.previous)),'The local release selection is invalid.');
  return selection;
}

async function stageObjects(world,index,chunks,projections,download){
  // A failed transfer may retain verified objects for the next attempt. The
  // index and campaign pointer are published only after every part verifies.
  const staging=new WorldRepository({cacheDir:world.cacheDir,seedPath:null,fetchImpl:null});
  const byBlob=new Map(index.entries.map(e=>[e.gitBlob,e]));
  for(const [id,row] of Object.entries(projections)){
    need(byBlob.has(id)&&same(world.projections[id],row),'An updated privacy projection requires a reviewed desktop release.');
  }
  let fetched=0;
  for(const part of chunks){
    const missing=new Set();
    for(const id of part.blobs){
      try {await world.object(index,byBlob.get(id),{offline:true});}
      catch(error){if(error.code!=='WORLD_SOURCE_UNAVAILABLE')throw error;missing.add(id);}
    }
    if(!missing.size)continue;
    const bytes=await download(part.file,part.bytes);
    need(bytes.length===part.bytes&&sha(bytes)===part.sha256,'A downloaded part failed its checksum.');
    const rows=json(gunzipSync(bytes,{maxOutputLength:8*mb}));
    need(Array.isArray(rows)&&rows.length===part.blobs.length,'Shared part count mismatch.');
    const ids=new Set(part.blobs);
    for(const row of rows){
      need(ids.delete(row.gitBlob)&&typeof row.text==='string','Unexpected shared source.');
      const raw=Buffer.from(row.text),entry=byBlob.get(row.gitBlob);
      if(projections[row.gitBlob]){
        need(!missing.has(row.gitBlob)&&sha(raw)===world.projections[row.gitBlob].sha256,'Shared projection hash mismatch.');
        continue;
      }
      need(entry.bytes===raw.length&&gitBlobHash(raw)===row.gitBlob,'Shared reference Git hash mismatch.');
      if(!missing.has(row.gitBlob))continue;
      need(sharedPath(entry.path)&&sharedText(entry.path,row.text)===row.text,'A new document requires scope review before distribution.');
      staging.seedObjects.set(row.gitBlob,raw);
      await staging.object(index,entry,{offline:true});
      staging.seedObjects.delete(row.gitBlob);
    }
    fetched++;
  }
  world.cacheIndex(index);
  return fetched;
}

export async function stageRelease(world,guidance,raw,download){
  const descriptor=validateRelease(raw);
  const {index,chunks,projections}=validateSeed(await download('world-repository.seed.json',8*mb),descriptor);
  // The same guidance pack might be installed in a different edition. Never
  // pull personal campaign instructions from the development repository.
  const pack=guidance.cached(descriptor.guidance.commit);
  need(pack&&pack.packSha256===descriptor.guidance.packSha256&&descriptor.guidance.sha256===sha(local('project-guidance.seed.json')),'This DM instruction revision requires an approved desktop upgrade.');
  const fetched=await stageObjects(world,index,chunks,projections,download);
  return {index,fetched,next:{sequence:descriptor.sequence,world:world.snapshot(index).pin,guidance:(await guidance.snapshot({commit:pack.commit})).pin}};
}


// A publication branch commit is independent of the source commit. Include
// the former and the manifest hash in the portable selection so another PC can
// recover this exact release after later promotions.
const releaseRoot=commit=>'https://raw.githubusercontent.com/'+WORLD_REPOSITORY+'/'+commit+'/desktop/release-content/';
const stageMemo=new WeakMap();
export function describeChanges(sequence,index,body,bytes) {
  return {schema:2,kind:'dm-reference',sequence,repository:WORLD_REPOSITORY,dependencies:releaseDependencies(),
    base:body.base, world:{commit:index.commit,tree:index.tree,indexSha256:index.indexSha256},
    delta:{file:deltaFile,bytes:bytes.length,sha256:sha(bytes)}};
}
async function stageChanges(world,guidance,visual,descriptor,download,publication) {
  const {delta}=validateRelease(descriptor);
  const compressed=await download(delta.file,delta.bytes);
  need(compressed.length===delta.bytes && sha(compressed)===delta.sha256,'The reviewed changes failed their checksum.');
  const body=json(gunzipSync(compressed,{maxOutputLength:24*mb}));
  const base=world.seedIndex;
  need(base && base.indexSha256===descriptor.base,'These changes require a different bundled edition.');
  const {index,guidance:scoped}=reviewDelta(base,body);
  need(same(descriptor,describeChanges(descriptor.sequence,index,body,compressed)),'Published world and reviewed changes differ.');
  // Only a changed, approved atlas invokes the existing catalogue verifier.
  // Raster bytes remain lazy. This never updates another campaign's selection.
  const atlas=body.atlas ? (await visual?.snapshot(body.atlas))?.pin : null;
  need(!body.atlas || same(atlas,body.atlas),'The atlas requires a compatible desktop edition.');
  const guide=scoped ? guidance.stageScoped(scoped) : guidance.seed;
  need(guide,'The approved instruction base is missing.');
  const pin=(await guidance.snapshot({commit:guide.commit})).pin;
  need(pin.packSha256===guide.packSha256,'Instruction selection changed during download.');
  for(const row of body.updates)world.stageEdition(row);
  world.cacheIndex(index);
  const next={sequence:descriptor.sequence,world:world.snapshot(index).pin,
    guidance:pin,...(atlas?{atlas}:{}),publication};
  return {index,next,fetched:1};
}

export async function restoreRelease(service,id){
  const selected=releaseSelection(service.store,id)?.active;
  const world=service.worldRepository,guide=service.projectGuidance,visual=service.visualRepository;
  if(!selected?.publication)return;
  const key=sha(JSON.stringify(selected));
  if(stageMemo.get(world)===key)return;
  const {commit,sha256}=selected.publication;
  const cached=world.cachedIndex(selected.world.commit,selected.world.indexSha256);
  if(cached?.indexSha256===selected.world.indexSha256 &&
     Object.keys(cached.editions||{}).every(path=>world.hasObject(cached,{path})) &&
     guide?.cached(selected.guidance.commit)?.packSha256===selected.guidance.packSha256 &&
     (!selected.atlas || visual?.cachedIndex(selected.atlas.commit)?.catalogueSha256===selected.atlas.catalogueSha256)){
    stageMemo.set(world,key);
    return;
  }
  const download=commit===installed?offlineFile:(name,limit)=>world.fetchBytes(releaseRoot(commit)+name,limit);
  const bytes=await download('shared-release.json',32768);
  need(sha(bytes)===sha256,'The saved publication proof no longer matches. The turn is unchanged.');
  const {next}=await stageChanges(world,guide,visual,json(bytes),download,selected.publication);
  need(same(next,selected),'An imported world selection conflicts with the original edition.','RELEASE_CONFLICT');
  stageMemo.set(world,key);
}


export function currentWorldPin(store,id,state=store.load(id)){
  const choice=releaseSelection(store,id);
  if(choice)return choice.active.world;
  if(state.conversation?.world)return state.conversation.world;
  const latest=store.history(id,1)[0];
  return latest?store.request(id,latest.requestId)?.result?.evidence?.worldPin||null:null;
}
function unlocked(store,id){
  need(store.pending(id).length===0,'Finish or recover the pending reply before changing the world release.','PENDING_REQUEST');
}
async function localSelection(store,id,world,guidance){
  const chosen=releaseSelection(store,id)?.active;
  if(chosen)return chosen;
  const recorded=currentWorldPin(store,id);
  const worldPin=(await world.open(recorded||{})).pin;
  const guidancePin=(await guidance.snapshot()).pin;
  const bundled=validateRelease(json(local('shared-release.json')));
  const bundledMatch=bundled.world.indexSha256===worldPin.indexSha256&&bundled.guidance.packSha256===guidancePin.packSha256;
  return {sequence:bundledMatch?bundled.sequence:0,world:worldPin,guidance:guidancePin};
}
async function verifyLocal(world,guidance,candidate,visual){
  if(candidate.atlas) need(visual?.cachedIndex(candidate.atlas.commit)?.catalogueSha256===candidate.atlas.catalogueSha256,'The previous approved atlas is not cached.');
  const snapshot=await world.open({...candidate.world,offline:true});
  need(same(snapshot.pin,candidate.world),'The locally staged catalogue changed.');
  const pack=guidance.cached(candidate.guidance.commit);
  need(pack&&pack.packSha256===candidate.guidance.packSha256,'Missing or corrupt local guidance.');
  await snapshot.warm();
  return snapshot.index;
}
export class ReferenceReleases{
  constructor(world,guidance,{channel='main',visual=null}={}){
    need(['main','desktop/shared-references'].includes(channel),'Unknown reference publication channel.');
    this.channel=channel;
    this.visual=visual;
    this.world=world;
    this.guidance=guidance;
    this.offer=null;
  }
  async preview(store,id,{rollback=false,bundled=false}={}){
    this.offer=null;
    unlocked(store,id);
    const {revision}=store.load(id),{world,guidance}=this;
    await restoreRelease({store,worldRepository:world,projectGuidance:guidance,visualRepository:this.visual},id);
    const current=await localSelection(store,id,world,guidance);
    const prior=world.cachedIndex(current.world.commit,current.world.indexSha256);
    need(prior&&prior.indexSha256===current.world.indexSha256,'The current source catalogue is missing. Open the campaign with its pinned revision before comparing changes.');
    let next,index,fetched=0,channel=null;
    if(rollback){
      next=releaseSelection(store,id)?.previous;
      need(next,'There is no earlier cached release to restore.');
      index=await verifyLocal(world,guidance,next,this.visual);
    }else{
      // One channel lookup pins the descriptor and every subsequent download.
      // No repository tree crawl, GitHub sign-in or campaign upload is required.
      let metadata;
      try { metadata=bundled?{sha:installed}:json(await world.fetchBytes('https://api.github.com/repos/'+WORLD_REPOSITORY+'/commits/'+encodeURIComponent(this.channel),8*mb)); }
      catch(error){
        if(this.channel==='desktop/shared-references'&&current.sequence<4&&error.code==='WORLD_NETWORK_UNAVAILABLE')
          return this.preview(store,id,{bundled:true});
        if(error.code==='WORLD_NETWORK_UNAVAILABLE'&&/\((404|422)\)/.test(error.message))
          return {available:false,message:'The review channel is unavailable. Your current references are unchanged.'};
        throw error;
      }
      need(hex40.test(metadata.sha),'Invalid GitHub release channel.');
      channel=metadata.sha;
      const download=channel===installed?offlineFile:(filename,max)=>world.fetchBytes('https://raw.githubusercontent.com/'+WORLD_REPOSITORY+'/'+channel+'/desktop/release-content/'+filename,max);
      let releaseBytes;
      try { releaseBytes=await download('shared-release.json',32768); }
      catch(error){
        if(error.code==='WORLD_NETWORK_UNAVAILABLE'&&error.message.includes('(404)'))return {available:false,message:'No curated release has been published yet. Your current references are unchanged.'};
        throw error;
      }
      const descriptor=validateRelease(json(releaseBytes));
      if(this.channel!=='main')need(descriptor.schema===2,'Only reviewed changes may be published on this channel.');
      const previous=releaseSelection(store,id)?.previous;
      if(previous?.publication&&previous.sequence===descriptor.sequence)
        need(previous.publication.sha256===sha(releaseBytes),'An earlier release number was reused. Keep the current references.');
      if(current.world.indexSha256===descriptor.world.indexSha256&&
        (descriptor.schema===2?current.publication?.sha256===sha(releaseBytes):current.guidance.packSha256===descriptor.guidance.packSha256))
        return {available:false,message:'This campaign already uses the published references.'};
      need(current.sequence<descriptor.sequence,'The release is older or has reused an existing version. No change made.');
      ({next,index,fetched}=descriptor.schema===2?
        await stageChanges(world,guidance,this.visual,descriptor,download,{commit:channel,sha256:sha(releaseBytes)}) :
        await stageRelease(world,guidance,descriptor,download));
      checkInstructionCoverage(await guidance.snapshot({commit:next.guidance.commit}));
    }
    const changes=changedEntries(prior,index);
    checkContinuity(store,id,index);
    unlocked(store,id);
    need(store.load(id).revision===revision,'The campaign changed. Check the release again.');
    const token=randomUUID();
    this.offer={token,store,id,revision,current,next};
    // No hidden story names, NPCs, document paths or secret plot details to the UI.
    return {available:true,token,rollback,campaignId:id,revision,sequence:next.sequence,
      from:current.world.commit,to:next.world.commit,changes,channel,fetched,
      atlasChanged:current.atlas?.catalogueSha256!==next.atlas?.catalogueSha256,
      guidanceChanged:current.guidance.packSha256!==next.guidance.packSha256};
  }
  async adopt(store,id,token){
    const review=this.offer;
    need(review&&review.id===id&&review.store===store&&token===review.token,'Review this campaign’s release first.','STALE_RELEASE');
    this.offer=null;
    const {current,next,revision}=review;
    unlocked(store,id);
    const index=await verifyLocal(this.world,this.guidance,next,this.visual);
    const stillCurrent=await localSelection(store,id,this.world,this.guidance);
    unlocked(store,id);
    need(same(current,stillCurrent)&&store.load(id).revision===revision,'This preview expired. Review the release again.','STALE_RELEASE');
    checkContinuity(store,id,index);
    const prefs=store.preferences(id);
    prefs.referenceRelease={schema:1,active:next,previous:current};
    store.savePreferences(id,prefs);
    need(same(store.preferences(id).referenceRelease,prefs.referenceRelease),'Could not verify the new reference selection.');
    return {sequence:next.sequence,commit:next.world.commit};
  }
}
