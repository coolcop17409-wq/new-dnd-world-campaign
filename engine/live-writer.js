(function createLiveWriter(P,R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},eq=R.equal,hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
  const fixtureBranch=b=>/^runtime-v2\/production-fixture-[a-z0-9-]+$/.test(b);
  async function base(transport,branch,includeHistory=true){
    const ref=await transport.readRef(branch),tree=await transport.readTree(ref);
    req(hex(ref)&&tree&&hex(tree.sha)&&tree.files,"Exact branch tree required");
    async function read(path){const f=await transport.readFile(path,ref);req(f&&f.sha===tree.files[path]&&typeof f.content==="string","Pinned file mismatch "+path);return f}
    const activation=JSON.parse((await read(P.activationPath)).content),h=JSON.parse((await read(P.headPath)).content);
    req(branch==="main"&&activation.mode==="active"&&activation.new_event_writes_on_main===true&&h.mode==="active"||fixtureBranch(branch)&&h.mode==="fixture"&&activation.mode==="fixture","Writer not activated for this branch");
    req(activation.entrypoint===P.headPath&&activation.baseline_checkpoint===h.baseline_checkpoint,"Activation/head identity mismatch");
    req(activation.history_blob===tree.files[P.historyPath],"Historical guard changed");
    const history=includeHistory?JSON.parse((await read(P.historyPath)).content):null;
    P.validateHead(h);if(history)P.validateHistory(history,h);req(eq(P.fingerprint(tree.files),h.recovery),"Recovery not indexed by atomic current state");
    return {ref,tree,read,activation,head:h,history};
  }
  async function open(transport,branch,requested=[]){
    const b=await base(transport,branch,false),owner=(await b.read("campaign/continuity/campaign-state.md")).content;
    const m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(owner);req(m,"Missing owner checkpoint");
    const pinPaths=[...new Set([...Object.keys(b.head.baseline_sources),"campaign/continuity/session-log.md","campaign/continuity/quests.md","campaign/continuity/npcs.md",...requested])];
    const currentPins=Object.fromEntries(pinPaths.map(p=>[p,b.tree.files[p]||null]));
    return {...P.route(b.head,b.tree.files,m[1]),ref:b.ref,head_blob:b.tree.files[P.headPath],source_commit:b.head.baseline_commit,last_event_id:b.head.last_event_id,last_request_id:b.head.turns.at(-1)?.request_id||b.head.baseline_request_id,scheme_pins:b.head.scheme_pins,source_pins:currentPins,changed_baseline_sources:Object.keys(b.head.baseline_sources).filter(p=>b.head.baseline_sources[p]!==b.tree.files[p])};
  }
  async function commitTurn(transport,branch,entry){
    req(branch==="main"||fixtureBranch(branch),"Unapproved branch");
    const b=await base(transport,branch),h=b.head,path=P.chunkPath(entry);
    req((h.mode==="fixture")===(entry.runtime_v2?.fixture===true),"Fixture/production mismatch");
    if(Object.hasOwn(b.tree.files,path)){
      const old=await b.read(path),record=h.turns.find(t=>t.path===path);
      req(record&&record.blob===old.sha&&record.digest===P.hash(JSON.parse(old.content))&&eq(JSON.parse(old.content),entry),"Conflicting retry; preserve exact original");
      return {status:"idempotent",commit:b.ref,head:h,original_path:path,original_blob:old.sha};
    }
    req(entry.base_commit===b.ref,"Base changed; preserve accepted rolls, recheck relevant pins and rebind before publishing");
    const context={scheme_tables:{},evidence_files:{}};
    if(entry.npc_review){
      const tables=["data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"];
      if(tables.some(p=>b.tree.files[p]!==h.scheme_pins[p]))for(const p of tables)context.scheme_tables[p]=await b.read(p);
      for(const c of entry.npc_review.checks){
        if(c.earlier_source&&!context.evidence_files[c.earlier_source])context.evidence_files[c.earlier_source]=await b.read(c.earlier_source);
        if(c.outcome==="reused"){const p=c.source.split("#")[0];if(!context.evidence_files[p])context.evidence_files[p]=await b.read(p)}
      }
    }
    const prepared=P.prepare(h,b.history,entry,b.ref,b.tree.files,context);
    const originalBlob=transport.hashBlob(prepared.raw);
    const plan=P.finish(prepared,originalBlob,b.tree.files);
    const elements=plan.tree_elements.map(x=>x.path===path?{path,mode:"100644",type:"blob",content:prepared.raw}:x);
    const tree=await transport.createTree(b.tree.sha,elements);
    const commit=await transport.createCommit(b.ref,tree,(h.mode==="fixture"?"SYNTHETIC ONLY: ":"Accepted play: ")+entry.request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Ref rejected: inspect exact prior outcome before any retry");
    const published=await transport.readTree(commit);
    const [original,headFile]=await Promise.all([transport.readFile(path,commit),transport.readFile(P.headPath,commit)]);
    req(original.sha===originalBlob&&published.files[path]===originalBlob&&original.content===prepared.raw&&headFile.sha===published.files[P.headPath]&&eq(JSON.parse(headFile.content),plan.head),"Atomic transaction readback mismatch");
    req(eq(P.fingerprint(published.files),plan.head.recovery),"Published recovery index mismatch");
    // Later unrelated maintenance commits do not invalidate the already verified durable turn.
    return {status:"verified",commit,head:plan.head,head_blob:headFile.sha,original_path:path,original_blob:originalBlob};
  }
  async function queueBoundary(transport,branch,request_id,reason){
    const b=await base(transport,branch,false),active=JSON.parse((await b.read("automation/recovery/active.json")).content);
    req(active.entries.length===0,"Earlier projection is in progress; retain current playable state");
    const raw=(await b.read("campaign/continuity/campaign-state.md")).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const pending=P.pending(b.head,m[1]);if(!pending.length)return {status:"already_projected"};
    const boundary=P.boundary(b.head,m[1],request_id,reason),path="automation/recovery/boundaries/"+request_id+".json";
    if(Object.hasOwn(b.tree.files,path)){const f=await b.read(path);req(eq(JSON.parse(f.content),boundary),"Conflicting immutable boundary");return {status:"durable",path,commit:b.ref}}
    // An existing boundary with any of this pending prefix prevents duplicate submission.
    for(const p of Object.keys(b.tree.files).filter(p=>p.startsWith("automation/recovery/boundaries/")&&p.endsWith(".json"))){
      const f=JSON.parse((await b.read(p)).content);
      if(f.source_checkpoint===boundary.source_checkpoint&&f.records.some(r=>pending.some(t=>t.path===r.path)))return {status:"earlier_boundary_exists",path:p};
    }
    const content=P.json(boundary),tree=await transport.createTree(b.tree.sha,[{path,mode:"100644",type:"blob",content}]),commit=await transport.createCommit(b.ref,tree,"Queue existing accepted projection "+request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Boundary ref rejected");
    const f=await transport.readFile(path,commit);req(f.content===content,"Boundary readback mismatch");
    return {status:"durable",path,commit};
  }
  return {open,commitTurn,queueBoundary};
})
