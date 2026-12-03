/* Dynamic encounter generator v3. Pure deterministic planning; NO RNG. */
function createEncounterEngineV3(policy, pinnedV2Code) {
  const exportLine="return {compile,plan,pick,travelPlan,category,severity,validateContext};";
  if(pinnedV2Code.split(exportLine).length!==2) throw Error("Pinned v2 helper interface changed");
  const b=new Function("policy",pinnedV2Code.replace(exportLine,"return {compile,plan,pick,travelPlan,category,severity,validateContext,checkProfile,faunaSituations,scenarioRows,weighted};")+"\nreturn createEncounterEngine(policy);")(policy);
  const arr=x=>Array.isArray(x)?x:[];
  const name=r=>r.ref.split("|")[0].toLowerCase();
  const positive=x=>Number.isInteger(x)&&x>0;
  const table=rows=>b.weighted(rows);
  const pick=b.pick;
  const has=(c,req)=>arr(req).every(f=>c.facts.includes(f));
  const any=(c,req)=>!arr(req).length||req.some(f=>c.facts.includes(f));
  const admit=(c,r)=>arr(c.admissions).find(a=>a.ref===r.ref);
  const speciesWords=["grung","giff","bullywug","hadozee","tortle","yuan-ti","gnoll","lizardfolk","harengon","kobold","goblin","hobgoblin","bugbear","orc","drow","duergar","gith","tabaxi","aarakocra","kenku","sahuagin","merfolk","locathah","triton","satyr","centaur","minotaur","firbolg","leonin","thri-kreen","kender","autognome","plasmoid","vedalken","loxodon","simic hybrid","shadar-kai","eladrin"];
  // Full-name generic vocabulary, not a source whitelist. A profession word INSIDE
  // a species/faction name does not prove that the profile is race-neutral.
  const genericName=/^(abjurer( wizard)?|acolyte|alchemist|apprentice wizard|archdruid|archer|archmage|assassin|bandit( captain)?|bard|berserker|blackguard|blood hunter|champion|commoner|conjurer( wizard)?|cult(ist| fanatic)|diviner( wizard)?|druid|enchanter( wizard)?|evoker( wizard)?|gladiator|guard|illusionist( wizard)?|knight|mage|martial arts adept|master thief|necromancer( wizard)?|noble|priest|scout|soldier|spy|swashbuckler|thug|transmuter( wizard)?|tribal warrior|veteran|war priest|warlock of the (archfey|fiend|great old one)|warlord)$/;
  const maritime=/^pirate (bosun|captain|deck wizard|first mate)$/;
  const roleFix={"archdruid":"caster","alchemist":"caster","pirate bosun":"officer","pirate first mate":"officer","mercenary envoy":"officer","magewright":"caster","master sage":"civilian","sage":"civilian","frontline medic":"caster","goon":"fighter","anarch":"fighter","reckoner":"fighter"};
  function classify(original){
    let r={...original,req:[...arr(original.req)],roleGate:[...arr(original.roleGate)]};
    if(r.kind==="reference")return r;
    const n=name(r),s=speciesWords.find(s=>new RegExp("(^|[^a-z])"+s+"([^a-z]|$)").test(n));
    if(r.kind==="generic_role"){
      if(roleFix[n])r.role=roleFix[n];
      if(s){
        r={...r,kind:"conditional",species:s,family:"people:"+s,origin:"species-specific profile; grounded population and independent affiliation required",classificationCorrection:"species name is not a generic profession"};
      }else if(!genericName.test(n)&&!maritime.test(n)){
        r={...r,kind:"conditional",origin:"exact contextual review of setting, faction, unusual profession, sidekick or variant mechanics required",classificationCorrection:"generic-role false positive or unreviewed adaptation"};
      }
      if(/^cult(ist| fanatic)$/.test(n)&&!r.roleGate.includes("specific_occult_or_assassination_cause"))r.roleGate.push("specific_occult_or_assassination_cause");
      if(maritime.test(n)&&!r.roleGate.includes("maritime_context"))r.roleGate.push("maritime_context");
    }
    // Legacy statblocks of sapient peoples can use a non-humanoid type. Preserve
    // that actual mechanical type; require political/ecological evidence instead.
    if((r.kind==="natural_candidate"||r.kind==="conditional")&&r.type==="monstrosity"&&["yuan-ti","gnoll","centaur","thri-kreen"].includes(s)&&Number(r.intelligence??0)>=6){
      r={...r,kind:"conditional",species:s,family:"people:"+s,organized:true,origin:"sapient organized population; mechanical type retained",classificationCorrection:"species-bearing sapient monstrosity"};
    }
    if(r.kind==="conditional"&&(r.type==="humanoid"||r.type==="giant"||r.organized))r.organized=true;
    return r;
  }
  function check(r,c){
    const a=admit(c,r), target=r.organized||["humanoid","giant"].includes(r.type)?"humanoid":"monster";
    if(r.kind==="reference")return {status:"excluded",reason:"reference_only_no_random_spawn",category:target};
    if(r.kind==="generic_role"){
      if(r.copyMetadataUnresolved)return {status:"gated",reason:"copy_metadata_unresolved",category:"humanoid"};
      if(!has(c,r.roleGate))return {status:"gated",reason:"generic_role_context_gate:"+r.roleGate.filter(x=>!c.facts.includes(x)).join(","),category:"humanoid"};
      if(["civilian","other",null].includes(r.role))return {status:"noncombat_or_review",reason:"civilian social context or explicit role review",category:"social"};
      return {status:"generic",reason:"race-neutral role template; actual affiliation and conduct to be grounded",category:"humanoid"};
    }
    if(r.organized&&(!a||!a.populationBasis||!a.affiliation||!a.independentMotive||!a.situations?.length||a.category!=="humanoid"))return {status:"gated",reason:"organized_group_population_affiliation_activity_required",category:"humanoid"};
    if(r.organized&&a){
      const f=String(a.affiliation).toLowerCase();
      if((a.foreignForce||f.includes("iron dominion")||f.includes("veyran"))&&(!a.actualRoute||!a.logistics||!a.actualOperationEvidence))return {status:"gated",reason:"foreign_force_requires_route_logistics_actual_operation",category:"humanoid"};
      if(f.includes("iron dominion")&&String(c.continent).toLowerCase()!=="arden"&&!a.overseasAccessEvidence)return {status:"gated",reason:"dominion_overseas_access_required",category:"humanoid"};
    }
    if(r.classificationCorrection&&!has(c,r.roleGate)&&!a?.specificGateEvidence)return {status:"gated",reason:"exact_role_gate_requires_review",category:target};
    const reason=b.checkProfile(r,c);
    if(reason)return {status:"gated",reason,category:target};
    const situations=a?.situations?b.scenarioRows(a.situations,c):b.faunaSituations(r,c);
    if(!situations.sides)return {status:"gated",reason:"no_feasible_activity",category:target};
    const pop=arr(c.population).find(x=>x.family===r.family);
    const weight=pop?.weight??a?.weight??r.weight;
    if(!positive(weight))return {status:"gated",reason:"no_positive_weight",category:target};
    return {status:"eligible",reason:"context_screen_passed; mechanics not yet resolved",category:a?.category??target,weight,situations};
  }

  // D390 player correction: independent motives and recent thematic history,
  // not just different combatant names. V2 ecology/policy remains pinned.
  const roleSituationOverlay={
    independent_armed_company:[
      ["violent confrontation after a broken independent contract",1,"hostile",[]],
      ["pursuit of a rival force",1,"conditional",[]],
      ["retreat from a recent armed attack",1,"conditional",[]],
      ["taking a defensible crossing by force",1,"hostile",["crossing"]],
      ["armed raid on a supply wagon with people in danger",2,"hostile",["trade"]],
      ["seizing a traveler to force another party's compliance",1,"hostile",["trade"]],
      ["deliberate attack on an occupied roadside camp",1,"hostile",["settled"]],
      ["armed seizure of an existing defensible position",1,"hostile",["watchpost"]],
      ["an armed company hunts a specific witness or messenger",1,"hostile",["trade"]],
      ["an escort fights to extract its wounded from a dangerous approach",1,"conditional",[]],
      ["armed group searches for a missing member after a failed expedition",1,"conditional",[]],
      ["a company forcibly recruits people at an inhabited stop",1,"hostile",["settled"]],
      ["armed rivals fight over possession of an actual recovered object",1,"hostile",["trade"]],
      ["a company defends its camp from an independently grounded attacker",1,"conditional",[]]
    ],
    coercive_escort:[
      ["armed coercion at a credible location",1,"hostile",[]],
      ["violent attempt to abduct a specified person",1,"hostile",[]],
      ["escort attacked by independent rescuers",1,"conditional",[]],
      ["captives attempt escape during an armed transfer",2,"conditional",["trade"]],
      ["armed escort threatens witnesses to a serious offense",1,"hostile",["settled"]],
      ["escorting a prisoner through an independently dangerous area",1,"conditional",[]]
    ],
    criminal_robbery:[
      ["robbery in progress",1,"hostile",[]],
      ["armed thieves trying to escape a pursuit",1,"conditional",[]],
      ["armed raiders try to steal a cart carrying vital provisions",1,"hostile",["trade"]],
      ["attackers attempt to silence a witness after a violent theft",1,"hostile",["settled"]],
      ["a traveling gang lays an ambush for a particular valuable shipment",1,"hostile",["trade"]],
      ["a group attempts to rescue an accomplice from a pursuing party",1,"conditional",[]]
    ]
  };
  function situationTheme(s){
    const label=String(s).replace(/ \[(?:hostile|conditional|nonhostile|material_hazard)\]$/,"").toLowerCase();
    if(/contract|wage|paymaster|unpaid|sworn obligation|violent dispute/.test(label))return "contract_payment_dispute";
    if(/raid|robbery|theft|thieves|steal|shipment|valuable shipment/.test(label))return "raid_theft";
    if(/abduct|captiv|prisoner|recruit|seizing a traveler|coercion|detained/.test(label))return "coercion_captivity";
    if(/witness|messenger/.test(label))return "targeted_person";
    if(/crossing by force|defensibl|watch position|existing position|roadside camp|defends its camp/.test(label))return "territorial_assault";
    if(/wounded|rescu|missing member|failed expedition|liberate/.test(label))return "rescue_recovery";
    if(/pursu|retreat|desert|fugitive|reconnaissance/.test(label))return "pursuit_escape";
    if(/recovered object/.test(label))return "contested_discovery";
    return label;
  }
  function variety(situations,c){
    const rows=arr(situations.rows);
    const recent=new Set([...arr(c.recentThemes),...arr(c.recentSituations).map(situationTheme)]);
    const fresh=rows.filter(s=>!recent.has(situationTheme(s.label??s.id)));
    // Keep a genuinely constrained profile reachable; do not manufacture
    // a new event, replace a fixed actor, or reroll an already drawn result.
    const selected=fresh.length?fresh:rows;
    return table(selected.map(({from,to,...s})=>({...s,theme:situationTheme(s.label??s.id)})));
  }

  function variant(r,weight,situations,c){
    situations=variety(situations,c);
    return {id:r.ref,ref:r.ref,group:r.group,family:r.family,cr:r.cr,role:r.role,weight,
      type:r.type,species:r.species,habitatConfidence:r.habitatConfidence,origin:admit(c,r)?.origin??r.origin,
      affiliation:admit(c,r)?.affiliation??null,explicitWeight:!!admit(c,r),situations:situations.rows.map(({id,weight,hostility,requires,theme})=>({id,weight,hostility,requires:requires??[],theme}))};
  }
  const sitKey=s=>s.id+" ["+s.hostility+"]";
  function situationsFor(variants){
    const rows=new Map();
    for(const v of variants)for(const s of v.situations){
      const id=sitKey(s),prev=rows.get(id);
      if(!prev||s.weight>prev.weight)rows.set(id,{...s,label:s.id,id});
    }
    return table([...rows.values()]);
  }
  function makeFamily(id,variants,c,weight,extra={}){
    if(!variants.length)return null;
    const repeat=arr(c.recentFamilies).includes(id)&&!arr(c.population).some(x=>x.family===id&&x.keepWeight);
    const min=Math.min(...variants.map(v=>crNumber(v.cr))), distinct=new Set(variants.map(v=>v.group)).size;
    variants=variants.map(v=>{
      let variantWeight=v.weight;
      // Do not make an alpha/elite equally common merely because both
      // underlying ecological weights are rare. This relative rarity prior
      // affects only the intra-family draw, not family occurrence.
      if(!v.explicitWeight&&extra.kind!=="local_role_family"&&distinct>1&&Number.isFinite(min)){
        const cr=crNumber(v.cr),elite=/\b(alpha|ancient|elder|greater|chief|queen|king|elite|warlord)\b/i.test(v.ref.split("|")[0]);
        if(cr>min&&(elite||cr>=min+3))variantWeight=1;
        else if(cr===min&&!elite&&variants.some(x=>crNumber(x.cr)>min))variantWeight=Math.max(3,v.weight);
      }
      return {...v,variantWeight};
    });
    return {id,weight:repeat?Math.max(1,Math.floor(weight/2)):weight,kind:extra.kind??"creature_family",selectedRef:null,
      variants,alternatives:variants.map(v=>v.ref),situations:situationsFor(variants),...extra};
  }
  function plan(profiles,c,category){
    b.validateContext(c);
    if(!["monster","humanoid","environment","social","discovery"].includes(category))throw Error("Invalid category");
    const audit=[],families=new Map(),generic=[],direct=[],support=new Map();
    const refs=new Set();
    for(const p of profiles){
      if(refs.has(p.ref))throw Error("Duplicate exact profile "+p.ref);refs.add(p.ref);
      const r=classify(p),q=check(r,c);
      const a={ref:r.ref,group:r.group,family:r.family,kind:r.kind,category:q.category,status:q.status,reason:q.reason,correction:r.classificationCorrection??null};
      audit.push(a);
      if(q.status==="generic"){generic.push({r,a});continue;}
      if(q.status==="eligible"){
        const v=variant(r,q.weight,q.situations,c);direct.push({r,v,q});support.set(v.ref,v);
        if(q.category===category){if(!families.has(r.family))families.set(r.family,[]);families.get(r.family).push(v);}
      }
    }
    let rows=[];
    if(["monster","humanoid"].includes(category)){
      for(const [id,vs] of families)rows.push(makeFamily(id,vs,c,Math.max(...vs.map(v=>v.weight))));
    }
    // Generic roles are permitted in independent role families. Specialist
    // casters can be part of credible organized companies/retinues, not every
    // roadside gang. All generic source alternatives retain a selection path.
    const casterFamilies=new Set(["rogue_soldiers","sworn_household_conflict","independent_armed_company","fugitives","frontier_clash","local_partisans","coercive_escort","cult_or_assassins"]);
    const genericReached=new Set();
    for(const t of policy.roles){
      if(!has(c,t.all)||!any(c,t.any))continue;
      const rolePopulation=arr(c.population).find(x=>x.family==="role:"+t.id);
      if(rolePopulation?.weight===0)continue;
      const ss=b.scenarioRows(roleSituationOverlay[t.id]??t.situations,c);
      if(!ss.sides)continue;
      const allowed=new Set(t.roles);
      if(casterFamilies.has(t.id))allowed.add("caster");
      const vs=generic.filter(({r})=>allowed.has(r.role)).map(({r})=>{
        // Rarity prior independent of number of printings; regular low CR
        // rank-and-file are common, powerful specialists remain possible.
        const cr=crNumber(r.cr), w=cr<=1?6:cr<=4?3:1;
        const v=variant(r,w,ss,c);genericReached.add(r.ref);support.set(v.ref,v);return v;
      });
      if(category==="humanoid"&&vs.length)rows.push(makeFamily("role:"+t.id,vs,c,rolePopulation?.weight??t.weight,{kind:"local_role_family",roleFamily:t.id}));
    }
    for(const {r,a} of generic){
      a.status=genericReached.has(r.ref)?"eligible":"gated";
      a.reason=genericReached.has(r.ref)?"positive path via compatible local role family":"no compatible grounded role family";
    }
    if(!["monster","humanoid"].includes(category)){
      const basePlan=b.plan([],c,category);rows=basePlan.rows.map(r=>({...r,variants:[],situations:variety(r.situations,c)}));
    }
    const ranges=table(rows.filter(Boolean)),selectedRefs=new Set(ranges.rows.flatMap(f=>arr(f.variants).map(v=>v.ref)));
    for(const a of audit)if(a.status==="eligible")a.status=selectedRefs.has(a.ref)?"eligible_anchor":"eligible_other_category_or_support";
    const counts={};for(const a of audit)counts[a.status]=(counts[a.status]??0)+1;
    return {schema:3,policy:"DYNAMIC-ENCOUNTER-V3",upstream:policy.upstream,category,context:c,profileCount:profiles.length,eligibleFamilies:ranges.rows.length,
      sides:ranges.sides,rows:ranges.rows,supportPool:[...support.values()],audit,auditCounts:counts,eligibleExactRefs:selectedRefs.size,
      blocked:ranges.sides?null:"No eligible positive-weight family; resolve real evidence gap, never change category or reroll.",mechanicsPending:true};
  }
  function compatible(f,s){return f.variants.filter(v=>v.situations.some(x=>sitKey(x)===s.id));}
  function variantTable(variants){
    const groups=new Map();for(const v of variants){if(!groups.has(v.group))groups.set(v.group,[]);groups.get(v.group).push(v);}
    return table([...groups.entries()].map(([id,vs])=>({id,weight:Math.max(...vs.map(v=>v.variantWeight??v.weight)),sources:table(vs.map(v=>({id:v.ref,weight:1,profile:v})))})));
  }
  function profilePlan(pl,familyFace,situationFace){
    const f=pick(pl,familyFace),s=pick(f.situations,situationFace);
    return {family:f.id,situation:s,table:variantTable(compatible(f,s)),mechanicsPending:true};
  }
  function crNumber(cr){
    if(typeof cr==="number"&&Number.isFinite(cr)&&cr>=0)return cr;
    if(typeof cr!=="string"||!/^\d+(\/\d+)?$/.test(cr))return Infinity;
    const parts=cr.split("/").map(Number);return parts.length===2?(parts[1]>0?parts[0]/parts[1]:Infinity):parts[0];
  }
  const xpByCR={"0":10,"0.125":25,"0.25":50,"0.5":100,"1":200,"2":450,"3":700,"4":1100,"5":1800,"6":2300,"7":2900,"8":3900,"9":5000,"10":5900,"11":7200,"12":8400,"13":10000,"14":11500,"15":13000,"16":15000,"17":18000,"18":20000,"19":22000,"20":25000,"21":33000,"22":41000,"23":50000,"24":62000,"25":75000,"26":90000,"27":105000,"28":120000,"29":135000,"30":155000};
  const thresholds=[null,[25,50,75,100],[50,100,150,200],[75,150,225,400],[125,250,375,500],[250,500,750,1100],[300,600,900,1400],[350,750,1100,1700],[450,900,1400,2100],[550,1100,1600,2400],[600,1200,1900,2800],[800,1600,2400,3600],[1000,2000,3000,4500],[1100,2200,3400,5100],[1250,2500,3800,5700],[1400,2800,4300,6400],[1600,3200,4800,7200],[2000,3900,5900,8800],[2100,4200,6300,9500],[2400,4900,7300,10900],[2800,5700,8500,12700]];
  function budget(roster,party){
    if(!party||!Number.isInteger(party.vLevel)||party.vLevel<1||party.vLevel>20||!positive(party.participants))throw Error("Actual V level and participating PC-build character count required");
    const xp=roster.reduce((n,r)=>n+(xpByCR[crNumber(r.cr)]??Infinity)*r.count,0), count=roster.reduce((n,r)=>n+r.count,0);
    let i=count===1?1:count===2?2:count<=6?3:count<=10?4:count<=14?5:6;
    if(party.participants<3)i++;else if(party.participants>=6)i--;
    const multiplier=[0.5,1,1.5,2,2.5,3,4,5][Math.min(7,Math.max(0,i))];
    const adjustedXP=xp*multiplier,[easy,medium,hard,deadly]=thresholds[party.vLevel].map(x=>x*party.participants);
    // Composition design screen only, not a new game rule or outcome guarantee.
    const band=adjustedXP<medium?"manageable":adjustedXP<deadly?"serious":adjustedXP<2*deadly?"deadly":"overwhelming";
    return {xp:Number.isFinite(xp)?xp:null,adjustedXP:Number.isFinite(adjustedXP)?adjustedXP:null,count,multiplier,easy,medium,hard,deadly,band:Number.isFinite(xp)?band:null};
  }
  function validateComposition(c){
    if(!c||typeof c.basis!=="string"||!c.basis.trim()||!positive(c.maxIndividuals)||c.maxIndividuals>20||typeof c.sameFamilyMix!=="boolean")throw Error("Freeze grounded grouping basis, maximum 1–20 individuals and sameFamilyMix boolean before rolls");
    if(c.minIndividuals!=null&&(!positive(c.minIndividuals)||c.minIndividuals>c.maxIndividuals))throw Error("Invalid minimum group size");
    for(const [ref,n] of Object.entries(c.maxByRef??{}))if(!positive(n)||n>c.maxIndividuals)throw Error("Invalid exact-profile grouping limit "+ref);
    for(const [ref,n] of Object.entries(c.minByRef??{}))if(!positive(n)||n>(c.maxByRef?.[ref]??c.maxIndividuals))throw Error("Invalid minimum exact-profile grouping size "+ref);
    for(const [ref,basis] of Object.entries(c.excludedRefs??{}))if(typeof basis!=="string"||!basis.trim())throw Error("Exact exclusion needs grounded reason "+ref);
    for(const [k,w] of Object.entries(c.topologyWeights??{}))if(!["solo","uniform","mixed","mixed_three"].includes(k)||!positive(w))throw Error("Topology weights must be positive, explicit and frozen");
    for(const x of arr(c.pairings))if((!x.anchorRef&&!x.anchorGroup)||!x.supportRef||!x.basis||!positive(x.maxCount)||x.maxCount>c.maxIndividuals)throw Error("Cross-family companion needs exact pairing and evidence");
    if(c.severityOverride&&(!c.severityOverride.basis||!c.severityOverride.bands))throw Error("Tactical severity screen override requires a predeclared documented basis and bands");
    if(c.severityOverride){const v=c.severityOverride.bands;if(!Array.isArray(v)||v.length!==3||v.some(x=>!Number.isFinite(x)||x<=0)||!(v[0]<v[1]&&v[1]<v[2]))throw Error("Severity bounds must be three increasing positive adjusted XP cutoffs");}
    return c;
  }
  function compositionOptions(pl,f,s,anchor,c,party,hostile,severity){
    validateComposition(c);
    if(typeof hostile!=="boolean"||hostile&&!["manageable","serious","deadly","overwhelming"].includes(severity)||!hostile&&severity!=null)throw Error("Resolve actual hostility; severity only for actually hostile encounters");
    if(s.hostility==="hostile"&&!hostile||s.hostility==="nonhostile"&&hostile)throw Error("Cannot contradict selected situation hostility");
    const max=c.maxIndividuals;
    const limitFor=v=>Math.min(max,c.maxByRef?.[v.ref]??(f.kind==="local_role_family"&&crNumber(v.cr)>=5?1:max));
    const sameLimit=limitFor(anchor);
    const supports=new Map();
    if(c.sameFamilyMix)for(const v of compatible(f,s))if(v.group!==anchor.group&&!c.excludedRefs?.[v.ref])supports.set(v.ref,{v,limit:Math.min(max-1,limitFor(v)),basis:c.basis});
    for(const x of arr(c.pairings))if(x.anchorRef===anchor.ref||x.anchorGroup===anchor.group){
      const v=pl.supportPool.find(v=>v.ref===x.supportRef);
      if(!v)throw Error("Pairing support is not context-eligible: "+x.supportRef);
      if(v.group!==anchor.group&&!c.excludedRefs?.[v.ref])supports.set(v.ref,{v,limit:Math.min(max-1,x.maxCount,limitFor(v)),basis:x.basis});
    }
    const bySignature=new Map(),supportList=[...supports.values()];
    const unit=(v,count)=>({ref:v.ref,group:v.group,cr:v.cr,role:v.role,count});
    const add=(roster,kind,bases)=>{
      const n=roster.reduce((x,u)=>x+u.count,0);if(n>max||n<(c.minIndividuals??1)||roster.some(u=>u.count<(c.minByRef?.[u.ref]??1)))return;
      const result=hostile?budget(roster,party):null;
      let band=result?.band;
      if(hostile&&c.severityOverride&&result.adjustedXP!=null){const [a,b,d]=c.severityOverride.bands;band=result.adjustedXP<a?"manageable":result.adjustedXP<b?"serious":result.adjustedXP<d?"deadly":"overwhelming";}
      if(hostile&&band!==severity)return;
      const ordered=[...roster].sort((a,b)=>a.group.localeCompare(b.group)||a.ref.localeCompare(b.ref));
      const signature=kind+":"+ordered.map(u=>u.group+"*"+u.count).join("+");
      const exact=ordered.map(u=>u.ref+"*"+u.count).join("+");
      if(!bySignature.has(signature))bySignature.set(signature,{id:signature,weight:kind==="solo"?3:kind==="uniform"?3:2,forms:new Map()});
      const g=bySignature.get(signature);if(!g.forms.has(exact))g.forms.set(exact,{id:exact,weight:1,roster:ordered,kind,budget:result,screenBand:band??null,bases});
    };
    for(let n=1;n<=sameLimit;n++)add([unit(anchor,n)],n===1?"solo":"uniform",[c.basis]);
    for(const a of supportList)for(let n=1;n<=a.limit;n++)add([unit(anchor,1),unit(a.v,n)],"mixed",[c.basis,a.basis]);
    // Diverse three-role/creature units: leader + two distinct supports. At
    // least one of each support, optional rank-and-file of either. No source
    // reprints inflate a roster signature's overall selection weight.
    for(let i=0;i<supportList.length;i++)for(let j=i+1;j<supportList.length;j++){
      const a=supportList[i],d=supportList[j];if(a.v.group===d.v.group)continue;
      for(let n=1;n<=a.limit&&n+2<=max;n++)add([unit(anchor,1),unit(a.v,n),unit(d.v,1)],"mixed_three",[c.basis,a.basis,d.basis]);
      for(let n=2;n<=d.limit&&n+2<=max;n++)add([unit(anchor,1),unit(a.v,1),unit(d.v,n)],"mixed_three",[c.basis,a.basis,d.basis]);
    }
    const byTopology=new Map();
    for(const g of bySignature.values()){
      const kind=[...g.forms.values()][0].kind;
      if(!byTopology.has(kind))byTopology.set(kind,[]);
      byTopology.get(kind).push({id:g.id,weight:1,versions:table([...g.forms.values()])});
    }
    const defaults={solo:3,uniform:3,mixed:3,mixed_three:1};
    return table([...byTopology.entries()].map(([id,forms])=>({id,weight:c.topologyWeights?.[id]??defaults[id],forms:table(forms)})));
  }
  function selectionPlan(pl,familyFace,situationFace,options){
    const f=pick(pl,familyFace),s=pick(f.situations,situationFace);
    if(!f.variants?.length)return {family:f.id,situation:s,nonCreature:true};
    const c=validateComposition(options.grouping);
    const vs=compatible(f,s),valid=[],blocked=[];
    for(const v of vs){
      if(c.excludedRefs?.[v.ref]){blocked.push({ref:v.ref,reason:"frozen grouping exclusion: "+c.excludedRefs[v.ref]});continue;}
      const roster=compositionOptions(pl,f,s,v,c,options.party,options.hostile,options.severity??null);
      if(roster.sides)valid.push({...v,composition:roster});
      else blocked.push({ref:v.ref,reason:"no compatible finite roster at frozen severity/grouping; no substitution or reroll"});
    }
    return {schema:3,family:f.id,situation:s,party:options.party??null,grouping:c,hostile:options.hostile,severity:options.severity??null,
      table:variantTable(valid),blockedProfiles:blocked,blocked:valid.length?null:"No viable composition for drawn family/situation/severity. Retain receipt; stop for explicit ruling, no reroll or replacement.",mechanicsPending:true};
  }
  function selectRoster(selection,faces){
    if(selection.blocked)throw Error(selection.blocked);
    const group=pick(selection.table,faces.group),source=pick(group.sources,faces.source),p=source.profile;
    const topology=pick(p.composition,faces.topology),form=pick(topology.forms,faces.composition),roster=pick(form.versions,faces.version);
    return {family:selection.family,situation:selection.situation,anchor:p.ref,variantGroup:group.id,topology:topology.id,composition:form.id,roster:roster.roster,budget:roster.budget,screenBand:roster.screenBand,bases:roster.bases,mechanicsPending:true};
  }
  function verifyRanges(t){
    let next=1,ids=new Set();
    for(const r of t.rows){if(ids.has(r.id)||!positive(r.weight)||r.from!==next||r.to!==r.from+r.weight-1)throw Error("Gap, overlap, duplicate or invalid weight "+r.id);ids.add(r.id);next=r.to+1;}
    if(next-1!==t.sides)throw Error("Incorrect die size");return true;
  }
  function auditReachability(pl){
    verifyRanges(pl);const reached=new Set();
    for(const f of pl.rows){
      verifyRanges(f.situations);const localReached=new Set();
      for(const s of f.situations.rows){
        if(!f.variants?.length)continue;
        const t=variantTable(compatible(f,s));verifyRanges(t);
        for(const g of t.rows){verifyRanges(g.sources);for(const p of g.sources.rows){if(p.profile.ref!==p.id)throw Error("Source mapping mismatch");reached.add(p.id);localReached.add(p.id);}}
      }
      for(const v of arr(f.variants))if(!localReached.has(v.ref))throw Error("Unreachable eligible exact profile in family "+f.id+": "+v.ref);
    }
    const expected=new Set(pl.audit.filter(a=>a.status==="eligible_anchor").map(a=>a.ref));
    if(reached.size!==expected.size||[...expected].some(x=>!reached.has(x)))throw Error("Audit mismatch");
    if(pl.audit.length!==pl.profileCount||new Set(pl.audit.map(a=>a.ref)).size!==pl.profileCount)throw Error("Missing or duplicate audit rows");
    return {profilesAccounted:pl.audit.length,eligibleExactProfiles:expected.size,reachableExactProfiles:reached.size,reachability:expected.size?reached.size/expected.size:1};
  }
  return {classify,plan,pick,profilePlan,selectionPlan,selectRoster,auditReachability,verifyRanges,budget,travelPlan:b.travelPlan,category:b.category,severity:b.severity};
}
