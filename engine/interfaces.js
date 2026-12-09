(function createInterfaces(A,F){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const types=["faction","event","information","portfolio"];
  function describe(profile){return {schema_version:1,campaign_id:profile.campaign_id,shared:{world:profile.shared_world_root,content:profile.shared_content_root},timeline:{root:profile.timeline_root,live:profile.live_root,recovery:profile.recovery_root},catalogues:{faction:profile.faction_catalog,event:profile.world_event_catalog,information:profile.information_network,portfolio:profile.portfolio_catalog},semantics:"Conditional design/read-only source discovery; only accepted original plus current state may advance this timeline"}}
  function rows(kind,source,scope={}){
    req(types.includes(kind)&&typeof source==="string","Unknown interface or source");
    const all=A.csv(source),ids=new Set();
    for(const row of all){req(txt(row.id)&&!ids.has(row.id)&&txt(row.source),"Catalogue row lacks stable source or identity");ids.add(row.id)}
    if(kind==="information")return F.select(all,scope);
    return all.filter(r=>!scope.regions?.length||r.regions?.split(/\s+/).some(x=>scope.regions.includes(x)));
  }
  return {types,describe,rows};
})
