// Compile only the difference from a verified sheet. Never reconstruct a
// background, spend a starting budget or replace the saved playable head.
import {actorProjection,sourceText} from './campaign-import.mjs';
import {gainHitPoints,gainSpeed} from './travel-exposure.mjs';
import {ABILITIES,previewCharacter} from './character-creator.mjs';
import {martialPointMaximum} from './homebrew-rules.mjs';
import {isDeepStrictEqual as equal} from 'node:util';

const copy=structuredClone;
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'LEVEL_DRIFT'});};
const byId=(rows,id)=>rows?.find(row=>row.id===id);
const normalize=value=>value.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-');
const union=(a,b)=>[...new Map([...(b||[]),...(a||[])].map(item=>[normalize(item),item])).values()];
function canonical(values,options){
  const ids=options.map(o=>typeof o==='string'?o:o.id);
  return values.map(value=>ids.find(id=>normalize(id)===normalize(value))??value);
}
const mod=n=>Math.floor((n-10)/2);

export function hasSourceLevels(state){
  const a=state?.character;
  return state?.sourceImport?.mode==='independent-local'&&!!state.sourceImport.archive&&
    !!a?.classes?.length&&!!a.hp&&ABILITIES.every(k=>Number.isInteger(a.abilities?.[k]));
}

function sourceClasses(a,text,catalog){
  const heading=text.split(/\r?\n/)[1]?.split(/\bAccepted\b/i)[0]?.toLowerCase()||'';
  return a.classes.map(({id,level})=>{
    const cls=byId(catalog.classes,id);
    check(cls&&level>0,'The imported class is missing from the 2014 catalogue.');
    const result={classId:id,level};
    if(level>=cls.subclassLevel){
      const matches=catalog.subclasses.filter(s=>s.classId===id&&heading.includes(s.name.toLowerCase()));
      check(matches.length===1,'Verify the existing '+cls.name+' subclass in the imported sheet before advancing.');
      result.subclassId=matches[0].id;
    }
    return result;
  });
}

export function sourceLevelInput(state,catalog){
  const {archive,archiveDigest}=state.sourceImport,actor=state.character,id=actor.id;
  const pin=state.progression?.sourcePin;
  check(archive.manifestSha256===archiveDigest&&state.initialization?.archiveDigest===archiveDigest&&
    (!pin||pin.archiveDigest===archiveDigest&&pin.catalogueSHA256===catalog.sha256&&pin.actorId===id),
    'Restore the imported sheet and matching character catalogue before leveling.');
  const base=actorProjection(archive,{state:state.liveState},{player_id:id},id);
  check(base.classes?.length&&base.level<=actor.level&&base.proficiencyBonus===2+Math.floor((base.level-1)/4)&&
    ABILITIES.every(k=>Number.isInteger(base.abilities[k]))&&base.saves.length===6&&base.hp,
    'Reconcile class levels, abilities, saves and proficiency with the source before advancing.');
  check(base.skills.length===18&&new Set(base.skills.map(s=>s.id)).size===18,
    'Reconcile the imported skill training and expertise before leveling.');
  const dice=actor.hitDice,total=byId(actor.resources,'hitDice');
  check(dice?.pools?.length&&dice.max===actor.level&&total?.max===dice.max&&
    new Set(dice.pools.map(p=>p.classId)).size===dice.pools.length&&
    dice.pools.reduce((n,p)=>n+p.current,0)===dice.current&&total.current===dice.current,
    'Confirm remaining Hit Dice for each class before leveling.');
  const path='trackers/csv/'+id+'/'+id+'-character.csv',text=sourceText(archive,path);
  const classes=sourceClasses(base,text,catalog),choices={};
  const expert=base.skills.filter(r=>r.expertise).map(r=>r.id);
  // Read historical selections only where the sheet actually names them.
  const battle=classes.find(c=>c.subclassId==='fighter-battle-master-phb');
  if(battle){
    const art=text.match(/^Student of War,([^,\r\n]+)/im)?.[1]?.toLowerCase();
    if(art)choices['subclass.fighter.student-of-war']=[art];
    const selected=catalog.optionalFeatures.filter(o=>o.featureTypes?.includes('MV:B')&&
      text.split(/\r?\n/).some(line=>line.startsWith(o.name+','))).map(o=>o.id);
    if(selected.length)choices['subclass:fighter-battle-master-phb:maneuvers']=selected;
  }
  if(base.classLevels.fighter&&/\bArchery\b/.test(text))choices['class:fighter:fighting-style']=['archery-phb'];
  for(const cls of classes){
    const count=cls.classId==='rogue'?(cls.level>=6?4:2):cls.classId==='bard'&&cls.level>=3?(cls.level>=10?4:2):0;
    if(count){
      check(expert.length>=count,'Reconcile earlier expertise selections before awarding new choices.');
      choices['class.'+cls.classId+'.expertise']=expert.splice(0,count);
    }
  }
  const seed=pin?.training??{tools:actor.toolProficiencies||[],languages:actor.languages||[],proficiencies:actor.proficiencies||[]};
  const sheet={level:base.level,classLevels:base.classLevels,abilities:base.abilities,
    skills:base.skills.filter(r=>r.proficient||r.expertise).map(r=>r.id),otherExpertise:expert,
    saves:base.saves.filter(r=>r.proficient).map(r=>r.id),speciesId:actor.speciesId,ancestry:actor.ancestry,
    ...copy(seed),tools:canonical(seed.tools,catalog.tools),languages:canonical(seed.languages,catalog.languages)};
  const initial={name:actor.name,classes,choices,abilityMethod:'manual',abilities:base.abilities};
  const original=previewCharacter(initial,catalog,sheet);
  // An earlier fixed-size selection can be unknown without becoming an
  // opportunity to pick again. A growing group needs its old choices.
  const fixed=new Map(original.requirements.groups.filter(g=>!g.selected.length).map(g=>['choices.'+g.id,g.count]));
  const preview=build=>{
    const r=previewCharacter(build,catalog,sheet);
    r.issues=r.issues.filter(err=>err.code!=='CHOICE_COUNT'||!fixed.has(err.path)||
      r.requirements.groups.find(g=>'choices.'+g.id===err.path)?.count!==fixed.get(err.path));
    return r;
  };
  const build=state.progression?.characterChoices??initial;
  const originalOrder=classes.flatMap(row=>Array(row.level).fill(row.classId));
  check((!pin&&build===initial||pin&&build!==initial)&&
    (!pin||pin.level===base.level&&equal(build.classOrder?.slice(0,base.level),originalOrder))&&
    classes.every((c,i)=>build.classes[i]?.classId===c.classId&&build.classes[i].level>=c.level&&
      (!c.subclassId||build.classes[i].subclassId===c.subclassId)),
    'The saved advancement no longer agrees with the imported class allocation.');
  return {build,preview,pin:{actorId:id,archiveDigest,catalogueSHA256:catalog.sha256,training:copy(seed),level:base.level,
    initiative:Number(text.match(/^INITIATIVE,(-?\d+),/m)?.[1]??mod(base.abilities.dex))}};
}

export function sourceMatches(actor,before){
  return actor.level===before.level&&actor.proficiencyBonus===before.proficiencyBonus&&
    equal(actor.classLevels,before.classLevels)&&equal(actor.abilities,before.abilities)&&
    ['skills','saves'].every(key=>before[key].every(expected=>{
      const row=byId(actor[key],expected.id);
      return row&&Number.isInteger(row.modifier)&&!!row.proficient===!!expected.proficient&&
        !!row.expertise===!!expected.expertise;
    }))&&
    actor.classes.length===before.classes.length&&actor.classes.every((row,i)=>{
      const c=before.classes[i];
      return row.id===c.id&&row.level===c.level&&(!row.subclassId||row.subclassId===c.subclassId);
    })&&actor.hitDice.pools.length===before.classes.length&&actor.hitDice.pools.every(pool=>{
      const cls=byId(before.classes,pool.classId);
      return cls&&cls.hitDie===pool.sides&&cls.level===pool.max&&Number.isInteger(pool.current)&&pool.current>=0&&pool.current<=pool.max;
    });
}

function updateCounters(actor,before,after,summary){
  const hd=actor.hitDice,cls=byId(after.classes,summary.classId);
  const pool=hd.pools.find(p=>p.classId===cls.id);
  if(pool){pool.max++;pool.current++;}
  else hd.pools.push({classId:cls.id,sides:cls.hitDie,max:1,current:1});
  hd.max++;hd.current++;
  if(hd.pools.length>1)hd.sides=null;
  const change=(id,amount)=>{
    const p=byId(actor.resources,id);
    if(!p||!amount)return;
    p.max+=amount;p.current=Math.max(0,p.current+amount);
    check(p.max>=p.current,'Reconcile source resource '+p.name+'.');
  };
  const pb=after.proficiencyBonus-before.proficiencyBonus;
  change('knowledgeFromPastLife',pb);
  change('psionicEnergyDice',2*pb);
  if(actor.homebrew?.martialEnrolled)
    change('martialPoints',martialPointMaximum(after)-martialPointMaximum(before));
  for(const next of after.resources){
    const old=byId(before.resources,next.id);
    const target=next.id==='battleMasterSuperiorityDice'?'superiorityDice':next.id;
    if(old)change(target,next.max-old.max);
    else{
      check(!byId(actor.resources,target),'Reconcile the existing '+next.name+' counter before adding a new pool.');
      actor.resources.push({...copy(next),id:target});
    }
  }
}

export function mergeSourceLevel(state,plan){
  const {previous:before,compiled:after,summary,sourcePin}=plan;
  const a=copy(state.character);
  check(sourcePin?.actorId===a.id&&sourcePin.archiveDigest===state.sourceImport.archiveDigest&&
    sourceMatches(a,before)&&after.level===before.level+1,'The imported character changed after preview.');
  check(summary.hpGain>0,'Reconcile hit points before applying this gain.');
  gainHitPoints(a,summary.hpGain);
  updateCounters(a,before,after,summary);
  for(const key of ['class','classes','classLevels','subclass','level','proficiencyBonus','abilities'])a[key]=copy(after[key]);
  // Preserve sheet-specific bonuses and penalties, including magic items.
  for(const field of ['skills','saves']){
    for(const next of after[field]){
      const prior=byId(before[field],next.id),live=byId(a[field],next.id);
      if(!live){
        if(next.proficient&&!prior?.proficient)a[field].push(copy(next));
        continue;
      }
      live.modifier+=next.modifier-prior.modifier;
      if(next.proficient)live.proficient=true;
      if(next.expertise)live.expertise=true;
    }
  }
  for(const key of ['passivePerception','initiative','speed','attackCount']){
    if(key==='speed'&&Number.isFinite(a[key]))gainSpeed(a,after[key]-before[key]);
    else if(Number.isFinite(a[key]))a[key]+=after[key]-before[key];
    else if(key==='initiative')a[key]=sourcePin.initiative+after[key]-before[key];
    else if(key==='attackCount')a[key]=after[key];
  }
  // Never substitute unarmored AC for an imported armor or item total.
  if(Number.isFinite(a.ac)&&a.inventory.some(i=>i.equipped&&/^(?:padded|(?:studded )?leather)(?: armor)?$/i.test(i.name)))
    a.ac+=mod(after.abilities.dex)-mod(before.abilities.dex);
  for(const key of ['proficiencies','expertise','toolProficiencies','languages','resistances'])
    a[key]=union(a[key],after[key]);
  for(const key of ['features','spells','companionDefinitions']){
    const rows=a[key]??=[];
    for(const next of after[key]||[]){
      const old=byId(before[key],next.id),i=rows.findIndex(row=>row.id===next.id);
      if(!old&&i<0)rows.push(copy(next));
      else if(old&&i>=0&&!equal(old,next)){
        for(const [k,v] of Object.entries(next))if(!equal(old[k],v))rows[i][k]=copy(v);
      }
    }
    for(const old of before[key]||[])if(!byId(after[key],old.id)){
      const i=rows.findIndex(r=>r.id===old.id&&r.catalogueId===old.catalogueId);
      if(i>=0)rows.splice(i,1);
    }
  }
  for(const k of ['spellcasting','spellcastingAbility','spellAttack','spellAttackModifier','spellSaveDC','preparedSpellLimit'])
    if(after[k]!=null)a[k]=copy(after[k]);
  const pb=after.proficiencyBonus-before.proficiencyBonus;
  const dex=mod(after.abilities.dex)-mod(before.abilities.dex);
  for(const profile of a.attacks){
    if(profile.sourceRequirements?.includes('sword-channel')){
      profile.attackBonus+=pb+dex;
      profile.damage.modifier+=dex;
    }
  }
  const sneak=byId(a.features,'source-sneak-attack');
  if(sneak&&after.classLevels.rogue){
    const count=Math.ceil(after.classLevels.rogue/2);
    sneak.damageDice.count=count;
    sneak.description=sneak.description.replace(/^\d+d6/,count+'d6');
  }
  return a;
}
