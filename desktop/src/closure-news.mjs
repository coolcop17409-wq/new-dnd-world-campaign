// A closure creates a private reminder, never an automatic event or disclosure.
// Identity comes from committed operations, not titles, wall time or prose.
const closed=status=>status==='completed'||status==='failed';
const rows=state=>state.world.closureNews||[];
export const protectedScene=state=>!!(state.combat||state.scene?.protected||state.scene?.quiet||
  ['combat','rest','protected'].includes(state.scene?.phase));

export function rememberClosure(ctx,result,event){
  if(!closed(result.status))return;
  const queue=ctx.state.world.closureNews??=[];
  if(queue.some(row=>row.closureId===event.id||row.questId===result.questId))return;
  queue.push({questId:result.questId,status:result.status,closureId:event.id,requestId:ctx.request.requestId,
    at:structuredClone(event.at),reason:'Let the ending land.',
    nextTrigger:'Next unprotected scene with an informed speaker and fresh news from another storyline.'});
}

export function deferNews(ctx,args,e,{keys,text,need,record}){
  const fields=['kind','questId','reason','nextTrigger'];
  keys(e,fields,fields);
  const pending=rows(ctx.state).find(r=>r.questId===e.questId&&!r.delivery);
  need(pending&&text(e.reason,480)&&text(e.nextTrigger,480),'Identify a pending closure, the obstruction and the next credible opportunity.');
  need(pending.reason!==e.reason||pending.nextTrigger!==e.nextTrigger,'This delay is already recorded.');
  Object.assign(pending,{reason:e.reason,nextTrigger:e.nextTrigger,deferredBy:ctx.request.requestId});
  return record(ctx,args,e,e.kind,{privateToDM:true,preparationOnly:true});
}

function fresh(state,n){
  return n.arcQuestId&&!n.disclosure&&
    !state.world.news.some(r=>r.sourceEventId===n.sourceEventId&&r.disclosure)&&
    !rows(state).some(row=>row.delivery?.sourceEventId===n.sourceEventId);
}

// Credit only a real, audible briefing. A courier reaching an NPC, a rumor
// draft, or a second witness repeating the same event earns no credit.
export function creditNews(ctx,news,disclosure){
  const state=ctx.state,requestId=ctx.request.requestId;
  if(protectedScene(state)||!fresh(state,news))return;
  const queue=rows(state);
  if(queue.some(r=>r.requestId===requestId||r.delivery?.requestId===requestId))return;
  const row=queue.find(r=>!r.delivery&&r.deferredBy!==requestId&&r.questId!==news.arcQuestId);
  if(row)row.delivery={requestId,newsId:news.id,sourceEventId:news.sourceEventId,
    arcQuestId:news.arcQuestId,...structuredClone(disclosure)};
}

export function closureContext(state,channels){
  const pending=rows(state).filter(r=>!r.delivery);
  if(!pending.length)return;
  const available=new Set(channels.map(c=>c.newsId));
  const reports=protectedScene(state)?[]:(state.world.news||[]).filter(n=>available.has(n.id)&&fresh(state,n));
  return {count:pending.length,protected:protectedScene(state),
    pending:pending.slice(0,8).map(({questId,status,reason,nextTrigger})=>({
      questId,status,reason,nextTrigger,possibleReports:reports.filter(n=>n.arcQuestId!==questId).map(n=>n.id).slice(0,3)
    })),
    guidance:'Let the ending stand. At a compatible opportunity offer one fresh report from another arc. Never force a sequel. Defer privately with a reason and next trigger if blocked.'};
}
