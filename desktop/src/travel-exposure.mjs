import {protectionBonus} from './combat-traits.mjs';
import {storageIndex} from './storage.mjs';

// A review or encounter can interrupt an exposed hour. Include outdoor
// waits in that hour without counting them as road progress.
const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const condition=c=>typeof c==='string'?c:c.kind||c.id||c.name;
const fatigue=a=>a?.conditions?.find(c=>condition(c)==='exhaustion');
export const exhaustion=a=>fatigue(a)?.level??0;
export const traveler=(state,id)=>[state.character,...state.party,...state.world.actors].find(a=>a.id===id);

// Level gains belong to the underlying sheet even during a temporary reduction.
export function gainHitPoints(actor,gain){
  const c=fatigue(actor);
  let effective=gain;
  if(c?.normalMax!=null){
    c.normalMax+=gain;
    effective=Math.max(1,Math.floor(c.normalMax/2))-actor.hp.max;
  }
  actor.hp.max+=effective;
  if(actor.hp.current>0)actor.hp.current+=effective;
}
export function gainSpeed(actor,gain){
  const c=fatigue(actor);
  if(c?.normalSpeed!=null){
    c.normalSpeed+=gain;
    actor.speed=c.level>=5?0:Math.floor(c.normalSpeed/2);
  }else actor.speed+=gain;
}

export function tiredRoll(actor,purpose,ability){
  const level=exhaustion(actor);
  if(!level||purpose==='attack')return false; // Attacks combine tactical modifiers at the target.
  if(/save|saving throw|attack/i.test(purpose))return level>=3;
  return !!ability||/check|initiative|escape-grapple|figure-it-out/i.test(purpose);
}

export function changeExhaustion(service,state,actor,delta){
  const existing=fatigue(actor),before=exhaustion(actor);
  need(!existing||Number.isInteger(before)&&before>=1&&before<6,'Verify the existing exhaustion level before changing it.');
  const level=before+delta;
  need(level>=0&&level<=6&&!actor.dead,'Invalid exhaustion change.');
  const c=existing||{id:'exhaustion',kind:'exhaustion'};
  if(before<2&&level>=2){
    need(Number.isInteger(actor.speed),'Verify normal speed before applying exhaustion.');
    c.normalSpeed=actor.speed;
  }
  if(before<4&&level>=4){
    need(actor.hp?.max>0,'Verify maximum HP before applying exhaustion.');
    c.normalMax=actor.hp.max;
  }
  if(level>=2||before>=2){
    need(Number.isInteger(c.normalSpeed),'Verify speed before exhaustion first.');
    actor.speed=level>=5?0:level>=2?Math.floor(c.normalSpeed/2):c.normalSpeed;
    if(level<2)delete c.normalSpeed;
  }
  if(level>=4||before>=4){
    need(Number.isInteger(c.normalMax),'Verify maximum HP before exhaustion first.');
    actor.hp.max=level>=4?Math.max(1,Math.floor(c.normalMax/2)):c.normalMax;
    actor.hp.current=Math.min(actor.hp.current,actor.hp.max);
    if(level<4)delete c.normalMax;
  }
  if(level===6){
    actor.dead=true;
    actor.defeated=true;
    actor.hp.current=0;
    actor.conditions.push('dead');
    service.endConcentration(state,actor);
  }
  if(!level)actor.conditions=actor.conditions.filter(row=>row!==c);
  else {
    c.name='Exhaustion '+level;
    c.level=level;
    if(!existing)actor.conditions.push(c);
  }
  return level;
}

// A completed long rest can recover a level only with actual food and drink.
// The evidence is a fresh, observed local fact, never just a ration debit.
export function recoverExhaustion(service,state,actor,factId){
  if(!factId||!exhaustion(actor))return;
  const fact=state.known.facts.find(f=>f.id===factId&&f.certainty==='observed');
  const at=fact?.provenance?.at;
  const age=at?(state.clock.day-at.day)*1440+state.clock.minute-at.minute:Infinity;
  need(age>=0&&age<=1440&&!actor.exhaustionRecovery?.includes(factId),'Cite new observed food and drink for this rest.');
  (actor.exhaustionRecovery??=[]).push(factId);
  return changeExhaustion(service,state,actor,-1);
}

const exposedMinutes=day=>day.minutes-day.left+(day.outsideMinutes||0);
export function nextExposure(t,day){
  if(!day||t.road?.blocked||!['extreme heat','extreme cold'].includes(t.road?.weather.kind))return Infinity;
  return 60-exposedMinutes(day)%60;
}
export function pauseExposure(state,t,day,resume=null){
  t.pendingExposure={hour:exposedMinutes(day)/60,kind:t.road.weather.kind,at:structuredClone(state.clock),
    ...(resume?{resume}:{})};
  t.status='exposure';
}

export function checkShelter(state,factId){
  const t=state.world.journey,day=t?.days.at(-1);
  if(!Number.isFinite(nextExposure(t,day)))return true;
  if(day.camp==='secure'||state.scene.restContext==='secure')return true;
  if(!factId)return false;
  const fact=state.known.facts.find(f=>f.id===factId&&f.certainty==='observed');
  const when=fact?.provenance?.at;
  need(when&&when.day*1440+when.minute>=day.started.day*1440+day.started.minute&&
    fact.observedLocationId===(state.scene.locationId||state.scene.id),
    'Establish actual shelter or the end of the extreme weather here first.');
  return true;
}

// A roadside wait can complete the hour interrupted by an encounter. It
// does not advance mileage, consume another travel day or erase the stop.
export function accountOutdoorWait(state,minutes,shelterFactId){
  const t=state.world.journey;
  need(!t?.pendingExposure,'Resolve the pending weather exposure before advancing time.');
  if(checkShelter(state,shelterFactId))return;
  const day=t.days.at(-1),left=nextExposure(t,day);
  need(minutes<=left,'Stop after '+left+' minutes for exposure, or cite actual shelter.');
  day.outsideMinutes=(day.outsideMinutes||0)+minutes;
  if(minutes===left)return ()=>{
    pauseExposure(state,t,day,t.status);
    t.version++;
    return {stopForDecision:true,pendingExposure:structuredClone(t.pendingExposure),journeyId:t.id,version:t.version};
  };
}

export function applyFatiguePace(state,t,day){
  if(!t.road||t.road.blocked)return;
  const moving=t.plan.mode==='foot'?t.actorIds:t.plan.mountIds;
  if(!moving?.length)return;
  const slow=moving.some(id=>exhaustion(traveler(state,id))>=2);
  if(!!t.road.fatigue===slow)return;
  t.road.rate*=slow?0.5:2;
  t.road.fatigue=slow;
  const done=t.totalMinutes-t.remaining;
  t.remaining=Math.ceil(t.unitsLeft/t.road.rate);
  t.totalMinutes=done+t.remaining;
  const elapsed=day.minutes-day.left;
  day.left=Math.min(t.plan.dayMinutes-elapsed,t.remaining);
  day.minutes=elapsed+day.left;
  // A scheduled encounter check cannot be moved behind the party.
  if(!day.day&&day.checkAt!=null)day.checkAt=Math.min(day.checkAt,Math.max(elapsed,Math.floor(day.minutes/2)));
  if(t.plan.days!==null&&t.priorDays===undefined)
    t.capDays=day.number+Math.ceil((t.remaining-day.left)/t.plan.dayMinutes);
}

export function savingThrow(service,ctx,id,actor,purpose,ability,dc,disadvantage=false,advantage=false){
  const modifier=actor.saves?.find(row=>row.id===ability)?.modifier;
  need(Number.isInteger(modifier),'Verify the actual '+ability+' saving throw for '+actor.name+' first.');
  if(['str','dex'].includes(ability)&&actor.conditions?.some(c=>['paralyzed','petrified','stunned','unconscious'].includes(condition(c))))
    return {success:false,automatic:true,dc,ability};
  const aura=protectionBonus(ctx,actor);
  return service.draw(ctx,id,purpose,{actorId:actor.id,sides:20,ability,modifier:modifier+aura,dc,
    mode:disadvantage?'disadvantage':advantage?'advantage':'normal',count:disadvantage||advantage?2:1});
}

// A waterskin is a container, not a quantity. Accumulate individual
// drinks before rolling so two travelers cannot spend the same pint.
function waterPlan(state,rows,heat){
  const changes=new Map();
  for(const {water,protection} of rows){
    if(water===undefined)continue;
    need(heat&&protection==='water'&&water&&Object.keys(water).every(k=>['itemId','before','quantity'].includes(k))&&
      typeof water.itemId==='string'&&Number.isSafeInteger(water.quantity)&&water.quantity>0,'Specify measured drinking water for this hour.');
    const index=storageIndex(state.character);
    const candidates=index.goods.filter(g=>g.id===water.itemId);
    const item=candidates[0];
    need(candidates.length===1&&Array.isArray(state.character.inventory)&&!item.equipped&&!item.unlimited&&
      /^water \((?:pint|gallon)\)$/i.test(item.name)&&Number.isSafeInteger(item.quantity)&&item.quantity===water.before,
      'Use a verified stack of water measured by pint or gallon with its current count.');
    const seen=new Set();
    for(let x=item;x;x=index.bags.get(index.parent(x))){
      need(!seen.has(x.id)&&!x.custodyUncertain&&!x.referenceOnly&&(!x.custody||x.custody==='carried'),
        'The water must be carried and accessible.');
      seen.add(x.id);
    }
    const left=(changes.get(item)??item.quantity)-water.quantity;
    need(left>=0,'Insufficient drinking water for all travelers.');
    changes.set(item,left);
  }
  return changes;
}

export function resolveExposure(service,ctx,args,t,day,travelers){
  const pending=t.pendingExposure;
  need(pending&&t.status==='exposure'&&Array.isArray(travelers)&&travelers.length===t.actorIds.length&&
    t.actorIds.every(id=>travelers.some(r=>r?.actorId===id)),'Review each traveler exactly once at the current exposure stop.');
  const heat=pending.kind==='extreme heat',type=heat?'fire':'cold';
  const dc=heat?4+pending.hour:10;
  const water=waterPlan(ctx.state,travelers,heat);
  const checks=t.actorIds.map(id=>{
    const actor=traveler(ctx.state,id);
    const row=travelers.find(r=>r.actorId===id);
    const {protection,factId}=row;
    need(Object.keys(row).every(k=>['actorId','protection','factId','water'].includes(k))&&
      ['none','adapted','shelter',...(heat?['water','heavy-clothing']:['cold-gear'])].includes(protection),
      'Specify protection appropriate to these conditions.');
    const observed=ctx.state.known.facts.find(f=>f.id===factId&&f.certainty==='observed');
    if(protection!=='none')need(args.sourceRefs.length||observed,
      'Establish the actual protection or water access with observed evidence or a verified source.');
    if(protection==='water'&&!row.water&&!args.sourceRefs.length){
      const time=observed.provenance?.at;
      const age=time?(pending.at.day-time.day)*1440+pending.at.minute-time.minute:Infinity;
      need(age>=0&&age<60&&observed.observedLocationId===(ctx.state.scene.locationId||ctx.state.scene.id),
        'Verify fresh water access for this hour and location.');
    }
    const automatic=actor.immunities?.includes(type)||actor.resistances?.includes(type)?type+' defense':
      actor.conditionImmunities?.includes('exhaustion')?'immune to exhaustion':
      !['none','heavy-clothing'].includes(protection)?protection:null;
    const heavy=heat&&(protection==='heavy-clothing'||actor.inventory.some(item=>item.equipped&&(
      /\b(medium|heavy)\b/i.test([item.armorCategory,item.armorType,item.armor?.category,item.category].join(' '))||
      /^(?:hide armor|chain shirt|scale mail|breastplate|half plate|ring mail|chain mail|splint|plate)(?: armor)?(?: \+\d+)?$/i.test(item.name))));
    return {row,actor,automatic,heavy};
  });
  const results=checks.map(({row,actor,automatic,heavy})=>{
    const save=automatic?null:savingThrow(service,ctx,args.operationId,actor,'weather-save-'+pending.hour,'con',dc,heavy);
    const level=save&&!save.success?changeExhaustion(service,ctx.state,actor,1):exhaustion(actor);
    return {...row,automatic,save,level};
  });
  for(const [item,left] of water)item.quantity=left;
  const record={...pending,dc,results,basis:args.basis,sourceRefs:structuredClone(args.sourceRefs)};
  (day.exposures??=[]).push(record);
  delete t.pendingExposure;
  applyFatiguePace(ctx.state,t,day);
  return record;
}
