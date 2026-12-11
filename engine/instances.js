(function createInstances(R,K,H,J){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0,id=x=>typeof x==="string"&&/^[a-z][a-z0-9-]{1,47}$/.test(x)&&!["constructor","prototype","valenthia"].includes(x),nn=x=>Number.isSafeInteger(x)&&x>=0,clone=R.clone;
  const preferenceOptions={combat:["substantial_and_contextual","occasional","frequent"],tactics:["detailed","streamlined"],politics:["deep","light","balanced"],exploration:["open","guided"],economy:["detailed_when_relevant","light"],companions:["deep","light"],consequences:["persistent"],pacing:["decision_point"],narration:["immersive_concise","brief","detailed"],visuals:["existing_approved_at_transitions","minimal"],dice:["existing_exact_delegation","player_rolls","explicit_delegation_only"],romance:["consent_and_independent_npcs","not_featured"]};
  const invariants={fair_adjudication:true,player_agency:true,genuine_rolls:true,accepted_history:true,knowledge_boundary:true};
  function experience(campaign_id,preferences){
    req(preferences&&Object.keys(preferenceOptions).every(k=>preferenceOptions[k].includes(preferences[k]))&&Object.keys(preferences).length===Object.keys(preferenceOptions).length,"Explicit supported experience preferences required");
    return {schema_version:1,campaign_id,preferences:clone(preferences),immutable_constraints:clone(invariants)};
  }
  function validateExperience(doc,campaign_id){req(doc&&doc.schema_version===1&&doc.campaign_id===campaign_id&&R.equal(doc.immutable_constraints,invariants),"Experience may not disable invariant safeguards");experience(campaign_id,doc.preferences);return clone(doc)}
  function init(spec,{read,tree,hashBlob,hash,baseCommit,repository}){
    req(spec&&id(spec.campaign_id)&&["fixture","staged"].includes(spec.mode)&&txt(spec.approval_basis)&&txt(repository)&&/^[a-f0-9]{40}$/.test(baseCommit),"Explicit isolated initialization approval and exact base required");
    const cid=spec.campaign_id,root="campaigns/"+cid,files={},put=(path,value)=>{req(path.startsWith(root+"/")&&!Object.hasOwn(files,path),"Instance write outside root or repeated");files[path]=typeof value==="string"?value:R.json(value)};
    req(!Object.keys(tree).some(p=>p===root||p.startsWith(root+"/")),"Campaign already exists; initializer never overwrites");
    const exact=p=>{const raw=read(p);req(typeof raw==="string"&&tree[p]===hashBlob(raw),"Missing or stale shared source "+p);return raw};
    req(typeof spec.setting_baseline==="string"&&/^[a-z][a-z0-9-]*$/.test(spec.setting_baseline),"Explicit supported setting baseline required");
    const shared=spec.baseline_path||"world/baselines/"+spec.setting_baseline+".json";
    req(/^world\/baselines\/[a-z][a-z0-9-]*\.json$/.test(shared),"Curated shared baseline path required");
    const templates="content/adventure-templates/index.json",economy="world/economy-models/grain-into-gold-inspired-v1.json",seed=JSON.parse(exact(shared)),tpl=JSON.parse(exact(templates)),model=JSON.parse(exact(economy));
    req(spec.setting_baseline===seed.id&&Array.isArray(spec.modules)&&new Set(spec.modules).size===spec.modules.length,"Select exact setting and optional modules");
    req(spec.clock&&nn(spec.clock.day)&&nn(spec.clock.minute)&&spec.clock.minute<1440&&spec.clock.day<=9999,"Exact starting fictional clock required");
    req(spec.player&&id(spec.player.id)&&txt(spec.player.actor?.name)&&spec.player.actor.controller==="player"&&spec.player.actor.hp&&spec.player.actor.resources&&nn(spec.player.actor.purse_cp)&&txt(spec.character_basis),"Explicit approved starting actor, resources and basis required");
    req(spec.scene&&txt(spec.scene.id)&&txt(spec.scene.location)&&txt(spec.scene.description)&&txt(spec.scene.pending)&&txt(spec.scene.phase)&&R.equal(spec.scene.present,[spec.player.id])&&txt(spec.scene_basis),"Explicit starting scene with only the initialized protagonist required");
    req(spec.position&&Number.isSafeInteger(spec.position.x)&&Number.isSafeInteger(spec.position.y)&&spec.supplies&&Object.values(spec.supplies).every(nn),"Exact initial positions and supplies required");
    req(Array.isArray(spec.starting_discoveries)&&Array.isArray(spec.starting_factions)&&Array.isArray(spec.starting_npcs)&&Array.isArray(spec.starting_adventures),"Explicit starting knowledge and mutable conditions (empty lists permitted) required");
    const list=(rows,defs,kind)=>{const seen=new Set();return rows.map(r=>{req(r&&Object.keys(r).every(k=>["id","basis"].includes(k))&&defs.some(d=>d.id===r.id)&&!seen.has(r.id)&&txt(r.basis),"Unknown, repeated or unsupported starting "+kind);seen.add(r.id);return clone(r)})};
    const known=list(spec.starting_discoveries,seed.geography,"discovery").map(r=>{const d=seed.geography.find(x=>x.id===r.id);return {id:d.id,name:d.name,region:d.region,status:"known",basis:r.basis}});
    const factions=list(spec.starting_factions,seed.factions,"faction"),npcs=list(spec.starting_npcs,seed.actors,"NPC"),adventures=list(spec.starting_adventures,tpl.templates,"adventure");
    // Empty legacy synthetic fixtures remain usable. Every real staged seed and
    // every nonempty selected adventure must pass the same exact preparation gate.
    const needsPreparation=spec.mode==="staged"||adventures.length>0||spec.preparation!==undefined||spec.preparation_request!==undefined;
    req(!needsPreparation||J,"Adventure preparation verifier is required");
    const prepared=needsPreparation?J.verify(spec,{read,tree,hashBlob,hash,baseCommit,repository}):null;
    const definitions=prepared?.definitions||Object.fromEntries(["actors","factions","sites","arcs","hooks","schemes","relationships"].map(k=>[k,[]]));
    const owner=root+"/owners",prep=root+"/prep",rec=root+"/recovery",live=root+"/live",ruleset=root+"/ruleset.json",overrides=root+"/character-overrides.json",ep=root+"/experience.json",discovery=root+"/atlas-discovery.json",manifest=root+"/timeline-manifest.json";
    const mods=spec.modules.map(m=>{req(typeof m==="string"&&/^[a-z][a-z-]*$/.test(m),"Invalid module id");return "rulesets/homebrew/"+m+"/module.json"});
    const characters=spec.character_overrides===null?{}:{[spec.player.id]:clone(spec.character_overrides)};
    put(overrides,{schema_version:1,campaign_id:cid,characters,instance_procedures:[]});
    put(ruleset,{schema_version:1,id:cid+"-rules",campaign_id:cid,base:"rulesets/dnd5e-2014/base.json",setting:"world/setting-rules/new-unnamed-world.json",modules:mods,character_overrides:overrides,status:spec.mode});
    const selected=K.collect(ruleset,p=>Object.hasOwn(files,p)?files[p]:exact(p)),rules=selected.rules;
    const profile={schema_version:1,repository,campaign_id:cid,live_root:live,activation_path:root+"/activation.json",player_id:spec.player.id,required_actor_ids:[spec.player.id],rest_progress_limit:rules.parameters.rest.progress_limit,character_names:{[spec.player.id]:spec.player.actor.name},supplies:{},owner_checkpoint:owner+"/checkpoint.md",context_paths:[owner+"/journal.md",owner+"/quests.json",owner+"/actors.json"],scheme_paths:[prep+"/schemes.csv"],owner_prefixes:[owner+"/",prep+"/"],recovery_root:rec+"/chunks",active_recovery:rec+"/active.json",boundary_root:rec+"/boundaries",boundary_index:rec+"/boundary-index.json",history_page_size:64,recovery_partition_root:rec+"/partitions",news_catalog:prep+"/arcs.csv",news_channels:prep+"/news-channels.csv",information_network:prep+"/information.csv",world_event_catalog:prep+"/events.csv",faction_catalog:prep+"/factions.csv",portfolio_catalog:prep+"/portfolios.csv",shared_world_root:"world",shared_content_root:"content",timeline_root:root,ruleset_path:ruleset,ruleset_id:rules.id,effective_rule_sources:["rulesets/portable-adjudication.md"],experience_path:ep,instance_manifest_path:manifest,discovery_path:discovery,player_view_actor_ids:[spec.player.id]};
    if(seed.geography_catalog){req(seed.geography_catalog.path==="world/geography/hierarchy-v1.json"&&seed.geography_catalog.blob===tree[seed.geography_catalog.path],"Missing or stale selected geography hierarchy");exact(seed.geography_catalog.path);profile.geography_catalog=seed.geography_catalog.path}
    if(prepared){profile.preparation_path=prep+"/preparation.json";profile.hook_catalog=prep+"/hooks.csv";profile.context_paths.push(profile.preparation_path)}
    exact("rulesets/portable-adjudication.md");K.profileCheck(profile,rules);
    put(root+"/profile.json",profile);put(ep,experience(cid,spec.preferences));
    put(discovery,{schema_version:1,campaign_id:cid,source:{path:shared,blob:tree[shared]},discoveries:known});
    put(manifest,{schema_version:1,campaign_id:cid,shared_seed:shared,adventure_templates:templates,economy_model:economy,instance_owners:[owner+"/",prep+"/",live+"/",rec+"/",ruleset,overrides,discovery,ep],...(prepared?{preparation:profile.preparation_path,package_versions:prepared.packages}:{}),no_gameplay:true});
    const rows=kind=>definitions[kind].map(x=>({...clone(x.definition),definition_sources:clone(x.sources),template_ids:clone(x.templates),initialization_only:true}));
    put(owner+"/actors.json",{schema_version:1,campaign_id:cid,initial_npcs:npcs,prepared_definitions:rows("actors"),initial_relationships:rows("relationships"),relationships:[],knowledge:[]});
    put(owner+"/factions.json",{schema_version:1,campaign_id:cid,initial:factions,prepared_definitions:rows("factions"),schemes:[],events:[]});
    put(owner+"/quests.json",{schema_version:1,campaign_id:cid,initial_opportunities:adventures.map(x=>({...x,status:"unintroduced"})),outcomes:[]});
    put(owner+"/economy.json",{schema_version:1,campaign_id:cid,model:model.id,accounts:[],contracts:[],transactions:[]});
    put(owner+"/journal.md","# Initialized campaign — no accepted turns\n\n"+spec.approval_basis+"\n");
    const csv=(keys,values)=>keys.join(",")+"\n"+values.map(row=>keys.map(k=>{const s=String(row[k]??"");return /[,\"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(",")).map(x=>x+"\n").join("");
    const schemeRows=definitions.schemes.map(x=>({scheme_id:x.definition.id,actor_id:x.definition.actor_id,objective:x.definition.objective,state:"prepared",last_verified_milestone:"Initial preparation only; no attempt or outcome",next_attempt:"Await actual eligible trigger",in_game_trigger:x.definition.in_game_trigger,means_and_dependencies:x.definition.means_and_dependencies,possible_consequences:x.definition.possible_consequences,source:x.sources[0].path,next_check:"signal",wake_on:x.definition.wake_on.join(" "),last_review:"initialization:"+cid+":"+x.definition.id}));
    put(prep+"/schemes.csv",csv(["scheme_id","actor_id","objective","state","last_verified_milestone","next_attempt","in_game_trigger","means_and_dependencies","possible_consequences","source","next_check","wake_on","last_review"],schemeRows));
    put(prep+"/arcs.csv",csv(["id","title","scale","owner","chapter","blocker"],definitions.arcs.map(x=>({id:x.definition.id,title:x.definition.title,scale:x.definition.scale,owner:prep+"/adventures.json",chapter:"unintroduced",blocker:"Actual eligibility and encounter review before introduction"}))));
    put(prep+"/news-channels.csv","id,arc,regions,owner,condition\n");for(const n of ["information","events","factions","portfolios"])put(prep+"/"+n+".csv","id,regions,source\n");
    if(prepared){
      put(profile.preparation_path,prepared);
      put(prep+"/adventures.json",{schema_version:1,campaign_id:cid,arcs:rows("arcs"),hooks:rows("hooks").map(x=>({...x,status:"unintroduced"})),sites:rows("sites"),no_gameplay:true});
      put(profile.hook_catalog,csv(["id","arc","actor","regions","trigger","opening","status","source"],definitions.hooks.map(x=>({id:x.definition.id,arc:x.definition.arc_id,actor:x.definition.actor_id,regions:x.definition.geography_id,trigger:x.definition.trigger,opening:x.definition.opening,status:"unintroduced",source:x.sources[0].path}))));
    }
    put(rec+"/active.json",{schema_version:1,entries:[]});
    const day=String(spec.clock.day).padStart(3,"0"),hh=String(Math.floor(spec.clock.minute/60)).padStart(2,"0"),mm=String(spec.clock.minute%60).padStart(2,"0"),mark="INIT-"+cid.toUpperCase(),cp="D"+day+"-"+hh+mm+"-"+mark;
    put(owner+"/checkpoint.md","# Initial owner coverage (initialization marker, not gameplay)\n\nCURRENT EXACT PLAYED CHECKPOINT — "+cp+"; latest event "+mark+".\n\n"+spec.scene_basis+"\n");
    put(owner+"/initialization.json",{schema_version:1,campaign_id:cid,mode:spec.mode,initialization_only:true,approval_basis:spec.approval_basis,character_basis:spec.character_basis,scene_basis:spec.scene_basis,checkpoint:cp,shared_source_pins:{[shared]:tree[shared],[templates]:tree[templates],[economy]:tree[economy],...(prepared?Object.fromEntries(prepared.source_pins.map(x=>[x.path,x.blob])):{})},...(prepared?{preparation_sha256:hash(prepared)}:{}),no_gameplay:true});
    const schemePins={[profile.scheme_paths[0]]:hashBlob(files[profile.scheme_paths[0]])},recovery={count:0,sha256:hash({})},actorId=spec.player.id;
    const state={clock:clone(spec.clock),actors:{[actorId]:clone(spec.player.actor)},positions:{[actorId]:clone(spec.position)},scene:clone(spec.scene),supplies:clone(spec.supplies),rest:{[actorId]:{progress:0,last_full_day:spec.clock.day}},item_state:{},travel:{},context:{},domain_facts:{},schemes:Object.fromEntries(schemeRows.map(x=>[x.scheme_id,{...x,owner_path:profile.scheme_paths[0]}])),combat:null};
    const h={schema_version:2,mode:spec.mode==="fixture"?"fixture":"active",campaign_id:cid,revision:0,checkpoint:cp,last_event_id:mark,baseline_commit:baseCommit,baseline_checkpoint:cp,baseline_request_id:mark,baseline_original:owner+"/initialization.json",baseline_sources:{[profile.owner_checkpoint]:hashBlob(files[profile.owner_checkpoint]),[owner+"/initialization.json"]:hashBlob(files[owner+"/initialization.json"])},turns:[],new_event_ids:[],new_rng_batch_ids:[],recovery,scheme_pins:schemePins,state};
    const history={schema_version:1,checkpoint:cp,source_commit:baseCommit,recovery,requests:[mark],events:[mark],rng_batches:[],accepted_interval_paths:[]};
    put(live+"/current.json",h);put(live+"/history-index.json",history);
    const prospective={...tree,...Object.fromEntries(Object.entries(files).map(([p,s])=>[p,hashBlob(s)]))};
    for(const e of H.partitionPlan(prospective,profile,hashBlob,R.json).elements)put(e.path,e.content);
    const engine=tree["engine/connector-bundle.js"];req(/^[a-f0-9]{40}$/.test(engine||""),"Pinned shared executable required");
    const activation={schema_version:1,mode:spec.mode==="fixture"?"fixture":"staged",new_event_writes_on_main:false,entrypoint:live+"/current.json",baseline_checkpoint:cp,history_blob:hashBlob(files[live+"/history-index.json"]),profile_path:root+"/profile.json",profile_blob:hashBlob(files[root+"/profile.json"]),connector_bundle_blob:engine,ruleset_path:ruleset,ruleset_id:rules.id,ruleset_pins:K.pins(selected.files,hashBlob),recovery_partition_index:true,history_compaction_enabled:false,discovery_seed_blob:hashBlob(files[discovery]),initialization_only:true};
    put(profile.activation_path,activation);
    return {files,profile,rules,ruleFiles:selected.files,head:h,history,activation,initialization_only:true};
  }
  return {experience,validateExperience,init};
})
