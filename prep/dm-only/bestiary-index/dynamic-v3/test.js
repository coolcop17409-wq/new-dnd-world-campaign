function testEncounterV3(engine,profiles,context){
  let assertions=0;
  const assert=(x,msg)=>{if(!x)throw Error("TEST FAIL: "+msg);assertions++;};
  const plan=(cat,c=context)=>engine.plan(profiles,c,cat);
  const m=plan("monster"),h=plan("humanoid");
  const audit=(p)=>{const a=engine.auditReachability(p);assert(a.profilesAccounted===3809,"all 3809 accounted");assert(a.reachability===1,"all context eligible exact profiles have a positive family/situation/variant/source path");return a;};
  const ma=audit(m),ha=audit(h);
  assert(new Set(profiles.map(p=>p.ref)).size===3809,"unique exact profiles");
  assert(new Set(profiles.map(p=>p.group)).size===3480,"original identity groups retained");
  const grick=m.rows.find(f=>f.id==="fauna:grick");
  assert(grick?.variants.some(v=>v.ref==="Grick|MM")&&grick.variants.some(v=>v.ref==="Grick Alpha|MM"),"ordinary Grick and Alpha are independently reachable");
  const g=engine.profilePlan(m,grick.from,grick.situations.rows[0].from);
  assert(g.table.rows.some(x=>x.sources.rows.some(y=>y.id==="Grick|MM"))&&g.table.rows.some(x=>x.sources.rows.some(y=>y.id==="Grick Alpha|MM")),"both Grick variant ranges positive");
  const rogue=h.rows.find(f=>f.id==="role:rogue_soldiers");
  assert(rogue?.variants.some(v=>v.ref==="Mage|MM"),"organized military template can draw appropriate specialist caster");
  assert(rogue?.variants.some(v=>v.ref==="Scout|MM"),"Scout available");
  assert(rogue?.variants.some(v=>v.ref==="Veteran|MM"),"Veteran available");
  for(const ref of ["Giff Warlord|BAM","Grung Elite Warrior|MPMM","Bullywug Knight|WBtW","Hadozee Warrior|BAM","Dragon Army Officer|DSotDQ","Tortle Druid|MPMM","Harmonium Captain|MPP"]){
    assert(engine.classify(profiles.find(p=>p.ref===ref)).kind==="conditional","correct contextual classification "+ref);
    assert(!h.rows.some(f=>f.variants.some(v=>v.ref===ref)),"no unauthorised automatic spawn "+ref);
  }
  assert(!h.rows.some(f=>f.id==="people:orc"),"no unsupported orc census");
  const admitted=(ref,extra={})=>({ref,region:context.region,basis:"synthetic test evidence only",origin:"synthetic independent group",purpose:"synthetic hunting and travel",habitats:["grassland"],weight:3,category:"humanoid",populationBasis:"synthetic supported local population",affiliation:"independent local group",independentMotive:"synthetic group action",situations:[["synthetic organized travel",1,"conditional",[]]],...extra});
  const hc={...context,admissions:[admitted("Orc|MM"),admitted("Orog|MM")]};
  const hp=plan("humanoid",hc),o=hp.rows.find(f=>f.id==="people:orc");
  assert(o?.variants.some(v=>v.ref==="Orc|MM")&&o.variants.some(v=>v.ref==="Orog|MM"),"explicit population admits both ordinary orc and orog; not frozen representative");
  audit(hp);
  const foreign=plan("humanoid",{...context,admissions:[admitted("Orc|MM",{affiliation:"Iron Dominion",foreignForce:true})]});
  assert(!foreign.rows.some(f=>f.id==="people:orc"),"foreign army gated without actual route/logistics/operation");
  const legalForeign=plan("humanoid",{...context,admissions:[admitted("Orc|MM",{affiliation:"Iron Dominion",foreignForce:true,actualRoute:"synthetic route",logistics:"synthetic logistics",actualOperationEvidence:"synthetic operation",overseasAccessEvidence:"synthetic transit"})]});
  assert(legalForeign.rows.some(f=>f.id==="people:orc"),"explicit complete evidence opens foreign profile");
  const selected=engine.selectionPlan(h,rogue.from,rogue.situations.rows.find(s=>s.hostility==="conditional").from,{hostile:false,severity:null,party:{vLevel:7,participants:3},grouping:{basis:"synthetic shared company",maxIndividuals:4,sameFamilyMix:true}});
  assert(!selected.blocked,"finite company composition");
  const sourceSet=new Set(selected.table.rows.flatMap(g=>g.sources.rows.map(s=>s.id)));
  assert(rogue.variants.every(v=>sourceSet.has(v.ref)),"all eligible role sources reachable through nonhostile company composition");
  let shapes=new Set(),mixedThree=false,firstRoster=null;
  for(const g of selected.table.rows){engine.verifyRanges(g.sources);for(const s of g.sources.rows){
    engine.verifyRanges(s.profile.composition);for(const c of s.profile.composition.rows){engine.verifyRanges(c.versions);for(const r of c.versions.rows){
      assert(r.roster.reduce((n,u)=>n+u.count,0)<=4,"finite roster count");
      shapes.add(r.kind);if(r.kind==="mixed_three")mixedThree=true;
    }}
    if(!firstRoster){const c=s.profile.composition.rows[0];firstRoster=engine.selectRoster(selected,{group:g.from,source:s.from,composition:c.from,version:c.versions.rows[0].from});}
  }}
  assert(shapes.has("solo")&&shapes.has("uniform")&&shapes.has("mixed")&&mixedThree,"multiple topology options including mixed three");
  assert(firstRoster.mechanicsPending,"mechanics gate preserved");
  const knownBudget=engine.budget([{cr:"2",count:1},{cr:"1/2",count:5}],{vLevel:7,participants:3});
  assert(knownBudget.adjustedXP===1900&&knownBudget.medium===2250&&knownBudget.deadly===5100,"actual house design V7 x3 and 2014 multiplier");
  const hs=engine.selectionPlan(h,rogue.from,rogue.situations.rows.find(s=>s.hostility==="conditional").from,{hostile:true,severity:"serious",party:{vLevel:7,participants:3},grouping:{basis:"synthetic military company",maxIndividuals:6,sameFamilyMix:true}});
  assert(!hs.blocked,"serious roster available");
  for(const g of hs.table.rows)for(const s of g.sources.rows)for(const c of s.profile.composition.rows)for(const r of c.versions.rows)assert(r.screenBand==="serious","no severity substitution");
  const impossible=engine.selectionPlan(hp,o.from,o.situations.rows[0].from,{hostile:true,severity:"overwhelming",party:{vLevel:7,participants:3},grouping:{basis:"synthetic solitary individual",maxIndividuals:1,sameFamilyMix:false}});
  assert(!!impossible.blocked&&impossible.table.sides===0,"impossible composition fails closed");
  const night=audit(plan("monster",{...context,light:"night"}));
  const water=audit(plan("monster",{...context,water:"freshwater",habitats:["grassland","forest","swamp","underwater"],facts:[...context.facts,"water_access","reviewed_aquatic_ecology"]}));
  const cold=audit(plan("monster",{...context,climate:"cold",habitats:["arctic","mountain","hill"]}));
  for(const cat of ["environment","social","discovery"]){const p=plan(cat);assert(p.audit.length===3809,"all profiles accounted even non-creature category");engine.verifyRanges(p);}
  assert(engine.category(53)==="humanoid"&&engine.category(42)==="monster"&&engine.severity(21,true)==="manageable","existing category/severity unchanged");
  assert(engine.travelPlan({risk:"ordinary",period:"day",encounterDays:0,consecutive:0,plannedDays:2,eventToday:false}).trigger===15,"existing travel risk");
  assert(engine.travelPlan({risk:"ordinary",period:"day",encounterDays:1,consecutive:0,plannedDays:2,eventToday:false}).blocked==="leg_or_rolling_cap","existing encounter cap");
  return {assertions,monster:{families:m.eligibleFamilies,weightedDie:m.sides,...ma},humanoid:{families:h.eligibleFamilies,weightedDie:h.sides,...ha,rogueExactProfiles:rogue.variants.length},night,water,cold,mixedShapes:[...shapes].sort(),hostileSeriousEligible:hs.table.rows.flatMap(g=>g.sources.rows).length,explicitOrcAdmission:o.variants.map(v=>v.ref),auditCounts:{monster:m.auditCounts,humanoid:h.auditCounts},limitations:"Deterministic metadata/selection tests only; not campaign RNG, a regional census, complete exact statblock resolution, or proof of every possible context."};
}