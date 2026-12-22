import {monster2014} from './srd-2014.mjs';
import {incapacitated,conditionName} from './combat-integrity.mjs';
import {canHear,canSpeak} from './knowledge-boundaries.mjs';
import {movementCost} from './mechanics-v5.mjs';
import {savingThrow} from './travel-exposure.mjs';

const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'UNSUPPORTED_ACTION'})};
const has=(actor,name)=>actor.conditions?.some(c=>conditionName(c)===name);

function verifiedMouthers(ctx,s){
 const c=s.combat;
 if(!ctx?.moutherTurns||!c||s.sourceImport||s.scene.approximate!==false)return [];
 const foes=s.world.actors.filter(x=>x.regionalRef==='Gibbering Mouther|MM'&&!x.defeated&&x.hp?.current>0&&
  c.order.some(o=>o.id===x.id)&&s.known.actors.some(k=>k.id===x.id));
 if(!foes.length)return [];
 const ref=monster2014('Gibbering Mouther|MM',2);
 return foes.filter(foe=>ref&&foe.sourceReferences?.some(r=>r.key===ref.reference.key&&r.sha256===ref.reference.sha256)&&
   ref.row.special_abilities.every(f=>foe.features?.some(x=>x.name===f.name&&x.description===f.desc)));
}

// Use current positions when walking. The start-of-turn saves instead
// depend on the earlier positions and are staged once per budget.
export function moutherTerrain(ctx,s){
 const scale=s.scene.coordinateScale||s.scene.feetPerCell;
 const centers=verifiedMouthers(ctx,s).map(a=>s.scene.markers.find(m=>m.id===a.id)).filter(m=>m&&!m.z);
 return p=>!!scale&&!p.z&&centers.some(q=>Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))*scale<=10);
}

// Capture the actual start position once. Never infer a past trigger just
// from loading a save, moving closer later, or changing conversation.
export function stageMouther(service,ctx,s){
 const c=s.combat,activeId=c?.order[c.index]?.id;
 const a=activeId===s.character.id?s.character:ctx?.turnTraits&&s.party.find(x=>x.id===activeId&&x.recruitId);
 if(!ctx?.moutherTurns||!c||s.sourceImport||!a||a.hp?.current<=0||s.scene.approximate!==false)return;
 const foes=verifiedMouthers(ctx,s);
 const active=[];
 for(const foe of foes){
  const p=s.scene.markers.find(m=>m.id===a.id),q=s.scene.markers.find(m=>m.id===foe.id),scale=s.scene.coordinateScale||s.scene.feetPerCell;
  if(!p||!q||!scale)continue;
  const feet=Math.max(Math.abs(q.x-p.x)*scale,Math.abs(q.y-p.y)*scale,Math.abs((p.z||0)-(q.z||0)));
  const ground=feet<=10&&!(p.z||q.z)&&!has(a,'flying');
  const noise=feet<=20&&canHear(a)&&canSpeak(foe)&&!incapacitated(foe)&&!has(foe,'blinded')&&
   c.order.some(({id})=>{
    if(id===foe.id)return false;
    const other=[s.character,...s.party,...s.world.actors].find(x=>x.id===id),m=s.scene.markers.find(x=>x.id===id);
    return other&&other.visible!==false&&m&&m.visible!==false&&!has(other,'invisible')&&service.clearLine(s,q,m,ctx);
   });
  if(ground||noise)active.push({id:foe.id,ground,noise:!!noise});
 }
 if(active.length)c.budgets[a.id].moutherStart=active;
}
export function checkMoutherAction(s,action,command){
 const b=s.combat?.budgets?.[s.character.id];
 if(!b)return;
 if(b.moutherStart)need(action==='turn-start','Use resolve_action turn-start before voluntary actions. Do not roll the saves separately.');
 else need(action!=='turn-start','No pending start checks on this turn.');
 if(b.moutherOpportunity)need(false,'Resolve the pending Gibbering Mouther opportunity with mouther-bite or mouther-pass.');
 if(b.compulsoryTarget&&b.attacksRemaining===1){
  need(action==='attack','Resolve the compulsory melee attack before passing the turn.');
  const weapon=s.character.attacks.find(x=>x.id===command?.attackId);
  need(weapon&&command.targetId===b.compulsoryTarget&&!weapon.ranged&&
   (weapon.unarmed||s.character.inventory.some(i=>i.id===weapon.itemId&&i.equipped===true)),'Use the selected legal melee attack against the compulsory target.');
  return;
 }
 if(b.gibbering)need(action==='end-turn','Gibbering prevents voluntary actions for this turn. Resolve the saved compulsory result first.');
 if(b.aberrantGround)need(!['stand-up','move','dash','wind-dash','cunning-dash'].includes(action),'Aberrant Ground reduced speed to zero this turn.');
}

// Record the direction before checking the route. Stopping at a hazard
// or a possible reaction never grants a second direction roll.
function compulsoryWalk(service,ctx,id,a,b,resume=null){
 const s=ctx.state,map=s.scene,c=s.combat;
 const p=map.markers.find(m=>m.id===a.id);
 if(b.movement<=0||incapacitated(a)||has(a,'restrained')||has(a,'grappled'))
  return {cost:0,stop:'No movement available.'};
 const die=resume?.die??service.draw(ctx,id,'gibbering-direction',{actorId:a.id,sides:8});
 const [direction,dx,dy]=[['north',0,-1],['northeast',1,-1],['east',1,0],['southeast',1,1],['south',0,1],['southwest',-1,1],['west',-1,0],['northwest',-1,-1]][die.total-1];
 const step=map.gridSize,feet=map.feetPerCell,terrain=moutherTerrain(ctx,s);
 const walk={direction,die,cost:0,steps:[]};
 b.gibberingDirection=direction;
 const stop=reason=>({...walk,stop:reason});
 if(!p||p.z||p.visible===false||!Number.isFinite(step)||step<=0||!Number.isFinite(feet)||feet<=0||
    !Number.isFinite(map.gridWidth)||!Number.isFinite(map.gridHeight)||map.hazards?.length||c.hazards?.length||
    a.mounted||a.mountId||has(a,'flying')||a.position&&(p.x!==a.position.x||p.y!==a.position.y||a.position.z))
  return stop('Verify the route before moving.');
 while(b.movement>=feet){
  if(walk.steps.length>=100)return stop('Verify the remaining route.');
  const q={x:p.x+dx*step,y:p.y+dy*step};
  if(q.x<0||q.x>=map.gridWidth||q.y<0||q.y>=map.gridHeight)return stop('Map edge. Verify any further route.');
  if(!service.clearLine(s,p,q,ctx)||map.blockedCells?.some(m=>m.x===q.x&&m.y===q.y))return stop('Blocked route.');
  if(map.markers.some(m=>m.id!==a.id&&m.x===q.x&&m.y===q.y)||[...(map.swimCells||[]),...(map.climbCells||[])].some(m=>m.x===q.x&&m.y===q.y))
   return stop('Verify occupancy or special terrain.');
  const cost=movementCost({feet,difficult:terrain(q)||!!map.difficultCells?.some(m=>m.x===q.x&&m.y===q.y),crawl:!!has(a,'prone')});
  if(b.movement<cost)return stop('Insufficient movement for next square.');
  if(a===s.character){
   try{if(!resume||walk.steps.length)service.checkPlayerExit(ctx,p,q)}
   catch(e){
    if(e.code!=='UNSUPPORTED_ACTION')throw e;
    const foe=ctx.moutherReaction&&c.hostileIds?.length===1&&verifiedMouthers(ctx,s).find(x=>x.id===c.hostileIds[0]);
    const m=foe&&map.markers.find(x=>x.id===foe.id);
    const gap=r=>Math.max(Math.abs(r.x-m.x),Math.abs(r.y-m.y))*feet/step;
    if(m&&!m.z&&m.visible!==false&&foe.visible!==false&&gap(p)<=5&&gap(q)>5&&c.budgets[foe.id]?.reaction===1&&
      !has(a,'invisible')&&!has(foe,'blinded')&&service.clearLine(s,p,m,ctx)&&
      ['T','S','M','Tiny','Small','Medium'].includes(a.size)&&Number.isInteger(a.saves?.find(x=>x.id==='str')?.modifier)){
     b.moutherOpportunity={actorId:foe.id,x:p.x,y:p.y,die};
     walk.reaction='The DM decides now. Use resolve_action with actionId mouther-bite or mouther-pass. No separate roll or effect.';
    }
    return stop('Resolve a possible opportunity attack before leaving reach.');
   }
  }else{
   // A recruit cannot inherit the player's Disengage or Sentinel checks.
   if(!c.hostileIds?.length||c.hostileIds.some(foe=>{
    const m=map.markers.find(x=>x.id===foe),t=s.world.actors.find(x=>x.id===foe);
    if(!t||!m)return true;
    if(t.defeated||incapacitated(t)||!c.budgets[foe]?.reaction)return false;
    const gap=r=>Math.max(Math.abs(m.x-r.x),Math.abs(m.y-r.y))*feet/step;
    return [5,...(t.attacks||[]).filter(x=>!x.ranged).map(x=>x.reach??x.range??5)].some(reach=>gap(p)<=reach&&gap(q)>reach);
   }))return stop('Verify recruit reactions before leaving reach.');
  }
  Object.assign(p,q);a.position={...q};b.movement-=cost;walk.cost+=cost;walk.steps.push(q);
 }
 return stop('Movement used.');
}

// The creature chooses whether to use its own reaction. The player's
// original direction and current square are fixed before that decision.
export function moutherOpportunity(service,ctx,operationId,bite){
 const s=ctx.state,c=s.combat,a=s.character,b=c?.budgets[a.id],hold=b?.moutherOpportunity;
 need(ctx.moutherReaction&&hold&&c.order[c.index]?.id===a.id&&!c.pendingReaction&&[5,6].includes(b.gibbering),
  'No pending Gibbering Mouther opportunity.');
 const foe=verifiedMouthers(ctx,s).find(x=>x.id===hold.actorId);
 const p=s.scene.markers.find(m=>m.id===a.id),q=s.scene.markers.find(m=>m.id===foe?.id);
 const scale=s.scene.coordinateScale||s.scene.feetPerCell;
 need(foe&&c.hostileIds?.length===1&&c.hostileIds[0]===foe.id&&p&&q&&p.x===hold.x&&p.y===hold.y&&
   Math.max(Math.abs(q.x-p.x),Math.abs(q.y-p.y))*scale<=5&&c.budgets[foe.id]?.reaction===1,
   'Verify the original contact before resolving the opportunity.');
 const result={action:bite?'mouther-bite':'mouther-pass',actorId:foe.id,targetId:a.id};
 if(bite){
  need(!incapacitated(foe)&&!has(a,'invisible')&&!has(foe,'blinded')&&service.clearLine(s,p,q,ctx),
   'The mouther cannot make this opportunity attack.');
  const attack={id:'bites',name:'Bites',ranged:false,reach:5,attackBonus:2,damage:{count:5,sides:6,modifier:0,type:'piercing'},onHit:{kind:'prone',ability:'str',dc:10}};
  const roll=service.attackRoll(ctx,operationId,foe,a,attack);
  result.bite=service.applyAttack(ctx,operationId,roll);
  c.budgets[foe.id].reaction=0;
 }
 delete b.moutherOpportunity;
 result.walk=compulsoryWalk(service,ctx,operationId,a,b,hold);
 result.movement=b.movement;
 return result;
}

export function resolveMouther(service,ctx){
 const s=ctx.state,c=s.combat,actorId=c?.order[c.index]?.id;
 const a=actorId===s.character.id?s.character:ctx.turnTraits&&s.party.find(x=>x.id===actorId&&x.recruitId);
 const b=a&&c?.budgets[a.id];
 need(b?.moutherStart?.length&&c.order[c.index]?.id===a.id&&!c.pendingReaction,'No pending start checks on this turn.');
 const id='opening-'+c.round+'-'+a.id,checks=[];
 for(const ability of ['str','wis']){
  if(!b.moutherStart.some(x=>x[ability==='str'?'ground':'noise']))continue;
  need(Number.isInteger(a.saves?.find(x=>x.id===ability)?.modifier),'Verify the actual saving throw before rolling.');
 }
 // Overlapping copies of the same named ability do not stack.
 if(b.moutherStart.some(x=>x.ground)){
  const save=savingThrow(service,ctx,id,a,'aberrant-ground-save','str',10);
  checks.push({trait:'Aberrant Ground',save});
  if(!save.success){b.aberrantGround=true;b.movement=0}
 }
 if(b.moutherStart.some(x=>x.noise)){
  const save=savingThrow(service,ctx,id,a,'gibbering-save','wis',10);
  const check={trait:'Gibbering',save};checks.push(check);
  if(!save.success){
   const die=service.draw(ctx,id,'gibbering-table',{actorId:a.id,sides:8});
   check.die=die;
   check.compulsory=die.total<=4?'Do nothing.':die.total<=6?'Move in a random direction using remaining movement. No action or bonus action.':'Make a melee attack against a random creature in reach, or do nothing if impossible.';
   b.gibbering=die.total;b.reaction=0;b.bonus=0;b.action=0;
   if(ctx.moutherReaction&&die.total>=7&&a===s.character&&!incapacitated(a)){
    const p=s.scene.markers.find(m=>m.id===a.id),scale=s.scene.coordinateScale||s.scene.feetPerCell;
    const actors=[a,...s.party,...s.world.actors];
    const reach=5;
    const targets=c.order.filter(o=>o.id!==a.id).map(o=>actors.find(x=>x.id===o.id)).filter(x=>x&&!x.defeated&&!x.dead);
    const known=targets.every(x=>x.visible!==false&&s.known.actors.some(k=>k.id===x.id)&&s.scene.markers.some(m=>m.id===x.id&&m.visible!==false));
    if(p&&scale&&known&&a.attacks?.some(x=>x.unarmed)&&!a.attacks.some(x=>!x.ranged&&(x.reach??x.range??5)>reach)){
     const eligible=targets.filter(x=>{
      const q=s.scene.markers.find(m=>m.id===x.id);
      return Math.max(Math.abs(q.x-p.x)*scale,Math.abs(q.y-p.y)*scale,Math.abs((q.z||0)-(p.z||0)))<=reach&&service.clearLine(s,p,q,ctx);
     });
     if(eligible.length){
      const pick=eligible.length===1?null:service.draw(ctx,id,'gibbering-target',{actorId:a.id,sides:eligible.length});
      if(pick)check.targetDie=pick;
      check.targetId=b.compulsoryTarget=eligible[(pick?.total??1)-1].id;
      b.attacksRemaining=1;
      check.compulsory='Make exactly one basic melee attack against targetId. Use resolve_action attack with the chosen legal melee attack. Ask only for an unresolved player weapon choice. No extra attacks or voluntary actions.';
     }else check.compulsory='No creature within reach. Do nothing.';
    }
   }
   if(die.total<=4||die.total>=7)b.movement=0;
   else if(ctx.gibberingWalk)check.walk=compulsoryWalk(service,ctx,id,a,b);
  }
 }
 const result={action:'turn-start',actorId:a.id,sources:b.moutherStart,checks,movement:b.movement,
  voluntaryActions:!b.gibbering,requestedActionPerformed:false};
 delete b.moutherStart;
 return result;
}
export const moutherGuide='A verified Gibbering Mouther start is pending. Before any voluntary action, call resolve_action with commandJson {"kind":"action","actionId":"turn-start"}. Use this for each affected recruit too, at the start of their turn before npc_turn. Stop batched orders before a check. An afflicted recruit uses npc_turn wait after any compulsory result. This resolves mandatory saves and any forced d8, with no voluntary action or resource use. Never roll those twice. Read the result before continuing. If speed is zero, do not stand. On a failed Wisdom save follow the compulsory result only, using normal adjudication for a required attack or an unresolved route. If walk is returned, honor its recorded direction, completed steps and stop reason. If walk.reaction is returned, decide independently and immediately use resolve_action with only kind action and actionId mouther-bite or mouther-pass. The calculator resolves attack, damage, knockdown and remaining movement. Never reroll the direction, skip a possible reaction or apply those steps twice. Do not assume consent to any optional follow-up or to end a turn.';
