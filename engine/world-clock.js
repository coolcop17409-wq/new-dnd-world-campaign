(function createWorldClock(R,A){
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0,clone=R.clone;
  const stamp=t=>"D"+t.day+"T"+String(Math.floor(t.minute/60)).padStart(2,"0")+":"+String(t.minute%60).padStart(2,"0");
  function resolve(domain,from,to,event){
    const start=A.moment(stamp(from)),cutoff=A.moment(stamp(to));req(cutoff>=start,"Cannot reverse world clock");
    const d=clone(domain),schemes=d.state.schemes,r=event.npc_review,accepted=new Set(event.accepted_ids);
    if(!r){req(cutoff===start,"Elapsed time requires an explicit global review, including quiet intervals");return {domain:d,checks:[]}}
    req(r.through===stamp(to)&&Array.isArray(r.signals)&&r.signals.every(txt)&&Array.isArray(r.checks),"NPC review cutoff or signals invalid");
    const initial=new Set(A.due(schemes,r.through,r.signals).map(x=>x.id)),seen=new Set(),ids=new Set();
    let previousAt=start;
    for(let i=0;i<r.checks.length;i++){
      const c=r.checks[i],row=schemes[c.scheme],at=A.moment(c.at);
      req(Object.hasOwn(schemes,c.scheme)&&row.next_check!=="closed"&&row.last_review===c.previous,"Stale, closed or unknown scheme");
      req(at>=previousAt&&at<=cutoff&&txt(c.basis),"Review outside actual interval or missing evidence");
      req(["acted","ended","reused","blocked","choice"].includes(c.outcome),"Unknown scheme outcome");
      if(c.outcome==="choice")req(at===cutoff&&txt(c.basis),"Passed a reachable player choice");
      if(c.outcome==="ended")req(c.next_check==="closed","Ended scheme not closed");
      if(c.next_check==="closed")req(["ended","reused"].includes(c.outcome),"Invalid closure");
      if(!["closed","signal"].includes(c.next_check))req(A.moment(c.next_check)>at,"Next timed review not after actual attempt");
      if(["acted","ended"].includes(c.outcome))req(accepted.has(c.event_id),"Actual scheme result needs accepted event");
      if(c.outcome==="reused")throw Error("Reused historical outcome requires exact external owner-evidence verifier; use legacy path");
      const currentDue=A.due(schemes,c.at,r.signals).some(x=>x.id===c.scheme);
      req(currentDue,"Scheme not eligible at actual review time");
      const receipt=(event.legacy_entry?.request_id||event.event_id)+"/"+(i+1);
      req(!ids.has(receipt),"Duplicate review receipt");ids.add(receipt);
      row.next_check=c.next_check;row.last_review=receipt;
      if(c.wake_on!==undefined){req(Array.isArray(c.wake_on)&&c.wake_on.length&&c.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Bad replacement wake signals");row.wake_on=c.wake_on.join(" ")}
      if(["acted","ended"].includes(c.outcome)){row.last_verified_milestone=c.basis;row.last_event=c.event_id}
      previousAt=at;seen.add(c.scheme);
    }
    req([...initial].every(x=>seen.has(x))&&A.due(schemes,r.through).length===0,"Outstanding timed or signaled scheme review");
    return {domain:d,checks:clone(r.checks)};
  }
  return {stamp,resolve};
})
