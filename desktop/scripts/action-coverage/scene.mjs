import {fixture,classRow,catalog,rows,rules} from './fixtures.mjs';
import {cast} from '../../src/companion-cast.mjs';
import {companionBuild} from '../../src/companions.mjs';
import {creatureInstance} from '../../src/regional-creatures.mjs';
import {monster2014} from '../../src/srd-2014.mjs';
import {resolveMouther} from '../../src/mouther-turn.mjs';
import {startLocalEncounter} from '../../src/local-combat.mjs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
export const schedule=rows('Signed-in schedule');
// Shuffle within each level, preserving the immutable source case IDs.
export const primary=[];
let seed=3702014;
for(let level=1;level<=8;level++){
 const block=schedule.filter(x=>x[2]===level);
 while(block.length){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  primary.push(block.splice(seed%block.length,1)[0]);
 }
}
export const pilot=[0,1,2,3,4,13,14,18,19,23,24,28,29,33,34,80,81,82,175,176,177,450,451,452].map(i=>schedule[i]);
export const enemy=(name,locationId,number=0)=>{
 const row=rules.monsters.rows.find(m=>m.name===name);
 const ref=row.name+'|MM';
 const sheet=monster2014(ref,({0.125:'1/8',0.25:'1/4',0.5:'1/2'})[row.challenge_rating]||String(row.challenge_rating),{conditional:true});
 assert.ok(sheet,'Missing creature '+name);
 return {...creatureInstance(sheet,ref,'opponent-'+number,locationId,number),visible:true};
};
export function team(hero,n,site){
 return cast.filter(p=>!hero.classLevels[p.role]).slice(0,n).map(p=>({...companionBuild(p,hero.level-1,catalog),recruitId:p.id,locationId:site,statsComplete:true,localFiction:true,visible:true,description:p.description,publicDescription:p.description,sourceReferences:[],knowledge:[]}));
}
export async function scene(service,row){
 const [key,c,l,sub,pillar,task,name,count,,,probe]=row;
 const {input}=fixture([classRow(c,l,sub)]);
 const id=service.createCampaign({name:'Synthetic quay exercise',delegateDice:true,characterChoices:input}).id;
 const db=service.store,s=db.load(id),a=s.character,site=s.scene.locationId||s.scene.id;
 assert.ok(l>1||count===0);s.party=team(a,count,site);
 const who=actor=>s.known.actors.push({id:actor.id,name:actor.name,description:actor.description});
 s.party.forEach(who);
 let prompt=probe.split(' · ').slice(1).join(' · ');
 const info='The watch captain and a boat seller are at the quay. A courier just left by a muddy path past a locked booth and a weathered footbridge. A wounded dog is by the rope. A translator and a craft instructor are taking shelter at a public workshop nearby.';
 let basis=info;
 if(pillar==='Combat'){
  const foe=enemy(name,site);
  s.world.actors.push(foe);who(foe);s.scene.approximate=true;
  const ctx={moutherTurns:true,turnTraits:true,id,state:s,base:structuredClone(s),request:{requestId:randomUUID(),expectedRevision:s.revision,input:'Synthetic combat fixture'},content:service.contentFor(s),modern:true,openDM:true,openDMOperationId:'exercise',evidence:{operations:[],outcomes:[],rolls:[],sources:[]}};
  basis='On an open training ground at North Quay, a hostile '+name+' is visible five feet away. There is clear line of sight. The party is aware, on dry ground and ready to act.';
  // Fixed initiative faces belong only to the fixture, before the tested request.
  const seed=Object.create(service);
  seed.draw=(_ctx,_op,purpose,spec)=>{
   assert.ok(purpose.startsWith('initiative-'));
   const die=spec.actorId===a.id?20:1;
   return {id:'seed-'+spec.actorId,faces:[die],total:die+spec.modifier,source:'fixture'};
  };
  await startLocalEncounter(seed,ctx,{operationId:'exercise',encounterId:'quay-test',name:'Quay skirmish',triggerKind:'npc',triggerActorId:foe.id,
   participants:[a,foe,...s.party].map((actor,i)=>({actorId:actor.id,side:i===1?'hostile':'ally',x:[3,4,1,1][i],y:[3,3,1,5][i]})),
   gridWidth:12,gridHeight:8,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis,sourceRefs:[]});
  assert.equal(s.combat.order[0].id,a.id);
  const weapon=a.attacks.find(x=>x.name==='Unarmed strike')||a.attacks[0];
  prompt=task==='Handoff'?'I take Dodge and end my turn. Resolve the independent turns in order until a real choice for me or my next turn. Do not spend my reaction.':
   task==='Compound action'?'I drop prone and stand up immediately using half my movement. If I can stand, I take Dodge. Stop there without ending my turn.':
   'I make one '+weapon.name+' against the '+name+' in reach. Stop before optional riders or ending my turn.';
  s.pendingDecision='Your turn. What do you do?';
  if(row.checkpoint){
   // Rebuild the isolated pre-decision state with observed fixture faces.
   // The provider request has no dice override. Nothing here touches a save.
   assert.equal(row.sourceId,'sample.sorcerer.L8.2');
   const faces={strike:[11,7,8],reaction:[14,7,5,1],stand:[18,11]}[row.checkpoint];
   assert.ok(faces);
   const purposes=['aberrant-ground-save','gibbering-save','gibbering-table','gibbering-direction'];
   let index=0;
   seed.draw=(c,op,purpose,{actorId,sides,modifier=0,dc=null})=>{
    assert.equal(purpose,purposes[index]);const face=faces[index++];
    assert.ok(face>=1&&face<=sides);
    return {actorId,source:'fixture',id:'fixture-'+purpose,purpose,sides,faces:[face],total:face+modifier,modifier,...dc?{dc,success:face+modifier>=dc}:{}};
   };
   const result=resolveMouther(seed,{...ctx,gibberingWalk:true,moutherReaction:true});
   assert.equal(index,faces.length);
   const b=s.combat.budgets[a.id];
   if(row.checkpoint==='strike'){
    assert.equal(b.compulsoryTarget,foe.id);
    s.pendingDecision='Reed failed the Wisdom save. The 8 on the behavior die requires one melee attack against the mouther, the only creature within reach. Which attack?';
   }else if(row.checkpoint==='reaction'){
    assert.equal(b.moutherOpportunity.actorId,foe.id);assert.equal(b.movement,20);
    s.pendingDecision='Gibbering compels Reed north. Direction already rolled. Five feet taken across difficult ground. The mouther can react before Reed leaves its reach. Twenty feet of movement remain.';
   }else{
    assert.ok(result.voluntaryActions&&!b.aberrantGround);
    s.pendingDecision='Both start-of-turn saves succeeded. Your turn is open. What do you do?';
   }
  }
 }else{
  const situations={
   S01:'The captain is taking statements about a departing courier.',
   S02:'A closed shipping ledger rests on the watch captain’s desk.',
   S03:'A guard stops visitors without the captain’s invitation.',
   S04:'The boat seller says he saw the courier depart by boat, though fresh muddy footprints lead away from his dock.',
   S05:'A frightened guard is pointing a crossbow at an unarmed apprentice.',
   S06:'The boat seller has opened the ferry hall to musicians. Two strangers sit at a back table.',
   S07:'The seller offers a rowboat, with no price agreed and no purchase made.',
   S08:'The captain asks for help finding the courier tomorrow. Nobody has accepted.',
   S09:'A local guide is considering the same route. There is no agreement to join.',
   S10:'A translator can read the folded notice bearing an unfamiliar script.',
   S11:'A guard has detained a passenger for questioning. The captain is elsewhere.',
   S12:'The boat seller made an offer. No agreement has been reached.',
   E01:'A hidden mechanism may secure the far rail of the footbridge.',
   E02:'The booth lock is intact and could be trapped.',
   E03:'The courier’s tracks lead upstream along the muddy bank.',
   E04:'A loose rope hangs beside a ledge beneath the open window.',
   E05:'A hired scout awaits instructions beside a path with a bend and a sheltered return route.',
   E06:'A scratched inscription on the bridge is covered in a strange blue residue.',
   E07:'The wounded dog growls as anyone approaches its shelter.',
   E08:'There is a dry campsite just beyond the bridge.',
   E09:'Two horses are tethered on shore. The free ferry is leaving for the opposite bank.',
   E10:'A teacher at the workshop is demonstrating rope making.',
   E11:'The path leads back to a ruin visited three days ago. The route is open.',
   E12:'There is an unanswered offer to trace the courier. A boat is for sale. No money has changed hands.'
  };
  const card=probe.split(' · ')[0];
  assert.ok(situations[card]);
  s.scene.description=info+' '+situations[card];
  prompt=prompt.replace(/^[“]|[”]$/g,'');
  s.pendingDecision='The watch captain looks up. What do you do?';
 }
 s.id=randomUUID();s.name='Trial '+key;
 db.create(s);db.stopCampaignWork(s.id,s.revision);
 return {id:s.id,prompt,base:s};
}
