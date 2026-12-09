(function createStorageLayout(R,S){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},clone=R.clone,eq=R.equal,hash=x=>S.sha256(R.canon(x));
  function partitionInventory(tree,profile){
    const root=profile.recovery_root+"/",groups=Object.create(null);
    for(const [path,sha] of Object.entries(tree)){
      if(!path.startsWith(root)||!path.endsWith(".json"))continue;
      const m=/^D(\d+)\//.exec(path.slice(root.length));
      const group=m?"D"+String(Math.floor(Number(m[1])/30)*30).padStart(5,"0"):"legacy";
      (groups[group]??=Object.create(null))[path]=sha;
    }
    return groups;
  }
  function partitionPlan(tree,profile,hashBlob,json){
    const root=profile.recovery_partition_root,groups=partitionInventory(tree,profile),parts=[],elements=[];
    for(const key of Object.keys(groups).sort()){
      const pins=groups[key],path=root+"/"+key+".json",doc={schema_version:1,campaign_id:profile.campaign_id,partition:key,count:Object.keys(pins).length,digest:hash(pins),pins},content=json(doc),sha=hashBlob(content);
      parts.push({key,path,sha,count:doc.count,digest:doc.digest});
      if(tree[path]!==sha)elements.push({path,mode:"100644",type:"blob",content});
    }
    const manifest={schema_version:1,campaign_id:profile.campaign_id,original_count:parts.reduce((n,p)=>n+p.count,0),partitions:parts,inventory_digest:hash(Object.assign({},...Object.values(groups)))};
    const path=root+"/manifest.json",content=json(manifest);
    if(tree[path]!==hashBlob(content))elements.push({path,mode:"100644",type:"blob",content});
    return {manifest,elements};
  }
  function verifyPartitions(tree,profile,hashBlob,json,expected){
    const p=partitionPlan(tree,profile,hashBlob,json);
    req(p.manifest.original_count===expected.count&&p.manifest.inventory_digest===expected.sha256,"Partition inventory differs from accepted recovery fingerprint");
    req(p.elements.length===0,"Partition index stale or corrupted");
    return p.manifest;
  }
  function historyDigest(head){return hash({turns:head.turns,new_event_ids:head.new_event_ids,new_rng_batch_ids:head.new_rng_batch_ids})}
  function pack(head,storage){
    if(!storage)return clone(head);
    const h=clone(head),m=clone(storage);
    req(m.schema_version===1&&m.campaign_id===head.campaign_id&&m.prefix_revision<=head.revision&&m.prefix_event_count<=head.new_event_ids.length&&m.prefix_rng_count<=head.new_rng_batch_ids.length,"Invalid history storage prefix");
    m.full_digest=historyDigest(head);h.turns=h.turns.slice(m.prefix_revision);h.new_event_ids=h.new_event_ids.slice(m.prefix_event_count);h.new_rng_batch_ids=h.new_rng_batch_ids.slice(m.prefix_rng_count);h.history_storage=m;return h;
  }
  async function hydrate(raw,read,tree,profile,hashBlob){
    if(!raw.history_storage)return clone(raw);
    const m=raw.history_storage;req(m.schema_version===1&&m.campaign_id===profile.campaign_id&&Array.isArray(m.segments)&&m.segments.length&&Number.isSafeInteger(m.prefix_revision)&&m.prefix_revision>0,"Invalid compact history manifest");
    const turns=[],events=[],rng=[];let last=0;
    for(const d of m.segments){
      req(d.first_revision===last+1&&d.last_revision>=d.first_revision&&d.path.startsWith(profile.live_root+"/compact-history/")&&tree[d.path]===d.sha,"Missing or reordered compact history segment");
      const f=await read(d.path);req(f.sha===d.sha&&hashBlob(f.content)===d.sha,"Compact history blob mismatch");
      const p=JSON.parse(f.content);req(p.schema_version===1&&p.campaign_id===profile.campaign_id&&p.first_revision===d.first_revision&&p.last_revision===d.last_revision&&p.turns.length===d.last_revision-d.first_revision+1&&eq(p.event_ids,p.turns.flatMap(t=>t.event_ids))&&Array.isArray(p.rng_batch_ids),"Compact segment contents mismatch");
      for(const t of p.turns)req(tree[t.path]===t.blob,"Compact original pin drift");
      turns.push(...p.turns);events.push(...p.event_ids);rng.push(...p.rng_batch_ids);last=d.last_revision;
    }
    req(last===m.prefix_revision&&events.length===m.prefix_event_count&&rng.length===m.prefix_rng_count,"Compact prefix count mismatch");
    const h=clone(raw);delete h.history_storage;h.turns=[...turns,...h.turns];h.new_event_ids=[...events,...h.new_event_ids];h.new_rng_batch_ids=[...rng,...h.new_rng_batch_ids];
    req(h.turns.length===h.revision&&historyDigest(h)===m.full_digest,"Lossless history hydration mismatch");return h;
  }
  async function compactPlan(head,raw,covered,tree,profile,read,hashBlob,json){
    const n=profile.history_page_size,cut=covered===head.baseline_checkpoint?0:head.turns.findIndex(t=>t.destination_checkpoint===covered)+1;
    req(covered===head.baseline_checkpoint||cut>0,"Owner cutoff outside exact accepted chain");
    const end=Math.floor(cut/n)*n,previous=raw.history_storage;
    req(!previous||previous.prefix_revision<=end,"Owner coverage cannot roll back sealed history");
    if(!end||previous?.prefix_revision===end)return {elements:[],raw,covered_revision:cut,compacted_revision:previous?.prefix_revision||0};
    const segments=clone(previous?.segments||[]),elements=[],prefixEvents=head.new_event_ids.slice(0,previous?.prefix_event_count||0),prefixRng=head.new_rng_batch_ids.slice(0,previous?.prefix_rng_count||0);
    for(let start=previous?.prefix_revision||0;start<end;start+=n){
      const turns=head.turns.slice(start,start+n),event_ids=[],rng_batch_ids=[];
      for(const t of turns){
        const f=await read(t.path),e=JSON.parse(f.content);
        req(f.sha===t.blob&&tree[t.path]===t.blob&&hashBlob(f.content)===t.blob&&hash(e)===t.digest&&e.request_id===t.request_id&&e.source_checkpoint===t.source_checkpoint&&e.destination_checkpoint===t.destination_checkpoint&&eq(e.events.map(x=>x.event_id),t.event_ids),"Compaction original does not match accepted turn");
        event_ids.push(...t.event_ids);rng_batch_ids.push(...(e.rng_evidence?.receipts||[]).map(r=>r.batch_id));
      }
      const p={schema_version:1,campaign_id:head.campaign_id,first_revision:start+1,last_revision:start+n,turns,event_ids,rng_batch_ids},path=profile.live_root+"/compact-history/revisions-"+String(start+1).padStart(8,"0")+"-"+String(start+n).padStart(8,"0")+".json",content=json(p),sha=hashBlob(content);
      req(!Object.hasOwn(tree,path)||tree[path]===sha,"Immutable compact segment conflict");
      if(!Object.hasOwn(tree,path))elements.push({path,mode:"100644",type:"blob",content});
      segments.push({path,sha,first_revision:p.first_revision,last_revision:p.last_revision});prefixEvents.push(...event_ids);prefixRng.push(...rng_batch_ids);
    }
    req(eq(prefixEvents,head.new_event_ids.slice(0,prefixEvents.length))&&eq(prefixRng,head.new_rng_batch_ids.slice(0,prefixRng.length)),"Compaction must preserve all duplicate guards");
    const m={schema_version:1,campaign_id:head.campaign_id,prefix_revision:end,prefix_event_count:prefixEvents.length,prefix_rng_count:prefixRng.length,segments};
    const packed=pack(head,m);elements.push({path:profile.live_root+"/current.json",mode:"100644",type:"blob",content:json(packed)});
    const nextTree={...tree,...Object.fromEntries(elements.map(e=>[e.path,hashBlob(e.content)]))},newFiles=Object.fromEntries(elements.map(e=>[e.path,{sha:nextTree[e.path],content:e.content}]));
    const restored=await hydrate(packed,p=>newFiles[p]||read(p),nextTree,profile,hashBlob);
    req(eq(restored,head),"Compaction failed exact logical state round-trip");
    return {elements,raw:packed,covered_revision:cut,compacted_revision:end};
  }
  return {partitionInventory,partitionPlan,verifyPartitions,historyDigest,pack,hydrate,compactPlan};
})
