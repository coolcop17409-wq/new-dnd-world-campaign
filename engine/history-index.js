(function createHistoryIndex(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},clone=R.clone,eq=R.equal;
  const isBoundary=(p,profile)=>p.startsWith(profile.boundary_root+"/")&&p.endsWith(".json");
  function pins(tree,profile){return Object.fromEntries(Object.entries(tree).filter(([p])=>isBoundary(p,profile)).sort((a,b)=>a[0].localeCompare(b[0])))}
  function build(files,tree,profile){
    const source=pins(tree,profile),bySource=Object.create(null),raw=Object.create(null);
    req(eq(Object.keys(files).sort(),Object.keys(source).sort()),"Incomplete boundary inventory");
    for(const [path,file] of Object.entries(files).sort((a,b)=>a[0].localeCompare(b[0]))){
      req(file.sha===source[path],"Boundary blob changed");raw[path]=file.content;const d=JSON.parse(file.content);
      req(d.schema_version===2&&d.ready===true&&typeof d.source_checkpoint==="string"&&Array.isArray(d.records)&&d.records.length,"Invalid immutable boundary");
      (bySource[d.source_checkpoint]??=[]).push({path,destination:d.destination_checkpoint,records:d.records.map(r=>r.path)});
    }
    return {schema_version:2,pins:source,raw,by_source:bySource};
  }
  function valid(index,tree,profile,hashBlob){
    try{
      if(!index||index.schema_version!==2||!eq(index.pins,pins(tree,profile))||!index.raw||typeof hashBlob!=="function")return false;
      const files=Object.fromEntries(Object.entries(index.raw).map(([path,content])=>[path,{sha:hashBlob(content),content}]));
      return eq(build(files,tree,profile),index);
    }catch(e){return false}
  }
  function overlap(index,boundary,pending){
    const paths=new Set(pending.map(x=>x.path));
    return Object.values(index.by_source).flat().find(r=>r.records.some(p=>paths.has(p)))||null;
  }
  function append(index,path,boundary,blob,raw){
    req(!Object.hasOwn(index.pins,path),"Duplicate boundary index entry");
    const i=clone(index);i.pins[path]=blob;i.raw[path]=raw;(i.by_source[boundary.source_checkpoint]??=[]).push({path,destination:boundary.destination_checkpoint,records:boundary.records.map(r=>r.path)});i.by_source[boundary.source_checkpoint].sort((a,b)=>a.path.localeCompare(b.path));return i;
  }
  function historyPage(head,after=0,limit=64,max=64){
    req(Number.isSafeInteger(after)&&after>=0&&after<=head.revision&&Number.isSafeInteger(limit)&&limit>0&&limit<=max,"Invalid history page");
    const rows=head.turns.slice(after,after+limit),next=after+rows.length;
    return {revision:head.revision,checkpoint:head.checkpoint,after,through:next,has_more:next<head.revision,turns:clone(rows)};
  }
  function segmentPlan(head,coveredCheckpoint,size=64){
    req(Number.isSafeInteger(size)&&size>0&&size<=256,"Invalid segment size");
    const end=coveredCheckpoint===head.baseline_checkpoint?0:head.turns.findIndex(t=>t.destination_checkpoint===coveredCheckpoint)+1;
    req(coveredCheckpoint===head.baseline_checkpoint||end>0,"Owner checkpoint outside accepted history");
    const segments=[];
    for(let start=0;start+size<=end;start+=size){const rows=head.turns.slice(start,start+size);segments.push({schema_version:1,campaign_id:head.campaign_id,first_revision:start+1,last_revision:start+size,source_checkpoint:rows[0].source_checkpoint,destination_checkpoint:rows.at(-1).destination_checkpoint,turns:clone(rows)})}
    return {covered_revision:end,segments,uncompacted_tail:end%size,compatibility_head_retained:true};
  }
  function pendingPlan(head,pending){
    const explicit=[...pending].reverse().find(t=>t.sync_reason)?.sync_reason;
    return {pending_count:pending.length,first_request:pending[0]?.request_id||null,last_request:pending.at(-1)?.request_id||null,eligible_reason:explicit||(pending.length>=8?"substantive_exchanges":null),maintenance_pickup_allowed:pending.length>0};
  }
    function sealPlan(head,coveredCheckpoint,tree,profile,hashBlob,json){
    const result=segmentPlan(head,coveredCheckpoint,profile.history_page_size),root=profile.live_root+"/history-segments";
    const elements=[],sealed=[];
    for(const segment of result.segments){
      const path=root+"/revisions-"+String(segment.first_revision).padStart(8,"0")+"-"+String(segment.last_revision).padStart(8,"0")+".json",content=json(segment),sha=hashBlob(content);
      if(Object.hasOwn(tree,path))req(tree[path]===sha,"Sealed history segment conflicts with accepted history");
      else elements.push({path,mode:"100644",type:"blob",content});
      sealed.push({path,sha,first_revision:segment.first_revision,last_revision:segment.last_revision});
    }
    const manifest={schema_version:1,campaign_id:head.campaign_id,covered_revision:result.covered_revision-result.uncompacted_tail,segments:sealed,derived_only:true,compatibility_head_retained:true};
    const path=root+"/manifest.json",content=json(manifest);
    if(tree[path]!==hashBlob(content)&&sealed.length)elements.push({path,mode:"100644",type:"blob",content});
    return {manifest,covered_revision:result.covered_revision,elements};
  }
  return {pins,build,valid,overlap,append,historyPage,segmentPlan,sealPlan,pendingPlan};
})
