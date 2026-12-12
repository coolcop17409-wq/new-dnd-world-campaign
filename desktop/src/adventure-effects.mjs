// Bounded local adventure state transitions. Content is data, not executable rules.
// Called only on the runtime's staged state; the single store writer commits evidence.
const clone = value => structuredClone(value);
const fail = (message, code = 'INVALID_ACTION') => { throw Object.assign(new Error(message), {code}); };
const need = (ok, message, code) => { if (!ok) fail(message, code); };
const text = (value, max = 2000) => typeof value === 'string' && value.trim().length >= 1 && value.length <= max;
const count = (value, max = 1000000000) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const actor = (state, id) => id === state.character.id ? state.character : (state.party || []).find(a => a.id === id) || (state.world.actors || []).find(a => a.id === id);
const known = (state, id) => id === state.character.id || (state.party || []).some(a => a.id === id) || (state.known.actors || []).some(a => a.id === id);
const here = (state, a) => a?.id === state.character.id || a?.locationId === state.scene.id || (state.party || []).some(p => p.id === a?.id);
const placeId = state => state.scene.locationId || state.scene.id;
const money = a => {
  need(a?.currency && ['gp','sp','cp'].every(k => count(a.currency[k] ?? 0)), 'The actor’s purse is not initialized.');
  const total = (a.currency.gp || 0) * 100 + (a.currency.sp || 0) * 10 + (a.currency.cp || 0);
  need(count(total), 'The actor’s purse is outside supported bounds.'); return total;
};
const purse = n => ({gp:Math.floor(n / 100),sp:Math.floor(n % 100 / 10),cp:n % 10});
const metadata = (args, state) => ({operationId:args.operationId,basis:args.basis,at:clone(state.clock),sourceRevision:state.revision});
const questDefinition = (content,id) => (content.adventure?.quests || []).find(q => q.id === id);
const publicQuest = (state,id) => (state.known.quests || []).find(q => q.id === id);
const recordQuest = (state,args,event) => {state.world.questEvidence ||= [];state.world.questEvidence.push({...event,...metadata(args,state)});};
const authority = (command,actionId) => {
  need(command?.kind === 'action' && command.actionId === actionId, 'This choice requires the player’s explicit action submission.', 'ACTION_AUTHORITY_REQUIRED');
  need(command.options && typeof command.options === 'object' && !Array.isArray(command.options), 'The submitted choice is incomplete.', 'ACTION_AUTHORITY_REQUIRED');
  return command.options;
};

/** A DM-only scoped index. It conveys candidate definitions, never contact or offer. */
export function preparationIndex(state, content) {
  const definitions = content.adventure || {};
  const places = [...(content.atlas?.locations || []), ...(definitions.sites || [])];
  const place = new Map(places.map(p => [p.id,p]));
  const current = placeId(state);
  const inArea = id => id === current || (id && place.get(id)?.parentId===current) || (id && place.get(current)?.parentId===id && !['city','state','continent','region'].includes(place.get(id)?.kind));
  const actors=(state.world.actors || []).filter(a => inArea(a.locationId)).map(a => ({id:a.id,name:a.name,locationId:a.locationId,role:a.role || '',candidateOnly:true}));
  const localIds=new Set(actors.map(a => a.id));
  return {
    privateToDM:true,candidateOnly:true,locationId:current,
    meaning:'These are preparation references. They do not establish perception, contact, an offer, acceptance, travel, initiative or an outcome.',
    actors,
    quests:(definitions.quests || []).filter(q => localIds.has(q.offererId) || publicQuest(state,q.id)).map(q => ({id:q.id,title:q.title || q.name,offererId:q.offererId})),
    encounters:(definitions.encounters || []).filter(e => e.locationId===current || (!e.locationId&&e.mapId===state.scene.mapId)).map(e => ({id:e.id,locationId:e.locationId || current,trigger:e.trigger,alreadyStarted:(state.world.encounters || []).some(x => x.id===e.id)})),
    chapters:(definitions.chapters || []).filter(c => c.locationId===current).map(clone),
    sites:(definitions.sites || []).filter(s => s.id===current || s.parentId===current).map(s => ({id:s.id,name:s.name,parentId:s.parentId})),
    schemes:(state.world.schemes || []).filter(s => localIds.has(s.actorId) || s.nextDue!=null && s.nextDue<=state.clock.day*1440+state.clock.minute).map(s => ({id:s.id,actorId:s.actorId,objective:s.objective,nextDue:s.nextDue??null,status:s.status})),
  };
}

function choice({state,content,command},args) {
  const options=authority(command,'quest-choice');
  need(options.questId===args.id && options.status===args.status, 'Quest and decision must match the player’s submitted choice.', 'ACTION_AUTHORITY_REQUIRED');
  need(['accepted','declined','deferred'].includes(args.status), 'Unsupported quest choice.');
  const definition=questDefinition(content,args.id),q=publicQuest(state,args.id);
  need(definition && q, 'An actual disclosed offer is required before choosing.');
  need(['offered','accepted','declined','deferred'].includes(q.status), 'This quest no longer has an open choice.');
  need(q.status!==args.status, 'This choice is already recorded.');
  // Altered negotiated terms require a separately implemented agreement; never silently replace them.
  if(args.status==='accepted') {
    need(text(definition.standardTermsId,100) && text(definition.standardTerms), 'This offer has no supported prepared agreement.');
    need(q.offeredTermsId===definition.standardTermsId && q.offeredTerms===definition.standardTerms, 'The actual offer must disclose these terms before they can be accepted.');
    need(options.termsId===undefined || options.termsId===definition.standardTermsId, 'These terms differ from the supported disclosed agreement.');
    need(q.termsId==null || q.termsId===definition.standardTermsId, 'Existing negotiated terms cannot be replaced with defaults.');
  }
  q.status=args.status; recordQuest(state,args,{kind:'choice',questId:q.id,status:q.status});
  if(args.status==='accepted') {
    q.termsId=definition.standardTermsId; q.terms=definition.standardTerms;
    q.rewards=(definition.rewards || []).map(r => ({id:r.id,name:r.name || r.id,description:r.description,amountCp:r.amountCp,milestoneId:r.milestoneId,status:q.claimedRewards?.some(x=>x.id===r.id)?'paid':q.milestones?.some(m=>m.id===r.milestoneId)?'earned':'unearned',available:!q.claimedRewards?.some(x=>x.id===r.id)&&!!q.milestones?.some(m=>m.id===r.milestoneId)}));
  }
  return {kind:'quest-choice',questId:q.id,status:q.status,terms:q.terms || null};
}

function progress({state,content},args) {
  const definition=questDefinition(content,args.id),q=publicQuest(state,args.id);
  need(definition && q, 'The quest has not actually been introduced.');
  const milestone=(definition.milestones || []).find(m => m.id===args.status);
  need(milestone, 'Unknown prepared quest milestone.');
  const milestones=q.milestones || [];
  need(!milestones.some(m => m.id===milestone.id), 'This milestone is already recorded; do not replay its outcome.');
  for(const id of milestone.requiresMilestones || []) need(milestones.some(m => m.id===id), 'A prerequisite milestone has not occurred.');
  for(const id of milestone.requiresKnownActorIds || []) need(known(state,id), 'This milestone requires an actual disclosed actor.');
  if(milestone.allowedLocationIds?.length) need(milestone.allowedLocationIds.includes(placeId(state)), 'The milestone cannot be established at this location.');
  for(const id of milestone.actorPresentIds || []) need(known(state,id)&&here(state,actor(state,id)), 'The required person is not actually present; a known identity is not a rescue.');
  if(milestone.requiresActorAtPlayerLocation) need(here(state,actor(state,milestone.requiresActorAtPlayerLocation)), 'The rescued person has not actually arrived.');
  if(milestone.requiresEscortAgreement) { const rescued=actor(state,milestone.requiresActorAtPlayerLocation);need(rescued?.hp?.current>0&&!rescued.defeated,'A safe-return milestone requires the rescued person to be alive and present.');const relationship=state.world.relationships?.[milestone.requiresActorAtPlayerLocation]; need(relationship?.escortReady || relationship?.history?.some(h=>h.status==='escort-ready'), 'An actual agreement to accompany the player is required.'); }
  q.milestones ||= [];
  q.milestones.push({id:milestone.id,description:milestone.description,at:clone(state.clock)});
  recordQuest(state,args,{kind:'milestone',questId:q.id,milestoneId:milestone.id});
  for(const reward of q.rewards || []) if(reward.milestoneId===milestone.id && reward.status==='unearned') {reward.status='earned';reward.available=true;}
  // An observed development never silently changes a declined/deferred quest into accepted.
  if(q.status==='accepted') q.progress=milestone.id;
  return {kind:'quest-progress',questId:q.id,milestoneId:milestone.id,status:q.status};
}

function claim({state,content,command},args) {
  const options=authority(command,'claim-reward');
  const definition=questDefinition(content,options.questId),q=publicQuest(state,options.questId);
  const reward=definition?.rewards?.find(r => r.id===args.id);
  need(options.rewardId===args.id && definition && q && reward, 'The player must choose this exact disclosed reward.', 'ACTION_AUTHORITY_REQUIRED');
  need(q.status==='accepted' && q.termsId===reward.requiresAcceptedTerms, 'The reward requires the actual accepted terms.');
  need(q.milestones?.some(m => m.id===reward.milestoneId), 'The promised milestone has not occurred.');
  need(!(q.claimedRewards || []).some(r => r.id===reward.id), 'This reward has already been paid.');
  const payer=actor(state,reward.payerId),hero=state.character;
  need(payer && known(state,payer.id) && here(state,payer), 'The actual payer must be present to make this payment.');
  if(reward.allowedLocationIds?.length) need(reward.allowedLocationIds.includes(placeId(state)), 'The payment requires the agreed meeting location.');
  need(count(reward.amountCp)&&reward.amountCp>0, 'The prepared payment is invalid.');
  const from=money(payer),to=money(hero);
  need(from>=reward.amountCp && count(to+reward.amountCp), 'The payer cannot fund this payment from its actual purse.');
  payer.currency=purse(from-reward.amountCp);hero.currency=purse(to+reward.amountCp);
  q.claimedRewards ||= [];
  q.claimedRewards.push({id:reward.id,payerId:payer.id,amountCp:reward.amountCp,at:clone(state.clock)});
  recordQuest(state,args,{kind:'reward-paid',questId:q.id,rewardId:reward.id,payerId:payer.id,amountCp:reward.amountCp});
  const row=q.rewards?.find(r => r.id===reward.id);if(row){row.status='paid';row.available=false;}
  return {kind:'claim-reward',questId:q.id,rewardId:reward.id,amountCp:reward.amountCp,payerName:payer.name};
}

function transferValues(state,fromId,toId,itemId,quantity) {
  need(text(fromId,160)&&text(toId,160)&&fromId!==toId&&count(quantity)&&quantity>0, 'Transfer choices are invalid.');
  const from=actor(state,fromId),to=actor(state,toId);
  need(from&&to&&known(state,fromId)&&known(state,toId)&&here(state,from)&&here(state,to), 'The transfer requires known parties actually present together.');
  need(fromId===state.character.id||toId===state.character.id, 'This transfer surface requires the player as sender or recipient.');
  if(itemId==='currency:cp') {
    need(money(from)>=quantity&&count(money(to)+quantity), 'The source purse cannot fund the transfer.');
    return {from,to,item:null};
  }
  const item=(from.inventory || []).find(i => i.id===itemId);
  need(item&&count(item.quantity)&&item.quantity>=quantity, 'The source does not actually own that item quantity.');
  need(!item.equipped&&!item.attunement,'Unequip or end attunement through its supported action before transferring this item.');
  return {from,to,item};
}

function offer({state},args) {
  const fromId=args.status,toId=args.targetId,quantity=args.quantity;
  need(fromId!==state.character.id&&toId===state.character.id, 'NPC offers cannot choose an expenditure for the player.');
  transferValues(state,fromId,toId,args.id,quantity);
  state.world.transferOffers ||= [];
  need(!state.world.transferOffers.some(o=>o.status==='offered'&&o.fromId===fromId&&o.toId===toId&&o.itemId===args.id), 'This transfer offer already exists.');
  const entry={id:args.operationId,fromId,toId,itemId:args.id,quantity,status:'offered',...metadata(args,state)};
  state.world.transferOffers.push(entry);
  state.known.offers ||= [];
  const item=actor(state,fromId)?.inventory?.find(i=>i.id===args.id);
  state.known.offers.push({id:entry.id,fromId,toId,itemId:args.id,name:args.id==='currency:cp'?'Coin':item?.name,quantity,status:'offered'});
  return {kind:'offer-transfer',offerId:entry.id,fromId,toId,itemId:args.id,quantity};
}

function transfer({state,command},args) {
  const options=authority(command,'transfer');
  need(options.itemId===args.id&&options.fromId===args.status&&options.toId===args.targetId&&options.quantity===args.quantity, 'The transfer must match exact player choices.', 'ACTION_AUTHORITY_REQUIRED');
  const {from,to,item}=transferValues(state,options.fromId,options.toId,options.itemId,options.quantity);
  let offered=null;
  if(from.id!==state.character.id) {
    offered=(state.world.transferOffers || []).find(o=>o.status==='offered'&&o.fromId===from.id&&o.toId===to.id&&o.itemId===args.id&&o.quantity===args.quantity);
    need(offered,'The NPC has not actually offered this item or payment.');
  }
  if(args.id==='currency:cp') {from.currency=purse(money(from)-args.quantity);to.currency=purse(money(to)+args.quantity);}
  else {
    const existing=(to.inventory || []).find(i=>i.definitionId===item.definitionId&&i.name===item.name&&!i.equipped&&!i.attunement);
    if(existing) need(count(existing.quantity+args.quantity),'The receiving stack exceeds supported bounds.');
    else {
      const permitted=['id','definitionId','name','description','weight','category','type','source','charges'];
      const visible=Object.fromEntries(permitted.filter(k=>Object.hasOwn(item,k)).map(k=>[k,clone(item[k])]));
      const destinationId=item.quantity===args.quantity?item.id:`${item.id}--${to.id}`;
      need(!(to.inventory || []).some(i=>i.id===destinationId),'The receiving item identity conflicts.');
      to.inventory ||= [];to.inventory.push({...visible,id:destinationId,quantity:args.quantity,equipped:false,attunement:false,container:null});
    }
    if(existing)existing.quantity+=args.quantity;
    state.world.itemRecords ||= {};
    state.world.itemRecords[item.id]=clone(item); // undisclosed properties remain DM-only
    item.quantity-=args.quantity;
    if(item.quantity===0)from.inventory=from.inventory.filter(i=>i!==item);
  }
  if(offered){offered.status='accepted';const visible=state.known.offers?.find(o=>o.id===offered.id);if(visible)visible.status='accepted';}
  state.world.custody ||= [];
  state.world.custody.push({fromId:from.id,toId:to.id,itemId:args.id,quantity:args.quantity,...metadata(args,state)});
  return {kind:'transfer',fromId:from.id,toId:to.id,itemId:args.id,quantity:args.quantity};
}

function relationship({state},args) {
  const npc=actor(state,args.id);
  need(npc&&npc.id!==state.character.id&&known(state,npc.id)&&here(state,npc),'A known NPC must be present for this relationship development.');
  need(['friendly','neutral','hostile','cooperative','escort-ready','escort-ended','mechanism-ready','mechanism-ended','crossing-ready','crossing-ended'].includes(args.status),'Unsupported NPC relationship change.');
  if(args.status.endsWith('-ready')) need(npc.hp?.current>0&&!npc.defeated&&!(npc.conditions||[]).some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(typeof c==='string'?c:c.kind)), 'An incapacitated or defeated person cannot agree to accompany you.');
  state.world.relationships ||= {};
  const before=state.world.relationships[npc.id] || {disposition:'neutral',escortReady:false,history:[]};
  const next={...clone(before),history:[...(before.history || []),{status:args.status,...metadata(args,state)}]};
  if(args.status==='escort-ready'||args.status==='escort-ended')next.escortReady=args.status==='escort-ready';else if(args.status==='mechanism-ready'||args.status==='mechanism-ended')next.mechanismHelp=args.status==='mechanism-ready';else if(args.status==='crossing-ready'||args.status==='crossing-ended')next.crossingReady=args.status==='crossing-ready';else next.disposition=args.status;
  state.world.relationships[npc.id]=next;
  // No public attitude meter or fabricated player affection. The narration describes observed conduct.
  return {privateToDM:true,kind:'relationship',actorId:npc.id,status:args.status,scope:'NPC disposition or actual NPC consent only; never player feelings or an automatic companion'};
}

function routeAccess({state,content,command},args) {
  need(command?.kind==='action' && command.actionId==='travel', 'The player must choose this journey.', 'ACTION_AUTHORITY_REQUIRED');
  const destination=command.locationId;
  need(text(destination,180) && args.id===`${placeId(state)}->${destination}` && args.status==='open', 'The route must match the actual current place and chosen destination.', 'ACTION_AUTHORITY_REQUIRED');
  const routes=content.adventure?.routes || content.atlas?.routes || [];
  const route=routes.find(r=>r.from===placeId(state)&&r.to===destination || r.bidirectional!==false&&r.to===placeId(state)&&r.from===destination);
  need(route,'This local route has not been prepared.');
  need(!route.waterHatch,'A skiff journey requires an actual water-hatch travel attempt each time; a permanent access flag cannot replace it.');
  need(!state.combat,'An active encounter cannot be bypassed by changing an access flag.');
  let proof;
  if(route.unobstructed)proof={kind:'prepared-unobstructed',routeId:route.id};
  else if(route.requiresEncounterResolved && (state.world.encounters || []).some(e=>e.id===route.requiresEncounterResolved&&e.status==='resolved'))proof={kind:'resolved-encounter',encounterId:route.requiresEncounterResolved};
  else if(route.accessChallenge) {
    const check=(state.world.checks || []).find(c=>c.locationId===placeId(state)&&c.skillId===route.accessChallenge.skill&&c.dc===route.accessChallenge.dc&&c.success===true&&c.roll?.success===true);
    need(check,'The prepared access challenge has not actually succeeded.');
    proof={kind:'accepted-check',requestId:check.requestId,skillId:check.skillId,dc:check.dc,roll:clone(check.roll)};
  } else {
    need(route.alternativeAccessFactId && command.options?.approach==='water-hatch' && state.known.facts?.some(f=>f.id===route.alternativeAccessFactId), 'This alternate approach has not actually been disclosed and chosen.');
    const crossing=(state.world.crossings || []).find(c=>c.routeId===route.id&&c.completed===true&&c.safe===true);
    need(crossing,'The safe crossing has not yet been adjudicated.');
    proof={kind:'accepted-crossing',routeId:route.id,requestId:crossing.requestId};
  }
  state.world.routeAccess ||= {};state.world.routeAccess[args.id]={open:true,proof,...metadata(args,state)};
  return {kind:'route-access',routeId:route.id,from:placeId(state),to:destination,open:true};
}

export function applyAdventureEffect(context,args) {
  need(context?.state?.world && context.content?.adventure, 'A prepared campaign is required.');
  need(text(args?.operationId,150)&&text(args.basis)&&args.basis.trim().length>=12,'Record the actual event and evidence basis.');
  need(text(args.id,180),'A stable prepared identity is required.');
  const handlers={'route-access':routeAccess,'quest-choice':choice,'quest-progress':progress,'claim-reward':claim,'offer-transfer':offer,transfer,relationship};
  need(Object.hasOwn(handlers,args.kind),'Unsupported adventure effect.','UNSUPPORTED_ACTION');
  return handlers[args.kind](context,args);
}
