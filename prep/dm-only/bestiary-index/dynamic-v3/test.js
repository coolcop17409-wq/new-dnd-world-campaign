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
  assert(g.table.rows.find(x=>x.sources.rows.some(y=>y.id==="Grick|MM")).weight>g.table.rows.find(x=>x.sources.rows.some(y=>y.id==="Grick Alpha|MM")).weight,"ordinary variant has higher prior than alpha");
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
    engine.verifyRanges(s.profile.composition);for(const top of s.profile.composition.rows){engine.verifyRanges(top.forms);for(const c of top.forms.rows){engine.verifyRanges(c.versions);for(const r of c.versions.rows){
      assert(r.roster.reduce((n,u)=>n+u.count,0)<=4,"finite roster count");
      assert(r.kind===top.id,"topology mapping");
      shapes.add(r.kind);if(r.kind==="mixed_three")mixedThree=true;
    }}}
    if(!firstRoster){const t=s.profile.composition.rows[0],c=t.forms.rows[0];firstRoster=engine.selectRoster(selected,{group:g.from,source:s.from,topology:t.from,composition:c.from,version:c.versions.rows[0].from});}
  }}
  assert(shapes.has("solo")&&shapes.has("uniform")&&shapes.has("mixed")&&mixedThree,"multiple topology options including mixed three");
  assert(firstRoster.mechanicsPending,"mechanics gate preserved");
  const plural=engine.selectionPlan(h,rogue.from,rogue.situations.rows.find(s=>s.hostility==="conditional").from,{hostile:false,severity:null,party:{vLevel:7,participants:3},grouping:{basis:"synthetic plural group",minIndividuals:2,maxIndividuals:3,sameFamilyMix:true}});
  assert(!plural.blocked&&plural.table.rows.every(g=>g.sources.rows.every(s=>s.profile.composition.rows.every(t=>t.id!=="solo"))),"frozen plural minimum removes singleton without arbitrary replacement");
  const roleAbsent=plan("humanoid",{...context,population:[{family:"role:rogue_soldiers",region:context.region,basis:"synthetic verified role absence",weight:0}]});
  assert(!roleAbsent.rows.some(f=>f.id==="role:rogue_soldiers"),"explicit regional role absence gate");
  const knownBudget=engine.budget([{cr:"2",count:1},{cr:"1/2",count:5}],{vLevel:7,participants:3});
  assert(knownBudget.adjustedXP===1900&&knownBudget.medium===2250&&knownBudget.deadly===5100,"actual house design V7 x3 and 2014 multiplier");
  const hs=engine.selectionPlan(h,rogue.from,rogue.situations.rows.find(s=>s.hostility==="conditional").from,{hostile:true,severity:"serious",party:{vLevel:7,participants:3},grouping:{basis:"synthetic military company",maxIndividuals:6,sameFamilyMix:true}});
  assert(!hs.blocked,"serious roster available");
  for(const g of hs.table.rows)for(const s of g.sources.rows)for(const top of s.profile.composition.rows)for(const c of top.forms.rows)for(const r of c.versions.rows)assert(r.screenBand==="serious","no severity substitution");
  const impossible=engine.selectionPlan(hp,o.from,o.situations.rows[0].from,{hostile:true,severity:"overwhelming",party:{vLevel:7,participants:3},grouping:{basis:"synthetic solitary individual",maxIndividuals:1,sameFamilyMix:false}});
  assert(!!impossible.blocked&&impossible.table.sides===0,"impossible composition fails closed");
  // Check complete reachable composition paths in a synthetic singleton
  // grouping fixture. A real group/hostility/terrain can narrow this later.
  function compositionWitnesses(pl){
    const seen=new Set(),pending=[];
    for(const f of pl.rows)for(const s of f.situations.rows){
      const hostility=s.hostility==="hostile",bands=hostility?["manageable","serious","deadly","overwhelming"]:[null];
      for(const severity of bands){
        const q=engine.selectionPlan(pl,f.from,s.from,{hostile:hostility,severity,party:{vLevel:7,participants:3},grouping:{basis:"synthetic single-actor feasibility probe only",maxIndividuals:1,sameFamilyMix:false}});
        for(const gr of q.table.rows)for(const src of gr.sources.rows){
          const top=src.profile.composition.rows[0],form=top.forms.rows[0];
          const exact=engine.selectRoster(q,{group:gr.from,source:src.from,topology:top.from,composition:form.from,version:form.versions.rows[0].from});
          assert(exact.roster.length===1&&exact.roster[0].count===1,"reachable full exact-profile roster path");seen.add(exact.anchor);
        }
      }
    }
    for(const f of pl.rows)for(const v of f.variants)if(!seen.has(v.ref))pending.push(v.ref);
    assert(!pending.length,"all eligible exact profiles have a full composition witness: "+pending.join(","));
    return {reachable:seen.size,expected:pl.eligibleExactRefs};
  }
  const fullMonster=compositionWitnesses(m),fullHumanoid=compositionWitnesses(h);
  const gob=plan("humanoid",{...context,admissions:[admitted("Goblin|MM")]});
  const gf=gob.rows.find(f=>f.id==="people:goblin");
  const mixed=engine.selectionPlan(gob,gf.from,gf.situations.rows[0].from,{hostile:false,severity:null,party:{vLevel:7,participants:3},grouping:{basis:"synthetic goblin traveling group",maxIndividuals:3,sameFamilyMix:false,pairings:[{anchorRef:"Goblin|MM",supportRef:"Worg|MM",maxCount:2,basis:"synthetic established goblin-worg cooperation"}]}});
  const gobSource=mixed.table.rows[0].sources.rows[0],top=gobSource.profile.composition.rows.find(x=>x.id==="mixed");
  assert(top.forms.rows.some(r=>r.versions.rows.some(v=>v.roster.some(u=>u.ref==="Goblin|MM")&&v.roster.some(u=>u.ref==="Worg|MM"))),"grounded mixed-species composition is reachable");
  const unguided=engine.selectionPlan(gob,gf.from,gf.situations.rows[0].from,{hostile:false,severity:null,party:{vLevel:7,participants:3},grouping:{basis:"synthetic goblin only",maxIndividuals:3,sameFamilyMix:false}});
  assert(!unguided.table.rows[0].sources.rows[0].profile.composition.rows.some(t=>t.id==="mixed"),"no ungrounded cross-species mixing");
  const archer=profiles.find(v=>v.ref==="Archer|VGM");
  const duplicate=engine.plan([...profiles,{...archer,ref:"Archer|SYNTHETIC-REPRINT"}],context,"humanoid");
  const dr=duplicate.rows.find(f=>f.id===rogue.id);
  const dt=engine.profilePlan(duplicate,dr.from,dr.situations.rows[0].from).table;
  const rt=engine.profilePlan(h,rogue.from,rogue.situations.rows[0].from).table;
  assert(dr.weight===rogue.weight&&duplicate.sides===h.sides&&dt.sides===rt.sides,"additional reprint does not inflate family or variant-group odds");
  const night=audit(plan("monster",{...context,light:"night"}));
  const water=audit(plan("monster",{...context,water:"freshwater",habitats:["grassland","forest","swamp","underwater"],facts:[...context.facts,"water_access","reviewed_aquatic_ecology"]}));
  const cold=audit(plan("monster",{...context,climate:"cold",habitats:["arctic","mountain","hill"]}));
  for(const cat of ["environment","social","discovery"]){const p=plan(cat);assert(p.audit.length===3809,"all profiles accounted even non-creature category");engine.verifyRanges(p);}
  assert(engine.category(53)==="humanoid"&&engine.category(42)==="monster"&&engine.severity(21,true)==="manageable","existing category/severity unchanged");
  assert(engine.travelPlan({risk:"ordinary",period:"day",encounterDays:0,consecutive:0,plannedDays:2,eventToday:false}).trigger===15,"existing travel risk");
  assert(engine.travelPlan({risk:"ordinary",period:"day",encounterDays:1,consecutive:0,plannedDays:2,eventToday:false}).blocked==="leg_or_rolling_cap","existing encounter cap");

  // D390 regression: exact real route facts, no invented crossing/watchpost.
  const trail={...context,region:"synthetic-upland-trailhead-D390",habitats:["hill","forest"],facts:["settled","trade","wilderness","open_flight"],recentFamilies:[],recentThemes:[],recentSituations:[]};
  const fresh=plan("humanoid",trail),company=fresh.rows.find(x=>x.id==="role:independent_armed_company");
  assert(company.situations.rows.length>=10,"trailhead independent company has ten or more genuinely distinct eligible situations");
  const payment=company.situations.rows.find(x=>x.theme==="contract_payment_dispute");
  assert(payment?.weight===1&&payment.weight/company.situations.sides<=0.1,"contract dispute no more than 10 percent of this trailhead family");
  assert(!company.situations.rows.some(x=>x.requires.includes("crossing")||x.requires.includes("watchpost")),"new situations respect actual location gates");
  assert(company.situations.rows.some(x=>x.hostility==="hostile"&&x.theme==="raid_theft")&&company.situations.rows.some(x=>x.hostility==="hostile"&&x.theme==="targeted_person"),"distinct genuine hostile motives, no pacification quota");
  const diverse=plan("humanoid",{...trail,recentSituations:["violent confrontation after a broken independent contract"]});
  const dc=diverse.rows.find(x=>x.id===company.id);
  assert(!dc.situations.rows.some(x=>x.theme==="contract_payment_dispute"),"recent contract theme excluded BEFORE draw");
  assert(dc.situations.rows.length>=9,"ample alternatives after thematic suppression");
  audit(diverse);
  const multi=plan("humanoid",{...trail,recentThemes:["contract_payment_dispute","raid_theft","coercion_captivity"]});
  assert(!multi.rows.find(x=>x.id===company.id).situations.rows.some(x=>["contract_payment_dispute","raid_theft","coercion_captivity"].includes(x.theme)),"multiple recent themes excluded when alternatives exist");
  audit(multi);
  const constrained=plan("humanoid",{...trail,recentThemes:[...new Set(fresh.rows.flatMap(x=>x.situations.rows.map(s=>s.theme)))]});
  assert(constrained.sides>0&&constrained.eligibleExactRefs===fresh.eligibleExactRefs,"all-recent constrained candidate fallback preserves reachable profiles");
  audit(constrained);

  return {situationVariety:{trailheadCompanySituations:company.situations.rows.length,contractWeight:payment.weight,totalWeight:company.situations.sides,afterRecentContract:dc.situations.rows.length,allRecentFallbackReachable:constrained.eligibleExactRefs},assertions,monster:{families:m.eligibleFamilies,weightedDie:m.sides,...ma,fullCompositionWitness:fullMonster},humanoid:{families:h.eligibleFamilies,weightedDie:h.sides,...ha,rogueExactProfiles:rogue.variants.length,fullCompositionWitness:fullHumanoid},night,water,cold,mixedShapes:[...shapes].sort(),hostileSeriousEligible:hs.table.rows.flatMap(g=>g.sources.rows).length,explicitOrcAdmission:o.variants.map(v=>v.ref),auditCounts:{monster:m.auditCounts,humanoid:h.auditCounts},limitations:"Deterministic metadata/selection tests only; not campaign RNG, a regional census, complete exact statblock resolution, or proof of every possible context."};
}