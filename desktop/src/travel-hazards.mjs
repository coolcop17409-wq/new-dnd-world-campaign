import {savingThrow,traveler} from './travel-exposure.mjs';
import {sceneLocationId} from './local-interaction.mjs';

const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const fields=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));

export function prepareHazard(ctx,args,t,plan){
  const incident=t.incident;
  need(incident?.category==='hazard'&&!incident.hazard&&!incident.regional?.blocked,
    'Establish one actual environmental hazard at the current interruption.');
  need(Array.isArray(plan?.actorIds)&&plan.actorIds.length&&new Set(plan.actorIds).size===plan.actorIds.length&&
    plan.actorIds.every(id=>t.actorIds.includes(id)),'Choose only distinct exposed travelers.');
  if(plan.type==='fall'){
    need(fields(plan,['type','actorIds','feet'])&&integer(plan.feet,10,10000),'Establish the actual fall height in feet.');
  }else{
    const d=plan.damage;
    need(plan.type==='save'&&fields(plan,['type','actorIds','ability','dc','damage','onSave'])&&
      ['str','dex','con','int','wis','cha'].includes(plan.ability)&&integer(plan.dc,1,40)&&
      ['half','none'].includes(plan.onSave)&&fields(d,['count','sides','type'])&&integer(d.count,1,20)&&
      [4,6,8,10,12].includes(d.sides)&&['acid','bludgeoning','cold','fire','lightning','piercing','poison','slashing','thunder'].includes(d.type)&&
      args.sourceRefs.length,'Use a verified hazard source with exact saving throw, damage dice, type and effect on success.');
  }
  incident.hazard={id:'hazard-'+t.id+'-'+t.days.length,plan:structuredClone(plan),basis:args.basis,
    sourceRefs:structuredClone(args.sourceRefs),eventIndex:ctx.state.world.events.length};
}

export function faceHazard(service,ctx,args,t,eventIds){
  const h=t.incident?.hazard;
  need(h&&!h.results&&Array.isArray(eventIds)&&eventIds.length===h.plan.actorIds.length,
    'Cite one actual attempt against this pending hazard for each exposed traveler.');
  const plan=h.plan,fall=plan.type==='fall';
  const events=ctx.state.world.events.slice(h.eventIndex).filter(e=>eventIds.includes(e.id)&&
    !e.privateToDM&&!e.preparationOnly&&e.kind==='attempt'&&e.subjectId===h.id&&
    e.locationId===sceneLocationId(ctx.state)&&['succeeded','failed'].includes(e.outcome));
  need(plan.actorIds.every(id=>events.some(e=>e.actorId===id)),'Use subsequent attempts by these travelers against this exact hazard.');
  let sharedDamage=null;
  h.results=plan.actorIds.map(actorId=>{
    const actor=traveler(ctx.state,actorId),attempt=events.find(e=>e.actorId===actorId);
    const result={actorId,eventId:attempt.id,avoided:attempt.outcome==='succeeded'};
    if(result.avoided)return result;
    need(actor.hp?.current!=null,'Establish actual HP before resolving environmental damage.');
    if(!fall){
      result.save=savingThrow(service,ctx,args.operationId,actor,'hazard-save',plan.ability,plan.dc);
      if(result.save.success&&plan.onSave==='none')return result;
    }
    const {count,sides,type}=fall?{count:Math.min(20,Math.floor(plan.feet/10)),sides:6,type:'bludgeoning'}:plan.damage;
    // One simultaneous area roll. Falls are individual impacts.
    result.roll=sharedDamage??service.draw(ctx,args.operationId,'hazard-damage',{actorId,sides,count});
    if(!fall)sharedDamage=result.roll;
    const amount=result.save?.success?Math.floor(result.roll.total/2):result.roll.total;
    result.impact=service.damage(ctx,args.operationId,actor,amount,type);
    if(fall&&result.impact.damage>0&&!actor.conditionImmunities?.includes('prone')&&
      !actor.conditions.some(c=>(c.kind||c.id||c)==='prone'))actor.conditions.push('prone');
    return result;
  });
  h.resolvedBy=args.operationId;
}
