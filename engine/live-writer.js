(function createLiveWriter(P,R,A,W,I,C,H,X,K,ruleFiles,V,U){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},eq=R.equal,hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
  const fixtureBranch=b=>/^runtime-v2\/production-fixture-[a-z0-9-]+$/.test(b);
  async function base(transport,branch,includeHistory=true){
    const ref=await transport.readRef(branch),tree=await transport.readTree(ref);
    req(hex(ref)&&tree&&hex(tree.sha)&&tree.files,"Exact branch tree required");
    async function read(path){const f=await transport.readFile(path,ref);req(f&&f.sha===tree.files[path]&&typeof f.content==="string","Pinned file mismatch "+path);return f}
    const [actFile,headFile,historyFile]=await Promise.all([read(P.activationPath),read(P.headPath),includeHistory?read(P.historyPath):Promise.resolve(null)]);
    const activation=JSON.parse(actFile.content),rawHead=JSON.parse(headFile.content),h=rawHead.history_storage?await H.hydrate(rawHead,read,tree.files,P.profile,transport.hashBlob):rawHead;
    req(branch==="main"&&activation.mode==="active"&&activation.new_event_writes_on_main===true&&h.mode==="active"||fixtureBranch(branch)&&h.mode==="fixture"&&activation.mode==="fixture","Writer not activated for this branch");
    req(activation.entrypoint===P.headPath&&activation.baseline_checkpoint===h.baseline_checkpoint,"Activation/head identity mismatch");
    req(activation.history_blob===tree.files[P.historyPath],"Historical guard changed");
    if(activation.profile_path){
      req(activation.profile_blob===tree.files[activation.profile_path],"Campaign profile pin changed");
      req(eq(JSON.parse((await read(activation.profile_path)).content),P.profile),"Campaign profile differs from trusted connector");
    }
    req(K&&ruleFiles,"Selected rule loader is missing");
    K.verifyActivation(P.profile,P.rules,ruleFiles,activation,tree.files,transport.hashBlob);
    const ruleReceipt=K.effectiveReceipt(P.profile,P.rules,ruleFiles,activation,tree.files,transport.hashBlob,P.hash);
    const history=historyFile?JSON.parse(historyFile.content):null;
    P.validateHead(h);if(history)P.validateHistory(history,h);req(eq(P.fingerprint(tree.files),h.recovery),"Recovery not indexed by atomic current state");
    if(activation.recovery_partition_index===true)H.verifyPartitions(tree.files,P.profile,transport.hashBlob,P.json,h.recovery);
    return {ref,tree,read,activation,head:h,rawHead,history,ruleReceipt};
  }
  async function open(transport,branch,requested=[]){
    const b=await base(transport,branch,false),[ownerFile,experienceFile]=await Promise.all([b.read(P.profile.owner_checkpoint),P.profile.experience_path?b.read(P.profile.experience_path):Promise.resolve(null)]),owner=ownerFile.content;
    const experience=experienceFile?(req(U,"Experience validator unavailable"),U.validateExperience(JSON.parse(experienceFile.content),P.profile.campaign_id)):null;
    const m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(owner);req(m,"Missing owner checkpoint");
    const pinPaths=[...new Set([...Object.keys(b.head.baseline_sources),...P.profile.context_paths,...P.rules.source_paths,...P.profile.effective_rule_sources,...requested])];
    const currentPins=Object.fromEntries(pinPaths.map(p=>[p,b.tree.files[p]||null]));
    return {...P.route(b.head,b.tree.files,m[1]),ref:b.ref,head_blob:b.tree.files[P.headPath],source_commit:b.head.baseline_commit,last_event_id:b.head.last_event_id,last_request_id:b.head.turns.at(-1)?.request_id||b.head.baseline_request_id,scheme_pins:b.head.scheme_pins,source_pins:currentPins,ruleset:b.ruleReceipt,experience:experience?{preferences:experience.preferences,source_pin:experienceFile.sha}:null,changed_baseline_sources:Object.keys(b.head.baseline_sources).filter(p=>b.head.baseline_sources[p]!==b.tree.files[p])};
  }
  function hotState(state){const {schemes,...hot}=state;return hot}
  function hotPacket(packet){
    const {schemes,...state}=packet.state;
    return {...packet,state,scheme_count:Object.keys(schemes).length,world_review_required:"Elapsed fictional time or changed signals require reviewDue and the original review receipt"};
  }
  async function openHot(transport,branch,requested=[]){return hotPacket(await open(transport,branch,requested))}
  async function reviewDue(transport,branch,through,signals=[],expectedRevision,expectedCheckpoint){
    const b=await base(transport,branch,false),h=b.head;
    req(Number.isSafeInteger(expectedRevision)&&expectedRevision===h.revision&&expectedCheckpoint===h.checkpoint,"Stale scene: reopen hot packet before world review");
    req(Array.isArray(signals)&&signals.every(s=>typeof s==="string"&&/^[a-z0-9-]+$/.test(s)),"Invalid changed signals");
    req(A.moment(through)>=A.moment(W.stamp(h.state.clock)),"Cannot review a proposed earlier clock without exact recovery evidence");
    const context={scheme_tables:{}};
    if(P.profile.scheme_paths.some(p=>b.tree.files[p]!==h.scheme_pins[p]))for(const p of P.profile.scheme_paths)context.scheme_tables[p]=await b.read(p);
    const snapshot=P.schemeSnapshot(h,b.tree.files,context),index=A.buildDueIndex(snapshot.schemes);
    const due=A.selectDue(snapshot.schemes,index,through,signals);
    return {ref:b.ref,revision:h.revision,checkpoint:h.checkpoint,through,signals:[...new Set(signals)],scheme_pins:snapshot.pins,total_schemes:Object.keys(snapshot.schemes).length,next_timed_review:index.timed[0]?.at??null,due:due.map(d=>({...d,row:R.clone(snapshot.schemes[d.id])})),read_only:true};
  }
  function turnPins(head,entry,tree){
    const paths=[...new Set([...Object.keys(head.baseline_sources),...P.profile.context_paths,...P.rules.source_paths,...P.profile.effective_rule_sources,...entry.events.flatMap(e=>e.owner_paths||[])])];
    return Object.fromEntries(paths.map(p=>[p,tree[p]||null]));
  }
  async function commitTurn(transport,branch,entry){
    req(branch==="main"||fixtureBranch(branch),"Unapproved branch");
    const b=await base(transport,branch),h=b.head,path=P.chunkPath(entry);
    req((h.mode==="fixture")===(entry.runtime_v2?.fixture===true),"Fixture/production mismatch");
    if(Object.hasOwn(b.tree.files,path)){
      const old=await b.read(path),record=h.turns.find(t=>t.path===path);
      req(record&&record.blob===old.sha&&record.digest===P.hash(JSON.parse(old.content))&&eq(JSON.parse(old.content),entry),"Conflicting retry; preserve exact original");
      return {status:"idempotent",commit:b.ref,head:h,head_blob:b.tree.files[P.headPath],original_path:path,original_blob:old.sha,source_pins:turnPins(h,entry,b.tree.files),ruleset:b.ruleReceipt};
    }
    req(eq(entry.runtime_v2?.ruleset,b.ruleReceipt),"Accepted turn must cite the current exact ruleset selection");
    req(entry.base_commit===b.ref,"Base changed; preserve accepted rolls, recheck relevant pins and rebind before publishing");
    const context={scheme_tables:{},evidence_files:{}};
    if(entry.npc_review){
      const tables=P.profile.scheme_paths;
      if(tables.some(p=>b.tree.files[p]!==h.scheme_pins[p]))for(const p of tables)context.scheme_tables[p]=await b.read(p);
      for(const c of entry.npc_review.checks){
        if(c.earlier_source&&!context.evidence_files[c.earlier_source])context.evidence_files[c.earlier_source]=await b.read(c.earlier_source);
        if(c.outcome==="reused"){const p=c.source.split("#")[0];if(!context.evidence_files[p])context.evidence_files[p]=await b.read(p)}
      }
    }
    const reports=(entry.runtime_v2?.news_review||[]).filter(r=>r.outcome==="delivered").map(r=>r.report);
    if(reports.length){
      context.news_catalog=await b.read(P.profile.news_catalog);
      const paths=[...new Set(reports.map(n=>n?.source_path).filter(Boolean))].filter(p=>!context.evidence_files[p]);
      for(const p of paths)context.evidence_files[p]=await b.read(p);
    }
    context.effective_ruleset=b.ruleReceipt;
    const prepared=P.prepare(h,b.history,entry,b.ref,b.tree.files,context);
    const originalBlob=transport.hashBlob(prepared.raw);
    const plan=P.finish(prepared,originalBlob,b.tree.files);
    const storedHead=b.rawHead.history_storage?H.pack(plan.head,b.rawHead.history_storage):plan.head;
    const elements=plan.tree_elements.map(x=>x.path===path?{path,mode:"100644",type:"blob",content:prepared.raw}:x.path===P.headPath?{path:P.headPath,mode:"100644",type:"blob",content:P.json(storedHead)}:x);
    if(b.activation.recovery_partition_index===true){
      const prospective={...b.tree.files,[path]:originalBlob};
      const parts=H.partitionPlan(prospective,P.profile,transport.hashBlob,P.json);
      req(parts.manifest.original_count===plan.head.recovery.count&&parts.manifest.inventory_digest===plan.head.recovery.sha256,"Partition plan disagrees with accepted recovery");
      elements.push(...parts.elements);
    }
    const tree=await transport.createTree(b.tree.sha,elements);
    const commit=await transport.createCommit(b.ref,tree,(h.mode==="fixture"?"SYNTHETIC ONLY: ":"Accepted play: ")+entry.request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Ref rejected: inspect exact prior outcome before any retry");
    const [published,original,headFile]=await Promise.all([transport.readTree(commit),transport.readFile(path,commit),transport.readFile(P.headPath,commit)]);
    req(original.sha===originalBlob&&published.files[path]===originalBlob&&original.content===prepared.raw&&headFile.sha===published.files[P.headPath]&&eq(JSON.parse(headFile.content),storedHead),"Atomic transaction readback mismatch");
    if(storedHead.history_storage)req(eq(await H.hydrate(storedHead,p=>transport.readFile(p,commit),published.files,P.profile,transport.hashBlob),plan.head),"Compacted head readback differs");
    req(eq(P.fingerprint(published.files),plan.head.recovery),"Published recovery index mismatch");
    if(b.activation.recovery_partition_index===true)H.verifyPartitions(published.files,P.profile,transport.hashBlob,P.json,plan.head.recovery);
    // Later unrelated maintenance commits do not invalidate the already verified durable turn.
    return {status:"verified",commit,head:plan.head,head_blob:headFile.sha,original_path:path,original_blob:originalBlob,source_pins:turnPins(plan.head,entry,published.files),ruleset:b.ruleReceipt};
  }
  async function queueBoundary(transport,branch,request_id,reason){
    const b=await base(transport,branch,false),active=JSON.parse((await b.read(P.profile.active_recovery)).content);
    req(active.entries.length===0,"Earlier projection is in progress; retain current playable state");
    const raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const pending=P.pending(b.head,m[1]);if(!pending.length)return {status:"already_projected"};
    if(request_id===null){request_id="PLAY-V2-PROJ-"+P.hash([m[1],pending[0].request_id,pending.at(-1).request_id]).slice(0,24).toUpperCase();reason=I.pendingPlan(b.head,pending).eligible_reason||"chat_handoff"}
    const boundary=P.boundary(b.head,m[1],request_id,reason),path=(P.profile.boundary_root+"/")+request_id+".json";
    if(Object.hasOwn(b.tree.files,path)){const f=await b.read(path);req(eq(JSON.parse(f.content),boundary),"Conflicting immutable boundary");return {status:"durable",path,commit:b.ref}}
    // Reuse only an exact boundary-inventory index; rebuild from immutable originals on drift.
    let index=null;
    if(Object.hasOwn(b.tree.files,P.profile.boundary_index)){index=JSON.parse((await b.read(P.profile.boundary_index)).content)}
    if(!I.valid(index,b.tree.files,P.profile,transport.hashBlob)){
      const paths=Object.keys(I.pins(b.tree.files,P.profile)),files={};
      for(let i=0;i<paths.length;i+=8){const batch=paths.slice(i,i+8),rows=await Promise.all(batch.map(p=>b.read(p)));batch.forEach((p,j)=>files[p]=rows[j])}
      index=I.build(files,b.tree.files,P.profile);
    }
    const prior=I.overlap(index,boundary,pending);
    if(prior)return {status:"earlier_boundary_exists",path:prior.path};
    const content=P.json(boundary),indexContent=P.json(I.append(index,path,boundary,transport.hashBlob(content),content));
    const tree=await transport.createTree(b.tree.sha,[{path,mode:"100644",type:"blob",content},{path:P.profile.boundary_index,mode:"100644",type:"blob",content:indexContent}]),commit=await transport.createCommit(b.ref,tree,"Queue existing accepted projection "+request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Boundary ref rejected");
    const [f,idx]=await Promise.all([transport.readFile(path,commit),transport.readFile(P.profile.boundary_index,commit)]);req(f.content===content&&idx.content===indexContent,"Boundary/index readback mismatch");
    return {status:"durable",path,commit};
  }
  async function projectionStatus(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    return {ref:b.ref,revision:b.head.revision,checkpoint:b.head.checkpoint,owner_checkpoint:m[1],...I.pendingPlan(b.head,P.pending(b.head,m[1]))};
  }
  async function historyPage(transport,branch,after=0,limit=P.profile.history_page_size){
    const b=await base(transport,branch,false);return I.historyPage(b.head,after,limit,P.profile.history_page_size);
  }
  async function planHistorySegments(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const p=I.segmentPlan(b.head,m[1],P.profile.history_page_size);return {covered_revision:p.covered_revision,segment_count:p.segments.length,uncompacted_tail:p.uncompacted_tail,compatibility_head_retained:true};
  }
  async function sealHistorySegments(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const plan=I.sealPlan(b.head,m[1],b.tree.files,P.profile,transport.hashBlob,P.json);
    if(!plan.elements.length)return {status:"no_change",covered_revision:plan.covered_revision,segments:plan.manifest.segments.length};
    const tree=await transport.createTree(b.tree.sha,plan.elements),commit=await transport.createCommit(b.ref,tree,"Seal derived verified history segments");
    req(await transport.updateRef(branch,b.ref,commit)===true,"History segment ref rejected");
    const published=await transport.readTree(commit);
    req(plan.elements.every(e=>published.files[e.path]===transport.hashBlob(e.content))&&published.files[P.headPath]===b.tree.files[P.headPath],"History segment readback mismatch");
    return {status:"verified",commit,covered_revision:plan.covered_revision,segments:plan.manifest.segments.length};
  }
  async function compactHistory(transport,branch){
    const b=await base(transport,branch,true),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const active=JSON.parse((await b.read(P.profile.active_recovery)).content);
    req(active.entries.length===0&&m[1]===b.head.checkpoint,"Physical compaction requires fully verified owner coverage and no in-flight projection");
    if(branch==="main"&&b.activation.history_compaction_enabled!==true)return {status:"held_for_real_downstream_parity",covered_revision:b.head.revision};
    const p=await H.compactPlan(b.head,b.rawHead,m[1],b.tree.files,P.profile,b.read,transport.hashBlob,P.json);
    if(!p.elements.length)return {status:"no_change",covered_revision:p.covered_revision,compacted_revision:p.compacted_revision};
    const tree=await transport.createTree(b.tree.sha,p.elements),commit=await transport.createCommit(b.ref,tree,"Lossless verified covered history compaction");
    req(await transport.updateRef(branch,b.ref,commit)===true,"Compaction ref rejected");
    const published=await transport.readTree(commit);
    req(p.elements.every(e=>published.files[e.path]===transport.hashBlob(e.content)),"Compaction readback pin mismatch");
    const headFile=await transport.readFile(P.headPath,commit),recovered=await H.hydrate(JSON.parse(headFile.content),x=>transport.readFile(x,commit),published.files,P.profile,transport.hashBlob);
    req(eq(recovered,b.head)&&eq(P.fingerprint(published.files),b.head.recovery),"Compaction changed logical state or accepted originals");
    return {status:"verified",commit,covered_revision:p.covered_revision,compacted_revision:p.compacted_revision};
  }
  async function geography(b){
    const path=P.profile.geography_catalog;
    if(!path)return {resolver:null,pin:null};
    const source=await b.read(path);
    return {resolver:X.geography(source.content,b.tree.files),pin:{path,blob:source.sha}};
  }
  async function catalogue(transport,branch,kind,scope,expectedRevision,expectedCheckpoint){
    const b=await base(transport,branch,false),h=b.head;
    req(h.revision===expectedRevision&&h.checkpoint===expectedCheckpoint,"Stale development lookup");
    const info=X.describe(P.profile),path=info.catalogues[kind];req(typeof path==="string","Unknown catalogue");
    const [source,geo]=await Promise.all([b.read(path),geography(b)]),selection=X.select(kind,source.content,scope,geo.resolver),rows=selection.rows;
    req(rows.every(r=>Object.hasOwn(b.tree.files,r.source)),"Catalogue owner source missing");
    return {campaign_id:P.profile.campaign_id,revision:h.revision,checkpoint:h.checkpoint,source_pin:source.sha,geography_pin:geo.pin,geographic_matches:selection.matches,kind,candidates:rows,read_only:true,conditional_only:true,eligibility_evaluated:false,required_checks:X.eligibilityChecks};
  }
  async function newsChannels(transport,branch,expectedRevision,expectedCheckpoint,regions=[]){
    const b=await base(transport,branch,false),h=b.head;
    req(h.revision===expectedRevision&&h.checkpoint===expectedCheckpoint,"Stale news review scene");
    req(Array.isArray(regions)&&regions.every(s=>typeof s==="string"&&s.length),"Actual regional scope required");
    const [channels,catalog,geo]=await Promise.all([b.read(P.profile.news_channels),b.read(P.profile.news_catalog),geography(b)]);
    const major=new Set(A.csv(catalog.content).filter(a=>a.scale==="major").map(a=>a.id));
    const selection=X.regional(A.csv(channels.content).filter(r=>major.has(r.arc)),regions,geo.resolver);
    return {revision:h.revision,checkpoint:h.checkpoint,source_pin:channels.sha,geography_pin:geo.pin,geographic_matches:selection.matches,pending:h.world_news?.pending||[],candidates:selection.rows,read_only:true,not_actual_news:true,eligibility_evaluated:false,required_checks:X.eligibilityChecks};
  }
  async function playerView(transport,branch){
    const b=await base(transport,branch,false);req(V&&P.profile.discovery_path,"Player projection is unavailable for this profile");
    const discovery=await b.read(P.profile.discovery_path);req(b.activation.discovery_seed_blob===discovery.sha,"Unapproved atlas discovery seed change");
    const knowledge=JSON.parse(discovery.content);
    return V.project(b.head,P.profile,knowledge);
  }
  async function commitTurnHot(transport,branch,entry){
    const {head,...receipt}=await commitTurn(transport,branch,entry);
    return {...receipt,ref:receipt.commit,revision:head.revision,checkpoint:head.checkpoint,last_event_id:head.last_event_id,last_request_id:head.turns.at(-1)?.request_id||head.baseline_request_id,state:hotState(head.state),scheme_pins:head.scheme_pins,scheme_count:Object.keys(head.state.schemes).length,world_news:head.world_news||{schema_version:1,pending:[],delivered:[]}};
  }
  return {open,openHot,playerView,reviewDue,newsChannels,commitTurn,commitTurnHot,queueBoundary,projectionStatus,historyPage,planHistorySegments,sealHistorySegments,compactHistory,catalogue,composeTurn:C.compose};
})
