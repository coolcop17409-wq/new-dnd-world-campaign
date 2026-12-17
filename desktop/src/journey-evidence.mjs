import {isDeepStrictEqual} from 'node:util';
import {actorIsPresent,sceneLocationId} from './local-interaction.mjs';

const need=(ok,message='Cite a subsequent observed event that settles this particular interruption.')=>{
  if(!ok)throw Object.assign(Error(message),{code:'JOURNEY_EVIDENCE_REQUIRED'});
};

// Derived from durable journey state so an older pause can accept new evidence.
// Nothing in an old, untyped event gets promoted to proof on load.
export function currentStop(state){
  const t=state.world.journey;
  if(!t||t.pendingExposure)return null;
  const closure=t.status==='blocked'?t.closures?.at(-1):null;
  const incident=t.status==='encounter'?t.incident:null;
  if(!closure&&!incident)return null;
  const id=closure?t.id+'-closure-'+t.closures.length:t.id+'-day-'+t.days.length+'-'+incident.phase;
  return {id,version:t.version,fromId:t.from,toId:t.to,locationId:closure?t.blockedAt:t.arrived?t.to:t.waypoint,
    category:closure?'closure':incident.category,eventIndex:(closure||incident).eventIndex,
    oppositionIds:incident?.regional?.binding?.actorIds||[]};
}

function recordAt(state,stop,id){
  const matches=state.world.events.slice(stop.eventIndex).filter(e=>e.id===id);
  const event=matches[0];
  need(matches.length===1&&!event.privateToDM&&!event.preparationOnly&&!event.usedByJourney&&
    event.locationId===stop.locationId&&event.journeyOutcome);
  return event;
}

function validate(state,stop,e){
  const t=state.world.journey,incident=t.incident,p=e.journeyOutcome;
  need(stop&&p&&typeof p==='object'&&stop.locationId===sceneLocationId(state)&&
    p.id===stop.id&&p.version===stop.version&&p.toId===stop.toId&&!state.combat&&!incident?.combatId);
  const road=stop.category==='closure';
  const allowed=['id','version','toId','kind',...(road?['change']:[]),...(p.kind==='passage'?['requestEventId']:[])];
  need(Object.keys(p).every(k=>allowed.includes(k)));
  const player=state.character.id;
  const attempt=e.kind==='attempt'&&t.actorIds.includes(e.actorId)&&['failed','succeeded'].includes(e.outcome);
  const success=attempt&&e.outcome==='succeeded';
  const opponent=id=>{
    const actor=state.world.actors.find(a=>a.id===id);
    return actor&&!t.actorIds.includes(id)&&actorIsPresent(state,actor)&&!actor.defeated&&!actor.dead&&
      (!stop.oppositionIds.length||stop.oppositionIds.includes(id));
  };
  if(road){
    need(p.change&&Object.keys(p.change).length&&Object.keys(p.change).every(k=>['weather','grade'].includes(k))&&
      (!p.change.weather||!p.change.weather.table&&p.change.weather.ground!=='blocked')&&p.change.grade!=='blocked'&&
      (t.road.grade!=='blocked'||p.change.grade)&&(t.road.weather.ground!=='blocked'||p.change.weather));
    need(p.kind==='cleared'&&success&&e.subjectId===stop.id||
      p.kind==='observed-clear'&&e.kind==='discovery'&&e.subject==='fact'&&e.certainty==='observed',
      'Reopening needs a successful route clearance or an observed change at this closure.');
    return;
  }
  if(incident.hazard){
    need(p.kind==='hazard-response'&&attempt&&incident.hazard.plan.actorIds.includes(e.actorId)&&e.subjectId===incident.hazard.id);
    return;
  }
  if(p.kind==='detour'){
    need(success&&e.subjectId===stop.id,'A detour requires a successful traveler attempt against this interruption.');
    return;
  }
  need(['creature','dangerous group','social'].includes(stop.category));
  if(p.kind==='engage'){
    need(!incident.severity&&attempt&&e.subjectId===stop.id&&incident.regional?.hostility!=='nonhostile');
    return;
  }
  if(p.kind==='parley'){
    need(success&&opponent(e.subjectId)&&state.known.actors.some(a=>a.id===e.subjectId));
    return;
  }
  need(e.kind==='dialogue'&&e.audienceIds.includes(player)&&opponent(e.speakerId));
  if(p.kind==='threat'){need(!incident.severity&&incident.regional?.hostility!=='nonhostile');return;}
  need(p.kind==='passage'&&typeof p.requestEventId==='string');
  const request=recordAt(state,stop,p.requestEventId);
  need(request.journeyOutcome.kind==='parley'&&request.subjectId===e.speakerId&&request.actorId===player);
  validate(state,stop,request);
}

export function validateJourneyOutcome(state,event){
  if(event.journeyOutcome===undefined)return;
  const stop=currentStop(state);
  validate(state,stop,event);
}

export function journeyEvidence(state,id,action,change){
  const stop=currentStop(state);
  need(stop);
  const event=recordAt(state,stop,id);
  validate(state,stop,event);
  const p=event.journeyOutcome;
  if(action==='reopen')need(['cleared','observed-clear'].includes(p.kind)&&isDeepStrictEqual(change,p.change),
    'Use the exact observed clearance and road change.');
  else if(action==='hostile')need(['engage','threat'].includes(p.kind));
  else if(action==='face')need(p.kind==='hazard-response');
  else need(action==='resolve'&&['detour','passage'].includes(p.kind));
  return event;
}

export function consumeEvidence(state,event,action){
  const stop=currentStop(state);
  const stamp={id:stop.id,version:stop.version,action};
  const request=event.journeyOutcome?.requestEventId;
  if(request)recordAt(state,stop,request).usedByJourney=stamp;
  event.usedByJourney=stamp;
}

export function combatEnd(state,id){
  const t=state.world.journey,incident=t.incident;
  const end=state.world.events.slice(incident.eventIndex).find(e=>e.id===id);
  const encounter=state.world.encounters.find(r=>r.id===incident.combatId);
  const definition=state.world.localEncounters?.find(r=>r.id===incident.combatId);
  need(end?.kind==='combat-end'&&end.encounterId===incident.combatId&&!end.privateToDM&&!end.preparationOnly&&
    !end.usedByJourney&&encounter?.status==='resolved'&&definition?.regional&&
    definition.actualLocationId===sceneLocationId(state)&&end.resolution===(encounter.resolution??'defeat'),
    'Use the matching combat end from this interruption.');
  return end;
}
