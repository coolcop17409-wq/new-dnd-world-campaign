(function createPlayerView(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},nn=x=>Number.isSafeInteger(x)&&x>=0,txt=x=>typeof x==="string"&&x.trim().length>0;
  function project(head,profile,knowledge){
    req(head.campaign_id===profile.campaign_id&&knowledge?.campaign_id===profile.campaign_id&&knowledge.schema_version===1&&Array.isArray(knowledge.discoveries),"Exact instance player knowledge required");
    const s=head.state,allowed=profile.player_view_actor_ids;
    req(Array.isArray(allowed)&&allowed.includes(profile.player_id)&&new Set(allowed).size===allowed.length&&allowed.every(id=>profile.required_actor_ids.includes(id)),"Player view actor allowlist missing");
    const party=allowed.filter(id=>Object.hasOwn(s.actors,id)).map(id=>{const a=s.actors[id],r=s.rest[id];return {name:a.name,level:nn(a.level)?a.level:null,hp:a.hp?{current:a.hp.current,max:a.hp.max}:null,ac:nn(a.ac)?a.ac:null,purse_cp:id===profile.player_id&&nn(a.purse_cp)?a.purse_cp:null,rest:r?{progress:r.progress,limit:profile.rest_progress_limit}:null,resources:Object.entries(a.resources).filter(([name,p])=>!name.includes("RETIRED")&&nn(p.current)&&nn(p.max)).map(([name,p])=>({name,current:p.current,max:p.max}))}});
    const places=new Map();
    for(const d of knowledge.discoveries){req(txt(d.id)&&txt(d.name)&&txt(d.region)&&d.status==="known"&&txt(d.basis)&&!places.has(d.id),"Invalid or repeated known atlas entry");places.set(d.id,{name:d.name,region:d.region})}
    const quests=[],inventory=[],journal=[],estates=[];
    for(const f of Object.values(s.domain_facts)){
      if(f.visibility!=="player_known"||!txt(f.disclosure))continue;
      const v=f.value||{};
      if(f.kind==="quest"&&txt(v.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(v.status))quests.push({status:v.status,description:f.disclosure});
      else if(f.kind==="character_inventory"&&txt(v.item)&&txt(v.holder)&&nn(v.quantity))inventory.push({item:v.item,holder:v.holder,quantity:v.quantity});
      else if(f.kind==="world"&&v.record_type==="atlas_discovery"&&txt(v.location_id)&&txt(v.name)&&txt(v.region))places.set(v.location_id,{name:v.name,region:v.region});
      else if(f.kind==="estate")estates.push({description:f.disclosure});
      else if(["world","communication","relationship","npc_knowledge","adjudicated"].includes(f.kind))journal.push({description:f.disclosure});
    }
    return {schema_version:1,campaign_id:profile.campaign_id,revision:head.revision,clock:{day:s.clock.day,minute:s.clock.minute},location:s.scene.location,party,atlas:[...places.values()].sort((a,b)=>a.name.localeCompare(b.name)),quests,inventory,estates,journal,coverage:"Allowlisted current party and explicit player-known facts only. Legacy quest, inventory, estate and journal details not automatically imported. No raw private data or access token."};
  }
  return {project};
})
