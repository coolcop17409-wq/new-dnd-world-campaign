import {nextDeadline,assertClockAdvance} from './domain-activity.mjs';
import {actorIsPresent,moveTravelers,sceneLocationId,travelRoute} from './local-interaction.mjs';
import {startTravelDay,endTravelDay,checkWindow,hostileWindow,updateTravelConditions,selectRoster,requireTrip as need} from './travel-days.mjs';
import {advanceRoad,roadView} from './road-conditions.mjs';
import {freezeGrouping} from './regional-travel.mjs';
import {nextExposure,pauseExposure,resolveExposure,applyFatiguePace,exhaustion} from './travel-exposure.mjs';
import {prepareHazard,faceHazard} from './travel-hazards.mjs';
import {currentStop,journeyEvidence,consumeEvidence,combatEnd} from './journey-evidence.mjs';
import {materializeRegional} from './regional-creatures.mjs';

const copy=structuredClone;
const now=state=>state.clock.day*1440+state.clock.minute;
export const JOURNEY_GUIDE=`For every overland travel event add journey:{mode:'foot'|'mounted'|'cart',pace:'slow'|'normal'|'fast',region,terrain,exposure:'ordinary'|'authored',risk:'patrolled'|'trade'|'frontier'|'remote'|'monster',days:number|null,dayMinutes?:1..480,mounts?:number,supplyBasis?,conditions?,weatherBasis?,arrivalCamp?:boolean,distanceMiles?,grade?,weather?,ecology?}. Omit only for local movement. Use real route minutes, terrain, load and willing travelers. Ground mounts, shared supplies, changes of weather and risk. Set arrivalCamp for a final roadside night. Null days uses the rolling window. Authored means an actual fixed adventure. Fix regional candidates in the basis before rolling. Never split a trip to change eligibility.
Use easy-ground minutes for the chosen pace. When mileage is established, give distanceMiles at 18/24/30 miles per eight hours for slow/normal/fast. Ordinary mounts have no automatic bonus. Grade normal|difficult|blocked is based on actual footing, cargo and road access. Difficult halves movement once. For weather give {kind,ground,basis} with ground on the same scale, or a supported seasonal {season,basis,table:[{kind,ground,weight}]} totaling 100. Kinds are clear, rain, heavy rain, fog, snow, blizzard, strong wind, storm, extreme heat or extreme cold. Never invent a climate or roll unsourced weather. Use options.sense ordinary-sight|hearing|other on weather-affected Perception checks. Apply travel passive Perception and exposure flags. Stop to adjudicate real hazards.
For ordinary travel supply ecology:{country,continent,habitats,climate,water,facts,worldRefs} from actual geographic evidence. Cite verified source references or known place/fact IDs for worldRefs. Use tokens like forest, hill, coastal, grassland, urban. Climate temperate|warm|cold|arid|tropical|unknown, water none|freshwater|saltwater|unknown, facts e.g. settled, trade, livestock_present, unstable_slope only if established. Missing evidence means manual adjudication. A regional result is private planning. Preserve its family, situation and theme. Resolve motivation and hostility independently. For a nonhostile roster use action roster with grouping:{basis,maxIndividuals:1..20,minIndividuals?,sameFamilyMix:boolean}. For actual hostility supply grouping on hostile before severity. Never resize a blocked roster. Verify exact mechanics before revealing or using a roster. The player's decision always governs their own response.
Resume with record_fiction {kind:'journey',id,version,action:'advance'|'camp'|'hostile'|'resolve'|'roster'|'reopen',shelter?:'secure'|'exposed',eventId?}. At review resolve due work first. At camp account for evening with real time, establish shelter, use camp once, then actual rest or other elapsed activity. Secure needs evidence. Next advance after the night may include change:{region?,terrain?,risk?,conditions?,weatherBasis?,weather?,grade?,ecology?} only for grounded changes, keeping the existing itinerary. For blocked ground, establish actual clearance then reopen with eventId and observed change, never reroll. A random hit stops movement. Present the observable situation and choices, use actual detection and avoidance. Use hostile only for established hostility before combat. Use journey.stop for the current interruption. Only a recorded response to that exact interruption counts. Supply journeyOutcome:{id:stop.id,version:stop.version,toId:stop.toId,kind} on the attempt, dialogue or discovery as it happens. Never label an unrelated event as evidence. Use an attempt by a traveler with subjectId:stop.id for engage (actual confrontation before hostile), detour (successful avoidance for the party), or cleared (successful route clearance). For hostile NPC dialogue addressed to the player use threat. For negotiated passage, first record a successful parley attempt by the player with the actual disclosed speaker as subjectId, then that speaker's public dialogue granting passage with kind passage and requestEventId in journeyOutcome. For observed-clear record an observed fact discovery. Both cleared and observed-clear require journeyOutcome.change identical to the grounded weather or grade change on reopen. Cite the resulting full eventId once. Old pauses need new observations. If combat occurred, cite its matching combat end. Never assume victory or a rest. No extra random draws.
Count all mounts for feed. Include actual accompanying mount actors with verified regional sheets in actorIds for individual saves. Never invent a sheet from an aggregate count. For carried water consumed in heat, include water:{itemId,before,quantity} per drink from an actual carried stack named Water (pint) or Water (gallon). Before is the count before anyone drinks. Establish the amount and authorization. Never assume a container is full. For a spring, verify current access at this location each hour.
At status exposure, resolve the completed hour before more time passes via action exposure with travelers:[{actorId,protection,factId?}] for every traveler. Protection is none, adapted, shelter, water or heavy-clothing (heat), cold-gear (cold). Anything beyond none needs an observed factId or verified source and actual applicability during the hour. Never retroactively grant protection. Use real water access and worn gear. Time outdoors during travel counts toward the next hour, including waits. Split time at that boundary. For protected waits or rests cite the current observed shelter or changed weather via time.shelterFactId or rest options.shelterFactId. Verify blizzard temperature separately. Long rest options.nourishment maps actor IDs to recent observed fact IDs for actual food and drink consumed for this rest. Rations alone are insufficient.
For actual environmental danger prepare action hazard with plan:{actorIds,type:'fall',feet} or sourced plan:{actorIds,type:'save',ability:'str'|'dex'|'con'|'int'|'wis'|'cha',dc,damage:{count,sides,type},onSave:'none'|'half'}. Fix stakes from terrain and evidence before attempts. Stop for the player's choice. Record one real attempt per exposed traveler using subjectId equal to incident.hazard.id and journeyOutcome kind hazard-response. Succeeded avoids the danger, failed triggers it. Use action face with eventIds from these attempts to apply the effects and close the interruption. Do not double-roll a hazard save or apply the damage twice. For safe avoidance before a plan, resolve with the successful attempt.
Check regional.binding after roster or hostile. For an older pending selection with no binding use action creatures. At source-required keep the selection. Only after reading each approved missing key via reference_2014 this turn, use creatures with sources:[{ref,key,armor?}] matching every missing profile. Where AC depends on conditions, establish base or shield from actual evidence. Never assume active spells or replace missing creatures. Ready actors are hidden at this stop. Read exact keys with reference_2014 for special actions and defenses. Only disclose after observation. For combat use start_local_encounter with the actual IDs and observed positions. Use npc_turn attack for an individual supported attack or multiattack for a verified fixed melee sequence against one target. Pause at each pending Shield choice. Never repeat the original attack after a reaction. Adjudicate other special turns from source with actual action costs. Resolve the incident using the matching combat-end event. Report relevant faces and outcomes without disclosing hidden actors, locations or plans.`;

export function journeyView(state){
  const t=state.world?.journey;
  if(!t)return null;
  return {destination:t.arrival.name,remainingMinutes:t.remaining,travelledMinutes:t.totalMinutes-t.remaining,
    status:t.status,mode:t.plan?.mode||t.mode||'local',day:t.days.length,days:t.capDays??t.plan?.days??null,...roadView(t),
    ...(t.pendingExposure?{exposureHour:t.pendingExposure.hour}:{}),...(t.road?.fatigue?{fatigue:true}:{})};
}

export function journeyContext(state){
  const t=state.world?.journey;
  if(!t)return;
  const day=t.days.at(-1);
  const recent=[...(state.world.journeys||[]),t].flatMap(j=>j.days.filter(d=>d.incident)
    .map(d=>({category:d.incident.category,situation:d.incident.summary}))).slice(-6);
  const exposureIn=nextExposure(t,day);
  return {...journeyView(state),id:t.id,version:t.version,from:t.from,to:t.to,actorIds:copy(t.actorIds),
    ...(t.pendingExposure?{pendingExposure:copy(t.pendingExposure)}:Number.isFinite(exposureIn)?{exposureIn}:{}),
    stop:currentStop(state),plan:copy(t.plan??null),dayRecord:copy(day??null),incident:copy(t.incident??null),recent,
    passivePerception:travelPerception(state,t)};
}

function travelPerception(state,t){
  if(!t.road||t.status==='blocked')return [];
  const moving=['review','paused','encounter','exposure'].includes(t.status)&&t.incident?.phase!=='night';
  const pace=moving?t.road.passivePerceptionModifier:0;
  return [state.character,...state.party,...state.world.actors].filter(a=>t.actorIds.includes(a.id)).map(a=>{
    const modifier=a.skills?.find(r=>r.id==='perception')?.modifier;
    if(!Number.isInteger(modifier))return {actorId:a.id,unknown:true};
    const tired=exhaustion(a)>0;
    const passive=10+modifier+pace-(tired?5:0);
    return {actorId:a.id,passive,ordinarySight:t.road.heavyObscurement?null:passive,
      hearing:passive-(t.road.hearingDisadvantage&&!tired?5:0)};
  });
}

function checkParty(state,trip){
  const actors=[state.character,...state.party,...state.world.actors];
  for(const id of trip.actorIds){
    const a=actors.find(row=>row.id===id);
    need(actorIsPresent(state,a)&&!a.dead&&!a.defeated&&exhaustion(a)<5&&(!a.hp||a.hp.current>0)&&
      !(a.conditions||[]).some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious','dead','grappled','restrained'].includes(c.kind||c.id||c)),
      'Every traveler must be present and able to continue.');
  }
}

function verifyRoute(ctx,t){
  const state=ctx.state;
  if(t.originKind==='source'){
    const route=state.world.sourceRoutes?.[t.routeId];
    const gate=state.world.routeAccess?.[t.from+'->'+t.to];
    need(route?.status==='verified'&&route.from===t.from&&route.to===t.to&&route.travelMinutes===t.totalMinutes&&
      !gate?.blocked&&!gate?.closed&&gate?.open!==false&&!['closed','blocked'].includes(gate?.status),
      'Verify the actual route clearance again before continuing.');
  }else{
    const edge=travelRoute(state,ctx.content,t.to,{origin:t.from,freeform:t.originKind==='chat',minutes:t.minutes});
    need(!edge||!edge.waterHatch&&edge.minutes===t.minutes,'The established route has changed. Review it before continuing.');
  }
}

function complete(ctx,t){
  const state=ctx.state;
  const day=t.days.at(-1);
  if(day)endTravelDay(state,t,day);
  if(!t.arrived)arrive(ctx,t);
  t.status='arrived';
  (state.world.journeys??=[]).push(t);
  delete state.world.journey;
}

function arrive(ctx,t){
  const state=ctx.state;
  moveTravelers(state,t.actorIds,t.to,{locatePlayer:t.originKind!=='scripted'});
  state.scene=copy(t.arrival);
  t.arrived=copy(state.clock);
  if(t.originKind==='source'){
    const route=state.world.sourceRoutes[t.routeId];
    route.status='traversed';
    route.traversal={requestId:ctx.request.requestId,actorIds:copy(t.actorIds),at:copy(state.clock)};
    state.travel??=copy(state.liveState.travel||{});
    state.travel.lastAcceptedRoute={id:route.id,at:copy(state.clock),minutes:t.totalMinutes};
  }
}

function stopOnRoad(state,t){
  // Consecutive checks at one point share a scene. Once the party travels
  // farther, roadside witnesses and any tactical map belong to the old site.
  const waypoint='journey-'+t.id+'-minute-'+(t.totalMinutes-t.remaining);
  if(t.waypoint===waypoint&&sceneLocationId(state)===waypoint)return;
  t.waypoint=waypoint;
  moveTravelers(state,t.actorIds,waypoint,{locatePlayer:true});
  state.scene={id:t.waypoint,locationId:t.waypoint,name:'On the way to '+t.arrival.name,
    description:'The travelers have stopped along the route.',markers:[],mapId:null,approximate:true,phase:'travel'};
}

function receipt(ctx,t,args,action,started){
  const state=ctx.state,minutes=now(state)-started;
  const completed=t.status==='arrived',day=t.days.at(-1);
  t.version++;
  t.segments.push({at:copy(state.clock),action,minutes,remaining:t.remaining,status:t.status,locationId:sceneLocationId(state),
    requestId:ctx.request.requestId,operationId:args.operationId});
  return {action:t.originKind==='source'?'source-travel-route':'travel',fromId:t.from,
    destination:t.originKind==='chat'?t.arrival.name:t.to,locationId:sceneLocationId(state),
    actorIds:copy(t.actorIds),minutes,completed,remainingMinutes:t.remaining,
    journeyId:t.id,version:t.version,status:t.status,...(state.world.journey===t&&currentStop(state)?{stop:currentStop(state)}:{}),...(t.routeId?{routeId:t.routeId}:{}),
    ...(t.status==='blocked'||t.status==='exposure'||t.status==='encounter'&&!['hostile','roster','creatures'].includes(action)?{stopForDecision:true}:{}),
    ...(t.pendingExposure?{pendingExposure:copy(t.pendingExposure)}:{}),
    ...(action==='exposure'?{exposureResult:copy(day.exposures.at(-1))}:{}),
    ...(t.road?{conditions:roadView(t),weatherFace:t.road.weather.face??null}:{}),
    ...(day&&t.status!=='blocked'?{travelDay:day.number,supplies:copy(day.supplies),dayCheck:copy(day.day??null),
      nightCheck:copy(day.night??null),...(t.incident?{incident:copy(t.incident)}:{})}:{}),
    description:completed?(t.description||state.scene.description):t.status==='blocked'?'The route is impassable. No travel time or supplies were charged.':
      (t.status==='exposure'?'Check weather protection for each traveler.':t.status==='encounter'?'Travel interrupted.':t.status==='camp'?'Choose a campsite.':
       t.status==='overnight'?'Account for the night before continuing.':t.status==='review'?'An independent review is due.':'Travel paused.')+
      ' '+t.remaining+' minutes of travel remain.'};
}

function advance(service,ctx,args,t){
  const state=ctx.state,start=now(state);
  let due=nextDeadline(state,t.remaining,ctx,{allSchemes:true});
  need(due>start,'Review the independent work due now before traveling.','SCHEME_REVIEW_REQUIRED');
  let day=t.days.at(-1);
  if(t.plan&&(!day||day.closed)){
    if(day)need(start>=day.resumeAt,'Account for the actual night before continuing.');
    day=startTravelDay(service,ctx,t);
    if(!day){
      t.status='blocked';
      t.blockedAt=sceneLocationId(state);
      (t.closures??=[]).push({at:copy(state.clock),locationId:t.blockedAt,road:copy(t.road),eventIndex:state.world.events.length});
      return receipt(ctx,t,args,'advance',start);
    }
    delete t.blockedAt;
    due=nextDeadline(state,t.remaining,ctx,{allSchemes:true});
    if(t.days.length>1){
      state.scene.safeLongRest=false;
      state.scene.safeShortRest=false;
      delete state.scene.restContext;
    }
  }
  if(day){
    applyFatiguePace(state,t,day);
    day.checkAt??=Math.floor(day.minutes/2);
    due=nextDeadline(state,t.remaining,ctx,{allSchemes:true});
  }
  const move=n=>{
    if(!n)return;
    if(service.elapse)service.elapse(state,n,ctx);
    else{
      assertClockAdvance(state,n,ctx);
      const end=now(state)+n;
      state.clock={day:Math.floor(end/1440),minute:end%1440};
    }
    t.remaining-=n;
    advanceRoad(t,n);
    if(day)day.left-=n;
  };
  // Pin one check inside the day. A deadline at that instant takes priority.
  const hourAt=start+nextExposure(t,day);
  const end=Math.min(start+(day?.left??t.remaining),due,hourAt);
  if(day&&!day.day){
    const untilCheck=Math.max(0,day.checkAt-(day.minutes-day.left));
    if(start+untilCheck<end){
      move(untilCheck);
      checkWindow(service,ctx,t,day,'day');
    }
  }
  if(!t.incident)move(end-now(state));
  if(!t.incident&&now(state)===hourAt){
    stopOnRoad(state,t);
    pauseExposure(state,t,day);
  }else if(!t.remaining){
    arrive(ctx,t);
    if(t.plan?.arrivalCamp)t.status='camp';
    else complete(ctx,t);
  }else{
    stopOnRoad(state,t);
    t.status=t.incident?'encounter':day?.left===0?'camp':'review';
  }
  return receipt(ctx,t,args,'advance',start);
}

function createLeg(ctx,leg){
  const state=ctx.state;
  need(!state.world.journey,'Finish the active journey before starting another.');
  const id='leg-'+((state.world.journeys?.length||0)+1);
  return {id,version:0,...copy(leg),totalMinutes:leg.minutes,
    remaining:leg.minutes,started:copy(state.clock),days:[],segments:[]};
}

export function beginJourney(service,ctx,args,leg){
  const t=createLeg(ctx,leg);
  checkParty(ctx.state,t);
  if(t.originKind==='source')verifyRoute(ctx,t);
  if(t.plan)t.basis=args.basis||'Established route';
  const result=advance(service,ctx,args,t);
  if(!result.completed)ctx.state.world.journey=t;
  return result;
}

// A special crossing's own adjudicator has already charged the elapsed time.
export function rememberTraversal(ctx,operationId,leg,started){
  const t=createLeg(ctx,leg);
  t.started=started;t.remaining=0;
  complete(ctx,t);
  receipt(ctx,t,{operationId},'crossing',started.day*1440+started.minute);
}

function finishNight(state,t,day){
  endTravelDay(state,t,day);
  day.resumeAt=now(state)+480;
  t.status='overnight';
  Object.assign(state.scene,{restContext:day.camp==='secure'?'secure':'wilderness',safeShortRest:true,safeLongRest:true});
}

export async function continueJourney(service,ctx,args,e,{keys,authorize,record}){
  const state=ctx.state,t=state.world.journey,start=now(state);
  const extras={camp:['shelter'],advance:['change'],reopen:['eventId','change'],hostile:['eventId','grouping'],roster:['grouping'],
    creatures:['sources'],exposure:['travelers'],hazard:['plan'],face:['eventIds'],resolve:['eventId']};
  need(Object.hasOwn(extras,e.action),'Choose a supported journey step.');
  keys(e,['kind','id','version','action',...extras[e.action]],
    ['kind','id','version','action']);
  need(t&&t.id===e.id&&t.version===e.version,'Use the current paused journey and version.','STALE_STATE');
  need(!state.combat&&sceneLocationId(state)===(t.arrived?t.to:t.blockedAt??t.waypoint),'Resolve combat and confirm the party location first.');
  const day=t.days.at(-1);
  const permit=(evidence=null)=>authorize(service,ctx,args,'travel','Adjudicate the selected step of the existing journey.',
    {...e,...(evidence?{observed:copy(evidence)}:{}),fromId:t.from,toId:t.to,actorIds:t.actorIds,remainingMinutes:t.remaining,plan:t.plan||null});
  const report=result=>record(ctx,args,{kind:'journey',...result},'journey');
  need(!t.pendingExposure||e.action==='exposure','Resolve the pending weather exposure first.');
  if(e.action==='advance'||e.action==='reopen'){
    let observed;
    if(e.action==='reopen'){
      need(t.status==='blocked'&&e.change&&!e.change.weather?.table&&
        (!t.plan.weather?.table||e.change.weather),'A closure needs an observed change in the road or weather, without another draw.');
      observed=journeyEvidence(state,e.eventId,'reopen',e.change);
    }else need(['review','paused','overnight'].includes(t.status)&&!t.incident,'Resolve the interruption or camp before continuing.');
    checkParty(state,t);
    verifyRoute(ctx,t);
    await permit(observed);
    if(e.change!==undefined)updateTravelConditions(t,e.change,args.basis);
    if(observed){
      consumeEvidence(state,observed,'reopen');
      t.closures.at(-1).reopenedBy=e.eventId;
    }
    return report(advance(service,ctx,args,t));
  }
  if(e.action==='exposure'){
    need(nextDeadline(state,1,ctx,{allSchemes:true})>start,'Review the work due before resolving exposure.','SCHEME_REVIEW_REQUIRED');
    await permit();
    const resume=t.pendingExposure?.resume;
    resolveExposure(service,ctx,args,t,day,e.travelers);
    if(resume)t.status=resume;
    else if(!t.remaining){
      if(t.plan.arrivalCamp){arrive(ctx,t);t.status='camp';}
      else complete(ctx,t);
    }else t.status=day.left?'paused':'camp';
  }else if(e.action==='hazard'){
    prepareHazard(ctx,args,t,e.plan);
  }else if(e.action==='face'){
    need(t.incident?.hazard&&Array.isArray(e.eventIds),'Use the pending hazard attempts.');
    const attempts=e.eventIds.map(id=>journeyEvidence(state,id,'face'));
    await permit(attempts);
    faceHazard(service,ctx,args,t,e.eventIds);
    for(const attempt of attempts)consumeEvidence(state,attempt,'face');
    day.incident={...t.incident,summary:args.basis};
    delete t.incident;
    if(day.incident.phase==='night')finishNight(state,t,day);
    else t.status='paused';
  }else if(e.action==='creatures'){
    materializeRegional(state,t,{sources:e.sources,evidence:ctx.evidence.sources,basis:args.basis,requestId:ctx.request.requestId});
  }else if(e.action==='roster'){
    const region=t.incident?.regional;
    need(region?.requiresRoster&&!region.blocked&&!t.incident.severity&&region.hostility!=='hostile',
      'An eligible nonhostile regional situation is required.');
    freezeGrouping(state,t,e.grouping);
    selectRoster(service,ctx,t,day);
  }else if(e.action==='camp'){
    need(t.status==='camp'&&!day.night&&['secure','exposed'].includes(e.shelter),'Establish a real camp after this travel day.');
    need(state.clock.minute>=1080||state.clock.minute<=240,'Account for actual evening activity before settling the night.');
    need(e.shelter!=='secure'||state.scene.restContext==='secure'||args.sourceRefs.length,'A secure night needs evidence of protected shelter.');
    need(nextDeadline(state,1,ctx,{allSchemes:true})>start,'Review independent work before the night check.','SCHEME_REVIEW_REQUIRED');
    await permit();
    day.camp=e.shelter;
    day.campBasis=args.basis;
    checkWindow(service,ctx,t,day,'night');
    if(t.incident)t.status='encounter';
    else finishNight(state,t,day);
  }else{
    need(t.incident&&['hostile','resolve'].includes(e.action),'Choose an actual unresolved encounter.');

    need(!t.incident.hazard,'Resolve the prepared hazard with actual traveler attempts first.');
    const battle=!!t.incident.combatId;
    need(!battle||e.action==='resolve','Only a matching combat end can settle this interruption.');
    const event=battle?combatEnd(state,e.eventId):journeyEvidence(state,e.eventId,e.action);
    await permit(event);
    if(e.action==='hostile'){
      need(['creature','dangerous group','social'].includes(t.incident.category)&&['attempt','dialogue'].includes(event.kind),
        'Only an established hostile encounter needs severity.');
      need(!t.incident.regional?.blocked&&t.incident.regional?.hostility!=='nonhostile',
        'Preserve the drawn situation. A later escalation needs independent adjudication.');
      freezeGrouping(state,t,e.grouping);
      hostileWindow(service,ctx,t,day,event.id);
      consumeEvidence(state,event,e.action);
    }else{
      consumeEvidence(state,event,e.action);
      day.incident={...t.incident,eventId:event.id,summary:args.basis};
      delete t.incident;
      if(day.incident.phase==='night')finishNight(state,t,day);
      else t.status='paused';
    }
  }
  if(!t.remaining&&t.status==='overnight')complete(ctx,t);
  return report(receipt(ctx,t,args,e.action,start));
}
