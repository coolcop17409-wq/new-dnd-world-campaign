(function createAdventurePackages(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},obj=x=>x&&typeof x==="object"&&!Array.isArray(x),txt=x=>typeof x==="string"&&x.trim().length>0;
  const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
  const hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x),clone=R.clone;
  const roles=["support","world","rules","geography","actors","factions"];
  const fields={
    actors:["id","name","description","motive","means","world_actor_id"],
    factions:["id","name","description","objective"],
    sites:["id","name","geography_id","description"],
    arcs:["id","title","scale","description","geography_ids","actor_ids"],
    hooks:["id","arc_id","actor_id","geography_id","trigger","opening"],
    schemes:["id","actor_id","objective","means_and_dependencies","in_game_trigger","possible_consequences","wake_on"],
    relationships:["id","from_actor","to_actor","disposition","knowledge","basis"]
  };
  function sharedPath(path){
    req(txt(path)&&!path.includes("\\")&&!path.startsWith("/")&&!path.split("/").some(x=>x===".."||x==="."||!x)&&/^(content|world|rulesets)\//.test(path),"Unsafe or campaign-owned shared dependency: "+path);
    return path;
  }
  function pin(row){req(obj(row)&&hex(row.blob),"Exact shared source pin required");sharedPath(row.path);return {path:row.path,blob:row.blob}}
  function unique(rows,key,label){
    req(Array.isArray(rows),"Missing "+label);const result=new Set();
    for(const row of rows){req(obj(row)&&id(row[key])&&!result.has(row[key]),"Duplicate or invalid "+label+": "+row?.[key]);result.add(row[key])}
    return result;
  }
  function noExtra(row,allowed,label){req(obj(row)&&Object.keys(row).every(k=>allowed.includes(k)),"Unsupported or historical field in "+label)}
  function localTarget(from,target){
    if(target.startsWith("#"))return from;
    if(/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target)||target.startsWith("//"))return null;
    const clean=decodeURIComponent(target.split(/[?#]/)[0]);
    req(clean&&!clean.startsWith("/")&&!clean.includes("\\"),"Unsafe shared link: "+target);
    const parts=from.split("/").slice(0,-1);
    for(const part of clean.split("/")){if(!part||part===".")continue;if(part===".."){req(parts.length,"Link leaves repository: "+target);parts.pop()}else parts.push(part)}
    return parts.join("/");
  }
  function references(raw){
    const found=[],definitions=new Map(),label=x=>x.trim().replace(/\s+/g," ").toLowerCase();
    const inline=/\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+["'][^\n]*?["'])?\s*\)/g;
    for(const m of raw.matchAll(inline))found.push(m[1]||m[2]);
    // Unsupported complex inline destinations must hold readiness, not disappear.
    req(!/\]\s*\(/.test(raw.replace(inline,"")),"Unsupported inline Markdown link; make its dependency explicit");
    for(const m of raw.matchAll(/^ {0,3}\[([^\]\n]+)\]:\s*(?:<([^>\n]+)>|(\S+))/gm)){
      const key=label(m[1]),target=m[2]||m[3];req(!definitions.has(key)||definitions.get(key)===target,"Conflicting Markdown reference definition");definitions.set(key,target);found.push(target);
    }
    for(const m of raw.matchAll(/\[([^\]\n]+)\]\s*\[([^\]\n]*)\]/g))req(definitions.has(label(m[2]||m[1])),"Unresolved Markdown reference link");
    for(const m of raw.matchAll(/<([a-zA-Z][a-zA-Z0-9+.-]*:[^<>\s]+)>/g))found.push(m[1]);
    for(const m of raw.matchAll(/<(?:a|img|iframe|source|link)\b[^>]*\b(?:href|src)=["']([^"']+)["'][^>]*>/gi))found.push(m[1]);
    return [...new Set(found)];
  }
  function hasAnchor(raw,target){
    if(!target.includes("#")||!target.split("#")[1])return true;
    const wanted=decodeURIComponent(target.split("#").slice(1).join("#")),seen=new Map(),anchors=new Set();
    for(const line of raw.split(/\r?\n/)){
      const heading=/^ {0,3}#{1,6}\s+(.+?)(?:\s+#+\s*)?$/.exec(line);
      if(heading){const base=heading[1].trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu,"").replace(/ /g,"-"),n=seen.get(base)||0;seen.set(base,n+1);anchors.add(base+(n?"-"+n:""))}
      for(const match of line.matchAll(/<(?:a|span)\s+[^>]*(?:id|name)=["']([^"']+)["']/gi))anchors.add(match[1]);
    }
    return anchors.has(wanted);
  }
  function validateDefinition(doc,template,baseline){
    req(obj(doc)&&doc.schema_version===1&&doc.template_id===template,"Wrong initial definition identity");
    noExtra(doc,["schema_version","template_id",...Object.keys(fields)],"initial definition");
    const known=new Set(baseline.geography.map(x=>x.id));
    for(const [kind,allowed] of Object.entries(fields)){
      unique(doc[kind],"id",kind);
      for(const row of doc[kind]){
        noExtra(row,allowed,kind);
        for(const key of allowed.filter(k=>!["world_actor_id","geography_ids","actor_ids","wake_on"].includes(k)))req(txt(row[key]),"Missing initial "+kind+" "+key);
        if(kind==="actors"){
          if(row.world_actor_id!==undefined)req(row.world_actor_id===row.id&&baseline.actors.some(x=>x.id===row.world_actor_id),"Shared actor must retain its canonical identity");
          else req(!baseline.actors.some(x=>x.id===row.id),"Canonical shared actor requires explicit world_actor_id");
        }
        if(kind==="sites"||kind==="hooks")req(known.has(row.geography_id),"Unknown initial geography: "+row.geography_id);
        if(kind==="arcs"){
          req(["local","major"].includes(row.scale),"Unsupported initial arc scale");
          req(Array.isArray(row.geography_ids)&&row.geography_ids.length&&new Set(row.geography_ids).size===row.geography_ids.length&&row.geography_ids.every(x=>known.has(x)),"Unknown or duplicate arc geography");
          req(Array.isArray(row.actor_ids)&&new Set(row.actor_ids).size===row.actor_ids.length&&row.actor_ids.every(id),"Explicit initial arc actors required");
        }
        if(kind==="schemes")req(Array.isArray(row.wake_on)&&row.wake_on.length&&new Set(row.wake_on).size===row.wake_on.length&&row.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Explicit initial scheme signals required");
      }
    }
    return doc;
  }
  function prepare(spec,{read,tree,hashBlob,hash,baseCommit,repository}){
    req(obj(spec)&&/^[a-z][a-z0-9-]{1,47}$/.test(spec.campaign_id||"")&&!["valenthia","constructor","prototype"].includes(spec.campaign_id)&&["fixture","staged"].includes(spec.mode),"Isolated staged/fixture campaign required");
    req(obj(spec.player)&&id(spec.player.id),"Explicit protagonist identity required");
    req(hex(baseCommit)&&txt(repository)&&!Object.keys(tree).some(p=>p==="campaigns/"+spec.campaign_id||p.startsWith("campaigns/"+spec.campaign_id+"/")),"Preparation cannot overwrite an existing campaign");
    const request=spec.preparation_request;
    req(obj(request)&&request.schema_version===1&&obj(request.era)&&id(request.era.id)&&txt(request.era.basis),"Explicit era and preparation request required");
    req(obj(request.approval)&&txt(request.approval.basis)&&request.approval.scope==="staged_preparation"&&["owner","synthetic_fixture"].includes(request.approval.kind),"Explicit staged preparation approval required");
    req(request.approval.kind==="owner"||spec.mode==="fixture","Synthetic approval cannot initialize a real staged campaign");
    const sources=new Map(),raws=new Map();
    const exact=row=>{
      const p=pin(row),previous=sources.get(p.path);req(!previous||previous.blob===p.blob,"Conflicting shared source versions: "+p.path);
      req(tree[p.path]===p.blob,"Missing or stale selected source: "+p.path);
      if(!raws.has(p.path)){const raw=read(p.path);req(typeof raw==="string"&&hashBlob(raw)===p.blob,"Changed selected source bytes: "+p.path);raws.set(p.path,raw)}
      sources.set(p.path,p);return raws.get(p.path);
    };
    const baselinePin=pin(request.baseline),baseline=JSON.parse(exact(baselinePin));
    req(baseline.id===spec.setting_baseline&&baselinePin.path===(spec.baseline_path||"world/baselines/"+spec.setting_baseline+".json"),"Preparation baseline differs from selected setting");
    for(const k of ["geography","actors","factions"])unique(baseline[k],"id","baseline "+k);
    req(Array.isArray(request.geography_ids)&&request.geography_ids.length&&new Set(request.geography_ids).size===request.geography_ids.length&&request.geography_ids.every(g=>baseline.geography.some(x=>x.id===g)),"Explicit allowed starting geography required");
    const startingSite=baseline.geography.find(x=>x.id===request.starting_location_id);
    req(startingSite&&request.geography_ids.includes(startingSite.id)&&[startingSite.id,startingSite.name].includes(spec.scene?.location),"Starting location must match an explicitly approved geography identity");
    // V1 geography predates the kind field. Resolve its unchanged stable IDs
    // through an exact current hierarchy pin, never guess a type from a name.
    const hierarchyPath="world/geography/hierarchy-v1.json";
    const hierarchyPin=baseline.geography_catalog||(!startingSite.kind&&tree[hierarchyPath]?{path:hierarchyPath,blob:tree[hierarchyPath]}:null);
    const hierarchy=hierarchyPin?JSON.parse(exact(hierarchyPin)):null;
    let startingKind=startingSite.kind;
    if(hierarchy){
      req(Array.isArray(hierarchy.nodes),"Invalid pinned geography hierarchy");
      const matches=hierarchy.nodes.filter(n=>n.id===startingSite.id||(n.aliases||[]).includes(startingSite.id));
      req(matches.length===1&&(!startingKind||startingKind===matches[0].kind),"Starting location kind differs from pinned geography");startingKind=matches[0].kind;
    }
    req(["city","district","site","place"].includes(startingKind),"Starting location must be a specific city, district, site or place");
    const indexPin={path:"content/adventure-templates/index.json",blob:tree["content/adventure-templates/index.json"]},catalogue=JSON.parse(exact(indexPin));
    unique(catalogue.templates,"id","template catalogue");const byId=new Map(catalogue.templates.map(x=>[x.id,x]));
    unique(request.packages,"template_id","selected package");unique(spec.starting_adventures,"id","starting adventure");
    req(R.equal([...request.packages.map(x=>x.template_id)].sort(),[...spec.starting_adventures.map(x=>x.id)].sort()),"Selected packages differ from starting opportunities");
    const packages=new Map(),visiting=new Set(),definitions=Object.fromEntries(Object.keys(fields).map(k=>[k,new Map()]));
    function visit(selection){
      req(obj(selection)&&id(selection.template_id),"Package selection identity required");
      const packagePin=pin(selection);req(packagePin.path.startsWith("content/adventure-templates/")&&packagePin.path.endsWith(".dependencies.json"),"Dependency manifest path required");
      const prior=packages.get(selection.template_id);
      if(prior){req(prior.source.path===packagePin.path&&prior.source.blob===packagePin.blob,"Conflicting package revisions");return}
      req(!visiting.has(selection.template_id),"Cyclic package dependency: "+selection.template_id);visiting.add(selection.template_id);
      const manifest=JSON.parse(exact(packagePin));
      req(manifest.schema_version===2&&manifest.template_id===selection.template_id&&txt(manifest.version)&&manifest.status==="adoption_ready","Selected package is held or unsupported: "+selection.template_id);
      const indexed=byId.get(manifest.template_id);req(indexed&&R.equal(pin(manifest.root),pin(indexed.source)),"Package root differs from catalogue");
      req(Array.isArray(manifest.unresolved_operational_links)&&!manifest.unresolved_operational_links.length&&Array.isArray(manifest.review_required)&&!manifest.review_required.length,"Unresolved package readiness");
      req(obj(manifest.review)&&manifest.review.status==="approved"&&txt(manifest.review.basis)&&manifest.review.complete_dependency_review===true&&manifest.review.initial_definition_review===true,"Explicit complete source and initial-definition review required");
      exact(manifest.root);
      req(Array.isArray(manifest.shared_dependencies),"Explicit shared dependencies required");
      const depPaths=new Set();for(const dep of manifest.shared_dependencies){req(!depPaths.has(dep.path)&&dep.path!==manifest.root.path&&roles.includes(dep.role),"Duplicate/self/unknown dependency role");depPaths.add(dep.path);exact(dep)}
      unique(manifest.package_dependencies,"template_id","package dependency");for(const dep of manifest.package_dependencies)visit(dep);
      req(obj(manifest.initial_definition),"Reviewed initial definition required");
      const definition=validateDefinition(JSON.parse(exact(manifest.initial_definition)),manifest.template_id,baseline);
      req(definition.actors.every(row=>row.id!==spec.player.id),"Prepared independent actor cannot replace or control the protagonist");
      const closure=new Set([packagePin.path,manifest.root.path,manifest.initial_definition.path,...manifest.shared_dependencies.map(x=>x.path)]);
      for(const dep of manifest.package_dependencies)for(const p of packages.get(dep.template_id).source_paths)closure.add(p);
      const identityClosure=Object.fromEntries(Object.keys(fields).map(k=>[k,new Set(definition[k].map(row=>row.id))]));
      for(const dep of manifest.package_dependencies)for(const kind of Object.keys(fields))for(const value of packages.get(dep.template_id).definition_ids[kind])identityClosure[kind].add(value);
      // Structured references obey the same declared closure as document links.
      // Selecting an unrelated package must not conceal a missing dependency.
      for(const row of definition.arcs)req(row.actor_ids.every(a=>identityClosure.actors.has(a)),"Arc actor outside declared package closure");
      for(const row of definition.hooks)req(identityClosure.arcs.has(row.arc_id)&&identityClosure.actors.has(row.actor_id),"Hook identity outside declared package closure");
      for(const row of definition.schemes)req(identityClosure.actors.has(row.actor_id),"Scheme actor outside declared package closure");
      for(const row of definition.relationships)req(identityClosure.actors.has(row.from_actor)&&identityClosure.actors.has(row.to_actor),"Relationship actor outside declared package closure");
      for(const kind of Object.keys(fields))for(const row of definition[kind]){
        const previous=definitions[kind].get(row.id);
        req(!previous||R.equal(previous.definition,row),"Conflicting initial "+kind+" identity: "+row.id);
        if(!previous)definitions[kind].set(row.id,{definition:clone(row),sources:[pin(manifest.initial_definition)],templates:[manifest.template_id]});
        else {previous.sources.push(pin(manifest.initial_definition));previous.templates.push(manifest.template_id)}
      }
      req(Array.isArray(manifest.reference_reviews),"Explicit reference review required");
      const refs=new Map();for(const row of manifest.reference_reviews){
        req(obj(row)&&txt(row.from)&&txt(row.target)&&["provenance","external_reference"].includes(row.kind)&&txt(row.basis),"Invalid reference review");
        const key=row.from+"\n"+row.target;req(!refs.has(key),"Duplicate reference review");refs.set(key,row);
      }
      // Only this package's owned documents need this review. Transitive packages
      // independently review their own exact documents; no inherited approval.
      const used=new Set();for(const path of [manifest.root.path,...manifest.shared_dependencies.map(x=>x.path)])if(path.endsWith(".md")){
        for(const target of references(raws.get(path))){
          const key=path+"\n"+target,review=refs.get(key),resolved=localTarget(path,target);
          if(review){used.add(key);if(review.kind==="external_reference")req(resolved===null,"Local operational reference cannot be marked external");continue}
          req(resolved!==null&&closure.has(resolved),"Unresolved operational or unreviewed external link: "+path+" -> "+target);
          if(resolved.endsWith(".md"))req(hasAnchor(raws.get(resolved),target),"Missing operational section anchor: "+path+" -> "+target);
        }
      }
      req(used.size===refs.size,"Reference review does not match exact package text");
      visiting.delete(manifest.template_id);packages.set(manifest.template_id,{template_id:manifest.template_id,version:manifest.version,source:packagePin,root:pin(manifest.root),initial_definition:pin(manifest.initial_definition),source_paths:[...closure].sort(),definition_ids:Object.fromEntries(Object.entries(identityClosure).map(([kind,ids])=>[kind,[...ids].sort()]))});
    }
    for(const selection of request.packages)visit(selection);
    const records=Object.fromEntries(Object.entries(definitions).map(([kind,rows])=>[kind,[...rows.values()].sort((a,b)=>a.definition.id.localeCompare(b.definition.id))]));
    const actors=new Set(records.actors.map(x=>x.definition.id)),arcs=new Set(records.arcs.map(x=>x.definition.id)),allowed=new Set(request.geography_ids);
    req(!actors.has(spec.player.id),"Prepared independent actor cannot replace or control the protagonist");
    for(const x of records.arcs){req(x.definition.actor_ids.every(a=>actors.has(a)),"Arc references unknown prepared actor");req(x.definition.geography_ids.every(g=>allowed.has(g)),"Arc outside approved starting geography")}
    for(const x of records.sites)req(allowed.has(x.definition.geography_id),"Site outside approved starting geography");
    for(const x of records.hooks){const h=x.definition;req(arcs.has(h.arc_id)&&actors.has(h.actor_id)&&allowed.has(h.geography_id),"Hook has unknown arc, actor or approved geography")}
    for(const x of records.schemes)req(actors.has(x.definition.actor_id),"Scheme references unknown prepared actor");
    for(const x of records.relationships)req(actors.has(x.definition.from_actor)&&actors.has(x.definition.to_actor),"Relationship references unknown prepared actor");
    const input=clone(spec);delete input.preparation;
    return {schema_version:1,kind:"isolated_campaign_preparation",campaign_id:spec.campaign_id,status:"approved_staged",source_commit:baseCommit,seed_sha256:hash(input),baseline:{...baselinePin,id:baseline.id},era:clone(request.era),geography_ids:clone(request.geography_ids),starting_location_id:startingSite.id,starting_location_kind:startingKind,selected_packages:clone(request.packages),packages:[...packages.values()].sort((a,b)=>a.template_id.localeCompare(b.template_id)),source_pins:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),definitions:records,approval:clone(request.approval),no_gameplay:true};
  }
  function verify(spec,context){
    req(obj(spec.preparation),"Approved preparation receipt required before adventure initialization");
    const expected=prepare(spec,context);req(R.equal(expected,spec.preparation),"Stale, edited or differently approved preparation receipt");return expected;
  }
  return {prepare,verify,sharedPath,references,localTarget};
})
