// One scheduled step at a time. The existing global due queue orders local,
// prepared and detailed reviews. The pinned world clock verifies the step.
import createWorldClock from './compiled/world-clock.mjs';
import {campaignMoment,campaignStamp} from './campaign-domains.mjs';
const isDue=(row,stamp)=>row.next_check!=='closed'&&campaignMoment(row.next_check)<=campaignMoment(stamp);
const clock=createWorldClock({clone:structuredClone},{
  moment:campaignMoment,isDue,
  due:(owners,stamp)=>Object.values(owners).filter(row=>isDue(row,stamp))
});
const time=value=>({day:Math.floor(value/1440),minute:value%1440});
const stamp=value=>campaignStamp(time(value));
export const PLAN_GUIDE=`For an independently grounded local adaptation set undertaking.templateId plus template (exact pinned owner), or triggerId of an actual event known to the lead. Add plan:{means,knowledge,participants:[NPC ids, excluding lead],intervalMinutes,wakeOn:[event kinds],dependsOn?:[earlier plan ids],organization?:string}. Require a material cause and finite resources. Lead participates too. Never instantiate a draft on selection. Review at each actual deadline. While active supply nextDue=expectedNextDue+intervalMinutes even within elapsed time. Hold if obstructed, record real effects separately. signal {kind,id,expectedNextDue,eventId} brings forward review only for an actual known wake event. To relay news set dispatch.afterId to prior delivery ID. briefing {kind,id:newsId,speakerId} allows a present, informed witness or recipient to tell the player that exact report, once.`;

export function validatePlan(state,owner,independent,{need,text,keys,safeId,integer,awake}) {
  const p=owner.plan;
  const fields=['means','knowledge','participants','intervalMinutes','wakeOn'];
  keys(p,[...fields,'organization','dependsOn'],fields);
  const unique=ids=>Array.isArray(ids)&&ids.length<=12&&new Set(ids).size===ids.length&&ids.every(safeId);
  need(!owner.business&&(owner.templateId||owner.triggerId)&&text(p.means,640)&&text(p.knowledge,640)&&
    (p.organization==null||text(p.organization,180))&&integer(p.intervalMinutes,1,525600)&&
    unique(p.participants)&&!p.participants.includes(owner.actorId)&&unique(p.wakeOn)&&
    p.wakeOn.every(k=>['dialogue','attempt','review','dispatch','quest','briefing','news','sale'].includes(k)),
    'Use a cited definition or known actual trigger, specific knowledge and means, real participants and a finite review interval.');
  need(p.participants.every(id=>{
    const actor=independent(id);
    return awake(actor)&&actor.locationId===owner.locationId;
  }),'Establish the actual local participants first. Do not assume distant involvement.');
  if(p.dependsOn!=null)need(unique(p.dependsOn)&&p.dependsOn.every(id=>
    state.world.living.owners.some(o=>o.id===id&&o.type==='undertaking')),'Name an existing undertaking for each dependency.');
  if(owner.scope==='companion')need(state.party.some(a=>a.id===owner.actorId)&&owner.triggerId,'Use the actual companion and a witnessed local trigger.');
}

export function triggerPlan(ctx,e,owner,scheme,now,witnessed,actor,save,{need,keys}){
  const fields=['kind','id','expectedNextDue','eventId'];
  keys(e,fields,fields);
  const events=ctx.state.world.events||[];
  const index=events.findIndex(r=>r.id===e.eventId);
  const previous=owner.lastOutcome?.eventId||owner.provenance.requestId+':'+owner.provenance.operationId;
  const after=events.findIndex(r=>r.id===previous);
  need(owner.plan&&after>=0&&index>after&&owner.nextDue===e.expectedNextDue&&owner.nextDue>now&&
    owner.plan.wakeOn.includes(events[index].kind)&&witnessed(ctx.state,actor,e.eventId)&&
    !ctx.state.world.living.ledger.some(row=>row.id===e.id&&row.signal===e.eventId),
    'A timely plan signal needs a new actual event known to its lead and matching its wake conditions.');
  owner.nextDue=scheme.nextDue=now;
  return save(owner,{signal:e.eventId,previousDue:e.expectedNextDue,nextDue:now},true);
}

export function validateParticipants(owner,state,independent,{need,awake}){
  const p=owner.plan;
  need([owner.actorId,...p.participants].every(id=>{
    const actor=independent(id);
    return awake(actor)&&!actor.defeated&&actor.locationId===owner.locationId;
  }),'A participant is unavailable. Hold or end without rolling.');
  for(const id of p.dependsOn||[]){
    const source=state.world.living.owners.find(o=>o.id===id);
    const completed=source?.lastOutcome;
    const at=completed?.reviewMinute??(completed?.at?completed.at.day*1440+completed.at.minute:Infinity);
    need(source?.status==='completed'&&at<=owner.nextDue,
      'An earlier plan is incomplete or was unavailable at the deadline. Hold or end without rolling.');
  }
}

export function clockCheck(owner,result,eventId,need) {
  const due=result.due,at=stamp(due);
  const previous=owner.lastOutcome?.eventId||owner.provenance.requestId+':'+owner.provenance.operationId;
  const ticket={id:owner.id,next_check:at,last_review:previous};
  const checks=[{scheme:owner.id,previous,at,basis:result.summary,event_id:eventId,
    outcome:result.nextDue===null?'ended':result.action==='hold'?'blocked':'acted',
    next_check:result.nextDue===null?'closed':stamp(result.nextDue)}];
  try{
    clock.resolve({state:{schemes:{[owner.id]:ticket}}},time(due),time(due),
      {event_id:eventId,accepted_ids:[eventId],npc_review:{through:at,signals:[],checks}});
  }catch{need(false,'The proposed step conflicts with its pinned world-clock review.','SCHEME_REVIEW_REQUIRED');}
  result.reviewMinute=due;
}
