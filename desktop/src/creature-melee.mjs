import {isDeepStrictEqual} from 'node:util';
import {monster2014} from './srd-2014.mjs';
import {creatureInstance} from './regional-creatures.mjs';
import {shadowProfile} from './shadow-drain.mjs';

// These are explicitly selected melee branches of the 2014 sheets. Do not
// guess between ranged attacks, spells or close combat for the DM.
const menus=new Map([
 ['Scout|MM',['The scout makes two melee attacks or two ranged attacks.','shortsword','shortsword']],
 ['Manticore|MM',['The manticore makes three attacks: one with its bite and two with its claws or three with its tail spikes.','bite','claw','claw']],
 ['Bandit Captain|MM',['The captain makes three melee attacks: two with its scimitar and one with its dagger. Or the captain makes two ranged attacks with its daggers.','scimitar','scimitar','dagger']],
 ['Unicorn|MM',['The unicorn makes two attacks: one with its hooves and one with its horn.','hooves','horn']],
 ['Dryad|MM',[null,'club']],
 ['Mage|MM',[null,'dagger']]
]);
const meleeOnly={
 dagger:/^Melee or Ranged Weapon Attack: \+5 to hit, reach 5 ft\. or range 20\/60 ft\., one target\. Hit: [45] \(1d4 \+ ([23])\) piercing damage\.$/,
 club:/^Melee Weapon Attack: \+2 to hit \(\+6 to hit with shillelagh\), reach 5 ft\., one target\. Hit: 2 \(1d4\) bludgeoning damage, or 8 \(1d8 \+ 4\) bludgeoning damage with shillelagh\.$/
};
export function closeCombatProfile(actor,budget){
 const menu=menus.get(actor?.regionalRef);
 if(!menu||!actor.localFiction||!budget)return;
 const [series,...ids]=menu;
 if(actor.regionalRef==='Unicorn|MM'&&(budget.movement!==actor.speed||budget.dashed))return;
 if(actor.regionalRef==='Dryad|MM'&&(actor.effects?.length||actor.concentration))return;
 const sheet=monster2014(actor.regionalRef,actor.cr===0.5?'1/2':actor.cr,{conditional:true});
 if(!sheet||!actor.sourceReferences?.some(ref=>isDeepStrictEqual(ref,sheet.reference)))return;
 const original=creatureInstance(sheet,actor.regionalRef,actor.id,actor.locationId,0);
 if(!isDeepStrictEqual(actor.features,original.features)||!isDeepStrictEqual(actor.attacks,original.attacks))return;
 if(series&&original.features.find(f=>f.name==='Multiattack')?.description!==series)return;
 const sequence=[];
 for(const id of ids){
   const existing=original.attacks.find(x=>x.id===id&&!x.ranged);
   if(existing){sequence.push(existing);continue;}
   const move=sheet.row.actions.find(row=>row.name.toLowerCase()===id);
   const match=move&&meleeOnly[id]?.exec(move.desc);
   if(!match)return;
   sequence.push({id,name:move.name,attackBonus:move.attack_bonus,ranged:false,range:5,
     damage:{dice:id==='club'?'1d4':'1d4+'+match[1],type:id==='club'?'bludgeoning':'piercing'}});
 }
 return sequence;
}

export function closeCombatGuide(s){
 if(!s.combat)return '';
 const rows=[];
 for(const a of s.world.actors){
   if(!s.combat.order.some(o=>o.id===a.id)||!s.known.actors.some(k=>k.id===a.id)||a.visible===false||a.defeated)continue;
   const seq=closeCombatProfile(a,s.combat.budgets[a.id]);
   if(seq)rows.push([a.id,seq.map(x=>x.id)]);
 }
 return rows.length?'\nOptional npc_turn or combat_orders action melee-series against one adjacent opponent. Use this only when choosing the listed melee sequence. No approach or charge included. Other tactics remain available. '+JSON.stringify(rows):'';
}

// Keep unusual attacks visible to the tactician, including their limits.
// These exact sheet clauses are private data and never automatic effects.
export function specialMoveNotes(s){
 const rows=[];
 let left=12000;
 for(const a of s.world.actors){
   if(!a.regionalRef||!a.localFiction||a.defeated||a.visible===false||
      !s.combat?.hostileIds?.includes(a.id)||!s.known.actors.some(k=>k.id===a.id)||
      !s.scene.markers.some(m=>m.id===a.id&&m.visible!==false)||
      a.attacks?.length&&!a.specialTurn)continue;
   const cr=({0.125:'1/8',0.25:'1/4',0.5:'1/2'})[a.cr]||a.cr;
   const sheet=monster2014(a.regionalRef,cr,{conditional:true});
   if(!sheet||!a.sourceReferences?.some(r=>isDeepStrictEqual(r,sheet.reference)))continue;
   const original=creatureInstance(sheet,a.regionalRef,a.id,a.locationId,0);
   if(!isDeepStrictEqual(original.features,a.features))continue;
   const entry={actorId:a.id,features:original.features.map(f=>[f.name,f.description])};
   if(!s.sourceImport&&shadowProfile(a))entry.calculator='For Strength Drain, use combat_orders action drain-sun in sunlight (includes disadvantage) or drain-shade outside sunlight. Choose based on actual light. Local party and player with STR above 4 only. Includes the attack, damage and Strength loss. No separate roll.';
   const size=JSON.stringify(entry).length;
   if(size<=left){rows.push(entry);left-=size;}
 }
 return rows;
}
