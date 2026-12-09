(function createTurnComposer(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),text=x=>typeof x==="string"&&x.trim().length>0,clone=R.clone;
  function compose(packet,spec){
    req(packet&&Number.isSafeInteger(packet.revision)&&text(packet.ref)&&text(packet.checkpoint)&&text(packet.last_request_id)&&text(packet.last_event_id),"Exact hot packet required");
    req(spec&&Array.isArray(spec.effects)&&Array.isArray(spec.events)&&spec.events.length&&text(spec.request_id)&&text(spec.destination_checkpoint)&&text(spec.pending_action)&&text(spec.source_evidence),"Explicit adjudicated turn required");
    req(spec.player_decision&&spec.clock&&spec.rng_evidence&&spec.quest_delivery&&Array.isArray(spec.roll_uses)&&Array.isArray(spec.dispositions)&&Array.isArray(spec.owner_dispositions),"Explicit evidence and dispositions required");
    const state=clone(packet.state),ops=[];
    for(const x of spec.effects){
      req(Array.isArray(x.path)&&x.path.length&&x.path.every(k=>text(k)&&!["__proto__","prototype","constructor"].includes(k))&&["add","set","remove"].includes(x.op),"Invalid effect path/operation");
      req(text(x.event_id)&&text(x.owner_path)&&own(packet.source_pins,x.owner_path)&&text(x.basis)&&text(x.rule_source)&&x.authorization&&typeof x.player_choice==="boolean","Effect requires exact owner pin, rule, evidence and authority");
      let parent=state;for(const k of x.path.slice(0,-1)){req(own(parent,k)&&parent[k]&&typeof parent[k]==="object"&&!Array.isArray(parent[k]),"Unknown state parent");parent=parent[k]}
      const k=x.path.at(-1),exists=own(parent,k);req(x.op==="add"?!exists:exists,"Effect path existence mismatch");
      const before=exists?clone(parent[k]):null;
      if(own(x,"before"))req(R.equal(x.before,before),"Adjudicated before value differs from packet");
      let after;
      if(x.op==="remove"){req(!own(x,"delta")&&(!own(x,"after")||x.after===null),"Removal cannot change another value");after=null;delete parent[k]}
      else{
        req(own(x,"after")||own(x,"delta"),"Explicit effect result or delta required");
        if(own(x,"delta")){req(x.op==="set"&&Number.isSafeInteger(before)&&Number.isSafeInteger(x.delta)&&Number.isSafeInteger(before+x.delta),"Invalid explicit numeric effect");after=before+x.delta;if(own(x,"after"))req(x.after===after,"Conflicting delta and result")}
        else after=clone(x.after);
        parent[k]=clone(after);
      }
      const op={event_id:x.event_id,owner_path:x.owner_path,source_pin:packet.source_pins[x.owner_path],path:x.path,op:x.op,before,after,basis:x.basis,rule_source:x.rule_source,authorization:x.authorization,player_choice:x.player_choice};
      if(typeof before==="number"&&typeof after==="number")op.delta=after-before;
      ops.push(op);
    }
    req(state.scene.pending===spec.pending_action,"Explicit pending scene must match adjudicated effect");
    const v={schema_version:1,expected_revision:packet.revision,predecessor:packet.last_event_id,clock:spec.clock,player_decision:spec.player_decision,operations:ops,dispositions:spec.dispositions,owner_dispositions:spec.owner_dispositions,roll_uses:spec.roll_uses};
    if(packet.ruleset)v.ruleset=clone(packet.ruleset);
    for(const k of ["news_review","sync_reason","fixture"])if(own(spec,k))v[k]=clone(spec[k]);
    const entry={schema_version:1,mode:"accepted_play",request_id:spec.request_id,base_commit:packet.ref,source_checkpoint:packet.checkpoint,destination_checkpoint:spec.destination_checkpoint,source_evidence:spec.source_evidence,pending_action:spec.pending_action,depends_on:[...new Set([packet.last_request_id,...(spec.depends_on||[])])],events:spec.events,rng_evidence:spec.rng_evidence,quest_delivery:spec.quest_delivery,runtime_v2:v};
    if(own(spec,"npc_review"))entry.npc_review=clone(spec.npc_review);
    return clone(entry);
  }
  return {compose};
})
