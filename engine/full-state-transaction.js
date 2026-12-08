(function createFullStateTransaction(R,C,S){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)};
  const root="campaigns/_runtime-smoke";
  const ep=id=>root+"/events/"+id+".json";
  const hp=root+"/live/head.json",mp=root+"/state/manifest.json";
  function guard(branch,head){req(/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Main and other live branches prohibited");req(head.mode==="synthetic"&&head.campaign_id==="runtime-smoke","Synthetic fixture only");R.validateHead(head)}
  function prepare(branch,head,manifest,files,event,existing){
    guard(branch,head);
    const domain=S.join(manifest,files);req(domain.checkpoint===head.checkpoint,"Manifest/head mismatch");
    req(/^EVT-V2-[A-Z0-9-]{1,120}$/.test(event.event_id),"Invalid event path");
    if(existing!==null){req(R.equal(existing,event)&&head.last_event_id===event.event_id&&head.applied_ids.includes(event.event_id),"Duplicate event conflict or older revision");return {status:"idempotent",tree_elements:[],head,manifest,domain}}
    const next=C.applyTurn(head,domain,event),sh=S.split(next.domain,root);
    req(R.equal(S.join(sh.manifest,sh.files),next.domain),"Roundtrip mismatch");
    return {status:"prepared",head:next.head,domain:next.domain,manifest:sh.manifest,files:sh.files,tree_elements:[{path:ep(event.event_id),mode:"100644",type:"blob",content:R.json(event)},{path:hp,mode:"100644",type:"blob",content:R.json(next.head)},...S.changed(manifest,sh,root)]}
  }
  function rollback(branch,head,manifest,files,baseHead,baseManifest,baseFiles,event,existing){
    guard(branch,head);guard(branch,baseHead);
    const current=S.join(manifest,files),prior=S.join(baseManifest,baseFiles);
    req(current.checkpoint===head.checkpoint&&prior.checkpoint===baseHead.checkpoint,"Invalid rollback checkpoints");
    req(event.mode==="synthetic"&&event.campaign_id==="runtime-smoke"&&event.kind==="test_rollback"&&/^EVT-V2-[A-Z0-9-]{1,120}$/.test(event.event_id),"Invalid rollback fixture");
    if(existing!==null){req(R.equal(existing,event)&&head.last_event_id===event.event_id,"Rollback retry conflict");return {status:"idempotent",tree_elements:[],head,manifest,domain:current}}
    req(event.expected_revision===head.revision&&event.predecessor===head.last_event_id&&event.source_checkpoint===head.checkpoint&&event.restore_checkpoint===baseHead.checkpoint,"Stale rollback");
    req(event.restore_head_hash===S.sha256(R.canon(baseHead))&&event.restore_domain_hash===S.sha256(R.canon(prior)),"Unpinned rollback baseline");
    req(head.revision>baseHead.revision&&!head.applied_ids.includes(event.event_id),"Rollback already used or no prior state");
    const restored=R.clone(baseHead);restored.revision=head.revision+1;restored.applied_ids=[...head.applied_ids,event.event_id];restored.rng_batch_ids=R.clone(head.rng_batch_ids);restored.last_event_id=event.event_id;restored.checkpoint=event.destination_checkpoint;
    req(typeof restored.checkpoint==="string"&&restored.checkpoint!==head.checkpoint&&restored.checkpoint!==baseHead.checkpoint,"Rollback must retain new revision identity");
    R.validateHead(restored);prior.checkpoint=restored.checkpoint;
    const sh=S.split(prior,root);
    return {status:"prepared",head:restored,domain:prior,manifest:sh.manifest,files:sh.files,tree_elements:[{path:ep(event.event_id),mode:"100644",type:"blob",content:R.json(event)},{path:hp,mode:"100644",type:"blob",content:R.json(restored)},...S.changed(manifest,sh,root)]}
  }
  async function execute(transport,branch,event,restore=null){
    req(/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Live main is not enabled");
    const base=await transport.readRef(branch),tree=await transport.readTree(base);
    const read=async p=>{const f=await transport.readFile(p,base);req(f.sha===tree.files[p],"Base blob mismatch "+p);return f.content};
    const head=JSON.parse(await read(hp)),manifest=JSON.parse(await read(mp));
    // Caller may retain verified shard bytes for this exact manifest; never accept changed bytes.
    const files=await transport.readShards(manifest,base,tree);const existing=Object.hasOwn(tree.files,ep(event.event_id))?JSON.parse(await read(ep(event.event_id))):null;
    const plan=restore?rollback(branch,head,manifest,files,restore.head,restore.manifest,restore.files,event,existing):prepare(branch,head,manifest,files,event,existing);
    if(plan.status==="idempotent")return {status:"idempotent",commit:base,head:plan.head,manifest:plan.manifest};
    const treeSha=await transport.createTree(tree.sha,plan.tree_elements),commit=await transport.createCommit(base,treeSha,"SYNTHETIC ONLY: "+event.event_id);
    req(await transport.updateRef(branch,base,commit)===true,"Ref rejected: inspect before retry");
    req(await transport.readRef(branch)===commit,"Published ref moved; inspect exact commit");
    const after=await transport.readTree(commit);
    for(const e of plan.tree_elements){const f=await transport.readFile(e.path,commit);req(f.sha===after.files[e.path]&&f.content===e.content,"Published blob mismatch "+e.path)}
    for(const r of plan.manifest.records){const changed=plan.tree_elements.find(e=>e.path===r.path);req(changed||after.files[r.path]===tree.files[r.path],"Unchanged shard blob drift")}
    return {status:"verified",commit,head:plan.head,manifest:plan.manifest,changed_paths:plan.tree_elements.map(e=>e.path)};
  }
  return {prepare,rollback,execute}
})
