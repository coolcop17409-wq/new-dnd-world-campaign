// Pure 2014 feature decisions. This module records choices and source references;
// it never applies an infusion, spends a resource, rolls dice, or writes a save.
const list=value=>Array.isArray(value)?value:[];
const slug=value=>String(value||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const types=row=>list(row?.featureTypes||row?.featureType);
const canonical=row=>slug(row?.name);
const isStyle=row=>types(row).some(t=>t.startsWith('FS:'));
const isInvocation=row=>types(row).includes('EI');
const levelCount=(progression,level)=>Number(Array.isArray(progression)?progression[level-1]:Object.entries(progression||{}).filter(([n])=>Number(n)<=level).sort((a,b)=>Number(b[0])-Number(a[0]))[0]?.[1])||0;

export function restrictedCasterSpellIssues({classId,subclassId,level,cantrips=[],known=[],catalog}) {
 const trickster=subclassId==='rogue-arcane-trickster-phb',knight=subclassId==='fighter-eldritch-knight-phb';
 if(!trickster&&!knight)return [];
 const issues=[],allowed=new Set(trickster?['e','i','enchantment','illusion']:['a','v','abjuration','evocation']);
 const free=level>=20?4:level>=14?3:level>=8?2:level>=3?1:0;
 const rows=list(known).map(id=>catalog.spells.find(s=>s.id===id)).filter(Boolean);
 const offSchool=rows.filter(s=>!allowed.has(String(s.school).toLowerCase()));
 if(offSchool.length>free)issues.push({path:`spells.${classId}.known`,code:'SPELL_SCHOOL',message:`${trickster?'Arcane Trickster':'Eldritch Knight'}: at class level ${level}, choose at most ${free} spell${free===1?'':'s'} outside ${trickster?'enchantment and illusion':'abjuration and evocation'}.`});
 // The catalogue grants Mage Hand separately. The table counts the remaining
 // cantrips, so selecting it again would lose one of the player's choices.
 if(trickster&&list(cantrips).some(id=>slug(catalog.spells.find(s=>s.id===id)?.name)==='mage-hand'))issues.push({path:`spells.${classId}.cantrips`,code:'FIXED_CANTRIP',message:'Mage Hand is already granted by Arcane Trickster; choose your other wizard cantrips.'});
 return issues;
}

export function classChoiceRequirements({classes=[],choices={},catalog,spells={},feats=[],species=null,skills=[],languages=[]}) {
 const groups=[],issues=[],selected=[],selectedSpells=[],usedGroupIds=[],excludedFeatures=[],grantedLanguages=[],grantedExpertise=[],grantedSkills=[],companionDefinitions=[],resources=[],extraSpellsToReplace=[];
 const all=list(catalog.optionalFeatures),byId=new Map(all.map(row=>[row.id,row]));
 const classLevels=Object.fromEntries(classes.map(c=>[c.id,c.level]));
 const totalLevel=classes.reduce((n,c)=>n+c.level,0);
 const profBonus=2+Math.floor((Math.max(1,totalLevel)-1)/4);
 const addResource=(id,name,max,recovery,extra={})=>resources.push({id,name,max,current:max,recovery,automation:'reference',...extra});
 const issue=(id,code,message)=>issues.push({path:`choices.${id}`,code,message});
 const definitions=[];
 const addProgress=(owner,c,scope)=>list(owner?.optionProgression||owner?.optionalfeatureProgression).forEach(progress=>{
  const count=levelCount(progress.progression||progress.countByLevel,c.level);
  if(count>0)definitions.push({id:`${scope}:${owner.id}:${slug(progress.name)}`,label:`${owner.name}: ${progress.name}`,classId:c.id,classLevel:c.level,subclassId:scope==='subclass'?owner.id:undefined,count,types:list(progress.featureTypes||progress.featureType),required:progress.required});
 });
 for(const c of classes){addProgress(c,c,'class');if(c.subclass)addProgress(c.subclass,c,'subclass');}
 for(const definition of list(catalog.classChoices)){
  const c=classes.find(row=>row.id===definition.classId&&(!definition.subclassId||row.subclass?.id===definition.subclassId));
  if(!c)continue;
  // Land, divine affinity and genie kind already have a single source-defined
  // spell-set decision. Asking twice would allow contradictory identities.
  const spellSets=list(c.subclass?.additionalSpells),optionNames=list(definition.optionIds).map(id=>byId.get(id)?.name);
  if(spellSets.length>1&&optionNames.length===spellSets.length&&optionNames.every(name=>spellSets.some(set=>set.name===name)))continue;
  const count=levelCount(definition.progression,c.level);
  if(count>0)definitions.push({...definition,label:`${c.subclass?.name||c.name}: ${definition.name}`,classLevel:c.level,count});
 }
 for(const feat of feats){
  const key=slug(feat.name),common={id:`feat:${feat.id}:options`,label:feat.name,classId:null,classLevel:totalLevel,featId:feat.id};
  if(key==='fighting-initiate')definitions.push({...common,count:1,types:['FS:F']});
  if(key==='metamagic-adept')definitions.push({...common,count:2,types:['MM']});
  if(key==='martial-adept')definitions.push({...common,count:2,types:['MV:B']});
  if(key==='eldritch-adept')definitions.push({...common,count:1,types:['EI'],eldritchAdept:true});
 }
 const poolFor=definition=>all.filter(row=>definition.optionIds?definition.optionIds.includes(row.id):types(row).some(t=>definition.types?.includes(t)));
 const rawPicks=definition=>list(choices[definition.id]).filter(id=>typeof id==='string');
 // Only records from their actual decision pool can satisfy a prerequisite.
 const selectedCandidates=definitions.flatMap(d=>rawPicks(d).map(id=>poolFor(d).find(row=>row.id===id)).filter(Boolean));
 const pacts=new Set(selectedCandidates.filter(row=>types(row).includes('PB')).map(row=>slug(row.name).replace('pact-of-the-','')));
 const selectedSpellRecords=classes.flatMap(c=>['cantrips','known','prepared','spellbook'].flatMap(kind=>list(spells?.[c.id]?.[kind]).map(id=>catalog.spells.find(s=>s.id===id)).filter(Boolean)));
 const resolveSpell=ref=>{const [name,source]=String(ref).split('#')[0].split('|');return catalog.spells.find(s=>slug(s.name)===slug(name)&&(!source||slug(s.source)===slug(source)))||catalog.spells.find(s=>slug(s.name)===slug(name));};
 // A granted cantrip is known even when it is not in the ordinary class count.
 // The caller independently validates these source-scoped choice groups.
 for(const d of definitions)for(const feature of selectedCandidates.filter(f=>rawPicks(d).includes(f.id)))if(['pact-of-the-tome-phb','blessed-warrior-tce','druidic-warrior-tce'].includes(feature.id))for(const id of list(choices[`${d.id}:${feature.id}:spells`])){const spell=catalog.spells.find(s=>s.id===id);if(spell)selectedSpellRecords.push(spell);}
 function grantedKnowledge(row,prefix,earnedLevel){
  let defs=list(row?.additionalSpells);
  if(defs.length>1){const selectedSet=list(choices[`${prefix}.spell-set`])[0],index=Number(String(selectedSet||'').replace('option-',''))-1;defs=defs[index]?[defs[index]]:[];}
  function visit(node,usage=false){
   if(Array.isArray(node)){node.forEach(x=>visit(x,usage));return;}
   if(typeof node==='string'){const spell=resolveSpell(node);if(spell)selectedSpellRecords.push(spell);return;}
   if(!node||typeof node!=='object'||node.choose||node.all)return;
   for(const [key,value]of Object.entries(node))if((!/^\d+$/.test(key)||usage||Number(key)<=earnedLevel)&&!/^s\d+$/.test(key))visit(value,usage||['daily','rest','resource'].includes(key));
  }
  for(const def of defs)for(const mode of ['known','prepared','innate'])if(def[mode])visit(def[mode]);
  for(const [key,ids]of Object.entries(choices))if(key.startsWith(prefix+'.spells.')&&!key.includes('.expanded.'))for(const id of list(ids)){const spell=catalog.spells.find(s=>s.id===id);if(spell)selectedSpellRecords.push(spell);}
 }
 for(const feat of feats)grantedKnowledge(feat,`feat.${feat.id}`,totalLevel);
 if(species)grantedKnowledge(species,'species',totalLevel);
 for(const c of classes){grantedKnowledge(c,`class.${c.id}`,c.level);grantedKnowledge(c.subclass,`subclass.${c.subclass?.id}`,c.level);for(const [key,ids]of Object.entries(choices))if(key.startsWith(`subclass:${c.subclass?.id}:replace:`))for(const id of list(ids)){const spell=catalog.spells.find(s=>s.id===id);if(spell)selectedSpellRecords.push(spell);}}
 const spellKnown=(value)=>{
  const name=String(value).split('|')[0].split('#')[0].toLowerCase();
  if(name==='hex/curse')return selectedSpellRecords.some(s=>['hex','bestow-curse'].includes(slug(s.name)))||classes.some(c=>c.id==='warlock'&&/hexblade/i.test(c.subclass?.name||''))||selectedCandidates.some(o=>o.id==='sign-of-ill-omen-phb'&&(classLevels.warlock||0)>=5);
  return selectedSpellRecords.some(s=>slug(s.name)===slug(name)&&(!String(value).endsWith('#c')||s.level===0));
 };
 function prerequisite(option,definition){
  if(option.unresolvedPrerequisites)return {ok:false,reason:'Source-specific prerequisite has no verified rule definition.'};
  const rules=list(option.prerequisites);
  if(definition.eldritchAdept&&rules.length&&!classLevels.warlock)return {ok:false,reason:'An invocation with any prerequisite requires Warlock levels for Eldritch Adept.'};
  if(!rules.length)return {ok:true};
  const results=rules.map(rule=>{
   let ok=true,reason='';
   for(const [key,value] of Object.entries(rule||{})){
    if(key==='level'){
     const min=typeof value==='number'?value:value?.level;
     const classId=slug(value?.class?.name),actual=classId?classLevels[classId]||0:totalLevel;
     if(!Number.isInteger(min)||actual<min){ok=false;reason=`Requires ${value?.class?.name||'character'} level ${min}.`;}
     if(value?.subclass?.name){const c=classes.find(c=>c.id===classId);if(!slug(c?.subclass?.name).includes(slug(value.subclass.name))){ok=false;reason='Requires the named subclass.';}}
    }else if(key==='pact'){
     if(!pacts.has(slug(value))){ok=false;reason=`Requires Pact of the ${value}.`;}
    }else if(key==='spell'){
     if(!list(value).some(spellKnown)){ok=false;reason='Requires the named spell or curse feature.';}
    }else if(key==='item'&&types(option).includes('AI')){
     // These are the object requirements when applying an infusion, not a
     // requirement to own that object to learn the formula at creation.
    }else {ok=false;reason='Source-specific prerequisite has no verified rule definition.';}
   }
   return {ok,reason};
  });
  return results.find(r=>r.ok)||results[0]||{ok:false,reason:'Invalid prerequisite.'};
 }
 const chosenNames=new Map();
 function choose(definition,pool,{kind='feature',requiredIds=[],optional=false}={}){
  const eligible=pool.filter(row=>prerequisite(row,definition).ok),picked=rawPicks(definition);
  const ids=new Set(eligible.map(row=>row.id));
  usedGroupIds.push(definition.id);
  groups.push({id:definition.id,label:definition.label,type:kind,count:definition.count,options:eligible.map(row=>({id:row.id,name:row.name,source:row.source,...(row.page?{page:row.page}:{})})),selected:picked,requiredIds,exact:!optional,optional,classId:definition.classId});
  if(optional?picked.length>definition.count:picked.length!==definition.count)issue(definition.id,'CHOICE_COUNT',`${definition.label}: choose ${optional?'up to':'exactly'} ${definition.count}.`);
  if(new Set(picked).size!==picked.length)issue(definition.id,'DUPLICATE_CHOICE',`${definition.label}: choose distinct options.`);
  for(const required of requiredIds)if(!picked.includes(required))issue(definition.id,'REQUIRED_CHOICE',`${definition.label} must include ${byId.get(required)?.name||required}.`);
  const accepted=[];
  for(const id of picked){
   const option=pool.find(row=>row.id===id);
   if(!option){issue(definition.id,'INVALID_CHOICE',`${definition.label}: ${id} is not an available option.`);continue;}
   if(!ids.has(id)){issue(definition.id,'PREREQUISITE',`${option.name}: ${prerequisite(option,definition).reason}`);continue;}
   const identity=canonical(option);
   // Reprints and the Champion's extra style cannot bypass the same-option rule.
   if(kind==='feature'&&chosenNames.has(identity)&&(isStyle(option)||isInvocation(option)||types(option).some(t=>['MM','MV:B','AI'].includes(t))))issue(definition.id,'DUPLICATE_FEATURE',`${option.name} was already selected in ${chosenNames.get(identity)}.`);
   if(kind==='feature')chosenNames.set(identity,definition.label);
   accepted.push(option);
  }
  return accepted;
 }
 const exclude=(classId,featureId)=>{if(!excludedFeatures.some(x=>x.classId===classId&&x.featureId===featureId))excludedFeatures.push({classId,featureId});};
 const ranger=classes.find(c=>c.id==='ranger'),replacementIds=new Set(['favored-foe-tce','deft-explorer-tce','deft-explorer-improvement-tce','primal-awareness-tce','natures-veil-tce','primal-companion-tce']);
 // Tasha's optional additions require an explicit checkbox. An unselected
 // optional feature is excluded, rather than silently granting every variant.
 for(const c of classes){
  const variants=[...list(c.features),...list(c.subclass?.features)].filter(f=>(f.optional===true||f.isClassFeatureVariant===true)&&f.level<=c.level&&!replacementIds.has(f.id));
  const seen=new Set();
  for(const f of variants){if(seen.has(f.id))continue;seen.add(f.id);
   const d={id:`class:${c.id}:optional:${f.id}`,label:`${c.name}: optional ${f.name}`,count:1,classId:c.id,classLevel:c.level};
   if(!choose(d,[f],{optional:true}).length)exclude(c.id,f.id);
   else if(f.id==='blessed-strikes-tce'){
    for(const original of list(c.subclass?.features))if(/^(divine strike|potent spellcasting)/i.test(original.name))exclude(c.id,original.id);
   }else if(f.id==='primal-knowledge-tce'){
    const pool=list(c.skillChoices?.from).filter(id=>!skills.includes(id)).map(id=>catalog.skills.find(s=>s.id===id)||{id,name:id});
    grantedSkills.push(...choose({...d,id:'class:barbarian:primal-knowledge-skills',label:'Primal Knowledge: additional skills',count:c.level>=10?2:1},pool,{kind:'skill'}).map(s=>s.id));
   }
  }
 }
 if(ranger){
  const classId='ranger',classLevel=ranger.level,active={};
  const classFeatures=[...list(ranger.features),...list(ranger.subclass?.features)];
  for(const [key,min,base,alternate]of [['favored-enemy-feature',1,'favored-enemy-phb','favored-foe-tce'],['exploration-feature',1,'natural-explorer-phb','deft-explorer-tce'],['awareness-feature',3,'primeval-awareness-phb','primal-awareness-tce'],['concealment-feature',10,'hide-in-plain-sight-phb','natures-veil-tce']]){
   if(classLevel<min)continue;
   const d={id:`class:ranger:${key}`,label:`Ranger: ${key.replace(/-/g,' ')}`,count:1,classId,classLevel};
   const pool=[base,alternate].map(id=>classFeatures.find(f=>f.id===id)).filter(Boolean),picked=choose(d,pool);
   for(const id of [base,alternate])if(!picked.some(f=>f.id===id))exclude(classId,id);
   for(const f of picked)active[f.id]=true;
  }
  const pick=(id,label,count,featureType,kind='feature')=>{
   const d={id:`class:ranger:${id}`,label,count,classId,classLevel};
   const rows=choose(d,all.filter(f=>types(f).includes(featureType)),{kind});
   selected.push(...rows.map(row=>({...row,classId,grantId:d.id})));return rows;
  };
  if(active['favored-enemy-phb']){
   const previous=new Set(),humanoids=new Set();
   for(const at of [1,6,14].filter(n=>n<=classLevel)){
    const enemy=pick(`favored-enemy-${at}`,`Favored Enemy (level ${at}): creature type`,1,'RANGER:ENEMY')[0];
    if(!enemy)continue;
    if(enemy.name.startsWith('Humanoids')){
     for(const h of pick(`favored-humanoids-${at}`,`Favored Enemy (level ${at}): two humanoid kinds`,2,'RANGER:HUMANOID')){if(humanoids.has(h.id))issue(`class:ranger:favored-humanoids-${at}`,'DUPLICATE_CHOICE','Choose a new humanoid kind.');humanoids.add(h.id);}
    }else{if(previous.has(enemy.id))issue(`class:ranger:favored-enemy-${at}`,'DUPLICATE_CHOICE','Choose a new favored enemy type.');previous.add(enemy.id);}
    const languageRows=[...list(catalog.languages).map(l=>typeof l==='string'?{id:l,name:l}:l),...['Aquan','Auran','Ignan','Terran','Giant Eagle','Giant Elk','Giant Owl','Gnoll','Sahuagin','Thri-kreen','Gith'].map(name=>({id:name,name})),{id:'no-language',name:'No spoken language for these enemies'}].filter(l=>!languages.includes(l.id)&&!grantedLanguages.includes(l.id));
    const d={id:`class:ranger:favored-language-${at}`,label:`Favored Enemy (level ${at}): a language these enemies speak, if any`,count:1,classId,classLevel};
    for(const l of choose(d,languageRows,{kind:'language'}))if(l.id!=='no-language')grantedLanguages.push(l.id);
   }
  }else exclude(classId,'favored-enemy-improvement-phb');
  if(active['natural-explorer-phb'])pick('favored-terrain','Natural Explorer: favored terrain',classLevel>=10?3:classLevel>=6?2:1,'RANGER:TERRAIN');
  else exclude(classId,'natural-explorer-improvement-phb');
  if(!active['favored-enemy-phb']||!active['natural-explorer-phb'])exclude(classId,'favored-enemy-and-natural-explorer-improvements-phb');
  if(!active['deft-explorer-tce'])exclude(classId,'deft-explorer-improvement-tce');
  if(active['deft-explorer-tce']){
   const d={id:'class:ranger:canny-expertise',label:'Deft Explorer: Canny expertise',count:1,classId,classLevel};
   const pool=skills.map(id=>catalog.skills.find(s=>s.id===id)||{id,name:id});
   grantedExpertise.push(...choose(d,pool,{kind:'expertise'}).map(s=>s.id));
   const languageRows=list(catalog.languages).map(l=>typeof l==='string'?{id:l,name:l}:l).filter(l=>!languages.includes(l.id));
   grantedLanguages.push(...choose({...d,id:'class:ranger:canny-languages',label:'Deft Explorer: Canny languages',count:2},languageRows,{kind:'language'}).map(l=>l.id));
   if(classLevel>=10)addResource('rangerTireless','Tireless',profBonus,'long rest',{classId});
  }
  if(active['favored-foe-tce'])addResource('rangerFavoredFoe','Favored Foe',profBonus,'long rest',{classId,dieSize:classLevel>=14?8:classLevel>=6?6:4});
  if(active['natures-veil-tce'])addResource('rangerNaturesVeil',"Nature's Veil",profBonus,'long rest',{classId});
  if(active['primal-awareness-tce'])for(const [at,name]of [[3,'Speak with Animals'],[5,'Beast Sense'],[9,'Speak with Plants'],[13,'Locate Creature'],[17,'Commune with Nature']])if(classLevel>=at){const spell=catalog.spells.find(s=>s.name===name);if(spell)selectedSpells.push({...spell,classId,castingAbility:'wis',grantId:'class:ranger:awareness-feature',grantingFeatureId:'primal-awareness-tce',featureUses:{max:1,recovery:'long rest'}});}
  if(ranger.subclass?.id==='ranger-beast-master-phb'&&classLevel>=3){
   const d={id:'subclass:ranger-beast-master-phb:companion-feature',label:'Beast Master: companion feature',count:1,classId,classLevel};
   const pool=[{id:'rangers-companion-phb',name:"Ranger's Companion",source:'PHB',page:93},{id:'primal-companion-tce',name:'Primal Companion',source:'TCE',page:61}];
   const chosen=choose(d,pool)[0];
   // The PHB catalogue folds this grant into Beast Master. Keep an explicit
   // source card for the chosen feature alongside the beast definition.
   if(chosen?.id==='rangers-companion-phb'&&!classFeatures.some(f=>f.id===chosen.id))
    selected.push({...chosen,level:3,classId,grantId:d.id,referenceOnly:true});
   for(const f of pool)if(f.id!==chosen?.id)exclude(classId,f.id);
   if(chosen){const rows=pick('companion-definition',chosen.id==='primal-companion-tce'?'Primal Companion: form':'Ranger’s Companion: beast definition',1,chosen.id==='primal-companion-tce'?'COMPANION:PRIMAL':'COMPANION:BEAST');for(const row of rows)companionDefinitions.push({id:row.id,name:row.name,source:row.source,page:row.page,...row.companionDefinition,status:'selected-definition',referenceOnly:true});}
  }
 }
 for(const c of classes){
  if(c.subclass?.id==='fighter-battle-master-phb'&&c.level>=3)addResource('battleMasterSuperiorityDice','Battle Master superiority dice',c.level>=15?6:c.level>=7?5:4,'short rest',{classId:c.id,dieSize:c.level>=18?12:c.level>=10?10:8});
  if(c.subclass?.id==='fighter-arcane-archer-xge'&&c.level>=3)addResource('arcaneShots','Arcane Shot',2,'short rest',{classId:c.id});
 }
 for(const feat of feats){
  if(slug(feat.name)==='metamagic-adept')addResource('metamagicAdeptPoints','Metamagic Adept points',2,'long rest',{restriction:'Metamagic only',featId:feat.id});
  if(slug(feat.name)==='martial-adept')addResource('martialAdeptSuperiorityDie','Martial Adept superiority die',1,'short rest',{dieSize:6,featId:feat.id});
 }
 for(const d of definitions){
  let requiredIds=[];
  // Elemental Attunement is fixed at level 3. A replacement becomes possible
  // when another discipline is learned at level 6, 11, or 17.
  if(d.types?.includes('ED')&&d.classLevel<6)requiredIds=['elemental-attunement-phb'];
  for(const option of choose(d,poolFor(d),{requiredIds}))selected.push({...option,classId:d.classId,subclassId:d.subclassId,grantId:d.id,applicationRequirements:types(option).includes('AI')?list(option.prerequisites).flatMap(p=>list(p.item)):undefined});
 }
 const spellBans=new Set(['goodberry','create-food-and-water','create-or-destroy-water','purify-food-and-drink',...list(catalog.policy?.bannedSpellIds)]);
 for(const c of classes.filter(c=>['sorcerer-aberrant-mind-tce','sorcerer-clockwork-soul-tce'].includes(c.subclass?.id))){
  const aberrant=c.subclass.id==='sorcerer-aberrant-mind-tce',schools=new Set(aberrant?['D','E']:['A','T']),originals=[];
  for(const definition of list(c.subclass.additionalSpells))for(const [at,refs]of Object.entries(definition.known||{}))if(Number(at)<=c.level)for(const ref of list(refs)){const spell=resolveSpell(ref);if(spell)originals.push({spell,at:Number(at)});}
  const replacements=[];
  for(const {spell:original,at}of originals){
   const earliest=Math.max(2,at);if(c.level<earliest)continue;
   const d={id:`subclass:${c.subclass.id}:replace:${original.id}`,label:`${c.subclass.name}: replace ${original.name} (optional; same spell level)`,count:1,classId:c.id,classLevel:c.level};
   const pool=catalog.spells.filter(s=>s.level===original.level&&schools.has(s.school)&&list(s.classes).some(id=>['sorcerer','warlock','wizard'].includes(id))&&s.id!==original.id&&!spellBans.has(s.runtimeId||slug(s.name)));
   const picked=choose(d,pool,{kind:'spell',optional:true})[0];
   if(picked){const replacement={classId:c.id,originalSpellId:original.id,replacementSpellId:picked.id,grantId:`subclass.${c.subclass.id}`,earliestLevel:earliest};replacements.push(replacement);extraSpellsToReplace.push(replacement);}
  }
  // There is one replacement opportunity per gained sorcerer level. Validate
  // that the selected final list has a possible history, without inventing one.
  for(const earliest of new Set(replacements.map(r=>r.earliestLevel)))if(replacements.filter(r=>r.earliestLevel>=earliest).length>c.level-earliest+1)issue(`subclass:${c.subclass.id}:replacements`,'SPELL_REPLACEMENT_COUNT',`${c.subclass.name}: these replacements require more than one change per gained sorcerer level.`);
  const finalNames=originals.map(({spell})=>canonical(catalog.spells.find(s=>s.id===(replacements.find(r=>r.originalSpellId===spell.id)?.replacementSpellId||spell.id))));
  if(new Set(finalNames).size!==finalNames.length)issue(`subclass:${c.subclass.id}:replacements`,'DUPLICATE_SPELL',`${c.subclass.name}: each additional spell must be distinct.`);
 }
 function spellChoice(feature,count,filter,ability,{ritualOnly=false}={}){
  const definition={id:`${feature.grantId}:${feature.id}:spells`,label:`${feature.name}: ${ritualOnly?'rituals':'cantrips'}`,classId:feature.classId,classLevel:classLevels[feature.classId]||totalLevel,count};
  const options=list(catalog.spells).filter(s=>filter(s)&&!spellBans.has(s.runtimeId||slug(s.name)));
  const chosen=choose(definition,options,{kind:'spell'});
  if(new Set(chosen.map(canonical)).size!==chosen.length)issue(definition.id,'DUPLICATE_SPELL',`${feature.name}: choose different spells; reprints are the same spell.`);
  for(const spell of chosen)selectedSpells.push({...spell,classId:feature.classId,castingAbility:ability,grantId:definition.id,ritualOnly});
 }
 // Follow-up decisions are separate from a class's ordinary known/prepared
 // count. The caller receives explicit spell grants rather than free slots.
 for(const feature of [...selected]){
  if(feature.id==='pact-of-the-tome-phb')spellChoice(feature,3,s=>s.level===0,'cha');
  if(feature.id==='blessed-warrior-tce')spellChoice(feature,2,s=>s.level===0&&list(s.classes).includes('cleric'),'cha');
  if(feature.id==='druidic-warrior-tce')spellChoice(feature,2,s=>s.level===0&&list(s.classes).includes('druid'),'wis');
  if(feature.id==='book-of-ancient-secrets-phb')spellChoice(feature,2,s=>s.level===1&&s.ritual,'cha',{ritualOnly:true});
  if(feature.id==='superior-technique-tce'){
   const d={id:`${feature.grantId}:${feature.id}:maneuver`,label:'Superior Technique: maneuver',count:1,classId:feature.classId,classLevel:classLevels[feature.classId]||totalLevel};
   for(const option of choose(d,all.filter(o=>types(o).includes('MV:B'))))selected.push({...option,classId:d.classId,grantId:d.id});
   addResource('superiorTechniqueDie','Superior Technique superiority die',1,'short rest',{dieSize:6,classId:feature.classId});
  }
  if(types(feature).includes('RN'))addResource(`rune-${feature.id}`,feature.name,(classLevels.fighter||0)>=15?2:1,'short rest',{classId:feature.classId});
  // Fixed spells from an invocation or discipline are recorded with their
  // feature's use conditions. A Ki cost is never converted into free casts.
  for(const definition of list(feature.additionalSpells)){
   const ability=definition.ability||((feature.classId==='monk')?'wis':'cha');
   function fixed(node,meta={}){
    if(Array.isArray(node)){node.forEach(value=>fixed(value,meta));return;}
    if(typeof node==='string'){
     const [name,source]=node.split('#')[0].split('|');
     const spell=catalog.spells.find(s=>slug(s.name)===slug(name)&&(!source||s.source===source))||catalog.spells.find(s=>slug(s.name)===slug(name));
     if(!spell||spellBans.has(spell.runtimeId||slug(spell.name)))return;
     selectedSpells.push({...spell,classId:feature.classId,castingAbility:ability,grantId:feature.grantId,grantingFeatureId:feature.id,...meta,...(feature.id==='pact-of-the-chain-phb'?{ritualOnly:false,ritualAllowed:true}:{})});return;
    }
    if(!node||typeof node!=='object'||node.choose||node.all)return;
    for(const [key,value]of Object.entries(node)){
     if(key==='ritual')fixed(value,{...meta,atWill:false,ritualOnly:true});
     else if(key==='will'||key==='_')fixed(value,meta);
     else if(key==='daily'||key==='rest')for(const [uses,entries]of Object.entries(value))fixed(entries,{...meta,atWill:false,featureUses:{max:Number.parseInt(uses,10),recovery:key==='rest'?'short rest':'long rest'}});
     else if(key==='resource')for(const [cost,entries]of Object.entries(value))fixed(entries,{...meta,atWill:false,featureResource:{name:definition.resourceName||'Source feature resource',cost:Number.parseInt(cost,10)}});
     else if(/^\d+$/.test(key)&&Number(key)<=(classLevels[feature.classId]||totalLevel))fixed(value,meta);
    }
   }
   for(const mode of ['known','prepared','innate'])if(definition[mode])fixed(definition[mode],{atWill:mode==='innate'});
  }
 }
 return {groups,issues,selected,selectedSpells,usedGroupIds,excludedFeatures,grantedLanguages,grantedExpertise,grantedSkills,companionDefinitions,resources,extraSpellsToReplace};
}
