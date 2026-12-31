import {SLOTS} from './character-creator.mjs';
import {gainHitPoints} from './travel-exposure.mjs';
import {isValenthia} from './valenthia.mjs';

const find=(rows,id)=>rows?.find(r=>r.id===id);
const mod=score=>Math.floor((score-10)/2);
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'LEVEL_DRIFT'});};
const builds={
  cirren:['cleric','cleric-knowledge-domain-phb'],
  fenar:['barbarian','barbarian-path-of-the-beast-tce']
};

// Only the two DM-controlled class histories in this import. Apply deltas to
// the existing sheet, including spent pools, rather than building a new NPC.
export function advanceImportedParty(state,heroLevel,catalog){
  if(!isValenthia(state))return [];
  const changes=[];
  for(const actor of state.party){
    if(!Object.hasOwn(builds,actor.id))continue;
    const original=state.liveState?.actors?.[actor.id];
    const [id,subId]=builds[actor.id],level=heroLevel-1;
    const cls=find(catalog?.classes,id),sub=find(catalog?.subclasses,subId);
    const error='Verify the saved class, Hit Dice and resources for '+actor.name+' before leveling.';
    check(cls&&sub&&original?.controller==='dm'&&actor.sourceController==='dm'&&original.name===actor.name&&
      original.level===7&&actor.level>=7&&actor.level<level&&level<=14&&actor.classes?.length===1&&
      actor.classes[0].id===id&&actor.classes[0].level===actor.level&&actor.classLevels?.[id]===actor.level&&
      actor.hp&&actor.hitDice?.pools?.length===1&&actor.hitDice.pools[0].classId===id&&
      actor.hitDice.pools[0].sides===cls.hitDie&&Number.isInteger(actor.abilities?.con),error);
    const next=structuredClone(actor),hp=next.hp.max,features=[],increases=[];
    const grow=(pool,before,after)=>{
      check(pool?.max===before&&Number.isInteger(pool.current)&&pool.current>=0&&pool.current<=before,error);
      pool.current+=after-before;
      pool.max=after;
    };
    // Older desktop builds skipped these actors. Catch up only as part of a
    // newly authorized advancement, never on load, preview or installation.
    while(next.level<level){
      const from=next.level,to=from+1,oldPB=2+Math.floor((from-1)/4);
      check(next.proficiencyBonus===oldPB,error);
      const pb=2+Math.floor((to-1)/4),delta=pb-oldPB;
      const oldCon=mod(next.abilities.con);
      if(cls.asiLevels.includes(to)){
        // Defensive training is the DM's choice for these companions.
        const n=Math.min(2,20-next.abilities.con);
        check(n===2,error);
        next.abilities.con+=n;
        increases.push({level:to,con:n});
      }
      const con=mod(next.abilities.con),conChange=con-oldCon;
      gainHitPoints(next,Math.max(1,cls.hitDie/2+1+con)+from*conChange);
      const hd=find(next.resources,'hitDice');
      check(hd?.current===next.hitDice.current&&hd.current===next.hitDice.pools[0].current,error);
      for(const pool of [hd,next.hitDice,next.hitDice.pools[0]])grow(pool,from,to);
      for(const save of next.saves)save.modifier+=(save.proficient?delta:0)+(save.id==='con'?conChange:0);
      for(const skill of next.skills)skill.modifier+=skill.expertise?2*delta:skill.proficient?delta:0;
      const perception=find(next.skills,'perception');
      if(Number.isFinite(next.passivePerception))next.passivePerception+=perception?.expertise?2*delta:perception?.proficient?delta:0;
      for(const a of next.attacks)if(Number.isFinite(a.attackBonus))a.attackBonus+=delta;
      const grants=[...cls.features,...sub.features].filter(f=>f.level===to&&
        !/^(Ability Score Improvement|Divine Domain feature|Path feature|Blessed Strikes)$/.test(f.name));
      for(const feature of grants){
        if(!find(next.features,feature.id))next.features.push({...structuredClone(feature),automation:'reference',supported:false});
        features.push(feature.name);
      }
      if(id==='barbarian'){
        const rages=cls.progressionTables[0].rows;
        grow(find(next.resources,'rage'),+rages[from-1][0],+rages[to-1][0]);
        grow(find(next.resources,'shift'),oldPB,pb);
        const martial=next.resources.find(r=>r.name==='Martial Points');
        if(martial&&next.homebrew?.martialEnrolled)grow(martial,from,to);
      }else{
        for(const caster of [next,...next.spells]){
          if(Number.isFinite(caster.spellSaveDC))caster.spellSaveDC+=delta;
          if(Number.isFinite(caster.spellAttackModifier))caster.spellAttackModifier+=delta;
        }
        SLOTS[to].forEach((max,i)=>{
          const key='spellSlots'+(i+1),pool=find(next.resources,key);
          if(pool||SLOTS[from][i])grow(pool,SLOTS[from][i],max);
          else next.resources.push({id:key,name:'Spell Slots ('+(i+1)+'th)',max,current:max,recovery:'long',
            originalRecovery:'long',origin:{kind:'class',classId:id}});
        });
        for(const name of sub.additionalSpells[0].prepared[to]||[]){
          const spell=catalog.spells.find(s=>s.name.toLowerCase()===name);
          check(spell,error);
          if(!next.spells.some(s=>s.name===spell.name))next.spells.push({...structuredClone(spell),
            known:true,prepared:true,classId:id,castingAbility:'wis',spellSaveDC:next.spellSaveDC,
            spellAttackModifier:next.spellAttackModifier,sourceStatus:'Always prepared',automation:'reference',supported:false});
        }
      }
      next.proficiencyBonus=pb;
      next.level=next.classLevels[id]=next.classes[0].level=to;
    }
    changes.push({actor,next,gains:{hpGain:next.hp.max-hp,increases,features}});
  }
  return changes;
}
