import {isDeepStrictEqual} from 'node:util';
import {monster2014} from './srd-2014.mjs';
import {creatureInstance} from './regional-creatures.mjs';
import {conditionName,incapacitated} from './combat-integrity.mjs';
import {breathProfile} from './monster-breath.mjs';

const fail=message=>{throw Object.assign(Error(message),{code:'UNSUPPORTED_ACTION'})};
const requireMove=(ok,message)=>{if(!ok)fail(message)};
const known=new Map([
 ['Swarm of Rats|MM','swarm-bites'], ['Imp|MM','sting'], ['Couatl|MM','constrict'],
 ['Giant Constrictor Snake|MM','constrict'],['Wight|MM','swords'],
 ['Mimic|MM','elemental-bite'],['Hell Hound|MM','elemental-bite'],['Green Dragon Wyrmling|MM','elemental-bite'],
 ['Ochre Jelly|MM','acid-pseudopod'],['Young White Dragon|MM','bite-claws']
]);
export function creatureChoice(a,requested=null){
 const action=known.get(a?.regionalRef);
 if(!action||!a.localFiction)return;
 const ref=monster2014(a.regionalRef,a.cr===0.25?'1/4':a.cr,{conditional:true});
 if(!ref||!a.sourceReferences.some(r=>isDeepStrictEqual(r,ref.reference)))return;
 const original=creatureInstance(ref,a.regionalRef,a.id,a.locationId,0);
 if(!isDeepStrictEqual(original.features,a.features)||!isDeepStrictEqual(original.attacks,a.attacks))return;
 const feature=name=>original.features.find(f=>f.name===name)?.description;
 const attack={id:action,name:action,range:5,ranged:false};
 if(action==='swords'){
   if(!feature('Multiattack')?.startsWith('The wight makes two longsword attacks')||
      !feature('Longsword')?.includes('if used with two hands')||!feature('Sunlight Sensitivity'))return;
   const match=/^swords-(one|two)-(sun|shade)$/.exec(requested);
   if(!match)return requested?undefined:{action:'swords-one-sun, swords-one-shade, swords-two-sun or swords-two-shade',sequence:[{name:'Longsword twice, choose grip and light. No Life Drain.'}]};
   const sword={...attack,id:requested,name:'Longsword',attackBonus:4,sunlight:match[2]==='sun',
     damage:{dice:match[1]==='two'?'1d10+2':'1d8+2',type:'slashing'}};
   return {action:requested,sequence:[sword,sword]};
 }
 if(action==='constrict'){
   const couatl=a.regionalRef==='Couatl|MM';
   const dc=couatl?15:16;
   if(!feature('Constrict')?.includes('escape DC '+dc)||!feature('Constrict').includes('restrained'))return;
   return {action,sequence:[{...attack,name:'Constrict',attackBonus:6,range:couatl?10:5,bind:{dc,limited:couatl},
     damage:{dice:couatl?'2d6+3':'2d8+4',type:'bludgeoning'}}]};
 }
 if(action==='swarm-bites'){
   if(!feature('Swarm')?.includes("occupy another creature's space")||!feature('Bites')?.includes("one target in the swarm's space"))return;
   return {action,sequence:[{...attack,name:'Bites',attackBonus:2,damage:{dice:a.hp.current*2<=a.hp.max?'1d6':'2d6',type:'piercing'}}]};
 }
 if(action==='sting'){
   if(!feature('Sting (Bite in Beast Form)')?.includes('DC 11 Constitution saving throw'))return;
   return {action,sequence:[{...attack,name:'Sting',attackBonus:5,damage:{dice:'1d4+3',type:'piercing'},onHit:{kind:'poison',ability:'con',dc:11,count:3,sides:6}}]};
 }
 const name=action==='acid-pseudopod'?'Pseudopod':'Bite';
 // Anchor the whole printed attack. A further rider, such as permanent
 // damage to armor, cannot be silently dropped.
 const parts=/^Melee Weapon Attack: \+(\d+) to hit, reach (\d+) ft\., one (?:target|creature)\. Hit: \d+ \((\d+d\d+(?: \+ \d+)?)\) (\w+) damage plus \d+ \((\d+)d(\d+)\) (\w+) damage\.$/.exec(feature(name));
 if(!parts)return;
 const sequence=[{...attack,name,attackBonus:+parts[1],range:+parts[2],
   damage:{dice:parts[3].replaceAll(' ',''),type:parts[4]},
   secondary:{count:+parts[5],sides:+parts[6],type:parts[7]}}];
 if(action==='bite-claws'){
   const claw=original.attacks.find(x=>x.name==='Claw');
   if(!claw||feature('Multiattack')!=='The dragon makes three attacks: one with its bite and two with its claws.')return;
   sequence.push(claw,claw);
 }
 return {action,sequence};
}

export function strikeGuide(s){
 if(!s.combat||s.sourceImport)return '';
 const choices=[];
 for(const a of s.world.actors){
   if(!s.combat.hostileIds.includes(a.id)||a.defeated||!s.known.actors.some(k=>k.id===a.id)||a.visible===false||
      !s.scene.markers.some(m=>m.id===a.id&&m.visible!==false))continue;
   const move=creatureChoice(a);
   const breath=breathProfile(a,true);
   if(breath)choices.push({actor:a.id,action:'breath',cone:breath.feet,save:breath.ability||'dex',dc:breath.dc,
     type:breath.type,ready:!a.resources?.some(r=>r.id==='breath-weapon'&&!r.current),
     aim:'Choose a visible enemy for the cone axis. All affected saves, shared damage and recharge tracked locally.'});
   if(move)choices.push({actor:a.id,action:move.action,strikes:move.sequence.map(x=>x.name),
      ...(move.action==='constrict'?{effect:'On hit, grapple and restrain a free eligible target. Separate escape check ends both.'}:{})});
 }
 return choices.length?'\nVerified combat_orders and npc_turn action strings: '+JSON.stringify(choices)+'. Use the listed action for these attacks. The engine includes all damage types, critical dice and poison saves. swarm-bites also moves the adjacent swarm into the target space if safe. bite-claws is the full three attacks against one adjacent opponent. Select other tactics as the scene warrants.':'';
}

export function canConstrict(s,a,t,bind){
 requireMove(!bind.limited||['T','S','M','Tiny','Small','Medium'].includes(t.size),'Verify a Medium or smaller target.');
 requireMove(!t.grappledBy&&!t.conditions.some(x=>['restrained','grappled'].includes(conditionName(x)))&&
   ![s.character,...s.party,...s.world.actors].some(x=>x.grappledBy?.actorId===a.id)&&
   !t.conditionImmunities?.some(k=>['grappled','restrained'].includes(k)),
   'Check existing restraints, immunities and occupied coils before using Constrict.');
}
export function releaseGrip(a){
 const grip=a.grappledBy;
 if(!grip)return;
 a.conditions=a.conditions.filter(x=>grip.constrict===1?
   !(x?.constrictSource===grip.actorId&&['grappled','restrained'].includes(conditionName(x))):conditionName(x)!=='grappled');
 delete a.grappledBy;
}
export function releaseCoils(s,source){
 for(const target of [s.character,...s.party,...s.world.actors]){
   if(target.grappledBy?.constrict===1&&target.grappledBy.actorId===source.id)releaseGrip(target);
 }
}

// The swarm can share a space, but reaching it still costs movement and
// cannot bypass an opportunity, obstruction, three-dimensional route or hazard.
export function enterSpace(service,ctx,actor,target,{actorById,opposedActors}){
 const s=ctx.state,c=s.combat,m=s.scene,b=c.budgets[actor.id];
 const from=service.position(s,actor.id),to=service.position(s,target.id);
 const scale=m.coordinateScale||m.feetPerCell;
 const gap=(p,q)=>Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))*scale;
 requireMove(m.approximate===false&&!from.z&&!to.z&&scale>0&&service.clearLine(s,from,to,ctx),'Verify swarm elevation, range and path.');
 if(!gap(from,to))return;
 requireMove(gap(from,to)===5&&b.movement>=10&&actor.speed>0&&
   !actor.conditions.some(x=>['grappled','restrained','prone'].includes(conditionName(x)))&&
   !m.blockedCells?.some(p=>p.x===to.x&&p.y===to.y)&&!m.hazards?.length,
   'The swarm needs a legal adjacent step and ten feet of movement.');
 for(const {id}of c.order){
   if(id===target.id||id===actor.id||!opposedActors(s,actor.id,id))continue;
   const other=actorById(s,id),point=service.position(s,id);
   if(incapacitated(other)||c.budgets[id]?.reaction===0)continue;
   const reach=Math.max(5,...other.attacks.filter(x=>!x.ranged).map(x=>x.reach||x.range||5));
   requireMove(gap(from,point)>reach||gap(to,point)<=reach,'Resolve the possible opportunity attack before moving the swarm.');
 }
 from.x=to.x;from.y=to.y;actor.position={x:to.x,y:to.y};b.movement-=10;
 return {position:actor.position,cost:10};
}
