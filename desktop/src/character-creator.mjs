import { createHash } from 'node:crypto';
import { markTraining } from './training-options.mjs';
import { customBackgroundRequirements } from './character-custom-background.mjs';
import { characterHitPoints } from './character-hit-points.mjs';
import { speciesSupplementRequirements } from './character-species-choices.mjs';
import { speciesResourceCounters, speciesFeatureLevel } from './character-species-resources.mjs';
import { classSupplementRequirements } from './character-supplements.mjs';
import { classChoiceRequirements, restrictedCasterSpellIssues } from './character-class-choices.mjs';

// Creation is a pure, privileged compilation of explicit initialization choices.
// It neither rolls dice nor reads/writes a campaign, provider, or legacy writer.
export const ABILITIES = ['str','dex','con','int','wis','cha'];
export const SKILLS = [
 ['acrobatics','Acrobatics','dex'],['animal-handling','Animal Handling','wis'],['arcana','Arcana','int'],['athletics','Athletics','str'],['deception','Deception','cha'],['history','History','int'],['insight','Insight','wis'],['intimidation','Intimidation','cha'],['investigation','Investigation','int'],['medicine','Medicine','wis'],['nature','Nature','int'],['perception','Perception','wis'],['performance','Performance','cha'],['persuasion','Persuasion','cha'],['religion','Religion','int'],['sleight-of-hand','Sleight of Hand','dex'],['stealth','Stealth','dex'],['survival','Survival','wis']
].map(([id,name,ability])=>({id,name,ability}));
export const SLOTS=[[],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const KNOWN={bard:[4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22],sorcerer:[2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15],warlock:[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15],ranger:[0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11],third:[0,0,3,4,4,4,5,6,6,7,8,8,9,10,10,11,11,11,12,13]};
const WEALTH={artificer:[5,10],barbarian:[2,10],bard:[5,10],cleric:[5,10],druid:[2,10],fighter:[5,10],monk:[5,1],paladin:[5,10],ranger:[5,10],rogue:[4,10],sorcerer:[3,10],warlock:[4,10],wizard:[4,10]};
const MULTI={artificer:[{int:13}],barbarian:[{str:13}],bard:[{cha:13}],cleric:[{wis:13}],druid:[{wis:13}],fighter:[{str:13},{dex:13}],monk:[{dex:13,wis:13}],paladin:[{str:13,cha:13}],ranger:[{dex:13,wis:13}],rogue:[{dex:13}],sorcerer:[{cha:13}],warlock:[{cha:13}],wizard:[{int:13}]};
const MULTI_PROFS={artificer:['light armor','medium armor','shields','thieves-tools','tinkers-tools'],barbarian:['shields','simple weapons','martial weapons'],bard:['light armor'],cleric:['light armor','medium armor','shields'],druid:['light armor','medium armor','shields'],fighter:['light armor','medium armor','shields','simple weapons','martial weapons'],monk:['simple weapons','shortsword'],paladin:['light armor','medium armor','shields','simple weapons','martial weapons'],ranger:['light armor','medium armor','shields','simple weapons','martial weapons'],rogue:['light armor','thieves-tools'],sorcerer:[],warlock:['light armor','simple weapons'],wizard:[]};
const AUTOMATED_SPELLS=new Set(['magic-missile','fire-bolt','shield','mage-armor','misty-step','light','mage-hand']);
const ALLOWED_KEYS=new Set(['name','speciesId','backgroundId','classes','classOrder','abilityMethod','abilities','manualRolls','choices','asi','skills','expertise','languages','tools','equipment','equipmentMethod','startingGoldRolls','spells','details','size','customOrigin','hpMethod','hpRolls']);
const clone=v=>structuredClone(v);
const clean=v=>JSON.parse(JSON.stringify(v));
const number=(v,min=0,max=1000)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const slug=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const mod=n=>Math.floor((n-10)/2);
const title=s=>String(s||'').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const array=v=>Array.isArray(v)?v:[];
const source=row=>[row?.source,row?.page!=null?`p. ${row.page}`:null].filter(Boolean).join(', ');
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function safeJSON(value,depth=0){
 if(depth>20)throw new Error('Creation choices are too deeply nested.');
 if(value===null||['string','boolean'].includes(typeof value))return;
 if(typeof value==='number'){if(!Number.isFinite(value))throw new Error('Choices must use finite numbers.');return;}
 if(!value||typeof value!=='object')throw new Error('Choices must be plain JSON.');
 if(!Array.isArray(value)&&![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error('Choices must be plain JSON objects.');
 for(const [k,v]of Object.entries(value)){if(['__proto__','prototype','constructor'].includes(k))throw new Error('Unsafe creation property.');safeJSON(v,depth+1);}
}
function entryRequirement(id){
 return (MULTI[id]||[]).map(option=>Object.entries(option)
   .map(([ability,min])=>ability.toUpperCase()+' '+min).join(' and ')).join(' or ');
}

export function multiclassIssues(classes,abilities,entering,level){
 const issues=[];
 for(const candidate of classes){
  const rules=MULTI[candidate.id]||[];
  if(rules.some(option=>Object.entries(option).every(([ability,min])=>
    Number.isInteger(abilities?.[ability])&&abilities[ability]>=min)))continue;
  const scores=[...new Set(rules.flatMap(option=>Object.keys(option)))].map(ability=>
    ability.toUpperCase()+' '+(abilities?.[ability]??'unknown')).join(', ');
  issues.push({path:'classes.'+candidate.id,code:'MULTICLASS_PREREQUISITE',
    message:candidate.name+' requires '+entryRequirement(candidate.id)+' before taking '+entering.name+
      ' at character level '+level+'. Your scores at entry are '+scores+'.'});
 }
 return issues;
}

export function characterCatalog(catalog){
 if(!catalog||catalog.schemaVersion!==1||catalog.edition!=='2014')throw Object.assign(new Error('A verified 2014 character catalogue is required.'),{code:'CATALOG_INVALID'});
 for(const key of ['classes','species','subclasses','backgrounds','feats','spells','equipment'])if(!Array.isArray(catalog[key])||new Set(catalog[key].map(x=>x.id)).size!==catalog[key].length)throw Object.assign(new Error(`Invalid catalogue ${key}.`),{code:'CATALOG_INVALID'});
 return catalog;
}
function classCasting(cls,sub){const override=sub?.spellcasting;return override?{...cls.spellcasting,...override}:cls.spellcasting||{progression:'none',mode:'none'};}
function casterLevel(level,progression,multi=false){
 if(progression==='full')return level;
 if(progression==='half')return level<2?0:(multi?Math.floor(level/2):Math.ceil(level/2));
 if(progression==='artificer')return Math.ceil(level/2);
 if(progression==='third')return level<3?0:(multi?Math.floor(level/3):Math.ceil(level/3));
 return 0;
}
function isFlightSpecies(row){
 return !row||row.eligible===false||row.flightGranted===true||row.changeling===true||/\bchangeling\b/i.test([row.name,row.baseName,row.id].join(' '))||Number(row.speeds?.fly||row.speed?.fly||row.flySpeed)>0||array(row.traits).some(t=>t.grantsFlight===true||t.flightGranted===true||Number(t.flySpeed)>0);
}
function prereqResult(prerequisites,ctx){
 if(!array(prerequisites).length)return {ok:true};
 const answers=prerequisites.map(rule=>{
  if(!rule||typeof rule!=='object')return {ok:false,unknown:true};
  let unknown=false,ok=true;
  for(const [key,value]of Object.entries(rule)){
   if(key==='ability'){
    const choices=Array.isArray(value)?value:[value];ok&&=choices.some(group=>Object.entries(group).every(([a,n])=>ABILITIES.includes(a)&&ctx.abilities[a]>=n));
   }else if(key==='level'){
    const min=typeof value==='object'?value.level:value;ok&&=number(min,1,20)&&ctx.level>=min;
    if(value?.class?.name)ok&&=(ctx.classLevels[slug(value.class.name)]||0)>=min;
   }else if(key==='race'||key==='species'){
    const options=array(value);ok&&=options.some(r=>{
     const name=slug(typeof r==='string'?r:r.name),base=slug(ctx.species.baseName||ctx.species.name),full=slug(ctx.species.name),id=ctx.species.id;
     let family=base;if(base.startsWith('dragonborn'))family='dragonborn';if(['astral-elf','eladrin','sea-elf','shadar-kai'].includes(base))family='elf';if(base==='deep-gnome')family='gnome';
     const size=ctx.size||ctx.species.size?.[0];const matches=name==='small-race'?['S','Small'].includes(size):name===family||name===full;
     const subrace=slug(r.subrace);return matches&&(!subrace||[id,full].some(n=>slug(n).includes(subrace))||family==='gnome'&&subrace==='deep'&&base==='deep-gnome');
    });
   }else if(key==='spellcasting')ok&&=Boolean(ctx.canCast);
   else if(key==='spellcasting2020'||key==='spellcastingFeature')ok&&=Boolean(ctx.hasSpellcastingFeature);
   else if(key==='proficiency'){
    const options=array(value);ok&&=options.some(p=>Object.entries(p).every(([kind,name])=>ctx.proficiencies.some(x=>slug(x).includes(slug(name)))||kind==='skill'&&ctx.skills.has(slug(name))||kind==='weapon'&&array(ctx.equipment).some(w=>w.weaponCategory===name&&ctx.proficiencies.some(p=>slug(p)===slug(w.name)))));
   }else if(key==='feat')ok&&=array(value).some(ref=>{const [name,_src,qualifier]=String(ref).split('|');const branch=qualifier?.match(/\(([^)]+)\)/)?.[1];return ctx.feats.some(f=>(f.id===ref||slug(f.name)===slug(name))&&(!branch||[f.selectedVariant&&`${f.selectedVariant} strike`,f.selectedSpellSetName].some(v=>slug(v)===slug(branch))));});
   else if(key==='class')ok&&=array(value).some(c=>ctx.classLevels[slug(typeof c==='string'?c:c.name)]>=(c.level||1));
   else if(key==='background')ok&&=array(value).some(b=>[ctx.background?.name,ctx.customBackgroundFeatureName].some(name=>slug(name)===slug(typeof b==='string'?b:b.name)));
   else if(key==='campaign'){/* Owner enables official setting-book options for new creation; no prior history is invented. */}
   else if(key==='other'||key==='otherSummary'||key==='unknown'||key==='unresolved')unknown=true;
   else unknown=true;
  }
  return {ok:ok&&!unknown,unknown};
 });
 return {ok:answers.some(a=>a.ok),unknown:answers.some(a=>a.unknown)&&!answers.some(a=>a.ok)};
}
function resource(id,name,max,recovery,extra={}){return {id,name,max,current:max,recovery,...extra};}
function featureCard(row,level,extra={}){return {id:row.id,name:row.name,description:row.description||`Refer to ${source(row)} for this feature's complete rules.`,source:source(row),level:row.level||level,automation:row.referenceOnly===false?'automated':'reference',supported:false,...extra};}
function normalizeIdList(value){return array(value).filter(x=>typeof x==='string');}

// The optional starting sheet comes only from a verified campaign import.
// It is never a creation choice. Earlier levels are already earned.
export function previewCharacter(input,catalog,startingSheet=null){
 characterCatalog(catalog);
 const issues=[],warnings=[],requirements={groups:[],classes:[],asi:[]};
 const issue=(path,code,message)=>issues.push({path,code,message});
 const warn=(code,message)=>{if(!warnings.some(w=>w.code===code&&w.message===message))warnings.push({code,message});};
 try{safeJSON(input);if(JSON.stringify(input).length>150000)throw new Error('Character choices are too large.');}catch(e){return {character:null,issues:[{path:'choices',code:'INVALID_CHOICES',message:e.message}],warnings,choices:{},requirements};}
 const choices=clone(input||{});
 for(const k of Object.keys(choices))if(!ALLOWED_KEYS.has(k))issue(k,'UNKNOWN_FIELD',`Unknown character choice: ${k}. Submit choices, not a calculated character.`);
 const choiceMap=choices.choices&&typeof choices.choices==='object'&&!Array.isArray(choices.choices)?choices.choices:{};
 const usedGroups=new Set(),allSkills=(catalog.skills?.length?catalog.skills:SKILLS),skillIds=allSkills.map(s=>s.id),languageIds=array(catalog.languages).map(x=>typeof x==='string'?x:x.id),toolIds=array(catalog.tools).map(x=>typeof x==='string'?x:x.id);
 function group(id,label,type,count,from,{optional=false,allowDuplicates=false,selected,exact=true,weights,allOptions}={}){
  const optionNames=new Map(array(from).filter(x=>x&&typeof x==='object').map(x=>[x.id,x.name]));
  from=Array.from(new Set(array(from).map(x=>typeof x==='string'?x:x.id)));
  count=Number.isSafeInteger(count)?count:1;
  const names=type==='skill'||type==='expertise'?new Map(allSkills.map(s=>[s.id,s.name])):new Map([...(catalog.feats||[]),...(catalog.optionalFeatures||[]),...(catalog.equipment||[]),...(catalog.spells||[])].map(x=>[x.id,x.name]));
  const picked=normalizeIdList(choiceMap[id]??selected);
  usedGroups.add(id);
  requirements.groups.push({id,label,type,count,options:from.map(v=>({id:v,name:optionNames.get(v)||names.get(v)||title(v)})),optional,exact,...(weights?{weights}:{}),selected:picked});
  if(allOptions){
   const excluded=allOptions.map(o=>typeof o==='string'?{id:o,name:names.get(o)||title(o)}:o).filter(o=>!from.includes(o.id));
   if(excluded.length)requirements.groups.at(-1).unavailable=excluded;
  }
  if((exact&&picked.length!==count&&!(optional&&!picked.length))||(!exact&&picked.length>count))issue(`choices.${id}`,'CHOICE_COUNT',`${label}: choose ${exact?'exactly':'up to'} ${count}.`);
  if(!allowDuplicates&&new Set(picked).size!==picked.length)issue(`choices.${id}`,'DUPLICATE_CHOICE',`${label}: choose distinct options.`);
  for(const v of picked)if(!from.includes(v))issue(`choices.${id}`,'INVALID_CHOICE',`${label}: ${v} is not eligible.`);
  return picked.filter(v=>from.includes(v));
 }
 let species=catalog.species.find(s=>s.id===choices.speciesId);let background=catalog.backgrounds.find(s=>s.id===choices.backgroundId);
 if(startingSheet)species={id:startingSheet.speciesId,name:startingSheet.ancestry||''};
 if(!species)issue('speciesId','SPECIES_REQUIRED','Choose a species option.');
 else if(isFlightSpecies(species))issue('speciesId','SPECIES_BANNED','Changelings and species options granting flight are excluded.');
 if(!background&&!startingSheet)issue('backgroundId','BACKGROUND_REQUIRED','Choose a background.');
 background=customBackgroundRequirements({background,catalog,group,equipmentMethod:choices.equipmentMethod||'package'});
 if(typeof choices.name!=='string'||!choices.name.trim()||choices.name.length>80)issue('name','NAME_REQUIRED','Enter a character name of 1–80 characters.');
 const classes=[];
 for(const [i,row] of array(choices.classes).entries()){
  const definition=catalog.classes.find(c=>c.id===row.classId),subclass=catalog.subclasses.find(s=>s.id===row.subclassId);
  if(!definition){issue(`classes.${i}.classId`,'CLASS_REQUIRED','Choose a listed class.');continue;}
  if(classes.some(c=>c.id===definition.id)){issue(`classes.${i}`,'DUPLICATE_CLASS','Combine levels of the same class in one class row.');continue;}
  if(!number(row.level,1,20)){issue(`classes.${i}.level`,'CLASS_LEVEL','Each class needs 1–20 levels.');continue;}
  if(row.level>=definition.subclassLevel&&(!subclass||subclass.classId!==definition.id))issue(`classes.${i}.subclassId`,'SUBCLASS_REQUIRED',`Choose a ${definition.name} subclass at class level ${definition.subclassLevel}.`);
  if(row.subclassId&&(!subclass||subclass.classId!==definition.id||row.level<definition.subclassLevel))issue(`classes.${i}.subclassId`,'SUBCLASS_INVALID','This subclass does not belong to the class or is not available yet.');
  classes.push({...definition,level:row.level,subclass:subclass?.classId===definition.id?subclass:null});
 }
 if(!classes.length)issue('classes','CLASS_REQUIRED','Choose at least one class.');
 const level=classes.reduce((n,c)=>n+c.level,0),classLevels=Object.fromEntries(classes.map(c=>[c.id,c.level]));
 if(level>20)issue('classes','TOTAL_LEVEL','Total character level cannot exceed 20.');
 let order=array(choices.classOrder);
 if(!order.length)order=classes.flatMap(c=>Array(c.level).fill(c.id));
 if(order.length!==level||order.some(id=>!classLevels[id])||classes.some(c=>order.filter(id=>id===c.id).length!==c.level))issue('classOrder','CLASS_ORDER','Class advancement order must contain exactly the selected class levels.');
 if(classes.length&&order[0]!==classes[0].id)issue('classOrder','STARTING_CLASS','The first class in the order must match the starting class.');
 const abilities=startingSheet?clone(startingSheet.abilities):Object.fromEntries(ABILITIES.map(a=>[a,number(choices.abilities?.[a],3,18)?choices.abilities[a]:10]));
 if(!startingSheet)for(const a of ABILITIES)if(!number(choices.abilities?.[a],3,18))issue(`abilities.${a}`,'ABILITY_SCORE','Enter a base score from 3 to 18 before species/feat increases.');
 if(choices.abilityMethod==='standard-array'){
  if(Object.values(choices.abilities||{}).sort((a,b)=>a-b).join(',')!=='8,10,12,13,14,15')issue('abilities','STANDARD_ARRAY','Assign 15, 14, 13, 12, 10 and 8 once each.');
 }else if(choices.abilityMethod==='point-buy'){
  const costs={8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9};
  const spent=ABILITIES.reduce((n,a)=>n+(costs[choices.abilities?.[a]]??100),0);requirements.pointBuy={budget:27,spent};
  if(spent>27||ABILITIES.some(a=>!Object.hasOwn(costs,choices.abilities?.[a])))issue('abilities','POINT_BUY','2014 point buy uses 27 points with base scores from 8 to 15.');
 }else if(choices.abilityMethod==='manual'){
  if(choices.manualRolls!==undefined){
   const rolls=array(choices.manualRolls);if(rolls.length!==6||rolls.some(r=>!Array.isArray(r)||r.length!==4||r.some(v=>!number(v,1,6))))issue('manualRolls','ROLL_RECEIPT','Enter six actual 4d6 rolls, each with four faces from 1 to 6.');
   else{const values=rolls.map(r=>[...r].sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0)).sort((a,b)=>a-b);if(values.join(',')!==Object.values(choices.abilities).sort((a,b)=>a-b).join(','))issue('manualRolls','ROLL_MISMATCH','Assigned scores must match your reported 4d6-drop-lowest rolls.');}
  }
  warn('PLAYER_REPORTED_SCORES','Ability scores are player-reported initialization values; the application has not executed or verified those dice.');
 }else issue('abilityMethod','ABILITY_METHOD','Choose standard array, point buy, or player-reported scores.');
 const proficiencies=[],skills=new Set(),expertise=new Set(),languages=new Set(),tools=new Set(),features=[],feats=[];
 const addProfs=(list)=>array(list).forEach(x=>{if(typeof x==='string'&&!proficiencies.includes(x))proficiencies.push(x);});
 function bonuses(parts,prefix,label){
  let alternatives=array(parts);
  if(alternatives.length>1){const ids=alternatives.map((b,i)=>`option-${i+1}`);const picked=group(`${prefix}.ability-set`,`${label}: ability increase pattern`,'feature',1,ids);const req=requirements.groups.at(-1);req.options=alternatives.map((b,i)=>({id:ids[i],name:ABILITIES.filter(a=>b[a]).map(a=>`${a.toUpperCase()} +${b[a]}`).concat(b.choose?.weighted?b.choose.weighted.weights.map(n=>`+${n} choice`):b.choose?[`${b.choose.count||1} choice(s) +${b.choose.amount||1}`]:[]).join(', ')}));alternatives=picked.length?[alternatives[ids.indexOf(picked[0])]]:[];}
  for(const [i,bonus]of alternatives.entries()){
   for(const a of ABILITIES)if(number(bonus?.[a],0,4))abilities[a]+=bonus[a];
   if(bonus?.choose){const b=bonus.choose,w=b.weighted;
    if(w){const selected=group(`${prefix}.ability.${i}`,`${label}: ability increases`,'ability',array(w.weights).length,w.from,{weights:w.weights});selected.forEach((a,j)=>abilities[a]+=Number(w.weights[j])||0);}
    else{const selected=group(`${prefix}.ability.${i}`,`${label}: ability increases`,'ability',b.count??1,b.from||ABILITIES);selected.forEach(a=>abilities[a]+=b.amount??1);}
   }
  }
 }
 function grants(row,prefix){
  if(!row)return;
  addProfs(row.armorProficiencies);addProfs(row.weaponProficiencies);addProfs(row.toolProficiencies);
  array(row.toolProficiencies).forEach(s=>tools.add(s));
  for(const id of array(row.skills)){
   if(skills.has(id)){group(`${prefix}.replacement.${id}`,`${row.name}: replacement for duplicate ${title(id)}`,'skill',1,skillIds.filter(s=>!skills.has(s)),{allOptions:skillIds}).forEach(s=>skills.add(s));}
   else skills.add(id);
  }
  array(row.skillChoices).forEach((g,i)=>group(`${prefix}.skill.${i}`,g.label||`${row.name}: skills`,'skill',g.count,g.from||skillIds).forEach(s=>{if(skills.has(s))issue(`choices.${prefix}.skill.${i}`,'DUPLICATE_PROFICIENCY',`Already proficient in ${title(s)}; choose another skill.`);skills.add(s);}));
  array(row.languages).forEach(l=>languages.add(l));
  if(row.languageChoices)group(`${prefix}.language`,`${row.name}: languages`,'language',row.languageChoices,languageIds.filter(l=>!languages.has(l)),{allOptions:languageIds}).forEach(l=>languages.add(l));
  array(row.weaponChoices).forEach((g,i)=>group(`${prefix}.weapon.${i}`,`${row.name}: weapon proficiencies`,'feature',g.count,g.from).forEach(w=>addProfs([w])));
  if(row.toolAndLanguageChoices){const g=row.toolAndLanguageChoices,pool=[...array(g.tools).map(t=>({id:`tool:${t}`,name:`Tool: ${title(t)}`})),...array(g.languages).map(l=>({id:`language:${l}`,name:`Language: ${l}`}))];for(const picked of group(`${prefix}.tool-language`,`${row.name}: tools and languages`,'feature',g.count,pool)){const [kind,...name]=picked.split(':');if(kind==='tool')tools.add(name.join(':'));else languages.add(name.join(':'));}}
  array(row.toolChoices).forEach((g,i)=>group(`${prefix}.tool.${i}`,g.label||`${row.name}: tools`,'tool',g.count,g.from||toolIds).forEach(t=>tools.add(t)));
 }
 if(choices.customOrigin!==undefined&&typeof choices.customOrigin!=='boolean')issue('customOrigin','ORIGIN_OPTION','Custom origin must be an explicit true or false choice.');
 if(choices.customOrigin&&species){
  if(/custom lineage/i.test(species.name))issue('customOrigin','ORIGIN_OPTION','Custom Lineage already defines its own origin choices.');
  else{
   species=clone(species);
   species.abilityBonuses=species.abilityBonuses.map(b=>{const fixed=ABILITIES.filter(a=>b[a]).map(a=>b[a]);return fixed.length?{choose:{weighted:{from:ABILITIES,weights:fixed}}}:b;});
   const replacement={skills:[],armorProficiencies:[],weaponProficiencies:[],toolProficiencies:[],languages:[]};
   const weaponPool=catalog.equipment.filter(i=>i.weaponCategory&&!i.campaignRestricted&&!i.magic&&!i.selectableGroup);
   const options=(kind,original)=>{
    if(kind==='skills')return skillIds.map(s=>({id:`skill:${s}`,name:title(s)}));
    if(kind==='languages')return languageIds.map(l=>({id:`language:${l}`,name:l}));
    const simpleOnly=kind==='toolProficiencies'||kind==='weaponProficiencies'&&weaponPool.find(i=>slug(i.name)===slug(original))?.weaponCategory==='simple';
    const weapons=weaponPool.filter(i=>!simpleOnly||i.weaponCategory==='simple').map(i=>({id:`weapon:${i.name}`,name:i.name}));
    const tools=toolIds.map(t=>({id:`tool:${t}`,name:title(t)}));
    return [{id:`keep:${original}`,name:`Keep ${title(original)}`},...weapons,...tools];
   };
   for(const kind of Object.keys(replacement))for(const [i,original]of array(species[kind]).entries()){
    const picked=group(`origin.${kind}.${i}`,`Custom origin: ${title(original)}`,'feature',1,options(kind,original));
    for(const choice of picked){const [type,...parts]=choice.split(':'),id=parts.join(':');if(type==='keep')replacement[kind].push(id);else if(type==='skill')replacement.skills.push(id);else if(type==='language')replacement.languages.push(id);else if(type==='tool')replacement.toolProficiencies.push(id);else replacement.weaponProficiencies.push(id);}
   }
   for(const kind of Object.keys(replacement))species[kind]=replacement[kind];
   warn('CUSTOM_ORIGIN','Tasha’s custom origin is explicitly selected: ability increases, languages, and granted proficiencies use your selected replacements. Other species traits remain those of the selected species.');
  }
 }
 if(species){bonuses(species.abilityBonuses,'species',species.name);grants(species,'species');features.push(...array(species.traits).filter(f=>speciesFeatureLevel(f)<=level).map(f=>featureCard(f,level,{level:speciesFeatureLevel(f),origin:{kind:'species',speciesId:species.id,featureId:f.id}})));}
 if(background){grants(background,'background');features.push(...array(background.features).map(f=>featureCard(f,level)));}
 const first=classes[0];
 if(startingSheet){
  for(const skill of startingSheet.skills)skills.add(skill);
  for(const language of startingSheet.languages)languages.add(language);
  for(const tool of startingSheet.tools)tools.add(tool);
  for(const skill of startingSheet.otherExpertise)expertise.add(skill);
  addProfs(startingSheet.proficiencies);
 }
 if(first){
  addProfs(first.armorProficiencies);addProfs(first.weaponProficiencies);addProfs(first.toolProficiencies);array(first.toolProficiencies).forEach(x=>tools.add(x));
  if(!startingSheet){
   const g=first.skillChoices||{count:0,from:skillIds};group(`class.${first.id}.skills`,`${first.name}: class skills`,'skill',g.count,g.from,{selected:choices.skills}).forEach(s=>{if(skills.has(s))issue(`choices.class.${first.id}.skills`,'DUPLICATE_PROFICIENCY',`${title(s)} is already granted by another choice.`);skills.add(s);});
   array(first.toolChoices).forEach((g,i)=>group(`class.${first.id}.tool.${i}`,g.label||`${first.name}: tools`,'tool',g.count,g.from||toolIds).forEach(t=>tools.add(t)));
  }
 }
 const baseProficiencies=[...proficiencies];
 for(const c of classes.slice(1)){
  addProfs(MULTI_PROFS[c.id]||[]);for(const t of MULTI_PROFS[c.id]||[])if(/tools$/.test(t))tools.add(t);
  if(startingSheet?.classLevels[c.id])continue;
  if(['bard','ranger','rogue'].includes(c.id))group(`class.${c.id}.multiclass-skill`,`${c.name}: multiclass skill`,'skill',1,(c.id==='bard'?skillIds:c.skillChoices?.from)||skillIds).forEach(s=>{if(skills.has(s))issue(`choices.class.${c.id}.multiclass-skill`,'DUPLICATE_PROFICIENCY','Choose a new skill.');skills.add(s);});
  if(c.id==='bard'){
   group('class.bard.multiclass-tool','Bard: musical instrument','tool',1,toolIds.filter(t=>/instrument|lute|flute|drum|horn|lyre|viol|dulcimer|pan/.test(t))).forEach(t=>{
    if(tools.has(t))issue('choices.class.bard.multiclass-tool','DUPLICATE_PROFICIENCY',title(t)+' is already proficient.');
    tools.add(t);
   });
  }
 }
 const savingThrows=new Set(startingSheet?.saves??array(first?.saves));
 const speciesSupplements=speciesSupplementRequirements({species,level,classes,abilities,catalog,group,issue,skills,tools,languages,features,proficiencies});features.push(...speciesSupplements.features);
 const supplements=classSupplementRequirements({classes,catalog,group,issue,skills,tools,languages,expertise,savingThrows,proficiencies,spells:choices.spells});features.push(...supplements.features);
 const canCast=classes.some(c=>casterLevel(c.level,classCasting(c,c.subclass).progression)>0||classCasting(c,c.subclass).progression==='pact');
 const prereqCtx=()=>({abilities,level,classLevels,species:species||{},background:background||{},customBackgroundFeatureName:catalog.backgrounds.find(b=>b.id===background?.customFeatureBackgroundId)?.name,campaign:catalog.policy?.campaign||'Orsaven',proficiencies,skills,feats,canCast,equipment:catalog.equipment});
 function takeFeat(id,prefix,atLevel=level){
  const feat=catalog.feats.find(f=>f.id===id);
  if(!feat){issue(prefix,'FEAT_REQUIRED','Choose a listed feat.');return;}
  if(feats.some(f=>f.id===feat.id)&&feat.repeatable!==true&&feat.id!=='elemental-adept-phb'){issue(prefix,'FEAT_DUPLICATE','This feat cannot be selected more than once.');return;}
  const earnedClasses={};for(const id of order.slice(0,atLevel))earnedClasses[id]=(earnedClasses[id]||0)+1;
  const earnedCasting=classes.some(c=>earnedClasses[c.id]&&(casterLevel(earnedClasses[c.id],classCasting(c,c.subclass).progression)>0||classCasting(c,c.subclass).progression==='pact'));
  const speciesCasting=array(species?.additionalSpells).some(d=>['known','innate'].some(k=>Object.keys(d[k]||{}).some(l=>l==='_'||/^\d+$/.test(l)&&Number(l)<=atLevel)));
  const earnedProfs=[...baseProficiencies,...classes.filter(c=>c.id!==first?.id&&earnedClasses[c.id]).flatMap(c=>MULTI_PROFS[c.id]||[]),...feats.flatMap(f=>[...array(f.armorProficiencies),...array(f.weaponProficiencies)])];
  const earnedClassRows=classes.filter(c=>earnedClasses[c.id]).map(c=>({...c,level:earnedClasses[c.id],subclass:earnedClasses[c.id]>=c.subclassLevel?c.subclass:null}));
  const earnedGroup=(id,_label,_type,_count,from)=>normalizeIdList(choiceMap[id]).filter(p=>array(from).some(o=>(typeof o==='string'?o:o.id)===p));
  classSupplementRequirements({classes:earnedClassRows,catalog,group:earnedGroup,issue:()=>{},skills:new Set(),tools:new Set(),languages:new Set(),expertise:new Set(),savingThrows:new Set(),proficiencies:earnedProfs});
  speciesSupplementRequirements({species,level:atLevel,classes:earnedClassRows,abilities,catalog,group:earnedGroup,skills:new Set(),tools:new Set(),languages:new Set(),proficiencies:earnedProfs});
  const result=feat.id==='aberrant-dragonmark-erlw'?{ok:!(/mark of|dragonmark/i.test(species?.name||''))}:feat.unresolvedPrerequisites?{ok:false,unknown:true}:prereqResult(feat.prerequisites,{...prereqCtx(),level:atLevel,classLevels:earnedClasses,size:choices.size||Object.entries(species?.sizeByLevel||{}).filter(([at])=>Number(at)<=atLevel).sort((a,b)=>Number(b[0])-Number(a[0]))[0]?.[1]||species?.size?.[0],canCast:earnedCasting||speciesCasting,hasSpellcastingFeature:earnedCasting,proficiencies:earnedProfs});
  if(!result.ok)issue(prefix,result.unknown?'PREREQUISITE_UNRESOLVED':'PREREQUISITE',result.unknown?`${feat.name} has a source-specific prerequisite this compiler cannot verify; select a supported option or supply a validated rules pack.`:`The prerequisites for ${feat.name} are not met.`);
  const selectedFeat={...feat};
  const featureBackground=catalog.backgrounds.find(b=>b.id===background?.customFeatureBackgroundId)||background;
  if(prefix.startsWith('background.')&&feat.id==='magic-initiate-phb'&&featureBackground?.id==='astral-drifter-aag')selectedFeat.additionalSpells=array(feat.additionalSpells).filter(d=>d.name==='Cleric Spells');
  if(prefix.startsWith('background.')&&feat.id==='strixhaven-initiate-scc'){const college=['Lorehold','Prismari','Quandrix','Silverquill','Witherbloom'].find(n=>featureBackground?.name?.includes(n));if(college)selectedFeat.additionalSpells=array(feat.additionalSpells).filter(d=>d.name.startsWith(college));}
  const spellSet=choiceMap[`feat.${feat.id}.spell-set`]?.[0];selectedFeat.selectedSpellSetName=array(selectedFeat.additionalSpells)[Number(String(spellSet||'option-1').split('-')[1])-1]?.name;
  if(feat.id==='scion-of-the-outer-planes-sato')selectedFeat.selectedResistance={'Chaotic Outer Plane':'poison','Evil Outer Plane':'necrotic','Good Outer Plane':'radiant','Lawful Outer Plane':'force','The Outlands':'psychic'}[selectedFeat.selectedSpellSetName];
  if(feat.id==='planar-wanderer-sato')selectedFeat.selectedResistance=group(`${prefix}.adaptation`,`${feat.name}: current planar adaptation`,'feature',1,['acid','cold','fire'])[0];
  if(feat.id==='elemental-adept-phb'){
   const existing=feats.filter(f=>f.id===feat.id).map(f=>f.damageType);
   const damageType=group(`${prefix}.damage-type`,`${feat.name}: damage type`,'feature',1,['acid','cold','fire','lightning','thunder'].filter(t=>!existing.includes(t)))[0];selectedFeat.damageType=damageType;
   if(damageType)features.push({...featureCard(feat,atLevel),id:`${feat.id}-${damageType}`,name:`Elemental Adept: ${title(damageType)}`,selectedDamageType:damageType});
  }
  if(feat.id==='strike-of-the-giants-bgg'){
   const variant=group(`${prefix}.giant-strike`,`${feat.name}: strike`,'feature',1,['cloud','fire','frost','hill','stone','storm'])[0];selectedFeat.selectedVariant=variant;
   if(variant)features.push({...featureCard(feat,atLevel),id:`${feat.id}-${variant}`,name:`Strike of the Giants: ${title(variant)}`,selectedVariant:variant});
  }
  if(feat.id==='skilled-phb'){const allOptions=[...skillIds.map(s=>({id:'skill:'+s,name:title(s)})),...toolIds.map(t=>({id:'tool:'+t,name:title(t)}))];const pool=[...skillIds.filter(s=>!skills.has(s)).map(s=>({id:`skill:${s}`,name:title(s)})),...toolIds.filter(t=>!tools.has(t)).map(t=>({id:`tool:${t}`,name:title(t)}))];for(const selected of group(`${prefix}.skills-tools`,`${feat.name}: three skills or tools`,'feature',3,pool,{allOptions})){const [kind,...parts]=selected.split(':');if(kind==='skill')skills.add(parts.join(':'));else tools.add(parts.join(':'));}}
  feats.push(selectedFeat);bonuses(feat.abilityBonuses,prefix,feat.name);selectedFeat.abilityIncreaseChoice=requirements.groups.filter(g=>g.id.startsWith(prefix+'.ability.')&&g.type==='ability').flatMap(g=>g.selected)[0];grants(feat,prefix);features.push(featureCard(feat,atLevel),...array(feat.features).map(f=>featureCard(f,atLevel)));
  if(/^resilient\b/i.test(feat.name)){const selected=requirements.groups.filter(g=>g.id.startsWith(prefix+'.ability.')).flatMap(g=>g.selected);for(const a of selected)savingThrows.add(a);}
 }
 // Species/background feats are explicit choices, not inferred authorization.
 for(const [row,prefix]of [[species,'species'],[background,'background']])if(row){
  for(const id of array(row.grantedFeats))takeFeat(id,`${prefix}.granted-feat.${id}`,1);
  let featRules=array(row.featRules);if(featRules.length>1){const picked=group(`${prefix}.feat-set`,`${row.name}: feat choice`,'feature',1,featRules.map((r,i)=>({id:`option-${i+1}`,name:Object.keys(r).map(k=>title(k.split('|')[0])).join(' + ')})));featRules=picked.length?[featRules[Number(picked[0].split('-')[1])-1]]:[];}
  for(const [ri,rule]of featRules.entries()){
   for(const [ref,value]of Object.entries(rule)){if(value===true){const [name,src]=ref.split('|');const f=catalog.feats.find(f=>slug(f.name)===slug(name)&&(!src||slug(f.source)===slug(src)));if(f)takeFeat(f.id,`${prefix}.feat-rule.${ri}`,1);else issue(prefix,'FEAT_DATA',`The granted feat ${name} has no validated definition.`);}else if(ref==='any'&&number(value,1,5))group(`${prefix}.feat-rule.${ri}`,`${row.name}: feat`,'feat',value,catalog.feats.map(f=>f.id)).forEach((id,i)=>takeFeat(id,`${prefix}.feat-rule.${ri}.${i}`,1));else issue(prefix,'FEAT_RULE_UNRESOLVED',`${row.name} has a conditional feat grant that requires a supported rules definition.`);}
  }
  const count=row.grantedFeatCount||0;
  if(count)group(`${prefix}.feat`,`${row.name}: feat`,'feat',count,catalog.feats.map(f=>f.id)).forEach((id,i)=>takeFeat(id,`${prefix}.feat.${i}`,1));
 }
 const abilityTimeline=[{atLevel:1,abilities:{...abilities}}];
 const milestoneLevels=new Map(),running={};let characterLevel=0;
 for(const id of order){characterLevel++;running[id]=(running[id]||0)+1;const c=classes.find(x=>x.id===id);if(c?.asiLevels?.includes(running[id]))milestoneLevels.set(`${id}:${running[id]}`,characterLevel);}
 const asiRows=array(choices.asi);
 for(const c of classes)for(const l of array(c.asiLevels).filter(l=>l<=c.level)){
  if(l<=startingSheet?.classLevels[c.id])continue;
  requirements.asi.push({classId:c.id,className:c.name,level:l,characterLevel:milestoneLevels.get(`${c.id}:${l}`)||level});
 }
 requirements.asi.sort((a,b)=>a.characterLevel-b.characterLevel);
 for(const milestone of requirements.asi){
  const rows=asiRows.filter(a=>a.classId===milestone.classId&&a.level===milestone.level),prefix=`asi.${milestone.classId}.${milestone.level}`;
  if(rows.length!==1){issue(prefix,'ASI_REQUIRED',`Choose one ability increase or feat for ${milestone.className} level ${milestone.level}.`);continue;}
  const row=rows[0];if(row.kind==='feat')takeFeat(row.featId,prefix,milestone.characterLevel);
  else if(row.kind==='ability'){
   const increments=row.increases||{},sum=Object.values(increments).reduce((n,v)=>n+(typeof v==='number'?v:100),0);
   if(sum!==2||Object.entries(increments).some(([a,v])=>!ABILITIES.includes(a)||!number(v,0,2)))issue(prefix,'ASI_ALLOCATION','Allocate exactly two ability-score points, at most two in one score.');
   else for(const [a,v]of Object.entries(increments)){if(abilities[a]+v>20)issue(prefix,'ABILITY_CAP','An ability improvement cannot raise a score above 20.');else abilities[a]+=v;}
  }else issue(prefix,'ASI_KIND','Choose an ability increase or feat.');
  abilityTimeline.push({atLevel:milestone.characterLevel,abilities:{...abilities}});
 }
 for(const [i,row]of asiRows.entries())if(!requirements.asi.some(a=>a.classId===row.classId&&a.level===row.level))issue(`asi.${i}`,'UNAVAILABLE_ASI','This class level does not grant an ability improvement.');
 requirements.multiclass=Object.fromEntries(classes.map(c=>[c.id,entryRequirement(c.id)]));
 if(classes.length>1){
  const entered=new Map();
  for(const [index,id]of order.entries()){
   const candidate=classes.find(c=>c.id===id);
   if(!candidate||entered.has(id))continue;
   entered.set(id,candidate);
   if(entered.size===1||index<startingSheet?.level)continue;
   const earned=abilityTimeline.filter(t=>t.atLevel<index+1).at(-1)?.abilities||abilityTimeline[0].abilities;
   for(const err of multiclassIssues(entered.values(),earned,candidate,index+1))issue(err.path,err.code,err.message);
  }
 }
 for(const a of ABILITIES)if(abilities[a]>20)issue(`abilities.${a}`,'ABILITY_CAP','Ordinary creation choices cannot raise an ability above 20.');
 if(classLevels.barbarian===20){abilities.str=Math.min(24,abilities.str+4);abilities.con=Math.min(24,abilities.con+4);}
 for(const c of classes){
  features.push(...array(c.features).filter(f=>(f.level||1)<=c.level).map(f=>featureCard(f,c.level,{classId:c.id})),...array(c.subclass?.features).filter(f=>(f.level||1)<=c.level).map(f=>featureCard(f,c.level,{classId:c.id,subclassId:c.subclass.id})));
 }
 const classChoiceResult=classChoiceRequirements({classes,choices:choiceMap,catalog,spells:choices.spells,feats,skills:[...skills],languages:[...languages],species});
 requirements.groups.push(...classChoiceResult.groups);issues.push(...classChoiceResult.issues);for(const id of classChoiceResult.usedGroupIds)usedGroups.add(id);
 for(const id of classChoiceResult.grantedLanguages||[])languages.add(id);for(const id of classChoiceResult.grantedExpertise||[])expertise.add(id);
 const excludedFeatures=classChoiceResult.excludedFeatures||[];for(let i=features.length-1;i>=0;i--)if(excludedFeatures.some(f=>f.classId===features[i].classId&&f.featureId===features[i].id))features.splice(i,1);
 for(const id of classChoiceResult.grantedSkills||[])skills.add(id);
 const selectedOptional=classChoiceResult.selected;
 for(const option of selectedOptional)features.push(featureCard(option,classLevels[option.classId]||level,{classId:option.classId}));
 // Expertise is chosen only among actual proficiencies; no free doubling.
 for(const c of classes){const count=c.id==='rogue'?(c.level>=6?4:2):c.id==='bard'?(c.level>=10?4:c.level>=3?2:0):0;if(count)group(`class.${c.id}.expertise`,`${c.name}: expertise`,'expertise',count,[...skills,...(c.id==='rogue'?[...tools].filter(t=>slug(t).replace('thieves-s','thieves')==='thieves-tools'):[])],{selected:classes.length===1?choices.expertise:undefined}).forEach(x=>{
  if(expertise.has(x))issue('choices.class.'+c.id+'.expertise','DUPLICATE_EXPERTISE',title(x)+' already has expertise. Choose another proficiency.');
  expertise.add(x);
 });}
 for(const feat of feats){if(/skill expert|prodigy/i.test(feat.name))group(`feat.${feat.id}.expertise`,`${feat.name}: expertise`,'expertise',1,[...skills].filter(s=>!expertise.has(s)),{allOptions:[...skills]}).forEach(s=>expertise.add(s));}
 const profBonus=2+Math.floor((Math.max(1,level)-1)/4),hasFeat=n=>feats.some(f=>slug(f.name)===slug(n)),hasOption=n=>selectedOptional.some(f=>slug(f.name)===slug(n));
 const resources=[...supplements.resources,...array(classChoiceResult.resources),...speciesResourceCounters({species,level,proficiencyBonus:profBonus,catalog}),...speciesSupplements.resources.map(r=>({...r,...(r.id==='simicAcidSpit'?{max:Math.max(1,mod(abilities.con)),current:Math.max(1,mod(abilities.con)),saveDC:8+mod(abilities.con)+profBonus}:{}),origin:{kind:'species',speciesId:species.id,source:source(species)}}))],spells=[],spellRequirements=[];
 let totalCasterLevel=0;
 const spellBans=new Set(['goodberry','create-food-and-water','create-or-destroy-water','purify-food-and-drink',...array(catalog.policy?.bannedSpellIds)]);
 const extraSpells=[...supplements.extraSpellGrants,...array(classChoiceResult.selectedSpells).map(sp=>({spell:sp,ability:sp.castingAbility,classId:sp.classId,mode:'known',grantId:sp.grantId,ritualOnly:sp.ritualOnly,atWill:sp.atWill,ritualAllowed:sp.ritualAllowed,featureResource:sp.featureResource,featureUses:sp.featureUses,grantingFeatureId:sp.grantingFeatureId}))];
 const bannedSpell=sp=>sp.eligible===false||spellBans.has(sp.id)||spellBans.has(sp.runtimeId||slug(sp.name));
 const resolveSpell=ref=>{const [name,src]=String(ref).split('#')[0].split('|');return catalog.spells.find(s=>slug(s.name)===slug(name)&&(!src||slug(s.source)===slug(src)))||catalog.spells.find(s=>slug(s.name)===slug(name));};
 const schoolNames={a:'abjuration',c:'conjuration',d:'divination',e:'enchantment',v:'evocation',i:'illusion',n:'necromancy',t:'transmutation'};
 function spellFilter(query){
  const tests=String(query).split('|').map(part=>part.split('='));
  return catalog.spells.filter(sp=>!bannedSpell(sp)&&tests.every(([key,val])=>{
   const values=String(val||'').toLowerCase().split(';');
   if(key==='level')return values.includes(String(sp.level));
   if(key==='class')return array(sp.classes).some(c=>values.includes(c.toLowerCase()));
   if(key==='source'){
    const source=String(sp.source||'').toLowerCase(),included=values.filter(v=>!v.startsWith('!'));
    return !!source&&!values.includes('!'+source)&&(!included.length||included.includes(source));
   }
   if(key==='school')return values.some(v=>slug(sp.school)===v||slug(sp.school)===schoolNames[v]);
   if(key==='components & miscellaneous')return !values.includes('ritual')||sp.ritual;
   if(key==='spell attack')return array(sp.spellAttack||sp.mechanics?.spellAttack).some(a=>values.includes(String(a).toLowerCase()));
   return false;
  }));
 }
 function additional(row,prefix,ownerClass=null){
  if(row?.id==='rune-shaper-bgg'){
   const ability=group(`${prefix}.spell-ability`,`${row.name}: spellcasting ability`,'ability',1,['int','wis','cha'])[0]||'int';
   const runes=[['cloud','fog cloud'],['death','inflict wounds'],['dragon','chromatic orb'],['enemy','disguise self'],['fire','burning hands'],['friend','speak with animals'],['frost','armor of agathys'],['hill','goodberry'],['journey','longstrider'],['king','command'],['mountain','entangle'],['stone','sanctuary'],['storm','thunderwave']];
   const pool=runes.map(([id,name])=>({id,name:`${title(id)}: ${title(name)}`,spell:resolveSpell(name)})).filter(r=>r.spell&&!bannedSpell(r.spell));
   const picked=group(`${prefix}.runes`,`${row.name}: known runes`,'feature',Math.floor(profBonus/2),pool);
   const comprehension=resolveSpell('comprehend languages');if(comprehension)extraSpells.push({spell:comprehension,ability,classId:prefix,mode:'innate',grantId:prefix,uses:1,recovery:'long rest'});
   for(const id of picked){const rune=pool.find(r=>r.id===id);extraSpells.push({spell:rune.spell,ability,classId:prefix,mode:'innate',grantId:prefix,uses:1,recovery:'long rest',requiresInscribedRune:id});}
   features.push({...featureCard(row,level),id:`${row.id}-selected-runes`,name:'Rune Shaper: selected runes',selectedRunes:picked,castingAbility:ability});return;
  }
  let defs=array(row?.additionalSpells);if(!defs.length)return;
  if(defs.length>1){
   // A source list can have no attack cantrips under the selected rules.
   // Preserve original IDs so a previously saved choice still resolves to the same list.
   const ids=defs.map((d,i)=>({id:`option-${i+1}`,name:d.name||`Spell option ${i+1}`}))
    .filter((_,i)=>row.id!=='spell-sniper-phb'||array(defs[i].known?._).every(choice=>
     typeof choice.choose!=='string'||spellFilter(choice.choose).length>=(choice.count||1)));
   const pick=group(`${prefix}.spell-set`,`${row.name}: spell option`,'feature',1,ids);
   defs=pick.length?[defs[Number(pick[0].slice(7))-1]]:[];
  }
  for(const [di,def]of defs.entries()){
   let ability=def.ability||classCasting(ownerClass||{},ownerClass?.subclass).ability||'cha';
   if(typeof ability==='object')ability=group(`${prefix}.spell-ability`,`${row.name}: spellcasting ability`,'ability',1,ability.choose||ABILITIES)[0]||'int';
   if(ability==='inherit')ability=row.abilityIncreaseChoice||requirements.groups.filter(g=>g.id.startsWith(prefix)&&g.type==='ability').flatMap(g=>g.selected)[0]||'int';
   function visit(node,path,mode,meta={}){
    if(Array.isArray(node)){node.forEach((entry,i)=>visit(entry,`${path}.${i}`,mode,meta));return;}
    if(typeof node==='string'){const sp=resolveSpell(node);if(!sp){issue(path,'SPELL_GRANT_DATA',`${row.name}: granted spell ${node} is absent from the catalogue.`);return;}if(bannedSpell(sp)){warn('WORLD_SPELL_EXCLUSION',`${row.name}: ${sp.name} is excluded by the selected world rules.`);return;}extraSpells.push({spell:sp,ability,classId:ownerClass?.id||prefix,mode,grantId:prefix,...meta});return;}
    if(!node||typeof node!=='object')return;
    if(node.choose){const pool=typeof node.choose==='string'?spellFilter(node.choose):array(node.choose.from).map(resolveSpell).filter(s=>s&&!bannedSpell(s));const count=node.count||node.choose.count||1;for(const id of group(path,`${row.name}: ${mode==='expanded'?'additional spell list':'spell'} choice`,'feature',count,pool.map(s=>({id:s.id,name:`${s.name} (level ${s.level})`}))))extraSpells.push({spell:pool.find(s=>s.id===id),ability,classId:ownerClass?.id||prefix,mode,grantId:prefix,...meta});return;}
    if(node.all){for(const sp of spellFilter(node.all))extraSpells.push({spell:sp,ability,classId:ownerClass?.id||prefix,mode,grantId:prefix,...meta});return;}
    for(const [key,value]of Object.entries(node)){
     if(/^\d+$/.test(key)&&!meta.recovery&&!meta.resourceCostPending){if(Number(key)>(ownerClass?.level||level))continue;visit(value,`${path}.${key}`,mode,meta);}
     else if(/^s\d+$/.test(key)){const cp=classCasting(ownerClass||{},ownerClass?.subclass).progression;const max=cp==='pact'?Math.min(5,Math.ceil((ownerClass?.level||level)/2)):(SLOTS[casterLevel(ownerClass?.level||level,cp)]||[]).length;if(Number(key.slice(1))<=max)visit(value,`${path}.${key}`,mode,meta);}
     else if(key==='resource')visit(value,`${path}.${key}`,mode,{...meta,resourceCostPending:true});
     else if(meta.resourceCostPending&&/^\d+$/.test(key))visit(value,`${path}.${key}`,mode,{...meta,resourceCost:Number(key),resourceCostPending:false});
     else if(['daily','rest'].includes(key))visit(value,`${path}.${key}`,mode,{...meta,recovery:key==='rest'?'short rest':'long rest'});
     else if(meta.recovery&&/^\d+e?$/.test(key))visit(value,`${path}.${key}`,mode,{...meta,uses:Number.parseInt(key,10),separate:key.endsWith('e')});
     else if(['_','will','ritual'].includes(key))visit(value,`${path}.${key}`,mode,{...meta,...(key==='ritual'?{ritualOnly:true}:{}),...(key==='will'?{atWill:true}:{})});
     else issue(path,'SPELL_GRANT_UNRESOLVED',`${row.name}: this conditional spell grant requires a supported rules definition.`);
    }
   }
   for(const mode of ['known','prepared','innate','expanded'])if(def[mode]){
    // Origin spell lists expand each eligible class independently. They do
    // not prepare the spells, grant slots, or use combined multiclass ranks.
    if(mode==='expanded'&&!ownerClass&&['species','background'].includes(prefix)){
     for(const c of classes){
      const progression=classCasting(c,c.subclass).progression;
      if(!progression||progression==='none'||(progression==='half'&&c.level===1))continue;
      const max=progression==='pact'?Math.min(5,Math.ceil(c.level/2)):(SLOTS[casterLevel(c.level,progression,false)]||[]).length;
      for(const [rank,grants]of Object.entries(def.expanded)){
       if(!/^s\d+$/.test(rank)||Number(rank.slice(1))>max)continue;
       for(const ref of array(grants)){
        const spell=resolveSpell(ref);
        if(!spell){issue(prefix,'SPELL_GRANT_DATA',`${row.name}: expanded spell ${ref} is absent from the catalogue.`);continue;}
        if(!bannedSpell(spell))extraSpells.push({spell,ability,classId:c.id,mode,grantId:prefix});
       }
      }
     }
    }else visit(def[mode],`${prefix}.spells.${di}.${mode}`,mode);
   }
  }
 }
 additional(species,'species');additional(background,'background');for(const f of feats)additional(f,`feat.${f.id}`);for(const c of classes){additional(c,`class.${c.id}`,c);if(!(c.id==='bard'&&/lore/i.test(c.subclass?.name||'')))additional(c.subclass,`subclass.${c.subclass?.id}`,c);}
 for(const replacement of classChoiceResult.extraSpellsToReplace||[]){const grant=extraSpells.find(e=>e.classId===replacement.classId&&e.grantId===replacement.grantId&&e.spell.id===replacement.originalSpellId),spell=catalog.spells.find(s=>s.id===replacement.replacementSpellId);if(grant&&spell)grant.spell=spell;}
 for(const extra of extraSpells)if(extra.grantId==='feat.ritual-caster-phb'){extra.ritualOnly=true;delete extra.uses;delete extra.recovery;}
 for(const c of classes){
  const cast=classCasting(c,c.subclass),progression=cast.progression||'none',mode=cast.mode||'none',ability=cast.ability||'int';
  // A first-level paladin or ranger has not gained Spellcasting yet.
  totalCasterLevel+=casterLevel(c.level,progression,classes.filter(x=>casterLevel(x.level,classCasting(x,x.subclass).progression)>0).length>1);
  if(progression==='none')continue;
  const ownCasterLevel=casterLevel(c.level,progression,false),pactLevel=Math.min(5,Math.ceil(c.level/2)),maxSpellLevel=progression==='pact'?pactLevel:(SLOTS[ownCasterLevel]||[]).length;
  let cantrips=Number(array(cast.cantrips)[c.level-1])||0,known=Number(array(cast.known)[c.level-1]??KNOWN[c.id]?.[c.level-1]??(progression==='third'?KNOWN.third[c.level-1]:0))||0;
  known=Math.max(0,known-(supplements.knownReductions[c.id]||0));
  const prepared=['prepared','book'].includes(mode)&&maxSpellLevel?Math.max(1,mod(abilities[ability])+(progression==='half'||progression==='artificer'?Math.floor(c.level/2):c.level)):0;
  const spellbook=mode==='book'?6+2*(c.level-1):0;
  const pool=catalog.spells.filter(s=>(array(s.classes).includes(c.id)||(progression==='third'&&array(s.classes).includes('wizard'))||extraSpells.some(e=>e.classId===c.id&&e.mode==='expanded'&&e.spell.id===s.id))&&s.level<=maxSpellLevel&&!bannedSpell(s));
  const req={...(progression==='third'?{schoolRestriction:{schools:c.id==='rogue'?['enchantment','illusion']:['abjuration','evocation'],freeChoices:c.level>=20?4:c.level>=14?3:c.level>=8?2:1,fixedCantrips:c.id==='rogue'?['mage-hand']:[]}}:{}),classId:c.id,className:c.name,level:c.level,castingAbility:ability,mode,cantrips,known:mode==='known'?known:0,prepared,spellbook,maxSpellLevel,spellOptions:pool.map(s=>s.id)};
  spellRequirements.push(req);
  const submitted=choices.spells?.[c.id]||{},lists={};
  for(const [field,count]of Object.entries({cantrips,known:req.known,spellbook,prepared})){
   const ids=normalizeIdList(submitted[field]);lists[field]=ids;
   if(new Set(ids.map(id=>slug(catalog.spells.find(s=>s.id===id)?.name||id))).size!==ids.length)issue(`spells.${c.id}.${field}`,'DUPLICATE_SPELL','Choose each spell only once.');
   if(field==='prepared'?ids.length>count:ids.length!==count)issue(`spells.${c.id}.${field}`,'SPELL_COUNT',`${c.name}: choose ${field==='prepared'?'up to':'exactly'} ${count} ${field==='spellbook'?'spellbook spells':field==='known'?'known spells':field}.`);
   for(const id of ids){const sp=pool.find(s=>s.id===id);if(!sp||((field==='cantrips')!==(sp.level===0)))issue(`spells.${c.id}.${field}`,'SPELL_UNAVAILABLE','This spell is not available for that class, level, or selected world rules.');}
  }
  if(mode==='known'){
   const learnedCountAt=l=>Math.max(0,(Number(array(cast.known)[l-1]??KNOWN[c.id]?.[l-1]??(progression==='third'?KNOWN.third[l-1]:0))||0)-(c.id==='bard'?2*[10,14,18].filter(n=>n<=l).length:0));
   for(let spellLevel=2;spellLevel<=maxSpellLevel;spellLevel++){
    let capacity=0;
    for(let at=1;at<=c.level;at++){const maximum=progression==='pact'?Math.min(5,Math.ceil(at/2)):(SLOTS[casterLevel(at,progression,false)]||[]).length;if(maximum>=spellLevel)capacity+=Math.max(0,learnedCountAt(at)-(at>1?learnedCountAt(at-1):0))+(at>1?1:0);}
    const selected=lists.known.filter(id=>(pool.find(s=>s.id===id)?.level||0)>=spellLevel).length;
    if(selected>capacity)issue(`spells.${c.id}.known`,'SPELL_LEARNING',`${c.name} can learn at most ${capacity} level ${spellLevel}+ spells through its level gains and one allowed spell replacement per class level.`);
   }
  }
  issues.push(...restrictedCasterSpellIssues({classId:c.id,subclassId:c.subclass?.id,level:c.level,cantrips:lists.cantrips,known:lists.known,catalog}));
  if(mode==='book'){
   for(const id of lists.prepared)if(!lists.spellbook.includes(id))issue(`spells.${c.id}.prepared`,'SPELLBOOK_REQUIRED','A wizard can prepare only spells in their spellbook.');
   for(let sl=2;sl<=maxSpellLevel;sl++){const count=lists.spellbook.filter(id=>(pool.find(s=>s.id===id)?.level||0)>=sl).length,capacity=2*Math.max(0,c.level-(2*sl-1)+1);if(count>capacity)issue(`spells.${c.id}.spellbook`,'SPELLBOOK_LEARNING',`Too many level ${sl}+ spells for the two spells learned at each eligible wizard level.`);}
  }
  const ids=new Set([...lists.cantrips,...lists.known,...lists.spellbook,...lists.prepared]);
  for(const id of ids){const sp=pool.find(s=>s.id===id);if(!sp)continue;const rid=sp.runtimeId||slug(sp.name),existing=spells.find(s=>s.id===rid);if(existing){existing.sourceClasses.push(c.id);existing.prepared ||= sp.level===0||mode==='known'||lists.prepared.includes(id);existing.castingProfiles.push({classId:c.id,ability,...(c.id==='artificer'?{requiredFocus:'artificer-tools'}:{}),spellAttackModifier:profBonus+mod(abilities[ability]),spellSaveDC:8+profBonus+mod(abilities[ability]),prepared:sp.level===0||mode==='known'||lists.prepared.includes(id)});continue;}
   spells.push({id:rid,catalogueId:sp.id,name:sp.name,level:sp.level,school:sp.school,castingTime:sp.castingTime||'See source',actionType:sp.castingTime||'See source',range:sp.range||'See source',components:Array.isArray(sp.components)?sp.components.join(', '):sp.components||'See source',duration:sp.duration||'See source',concentration:sp.concentration===true,ritual:sp.ritual===true,description:sp.description||`Rules reference: ${source(sp)}.`,source:source(sp),known:true,prepared:sp.level===0||mode==='known'||lists.prepared.includes(id),classId:c.id,sourceClasses:[c.id],castingAbility:ability,spellAttackModifier:profBonus+mod(abilities[ability]),spellSaveDC:8+profBonus+mod(abilities[ability]),castingProfiles:[{classId:c.id,ability,...(c.id==='artificer'?{requiredFocus:'artificer-tools'}:{}),spellAttackModifier:profBonus+mod(abilities[ability]),spellSaveDC:8+profBonus+mod(abilities[ability]),prepared:sp.level===0||mode==='known'||lists.prepared.includes(id)}],supported:AUTOMATED_SPELLS.has(rid),automation:AUTOMATED_SPELLS.has(rid)?'automated':'reference'});
  }
  if(progression==='pact')resources.push(resource('pactMagic','Pact Magic slots',c.level>=17?4:c.level>=11?3:c.level>=2?2:1,'short rest',{level:pactLevel,slotLevel:pactLevel,classId:c.id}));
 }
 for(const extra of extraSpells.filter(e=>e.mode!=='expanded')){
  const sp=extra.spell,rid=sp.runtimeId||slug(sp.name),profile={classId:extra.classId,ability:extra.ability,spellAttackModifier:profBonus+mod(abilities[extra.ability]),spellSaveDC:8+profBonus+mod(abilities[extra.ability]),...(extra.ritualOnly?{ritualOnly:true}:{}),...(extra.resourceId?{resourceId:extra.resourceId,usesSpellSlot:false}:{}),prepared:extra.requiresPrepared?normalizeIdList(choices.spells?.[extra.classId]?.prepared).includes(sp.id):true,grantId:extra.grantId,referenceOnly:true,...(extra.featureResource?{featureResource:extra.featureResource}:{}),...(extra.featureUses?{featureUses:extra.featureUses}:{}),...(extra.atWill?{atWill:true}:{}),...(extra.ritualAllowed?{ritualAllowed:true}:{})};
  const grantOrigin=extra.grantId==='species'?{kind:'species',speciesId:species.id,source:source(species)}:String(extra.grantId).startsWith('feat.')?{kind:'feat',featId:extra.grantId.slice(5)}:extra.grantId==='background'?{kind:'background',backgroundId:background.id}:{kind:'class',classId:extra.classId};
  if(extra.uses)resources.push(resource(`${extra.grantId}.${rid}`,`${sp.name} (${extra.grantId})`,extra.uses,extra.recovery,{automation:'reference',classId:extra.classId,origin:grantOrigin}));
  const existing=spells.find(s=>s.id===rid);if(existing){existing.castingProfiles.push(profile);existing.sourceClasses.push(extra.classId);existing.prepared ||= profile.prepared;if(extra.alwaysPrepared)for(const p of existing.castingProfiles)if(p.classId===extra.classId)p.prepared=true;continue;}
  spells.push({...clean(sp),id:rid,catalogueId:sp.id,source:source(sp),known:true,prepared:profile.prepared,...(extra.requiresPrepared?{requiresPrepared:true}:{}),...(extra.alwaysPrepared?{alwaysPrepared:true}:{}),...(extra.resourceCost?{resourceCost:extra.resourceCost}:{}),classId:extra.classId,sourceClasses:[extra.classId],castingAbility:extra.ability,...(extra.resourceId?{resourceId:extra.resourceId,usesSpellSlot:false,castAtLevel:extra.castAtLevel}:{}),spellAttackModifier:profile.spellAttackModifier,spellSaveDC:profile.spellSaveDC,castingProfiles:[profile],supported:false,automation:'reference',grantId:extra.grantId,...(extra.requiresInscribedRune?{requiresInscribedRune:extra.requiresInscribedRune}:{}),...(extra.featureResource?{featureResource:extra.featureResource}:{}),...(extra.featureUses?{featureUses:extra.featureUses}:{}),...(extra.atWill?{atWill:true}:{}),...(extra.ritualAllowed?{ritualAllowed:true}:{}),...(extra.ritualOnly?{ritualOnly:true}:{})});
 }
 requirements.classes=spellRequirements;
 for(const [i,max]of (SLOTS[Math.min(20,totalCasterLevel)]||[]).entries())resources.push(resource(`spellSlots${i+1}`,`Level ${i+1} spell slots`,max,'long rest',{level:i+1,slotLevel:i+1}));
 for(const c of classes){
  const l=c.level,cha=Math.max(1,mod(abilities.cha));
  if(c.id==='fighter'){resources.push(resource('secondWind','Second Wind',1,'short rest'));if(l>=2)resources.push(resource('actionSurge','Action Surge',l>=17?2:1,'short rest'));if(l>=9)resources.push(resource('indomitable','Indomitable',l>=17?3:l>=13?2:1,'long rest'));}
  if(c.id==='barbarian'&&l<20)resources.push(resource('rage','Rage',l>=17?6:l>=12?5:l>=6?4:l>=3?3:2,'long rest',{origin:{kind:'class',classId:c.id}}));
  if(c.id==='bard')resources.push(resource('bardicInspiration','Bardic Inspiration',cha,l>=5?'short rest':'long rest'));
  if(c.id==='cleric'&&l>=2)resources.push(resource('channelDivinity','Channel Divinity',l>=18?3:l>=6?2:1,'short rest'));
  if(c.id==='druid'&&l>=2&&l<20)resources.push(resource('wildShape','Wild Shape',2,'short rest'));
  if(c.id==='monk'&&l>=2)resources.push(resource('ki','Ki',l,'short rest'));
  if(c.id==='paladin'){resources.push(resource('layOnHands','Lay on Hands pool',l*5,'long rest'),resource('divineSense','Divine Sense',1+Math.max(0,mod(abilities.cha)),'long rest'));if(l>=3&&!resources.some(r=>r.id==='channelDivinity'))resources.push(resource('channelDivinity','Channel Divinity',1,'short rest'));}
  if(c.id==='sorcerer'&&l>=2)resources.push(resource('sorceryPoints','Sorcery Points',l,'long rest'));
  if(c.id==='wizard')resources.push(resource('arcaneRecovery','Arcane Recovery',1,'next day'));
  if(c.id==='warlock')for(let sl=6;sl<=9;sl++)if(l>=11+2*(sl-6))resources.push(resource(`mysticArcanum${sl}`,`Mystic Arcanum (${sl})`,1,'long rest'));
 }
 if(hasFeat('Strike of the Giants'))resources.push(resource('strikeOfTheGiants','Strike of the Giants',profBonus,'long rest',{automation:'reference',saveDC:8+profBonus+Math.max(mod(abilities.str),mod(abilities.con)),selectedVariant:feats.find(f=>f.id==='strike-of-the-giants-bgg')?.selectedVariant}));
 if(hasFeat('Lucky'))resources.push(resource('lucky','Lucky',3,'long rest'));
 // Equipment is either purchased from actual player-reported starting wealth,
 // or chosen from exact class/background equipment packages below.
 const inventory=[];let wealthCP=(choices.equipmentMethod==='wealth'?0:Math.round((background?.startingGold||0)*100)),equipmentCostCP=0;
 const wealthSpec=first?.startingWealth||{dice:WEALTH[first?.id]?.[0]||0,sides:4,multiplierGp:WEALTH[first?.id]?.[1]||10};
 requirements.startingWealth=wealthSpec;
 const equipmentRows=array(choices.equipment),equipmentMethod=choices.equipmentMethod||'package';
 const addItem=(id,quantity=1,equipped=false,free=false)=>{
  const item=catalog.equipment.find(e=>e.id===id);if(!item){issue('equipment','ITEM_UNAVAILABLE',`Unknown starting item: ${id}.`);return;}
  if(!number(quantity,1,1000)){issue('equipment','ITEM_QUANTITY','Item quantities must be whole numbers from 1 to 1,000.');return;}
  if(item.campaignRestricted)issue('equipment','SETTING_EQUIPMENT','This equipment requires a separately authorized campaign package.');
  if(item.magic||item.rarity&&item.rarity!=='none'&&item.rarity!=='unknown')issue('equipment','MAGIC_STARTING_ITEM','Magic items require a separately authorized starting package.');
  if(!free){if(!number(item.costCp,0,10000000))issue('equipment','ITEM_PRICE','This item has no validated purchase price.');else equipmentCostCP+=quantity*item.costCp;}
  const artificerTool=Boolean(classLevels.artificer&&[...tools].some(t=>slug(t)===slug(item.name))&&/tools|supplies|utensils/i.test(item.name));
  const existing=inventory.find(x=>x.id===item.id);if(existing){existing.quantity+=quantity;existing.equipped||=equipped;return;}
  inventory.push({id:item.id,catalogueId:item.id,name:item.name,kind:item.armorCategory?'armor':item.damageDice?'weapon':artificerTool?'tool-focus':focusKind(item)||item.category||'gear',quantity,weight:item.weight||0,description:item.description||`Equipment reference: ${source(item)}.`,source:source(item),equipped:equipped===true,attuned:false,identified:true,...(artificerTool?{allowedClassIds:['artificer']}:item.focusClasses?{allowedClassIds:item.focusClasses}:item.focusType?{allowedClassIds:item.focusType==='arcane'?['wizard','sorcerer','warlock']:item.focusType==='holy'?['cleric','paladin']:['druid']}:{}),costCp:item.costCp,armorCategory:item.armorCategory,armorAC:item.baseAC,dexCap:item.dexCap,strengthRequirement:item.strengthRequirement,stealthDisadvantage:item.stealthDisadvantage===true,properties:clone(item.properties||[]),...(item.armorCategory==='shield'?{shield:true}:{}),...(item.weaponCategory?{weaponCategory:item.weaponCategory}:{})});
 };
 if(startingSheet){
  // Equipment and money are read from the live actor at merge time.
 }else if(equipmentMethod==='wealth'){
  const faces=array(choices.startingGoldRolls);
  if(faces.length!==wealthSpec.dice||faces.some(f=>!number(f,1,wealthSpec.sides||4)))issue('startingGoldRolls','WEALTH_ROLLS',`Enter your actual ${wealthSpec.dice}d${wealthSpec.sides||4} starting-wealth roll; the app does not invent these dice.`);
  else wealthCP+=faces.reduce((a,b)=>a+b,0)*(wealthSpec.multiplierGp||1)*100;
  for(const row of equipmentRows)addItem(row.itemId,row.quantity,row.equipped);
  if(equipmentCostCP>wealthCP)issue('equipment','EQUIPMENT_BUDGET','Selected equipment costs more than the actual starting wealth.');
 }else if(equipmentMethod==='package'){
  const packageGroup=(...args)=>{const picked=group(...args);return picked;};
  const plan=[...equipmentPackage(first,catalog,packageGroup,issue,'class'),...equipmentPackage(background,catalog,packageGroup,issue,'background')];
  for(const entry of plan){if(entry.special){inventory.push({id:`package-${slug(entry.special)}`,name:entry.special,kind:'gear',quantity:entry.quantity,equipped:false,identified:true,source:'Source starting package',automation:'reference'});}else addItem(entry.itemId,entry.quantity||1,equipmentRows.find(x=>x.itemId===entry.itemId)?.equipped===true,true);}
  for(const row of equipmentRows)if(!plan.some(e=>e.itemId===row.itemId))issue('equipment','EQUIPMENT_PACKAGE','Only package-granted items may be equipped in package mode. Choose wealth mode to buy different gear.');
 }else issue('equipmentMethod','EQUIPMENT_METHOD','Choose the class equipment package or purchase equipment with reported starting wealth.');
 requirements.equipmentBudgetCP=wealthCP;requirements.equipmentCostCP=equipmentCostCP;requirements.equipmentRemainingCP=Math.max(0,wealthCP-equipmentCostCP);requirements.packageItems=inventory.map(i=>({itemId:i.id,name:i.name,quantity:i.quantity}));
 if(hasFeat('Ritual Caster'))inventory.push({id:'ritual-book',name:'Ritual book',kind:'spellbook',quantity:1,equipped:false,identified:true,source:'PHB, Ritual Caster',automation:'reference'});
 // A shield is one hand; two-handed weapons require both. Reading item cards
 // never equips them: only explicit creation selections are applied here.
 const armor=inventory.filter(i=>i.equipped&&i.armorCategory&&i.armorCategory!=='shield'),shields=inventory.filter(i=>i.equipped&&i.armorCategory==='shield'),weapons=inventory.filter(i=>i.equipped&&i.kind==='weapon');
 if(armor.length>1||shields.length>1)issue('equipment','ARMOR_SLOTS','Equip at most one armor and one shield.');
 const hasProp=(item,p)=>array(item.properties).some(x=>slug(x)===slug(p));
 if(weapons.reduce((n,i)=>n+(hasProp(i,'two-handed')||hasProp(i,'2h')?2:1),shields.length)>2)issue('equipment','HAND_SLOTS','The equipped weapons and shield require more than two hands.');
 const armorProficient=i=>!i||proficiencies.some(p=>['all-armor',`${i.armorCategory}-armor`,i.armorCategory,slug(i.name),...(i.armorCategory==='shield'?['shields']:[])].includes(slug(p)));
 const equippedArmorProficient=[...armor,...shields].every(armorProficient);
 if(!equippedArmorProficient)warn('ARMOR_PROFICIENCY','Equipped armor or shield lacks proficiency: affected physical rolls have disadvantage and spellcasting is blocked.');
 let ac=10+mod(abilities.dex);
 const nat=species?.naturalArmor;if(nat?.baseAC)ac=Math.max(ac,nat.baseAC+(nat.ability?mod(abilities[nat.ability]):0));
 else if(/tortle/i.test(species?.name||''))ac=Math.max(ac,17);
 else if(/lizardfolk|autognome|thri.kreen/i.test(species?.name||''))ac=Math.max(ac,13+mod(abilities.dex));
 else if(/locathah/i.test(species?.name||''))ac=Math.max(ac,12+mod(abilities.dex));
 else if(/loxodon/i.test(species?.name||''))ac=Math.max(ac,12+mod(abilities.con));
 const unarmoredClass=order.find(x=>['barbarian','monk'].includes(x));
 if(!armor.length){if(hasFeat('Dragon Hide'))ac=Math.max(ac,13+mod(abilities.dex));if(unarmoredClass==='barbarian')ac=Math.max(ac,10+mod(abilities.dex)+mod(abilities.con));if(unarmoredClass==='monk'&&!shields.length)ac=Math.max(ac,10+mod(abilities.dex)+mod(abilities.wis));if(classes.some(c=>c.id==='sorcerer'&&/draconic/i.test(c.subclass?.name||'')))ac=Math.max(ac,13+mod(abilities.dex));}
 if(armor[0])ac=Number(armor[0].armorAC)+(armor[0].armorCategory==='heavy'?0:Math.min(armor[0].armorCategory==='medium'?2:99,mod(abilities.dex)));
 if(shields.length)ac+=Number(shields[0].armorAC)||2;
 if(/warforged/i.test(species?.name||''))ac+=1;
 if(armor[0]?.armorCategory!=='heavy')ac+=speciesSupplements.acBonusWithoutHeavyArmor||0;
 if(armor.length&&hasOption('Defense'))ac+=1;
 let speed=typeof species?.speed==='number'?species.speed:30;
 if(hasFeat('Mobile'))speed+=10;
 if(classLevels.monk>=2&&!armor.length&&!shields.length)speed+=10+5*Math.floor((classLevels.monk-2)/4);
 if(classLevels.barbarian>=5&&armor[0]?.armorCategory!=='heavy')speed+=10;
 const roving=classLevels.ranger>=6&&features.some(f=>f.classId==='ranger'&&/deft explorer/i.test(f.name));if(roving)speed+=5;
 if(armor[0]?.strengthRequirement>abilities.str&&!/dwarf/i.test(species?.baseName||species?.name||''))speed=Math.max(0,speed-10);
 const hpParts=classes.map((c,i)=>({classId:c.id,sides:c.hitDie,current:c.level,max:c.level}));
 const hpCompilation=characterHitPoints({classes,classOrder:order,constitution:abilities.con,hpMethod:choices.hpMethod||'fixed',hpRolls:choices.hpRolls},issue);requirements.hitPoints=hpCompilation.requirements;let hp=hpCompilation.base;if(hpCompilation.reported)warn('PLAYER_REPORTED_HP','Hit point rolls are player-reported initialization values; the application has not executed those dice.');
 hp+=level*(species?.hpPerLevel??(/hill dwarf/i.test(species?.name||'')?1:0));
 hp+=classes.filter(c=>c.id==='sorcerer'&&/draconic/i.test(c.subclass?.name||'')).reduce((n,c)=>n+c.level,0);
 if(hasFeat('Tough'))hp+=2*level;
 hp=Math.max(Math.max(1,level),hp);
 resources.push(resource('hitDice','Hit Dice',level,'long rest: recover at least one or half total Hit Dice'));
 const jack=classLevels.bard>=2?Math.floor(profBonus/2):0;
 const computedSkills=allSkills.map(s=>({...s,proficient:skills.has(s.id),expertise:expertise.has(s.id),modifier:mod(abilities[s.ability])+ (expertise.has(s.id)?2*profBonus:skills.has(s.id)?profBonus:jack)}));
 const saves=ABILITIES.map(a=>({id:a,name:a.toUpperCase(),ability:a,proficient:savingThrows.has(a),modifier:mod(abilities[a])+(savingThrows.has(a)?profBonus:0)}));
 const monkWeapon=item=>Boolean(item&&(slug(item.name)==='shortsword'||item.weaponCategory==='simple'&&(!item.rangeNormal||array(item.properties).some(p=>['t','thrown'].includes(slug(p)))))&&!array(item.properties).some(p=>['2h','two-handed','h','heavy'].includes(slug(p))));
 const martialArtsEnabled=Boolean(classLevels.monk&&!armor.length&&!shields.length&&weapons.every(owned=>monkWeapon(catalog.equipment.find(i=>i.id===owned.id))));
 const attacks=speciesSupplements.naturalAttacks.map(a=>({...a,attackBonus:mod(abilities.str)+profBonus,damage:`1d6${mod(abilities.str)<0?'':'+'}${mod(abilities.str)}`,damageDice:{count:1,sides:6,bonus:mod(abilities.str)}}));
 for(const owned of inventory){const item=catalog.equipment.find(i=>i.id===owned.id);if(!item?.damageDice)continue;
  const finesse=hasProp(item,'finesse')||hasProp(item,'f'),ranged=(item.rangeNormal||0)>0&&!hasProp(item,'thrown')&&!hasProp(item,'t'),ability=ranged?'dex':(finesse||martialArtsEnabled&&monkWeapon(item))&&abilities.dex>abilities.str?'dex':'str';
  const proficient=proficiencies.some(p=>['all-weapons',`${item.weaponCategory}-weapons`,item.weaponCategory,slug(item.name),slug(item.name+'s'),slug(item.id)].includes(slug(p)));
  const dueling=hasOption('Dueling')&&!ranged&&weapons.length===1&&!hasProp(item,'two-handed')&&!hasProp(item,'2h')?2:0,bonus=mod(abilities[ability])+dueling;
  const martialDie=classLevels.monk>=17?10:classLevels.monk>=11?8:classLevels.monk>=5?6:4;const originalDice=String(item.damageDice).match(/^(\d+)d(\d+)$/);const effectiveDice=martialArtsEnabled&&monkWeapon(item)&&originalDice&&Number(originalDice[1])===1&&Number(originalDice[2])<martialDie?`1d${martialDie}`:item.damageDice;const match=String(effectiveDice).match(/^(\d+)d(\d+)$/);if(!match){warn('REFERENCE_WEAPON',`${item.name} has a special damage rule and remains a reference item.`);continue;}
  const crit=classes.some(c=>c.id==='fighter'&&/champion/i.test(c.subclass?.name||''))?(classLevels.fighter>=15?18:19):20;
  attacks.push({id:item.id,itemId:item.id,name:item.name,actionType:'action',duelingStyle:hasOption('Dueling'),duelingBonusApplied:dueling,attackBonus:mod(abilities[ability])+(proficient?profBonus:0)+(ranged&&hasOption('Archery')?2:0),damage:`${effectiveDice}${bonus<0?'':'+'}${bonus}`,damageDice:{count:Number(match[1]),sides:Number(match[2]),bonus},damageType:item.damageType||'bludgeoning',ranged,...(martialArtsEnabled&&monkWeapon(item)?{requiresMonkWeapons:true}:{}),monkWeapon:monkWeapon(item),range:ranged?item.rangeNormal:hasProp(item,'reach')||hasProp(item,'r')?10:5,reach:hasProp(item,'reach')||hasProp(item,'r')?10:5,longRange:item.rangeLong,thrownRange:!ranged?item.rangeNormal:undefined,critical:crit,equipped:owned.equipped,loading:hasProp(item,'loading')||hasProp(item,'ld'),twoHanded:hasProp(item,'two-handed')||hasProp(item,'2h'),proficient,ability,...(item.ammunitionId?{ammunitionId:item.ammunitionId}:{})});
 }
 const martialArts=martialArtsEnabled,unarmedAbility=martialArts&&abilities.dex>abilities.str?'dex':'str',unarmedSides=classLevels.monk>=17?10:classLevels.monk>=11?8:classLevels.monk>=5?6:4;
 attacks.push({id:'unarmed',name:'Unarmed strike',unarmed:true,...(classLevels.monk?{requiresMonkWeapons:true,monkLevel:classLevels.monk,baseUnarmedDamage:1+mod(abilities.str)}:{}),actionType:'action',attackBonus:mod(abilities[unarmedAbility])+profBonus,damage:{count:martialArts?1:0,sides:martialArts?unarmedSides:0,modifier:mod(abilities[unarmedAbility])+(martialArts?0:1),type:'bludgeoning'},damageType:'bludgeoning',range:5,reach:5,equipped:true,proficient:true,ability:unarmedAbility});
 let attackCount=Math.max(1,...classes.map(c=>c.id==='fighter'?(c.level>=20?4:c.level>=11?3:c.level>=5?2:1):['barbarian','monk','paladin','ranger'].includes(c.id)&&c.level>=5?2:c.id==='bard'&&/valor|swords/i.test(c.subclass?.name||'')&&c.level>=6?2:c.id==='artificer'&&/armorer|battle smith/i.test(c.subclass?.name||'')&&c.level>=5?2:c.id==='wizard'&&/bladesing/i.test(c.subclass?.name||'')&&c.level>=6?2:1));
 if(hasOption('Thirsting Blade'))warn('PACT_WEAPON_REFERENCE','Thirsting Blade requires the bound pact weapon; its extra attack remains reference-only until that weapon is bound by supported adjudication.');
 for(const key of Object.keys(choiceMap))if(!usedGroups.has(key))issue(`choices.${key}`,'UNKNOWN_CHOICE_GROUP','This choice group is not granted by the selected build.');
 for(const key of Object.keys(choices.spells||{}))if(!classes.some(c=>c.id===key&&classCasting(c,c.subclass).progression!=='none'))issue(`spells.${key}`,'UNKNOWN_SPELL_CLASS','This class does not grant the submitted spell selections.');
 if(features.some(f=>f.automation==='reference')||spells.some(s=>!s.supported))warn('REFERENCE_MECHANICS','Your selections and source references are saved. Features and spells marked Reference are not automated during play; the app cannot yet resolve their effects.');
 if(level!==3)warn('STARTER_LEVEL','The current Orsaven adventure was prepared around level 3. Choosing another level does not automatically rescale prepared threats.');
 const earnedSize=Object.entries(species?.sizeByLevel||{}).filter(([at])=>Number(at)<=level).sort((a,b)=>Number(b[0])-Number(a[0]))[0]?.[1];requirements.sizes=earnedSize?[earnedSize]:array(species?.size);
 const primary=spellRequirements[0],currency=Math.max(0,wealthCP-equipmentCostCP);
 const character={id:'hero',name:typeof choices.name==='string'?choices.name.trim():'Your character',class:classes.map(c=>c.name).join(' / '),subclass:classes.filter(c=>c.subclass).map(c=>c.subclass.name).join(' / '),classes:classes.map(c=>({id:c.id,name:c.name,level:c.level,subclassId:c.subclass?.id||null,subclassName:c.subclass?.name||null,hitDie:c.hitDie})),classLevels,level,ancestry:species?.name||'',speciesId:species?.id,background:background?.name||'',backgroundId:background?.id,abilities,proficiencyBonus:profBonus,hp:{current:hp,max:hp,temp:0},ac,speed,speeds:{...clone(species?.speeds||{}),...Object.fromEntries(Object.entries(speciesSupplements.speeds).map(([kind])=>[kind,speed])),...(roving?{climb:speed,swim:speed}:{}),walk:speed},initiative:mod(abilities.dex)+jack+(hasFeat('Alert')?5:0),saves,skills:computedSkills,passivePerception:10+(computedSkills.find(s=>s.id==='perception')?.modifier||0)+(hasFeat('Observant')?5:0),hitDice:{current:level,max:level,sides:classes.length===1?first?.hitDie:null,pools:hpParts},conditions:[],effects:[],concentration:null,deathSaves:{successes:0,failures:0},currency:{gp:Math.floor(currency/100),sp:Math.floor(currency%100/10),cp:currency%10},inventory,spells,companionDefinitions:classChoiceResult.companionDefinitions||[],features:[...new Map(features.map(f=>[f.id,f])).values()],resources:[...new Map(resources.map(r=>[r.id,r])).values()],attacks,attackCount,proficiencies:[...new Set([...proficiencies,...tools])],expertise:[...expertise],toolProficiencies:[...tools],languages:[...languages],darkvision:species?.darkvision||0,resistances:[...new Set([...clone(species?.resistances||[]),...feats.map(f=>f.selectedResistance).filter(Boolean)])],size:earnedSize||choices.size||species?.size?.[0]||'Medium',equippedArmorProficient,castingBlockedByArmor:!equippedArmorProficient,details:clone(choices.details||{}),...(primary?{spellcastingAbility:primary.castingAbility,spellAttack:profBonus+mod(abilities[primary.castingAbility]),spellAttackModifier:profBonus+mod(abilities[primary.castingAbility]),spellSaveDC:8+profBonus+mod(abilities[primary.castingAbility]),preparedSpellLimit:primary.prepared,spellcasting:spellRequirements.map(s=>({classId:s.classId,ability:s.castingAbility,preparedLimit:s.prepared,maxSpellLevel:s.maxSpellLevel}))}:{})};
 if(!earnedSize&&species?.size?.length&&((choices.size&&!species.size.includes(choices.size))||(species.size.length>1&&!choices.size)))issue('size','SIZE_CHOICE','Choose one of the species sizes.');
 const provenance={schemaVersion:1,kind:'explicit-character-creation',edition:'2014',catalogueVersion:catalog.version,catalogueId:catalog.id||'character-options',catalogueSHA256:catalog.sha256||hash(catalog),choiceSHA256:hash(choices),sourceReferences:[...new Set([...([species,background,...classes,...classes.map(c=>c.subclass),...feats].filter(Boolean).map(source)),...features.map(f=>f.source).filter(Boolean)])],dice:{method:choices.abilityMethod==='manual'?'player-reported':'not-rolled',...(choices.manualRolls?{reportedAbilityFaces:clone(choices.manualRolls)}:{}),...(choices.hpMethod==='manual'?{reportedHitPointFaces:clone(choices.hpRolls||[])}:{}),...(equipmentMethod==='wealth'?{reportedWealthFaces:clone(choices.startingGoldRolls||[])}:{})},creationPolicy:{customOrigin:choices.customOrigin===true,settingSourceAccess:'owner-authorized',settingOriginPrerequisitesWaived:true,mechanicalPrerequisitesEnforced:true,speciesExclusions:['flight-granting','changeling']},acceptedEvents:0};
 markTraining(requirements.groups,character);
 return clean({character,issues,warnings,choices,requirements,provenance});
}

export function compileCharacter(choices,catalog){
 const result=previewCharacter(choices,catalog);
 if(result.issues.length)throw Object.assign(new Error(result.issues[0].message),{code:'CHARACTER_INVALID',issues:result.issues,details:{issues:result.issues}});
 return result;
}

// Source-structured class and background packages are expanded without inventing gold.
function equipmentPackage(row,catalog,group,issue,prefix='class'){
 if(!row)return [];
 const out=[],items=catalog.equipment;
 const resolve=ref=>{const [name,src]=String(ref).split('|');return items.find(i=>slug(i.name)===slug(name)&&(!src||slug(i.source)===slug(src)))||items.find(i=>slug(i.name)===slug(name));};
 const labelEntry=e=>typeof e==='string'?e.split('|')[0]:e.item?`${e.quantity||1} ${e.item.split('|')[0]}`:e.equipmentType?`${e.quantity||1} ${title(e.equipmentType.replace(/([a-z])([A-Z])/g,'$1 $2'))}`:e.special||'Starting item';
 const eligible=type=>items.filter(i=>!i.magic&&!i.campaignRestricted&&!i.selectableGroup).filter(i=>{
  if(type.startsWith('weapon'))return i.weaponCategory===(type.includes('Martial')?'martial':'simple')&&(!type.endsWith('Melee')||!i.rangeNormal||array(i.properties).some(p=>['t','thrown'].includes(slug(p))));
  if(type==='focusSpellcastingArcane')return i.focusType==='arcane';
  if(type==='focusSpellcastingHoly')return i.focusType==='holy';
  if(type==='focusSpellcastingDruidic')return ['druid','druidic'].includes(i.focusType);
  if(type==='instrumentMusical')return /^(bagpipes|drum|dulcimer|flute|lute|lyre|horn|pan flute|shawm|viol)$/i.test(i.name);
  if(type==='setGaming')return /gaming|dice set|dragonchess|playing card|three.dragon ante/i.test(i.name);
  if(type==='toolArtisan')return /supplies|tools|utensils/i.test(i.name)&&!/(thieves|poisoner|navigator|disguise|forgery|herbalism)/i.test(i.name);
  return false;
 });
 function entry(e,path){
  if(e&&typeof e==='object'&&Object.hasOwn(e,'value')&&!e.item&&!e.equipmentType&&!e.special)return;
  const quantity=typeof e==='object'?(e.quantity||1):1;
  if(e?.equipmentType){const pool=eligible(e.equipmentType);for(let n=0;n<quantity;n++)for(const id of group(`${path}.item.${n}`,`${row.name}: ${labelEntry(e)}`,'equipment',1,pool.map(i=>i.id)))out.push({itemId:id,quantity:1});return;}
  if(e?.special){out.push({special:e.special,quantity});return;}
  const item=resolve(typeof e==='string'?e:e?.item);
  if(!item){issue('equipment','PACKAGE_DATA',`The source package item ${labelEntry(e)} has no catalogue definition.`);return;}
  if(item.selectableGroup){const pool=array(item.groupItems).map(resolve).filter(Boolean);for(const id of group(`${path}.variant`,`${row.name}: ${item.name}`,'equipment',1,pool.map(i=>i.id)))out.push({itemId:id,quantity});}
  else out.push({itemId:item.id,quantity});
 }
 for(const [i,rule]of array(row.startingEquipmentRules).entries()){
  const keys=Object.keys(rule).filter(k=>k!=='_');
  for(const [j,e]of array(rule._).entries())entry(e,`equipment.${prefix}.${i}.fixed.${j}`);
  if(keys.length){const id=`equipment.${prefix}.${i}.choice`,picked=group(id,`${row.name}: equipment choice ${i+1}`,'equipment',1,keys.map(k=>({id:k,name:array(rule[k]).map(labelEntry).join(' + ')})));
   for(const key of picked)for(const [j,e]of array(rule[key]).entries())entry(e,`${id}.${key}.${j}`);
  }
 }
 return out;
}

function focusKind(item){const n=slug(item.name);if(/^(bagpipes|drum|dulcimer|flute|lute|lyre|horn|pan flute|shawm|viol)$/i.test(item.name))return 'instrument';if(n==='component-pouch')return 'component-pouch';if(['crystal','orb','rod','staff','wand'].includes(n))return 'arcane-focus';if(['sprig-of-mistletoe','totem','wooden-staff','yew-wand','druidic-focus'].includes(n))return 'druidic-focus';if(['amulet','emblem','reliquary','holy-symbol'].includes(n))return 'holy-symbol';return null;}
