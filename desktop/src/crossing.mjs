// A selected water-hatch journey is an actual attempt, never a prepared success.
// The caller supplies the runtime's immutable dice receipts and fictional clock.
import {actorIsPresent} from './local-interaction.mjs';
import {assertClockAdvance} from './domain-activity.mjs';
const copy=value=>structuredClone(value);
const need=(value,message,code='INVALID_ACTION')=>{if(!value)throw Object.assign(new Error(message),{code});};
const condition=value=>typeof value==='string'?value:value.kind;
const able=actor=>actor&&actor.hp.current>0&&!actor.defeated&&!(actor.conditions||[]).some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(condition(c)));
const known=(state,id)=>state.known.actors.some(a=>a.id===id)||(state.party||[]).some(a=>a.id===id);
const actor=(state,id)=>(state.party||[]).find(a=>a.id===id)||state.world.actors.find(a=>a.id===id);
const minute=clock=>clock.day*1440+clock.minute;

export function attemptWaterCrossing(ctx,operationId,route,helpers){
 const {state,request}=ctx,command=request.command,definition=route.waterHatch;
 need(command.kind==='action'&&command.actionId==='travel'&&command.options?.approach==='water-hatch','Choose this water-hatch crossing explicitly.','ACTION_AUTHORITY_REQUIRED');
 need(!state.combat,'A skiff crossing cannot bypass an active combat.');
 need(definition&&((route.from===state.scene.id&&route.to===command.locationId)||(route.bidirectional!==false&&route.to===state.scene.id&&route.from===command.locationId)),'This is not the prepared water-hatch route.');
 need(state.known.facts.some(f=>f.id===route.alternativeAccessFactId)&&state.known.locations.some(l=>l.id===command.locationId),'The route and destination must actually be disclosed.');
 need(able(state.character),'You cannot manage the crossing while incapacitated.');
 need(command.options.guideId===definition.ownerActorId,'Choose the actual owner and guide for this crossing.','ACTION_AUTHORITY_REQUIRED');
 const guide=actor(state,definition.ownerActorId);
 need(able(guide)&&known(state,guide.id)&&actorIsPresent(state,guide),'The able, known guide must actually be at the departure point.');
 need(state.world.relationships?.[guide.id]?.crossingReady===true,'The guide has not actually agreed to this crossing.');
 need(Array.isArray(definition.requiredItemIds)&&definition.requiredItemIds.length===2&&definition.requiredItemIds.includes(definition.transportId),'The prepared transport requirements are incomplete.');
 for(const itemId of definition.requiredItemIds){const item=guide.inventory?.find(i=>i.id===itemId);need(item&&Number.isSafeInteger(item.quantity)&&item.quantity>=1&&item.serviceable===true,'The actual skiff and secured line must both be available and serviceable.');}
 const escortIds=command.options.escortIds||[];
 need(Array.isArray(escortIds)&&new Set(escortIds).size===escortIds.length&&!escortIds.includes(guide.id)&&!escortIds.includes(state.character.id),'Choose each additional passenger once.');
 need(Number.isSafeInteger(definition.capacity)&&2+escortIds.length<=definition.capacity,'The selected party exceeds the skiff’s prepared passenger capacity.');
 for(const id of escortIds){const person=actor(state,id);need(able(person)&&known(state,id)&&actorIsPresent(state,person)&&state.world.relationships?.[id]?.escortReady===true,'Each passenger must actually be present, able, and willing to accompany you.');}
 assertClockAdvance(state,definition.minutes,ctx);
 const challenge=definition.check,skill=state.character.skills.find(s=>s.id===challenge?.skill);
 need(skill&&Number.isSafeInteger(skill.modifier)&&Number.isSafeInteger(challenge.dc)&&challenge.dc>=0&&challenge.dc<=40,'The prepared crossing check is unavailable.');
 need(Number.isSafeInteger(definition.minutes)&&definition.minutes>0&&definition.minutes<=60,'The crossing duration is uninitialized.');
 const prior=(state.world.crossings||[]).findLast(c=>c.routeId===route.id&&c.from===state.scene.id);
 need(!prior||prior.completed||Number.isSafeInteger(definition.retryAfterMinutes)&&minute(state.clock)>=minute(prior.at)+definition.retryAfterMinutes,'The same tide and approach remain unsafe; wait the prepared interval before a new crossing attempt.');
 // Fix means, passenger consent, DC, and modifier before asking for or executing RNG.
 const roll=helpers.draw(operationId,`water-hatch-${route.id}`,{actorId:state.character.id,sides:20,count:1,modifier:skill.modifier,dc:challenge.dc});
 helpers.elapse(definition.minutes);
 const completed=roll.success===true,entry={routeId:route.id,from:state.scene.id,to:command.locationId,completed,safe:completed,guideId:guide.id,passengerIds:[state.character.id,guide.id,...escortIds],requestId:request.requestId,operationId,roll:copy(roll),at:copy(state.clock)};
 state.world.crossings ||= [];state.world.crossings.push(entry);
 return {action:'water-crossing',approach:'water-hatch',status:completed?'completed':'held-at-departure',completed,minutes:definition.minutes,skillId:skill.id,roll,
  ...(completed?{destination:command.locationId,passengerIds:[guide.id,...escortIds]}:{description:definition.onFailure||'The crossing is incomplete; everyone remains at the departure point.'})};
}
