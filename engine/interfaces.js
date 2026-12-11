(function createInterfaces(A,F,G){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const types=["faction","event","information","portfolio"];
  const eligibilityChecks=["current scenario and actor state","actual knowledge and willingness","travel and physical access","readiness, prerequisites and fictional time"];
  function describe(profile){return {schema_version:1,campaign_id:profile.campaign_id,shared:{world:profile.shared_world_root,content:profile.shared_content_root,geography:profile.geography_catalog||null},timeline:{root:profile.timeline_root,live:profile.live_root,recovery:profile.recovery_root},catalogues:{faction:profile.faction_catalog,event:profile.world_event_catalog,information:profile.information_network,portfolio:profile.portfolio_catalog},semantics:"Conditional design/read-only source discovery; geographic relevance is not accessibility, knowledge, readiness, introduction or actual news. Only accepted original plus current state may advance this timeline"}}
  function geography(source,tree){req(G,"Geographic resolver unavailable");return G.compile(JSON.parse(source),tree)}
  function regional(rows,regions=[],resolver=null,emptyMatchesAll=false){
    req(Array.isArray(regions)&&regions.every(txt),"Explicit names or stable geographic IDs required");
    if(resolver)return resolver.select(rows,regions,{emptyMatchesAll});
    return {rows:rows.filter(r=>!regions.length&&emptyMatchesAll||r.regions?.split(/\s+/).some(x=>regions.includes(x))),matches:[]};
  }
  function select(kind,source,scope={},resolver=null){
    req(types.includes(kind)&&typeof source==="string"&&scope&&typeof scope==="object","Unknown interface or source");
    const all=A.csv(source),ids=new Set();
    for(const row of all){req(txt(row.id)&&!ids.has(row.id)&&txt(row.source),"Catalogue row lacks stable source or identity");ids.add(row.id)}
    const result=regional(all,scope.regions||[],resolver,kind!=="information");
    if(kind==="information"){
      req(Array.isArray(scope.modes||[]),"Explicit information modes required");
      if(scope.modes?.length){result.rows=result.rows.filter(r=>scope.modes.includes(r.mode));const kept=new Set(result.rows.map(r=>r.id));result.matches=result.matches.filter(m=>kept.has(m.id))}
    }
    return result;
  }
  function rows(kind,source,scope={},resolver=null){return select(kind,source,scope,resolver).rows}
  return {types,describe,rows,select,regional,geography,eligibilityChecks};
})
