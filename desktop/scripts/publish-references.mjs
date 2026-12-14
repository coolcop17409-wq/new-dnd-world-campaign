// Offline, data-only release builder. No write credentials or network calls.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,join,resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {makeWorldIndex,gitBlobHash} from '../src/world-retrieval.mjs';
import {makeGuidancePack,GUIDANCE_PATHS,sharedGuidance,makeScopedGuidance} from '../src/project-guidance.mjs';
import {makeVisualIndex,VisualSnapshot,inspectVisualRaster} from '../src/visual-repository.mjs';
import {sharedPath} from '../src/shared-projection.mjs';
import {lockedRule,reviewDelta,projectChange,deltaFile} from '../src/reference-delta.mjs';
import {describeChanges,validateRelease} from '../src/shared-release.mjs';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const seed=name=>JSON.parse(readFileSync(join(repo,'desktop','content',name+'.seed.json')));
const sha=data=>createHash('sha256').update(data).digest('hex');
const git=(...args)=>execFileSync('git',args,{cwd:repo,maxBuffer:64*1024*1024});
const encode=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');

export function compileCandidate(commit,sequence) {
  assert.match(commit,/^[a-f0-9]{40}$/);
  assert.equal(git('rev-parse',commit+'^{commit}').toString().trim(),commit);
  assert.ok(Number.isSafeInteger(sequence)&&sequence>1,'Supply a sequence above bundled release 1.');
  const tree=git('rev-parse',commit+'^{tree}').toString().trim();
  const entries=git('ls-tree','-r','-t','-l','-z',commit).toString().split('\0').filter(Boolean).map(line=>{
    const match=/^(\d{6}) (blob|tree|commit) ([a-f0-9]{40}) +(-|\d+)\t([\s\S]+)$/.exec(line);
    assert.ok(match,'Invalid Git tree.');
    return {mode:match[1],type:match[2],sha:match[3],size:Number(match[4])||0,path:match[5]};
  });
  const map=new Map(entries.map(row=>[row.path,row]));
  const read=path=>{
    const row=map.get(path);
    assert.ok(row?.mode==='100644'&&row.type==='blob','Missing regular Git object '+path);
    const bytes=git('cat-file','blob',row.sha);
    assert.equal(bytes.length,row.size);assert.equal(gitBlobHash(bytes),row.sha);
    return bytes;
  };
  const text=path=>new TextDecoder('utf-8',{fatal:true}).decode(read(path));
  const installed=seed('world-repository').index;
  const current=makeWorldIndex({commit,tree,entries});
  const prior=new Map(installed.entries.map(entry=>[entry.path,entry]));
  const updates=[],excluded=[];
  for(const entry of current.entries){
    const old=prior.get(entry.path);
    prior.delete(entry.path);
    if(old?.gitBlob===entry.gitBlob)continue;
    assert.ok(!lockedRule(entry.path),'Mechanics require a reviewed application upgrade: '+entry.path);
    if(!sharedPath(entry.path)){
      excluded.push(entry.path);
      continue;
    }
    updates.push(projectChange(entry,text(entry.path)));
  }
  const removed=[...prior.keys()].filter(sharedPath);
  // Private/dated owner changes never reach the channel. Publish a new
  // instruction pack only when the approved behavioral excerpts differ.
  const original=makeGuidancePack({commit,tree,sources:GUIDANCE_PATHS.map(path=>({
    path,gitBlob:map.get(path).sha,text:text(path)
  }))});
  const sources=original.sources.map(row=>{
    const projected=sharedGuidance(row.path,row.text);
    return {...row,text:projected,projection:{version:1,originalSha256:row.sha256,sha256:sha(projected)}};
  });
  const baseGuide=seed('project-guidance');
  const guidance=sources.some((row,i)=>row.text!==sharedGuidance(row.path,baseGuide.sources[i].text))
    ?makeScopedGuidance({commit,tree,sources}):null;
  let atlas=null;
  if(map.get('atlas/manifest.json')?.sha!==seed('visual-repository').index.manifest.gitBlob){
    const manifest=JSON.parse(text('atlas/manifest.json'));
    const paths=['atlas/manifest.json','atlas/README.md','assets/README.md',...Object.values(manifest.cities).map(c=>'atlas/'+c.data)];
    const catalogue=makeVisualIndex({commit,tree,entries,sources:new Map(paths.map(path=>[path,read(path)]))});
    for(const asset of catalogue.catalogue){
      const raster=read(asset.sourcePath);
      const decoded=inspectVisualRaster(raster,asset.mediaType);
      assert.equal(sha(raster),asset.sha256);assert.equal(asset.width,decoded.width);assert.equal(asset.height,decoded.height);
    }
    atlas=new VisualSnapshot(null,catalogue).pin;
  }
  const patch={version:1,commit,tree,base:installed.indexSha256,updates,removed,guidance,atlas};
  const {index}=reviewDelta(installed,patch);
  const bytes=encode(patch);
  assert.ok(bytes.length<=24*1024*1024,'Cumulative delta requires a new bundled baseline.');
  const compressed=gzipSync(bytes,{level:9});compressed[9]=255;
  const manifest=validateRelease(describeChanges(sequence,index,patch,compressed));
  const review=encode({manifest,excluded,patch});
  return {manifest,compressed,review,approval:sha(review)};
}

export function publishCandidate({commit,sequence,out,approve}) {
  assert.ok(out,'Supply an empty external staging directory.');
  mkdirSync(out,{recursive:true});
  out=realpathSync(out);
  const rel=relative(repo,out);
  assert.ok(rel.startsWith('..'+sep)||isAbsolute(rel),'Use an external review directory.');
  const release=compileCandidate(commit,sequence);
  const reviewPath=join(out,'review.json');
  if(!approve){
    writeFileSync(reviewPath,release.review,{flag:'wx'});
    return {status:'awaiting-review',reviewPath,sha256:release.approval};
  }
  assert.equal(approve,release.approval,'Review digest differs from the rebuilt release.');
  assert.deepEqual(readFileSync(reviewPath),release.review,'The local review was modified.');
  const dir=join(out,'publish');
  mkdirSync(dir);
  const target=join(dir,'desktop','release-content');
  mkdirSync(target,{recursive:true});
  writeFileSync(join(target,deltaFile),release.compressed,{flag:'wx'});
  writeFileSync(join(target,'shared-release.json'),encode(release.manifest),{flag:'wx'});
  return {status:'ready-to-publish',target,sequence,commit,sha256:approve};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2);
  const get=flag=>args.includes(flag)?args[args.indexOf(flag)+1]:null;
  console.log(JSON.stringify(publishCandidate({commit:get('--commit'),sequence:Number(get('--sequence')),out:get('--out'),approve:get('--approve')})));
}
