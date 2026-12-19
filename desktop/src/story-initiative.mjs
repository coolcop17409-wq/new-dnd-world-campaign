import {partyLimit} from './companions.mjs';
// Instance-owned developments. Source quest history and the player's last
// known terms stay unchanged until an actual report reaches the player.
import {actorIsPresent,sceneLocationId} from './local-interaction.mjs';
import {aware,canHear,canSpeak} from './knowledge-boundaries.mjs';
import {protectedScene as quiet} from './closure-news.mjs';

const list=value=>Array.isArray(value)?value:[];
const owners=state=>list(state.world.living?.owners);
const open=new Set(['offered','introduced','accepted','active','deferred']);
const current=(state,id)=>list(state.known?.quests).find(q=>q.id===id);
const eventOf=proof=>proof?.requestId&&proof.operationId?proof.requestId+':'+proof.operationId:null;
const stamp=time=>Number.isInteger(time?.day)&&Number.isInteger(time.minute)?time.day*1440+time.minute:null;
const brief=value=>typeof value==='string'?value.slice(0,148):undefined;
export const actorSite=(state,a)=>a?.locationId||(actorIsPresent(state,a)?sceneLocationId(state):null);
export const available=(state,a)=>aware(a)&&!a.defeated&&!a.absent&&a.present!==false&&
  !!actorSite(state,a)&&!state.combat?.order?.some(row=>row.id===a.id);
export const personalPlan=o=>o?.scope==='companion'||!!o?.storyId;
const storyOf=o=>o.storyId||o.questId;
const companion=(state,id)=>state.party.some(a=>a.id===id);

export const STORY_GUIDE=`Both campaign types support independent personal plans. Never borrow a different campaign's companions. For a willing, known, fully established local NPC, dialogue may add companion:'join' with explicit player agreement or 'leave' for that recruit's voluntary departure. No automatic travel, service or purchase.
Use undertaking scope:'companion' for a real party member with their own motive, evidence and a finite plan. For a neglected existing quest set storyId to its exact id, scope:'local' for an independent NPC or 'companion' for a companion. Use a witnessed triggerId, or knowledgeId for a verified imported holder fact. An offerer may cite their actual offer event. No duplicate source plans. Use onCompletion:'withdraw' only for an offerer's stated deadline on a still-open offer. Otherwise omit it.
If an open story lacks a credible way forward, record_fiction defer_story {kind,questId,expectedStatus,reason,nextTrigger,nextCheck}. Use an actual future absolute campaign minute. This only delays a private reminder. It cannot postpone a scheduled plan.
Review the earliest due step during actual elapsed play. Use attempt for a feasible step, hold with reason if blocked, end for abandonment or refusal. An independent outcome never completes a player quest. Keep it private until real contact. For voluntary speech about that outcome add developmentId (latest review event ID) to dialogue, or deliver news from that event via briefing. Explicitly communicate any withdrawal. For a real companion request requiring the player's answer, set askPlayer:true on that dialogue and stop there. Each newly recruited companion needs a separate travel agreement naming the destination. Do not manufacture contact, consent, elapsed days, misses or disclosures. Respect refusals and protected scenes.`;

export async function companionDialogue(service,ctx,args,event,speaker,{need,authorize}){
  const s=ctx.state,join=event.companion==='join';
  need(ctx.modern&&!s.combat&&event.audienceIds.includes(s.character.id)&&!event.developmentId&&
    (join||event.companion==='leave')&&speaker.localFiction&&s.known.actors.some(a=>a.id===speaker.id)&&
    available(s,speaker)&&canHear(speaker)&&canSpeak(s.character),
    'A companion change needs an actual two-way conversation with a known, willing local NPC outside combat.');
  const from=join?s.world.actors:s.party,to=join?s.party:s.world.actors;
  const i=from.findIndex(a=>a.id===speaker.id);
  need(i>=0&&!to.some(a=>a.id===speaker.id),'This actor already has that party status.');
  if(join){
    need(s.party.length<partyLimit,'Only two companions may travel with you. Discuss a departure before inviting someone else.');
    if(ctx.roster)need(s.character.level>=2&&speaker.recruitId&&speaker.level===s.character.level-1,
      'A recruit must be an established regional companion one level below a player of at least level 2. Other NPCs can still offer local help.');
    need(speaker.statsComplete&&speaker.hp?.current>0&&speaker.id.length<=100&&
      speaker.resources.every(pool=>pool.id.length<=100),'Establish the local NPC’s verified statistics before joining the party.');
    await authorize(service,ctx,args,'companion-join','Accept this NPC as a voluntary companion now. Verify the player explicitly agreed. No travel, payment or other commitments.',event);
    speaker.joinedLocally=ctx.request.requestId+':'+args.operationId;
  }else{
    need(speaker.joinedLocally,'Only a locally recruited companion may depart through this dialogue.');
    delete speaker.joinedLocally;
  }
  speaker.locationId=sceneLocationId(s);
  if(s.world.localAgreements)delete s.world.localAgreements[speaker.id+':travel'];
  from.splice(i,1);
  to.push(speaker);
}

function heldFacts(state,id){
  if(!state.sourceImport)return [];
  return Object.values(state.campaignDomains?.knowledge||{}).filter(f=>f.holder===id&&f.factId&&
    f.knowledgeBasis&&f.knowledgeBasis!=='source_profile_limits'&&f.statement&&
    (f.sourceEvent||list(f.sourceRefs).length));
}

export function prepareStory(state,row,actor,witnessed,need){
  const all=owners(state);
  need(available(state,actor)&&row.plan&&!row.business&&!row.template&&!row.templateId&&
    (row.scope==='companion'?companion(state,actor.id):row.scope==='local'&&!companion(state,actor.id)),
    'Use a located, available companion or local story owner with a finite independent plan.');
  need(!all.some(o=>o.status==='waiting'&&o.actorId===actor.id&&o.scope==='companion'),
    'Review this companion’s existing commitment first.');
  const q=current(state,row.storyId);
  if(row.storyId!=null){
    need(q&&open.has(q.status)&&!all.some(o=>storyOf(o)===q.id&&(o.status==='waiting'||o.withdrawal)),
      'Use one active plan for an existing open storyline. Preserve refusals and closed quests.');
    row.storyStatus=q.status;
    row.storyEvidence=eventOf(q.lastEvidence);
  }
  const offer=q?.status==='offered'&&q.offererId===actor.id&&row.storyEvidence&&
    state.world.events.some(e=>e.id===row.storyEvidence&&e.kind==='quest'&&!e.preparationOnly);
  if(row.onCompletion!=null)need(row.onCompletion==='withdraw'&&offer,
    'Only the actual offerer may set a withdrawal condition on their current unaccepted offer.');
  if(row.knowledgeId!=null){
    need(!row.triggerId&&heldFacts(state,actor.id).some(f=>f.factId===row.knowledgeId),
      'Use a verified fact held by this actor. Profile limits do not establish knowledge of an event.');
  }else{
    need(row.triggerId&&(offer&&row.triggerId===row.storyEvidence||witnessed(state,actor,row.triggerId)),
      'The lead must have personally witnessed or learned the initiating event.');
  }
  need(!all.some(o=>o.actorId===row.actorId&&personalPlan(o)&&
    (row.triggerId?o.triggerId===row.triggerId:o.knowledgeId===row.knowledgeId)),
    'That evidence already initiated this actor’s plan. Continue the existing record or establish a new cause.');
}

// A decision on a newer offer cannot be invalidated by an older deadline.
export function recordDevelopment(state,owner,result,eventId,actor,remember,proof){
  if(!personalPlan(owner))return;
  const q=current(state,owner.storyId);
  const withdraw=owner.onCompletion==='withdraw'&&result.status==='completed'&&
    q?.status==='offered'&&q.offererId===actor.id&&eventOf(q.lastEvidence)===owner.storyEvidence;
  if(withdraw){
    owner.withdrawal={eventId,offer:owner.storyEvidence};
    result.withdrawnOffer=q.id;
  }
  if(result.action!=='attempt')return;
  const text=owner.name+' — '+(result.success?'step succeeded':'step failed')+
    ' ('+result.progress+'/'+owner.steps+').'+(withdraw?' The offer was withdrawn.':'');
  remember(actor,{id:eventId,sourceEventId:eventId,text,certainty:'observed',provenance:proof,privateDevelopment:true});
  owner.development={eventId,at:result.reviewMinute,success:result.success,progress:result.progress,status:result.status};
}

export function checkOffer(state,quest,need){
  if(quest?.status!=='offered')return;
  need(!owners(state).some(o=>o.storyId===quest.id&&o.withdrawal&&o.withdrawal.offer===eventOf(quest.lastEvidence)),
    'Those terms have lapsed. Establish a credible report of the change before any further negotiation.');
}

export function discloseDevelopment(state,eventId,speaker,disclosureId,need,{byNews=false}={}){
  const owner=owners(state).find(o=>o.development?.eventId===eventId);
  if(byNews&&!owner)return;
  need(owner&&(byNews||owner.actorId===speaker.id)&&!owner.development.disclosureId&&
    !quiet(state)&&actorIsPresent(state,speaker)&&canSpeak(speaker)&&canHear(state.character),
    'Use a fresh development and actual speech by its informed holder at a compatible meeting.');
  owner.development.disclosureId=disclosureId;
  const q=current(state,owner.storyId);
  if(owner.withdrawal?.eventId===eventId&&q?.status==='offered'&&eventOf(q.lastEvidence)===owner.withdrawal.offer){
    q.status='withdrawn';
    q.withdrawalEventId=disclosureId;
  }
}

function sameReview(review,q,owner){
  return review&&review.expectedStatus===q.status&&review.evidence===eventOf(q.lastEvidence)&&
    review.planId===(owner?.id??null)&&review.reviewId===(owner?.lastOutcome?.eventId??null);
}

// Unlike scheduled work, a reminder has no authority to interrupt a journey.
// A new outcome or changed quest disposition invalidates the old delay.
export function deferStory(ctx,args,event,{need,keys,text,integer,record}){
  const fields=['kind','questId','expectedStatus','reason','nextTrigger','nextCheck'];
  keys(event,fields,fields);
  const state=ctx.state,q=current(state,event.questId),now=stamp(state.clock);
  const owner=owners(state).findLast(o=>storyOf(o)===event.questId);
  need(q&&open.has(q.status)&&event.expectedStatus===q.status&&!owner?.withdrawal&&
    text(event.reason,480)&&text(event.nextTrigger,480)&&integer(event.nextCheck,now+1,now+5256000),
    'Check the current open story, the reason for delay and a future review with a credible trigger.');
  const reviews=state.world.storyReviews??=[];
  const prior=reviews.find(r=>r.questId===q.id);
  need(!sameReview(prior,q,owner)||prior.nextCheck<=now,'That story already has a pending reminder.');
  const row={...event,at:now,evidence:eventOf(q.lastEvidence),planId:owner?.id??null,
    reviewId:owner?.lastOutcome?.eventId??null,eventId:ctx.request.requestId+':'+args.operationId};
  if(prior)Object.assign(prior,row);
  else reviews.push(row);
  return record(ctx,args,row,event.kind,{privateToDM:true,preparationOnly:true});
}

// DM preparation only. Time since the last verified contact helps rank work.
// It never counts as a miss, a roll, knowledge or an accepted offer.
export function storyContext(state){
  const result={},all=owners(state),time=stamp(state.clock),protectedNow=quiet(state);
  const party=[],personal=[],unattended=[];
  const known=new Set(list(state.known?.facts).map(f=>f.sourceEventId));
  const ids=new Set(list(state.world.events).filter(e=>!e.preparationOnly).map(e=>e.id));
  for(const actor of list(state.party)){
    const active=all.find(o=>o.scope==='companion'&&o.actorId===actor.id&&o.status==='waiting');
    const learned=list(actor.knowledge).findLast(k=>k?.sourceEventId&&k.text&&k.certainty&&!k.privateDevelopment&&
      !known.has(k.sourceEventId)&&ids.has(k.sourceEventId)&&
      !all.some(o=>o.actorId===actor.id&&o.triggerId===(eventOf(k.provenance)||k.sourceEventId)));
    const fact=heldFacts(state,actor.id).find(f=>!all.some(o=>o.actorId===actor.id&&o.knowledgeId===f.factId));
    const canMeet=!protectedNow&&actorIsPresent(state,actor)&&canSpeak(actor)&&canHear(state.character)&&!actor.defeated;
    const disposition=state.world.directedRelationships?.[actor.id+'->'+state.character.id]?.disposition;
    const developments=all.filter(o=>o.actorId===actor.id&&o.development&&!o.development.disclosureId&&
      current(state,storyOf(o))?.status!=='declined');
    if(!active&&!learned&&!fact&&!actor.motive&&!developments.length)continue;
    const info={id:actor.id,scope:'companion',motive:brief(actor.motive),disposition:brief(disposition),
      ...(learned?{privateLead:{sourceEventId:learned.sourceEventId,triggerId:eventOf(learned.provenance)||learned.sourceEventId,
        certainty:learned.certainty,speaker:learned.speakerId}}:{}),
      ...(fact?{knowledgeId:fact.factId}:{}),...(active?{planId:active.id,nextDue:active.nextDue}:{})};
    if(available(state,actor))party.push({...info,locationId:actorSite(state,actor),canMeet});
    if(canMeet)personal.push({...info,developments:developments.slice(-3).map(o=>o.development.eventId),
      status:'Check individual motives and evidence. May disagree, decline, ask, volunteer or stay quiet. No automatic disclosure.'});
  }
  if(party.length)result.initiative=party.slice(0,8);
  if(personal.length)result.personal=personal.slice(0,4);
  const byQuest=new Map(all.filter(storyOf).map(o=>[storyOf(o),o]));
  const reviews=new Map(list(state.world.storyReviews).map(row=>[row.questId,row]));
  let postponed=0,nextCheck=Infinity;
  for(const q of list(state.known?.quests)){
    if(!open.has(q.status))continue;
    const owner=byQuest.get(q.id);
    const review=reviews.get(q.id),matched=sameReview(review,q,owner);
    if(matched&&review.nextCheck>time){
      postponed++;nextCheck=Math.min(nextCheck,review.nextCheck);continue;
    }
    const start=stamp(q.lastEvidence?.at)??(q.sourceQuest?stamp(state.liveState?.clock):null);
    const age=start==null||time==null?null:Math.max(0,time-start);
    if(!age&&!owner&&!matched)continue;
    unattended.push({questId:q.id,status:q.status,minutesSinceUpdate:age,
      ...(matched?{reviewDue:review.nextCheck,reason:brief(review.reason),nextTrigger:brief(review.nextTrigger)}:{}),
      ...(q.sourceQuest&&!q.lastEvidence?{sinceImportOnly:true}:{}),
      ...(q.offererId?{offererId:q.offererId}:{}),
      ...(q.status==='offered'&&eventOf(q.lastEvidence)?{offerEventId:eventOf(q.lastEvidence)}:{}),
      ...(owner?{planId:owner.id,state:owner.status,nextDue:owner.nextDue,
        ...(owner.withdrawal?{termsLapsed:true}:{}),
        ...(owner.development&&!owner.development.disclosureId?{developmentId:owner.development.eventId}:{})}:{})});
  }
  for(const o of all){
    const op=o.opening;
    if(!op||storyOf(o)||!['introduced','eligible'].includes(op.stage))continue;
    const updated=list(state.world.events).findLast(e=>e.id===op.sourceEventId);
    const age=time-(stamp(updated?.at)??time);
    if(!op.missed&&age<=0)continue;
    unattended.push({planId:o.id,status:op.stage,minutesSinceUpdate:age,state:o.status,nextDue:o.nextDue,
      missed:op.missed,reason:brief(op.missReason),nextTrigger:brief(op.nextTrigger)});
  }
  if(unattended.length||postponed){
    unattended.sort((a,b)=>Number(!!b.termsLapsed)-Number(!!a.termsLapsed)||
      (a.reviewDue??Infinity)-(b.reviewDue??Infinity)||(b.missed||0)-(a.missed||0)||
      b.minutesSinceUpdate-a.minutesSinceUpdate);
    result.storylines={count:unattended.length,review:unattended.slice(0,6),protected:protectedNow,
      ...(postponed?{postponed,nextCheck}:{}),
      instruction:'Check actual causes, access and neglected connections. Age alone authorizes nothing. Read current quests and living records. Do not repeat refusals or interrupt a protected scene.'};
  }
  return result;
}
