(function createWorldNews(R,A,W,F){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),text=x=>typeof x==="string"&&x.trim().length>0;
  const empty=()=>({schema_version:1,pending:[],delivered:[]});
  const stamp=t=>A.moment(W.stamp(t));
  const cpTime=cp=>{const m=/^D(\d+)-([01]\d|2[0-3])([0-5]\d)-/.exec(cp);req(m,"News source has no exact clock");return Number(m[1])*1440+Number(m[2])*60+Number(m[3])};
  function validate(s){
    req(s&&s.schema_version===1&&Array.isArray(s.pending)&&Array.isArray(s.delivered),"Invalid world-news cursor");
    const ids=new Set(),reports=new Set();
    for(const x of s.pending){req(text(x.closure)&&text(x.arc)&&Number.isSafeInteger(x.day)&&!ids.has(x.closure)&&(!own(x,"next_trigger")||text(x.next_trigger)&&text(x.reason)&&text(x.last_review_scene)),"Invalid/duplicate pending quest closure");ids.add(x.closure)}
    for(const x of s.delivered){req(text(x.news_id)&&text(x.source_event)&&text(x.heard_event)&&text(x.arc)&&Array.isArray(x.closures)&&(x.closures.length||x.ordinary===true)&&!reports.has(x.news_id),"Invalid/duplicate delivered world news");reports.add(x.news_id);for(const id of x.closures){req(text(id)&&!ids.has(id),"Quest closure delivered twice");ids.add(id)}}
    return s;
  }
  function closureRows(entry,events){
    const out=new Map();
    for(const scene of entry.quest_delivery.scenes)for(const row of scene.checks||[])if(row.outcome==="closed"){
      const eid=row.event||scene.event;req(events.has(eid)&&text(row.arc),"Quest closure needs accepted event");out.set(eid,{closure:eid,arc:row.arc,day:scene.day,scene:scene.event});
    }
    // Covers local quests outside the major arc register using the existing typed quest effect.
    for(const op of entry.runtime_v2.operations)if(op.path?.[0]==="domain_facts"&&op.after?.kind==="quest"&&op.after.value?.status==="closed"){
      const eid=op.event_id,arc=op.after.value.arc;
      req(events.has(eid)&&text(arc),"Local quest closure needs accepted event");
      if(out.has(eid)){req(out.get(eid).arc===arc,"Quest closure arc mismatch");continue}
      const scene=entry.quest_delivery.scenes.find(s=>s.event===eid||(s.untracked||[]).includes(eid)||(s.checks||[]).some(c=>(c.event||s.event)===eid));
      req(scene,"Local quest closure needs an actual delivery scene");out.set(eid,{closure:eid,arc,day:scene.day,scene:scene.event});
    }
    return out;
  }
  function source(report,entry,head,history,events,tree,context,profile){
    req(["confirmed","reported","rumor"].includes(report.certainty),"Report certainty must be explicit");
    if(report.certainty==="rumor"){
      req(report.source_event===report.heard_event&&!own(report,"occurred_at"),"A rumor is actual testimony, not a confirmed world event");return;
    }
    req(text(report.occurred_at)&&text(report.source_event)&&report.source_event!==report.heard_event,"A factual development needs a distinct actual occurrence and event");
    const occurrence=A.moment(report.occurred_at),heard=A.moment(report.heard_at);
    req(text(report.departed_at)&&text(report.arrived_at)&&text(report.channel),"Factual news needs an actual communication route and timestamps");
    const depart=A.moment(report.departed_at),arrive=A.moment(report.arrived_at);
    req(occurrence<=depart&&depart<=arrive&&arrive<=heard,"News cannot precede its cause or reach V before the transmission");
    req(report.origin===report.destination||arrive>depart||report.channel==="established-instant-magical-channel","Distant news requires elapsed transit or established instant magical communication");
    if(events.has(report.source_event)){
      req(occurrence>=stamp(head.state.clock)&&occurrence<=stamp(entry.runtime_v2.clock),"New occurrence outside actual turn");return;
    }
    req(history.events.includes(report.source_event)||head.new_event_ids.includes(report.source_event),"News source is not accepted history");
    const p=report.source_path,f=context.evidence_files?.[p];
    req(text(p)&&p.startsWith(profile.recovery_root+"/")&&p.endsWith(".json")&&f&&f.sha===tree[p]&&f.sha===report.source_pin,"News requires the exact accepted original and pin");
    req(history.accepted_interval_paths.includes(p)||head.turns.some(t=>t.path===p&&t.event_ids.includes(report.source_event)),"Reserved or voided historical evidence cannot establish a news event");
    const raw=JSON.parse(f.content);
    req(raw.mode==="accepted_play"&&raw.events.some(e=>e.event_id===report.source_event&&e.accepted===true),"Actual news cause missing from source");
    req(occurrence>=cpTime(raw.source_checkpoint)&&occurrence<=cpTime(raw.destination_checkpoint),"News occurrence outside verified source interval");
  }
  function apply(head,entry,events,history,tree,context,profile){
    const prior=head.world_news||empty();validate(prior);
    const state=R.clone(prior),closures=closureRows(entry,events),review=entry.runtime_v2.news_review||[],used=new Set();
    req(Array.isArray(review),"Invalid news review");
    const rows=new Map();for(const r of review){req(r&&text(r.scene_event)&&!rows.has(r.scene_event),"Duplicate news scene review");rows.set(r.scene_event,r)}
    for(const scene of entry.quest_delivery.scenes){
      const additions=[...closures.values()].filter(c=>c.scene===scene.event);
      for(const c of additions){req(!state.pending.some(p=>p.closure===c.closure)&&!state.delivered.some(p=>p.closures.includes(c.closure)),"Repeated quest closure news obligation");state.pending.push({closure:c.closure,arc:c.arc,day:c.day})}
      const triggers=scene.triggers||[],r=rows.get(scene.event),eligible=state.pending.length&&(additions.length||triggers.some(t=>["arrival","return","planning","rest"].includes(t))&&scene.focus==="open");
      if(!eligible&&!r)continue;
      const ordinary=r?.scope==="ordinary";
      req(r&&(state.pending.length||ordinary)&&events.has(scene.event),"Quest completion/next compatible scene requires news review");
      if(ordinary)req(scene.focus==="open"&&triggers.some(t=>["arrival","return","planning","rest","journey","npc"].includes(t))&&r.outcome==="delivered","Ordinary news requires a compatible actual open scene and delivery");
      used.add(scene.event);
      req(["delivered","deferred","protected"].includes(r.outcome)&&text(r.reason),"News review needs actual disposition and reason");
      if(r.outcome!=="delivered"){
        req(text(r.next_trigger)&&!own(r,"report"),"Carry pending news with a concrete next opportunity");for(const p of state.pending){p.last_review_scene=scene.event;p.next_trigger=r.next_trigger;p.reason=r.reason}continue;
      }
      const n=r.report;
      req(n&&text(n.arc)&&text(n.news_id)&&text(n.heard_event)&&text(n.speaker)&&text(n.origin)&&text(n.destination)&&text(n.route_basis)&&text(n.statement)&&text(n.heard_at),"Incomplete delivered news evidence");
      req(scene.focus==="open"&&Array.isArray(scene.actors)&&scene.actors.includes(n.speaker)&&Array.isArray(scene.access)&&scene.access.includes(n.speaker)&&events.has(n.heard_event),"Report must actually reach party through an accessible scene source");
      const delivery=events.get(n.heard_event);
      req(delivery.owner_paths.some(p=>p.startsWith("campaign/continuity/")),"Private-only event cannot establish heard news");
      req(n.heard_event===scene.event||(scene.checks||[]).some(c=>(c.event||scene.event)===n.heard_event)||(scene.untracked||[]).includes(n.heard_event),"Report must be linked to the actual scene");
      const heard=A.moment(n.heard_at);req(heard>=stamp(head.state.clock)&&heard<=stamp(entry.runtime_v2.clock)&&Math.floor(heard/1440)===scene.day,"News heard outside played interval");
      const catalog=context.news_catalog;req(catalog&&catalog.sha===tree[profile.news_catalog],"Missing exact major-arc register");
      const major=A.csv(catalog.content).some(a=>a.id===n.arc&&a.scale==="major");
      req(major||ordinary&&n.arc==="world","Closure news must develop a major registered arc");
      if(ordinary){req(F&&F.categories.includes(n.category),"Ordinary news needs an explicit supported world-event category");if(n.certainty!=="rumor")req(Array.isArray(n.hops)&&n.hops.length,"Ordinary factual news needs actual information hops")}
      if(n.hops!==undefined){req(F,"Information network validator unavailable");F.validate(n)}
      req(n.news_id===n.arc+":"+n.source_event&&!state.delivered.some(x=>x.news_id===n.news_id||x.source_event===n.source_event),"Repeated news is not a new development");
      source(n,entry,head,history,events,tree,context,profile);
      const resolved=state.pending.filter(c=>c.arc!==n.arc);
      const credited=major?resolved:[];
      req(credited.length>0||ordinary,"Closure news must concern another major arc or separately registered sequel");
      state.delivered.push({news_id:n.news_id,source_event:n.source_event,heard_event:n.heard_event,arc:n.arc,closures:credited.map(c=>c.closure),...(ordinary?{ordinary:true,category:n.category}:{})});
      const done=new Set(credited.map(c=>c.closure));state.pending=state.pending.filter(c=>!done.has(c.closure));
    }
    req(used.size===rows.size,"News review outside actual eligible scene");
    validate(state);return R.equal(state,prior)?head.world_news:state;
  }
  return {empty,validate,apply};
})
