(function createTransactionAdapter(R){
  const req=(x,m)=>{if(!x)throw Error(m)};
  async function commitTurn(transport,branch,campaign,event){
    req(typeof branch==="string"&&/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Live main is not enabled");
    req(campaign==="runtime-smoke"||campaign==="valenthia","Unknown campaign route");
    req(event?.campaign_id===campaign&&/^EVT-V2-[A-Z0-9-]{1,120}$/.test(event.event_id),"Invalid event identity");
    const root=campaign==="runtime-smoke"?"campaigns/_runtime-smoke":"campaigns/valenthia",hp=root+"/live/head.json",ep=root+"/events/"+event.event_id+".json";
    const base=await transport.readRef(branch);
    const tree=await transport.readTree(base);
    req(tree&&typeof tree.sha==="string"&&tree.files&&tree.files[hp],"Missing exact base head");
    const headFile=await transport.readFile(hp,base);
    req(headFile.sha===tree.files[hp],"Head blob mismatch");
    const head=JSON.parse(headFile.content);
    R.validateHead(head);req(head.campaign_id===campaign,"Campaign head mismatch");
    if(head.mode==="shadow")req(R.checkPins(head.source_pins,tree.files).ok,"Stale source pins");
    let existing=null;
    if(Object.hasOwn(tree.files,ep)){
      const f=await transport.readFile(ep,base);req(f.sha===tree.files[ep],"Existing event blob mismatch");existing=JSON.parse(f.content);
    }
    const plan=R.planCommit(head,event,existing,branch);
    if(plan.status==="idempotent")return {status:"idempotent",commit:base,head:plan.head};
    const treeSha=await transport.createTree(tree.sha,plan.tree_elements);
    const commit=await transport.createCommit(base,treeSha,"SHADOW ONLY: "+event.event_id+"; never merge synthetic state");
    // A write error can occur after publication. Do not reapply or manufacture a new ID.
    // The caller must inspect the branch and retry the identical event.
    const advanced=await transport.updateRef(branch,base,commit);
    req(advanced===true,"Ref update rejected; inspect and retry identical event");
    const after=await transport.readRef(branch);
    req(after===commit,"Branch advanced after publication; inspect exact commit before retry");
    const newTree=await transport.readTree(commit);
    const [e,f]=await Promise.all([transport.readFile(ep,commit),transport.readFile(hp,commit)]);
    req(e.sha===newTree.files[ep]&&f.sha===newTree.files[hp]&&R.equal(JSON.parse(e.content),event)&&R.equal(JSON.parse(f.content),plan.head),"Published transaction readback mismatch");
    return {status:"verified",commit,head:plan.head,blobs:{event:e.sha,head:f.sha}};
  }
  return {commitTurn};
})
