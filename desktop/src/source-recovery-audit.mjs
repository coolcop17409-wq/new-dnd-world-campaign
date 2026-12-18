import {sourceJSON} from './campaign-import.mjs';

// Only the DM's read projection changes. Saved bytes and immutable references
// must still be available for a historical audit and portable restore.
const indexes=new WeakMap();
const root='automation/recovery/chunks/';
const mode='automation/recovery/mode.json';
// The accepted Valenthia D374 correction is prose. Its reviewed blob expressly
// revokes the two D371 originals, including their earlier supersession, and
// reinstates the two road records subject to the later dialogue correction.
// Bind all five exact originals. Free-form imported prose never grants that power.
const routeReview={
  authority:'bad870646af218c0e1a1ba204a6e2af6a6631d9f',
  voided:['a026f1c41103b9ccfa48ca7188dccd1a7e34482a','35f7031930de994120449e02cfda6fb6e326ad59'],
  reinstated:['8da894d485e34458ab94d1e50d56a273088a0e0f','1b74cddc8c4b5b865c6748276fc0a1d9b74a66f3']
};
function build(archive){
  const records=new Map(), retired=new Map(), notes=new Map();
  for(const f of archive.files){
    if(!f.path.startsWith(root)||!f.path.endsWith('.json'))continue;
    const row=sourceJSON(archive,f.path);
    const evidence=typeof row.source_evidence==='string'?row.source_evidence:'';
    const mentions=/\b(?:supersed\w*|void\w*|correction|rollback|audit)\b/i.test(evidence)?
      [...evidence.matchAll(/\b(PLAY-REC-[A-Z0-9-]+)\s+@([a-f0-9]{40})\b/g)].map(m=>[m[1],m[2]]):[];
    records.set(f.path,{blob:f.gitBlob,id:row.request_id,from:row.source_checkpoint,
      supersedes:row.supersedes,blobs:row.superseded_blobs,mentions});
  }
  const byBlob=new Map([...records].map(([path,r])=>[r.blob,path]));
  const route=archive.source?.campaignId==='valenthia'&&byBlob.get(routeReview.authority);
  if(route){
    for(const blob of routeReview.voided){
      const old=byBlob.get(blob);
      if(old)retired.set(old,{status:'voided',authority:route,replacement:route});
    }
    for(const blob of routeReview.reinstated){
      const original=byBlob.get(blob);
      if(original)notes.set(original,{status:'reinstated',authority:route,auditOnly:false,
        warning:`Reinstated road record. Review the corrected dialogue and onward travel in ${route}. Do not repeat the journey or its costs.`});
    }
  }
  const gate=archive.files.some(f=>f.path===mode)?sourceJSON(archive,mode).rng_gate:null;
  for(const [path,blob] of Object.entries(gate?.voided_blobs||{})){
    if(blob&&records.get(path)?.blob===blob)retired.set(path,{status:'voided',authority:mode});
  }
  for(const [replacement,row] of records){
    if(retired.has(replacement)||!Array.isArray(row.supersedes))continue;
    for(const [path,blob] of Object.entries(row.blobs||{})){
      const old=records.get(path);
      if(old&&blob&&old.blob===blob&&row.supersedes.includes(old.id)&&path!==replacement&&!retired.has(path))
        retired.set(path,{status:'superseded',authority:replacement,replacement});
    }
  }
  const successors=gate?.correction_checkpoint?[...records].filter(([path,r])=>
    !retired.has(path)&&r.from===gate.correction_checkpoint):[];
  for(const entry of retired.values()){
    if(entry.status==='voided'&&entry.authority===mode&&successors.length===1)entry.replacement=successors[0][0];
    const visited=new Set();
    while(entry.replacement&&retired.has(entry.replacement)){
      if(visited.has(entry.replacement)){delete entry.replacement;break;}
      visited.add(entry.replacement);entry.replacement=retired.get(entry.replacement).replacement;
    }
  }
  // A reference in a correction can concern just one line of an otherwise valid
  // record. Point the reader to it without suppressing the original.
  for(const [pointer,row] of records){
    if(retired.has(pointer))continue;
    for(const [id,blob] of row.mentions){
      const path=byBlob.get(blob);
      if(!path||path===pointer||records.get(path).id!==id||retired.has(path)||notes.has(path))continue;
      notes.set(path,{status:'review',authority:pointer,auditOnly:false,
        warning:`Review the scope of the related correction in ${pointer} before relying on this record.`});
    }
  }
  return new Map([...notes,...retired]);
}

export function recoveryAudit(archive,path){
  if(!path.startsWith(root))return null;
  if(!indexes.has(archive))indexes.set(archive,build(archive));
  const entry=indexes.get(archive).get(path);
  if(!entry)return null;
  if(entry.auditOnly===false)return {...entry};
  return {...entry,auditOnly:true,warning:`Audit only. This original was ${entry.status}. Do not treat it as accepted play or reuse its dice. Review ${entry.replacement||entry.authority}.`};
}
