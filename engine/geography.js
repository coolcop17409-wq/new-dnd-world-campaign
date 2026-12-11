(function createGeography(){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const norm=x=>x.trim().toLowerCase().replace(/\s+/g,"-");
  const safe=p=>txt(p)&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x===".");
  function compile(doc,tree){
    req(doc&&doc.schema_version===1&&Array.isArray(doc.nodes)&&doc.nodes.length,"Invalid geographic hierarchy");
    const nodes=new Map(),aliases=new Map(),ancestors=new Map();
    function pin(source){
      req(source&&safe(source.path)&&/^[a-f0-9]{40}$/.test(source.blob||"")&&txt(source.anchor),"Geography requires exact source evidence");
      if(tree)req(tree[source.path]===source.blob,"Geography source pin changed: "+source.path);
    }
    function alias(name,id){const key=norm(name),set=aliases.get(key)||new Set();set.add(id);aliases.set(key,set)}
    for(const n of doc.nodes){
      req(n&&txt(n.id)&&txt(n.name)&&txt(n.kind)&&!nodes.has(n.id)&&Array.isArray(n.parent_ids)&&Array.isArray(n.aliases),"Invalid or duplicate geographic identity");
      req(n.parent_ids.every(txt)&&new Set(n.parent_ids).size===n.parent_ids.length&&n.aliases.every(txt),"Invalid geographic parents or aliases");
      pin(n.source);
      if(n.identity_source)pin(n.identity_source);
      if(n.city_map)pin(n.city_map);
      if(n.parent_sources)for(const source of Object.values(n.parent_sources))pin(source);
      nodes.set(n.id,n);alias(n.name,n.id);for(const name of n.aliases)alias(name,n.id);
    }
    for(const n of nodes.values())for(const id of n.parent_ids)req(nodes.has(id)&&id!==n.id,"Unknown or self geographic parent: "+n.id);
    function visit(id,active=new Set()){
      req(!active.has(id),"Geographic containment cycle: "+id);
      if(ancestors.has(id))return ancestors.get(id);
      const next=new Set(active);next.add(id);const found=new Set();
      for(const parent of nodes.get(id).parent_ids){found.add(parent);for(const p of visit(parent,next))found.add(p)}
      ancestors.set(id,found);return found;
    }
    for(const id of nodes.keys())visit(id);
    function resolve(value){
      req(txt(value),"Geographic scope requires nonempty names or IDs");
      if(nodes.has(value))return {id:value,key:norm(value),known:true};
      const key=norm(value),hits=aliases.get(key);
      req(!hits||hits.size===1,"Ambiguous geographic alias; use a stable ID: "+value);
      return hits?{id:[...hits][0],key,known:true}:{id:null,key,known:false};
    }
    function relation(query,location){
      const q=typeof query==="string"?resolve(query):query,l=typeof location==="string"?resolve(location):location;
      if(q.known&&l.known){
        if(q.id===l.id)return "same_location";
        if(ancestors.get(l.id).has(q.id))return "within_requested_area";
        if(ancestors.get(q.id).has(l.id))return "containing_area";
        return null;
      }
      return !q.known&&!l.known&&q.key===l.key?"exact_unmapped_tag":null;
    }
    function select(rows,regions,{emptyMatchesAll=false}={}){
      req(Array.isArray(rows)&&Array.isArray(regions),"Explicit geographic rows and scope required");
      const queries=regions.map(input=>({input,resolved:resolve(input)})),matches=[],selected=[];
      for(const row of rows){
        const locations=Array.isArray(row.location_ids)?row.location_ids:typeof row.regions==="string"?row.regions.trim().split(/\s+/).filter(Boolean):[];
        const reasons=[];
        if(!queries.length&&emptyMatchesAll){selected.push(row);matches.push({id:row.id,matches:[],scope:"unfiltered_inventory"});continue}
        for(const location of locations){const resolved=resolve(location);for(const q of queries){const why=relation(q.resolved,resolved);if(why)reasons.push({query:q.input,requested_id:q.resolved.id,location,location_id:resolved.id,relation:why})}}
        if(reasons.length){selected.push(row);matches.push({id:row.id,matches:reasons})}
      }
      return {rows:selected,matches};
    }
    return {resolve,relation,select,node_count:nodes.size};
  }
  return {compile};
})
