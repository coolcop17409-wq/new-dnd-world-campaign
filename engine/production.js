(function createProduction(R,S,A,W,profile,N,rules,Actions){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o!==null&&typeof o==="object"&&Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),txt=x=>typeof x==="string"&&x.trim().length>0,nn=x=>Number.isSafeInteger(x)&&x>=0;
  const eq=R.equal,clone=R.clone,json=R.json,hash=x=>S.sha256(R.canon(x)),hex=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
  const id=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,199}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x);
  const key=x=>typeof x==="string"&&x.length>0&&x.length<=300&&!["__proto__","prototype","constructor"].includes(x);
  req(obj(profile)&&profile.schema_version===1&&id(profile.campaign_id)&&id(profile.player_id)&&Array.isArray(profile.required_actor_ids)&&profile.required_actor_ids.includes(profile.player_id)&&new Set(profile.required_actor_ids).size===profile.required_actor_ids.length&&profile.required_actor_ids.every(id)&&nn(profile.rest_progress_limit)&&profile.rest_progress_limit>0,"Invalid campaign profile");
  req(rules&&rules.edition==="2014"&&rules.campaign_id===profile.campaign_id&&rules.id===profile.ruleset_id&&rules.selection_path===profile.ruleset_path&&rules.parameters.rest.progress_limit===profile.rest_progress_limit,"Explicit matching campaign ruleset required");
  profile=clone(profile);
  const pathOK=p=>typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x==="."||x==="..");
  req([profile.live_root,profile.activation_path,profile.owner_checkpoint,profile.recovery_root,profile.active_recovery,profile.boundary_root,profile.news_catalog,profile.news_channels,profile.boundary_index,...profile.scheme_paths,...profile.context_paths,...profile.owner_prefixes].every(pathOK),"Invalid campaign source routing");
  const root=profile.live_root,headPath=root+"/current.json",historyPath=root+"/history-index.json",activationPath=profile.activation_path;
  const schemePaths=profile.scheme_paths,prefixes=profile.owner_prefixes;
  const ownerPath=p=>typeof p==="string"&&prefixes.some(x=>p.startsWith(x))&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x==="."||!x);
  const chunkPath=e=>{const m=/^PLAY-REC-D(\d{3,4})-V2-[A-Z0-9-]{1,140}$/.exec(e.request_id);req(m,"New runtime requires unique V2 recovery ID");return profile.recovery_root+"/D"+m[1]+"/"+e.request_id+".json"};
  const stamp=t=>{req(obj(t)&&nn(t.day)&&nn(t.minute)&&t.minute<1440,"Invalid fictional clock");return t.day*1440+t.minute};
  const checkTime=(cp,t)=>{const m=/^D(\d{1,5})-([01]\d|2[0-3])([0-5]\d)-[A-Z0-9-]+$/.exec(cp);req(m&&Number(m[1])===t.day&&Number(m[2])*60+Number(m[3])===t.minute,"Checkpoint clock mismatch")};
  function exactJson(x){
    if(x===null||typeof x==="boolean"||typeof x==="string")return;
    if(typeof x==="number"){req(Number.isSafeInteger(x),"Use exact integers or decimal strings in runtime transactions");return}
    if(Array.isArray(x)){for(const v of x)exactJson(v);return}
    req(obj(x),"Invalid JSON value");
    for(const [k,v] of Object.entries(x)){req(key(k)&&!/[^\u0000-\uFFFF]/u.test(k),"Unsafe JSON key");exactJson(v)}
  }
  function fingerprint(tree){const chunks=Object.fromEntries(Object.entries(tree).filter(([p])=>p.startsWith(profile.recovery_root+"/")&&p.endsWith(".json")));return {count:Object.keys(chunks).length,sha256:hash(chunks)}}
  function validateActor(a,k){
    req(obj(a)&&txt(a.name)&&["player","dm"].includes(a.controller)&&((k===profile.player_id)===(a.controller==="player")),"Actor identity/controller mismatch");
    req(a.hp===null||obj(a.hp)&&nn(a.hp.current)&&nn(a.hp.max)&&a.hp.max>0&&a.hp.current<=a.hp.max,"Invalid HP");
    req(a.purse_cp===null||nn(a.purse_cp),"Invalid purse");
    if(a.ac!==undefined&&a.ac!==null)req(Number.isSafeInteger(a.ac)&&a.ac>=0,"Invalid AC");
    req(obj(a.resources),"Missing actor resources");
    if(own(a.resources,"Martial Points"))req(rules.parameters.martial&&rules.characters[k]?.martial_enrolled===true,"Martial Points are not enabled for this campaign actor");
    for(const [k,p] of Object.entries(a.resources))req(key(k)&&obj(p)&&nn(p.current)&&nn(p.max)&&p.current<=p.max,"Invalid resource pool "+k);
    if(a.combat!==undefined&&a.combat!==null){req(obj(a.combat)&&eq(a.combat.hp,a.hp),"Combat HP mirror mismatch");req(nn(a.combat.temp_hp)&&["conscious","dying","stable","dead"].includes(a.combat.life)&&Array.isArray(a.combat.conditions),"Combat state missing");if(a.hp)req(a.hp.current>0?a.combat.life==="conscious":a.combat.life!=="conscious","HP/life contradiction")}
    if(a.hp&&a.hp.current===0)req(a.combat&&["dying","stable","dead"].includes(a.combat.life),"Zero HP needs explicit resolved life state");
  }
  function validateState(s){
    req(obj(s)&&obj(s.actors)&&obj(s.scene)&&obj(s.positions)&&obj(s.supplies)&&obj(s.rest)&&obj(s.item_state)&&obj(s.travel)&&obj(s.context)&&obj(s.domain_facts)&&obj(s.schemes),"Incomplete live state");
    stamp(s.clock);
    for(const [k,a] of Object.entries(s.actors)){req(id(k),"Invalid actor ID");validateActor(a,k)}
    for(const k of profile.required_actor_ids)req(own(s.actors,k),"Missing tracked companion record "+k);
    req(txt(s.scene.id)&&txt(s.scene.location)&&txt(s.scene.phase)&&txt(s.scene.description)&&txt(s.scene.pending)&&Array.isArray(s.scene.present)&&new Set(s.scene.present).size===s.scene.present.length&&s.scene.present.every(k=>own(s.actors,k)),"Incomplete actual scene");
    for(const [k,p] of Object.entries(s.positions))req(own(s.actors,k)&&obj(p)&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y)&&(!own(p,"z")||Number.isSafeInteger(p.z)),"Invalid position "+k);
    for(const [k,v] of Object.entries(s.supplies))req(id(k)&&nn(v),"Invalid supply balance");
    for(const [k,r] of Object.entries(s.rest))req(own(s.actors,k)&&obj(r)&&nn(r.progress)&&r.progress<rules.parameters.rest.progress_limit&&nn(r.last_full_day)&&r.last_full_day<=s.clock.day,"Invalid rest counter");
    for(const [k,r] of Object.entries(s.item_state))req(key(k)&&obj(r)&&txt(r.custody)&&txt(r.source)&&(!own(r,"current")||nn(r.current)&&nn(r.max)&&r.current<=r.max),"Invalid item/charge state");
    for(const [k,r] of Object.entries(s.schemes))req(id(k)&&r.scheme_id===k&&txt(r.actor_id)&&ownerPath(r.owner_path)&&txt(r.last_review)&&txt(r.wake_on)&&(["closed","signal"].includes(r.next_check)||Number.isSafeInteger(A.moment(r.next_check))),"Invalid scheme cursor");
    if(s.combat!==null){
      const c=s.combat;req(obj(c)&&Array.isArray(c.order)&&c.order.length&&new Set(c.order.map(x=>x.id)).size===c.order.length&&c.order.every(x=>own(s.actors,x.id)&&Number.isSafeInteger(x.total))&&nn(c.index)&&c.index<c.order.length&&nn(c.round)&&c.round>0&&obj(c.budgets),"Invalid combat initiative");
      for(let i=1;i<c.order.length;i++)req(c.order[i-1].total>=c.order[i].total,"Initiative order mismatch");
      for(const [k,b] of Object.entries(c.budgets)){req(own(s.actors,k)&&obj(b),"Unknown combat budget");for(const x of ["action","bonus","reaction","movement"])req(nn(b[x]),"Invalid action budget")}
    }
    for(const [k,f] of Object.entries(s.domain_facts)){req(key(k)&&obj(f)&&ownerPath(f.owner_path)&&txt(f.record_id)&&id(f.event_id)&&["dm","mixed","player_known"].includes(f.visibility)&&txt(f.basis)&&own(f,"value"),"Invalid domain fact");if(f.visibility==="player_known")req(txt(f.disclosure),"Player-known fact needs actual disclosure");validateFact(f)}
    exactJson(s);return s;
  }
  function validateHead(h){
    req(obj(h)&&h.schema_version===2&&["active","fixture"].includes(h.mode)&&h.campaign_id===profile.campaign_id&&nn(h.revision)&&id(h.checkpoint)&&id(h.last_event_id)&&hex(h.baseline_commit)&&txt(h.baseline_checkpoint),"Invalid production head");
    validateState(h.state);checkTime(h.checkpoint,h.state.clock);
    req(obj(h.scheme_pins)&&schemePaths.every(p=>hex(h.scheme_pins[p])),"Missing scheme owner pins");
    req(obj(h.baseline_sources)&&Object.values(h.baseline_sources).every(hex),"Missing pinned historical source locators");
    req(obj(h.recovery)&&nn(h.recovery.count)&&/^[a-f0-9]{64}$/.test(h.recovery.sha256),"Missing recovery fingerprint");
    req(Array.isArray(h.turns)&&Array.isArray(h.new_event_ids)&&Array.isArray(h.new_rng_batch_ids)&&new Set(h.new_event_ids).size===h.new_event_ids.length&&new Set(h.new_rng_batch_ids).size===h.new_rng_batch_ids.length,"Invalid live event indexes");
    let cp=h.baseline_checkpoint;const requests=new Set();
    for(const r of h.turns){req(obj(r)&&id(r.request_id)&&!requests.has(r.request_id)&&r.source_checkpoint===cp&&id(r.destination_checkpoint)&&r.destination_checkpoint!==cp&&hex(r.blob)&&/^[a-f0-9]{64}$/.test(r.digest)&&chunkPath(r)===r.path,"Broken live turn chain");cp=r.destination_checkpoint;requests.add(r.request_id)}
    req(cp===h.checkpoint&&h.turns.length===h.revision,"Head revision/turn chain mismatch");
    req(eq(h.new_event_ids,h.turns.flatMap(t=>t.event_ids)),"Event index differs from exact turn receipts");
    if(h.revision)req(h.turns.at(-1).last_event_id===h.last_event_id,"Last event mismatch");
    if(h.world_news!==undefined){req(N,"World-news validator missing");N.validate(h.world_news)}
    exactJson(h);return h;
  }
  function validateHistory(history,h){
    req(history.schema_version===1&&history.checkpoint===h.baseline_checkpoint&&hex(history.source_commit)&&history.source_commit===h.baseline_commit&&Array.isArray(history.events)&&Array.isArray(history.requests)&&Array.isArray(history.rng_batches),"Wrong historical guard");
    req(history.recovery.count+h.revision===h.recovery.count&&Array.isArray(history.accepted_interval_paths),"Recovery count/guard mismatch");
    req([history.events,history.requests,history.rng_batches].every(a=>new Set(a).size===a.length),"Duplicate historical guard IDs");
    return history;
  }
  function checkOriginal(entry,head,history,base,tree){
    req(obj(entry)&&entry.schema_version===1&&entry.mode==="accepted_play"&&entry.base_commit===base,"Original mode/base mismatch");
    if(head.mode==="active")req(entry.runtime_v2?.fixture!==true,"Synthetic fixture prohibited in production");
    const path=chunkPath(entry);req(!own(tree,path),"Original path exists; retry exact bytes only");
    req(entry.source_checkpoint===head.checkpoint&&id(entry.destination_checkpoint)&&entry.destination_checkpoint!==head.checkpoint&&txt(entry.source_evidence)&&txt(entry.pending_action),"Original exact checkpoint/evidence missing");
    req(!history.requests.includes(entry.request_id)&&!head.turns.some(x=>x.request_id===entry.request_id),"Duplicate recovery ID");
    req(Array.isArray(entry.depends_on)&&entry.depends_on.every(id)&&new Set(entry.depends_on).size===entry.depends_on.length,"Invalid dependencies");
    const predecessor=head.turns.at(-1)?.request_id||head.baseline_request_id;req(entry.depends_on.includes(predecessor),"Missing causal predecessor");
    const knownRequests=new Set([...history.requests,...head.turns.map(x=>x.request_id)]);req(entry.depends_on.every(x=>knownRequests.has(x)),"Unknown recovery dependency");
    req(Array.isArray(entry.events)&&entry.events.length,"Accepted event list required");
    const seen=new Set([...history.events,...head.new_event_ids]),events=new Map();
    for(const ev of entry.events){req(obj(ev)&&id(ev.event_id)&&!seen.has(ev.event_id)&&ev.accepted===true&&txt(ev.before)&&txt(ev.after)&&txt(ev.evidence)&&Array.isArray(ev.owner_paths)&&ev.owner_paths.length&&new Set(ev.owner_paths).size===ev.owner_paths.length&&ev.owner_paths.every(ownerPath),"Invalid/duplicate original event");seen.add(ev.event_id);events.set(ev.event_id,ev)}
    const rd=entry.rng_evidence,rolls=new Set(),batches=[],known=new Set([...history.rng_batches,...head.new_rng_batch_ids]);
    req(obj(rd)&&["rolled","no_rolls"].includes(rd.status),"RNG declaration required");
    if(rd.status==="no_rolls")req(txt(rd.reason)&&(!own(rd,"receipts")||Array.isArray(rd.receipts)&&!rd.receipts.length),"Invalid no-roll declaration");
    else{req(Array.isArray(rd.receipts)&&rd.receipts.length,"Missing executed receipt");for(const b of rd.receipts){req(b.schema_version===1&&b.generator==="python.secrets.randbelow"&&/^[a-f0-9]{32}$/.test(b.batch_id)&&!known.has(b.batch_id)&&Array.isArray(b.rolls)&&b.rolls.length,"Invalid/reused RNG batch");known.add(b.batch_id);batches.push(b.batch_id);const names=new Set();for(const r of b.rolls){req(txt(r.id)&&!names.has(r.id)&&Number.isSafeInteger(r.sides)&&r.sides>=2&&Array.isArray(r.faces)&&r.faces.length&&r.faces.every(f=>Number.isSafeInteger(f)&&f>=1&&f<=r.sides),"Invalid die evidence");names.add(r.id);rolls.add(b.batch_id+"/"+r.id)}}}
    req(obj(entry.quest_delivery)&&Array.isArray(entry.quest_delivery.scenes),"Missing quest delivery evidence");if(!entry.quest_delivery.scenes.length)req(txt(entry.quest_delivery.ordinary),"Quiet exchange needs reason");
    exactJson(entry);
    return {path,events,batches,rolls};
  }
  function authorization(op,entry){
    const a=op.authorization;req(obj(a)&&["player","standing_delegation","dm_independent","rules_consequence","explicit_correction"].includes(a.kind)&&txt(a.evidence),"Missing authority basis");
    if(op.player_choice)req(["player","standing_delegation","explicit_correction"].includes(a.kind),"Unchosen V action/spend");
    const d=entry.runtime_v2.player_decision;req(obj(d)&&["explicit","standing","none","correction"].includes(d.kind)&&txt(d.evidence),"Missing exact player decision/delegation");
    if(a.kind==="player"||a.kind==="explicit_correction")req(["explicit","correction"].includes(d.kind),"No player decision for this operation");
    if(a.kind==="standing_delegation")req(["explicit","standing"].includes(d.kind)&&txt(a.scope),"Standing authority must be scoped");
  }
  const roots=new Set(["actors","positions","scene","supplies","rest","travel","item_state","context","combat","domain_facts"]);
  const roles=new Set(["character_inventory","custody","npc_knowledge","relationship","quest","communication","estate","market","world","adjudicated"]);
  function validateFact(f){
    req(roles.has(f.kind),"Unclassified domain change");
    req(own(f,"before")&&own(f,"value"),"Domain change needs exact prior and result");
    if(f.kind==="character_inventory"){req(obj(f.value)&&txt(f.value.item)&&txt(f.value.holder)&&nn(f.value.quantity)&&txt(f.value.title),"Inventory quantity/custody/title required")}
    if(f.kind==="npc_knowledge")req(obj(f.value)&&txt(f.value.holder)&&txt(f.value.statement)&&txt(f.value.learning_basis),"Individual knowledge needs actual learning basis");
    if(f.kind==="communication")req(obj(f.value)&&txt(f.value.sender)&&txt(f.value.recipient)&&["dispatched","in_transit","delivered","failed","cancelled"].includes(f.value.status)&&txt(f.value.actual_basis),"Communication state requires actual delivery basis");
    if(f.kind==="quest")req(obj(f.value)&&txt(f.value.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(f.value.status),"Quest disposition required");
    if(f.kind==="estate"||f.kind==="market")req(obj(f.value)&&txt(f.value.record_type)&&txt(f.value.leg_id)&&txt(f.value.actual_basis),"Exact economic leg required, not a speculative balance");
  }
  function pathParent(state,path){
    req(Array.isArray(path)&&path.length>=1&&path.length<=8&&roots.has(path[0])&&path.every(key),"Unsupported state path");
    req(path.length>1||path[0]==="combat"||path[0]==="scene","Cannot replace entire state category");
    let p=state;for(const k of path.slice(0,-1)){req(own(p,k)&&obj(p[k]),"Missing or nonobject parent");p=p[k]}return [p,path.at(-1)];
  }
  function applyOperation(state,op,entry,events,tree){
    req(obj(op)&&id(op.event_id)&&events.has(op.event_id)&&txt(op.basis)&&txt(op.rule_source)&&["set","add","remove"].includes(op.op),"Unscoped operation");
    const event=events.get(op.event_id);req(ownerPath(op.owner_path)&&event.owner_paths.includes(op.owner_path),"State change missing owning event path");
    if(own(tree,op.owner_path))req(hex(op.source_pin)&&tree[op.owner_path]===op.source_pin,"Missing or stale owner pin for operation");else req(op.source_pin===null,"New owner path must explicitly be absent");
    authorization(op,entry);
    const [p,k]=pathParent(state,op.path),exists=own(p,k);
    if(op.path[0]==="actors"&&op.path[1]===profile.player_id||op.path[0]==="positions"&&op.path[1]===profile.player_id){
      const last=op.path.at(-1),resource=op.path[0]==="actors"&&op.path.includes("resources"),spend=resource&&typeof op.before==="number"&&typeof op.after==="number"&&op.after<op.before;
      if(spend||last==="purse_cp"&&typeof op.after==="number"&&op.after<op.before||op.path[0]==="positions"&&op.authorization.kind!=="rules_consequence"||resource&&op.path.length<5)req(["player","standing_delegation","explicit_correction"].includes(op.authorization.kind),"Player expenditure/movement needs actual authority");
      req(!(op.path[0]==="actors"&&op.path.length===2),"Do not replace/delete player actor record");
    }
    if(op.path[0]==="actors"&&op.path.length===2&&exists&&op.op==="set")throw Error("Update existing actor fields, not whole actor");
    if(op.path[0]==="actors"&&op.path.length>2){
      const field=op.path[2];
      req(!["controller","name"].includes(field)||op.authorization.kind==="explicit_correction","Actor identity is not a gameplay counter");
      if(field==="resources"&&op.path.length===3)throw Error("Update individual resource pools");
      if(field==="hp"&&op.path.length===3&&op.op==="set"&&op.before!==null&&op.after!==null)throw Error("Update numeric HP fields individually");
    }
    if(op.op==="add"){req(!exists&&op.before===null&&own(op,"after"),"Addition before mismatch");p[k]=clone(op.after)}
    else{req(exists&&own(op,"before")&&eq(p[k],op.before),"Before mismatch at "+op.path.join("/"));
      if(op.op==="remove"){req(op.after===null,"Removal must specify null");delete p[k]}
      else{req(own(op,"after"),"Missing after value");if(typeof op.before==="number"&&typeof op.after==="number")req(Number.isSafeInteger(op.delta)&&op.before+op.delta===op.after,"Numeric delta mismatch");p[k]=clone(op.after)}
    }
    if(op.path[0]==="domain_facts"){req(op.path.length===2&&op.op!=="remove"&&p[k].event_id===op.event_id&&p[k].owner_path===op.owner_path,"Domain fact must preserve accepted provenance");validateFact(p[k]);if(op.op==="set")req(eq(p[k].before,op.before.value),"Domain fact before differs from prior accepted value");if(p[k].kind==="quest"&&["accepted","declined","deferred","resumed"].includes(p[k].value.status))req(["player","standing_delegation","explicit_correction"].includes(op.authorization.kind),"Quest choice needs actual player authority")}
  }
  function schemeSnapshot(head,tree,context={}){
    const changed=schemePaths.some(p=>head.scheme_pins[p]!==tree[p]);
    if(!changed)return {schemes:clone(head.state.schemes),pins:clone(head.scheme_pins)};
    req(obj(context.scheme_tables)&&schemePaths.every(p=>context.scheme_tables[p]?.sha===tree[p]&&txt(context.scheme_tables[p].content)),"Scheme tables changed; reload both exact owners before review");
    const rows=A.parseSchemes(Object.fromEntries(schemePaths.map(p=>[p,context.scheme_tables[p].content])));
    const grouped=new Map();
    for(const t of head.turns)for(const [i,c] of (t.npc_review?.checks||[]).entries()){if(!grouped.has(c.scheme))grouped.set(c.scheme,[]);grouped.get(c.scheme).push({id:t.request_id+"/"+(i+1),check:c})}
    for(const [k,chain] of grouped){
      req(own(rows,k),"Reviewed scheme missing from owner table");
      const r=rows[k],i=chain.findIndex(x=>x.id===r.last_review),start=i<0?0:i+1;
      for(const x of chain.slice(start)){const c=x.check;req(r.last_review===c.previous&&r.next_check!=="closed","Forked or stale owner scheme review "+k);r.last_review=x.id;r.next_check=c.next_check;if(c.wake_on)r.wake_on=c.wake_on.join(" ");if(["acted","ended"].includes(c.outcome))r.last_verified_milestone=c.basis}
    }
    for(const k of Object.keys(head.state.schemes))req(own(rows,k),"Existing scheme removed; explicit reconciliation required");
    return {schemes:rows,pins:Object.fromEntries(schemePaths.map(p=>[p,tree[p]]))};
  }
  function evidenceFile(path,tree,context){const f=context.evidence_files?.[path];req(f&&f.sha===tree[path]&&txt(f.content),"Missing exact reused/earlier source "+path);return f.content}
  function checkpointMinute(cp){const m=/^D(\d+)-([01]\d|2[0-3])([0-5]\d)-/.exec(cp);req(m,"Earlier source has no verified clock");return Number(m[1])*1440+Number(m[2])*60+Number(m[3])}
  function reviewWorld(state,entry,events,tree,context,history,head){
    const from=state.clock,to=entry.runtime_v2.clock,review=entry.npc_review,changed=stamp(to)>stamp(from);
    req(stamp(to)>=stamp(from),"Cannot reverse fictional time without separate owner correction");
    if(!changed&&!review)return;
    req(review&&review.through===W.stamp(to)&&Array.isArray(review.signals)&&review.signals.every(txt)&&Array.isArray(review.checks),"Elapsed clock/changed signal needs original global review");
    const initial=new Set(A.due(state.schemes,review.through,review.signals).map(x=>x.id)),seen=new Set();
    let last=-1;
    for(const [i,c] of review.checks.entries()){
      const row=state.schemes[c.scheme],at=A.moment(c.at);
      req(own(state.schemes,c.scheme)&&row.next_check!=="closed"&&row.last_review===c.previous&&txt(c.basis),"Unknown, closed or forked scheme");
      req(at>=last&&at<=stamp(to),"World review out of actual causal order");
      if(at<stamp(from)){
        req(typeof c.earlier_source==="string"&&c.earlier_source.startsWith(profile.recovery_root+"/")&&/^D\d+\/PLAY-REC-[A-Z0-9-]+\.json$/.test(c.earlier_source.slice(profile.recovery_root.length+1)),"Earlier check requires original interval");
        const source=JSON.parse(evidenceFile(c.earlier_source,tree,context));
        req(source.mode==="accepted_play"&&history.accepted_interval_paths.includes(c.earlier_source)||source.mode==="accepted_play"&&head.turns.some(t=>t.path===c.earlier_source),"Earlier source is not verified accepted interval");
        req(checkpointMinute(source.source_checkpoint)<=at&&at<=checkpointMinute(source.destination_checkpoint),"Earlier check outside original elapsed interval");
        req(c.outcome!=="choice","Cannot invent missed reachable V decision");
      }
      req(["acted","ended","reused","blocked","choice"].includes(c.outcome),"Unknown scheme outcome");
      if(c.outcome==="choice")req(at===stamp(to),"Passed reachable choice");
      if(c.outcome==="ended")req(c.next_check==="closed","Ended scheme must close");
      if(c.next_check==="closed")req(["ended","reused"].includes(c.outcome),"Invalid closure");
      if(!["closed","signal"].includes(c.next_check))req(A.moment(c.next_check)>at,"Next check must follow actual attempt");
      if(["acted","ended"].includes(c.outcome))req(events.has(c.event_id),"Scheme outcome needs original accepted event");
      if(c.outcome==="reused"){
        const parts=String(c.source||"").split("#");req(parts.length===2&&txt(parts[1])&&(ownerPath(parts[0])||parts[0].startsWith(profile.recovery_root+"/")),"Invalid reuse source");
        const raw=evidenceFile(parts[0],tree,context);let found=false;
        if(parts[0].endsWith(".csv"))found=A.csv(raw).some(r=>["event_id","record_id","operation_id","request_id","effect_id","Event ID"].some(k=>r[k]===parts[1]));
        else if(parts[0].endsWith(".json")){const d=JSON.parse(raw);found=Array.isArray(d.events)&&d.events.some(e=>e.event_id===parts[1]&&e.accepted===true)}
        else {const escaped=parts[1].replace(/[.*+?^${}()|[\]\\]/g,"\\$&");found=new RegExp("(^|[^A-Za-z0-9_-])"+escaped+"($|[^A-Za-z0-9_-])").test(raw)}
        req(found,"Reused outcome is absent from exact source");
      }
      req(A.isDue(row,c.at,review.signals),"Scheme not eligible at actual review");
      if(c.wake_on!==undefined){req(Array.isArray(c.wake_on)&&c.wake_on.length&&c.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Invalid replacement wake signal");row.wake_on=c.wake_on.join(" ")}
      row.last_review=entry.request_id+"/"+(i+1);row.next_check=c.next_check;
      if(["acted","ended"].includes(c.outcome))row.last_verified_milestone=c.basis;
      last=at;seen.add(c.scheme);
    }
    req([...initial].every(x=>seen.has(x))&&A.due(state.schemes,review.through).length===0,"Outstanding due independent scheme");
  }
  function prepare(head,history,entry,base,tree,context={}){
    validateHead(head);validateHistory(history,head);
    req(hex(base)&&eq(fingerprint(tree),head.recovery),"Unindexed recovery exists or original changed; reconcile before play");
    const evidence=checkOriginal(entry,head,history,base,tree),v=entry.runtime_v2;
    req(obj(v)&&v.schema_version===1&&v.expected_revision===head.revision&&v.predecessor===head.last_event_id&&obj(v.clock)&&Array.isArray(v.operations)&&Array.isArray(v.dispositions)&&Array.isArray(v.roll_uses),"Missing runtime transaction or stale revision");
    if(context.effective_ruleset)req(eq(v.ruleset,context.effective_ruleset),"Effective rule version mismatch");
    if(v.action_plan!==undefined){req(Actions,"Executable action verifier unavailable");Actions.verify(head,entry,tree)}
    checkTime(entry.destination_checkpoint,v.clock);
    req(v.player_decision&&["explicit","standing","none","correction"].includes(v.player_decision.kind)&&txt(v.player_decision.evidence),"Missing player authority evidence");
    const uses=new Set();for(const r of v.roll_uses){req(obj(r)&&evidence.rolls.has(r.ref)&&!uses.has(r.ref)&&evidence.events.has(r.event_id)&&txt(r.calculation)&&txt(r.rule_source),"Raw roll must be accounted exactly once");uses.add(r.ref)}req(uses.size===evidence.rolls.size,"Unaccounted executed dice");
    const covered=new Set(v.operations.map(o=>o.event_id));for(const d of v.dispositions){req(evidence.events.has(d.event_id)&&txt(d.reason)&&!covered.has(d.event_id),"Invalid or duplicate narrative-only disposition");covered.add(d.event_id)}req(covered.size===evidence.events.size&&[...evidence.events.keys()].every(k=>covered.has(k)),"Missing accepted-event state disposition");
    req(Array.isArray(v.owner_dispositions),"Every affected legacy owner needs explicit projection treatment");
    const ownerKey=(eid,path)=>eid+"\u0000"+path,ownerCovered=new Set(v.operations.map(o=>ownerKey(o.event_id,o.owner_path)));
    for(const c of entry.npc_review?.checks||[]){if(c.event_id&&evidence.events.has(c.event_id)){const row=head.state.schemes[c.scheme];if(row)ownerCovered.add(ownerKey(c.event_id,row.owner_path))}}
    for(const d of v.owner_dispositions){const ev=evidence.events.get(d.event_id);req(ev&&ev.owner_paths.includes(d.owner_path)&&txt(d.reason)&&["narrative","reference_only","projection_from_head"].includes(d.kind),"Invalid owner disposition");const k=ownerKey(d.event_id,d.owner_path);req(!ownerCovered.has(k),"Duplicate owner disposition");ownerCovered.add(k)}
    for(const e of evidence.events.values())for(const path of e.owner_paths)req(ownerCovered.has(ownerKey(e.event_id,path)),"Missing explicit state/projection effect for "+path);
    const next=clone(head);
    if(stamp(v.clock)!==stamp(head.state.clock)||entry.npc_review){const source=schemeSnapshot(head,tree,context);next.state.schemes=source.schemes;next.scheme_pins=source.pins}
    reviewWorld(next.state,entry,evidence.events,tree,context,history,head);
    for(const op of v.operations)applyOperation(next.state,op,entry,evidence.events,tree);
    req(N,"Production news gate unavailable");const news=N.apply(head,entry,evidence.events,history,tree,context,profile);if(news!==undefined)next.world_news=news;
    if(v.sync_reason!==undefined)req(["combat_end","significant_exploration","qualifying_rest","major_transaction","quest_milestone","npc_milestone","substantive_exchanges","explicit_sync","pause","chat_handoff"].includes(v.sync_reason),"Unknown genuine sync reason");
    next.state.clock=clone(v.clock);req(next.state.scene.pending===entry.pending_action,"Current packet must preserve exact pending action");
    if(head.state.scene.id!==next.state.scene.id)req(v.operations.some(o=>o.path.length===1&&o.path[0]==="scene"),"New scene requires complete source-grounded scene packet");
    next.revision++;next.checkpoint=entry.destination_checkpoint;next.last_event_id=entry.events.at(-1).event_id;next.new_event_ids.push(...evidence.events.keys());next.new_rng_batch_ids.push(...evidence.batches);
    validateState(next.state);
    const raw=json(entry);return {next,entry,path:evidence.path,raw,digest:hash(entry)};
  }
  function finish(prepared,blob,tree){
    req(hex(blob)&&!own(tree,prepared.path),"Missing/overlapping original blob");
    const h=clone(prepared.next),e=prepared.entry;
    h.turns.push({request_id:e.request_id,path:prepared.path,blob,digest:prepared.digest,source_checkpoint:e.source_checkpoint,destination_checkpoint:e.destination_checkpoint,last_event_id:h.last_event_id,event_ids:e.events.map(x=>x.event_id),npc_review:e.npc_review||null,owner_paths:[...new Set(e.events.flatMap(x=>x.owner_paths))].sort()});
    if(e.runtime_v2.sync_reason)h.turns.at(-1).sync_reason=e.runtime_v2.sync_reason;
    if(e.runtime_v2.ruleset?.effective_sha256)h.turns.at(-1).effective_rules_sha256=e.runtime_v2.ruleset.effective_sha256;
    h.recovery=fingerprint({...tree,[prepared.path]:blob});validateHead(h);
    return {head:h,tree_elements:[{path:prepared.path,mode:"100644",type:"blob",sha:blob},{path:headPath,mode:"100644",type:"blob",content:json(h)}]};
  }
  function pending(head,ownerCheckpoint){
    validateHead(head);if(ownerCheckpoint===head.baseline_checkpoint)return clone(head.turns);
    const i=head.turns.findIndex(x=>x.destination_checkpoint===ownerCheckpoint);req(i>=0,"Owner checkpoint outside exact accepted chain");return clone(head.turns.slice(i+1));
  }
  function boundary(head,ownerCheckpoint,request_id,reason){
    const rows=pending(head,ownerCheckpoint);
    req(rows.length&&/^PLAY-[A-Z0-9-]+$/.test(request_id)&&["combat_end","significant_exploration","qualifying_rest","major_transaction","quest_milestone","npc_milestone","substantive_exchanges","explicit_sync","pause","chat_handoff"].includes(reason),"No real sync boundary");
    return {schema_version:2,ready:true,request_id,reason,source_checkpoint:rows[0].source_checkpoint,destination_checkpoint:rows.at(-1).destination_checkpoint,last_recovery_id:rows.at(-1).request_id,records:rows.map(r=>({path:r.path,digest:r.digest}))};
  }
  function pendingFacts(head,ownerCheckpoint){const ids=new Set(pending(head,ownerCheckpoint).flatMap(t=>t.event_ids));return Object.values(head.state.domain_facts).filter(f=>ids.has(f.event_id)).map(clone)}
  function route(head,tree,ownerCheckpoint){
    validateHead(head);req(eq(fingerprint(tree),head.recovery),"Unindexed or altered recovery; do not resume from stale head");
    return {checkpoint:head.checkpoint,revision:head.revision,state:clone(head.state),owner_checkpoint:ownerCheckpoint,pending_count:pending(head,ownerCheckpoint).length,pending_facts:pendingFacts(head,ownerCheckpoint),latest_original:head.turns.at(-1)?.path||head.baseline_original,world_news:head.world_news||{schema_version:1,pending:[],delivered:[]}};
  }
  return {profile,rules,root,headPath,historyPath,activationPath,chunkPath,fingerprint,validateHead,validateState,validateHistory,prepare,finish,pending,pendingFacts,boundary,route,schemeSnapshot,hash,json};
})
