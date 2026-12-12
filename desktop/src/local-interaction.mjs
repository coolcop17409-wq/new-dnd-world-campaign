// Local observation and interaction use authored place relationships and routes.
// A nearby candidate is not automatically present, introduced, or an offer.
const fail=(message,code='INVALID_ACTION')=>{throw Object.assign(new Error(message),{code});};
const need=(condition,message,code)=>{if(!condition)fail(message,code);};
const localKinds=new Set(['district','ward','neighborhood','street','site','building','room','area','landmark']);
const normalize=value=>String(value||'').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().replace(/^(?:the|that|this|a|an)\s+/,'');
export const sceneLocationId=state=>state.scene.locationId||state.scene.id;
const actorById=(state,id)=>(state.party||[]).find(a=>a.id===id)||(state.world.actors||[]).find(a=>a.id===id);
export function actorIsPresent(state,actor) {
  if(!actor)return false;
  if(actor.id===state.character.id)return true;
  const current=sceneLocationId(state);
  if(actor.locationId)return actor.locationId===current;
  return (state.scene.markers||[]).some(m=>m.id===actor.id&&m.visible!==false);
}
function places(content){return new Map([...(content.atlas?.locations||[]),...(content.adventure?.sites||[])].map(p=>[p.id,p]));}
function directRoute(content,from,to){return (content.adventure?.routes||content.atlas?.routes||[]).find(r=>r.from===from&&r.to===to||r.bidirectional!==false&&r.from===to&&r.to===from);}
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
  need(actor?.hidden!==true&&actor?.concealed!==true,'This actor requires an actual discovery before being observed.');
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
  need(actor.hidden!==true&&actor.concealed!==true,'Their current whereabouts have not been established. Observe or locate them before approaching.');
  if(actorIsPresent(state,actor))return {actor,from:sceneLocationId(state),to:sceneLocationId(state),minutes:0,route:null,destination:null};
  const current=sceneLocationId(state),map=places(content),observed=known.observedLocationId||known.locationId;
  need(observed&&observed===actor.locationId,'Their current whereabouts have not been established. Observe or locate them before approaching.');
  need((state.known.locations||[]).some(p=>p.id===observed),'The observed person’s location has not been disclosed.');
  const route=directRoute(content,current,observed);
  need(sameLocalArea(current,observed,map)&&safeLocalRoute(route),'There is no established unobstructed local approach. Choose and resolve the actual journey or obstacle first.','UNSUPPORTED_ACTION');
  return {actor,from:current,to:observed,minutes:route.minutes,route,destination:map.get(observed)};
}
