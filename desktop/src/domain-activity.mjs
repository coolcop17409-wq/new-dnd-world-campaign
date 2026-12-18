// Private evidence for independent reviews. Nothing here generates a game
// event, chooses an action, rolls a die or calls a clock outside the game.
import {aware,canHear} from './knowledge-boundaries.mjs';
import {campaignMoment,campaignStamp,reviewDueDomains,dueMinute} from './campaign-domains.mjs';

export const replayingLegacy = ctx => ctx?.trustVersion===0 && ctx.reviewAttempt?.replay===true;
const fail = message => {throw Object.assign(new Error(message),{code:'INVALID_ACTION'});};
const at = clock => campaignMoment(campaignStamp(clock));
const signals = row => (row.wake_on||'').split(/\s+/).filter(Boolean);
const actors = state => [state.character,...(state.party||[]),...(state.world?.actors||[])].filter(Boolean);
const disabled = actor => !aware(actor)||actor.defeated||
  actor.conditions?.some(c=>['dead','incapacitated','paralyzed','petrified','stunned','unconscious']
    .includes(String(c?.id||c?.name||c?.kind||c).toLowerCase()));

export function assertDomainDecision(ctx,name) {
  if(name==='finish_turn'||name==='inspect'||name.startsWith('inspect_')||replayingLegacy(ctx))return;
  if(ctx.evidence?.outcomes?.some(row=>row.stopForDecision===true))
    fail('A player decision has been reached. Finish at that exact pause before taking another action or advancing time.');
}

// Calls that consume time must reach, then resolve, the next uncertain
// deadline. Otherwise discovering a choice after a rest would require
// rolling back completed healing, movement, and possibly already-drawn dice.
export function nextDeadline(state,minutes,ctx,{allSchemes=false}={}) {
  const d=state.campaignDomains;
  if(!minutes||replayingLegacy(ctx))return Infinity;
  const start=at(state.clock),end=start+minutes;
  let due=Infinity;
  if(ctx?.modern||allSchemes){
    for(const row of state.world.schemes||[]){
      if((allSchemes||['open-dm','living-world','local-market'].includes(row.resolver))&&row.status!=='resolved'&&Number.isSafeInteger(row.nextDue))
        due=Math.min(due,row.nextDue);
    }
  }
  if(d){
    const through=campaignStamp({day:Math.floor(end/1440),minute:end%1440});
    if (d.schemeCoverage?.status==='partial') fail('Reconcile incomplete plan sources before advancing time.');
    const first=reviewDueDomains(d,{through})[0];
    if(first)due=Math.min(due,dueMinute(first));
    for(const check of Object.values(d.pendingChecks||{}))due=Math.min(due,campaignMoment(check.at));
  }
  return due;
}

export function assertClockAdvance(state,minutes,ctx) {
  const due=nextDeadline(state,minutes,ctx);
  if(due===Infinity)return;
  const start=at(state.clock),end=start+minutes;
  if(due<end)throw Object.assign(new Error('An independent review is due in '+Math.max(0,due-start)+
    ' minutes. Stop there and review the actual situation before advancing further.'),{code:'SCHEME_REVIEW_REQUIRED'});
}

// Only events actually staged by the host can wake a signal-only scheme.
// A reported claim, proposal or matching prose is not an observation.
export function observeDomainEvent(ctx,result,event) {
  const state=ctx.state,d=state.campaignDomains;
  if(!d||replayingLegacy(ctx)||event.preparationOnly||ctx.ooc)return;
  const observed=result.kind==='discovery'&&result.certainty==='observed';
  if(observed) for(const row of Object.values(d.marketReviews||{})) {
    if(row.wakeCondition===result.id && row.lastOutcome!=='ended' && row.lastTrigger?.eventId!==event.id)
      row.pendingSignal??={dealerId:row.id,signal:result.id,eventId:event.id,at:campaignStamp(event.at)};
  }
  const succeeded=result.kind==='attempt'&&result.outcome==='succeeded';
  const delivered=result.kind==='dialogue'||result.kind==='review'&&result.status==='delivered';
  if(!observed&&!succeeded&&!delivered)return;
  const words=String(result.description||result.statement||event.summary||'').toLowerCase().split(/[^a-z0-9]+/);
  const participants=actors(state);
  for(const [id,row] of Object.entries(d.schemes)) {
    if(row.next_check==='closed')continue;
    const actor=participants.find(a=>a.id===row.actor_id);
    for(const signal of signals(row)) {
      const exact=observed&&result.id===signal;
      if(!exact&&!signal.split('-').every(word=>words.includes(word)))continue;
      // A clue seen by the player may create a decision or a blocked
      // attempt. It never informs a distant independent actor by itself.
      const witnessed=observed ? Array.isArray(actor?.knowledge)&&actor.knowledge.some(fact=>fact.sourceEventId===event.id)
        : succeeded ? result.actorId===row.actor_id
        : result.speakerId===row.actor_id||canHear(actor)&&
          (result.audienceIds?.includes(row.actor_id)||result.route?.hops?.at(-1)?.recipient===row.actor_id);
      if(!witnessed&&!exact&&!observed)continue;
      const evidence={schemeId:id,signal,eventId:event.id,at:campaignStamp(event.at),witnessed:!!witnessed,playerAware:!event.privateToDM};
      if(exact) {
        (d.pendingSignals||={})[id]??=evidence;
      } else {
        // Text matches are hints for the DM. Require an explicit link to
        // the actual witnessed event before they can be used as triggers.
        // Keep one current clue per configured signal between turns, out
        // of the player-facing record. The immutable event retains its ID.
        (d.triggerHints||={})[JSON.stringify([id,signal])]=evidence;
      }
    }
  }
}

export function domainTriggers(ctx) {
  const state=ctx.state,d=state.campaignDomains;
  if(!d)return [];
  const rows=[...Object.values(d.pendingSignals||{}),...Object.values(d.triggerHints||{}),
    ...Object.values(d.marketReviews||{}).map(row=>row.pendingSignal).filter(Boolean)];
  return rows.filter(row=>{
    const scheme=d.schemes[row.schemeId];
    const dealer=d.marketReviews?.[row.dealerId];
    return (dealer ? dealer.wakeCondition===row.signal && dealer.lastTrigger?.eventId!==row.eventId :
      scheme&&scheme.next_check!=='closed'&&scheme.last_trigger?.eventId!==row.eventId)&&
      state.world?.events?.some(event=>event.id===row.eventId&&!event.preparationOnly&&campaignStamp(event.at)===row.at);
  }).map(row=>({...row}));
}

export function verifyDomainTriggers(ctx,submitted,until) {
  if(!ctx.openDM||replayingLegacy(ctx))return [];
  const candidates=domainTriggers(ctx).filter(row=>campaignMoment(row.at)<=campaignMoment(until));
  for(const signal of submitted)if(!candidates.some(row=>row.signal===signal))
    fail('This signal has no actual triggering event. Inspect due reviews and cite the witnessed event before acting.');
  return candidates;
}

export function verifyDomainActor(ctx,id,operation,submitted,candidates,until) {
  if(!ctx.openDM||replayingLegacy(ctx))return;
  const d=ctx.state.campaignDomains,row=d.schemes[id];
  if(!row||row.next_check==='closed')fail('Verify an existing, open scheme.');
  const actor=actors(ctx.state).find(a=>a.id===row.actor_id);
  const acting=!operation||['acted','ended'].includes(operation.outcome);
  if(acting&&(row.actor_id===d.playerId||actor&&disabled(actor)))
    fail('An unavailable actor cannot act independently. Review the actual obstacle and next check.');
  if(acting&&!actor&&!(row.actor_id&&row.means_and_dependencies&&d.sourceRefs[row.owner_path]))
    fail('Verify the independent actor and means in the owning record before acting.');
  if(acting&&operation&&row.owner_path&&d.sourceRefs[row.owner_path]&&!operation.sourceRefs?.some(ref=>ref.path===row.owner_path))
    fail('Cite the actual owning scheme and verify its means and dependencies.');
  const pending=d.pendingSignals?.[id];
  const timed=row.next_check!=='signal'&&campaignMoment(row.next_check)<=campaignMoment(until);
  if(!pending&&timed)return;
  const cause=candidates.find(entry=>entry.schemeId===id&&submitted.includes(entry.signal)&&
    (operation?operation.triggerEventId===entry.eventId:entry.witnessed))||pending;
  if(!cause||campaignMoment(cause.at)>campaignMoment(until)||
    operation?.triggerEventId&&operation.triggerEventId!==cause.eventId)
    fail('Supply an actual causal triggerEventId from the due review. Time and private preparation cannot create a signal.');
  if(operation?.outcome==='choice'&&!cause.playerAware)fail('A private event cannot itself become a reachable player choice.');
  if(acting&&!cause.witnessed)fail('The actor has no verified access to this event. Establish actual contact or record a blocked review.');
  if(operation)operation.trigger={...cause};
  return cause;
}

// A private result cannot authorize its own publication. Bind the exact text
// to the existing public observation or actual recipient of the report.
export function verifyDomainDisclosure(ctx,op,until) {
  if(!ctx.openDM||replayingLegacy(ctx))return;
  const state=ctx.state;
  const disclosure=op.type==='disclose';
  if(!disclosure&&!(op.type==='knowledge'&&op.visibility==='player_known'))return;
  const id=op.deliveryFactId||(!disclosure&&op.factId);
  const fact=state.known.facts.find(row=>row.id===id&&row.text===op.statement);
  if(!fact)fail('Use the exact previously observed or delivered player statement and its fact identity.');
  const original=state.liveState?.domain_facts?.[id];
  if(original?.visibility==='player_known'&&original.disclosure===op.statement)return;
  const origin=fact.sourceEventId||(fact.provenance&&fact.provenance.requestId+':'+fact.provenance.operationId);
  const event=state.world.events?.find(row=>row.id===origin&&!row.preparationOnly&&!row.privateToDM);
  if(!event||!event.at||at(event.at)>campaignMoment(until))
    fail('Verify the actual public event at or before the disclosure.');
  const heard=event.kind==='dialogue'&&event.speakerId===fact.speakerId&&event.audienceIds?.includes(state.character.id);
  const observed=event.kind==='discovery'&&fact.certainty==='observed';
  if(!heard&&!observed)fail('Private information requires an actual observation or an identified speaker and listener.');
  if(op.knowledgeBasis==='delivered'&&(!heard||op.sender!==event.speakerId))
    fail('The claimed sender did not convey this statement to the player.');
  op.deliveryEventId=event.id;
}
