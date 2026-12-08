(function createRuntime(){
  "use strict";
  const fail=m=>{throw Error(m)};
  const require=(x,m)=>{if(!x)fail(m)};
  const own=(x,k)=>x!==null&&typeof x==="object"&&Object.hasOwn(x,k);
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const str=x=>typeof x==="string"&&x.trim().length>0;
  const integer=x=>Number.isSafeInteger(x);
  const nonneg=x=>integer(x)&&x>=0;
  const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x);
  const eventId=x=>typeof x==="string"&&/^EVT-V2-[A-Z0-9-]{1,120}$/.test(x);
  const canon=x=>{
    if(x===null||typeof x==="boolean"||typeof x==="string")return JSON.stringify(x);
    if(typeof x==="number"){require(Number.isFinite(x),"Non-finite JSON number");return JSON.stringify(x)}
    if(Array.isArray(x))return "["+x.map(canon).join(",")+"]";
    require(obj(x),"Unsupported JSON value");
    return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canon(x[k])).join(",")+"}";
  };
  const equal=(a,b)=>canon(a)===canon(b);
  const clone=x=>JSON.parse(canon(x));
  const json=x=>JSON.stringify(x,null,2)+"\n";
  const time=t=>{require(obj(t)&&integer(t.day)&&t.day>=0&&integer(t.minute)&&t.minute>=0&&t.minute<1440,"Invalid fictional clock");return t.day*1440+t.minute};
  const position=p=>{require(obj(p)&&integer(p.x)&&integer(p.y)&&(!own(p,"z")||integer(p.z)),"Invalid position");return p};
  const actor=(s,k)=>{require(id(k)&&own(s.actors,k),"Unknown actor: "+k);return s.actors[k]};
  function validateHead(h){
    require(obj(h)&&h.schema_version===1&&["shadow","synthetic"].includes(h.mode),"Unactivated or invalid runtime mode");
    require(id(h.campaign_id)&&nonneg(h.revision)&&str(h.last_event_id)&&str(h.checkpoint),"Invalid runtime identity");
    require(obj(h.state)&&obj(h.state.actors)&&obj(h.state.supplies)&&obj(h.state.positions)&&obj(h.state.scene),"Missing state");
    const s=h.state;time(s.clock);require(str(s.scene.id)&&str(s.scene.location)&&str(s.scene.description)&&str(s.scene.pending),"Incomplete scene/pending decision");
    require(Array.isArray(s.scene.present)&&new Set(s.scene.present).size===s.scene.present.length,"Invalid party list");
    for(const k of s.scene.present)actor(s,k);
    require(Array.isArray(h.applied_ids)&&new Set(h.applied_ids).size===h.applied_ids.length&&h.applied_ids.every(eventId),"Invalid event history");
    require(Array.isArray(h.rng_batch_ids)&&new Set(h.rng_batch_ids).size===h.rng_batch_ids.length&&h.rng_batch_ids.every(x=>/^[0-9a-f]{32}$/.test(x)),"Invalid RNG history");
    for(const [k,a] of Object.entries(s.actors)){
      require(id(k)&&obj(a)&&str(a.name)&&["player","dm"].includes(a.controller),"Invalid actor");
      if(a.hp!==null)require(obj(a.hp)&&nonneg(a.hp.current)&&nonneg(a.hp.max)&&a.hp.current<=a.hp.max&&a.hp.max>0,"HP bounds");
      require(a.purse_cp===null||nonneg(a.purse_cp),"Purse bounds");
      require(obj(a.resources),"Missing resource map");
      for(const [n,r] of Object.entries(a.resources))require(str(n)&&obj(r)&&nonneg(r.current)&&nonneg(r.max)&&r.current<=r.max,"Resource bounds");
    }
    for(const [k,v] of Object.entries(s.supplies))require(id(k)&&nonneg(v),"Supply bounds");
    for(const [k,p] of Object.entries(s.positions)){actor(s,k);position(p)}
    require(s.queue===null||Array.isArray(s.queue),"Invalid event queue");
    if(s.queue!==null)validateQueue(s.queue);
    canon(h);return h;
  }
  function validateQueue(queue){
    const seen=new Set();
    for(const e of queue){
      require(obj(e)&&id(e.id)&&!seen.has(e.id)&&["pending","closed"].includes(e.status)&&str(e.source),"Invalid queue record");
      seen.add(e.id);require(e.at===null||nonneg(e.at),"Invalid queue time");
      require(Array.isArray(e.wake_on)&&e.wake_on.every(id),"Invalid queue signal");
      require(e.at!==null||e.wake_on.length||e.status==="closed","Unreachable queue record");
      require(Array.isArray(e.requires)&&e.requires.every(id),"Invalid queue prerequisites");
    }
    for(const e of queue)require(e.requires.every(k=>seen.has(k)&&k!==e.id),"Unknown/self queue dependency");
    const map=new Map(queue.map(e=>[e.id,e])),visiting=new Set(),done=new Set();
    function visit(k){if(done.has(k))return;require(!visiting.has(k),"Queue dependency cycle");visiting.add(k);for(const d of map.get(k).requires)visit(d);visiting.delete(k);done.add(k)}
    for(const k of seen)visit(k);
  }
  function selectDue(queue,through,signals=[]){
    validateQueue(queue);require(nonneg(through)&&Array.isArray(signals)&&signals.every(id),"Invalid queue cutoff/signals");
    const closed=new Set(queue.filter(e=>e.status==="closed").map(e=>e.id));
    return queue.filter(e=>e.status==="pending"&&((e.at!==null&&e.at<=through)||e.wake_on.some(k=>signals.includes(k)))).map(e=>({id:e.id,at:e.at,effective_at:e.at!==null&&e.at<=through?e.at:through,source:e.source,blocked_by:e.requires.filter(k=>!closed.has(k))})).sort((a,b)=>a.effective_at-b.effective_at||(a.id<b.id?-1:a.id>b.id?1:0));
  }
  function reviewTime(s,event,to){
    const changed=to>time(s.clock);
    if(!changed&&!event.world_review)return;
    require(s.queue!==null,"World-clock integration not migrated; use existing DM procedure");
    const r=event.world_review;
    require(obj(r)&&r.through===to&&Array.isArray(r.signals)&&Array.isArray(r.checks),"Missing world review");
    const due=selectDue(s.queue,to,r.signals),map=new Map(s.queue.map(x=>[x.id,x]));
    require(equal(r.checks.map(x=>x.id),due.map(x=>x.id)),"Missing/out-of-order world check");
    for(const check of r.checks){
      const q=map.get(check.id);require(str(check.evidence)&&["held","resolved","choice"].includes(check.outcome),"Invalid world disposition");
      require(!q.requires.some(k=>map.get(k).status!=="closed")||check.outcome==="held","Unmet world prerequisite");
      if(check.outcome==="choice")require(check.at===to,"Cannot pass a reachable decision");
      if(check.outcome==="resolved"){q.status="closed";continue}
      require(check.next_at===null||integer(check.next_at)&&check.next_at>to,"Invalid next world check");
      require(Array.isArray(check.wake_on)&&check.wake_on.every(id),"Missing next trigger");
      q.at=check.next_at;q.wake_on=clone(check.wake_on);
    }
    validateQueue(s.queue);
  }
  function validateRng(h,r){
    require(obj(r)&&["rolled","no_rolls"].includes(r.status),"Missing RNG evidence");
    if(r.status==="no_rolls"){require(str(r.reason)&&!own(r,"receipts"),"Invalid no-roll receipt");return []}
    require(Array.isArray(r.receipts)&&r.receipts.length>0,"Empty roll receipt");
    const seen=new Set(h.rng_batch_ids),rolls=new Set(),added=[];
    for(const b of r.receipts){
      require(obj(b)&&b.schema_version===1&&b.generator==="python.secrets.randbelow"&&typeof b.batch_id==="string"&&/^[0-9a-f]{32}$/.test(b.batch_id)&&!seen.has(b.batch_id),"Invalid or reused RNG batch");
      seen.add(b.batch_id);added.push(b.batch_id);require(Array.isArray(b.rolls)&&b.rolls.length,"Empty rolls");
      for(const roll of b.rolls){require(str(roll.id)&&!rolls.has(roll.id)&&integer(roll.sides)&&roll.sides>=2&&Array.isArray(roll.faces)&&roll.faces.length&&roll.faces.every(f=>integer(f)&&f>=1&&f<=roll.sides),"Invalid or duplicated roll");rolls.add(roll.id)}
    }
    return added;
  }
  function authorize(a,op,allowConsequence=false){
    require(str(op.evidence),"Missing operation evidence");
    if(a.controller==="player"){
      require(obj(op.authorization)&&str(op.authorization.evidence),"Missing player authorization");
      require(["player","standing_delegation",...(allowConsequence?["rules_consequence"]:[])].includes(op.authorization.kind),"Unauthorized player action");
    }
  }
  function operation(s,o){
    require(obj(o)&&str(o.evidence),"Missing typed operation evidence");
    if(o.type==="hp"){
      const a=actor(s,o.actor);require(a.hp!==null&&a.hp.current===o.before,"HP before mismatch");
      require(integer(o.amount)&&o.amount>0&&["damage","healing"].includes(o.kind),"Invalid adjudicated HP effect");
      require(a.hp.current>0,"Zero-HP mechanics are not implemented");
      const target=o.kind==="damage"?Math.max(0,a.hp.current-o.amount):Math.min(a.hp.max,a.hp.current+o.amount);
      require(target>0,"Zero-HP mechanics are not implemented");
      require(target===o.after,"HP arithmetic mismatch");a.hp.current=target;
    }else if(o.type==="resource"){
      const a=actor(s,o.actor);authorize(a,o);
      require(str(o.resource)&&own(a.resources,o.resource),"Unknown resource");
      const r=a.resources[o.resource];require(r.max>0&&r.current===o.before,"Resource before mismatch or retired feature");
      require(integer(o.amount)&&o.amount>0&&["spend","recover"].includes(o.kind),"Invalid resource amount");
      if(o.kind==="recover")require(str(o.recovery_basis),"Recovery must have verified qualifying basis");
      const target=r.current+(o.kind==="spend"?-o.amount:o.amount);
      require(nonneg(target)&&target<=r.max&&target===o.after,"Resource range/arithmetic mismatch");r.current=target;
    }else if(o.type==="currency"){
      const a=actor(s,o.actor);authorize(a,o,true);
      require(a.purse_cp!==null&&a.purse_cp===o.before&&integer(o.delta),"Currency before mismatch");
      const target=a.purse_cp+o.delta;require(nonneg(target)&&target===o.after,"Currency arithmetic mismatch");a.purse_cp=target;
    }else if(o.type==="supply"){
      require(id(o.supply)&&own(s.supplies,o.supply)&&s.supplies[o.supply]===o.before&&integer(o.delta),"Supply before mismatch");
      require(obj(o.authorization)&&str(o.authorization.evidence)&&["player","rules_consequence","standing_delegation"].includes(o.authorization.kind),"Missing supply authorization");
      const target=o.before+o.delta;require(nonneg(target)&&target===o.after,"Supply arithmetic mismatch");s.supplies[o.supply]=target;
    }else if(o.type==="position"){
      const a=actor(s,o.actor);authorize(a,o,true);
      require(own(s.positions,o.actor)&&equal(s.positions[o.actor],o.before),"Position before mismatch");position(o.after);s.positions[o.actor]=clone(o.after);
    }else fail("Unsupported operation: "+o.type);
  }
  function applyTurn(head,event){
    validateHead(head);
    require(obj(event)&&event.schema_version===1&&event.mode===head.mode&&event.campaign_id===head.campaign_id,"Event mode/campaign mismatch");
    require(eventId(event.event_id)&&!head.applied_ids.includes(event.event_id),"Duplicate or invalid event ID");
    require(event.expected_revision===head.revision&&event.predecessor===head.last_event_id&&event.source_checkpoint===head.checkpoint,"Stale revision/predecessor");
    require(str(event.evidence)&&str(event.destination_checkpoint)&&event.destination_checkpoint!==head.checkpoint&&obj(event.scene)&&Array.isArray(event.operations),"Incomplete typed turn");
    require(str(event.scene.id)&&str(event.scene.location)&&str(event.scene.description)&&str(event.scene.pending)&&Array.isArray(event.scene.present),"Incomplete destination scene");
    require(Array.isArray(event.player_rolls)&&event.player_rolls.every(r=>str(r.evidence)&&integer(r.sides)&&r.sides>=2&&Array.isArray(r.faces)&&r.faces.length>0&&r.faces.every(f=>integer(f)&&f>=1&&f<=r.sides)),"Invalid player roll evidence");
    const batches=validateRng(head,event.rng_evidence),next=clone(head);
    const t=time(event.clock);require(t>=time(next.state.clock),"Cannot reverse time");
    reviewTime(next.state,event,t);
    for(const op of event.operations)operation(next.state,op);
    next.state.clock=clone(event.clock);next.state.scene=clone(event.scene);
    next.checkpoint=event.destination_checkpoint;next.last_event_id=event.event_id;next.revision++;
    next.applied_ids.push(event.event_id);next.rng_batch_ids.push(...batches);
    if(next.baseline_context)next.baseline_context.current=false;
    validateHead(next);return next;
  }
  function planCommit(head,event,existing,branch){
    validateHead(head);
    require(typeof branch==="string"&&/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Shadow/synthetic transaction cannot target live main");
    require(head.mode==="synthetic"||head.mode==="shadow","Live activation absent");
    require(eventId(event?.event_id),"Invalid event file ID");
    const root=head.mode==="synthetic"?"campaigns/_runtime-smoke":"campaigns/"+head.campaign_id;
    if(existing!==null){
      require(equal(existing,event)&&head.last_event_id===event.event_id&&head.applied_ids.includes(event.event_id),"Conflicting or old event; inspect durable state");
      return {status:"idempotent",head:clone(head),tree_elements:[]};
    }
    const next=applyTurn(head,event);
    return {status:"prepared",head:next,tree_elements:[{path:root+"/events/"+event.event_id+".json",mode:"100644",type:"blob",content:json(event)},{path:root+"/live/head.json",mode:"100644",type:"blob",content:json(next)}]};
  }
  function resolveEntity(index,key,role="dm"){
    require(obj(index)&&obj(index.entities)&&id(key)&&own(index.entities,key),"Unknown indexed entity");
    const e=index.entities[key];require(role==="dm"||role==="player","Invalid visibility role");
    require(role==="dm"||e.visibility==="player_known","Unrevealed or mixed record");
    return clone(e);
  }
  function checkPins(pins,tree){
    require(obj(pins)&&obj(tree),"Missing source pins/tree");
    const bad=Object.entries(pins).filter(([p,sha])=>!own(tree,p)||tree[p]!==sha).map(([p])=>p);
    return {ok:bad.length===0,changed:bad};
  }
  return {canon,equal,clone,json,validateHead,validateQueue,selectDue,applyTurn,planCommit,resolveEntity,checkPins};
})
