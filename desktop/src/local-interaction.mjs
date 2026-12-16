// Local observation and interaction use authored place relationships and routes.
// A nearby candidate is not automatically present, introduced, or an offer.
const fail=(message,code='INVALID_ACTION')=>{throw Object.assign(new Error(message),{code});};
const need=(condition,message,code)=>{if(!condition)fail(message,code);};
const localKinds=new Set(['district','ward','neighborhood','street','site','building','room','area','landmark']);
const normalize=value=>String(value||'').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().replace(/^(?:the|that|this|a|an)\s+/,'');
// Authored starter scenes are keyed by the actual site. Imported scenes
// can have a separate scene identity and linked atlas location.
export const sceneLocationId=state=>state.sourceImport ? state.scene?.locationId||state.scene?.id :
  state.scene?.id||state.scene?.locationId;
const actorById=(state,id)=>(state.party||[]).find(a=>a.id===id)||(state.world.actors||[]).find(a=>a.id===id);
export function actorIsPresent(state,actor) {
  if(!actor||actor.absent||actor.present===false)return false;
  const current=sceneLocationId(state);
  if(actor.locationId)return actor.locationId===current;
  if(actor.id===state.character?.id)return true;
  if(Array.isArray(state.scene?.present))return state.scene.present.includes(actor.id);
  if((state.scene?.markers||[]).some(m=>m.id===actor.id&&m.visible!==false))return true;
  if(!(state.party||[]).some(a=>a.id===actor.id))return false;
  // A party sheet alone supplies no location in an imported scene.
  if(state.sourceImport && state.liveState?.scene) return state.liveState.scene.id===state.scene?.id &&
    state.liveState.scene.present?.includes(actor.id)===true;
  return true;
}

// Resolve access identically for authored actions and conversational movement.
// An improvised local destination may have no authored edge. It still obeys
// recorded closures, one-way routes and special crossing requirements.
export function travelRoute(state,content,to,{freeform=false,minutes,origin}={}) {
  const from=origin??sceneLocationId(state);
  const route=directRoute(content||{},from,to);
  const access=state.world.routeAccess?.[from+'->'+to];
  const closed=entry=>entry?.open===false||entry?.blocked===true||entry?.closed===true||
    ['closed','blocked'].includes(entry?.status);
  need(!closed(access)&&!closed(route),'This route is blocked. Resolve access before traveling.','UNSUPPORTED_ACTION');
  const source=Object.values(state.world.sourceRoutes||{}).find(r=>(r.from===from||r.from===state.scene.id)&&r.to===to);
  need(!source || !freeform,'Use the source route action and verify its consent and clearance.','UNSUPPORTED_ACTION');
  if(!route) {
    need(freeform && !directRoute(content||{},to,from),'A verified local route is required.','UNSUPPORTED_ACTION');
    return;
  }
  const original=state.world.routeAccess?.[route.from+'->'+route.to];
  need(!closed(original),'This route is blocked. Resolve access before traveling.','UNSUPPORTED_ACTION');
  need(Number.isSafeInteger(route.minutes)&&route.minutes>0&&route.minutes<=1440,'A verified local route is required.','UNSUPPORTED_ACTION');
  if(route.waterHatch) {
    need(!freeform,'Use the actual water crossing attempt for this route.','UNSUPPORTED_ACTION');
    return route;
  }
  const cleared=route.requiresEncounterResolved && (state.world.encounters||[]).some(e=>e.id===route.requiresEncounterResolved&&e.status==='resolved');
  need(route.unobstructed===true || cleared || access?.open===true || original?.open===true,
    'This route needs actual access adjudication before completion.','UNSUPPORTED_ACTION');
  need(!freeform||minutes===route.minutes,'Use the verified travel time for this route.');
  return route;
}

export function moveTravelers(state,ids,to,{locatePlayer=false}={}) {
  const from=sceneLocationId(state);
  for(const actor of [state.character,...(state.party||[]),...(state.world.actors||[])]) {
    if(ids.includes(actor.id)) {
      if(actor!==state.character || actor.locationId || locatePlayer) actor.locationId=to;
      delete actor.position;
    } else if(!actor.locationId && actorIsPresent(state,actor)) actor.locationId=from;
  }
  if(from!==to)for(const [key,agreement] of Object.entries(state.world.localAgreements||{})) {
    if(agreement.kind==='trade' && agreement.sourceLocationId===from) delete state.world.localAgreements[key];
  }
}
function places(content){return new Map([...(content.atlas?.locations||[]),...(content.adventure?.sites||[])].map(p=>[p.id,p]));}
function directRoute(content,from,to){return [...content.adventure?.routes||[],...content.atlas?.routes||[]].find(r=>r.from===from&&r.to===to||r.bidirectional!==false&&r.from===to&&r.to===from);}
function sameLocalArea(from,to,map){
  const a=map.get(from),b=map.get(to);
  if(!a||!b)return false;
  if(b.parentId===a.id)return localKinds.has(a.kind);
  if(a.parentId===b.id)return localKinds.has(b.kind);
  return a.parentId&&a.parentId===b.parentId&&localKinds.has(map.get(a.parentId)?.kind);
}
function safeLocalRoute(route){
  return route?.unobstructed===true&&Number.isSafeInteger(route.minutes)&&route.minutes>0&&route.minutes<=30&&!route.waterHatch&&!route.accessChallenge&&!route.requiresEncounterResolved&&!route.cost&&!route.costCp&&!route.requiredItemIds?.length;
}
/** Scope check only. The DM must still record an actual perceptible basis. */
export function localObservation(state,content,actor) {
  need(actor?.hidden!==true&&actor?.concealed!==true&&!actor?.absent&&actor?.present!==false,'This actor requires an actual discovery before being observed.');
  if(actorIsPresent(state,actor))return {locationId:actor.locationId||sceneLocationId(state),fromLocationId:sceneLocationId(state),present:true};
  const current=sceneLocationId(state),destination=actor?.locationId,map=places(content);
  const route=directRoute(content,current,destination);
  need((state.known.locations||[]).some(p=>p.id===destination),'The nearby location has not been publicly established.');
  need(!state.combat&&sameLocalArea(current,destination,map)&&safeLocalRoute(route),'The actor is not within an established observable local area. A preparation reference does not establish their presence.');
  return {locationId:destination,fromLocationId:current,present:false,destination:map.get(destination)};
}
/** Resolve only accepted public identity/description; never search private NPCs. */
export function resolveObservedActorReference(state,reference) {
  const wanted=normalize(reference);
  if(!wanted||['someone','somebody','anyone','anybody','person','npc','him','her','them','they','it'].includes(wanted))return null;
  const matches=(state.known?.actors||[]).filter(actor=>{
    const exact=[actor.name,actor.publicReference,...(actor.aliases||[])].filter(Boolean).map(normalize);
    if(exact.some(label=>label===wanted))return true;
    const words=wanted.split(' '),description=normalize([actor.name,actor.publicReference,actor.description,...(actor.aliases||[])].filter(Boolean).join(' ')).split(' ');
    return words.length<=6&&words.every(word=>description.includes(word));
  });
  return matches.length===1?matches[0].id:null;
}
export function planActorInteraction(state,content,actorId) {
  need(!state.combat,'Approaching to talk during combat requires the actual tactical movement and turn decisions.','UNSUPPORTED_ACTION');
  const actor=actorById(state,actorId),known=(state.known?.actors||[]).find(a=>a.id===actorId)||(state.party||[]).find(a=>a.id===actorId&&actorIsPresent(state,a));
  need(known&&actor,'Choose an actually observed person to approach.');
  need(actor.hidden!==true&&actor.concealed!==true&&!actor.absent&&actor.present!==false,'Their current whereabouts have not been established. Observe or locate them before approaching.');
  if(actorIsPresent(state,actor))return {actor,from:sceneLocationId(state),to:sceneLocationId(state),minutes:0,route:null,destination:null};
  const current=sceneLocationId(state),map=places(content),observed=known.observedLocationId||known.locationId;
  need(observed&&observed===actor.locationId,'Their current whereabouts have not been established. Observe or locate them before approaching.');
  need((state.known.locations||[]).some(p=>p.id===observed),'The observed person’s location has not been disclosed.');
  const route=directRoute(content,current,observed);
  need(sameLocalArea(current,observed,map)&&safeLocalRoute(route),'There is no established unobstructed local approach. Choose and resolve the actual journey or obstacle first.','UNSUPPORTED_ACTION');
  travelRoute(state,content,observed);
  return {actor,from:current,to:observed,minutes:route.minutes,route,destination:map.get(observed)};
}
