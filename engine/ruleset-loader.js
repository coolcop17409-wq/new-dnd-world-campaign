(function createRulesetLoader(){
  "use strict";
  const req=(ok,m)=>{if(!ok)throw Error(m)},obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),int=Number.isSafeInteger,nn=x=>int(x)&&x>=0,pos=x=>int(x)&&x>0,txt=x=>typeof x==="string"&&x.trim().length>0;
  const id=x=>txt(x)&&/^[a-z0-9][a-z0-9-]*$/.test(x),path=x=>txt(x)&&!x.startsWith("/")&&!x.includes("\\")&&!x.split("/").some(s=>!s||s==="."||s===".."||["__proto__","constructor","prototype"].includes(s));
  const clone=x=>JSON.parse(JSON.stringify(x)),own=(x,k)=>Object.hasOwn(x,k),bool=x=>typeof x==="boolean";
  const canon=x=>Array.isArray(x)?x.map(canon):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
  const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
  const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
  const kindsByModule={"weighted-resting":"rest","martial-points":"martial","revival":"revival","rage-duration":"rage","item-recharge":"item_recharge","travel-encounters":"travel","economic-policy":"economy","solo-procedures":"solo_procedures"};
  const kinds=Object.values(kindsByModule),mins=x=>obj(x)&&pos(x.wilderness)&&pos(x.secure_town);
  function parameters(p){
    req(obj(p)&&Object.keys(p).length===kinds.length&&kinds.every(k=>own(p,k)),"Incomplete or unknown ruleset parameters");
    const r=p.rest;
    req(obj(r)&&["standard","weighted_overnight"].includes(r.mode)&&pos(r.progress_limit)&&mins(r.short_minutes)&&bool(r.reborn_motionless)&&(r.reborn_short_minutes===null||mins(r.reborn_short_minutes)),"Invalid rest policy");
    if(r.mode==="standard")req(r.progress_limit===1&&r.reborn_short_minutes===null&&!r.reborn_motionless&&pos(r.minimum_long_minutes)&&nn(r.minimum_sleep_minutes)&&nn(r.max_light_activity_minutes)&&r.minimum_sleep_minutes<=r.minimum_long_minutes&&pos(r.min_interval_minutes),"Invalid standard rest policy");
    else req(r.progress_limit>=2&&pos(r.wilderness_units)&&pos(r.secure_town_units)&&r.wilderness_units<=r.progress_limit&&r.secure_town_units<=r.progress_limit&&bool(r.wilderness_damage_resets)&&bool(r.wilderness_significant_adventuring_spend_resets)&&bool(r.routine_administrative_communication_exempt),"Invalid weighted rest policy");
    const m=p.martial;
    req(m===null||obj(m)&&m.pool_name==="Martial Points"&&Array.isArray(m.classes)&&m.classes.length&&m.classes.every(txt)&&new Set(m.classes).size===m.classes.length&&pos(m.points_per_class_level)&&Array.isArray(m.recovery)&&m.recovery.length&&new Set(m.recovery).size===m.recovery.length&&m.recovery.every(x=>["short","long"].includes(x))&&path(m.catalogue_path),"Invalid martial module");
    const v=p.revival;
    req(v===null||obj(v)&&pos(v.initial_dc)&&pos(v.success_increment)&&bool(v.ties_succeed)&&txt(v.failure_requires),"Invalid revival module");
    req(obj(p.rage)&&pos(p.rage.duration_minutes)&&bool(p.rage.ends_on_inactivity)&&p.rage.recharge==="long","Invalid Rage policy");
    req(obj(p.item_recharge)&&["dawn","long_rest"].includes(p.item_recharge.dawn_event),"Invalid item recharge policy");
    const t=p.travel;
    if(t!==null){
      req(obj(t)&&pos(t.die_sides)&&obj(t.rates)&&Object.keys(t.rates).length&&Object.values(t.rates).every(a=>Array.isArray(a)&&a.length===2&&a.every(n=>nn(n)&&n<=t.die_sides)),"Invalid travel risk rates");
      req(pos(t.max_consecutive_days)&&nn(t.leg_cap_numerator)&&pos(t.leg_cap_denominator)&&t.leg_cap_numerator<=t.leg_cap_denominator&&bool(t.single_day_exception)&&pos(t.rolling_window_days)&&nn(t.rolling_window_cap)&&t.rolling_window_cap<=t.rolling_window_days&&t.one_per_day===true&&bool(t.skip_secured_night),"Invalid travel encounter limits");
    }
    for(const k of ["economy","solo_procedures"])req(p[k]===null||obj(p[k])&&p[k].scope==="source_grounded","Invalid source-grounded policy "+k);
    return p;
  }
  function compile(selectionPath,sources){
    req(path(selectionPath)&&obj(sources),"Explicit ruleset source selection required");
    const used=new Set();
    function get(p){req(path(p)&&own(sources,p)&&typeof sources[p]==="string","Missing selected source "+p);used.add(p);const x=JSON.parse(sources[p]);req(obj(x)&&x.schema_version===1,"Unsupported ruleset schema "+p);return x}
    const s=get(selectionPath);
    req(id(s.id)&&id(s.campaign_id)&&path(s.base)&&s.base.startsWith("rulesets/dnd5e-2014/")&&Array.isArray(s.modules)&&new Set(s.modules).size===s.modules.length&&(s.setting===null||path(s.setting)&&s.setting.startsWith("world/setting-rules/"))&&(s.character_overrides===null||path(s.character_overrides)&&s.character_overrides.startsWith("campaigns/"+s.campaign_id+"/")),"Invalid ruleset selection");
    const base=get(s.base);req(base.id==="dnd5e-2014"&&base.edition==="2014","Only explicit 2014 core is supported");
    req(base.parameters.martial===null&&base.parameters.revival===null&&base.parameters.travel===null&&base.parameters.economy===null&&base.parameters.solo_procedures===null&&base.parameters.rest.mode==="standard","Core base cannot embed optional modules");
    const p=clone(parameters(base.parameters)),selected=[],seen=new Set(),overrides=new Set(),moduleDeps=[];
    for(const file of s.modules){
      req(path(file)&&file.startsWith("rulesets/homebrew/"),"Invalid module route");
      const m=get(file);req(id(m.id)&&file==="rulesets/homebrew/"+m.id+"/module.json"&&!seen.has(m.id)&&own(kindsByModule,m.id)&&obj(m.settings)&&Array.isArray(m.sources)&&m.sources.length,"Unknown or duplicated module");
      const k=kindsByModule[m.id];req(Object.keys(m.settings).length===1&&own(m.settings,k)&&!overrides.has(k),"Overlapping or unrelated module settings");
      req(m.sources.every(a=>obj(a)&&path(a.path)&&Array.isArray(a.anchors)&&a.anchors.length&&a.anchors.every(txt)),"Module requires scoped rule provenance");
      seen.add(m.id);overrides.add(k);p[k]=clone(m.settings[k]);selected.push(m.id);
      const deps=m.depends_on||[];req(Array.isArray(deps)&&deps.every(id)&&new Set(deps).size===deps.length&&!deps.includes(m.id),"Invalid module dependency");moduleDeps.push(...deps);
    }
    req(moduleDeps.every(k=>seen.has(k)),"Missing enabled module dependency");parameters(p);
    const world=s.setting===null?null:get(s.setting);
    if(world){const w=world.parameters;req(id(world.id)&&world.scope==="setting"&&obj(w)&&obj(w.calendar)&&pos(w.calendar.days_per_year)&&pos(w.calendar.workweek_days)&&bool(w.healing_potions)&&obj(w.teleportation)&&pos(w.teleportation.permanent_circle_ward_miles)&&pos(w.teleportation.long_distance_over_feet)&&pos(w.teleportation.associated_object_days)&&Array.isArray(world.source_rules),"Invalid selected world rules")}
    const actorFile=s.character_overrides===null?null:get(s.character_overrides),characters=actorFile?actorFile.characters:{};
    req(!actorFile||actorFile.campaign_id===s.campaign_id&&obj(characters),"Character overrides cannot cross campaign identity");
    for(const [k,a] of Object.entries(characters)){
      req(id(k)&&obj(a)&&bool(a.martial_enrolled)&&bool(a.reborn_short_rest)&&obj(a.pre_short_rest)&&Object.keys(a.pre_short_rest).every(k=>["psi_recovery","second_wind"].includes(k)&&bool(a.pre_short_rest[k]))&&Array.isArray(a.rules),"Invalid actor rule overrides");
      req(!a.martial_enrolled||p.martial!==null,"Actor Martial Points enrollment requires selected module");
      req(!a.reborn_short_rest||p.rest.reborn_short_minutes!==null,"Actor Reborn Short Rest override requires its selected rest module");
      if(a.selected_standard_maneuvers)req(a.selected_standard_maneuvers.separate_from_martial_points===true&&a.selected_standard_maneuvers.resource==="Superiority Dice"&&Array.isArray(a.selected_standard_maneuvers.names),"Separate standard maneuver resource required");
    }
    let catalogue=null;
    if(p.martial){
      req(p.martial.catalogue_path==="rulesets/homebrew/martial-points/exploits.json","Unexpected martial catalogue");catalogue=get(p.martial.catalogue_path);
      req(Array.isArray(catalogue.exploits)&&catalogue.exploits.length,"Empty martial exploit catalogue");const ids=new Set();
      for(const e of catalogue.exploits){req(id(e.id)&&!ids.has(e.id)&&txt(e.name)&&pos(e.cost)&&["adopted","not_final","partially_unresolved"].includes(e.status)&&txt(e.effect),"Invalid martial exploit");ids.add(e.id);if(e.variable_cost){const v=e.variable_cost;req(e.status==="adopted"&&pos(v.min)&&pos(v.max)&&v.min===e.cost&&v.max>=v.min&&pos(v.bonus_per_point)&&bool(v.requires_nonproficient_skill),"Invalid variable exploit cost")}}
    }
    req(Object.keys(sources).length===used.size&&Object.keys(sources).every(k=>used.has(k)),"Unselected ruleset source included");
    return freeze({schema_version:1,id:s.id,campaign_id:s.campaign_id,edition:base.edition,selection_path:selectionPath,modules:selected,parameters:p,world:world?clone(world):null,characters:clone(characters),catalogue:catalogue?clone(catalogue):null,instance_procedures:actorFile?clone(actorFile.instance_procedures||[]):[],source_paths:[...used].sort()});
  }
  function collect(selectionPath,read){
    const files={},get=p=>{req(path(p),"Invalid ruleset source path");if(!own(files,p)){const raw=read(p);req(typeof raw==="string","Missing ruleset source "+p);files[p]=raw}return JSON.parse(files[p])};
    const s=get(selectionPath);get(s.base);if(s.setting!==null)get(s.setting);for(const p of s.modules){const m=get(p);if(m.settings?.martial)get(m.settings.martial.catalogue_path)}
    if(s.character_overrides!==null)get(s.character_overrides);return {files,rules:compile(selectionPath,files)};
  }
  function profileCheck(profile,rules){
    req(profile.campaign_id===rules.campaign_id&&profile.ruleset_id===rules.id&&profile.ruleset_path===rules.selection_path&&profile.rest_progress_limit===rules.parameters.rest.progress_limit,"Campaign profile and ruleset selection disagree");
    req(Object.keys(rules.characters).every(k=>profile.required_actor_ids.includes(k)),"Character overrides do not belong to selected campaign actors");return true;
  }
  function pins(files,hashBlob){return Object.fromEntries(Object.keys(files).sort().map(p=>[p,hashBlob(files[p])]))}
  function verifyActivation(profile,rules,files,activation,tree,hashBlob){
    profileCheck(profile,rules);const expected=pins(files,hashBlob);
    req(activation.ruleset_path===rules.selection_path&&activation.ruleset_id===rules.id&&equal(activation.ruleset_pins,expected),"Activation ruleset selection or pins differ");
    req(Object.entries(expected).every(([p,h])=>tree[p]===h),"Selected ruleset sources changed; refresh approved ruleset activation before play");return true;
  }
  // Exact selected bytes plus the controlling detailed rule/engine versions.
  // Source revisions are not retroactive; old accepted originals retain their receipts.
  function effectiveReceipt(profile,rules,files,activation,tree,hashBlob,hash){
    verifyActivation(profile,rules,files,activation,tree,hashBlob);
    const selected=pins(files,hashBlob),paths=profile.effective_rule_sources;
    req(Array.isArray(paths)&&paths.length&&new Set(paths).size===paths.length&&paths.every(path),"Explicit effective rule source inventory required");
    const detail=Object.fromEntries([...paths].sort().map(p=>{req(/^[a-f0-9]{40}$/.test(tree[p]||""),"Missing exact detailed rule source "+p);return [p,tree[p]]}));
    req(path(activation.profile_path)&&tree[activation.profile_path]===activation.profile_blob&&/^[a-f0-9]{40}$/.test(activation.profile_blob),"Profile identity missing");
    req(/^[a-f0-9]{40}$/.test(activation.connector_bundle_blob)&&tree["engine/connector-bundle.js"]===activation.connector_bundle_blob,"Executable bundle identity changed");
    const body={schema_version:2,campaign_id:profile.campaign_id,id:rules.id,selection_pin:selected[rules.selection_path],selected_pins:selected,detailed_rule_pins:detail,engine_blob:activation.connector_bundle_blob,profile_blob:activation.profile_blob};
    return {...body,effective_sha256:hash(body)};
  }
  function describe(r){return {id:r.id,campaign_id:r.campaign_id,edition:r.edition,setting:r.world?.id||null,modules:[...r.modules],rest_mode:r.parameters.rest.mode,rest_progress_limit:r.parameters.rest.progress_limit,martial_enabled:r.parameters.martial!==null,revival_enabled:r.parameters.revival!==null,character_override_ids:Object.keys(r.characters),source_paths:[...r.source_paths]}}
  return {compile,collect,profileCheck,pins,verifyActivation,effectiveReceipt,describe};
})
