(function createContext(R){
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>Object.hasOwn(o,k),txt=x=>typeof x==="string"&&x.trim().length>0,clone=R.clone;
  function resolve(index,atlas,polities,id,role,tree,atlasHash){
    req(["dm","player"].includes(role)&&txt(id),"Invalid context query");
    if(own(index.entities,id)){
      const e=index.entities[id];req(tree[e.path]===e.blob,"Stale entity owner pin");return R.resolveEntity(index,id,role);
    }
    if(own(atlas.entries,id)){
      req(atlasHash===atlas.master.sha256,"Atlas master version not verified");return {...clone(atlas.entries[id]),master:clone(atlas.master),kind:"atlas_locator"};
    }
    const e=polities.entries.find(x=>x.id===id);req(e&&tree[e.owner_path]===e.blob,"Unknown/stale polity");
    req(role==="dm"||e.visibility==="player_known","Mixed canon requires actual disclosure");
    return {...clone(e),kind:"polity"};
  }
  function hooks(domain,{region,present,trigger,verified_conditions,arc_status,reengaged=[]}){
    req(txt(region)&&Array.isArray(present)&&txt(trigger)&&Array.isArray(verified_conditions)&&arc_status&&Array.isArray(reengaged),"Incomplete scene eligibility");
    const s=domain.state,allowed=new Set(verified_conditions);
    return Object.values(s.quest_hooks).filter(h=>{
      if(!h.regions.split(/\s+/).includes(region)||!h.triggers.split(/\s+/).includes(trigger)||h.readiness!=="ready"||!allowed.has(h.id))return false;
      if(!present.includes(h.actor))return false;
      const status=arc_status[h.arc];if(!status||status==="unknown"||status==="closed")return false;
      if(["declined","deferred"].includes(status)&&!reengaged.includes(h.arc))return false;
      return true;
    }).map(h=>({id:h.id,arc:h.arc,actor:h.actor,opening:h.opening,condition:h.condition,owner:s.quest_catalog[h.arc]?.owner,status:"candidate_not_introduced"}));
  }
  function packet(head,domain,requested){
    req(head.checkpoint===domain.checkpoint&&Array.isArray(requested.actor_ids)&&Array.isArray(requested.inventory_keys),"Stale domain or bad scoped context");
    const actors={},inventory={};
    for(const key of requested.actor_ids){req(own(head.state.actors,key),"Unknown actor");actors[key]=clone(head.state.actors[key])}
    for(const key of requested.inventory_keys){req(own(domain.state.inventory,key),"Unknown inventory key");inventory[key]=clone(domain.state.inventory[key])}
    return {checkpoint:head.checkpoint,revision:head.revision,clock:clone(head.state.clock),scene:clone(head.state.scene),actors,inventory,supplies:clone(head.state.supplies),combat:clone(head.state.combat??null),source_pins:clone(head.source_pins??{}),note:"Private DM packet; no unrequested global domain data. Exact owner/source lookup required if state changes or facts are absent."};
  }
  return {resolve,hooks,packet};
})
