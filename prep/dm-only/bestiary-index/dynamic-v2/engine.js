function createEncounterEngine(p){
 const lower=x=>String(x??"").trim().toLowerCase().replace(/\s+/g," ");
 const unique=a=>[...new Set(a)].sort();
 const arr=x=>Array.isArray(x)?x:[];
 const exact=(n,s)=>`${n}|${s}`;
 const nk=(n,s)=>`${lower(n)}|${lower(s)}`;
 const matches=(name,terms)=>terms.some(t=>name===t||name.startsWith(t+" ")||name.endsWith(" "+t));
 const regex=(x,r)=>r.test(x);
 const tagsOf=r=>arr(r[15]).map(x=>lower(typeof x==="string"?x:x?.tag)).filter(Boolean);
 const flatten=r=>({name:r[0],source:r[1],page:r[2],type:typeof r[3]==="string"?lower(r[3]):null,cr:r[4]??null,h:arr(r[5]),size:arr(r[6]),movement:arr(r[7]),edition:r[8],flags:arr(r[9]),copy:r[12],tags:tagsOf(r),traits:arr(r[16]).map(lower),actions:arr(r[17]).map(lower),senses:arr(r[18])});
 const canonicalSpecies=(n,tags,type)=>{
   const s=[["orc",["orc","half-orc"]],["goblin",["goblin"]],["hobgoblin",["hobgoblin"]],["bugbear",["bugbear"]],["drow",["drow"]],["gnoll",["gnoll"]],["duergar",["duergar"]],["kobold",["kobold"]],["dragonborn",["dragonborn"]],["lizardfolk",["lizardfolk"]],["gith",["gith"]],["halfling",["halfling"]],["gnome",["gnome"]],["dwarf",["dwarf"]],["elf",["elf"]],["human",["human"]]];
   if(/\borog\b/.test(n))return "orc";
   for(const [a,ts] of s){if(ts.some(t=>new RegExp(`\\b${t}\\b`).test(n))||ts.some(t=>tags.includes(t)))return a;}
   if(type==="humanoid"||type==="giant"){const ignore=new Set(["any race","shapechanger","shapeshifter","wizard","cleric","warlock","druid","bard","sorcerer","paladin","ranger","monk","healer","mage"]);return tags.find(t=>!ignore.has(t))??null}
   return null;
 };
 const role=(n,tags)=>/\b(guard|soldier|watch|sentry|infantry|legionnaire|warrior|militia|trooper|footman|pikeman|pikewarden|bodyguard|mercenary|man-at-arms)\b/.test(n)?"soldier":/\b(captain|veteran|commander|knight|marshal|lieutenant|sergeant|officer|warlord|champion)\b/.test(n)?"officer":/\b(archer|sharpshooter|crossbow|marksman|sniper)\b/.test(n)?"archer":/\b(scout|hunter|ranger|tracker|stalker)\b/.test(n)?"scout":/\b(assassin|thief|spy|bandit|burglar|infiltrator|swashbuckler|smuggler|cutthroat)\b/.test(n)?"rogue":/\b(mage|wizard|sorcerer|warlock|druid|cleric|priest|cultist|fanatic|acolyte|shaman|necromancer|spellcaster|abjurer|conjurer|enchanter|diviner|evoker|illusionist|transmuter|oracle|medic)\b/.test(n)?"caster":/\b(berserker|gladiator|thug|martial arts adept|fighter|duelist|brute|brawler|monk|blackguard)\b/.test(n)?"fighter":/\b(commoner|noble|merchant|artisan|farmer|scribe|scholar|servant|pilgrim|laborer|apprentice)\b/.test(n)?"civilian":"other";
 function compile(raw,groups,manifest){
   const map=new Map(raw.map(r=>[nk(r[0],r[1]),r]));
   const dates=Object.fromEntries(manifest.source_files.map(s=>[s.source,s.source_date]));
   const groupByKey=new Map(groups.flatMap(g=>g[2].map(v=>[nk(v[0],v[1]),g[0]])));
   const groupRefs=new Map(groups.map(g=>[g[0],g[2]]));
   const inherit=(r,seen=new Set())=>{let k=nk(r[0],r[1]);if(seen.has(k))return {base:null,chain:[],unresolved:true};seen.add(k);if(!r[12])return {base:r,chain:[],unresolved:false};let a=map.get(nk(r[12][0],r[12][1]));if(!a)return {base:null,chain:[r[12]],unresolved:true};let z=inherit(a,seen);return {base:z.base,chain:[r[12],...z.chain],unresolved:z.unresolved}};
   const profiles=[];
   for(const r of raw){
     if(r[8]!=="legacy_candidate")continue;
     const x=flatten(r),n=lower(x.name),id=groupByKey.get(nk(x.name,x.source));
     if(!id)throw Error("legacy row without identity: "+exact(x.name,x.source));
     const inh=inherit(r),base=inh.base?flatten(inh.base):null;
     const type=x.type??base?.type??null,tags=unique([...x.tags,...(!x.type&&base?base.tags:[])]),traits=unique([...x.traits,...(!x.type&&base?base.traits:[])]),moves=x.movement.length?x.movement:(base?.movement??[]);
     const ov=p.habitatOverrides[n],hard=[],reasons=[],req=[];
     let h=x.h.length?x.h:(base?.h??[]),habBasis=x.h.length?"published":h.length?"inherited_search_hint":"unknown";
     if(!h.length&&!x.copy&&ov){h=ov.h;habBasis="reviewed_natural_history_prior";}
     if(!h.length&&!x.copy){
       const alt=(groupRefs.get(id)??[]).filter(v=>lower(v[0])===n&&v[3]===type&&arr(v[5]).length).map(v=>v[5]);
       if(alt.length){h=unique(alt.flat());habBasis="same_name_legacy_variant_hint";}
     }
     const species=canonicalSpecies(n,tags,type);
     const generic=(type==="humanoid"&&tags.includes("any race")&&!species);
     let family=id;
     if(species&&!generic&&(type==="humanoid"||type==="giant"))family="people:"+species;
     if(type==="dragon"){const c=tags.find(t=>/chromatic|metallic|gem|moonstone/.test(t));const col=n.match(/\b(black|blue|brass|bronze|copper|gold|green|red|silver|white|amethyst|crystal|emerald|sapphire|topaz|deep|moonstone|shadow|sea|time|solar|lunar)\b/);if(col&&/\bdragon\b/.test(n))family="dragon:"+col[1];}
     if(/\b(gnoll|flind)\b/.test(n)&&type==="humanoid")family="people:gnoll";
     if(/\b(blight)\b/.test(n)&&type==="plant")family="flora:blight";
     if(/\b(kruthik)\b/.test(n))family="fauna:kruthik";
     if(/\b(steeder)\b/.test(n))family="fauna:steeder";
     if(/\b(grick)\b/.test(n))family="fauna:grick";
     let behavior=ov?.b??(matches(n,p.herbivoreHints)?"grazer":(p.predators.includes(n)||p.huntTags.some(t=>traits.includes(t)))?"predator":type==="beast"?"forage":type==="humanoid"||type==="giant"?"social_agent":type==="plant"?"stationary_or_mobile_flora":"unknown");
     if(type==="humanoid"||type==="giant")behavior="social_agent";
     let climate=ov?.c??[];
     if(!climate.length){if(h.length&&h.every(t=>t==="arctic"))climate=["cold"];else if(/\b(polar bear|winter wolf|snow|ice troll|frost giant|remorhaz|walrus|mammoth|yeti)\b/.test(n))climate=["cold"];else if(/\b(camel|desert|jackal|scorpion|sand)\b/.test(n)&&h.includes("desert"))climate=["arid"];else if(/\b(monkey|baboon|ape|tiger|jaguar|crocodile|constrictor snake|elephant|hippopotamus|hadrosaurus|allosaurus|velociraptor|deinonychus|brontosaurus|triceratops|ankylosaurus|quetzalcoatlus|pteranodon|dinosaur)\b/.test(n)||tags.includes("dinosaur"))climate=["warm","tropical"];}
     let water=ov?.w??null;
     if(!water&&/\b(sea|ocean|shark|whale|dolphin|walrus|sahuagin|merrow|merfolk|kraken|manta|coral|octopus)\b/.test(n))water="saltwater";
     if(!water&&/\b(toad|frog|crocodile|constrictor snake|snapping turtle|quipper|water weird)\b/.test(n))water="freshwater";
     if(!water&&h.length&&h.every(t=>t==="underwater"))water="aquatic_unknown";
     const light=ov?.l??(/\b(owl|bat)\b/.test(n)?"night_or_twilight":"any");
     let weight=p.commonFauna.includes(n)?6:type==="beast"&&!/^giant |^huge /i.test(n)?3:type==="beast"?3:1;
     const cr=Number(x.cr??base?.cr??0);
     if(Number.isFinite(cr)&&cr>=5)weight=1;
     if(ov?.req)req.push(...ov.req);
     if(x.flags.includes("npc_review"))hard.push("npc_or_named_source_record");
     if(x.copy){reasons.push("copy_needs_resolved_mechanics");if(inh.unresolved)reasons.push("copy_metadata_base_unknown");}
     if(!type)reasons.push("type_unknown");
     const summon=/\b(spirit|avatar|manifestation|aspect of|summoned|summon|animated|awakened|living spell|astral|space hamster|space eel|space guppy|space swine|space mollymawk|overworld|half-elf|half-orc|half-dragon)\b/.test(n);
     if(summon)reasons.push("origin_or_campaign_species_review");
     const specialSources=["BAM","LoX","MCV1SC","MCV3MC","SCC","PSA","PSD","PSI","PSK","PSX","PSZ","GGR","MOT","ERLW","EGW","MPP","ToFW","BGDIA","CoA"];
     if(specialSources.includes(x.source)&&!generic&&!ov&&type!=="beast")reasons.push("setting_or_origin_review");
     if(/half-elf|half-orc|half-dragon/.test(n)||tags.some(t=>["half-elf","half-orc","half-dragon"].includes(t)))hard.push("campaign_cross_species_restriction");
     let kind="conditional";
     if(hard.length)kind="reference";
     else if(generic&&!x.copy&&!summon)kind="generic_role";
     else if(type==="humanoid"||type==="giant"){reasons.push("species_population_and_affiliation_evidence");}
     else if(["beast","monstrosity"].includes(type)&&!x.copy&&!summon&&h.length&&(type==="beast"||p.predators.includes(n)||behavior==="predator"||behavior==="parasite")&&!reasons.includes("setting_or_origin_review")){
       if(habBasis==="same_name_legacy_variant_hint")reasons.push("verify_variant_habitat");
       else kind="natural_candidate";
     }else if(!["beast","monstrosity"].includes(type)){reasons.push("causal_or_special_ecology_gate");}
     if(!h.length&&kind!=="generic_role")reasons.push("habitat_review");
     if(type==="dragon")reasons.push("canon_rare_draconic_presence");
     if(type==="humanoid"||type==="giant")weight=1;
     if(kind==="reference")weight=0;
     if(kind==="natural_candidate"&&req.length)reasons.push("specific_context_gate");
     const origin=kind==="generic_role"?"generic_civic_mechanical_profile":kind==="natural_candidate"?"provisional_habitat_compatible_ecology":kind==="reference"?"reference_only":"independent_origin_required";
     profiles.push({ref:exact(x.name,x.source),group:id,family,type:type??"unknown",cr:x.cr??base?.cr??null,source:x.source,date:dates[x.source]??null,habitats:unique(h),habitatBasis:habBasis,climates:climate,water,light,movement:moves,behavior,species,role:generic?role(n,tags):null,kind,origin,weight,req:unique(req),hold:unique([...hard,...reasons]),copyChain:inh.chain,flags:x.flags});
   }
   return profiles.sort((a,b)=>a.ref.localeCompare(b.ref));
 }
 function validateContext(c){
   if(!c||!c.region||!c.country||!c.continent||!c.worldRefs?.length||!c.habitats?.length||!c.climate||!c.light||!c.water||!Array.isArray(c.facts))throw Error("Need grounded region/country/continent, worldRefs, habitats, climate, light, water and actual context facts.");
   if(c.habitats.some(h=>!p.habitats.includes(h)))throw Error("Unknown habitat token.");
   if(!["temperate","cold","warm","tropical","arid","unknown"].includes(c.climate))throw Error("Invalid climate.");
   if(!["day","night","twilight","unknown"].includes(c.light)||!["none","freshwater","saltwater","unknown"].includes(c.water))throw Error("Invalid light/water.");
   const known=Object.entries(p.countries).filter(([k,v])=>v.includes(lower(c.country))).map(([k])=>k);
   if(known.length&&!known.includes(lower(c.continent)))throw Error("Country-continent contradiction");
   if(!known.length&&!c.unlistedPolityEvidence)throw Error("Unknown polity; require actual atlas evidence.");
   for(const a of arr(c.admissions)){if(!a.ref||!a.basis||a.region!==c.region||!a.origin||!a.purpose||!Array.isArray(a.habitats)||!a.habitats.length||a.habitats.some(h=>!p.habitats.includes(h))||![1,3,6].includes(a.weight))throw Error("Admission requires exact ref, matching region, actual basis/origin/purpose, supported habitats and weight.");}
   for(const a of arr(c.population)){if(!a.family||a.region!==c.region||!a.basis||![0,1,3,6].includes(a.weight))throw Error("Population adjustment needs exact family, region, basis and weight.");}
   return c;
 }
 const has=(c,req)=>arr(req).every(x=>c.facts.includes(x));
 const any=(c,req)=>!arr(req).length||req.some(x=>c.facts.includes(x));
 const profOrder=(a,b)=>{const rank=x=>{const i=p.sourcePriority.indexOf(x.source);return i<0?100:i};return rank(a)-rank(b)||String(a.date??"9999").localeCompare(String(b.date??"9999"))||a.ref.localeCompare(b.ref)};
 const contextAdmission=(c,r)=>arr(c.admissions).find(a=>a.ref===r.ref);
 function checkProfile(r,c){
   const a=contextAdmission(c,r);
   if(r.kind==="reference")return "reference_only_no_random_spawn";
   if(r.kind==="generic_role")return "generic_role_not_a_species_encounter";
   if(r.kind==="conditional"&&!a)return "requires_grounded_admission";
   if(r.copyMetadataUnresolved&&!a?.resolvedCopy)return "copy_metadata_unresolved";
   if(a?.category&&!["monster","humanoid"].includes(a.category))return "invalid_admission_category";
   if(["humanoid","giant"].includes(r.type)){
     if(!a||!a.populationBasis||!a.affiliation||!a.independentMotive||!a.situations?.length||a.category!=="humanoid")return "organized_group_population_affiliation_activity_required";
     const foreign=lower(a.affiliation).includes("iron dominion")||lower(a.affiliation).includes("veyran")||a.foreignForce===true;
     if(foreign&&(!a.actualRoute||!a.logistics||!a.actualOperationEvidence))return "foreign_force_requires_route_logistics_actual_operation";
     if(lower(a.affiliation).includes("iron dominion")&&lower(c.continent)!=="arden"&&!a.overseasAccessEvidence)return "dominion_overseas_access_required";
   }
   if(a&&r.kind==="conditional"&&!a.situations?.length)return "special_origin_needs_feasible_situations";
   const hab=a?.habitats??r.habitats;
   if(!hab.some(h=>c.habitats.includes(h)))return "habitat_mismatch";
   if(r.habitats.length&&!r.habitats.some(h=>c.habitats.includes(h))&&!(a?.habitatOverrideEvidence)&&["published","inherited"].includes(r.habitatConfidence))return "published_habitat_mismatch_without_override";
   const cl=a?.climates??r.climates;
   if(!cl?.length&&["cold","arid","tropical","warm","unknown"].includes(c.climate)&&!a?.climateEvidence&&!((c.climate==="cold"&&hab.includes("arctic"))||(c.climate==="arid"&&hab.includes("desert"))))return "extreme_or_unknown_climate_review";
   if(cl?.length&&!cl.includes(c.climate)&&!a?.climateOverrideEvidence)return "climate_mismatch";
   const water=a?.water??r.water;
   if(water==="freshwater_nearby"&&c.water!=="freshwater")return "freshwater_context_required";
   if(["saltwater","freshwater"].includes(water)&&water!==c.water)return "waterbody_mismatch";
   if(water==="aquatic_unknown"&&(!["freshwater","saltwater"].includes(c.water)||!a?.waterEvidence&&!has(c,["reviewed_aquatic_ecology"])))return "waterbody_review";
   if(["night","night_or_twilight"].includes(r.light)&&!["night","twilight"].includes(c.light)&&!a?.daylightActivityEvidence)return "activity_light_mismatch";
   if(!has(c,r.req)&&!a?.specificGateEvidence)return "specific_context_gate_unmet";
   const pop=arr(c.population).find(x=>x.family===r.family);
   if(pop?.weight===0)return "actual_absence_or_removed_population";
   return null;
 }
 function weighted(entries){
   const ids=new Set();let end=0;
   const rows=entries.filter(x=>x.weight>0).sort((a,b)=>a.id.localeCompare(b.id)).map(x=>{if(ids.has(x.id))throw Error("duplicate selection identity "+x.id);ids.add(x.id);if(!Number.isInteger(x.weight))throw Error("noninteger weight");const start=end+1;end+=x.weight;return {...x,from:start,to:end}});
   return {sides:end,rows};
 }
 function scenarioRows(rows,c){
   return weighted(rows.filter(s=>has(c,s[3])).map((s,i)=>({id:s[0],weight:s[1],hostility:s[2],requires:s[3]??[]})));
 }
 function faunaSituations(r,c){
   const rows=[["crossing or passing through its habitat",2,"conditional",[]],["defending a viable resting place or young",2,"conditional",[]],["moving away from an independent disturbance",1,"conditional",[]]];
   if(["predator","parasite","ambush","scavenger"].includes(r.behavior)){
     rows.push(["actively stalking or feeding on ecologically suitable prey",3,"conditional",[]],["contesting a feeding territory",2,"conditional",[]],["attacking suitable prey or a real intruder",2,"hostile",[]]);
     if(r.movement.includes("burrow"))rows.push(["subterranean pursuit emerges through suitable ground",2,"conditional",["burrowable_ground"]]);
     if(r.movement.includes("fly"))rows.push(["aerial hunt or territorial dive",2,"conditional",["open_flight"]]);
     if(r.movement.includes("swim"))rows.push(["hunting or moving at the water edge",2,"conditional",["water_access"]]);
   }else if(r.behavior==="social_agent")rows.push(["pursuing independent local purpose",3,"conditional",[]],["territorial warning or negotiation",2,"conditional",[]],["active hostility based on actual conduct",1,"conditional",[]]);
   else if(r.behavior==="stationary_or_mobile_flora")rows.push(["feeding or trapping suitable prey in its habitat",3,"conditional",[]],["defensive response to intrusion",2,"conditional",[]]);
   else if(r.behavior==="grazer")rows.push(["grazing or herd movement",4,"nonhostile",[]],["territorial or rutting display if season permits",1,"conditional",["rutting_season"]]);
   else rows.push(["foraging for suitable food",4,"nonhostile",[]],["feeding or tending young",2,"conditional",[]]);
   return scenarioRows(rows,c);
 }
 function plan(profiles,c,category){
   validateContext(c);
   if(!["monster","humanoid","environment","social","discovery"].includes(category))throw Error("Invalid category");
   const rejected={},accepted=[],families=new Map();
   const reject=(why)=>{rejected[why]=(rejected[why]??0)+1};
   if(category==="monster"||category==="humanoid"){
     for(const r of profiles){
       const a=contextAdmission(c,r);
       const target=["humanoid","giant"].includes(r.type)?"humanoid":"monster";
       if(r.kind==="generic_role"||target!==category&&a?.category!==category)continue;
       if(a?.category&&a.category!==category)continue;
       const why=checkProfile(r,c);if(why){reject(why);continue}
       const pop=arr(c.population).find(x=>x.family===r.family);
       const w=pop?.weight??a?.weight??r.weight;
       if(!families.has(r.family))families.set(r.family,[]);
       families.get(r.family).push({r,a,w});
     }
     for(const [family,items] of families){
       items.sort((a,b)=>profOrder(a.r,b.r));let q=items[0],r=q.r,a=q.a;
       let situations=a?.situations?scenarioRows(a.situations,c):faunaSituations(r,c);
       if(!situations.sides){reject("no_feasible_activity");continue}
       // One biological/organizational identity, regardless of number of eligible printings.
       const repeat=arr(c.recentFamilies).includes(family)&&!arr(c.population).some(x=>x.family===family&&x.keepWeight===true);
       const weight=repeat?Math.max(1,Math.floor(q.w/2)):q.w;
       accepted.push({id:family,weight,selectedRef:r.ref,alternatives:items.map(i=>i.r.ref),kind:r.kind,origin:a?.origin??r.origin,affiliation:a?.affiliation??null,behavior:r.behavior,habitatBasis:r.habitatBasis,habitatConfidence:r.habitatConfidence??"unreviewed",climateBasis:r.climates.length?"ecology_prior":"not_explicitly_tagged",contextReview:"provisional local occurrence only; verify actual behavior, food, terrain, species and source mechanics",situations});
     }
     if(category==="humanoid"){
       const generic=profiles.filter(r=>r.kind==="generic_role"&&!r.copyMetadataUnresolved&&r.role!=="civilian"&&r.role!=="other"&&has(c,r.roleGate??[]));
       for(const t of p.roles){
         if(!has(c,t.all)||!any(c,t.any))continue;
         let g=new Map();for(const r of generic.filter(r=>t.roles.includes(r.role)).sort(profOrder)){if(!g.has(r.group))g.set(r.group,r)}
         const options=[...g.values()];if(!options.length){reject("no_generic_profile_for_role");continue}
         const situations=scenarioRows(t.situations,c);if(!situations.sides)continue;
         const weight=arr(c.recentFamilies).includes("role:"+t.id)?Math.max(1,Math.floor(t.weight/2)):t.weight;
         accepted.push({id:"role:"+t.id,weight,selectedRef:null,alternatives:options.map(r=>({ref:r.ref,role:r.role,cr:r.cr})),kind:"local_role_family",origin:"local or independently evidenced reachable civic group; assign actual affiliation and finite cause separately",affiliation:null,behavior:"social_agent",situations,contextReview:"template is plausible, not an actual ongoing local event; establish actual independent motive, setting, participants, and conduct before reveal"});
       }
     }
   }else{
     for(const t of p.other[category]){
       if(!has(c,t[2])||!any(c,t[3]))continue;
       accepted.push({id:category+":"+t[0],weight:t[1],kind:"context_situation_family",origin:"independent local cause; no assumed V involvement",situations:weighted(t[4].map(name=>({id:name,weight:1,hostility:category==="environment"?"material_hazard":"nonhostile"})))});
     }
   }
   const ranges=weighted(accepted);
   return {schema:1,policy:p.id,upstream:p.upstream,category,context:c,profileCount:profiles.length,eligibleFamilies:ranges.rows.length,rejected,sides:ranges.sides,rows:ranges.rows,blocked:ranges.sides===0?"No eligible positive-weight family. Resolve actual context/evidence gap; do not change category or reroll.":null,mechanicsPending:true,rollInstruction:"Freeze these exact ranges and context before external genuine RNG. This plan is not a roll or new world event."};
 }
 function pick(table,face){
   if(!Number.isInteger(face)||face<1||face>table.sides)throw Error("Face outside frozen table.");
   const row=table.rows.find(x=>face>=x.from&&face<=x.to);
   if(!row)throw Error("Range gap.");
   return row;
 }
 function travelPlan(c){
   if(!p.terrainRisk[c.risk])throw Error("Declare actual risk tier.");
   if(!["day","night"].includes(c.period))throw Error("Declare day or night.");
   if(!Number.isInteger(c.encounterDays)||c.encounterDays<0||!Number.isInteger(c.consecutive)||c.consecutive<0)throw Error("Need actual encounter-day counters.");
   if(c.plannedDays!==null&&(!Number.isInteger(c.plannedDays)||c.plannedDays<1))throw Error("Need actual planned duration or null for rolling window.");
   const cap=c.plannedDays===null?7:c.plannedDays===1?1:Math.floor(.7*c.plannedDays);
   let block=c.eventToday?"day_already_used":c.consecutive>=2?"mandatory_quiet_day":c.encounterDays>=cap?"leg_or_rolling_cap":c.period==="night"&&!c.exposed?"secured_night":null;
   return {sides:100,trigger:block?null:p.terrainRisk[c.risk][c.period==="day"?0:1],blocked:block,cap};
 }
 function category(face){if(!Number.isInteger(face)||face<1||face>100)throw Error("Invalid d100");return face<=42?"monster":face<=59?"humanoid":face<=76?"environment":face<=92?"social":"discovery"}
 function severity(face,hostile){if(hostile!==true)throw Error("Severity only for actually hostile encounter.");if(!Number.isInteger(face)||face<1||face>100)throw Error("Invalid d100");return face<=30?"manageable":face<=75?"serious":face<=95?"deadly":"overwhelming"}
 return {compile,plan,pick,travelPlan,category,severity,validateContext};
}

function enrichEcology(profiles,signals,p){
 const lower=x=>String(x??"").trim().toLowerCase(),arr=x=>Array.isArray(x)?x:[],uniq=a=>[...new Set(a)].sort(), key=(n,s)=>`${lower(n)}|${lower(s)}`;
 const sm=new Map(signals.map(s=>[key(s[0],s[1]),s])),byName=new Map(profiles.map(r=>[lower(r.ref.split("|")[0]),r]));
 const valid=new Set(p.habitats),specialSources=new Set(["BAM","LoX","MCV1SC","MCV3MC","CoA","BGDIA","MPP","ToFW"]);
 const exceptional=/\b(avatar|aspect of|summon(?:ed)?|spirit|manifestation|animated|awakened|living spell|simulacrum|astral|space|overworld|demon|devil|archfey|emissary|god|divine|celestial|infernal|hell|abyssal|shadowfell|shadow mastiff|sorrowsworn|nightmare|nightwalker|meazel|undead|zombie|skeleton|specter|wraith|ghost|revenant|vampire|husk|possessed|golem|mechanical|clockwork|warforged|mutant|experiment|hybrid|chimeric|familiar)\b/;
 const marine=/\b(shark|whale|walrus|seal|octopus|squid|dolphin|kraken|manta|stingray|sea horse|sea eel|sea serpent|coral snake|sahuagin|merfolk|triton|merrow|ocean|seahorse)\b/;
 const fresh=/\b(river|lake|pond|freshwater|toad|frog|snapping turtle|crayfish|dragonfly|crocodile)\b/;
 const tropical=/\b(ape|baboon|monkey|jaguar|tiger|lion|hyena|elephant|rhinoceros|hippopotamus|crocodile|constrictor snake|girallon|deinonychus|allosaurus|ankylosaurus|brontosaurus|hadrosaurus|pteranodon|quetzalcoatlus|stegosaurus|triceratops|tyrannosaurus|velociraptor|dinosaur|flying snake)\b/;
 const cold=/\b(ice|snow|frost|winter|arctic|polar|yeti|remorhaz|walrus|mammoth)\b/;
 const domestic=/^(cat|dog|mastiff|riding horse|draft horse|pony|mule|cow|ox|sheep|goat|chicken|pig|warhorse|camel)$/;
 const small=/^(badger|bat|cat|deer|eagle|fox|frog|hare|hawk|lizard|owl|rat|raven|sea horse|spider|weasel|vulture|jackal|goat|crab|scorpion|seahorse|seal|fish)$/;
 const prof=/\b(guard|soldier|warrior|veteran|knight|captain|commander|officer|scout|hunter|archer|ranger|berserker|gladiator|thug|fighter|martial arts adept|assassin|thief|spy|bandit|swashbuckler|mage|wizard|cleric|druid|priest|cultist|acolyte|warlock|noble|commoner|medic|warlord|bard|mercenary|shaman|champion|sorcerer)\b/;
 const role=n=>/\b(guard|soldier|warrior|militia|trooper|bodyguard|sentry)\b/.test(n)?"soldier":/\b(veteran|knight|captain|commander|officer|warlord|champion|marshal|sergeant|lieutenant)\b/.test(n)?"officer":/\b(archer|sniper|marksman)\b/.test(n)?"archer":/\b(scout|ranger|hunter|tracker|stalker)\b/.test(n)?"scout":/\b(assassin|spy|thief|bandit|swashbuckler|infiltrator)\b/.test(n)?"rogue":/\b(berserker|gladiator|thug|fighter|martial arts adept|blackguard)\b/.test(n)?"fighter":/\b(mage|wizard|cleric|priest|acolyte|cultist|druid|sorcerer|warlock|shaman|medic|bard|archmage)\b/.test(n)?"caster":/\b(commoner|noble|merchant|scholar|artisan)\b/.test(n)?"civilian":"other";
 return profiles.map(o=>{
   let r={...o,req:[...o.req],hold:[...o.hold],habitats:[...o.habitats],climates:[...o.climates]},n=lower(r.ref.split("|")[0]);
   let own=sm.get(lower(r.ref)),chain=[own,...arr(r.copyChain).map(x=>sm.get(key(x[0],x[1])))].filter(Boolean);
   let get=(i,scalar=false)=>chain.find(x=>scalar?x[i]!=null:x[i]?.length)?.[i]??(scalar?null:[]);
   let type=get(9,true),tags=arr(type?.tags).map(t=>lower(typeof t==="string"?t:t?.tag)),languages=get(2),languageTags=get(3),senses=get(4),senseTags=get(5),intel=get(6,true),speed=get(8,true);
   let lang=lower(languages.join(" ")),sense=lower(senses.join(" ")),moves=r.movement.length?r.movement:Object.keys(speed??{}).filter(k=>["walk","fly","swim","burrow","climb"].includes(k));
   r.movement=moves;r.languages=languages;r.languageTags=languageTags;r.senses=senses;r.senseTags=senseTags;r.intelligence=intel;r.signalSource=chain.length>1?"profile_and_copy_chain":"profile";r.copyMetadataUnresolved=r.copyChain.length>0&&r.hold.includes("copy_metadata_base_unknown");
   r.sourceContext=p.sourceHabitatHints[r.source]??[];let evidence=[],scores={};
   let vote=(hs,w,label)=>{let a=hs.filter(h=>valid.has(h));a.forEach(h=>scores[h]=(scores[h]??0)+w);if(a.length)evidence.push(label)};
   const published=r.habitatBasis==="published",inherited=r.habitatBasis==="inherited_search_hint"&&r.habitats.length,prior=r.habitats.length&&r.habitatBasis==="reviewed_natural_history_prior";
   if(published){r.habitatConfidence="published";evidence.push("published environment");}
   else if(inherited){r.habitatConfidence="inherited";evidence.push("inherited search metadata; verify modifiers");}
   else if(prior){r.habitatConfidence="strong_inference";evidence.push("creature-specific natural history prior");}
   else{
     vote(r.habitats,4,"same-name/source metadata hint");vote(r.sourceContext,2,`sourcebook context ${r.source}`);vote(p.typeHabitatHints[r.type]??[],1,`creature type ${r.type}`);
     if(/\baquan\b/.test(lang)||languageTags.includes("AQ"))vote(["underwater","swamp","coastal"],4,"Aquan language");
     if(/\bsylvan\b/.test(lang)||languageTags.includes("S"))vote(["forest","swamp","grassland"],3,"Sylvan language");
     if(/\b(undercommon|deep speech)\b/.test(lang)||languageTags.some(x=>["U","DS"].includes(x)))vote(["underdark"],4,"Undercommon/Deep Speech clue");
     if(/\bterran\b/.test(lang)||languageTags.includes("T"))vote(["underdark","mountain","hill"],3,"Terran language");
     if(/\bauran\b/.test(lang)||languageTags.includes("AU"))vote(["hill","mountain","grassland","coastal"],2,"Auran language");
     if(/\bignan\b/.test(lang)||languageTags.includes("IG"))vote(["mountain","desert","underdark"],2,"Ignan language");
     if(/\bdwarvish\b/.test(lang))vote(["mountain","hill","urban","underdark"],1,"Dwarvish cultural clue");
     if(/\belvish\b/.test(lang))vote(["forest","urban"],1,"Elvish cultural clue");
     if(/\bcommon\b/.test(lang)&&["humanoid","giant"].includes(r.type))vote(["urban","grassland","hill"],1,"organized society clue");
     if(moves.includes("swim"))vote(["underwater","coastal","swamp"],4,"swimming adaptation");
     if(moves.includes("burrow"))vote(["underdark","grassland","hill","desert"],4,"burrowing adaptation");
     if(moves.includes("climb"))vote(["forest","hill","mountain","underdark"],2,"climbing adaptation");
     if(moves.includes("fly"))vote(["grassland","hill","mountain","forest"],2,"flight adaptation");
     if(/tremorsense/.test(sense)||senseTags.includes("T"))vote(["underdark","hill","grassland"],2,"tremorsense");
     if((/blindsight/.test(sense)||senseTags.includes("B"))&&!moves.includes("fly"))vote(["underdark","underwater"],1,"weak blindsight clue");
     if(/\b(cave|deep|subterranean|underdark|burrow|tunnel|cavern|stone|crystal)\b/.test(n))vote(["underdark","hill","mountain"],4,"rock/enclosed habitat name");
     if(cold.test(n))vote(["arctic","mountain"],6,"cold-adapted form/name");
     if(/\b(sand|dune|desert|camel|mummy)\b/.test(n))vote(["desert","hill"],4,"arid form/name");
     if(/\b(jungle|vine|tree|thorn|wood|forest|grove|dryad|mushroom|fungal|myconid)\b/.test(n))vote(["forest","swamp"],4,"vegetation/fungal form");
     if(marine.test(n))vote(["underwater","coastal"],6,"marine animal/body form");
     if(fresh.test(n))vote(["swamp","underwater","forest"],5,"freshwater/river form");
     if(/\b(boar|deer|elk|ram|goat|horse|lion|wolf|fox|hare|badger|aurochs|bison|rhinoceros|elephant|hyena)\b/.test(n))vote(["grassland","forest","hill"],4,"terrestrial animal analogue");
     if(tropical.test(n)||tags.includes("dinosaur"))vote(["forest","grassland","swamp"],4,"warm-adapted analogue");
     if(/\b(captain|pirate|bosun|sailor|seafarer|mariner)\b/.test(n))vote(["coastal","urban"],3,"maritime role");
     if(prof.test(n)&&r.type==="humanoid")vote(["urban","grassland","hill"],3,"civic/professional role");
     let a=Object.entries(scores).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),top=a[0]?.[1]??0;
     r.habitats=a.filter(([h,x])=>x>=Math.max(2,top-2)).slice(0,5).map(([h])=>h);
     if(!r.habitats.length&&a.length)r.habitats=a.slice(0,3).map(([h])=>h);
     r.habitatBasis=r.habitats.length?"inferred_type_language_senses_source":"unresolved_no_support";
     r.habitatConfidence=top>=8?"strong_inference":top>=4?"moderate_inference":top>0?"low_inference":"unresolved";
   }
   r.habitats=uniq(r.habitats.filter(h=>valid.has(h)));
   if(languages.length)evidence.push("language reviewed; no nationality inferred");if(senses.length)evidence.push("senses reviewed; darkvision/truesight alone not proof of habitat");
   if(r.copyChain.length)evidence.push("copy-chain clues are metadata, not resolved statblocks");
   if(tropical.test(n)||tags.includes("dinosaur"))r.climates=["warm","tropical"];
   if(/\b(hyena|lion|rhinoceros|elephant|camel|jackal|scorpion|vulture)\b/.test(n)&&r.habitats.includes("desert"))r.climates=uniq([...r.climates,"arid"]);
   if(cold.test(n))r.climates=["cold"];
   if(r.source==="IDRotF"&&!published&&!prior&&!r.climates.length&&["beast","monstrosity","giant"].includes(r.type))r.climates=["cold"];
   if(r.source==="ToA"&&!published&&!prior&&!r.climates.length&&["beast","monstrosity"].includes(r.type))r.climates=["warm","tropical"];
   if(!r.climates.length){let h=r.habitats,cl=[];if(h.some(x=>["forest","grassland","hill","mountain","swamp","urban","coastal","underdark","underwater"].includes(x)))cl.push("temperate","warm");if(h.includes("arctic"))cl.push("cold");if(h.includes("desert"))cl.push("arid");if(h.some(x=>["forest","swamp","coastal","underwater"].includes(x)))cl.push("tropical");r.climates=uniq(cl);}
   if(r.light==="night"||/\b(bat|owl|nocturnal)\b/.test(n))r.light="night_or_twilight";
   // Explicit animal anatomy/name overrides weaker linguistic and source clues for salinity.
   if(marine.test(n)||arr(r.copyChain).some(x=>marine.test(lower(x[0]))))r.water="saltwater";
   else if(fresh.test(n))r.water=/dragonfly/.test(n)?"freshwater_nearby":"freshwater";
   else if(!r.water&&(/\baquan\b/.test(lang)||moves.includes("swim")&&!moves.includes("walk")&&!moves.includes("fly")))r.water="aquatic_unknown";
   if(r.water==="aquatic_unknown"&&r.source==="GoS"&&r.habitats.includes("coastal")&&!r.habitats.includes("swamp"))r.water="saltwater";
   if(/\b(roc|spotted lion|bulette|gorgon|chimera|giant ape|purple worm|remorhaz|tarrasque|titanothere|tyrannosaurus)\b/.test(n))r.req.push("large_prey_range");
   if(/\b(giant tick|stirge)\b/.test(n))r.behavior="parasite";else if(/\b(vulture|hyena|carrion)\b/.test(n))r.behavior="scavenger";else if(r.type==="ooze")r.behavior="ambush";else if(r.type==="plant")r.behavior="stationary_or_mobile_flora";else if(r.type==="fey"&&Number(intel)>=7)r.behavior="social_agent";else if(r.type==="monstrosity"&&r.behavior==="unknown"&&intel!=null&&Number(intel)<=5)r.behavior="predator";else if(/\b(snake|wasp|spider|lion|tiger|jaguar|crocodile|hawk|eagle|raptor|tyrannosaurus|deinonychus|allosaurus|harpy|girallon)\b/.test(n))r.behavior="predator";
   if(/\b(giant strider|firenewt)\b/.test(n))r.req.push("hot_rock_or_thermal_habitat");if(/\b(phase spider|shadow mastiff|meazel|sorrowsworn|nightwalker)\b/.test(n))r.req.push("specific_magical_ecology");
   r.domesticated=r.type==="beast"&&domestic.test(n);r.ordinaryWildlife=r.type==="beast"&&small.test(n);
   const hard=r.kind==="reference",generic=(r.kind==="generic_role"||(r.type==="humanoid"&&!r.species&&prof.test(n)&&!tags.some(t=>!["any race","shapechanger","shapeshifter","wizard","cleric","warlock","druid","bard","sorcerer","paladin","ranger","monk","healer","mage"].includes(t))))&&!hard&&!r.copyMetadataUnresolved;
   if(hard){r.kind="reference";r.origin="reference_only";r.weight=0;}
   else if(generic){r.kind="generic_role";r.origin="generic_civic_mechanical_profile";r.role=r.role&&r.role!=="other"?r.role:role(n);r.roleGate=[];
     if(/\b(pirate|bosun|sailor|deck wizard|corsair|sea captain)\b/.test(n))r.roleGate.push("maritime_context");
     if(/\b(cult|warlock|blackguard|necromancer|blood witch|blood hunter|kraken priest)\b/.test(n))r.roleGate.push("specific_occult_or_assassination_cause");
     if(/\b(griffon cavalry|cavalry rider)\b/.test(n))r.roleGate.push("actual_mounted_flying_force");
     if(/\b(tarkanan|rakdos|scorchbringer|simic|boros|azorius|dimir|rubblebelt|lawmage|thought spy|bone knight|precognitive|biomancer|mind mage|flux|blastseeker|firefist|horncaller)\b/.test(n))r.roleGate.push("reviewed_setting_profile");
     if(r.copyChain.length)r.roleGate.push("resolved_generic_copy");
   }else if(["humanoid","giant"].includes(r.type)){r.kind="conditional";r.origin="actual_local_population_or_feasible_travel_and_independent_affiliation";}
   else if(["beast","monstrosity","ooze","plant","fey","aberration","elemental"].includes(r.type)&&!r.copyMetadataUnresolved&&!exceptional.test(n)&&!(specialSources.has(r.source)&&!published&&!prior)&&r.habitats.length){
     r.kind="natural_candidate";r.origin="provisional_ecology_from_source_and_trait_inference";
     if(["aberration","elemental"].includes(r.type))r.req.push("specific_magical_ecology");
     if(r.type==="fey")r.req.push("local_fey_ecology");
     if(r.type==="plant"&&/blight|creeper|corpse flower|assassin vine|yellow musk|mantrap/.test(n))r.req.push("viable_dangerous_plant_ecology");
     if(r.type==="ooze")r.req.push("suitable_ooze_habitat");
     r.hold=r.hold.filter(x=>!["habitat_review","causal_or_special_ecology_gate","setting_or_origin_review","verify_variant_habitat","specific_context_gate"].includes(x));
   }else{r.kind="conditional";r.origin={undead:"local death/curse/undead ecology",construct:"creator/maintenance/site",fiend:"actual locally grounded fiend presence",celestial:"divine canon and local cause",dragon:"canon-rare draconic territory and origin"}[r.type]??"specific independent origin required";}
   if(r.type==="dragon"&&!hard){r.kind="conditional";r.origin="canon-rare draconic territory and origin";}
   if(!hard&&r.kind==="natural_candidate"&&r.copyChain.length&&lower(r.copyChain[0][0])!==n){const base=byName.get(lower(r.copyChain[0][0]));if(base){r.family=base.family;r.origin="copied profile variant; inherited ecology is a clue, not a distinct world population";}r.kind="conditional";r.hold.push("distinct_copy_identity_requires_context");}
   if(r.domesticated)r.req.push("actual_domestic_animal_context");if(r.ordinaryWildlife)r.req.push("material_wildlife_encounter");
   if(r.habitatConfidence==="low_inference"||r.habitatConfidence==="unresolved"||r.habitatBasis==="inferred_type_language_senses_source"&&r.type!=="beast")r.weight=hard?0:1;
   let swarm=n.match(/^swarm of (.+)$/);if(swarm){let base=swarm[1].replace(/bats$/,"bat").replace(/rats$/,"rat").replace(/ravens$/,"raven").replace(/spiders$/,"spider").replace(/wasps$/,"wasp").replace(/quippers$/,"quipper");let mate=byName.get(base);if(mate?.type===r.type)r.family=mate.family;}
   if(r.kind==="conditional")r.hold.push("context_admission_required");if(r.habitatBasis==="inferred_type_language_senses_source")r.hold.push("provisional_inference_not_confirmed_residency");if(r.habitatConfidence==="unresolved")r.hold.push("no_support_for_habitat");
   r.req=uniq(r.req);r.hold=uniq(r.hold);r.evidence=uniq(evidence);r.rarity=r.weight===6?"common_prior":r.weight===3?"uncommon_prior":r.weight>0?"rare_or_context_prior":"reference_only";
   r.profileState="metadata_only_resolve_mechanics_before_use";return r;
 }).sort((a,b)=>a.ref.localeCompare(b.ref));
}
