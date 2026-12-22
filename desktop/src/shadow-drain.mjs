import {monster2014} from './srd-2014.mjs';
import {isDeepStrictEqual} from 'node:util';

const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'UNSUPPORTED_ACTION'})};
const id='shadow-strength-drain';
const mod=score=>Math.floor((score-10)/2);
export function shadowProfile(actor){
 if(!actor?.localFiction||actor.regionalRef!=='Shadow|MM'||actor.cr!==0.5)return false;
 const sheet=monster2014(actor.regionalRef,'1/2');
 if(!sheet||!actor.sourceReferences?.some(r=>isDeepStrictEqual(r,sheet.reference)))return false;
 return ['Strength Drain','Sunlight Weakness'].every(name=>{
   const entry=[...sheet.row.special_abilities,...sheet.row.actions].find(f=>f.name===name);
   return !!entry&&actor.features?.some(f=>f.name===name&&f.description===entry.desc);
 });
}
export function checkDrainTarget(s,a){
 need(!s.sourceImport&&a&&(a===s.character||a.recruitId&&s.party.includes(a))&&
   Number.isInteger(a.abilities?.str)&&a.abilities.str>4&&a.hp.current>0&&Array.isArray(a.effects)&&
   !a.effects.some(e=>/wild shape|polymorph|belt of giant|gauntlets of ogre|strength drain/i.test([e.name,e.id].join(' '))&&e.id!==id),
   'Check the actual Strength, transformation, risk of death and any raised shadow manually before rolling.');
 const active=a.effects.find(e=>e.id===id);
 need(!active||active.shadowDrainVersion===1&&active.after===a.abilities.str,'Reconcile the active Strength reduction first.');
 need(a.attacks.every(x=>x.ability!=='str'||Number.isInteger(x.attackBonus)&&
   (typeof x.damage==='string'&&/^\d+d\d+(?:[+-]\d+)?$/.test(x.damage)&&Number.isInteger(x.damageDice?.bonus)||
    Number.isInteger(x.damage?.modifier))),'Resolve the modified Strength attack profile first.');
}
function setStrength(actor,score){
 const delta=mod(score)-mod(actor.abilities.str);
 actor.abilities.str=score;
 for(const x of [...actor.saves,...actor.skills])if(x.ability==='str'||x.id==='str')x.modifier+=delta;
 for(const x of actor.attacks){
   if(x.ability!=='str')continue;
   x.attackBonus+=delta;
   if(typeof x.damage==='string'){
     x.damageDice.bonus+=delta;
     const n=x.damageDice.bonus;
     x.damage=x.damage.match(/^\d+d\d+/)[0]+(n>0?'+'+n:n<0?String(n):'');
   }else x.damage.modifier+=delta;
 }
}
export function applyDrain(service,ctx,operationId,attacker,target){
 const die=service.draw(ctx,operationId,'strength-drain',{actorId:attacker.id,sides:4,count:1,modifier:0});
 const before=target.abilities.str,after=before-die.total;
 const effect=target.effects.find(e=>e.id===id);
 if(effect)effect.after=after;
 else target.effects.push({id,shadowDrainVersion:1,name:'Strength Drain',before,after,until:'short-or-long-rest'});
 setStrength(target,after);
 return {before,after,die,until:'short-or-long-rest',...(target.hp.current===0?{review:'Check death independently. Only on actual death of a non-evil humanoid, roll and schedule the new shadow in 1d4 hours.'}:{})};
}
export function restoreDrain(actor){
 const effect=actor.effects?.find(e=>e.id===id);
 if(effect?.shadowDrainVersion!==1)return;
 need(Number.isInteger(effect.before)&&effect.before>effect.after&&effect.before<=30&&effect.after===actor.abilities.str,
   'Reconcile other Strength changes before removing Strength Drain.');
 setStrength(actor,effect.before);
 actor.effects=actor.effects.filter(e=>e!==effect);
 return {before:effect.after,after:effect.before};
}
