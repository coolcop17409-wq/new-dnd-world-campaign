// Private context only. Never advance clocks, seed history or post payments here.
import {campaignMoment,dueMinute,reviewDueDomains} from './campaign-domains.mjs';
import {sceneLocationId,travelRoute} from './local-interaction.mjs';

const minute=c=>c?c.day*1440+c.minute:null;
export function simulationStatus(state){
  const {world:w,campaignDomains:d}=state;
  const current=minute(state.clock),areas={};
  const localVersion=state.content?.sha256??null,sourceVersion=state.sourceImport?.archiveDigest??localVersion;
  function area(key,version){
    return areas[key]??={through:null,nextReview:null,sourceVersion:version,missing:[]};
  }
  const earliest=(row,time)=>{
    if(Number.isSafeInteger(time))row.nextReview=Math.min(row.nextReview??Infinity,time);
  };
  const cover=(row,time)=>{
    if(Number.isSafeInteger(time))row.through=Math.min(row.through??Infinity,time);
  };
  const miss=(row,reason)=>{if(row.missing.length<4&&!row.missing.includes(reason))row.missing.push(reason);};
  const trip=w.journey;
  if(trip){
    const travel=area('journey',trip.days?.at(-1)?.regional?.engine??sourceVersion);
    cover(travel,minute(trip.segments?.at(-1)?.at));
    if(trip.plan?.mounts>(trip.plan.mountIds?.length??0))miss(travel,'individual mount sheets');
    if(trip.pendingExposure||trip.incident||trip.blockedAt||trip.status==='camp')earliest(travel,current);
    if(trip.pendingExposure)miss(travel,'traveler protection');
    if(trip.blockedAt)miss(travel,'road clearance');
    if(trip.incident)miss(travel,'response to interruption');
    const binding=trip.incident?.regional?.binding;
    for(const ref of binding?.missing||[])miss(travel,ref);
  }
  const owners=new Map((w.living?.owners||[]).map(o=>[o.id,o]));
  const last=new Map();
  for(const entry of w.living?.ledger||[])last.set(entry.id,entry.at);
  for(const scheme of w.schemes||[]){
    if(scheme.status==='resolved')continue;
    const owner=owners.get(scheme.id);
    const kind=scheme.resolver==='local-market'?'market':owner?.type==='dispatch'?'delivery':owner?.scope==='companion'?'companions':
      owner?.business?'local businesses':owner?.storyId?'stories':'local plans';
    const row=area(kind,localVersion);
    earliest(row,scheme.nextDue);
    cover(row,last.get(scheme.id)??owner?.business?.throughMinute??minute(scheme.provenance?.at));
    if(scheme.resolver==='living-world'&&!owner)miss(row,'missing plan owner');
  }
  if(d){
    const through=campaignMoment(d.through);
    for(const name of ['scheme','estate','market'])cover(area(name,sourceVersion),through);
    for(const account of Object.values(d.estates)){
      const day=account.review?.closedThroughDay;
      if(Number.isSafeInteger(day))cover(areas.estate,(day+1)*1440);
      else miss(areas.estate,'last closed operating day');
    }
    for(const due of reviewDueDomains(d,{through:'D99999T23:59'}))
      earliest(area(due.kind==='supply'?'market':due.kind,sourceVersion),dueMinute(due));
    for(const p of Object.values(d.pendingChecks||{}))earliest(area('checks',sourceVersion),campaignMoment(p.at));
    for(const gap of d.gaps||[])miss(area('import',sourceVersion),String(gap.domain).slice(0,96));
    if(d.schemeCoverage?.status==='partial')miss(areas.scheme,'incomplete scheme register');
  }
  const due=Object.values(areas).map(a=>a.nextReview).filter(Number.isSafeInteger);
  return {privateToDM:true,asOf:current,nextReview:due.length?Math.min(...due):null,areas};
}

// Campaign-neutral prompts. Only expose them to the private DM when the
// current save still owns the matching starter, locations and route.
export function quayPilot(state){
  const content=state.contentSnapshot,adventure=content?.adventure;
  if(state.sourceImport||adventure?.id!=='glass-below-the-water'||state.world.journey)return;
  const route=adventure.routes?.find(r=>r.id==='quay-glazier'&&r.minutes===5&&r.from===adventure.startingLocationId&&r.to==='atlas.north-quay-glazier.a8e604f7');
  const from=sceneLocationId(state);
  if(!route||![route.from,route.to].includes(from))return;
  const to=from===route.from?route.to:route.from;
  try{if(travelRoute(state,content,to)?.id!==route.id)return;}catch{return;}
  const candidates={
    'nessa-reed':{role:'potential buyer',routine:'Check the cut panes at the glazier. Seek usable glass only with a real need, quoted terms and funds. Finding the apprentice comes first.'},
    'orlan-voss':{role:'rival',routine:'Seek a buyer for the prism to cover the debt. Check access and salvage progress before moving it.'},
    'tammel-vane':{role:'potential companion',routine:'Check the line at the quay. Weigh any offer against pay, safe conditions and concern for his sister. He can refuse or leave.'}
  };
  const leads=[];
  for(const [id,definition] of Object.entries(candidates)){
    const actor=state.world.actors.find(a=>a.id===id);
    const owner=adventure.actors?.find(a=>a.id===id);
    if(!actor||!owner?.motive||actor.dead||actor.defeated||actor.absent||actor.locationId!==owner.locationId)continue;
    if(state.world.living?.owners?.some(o=>o.actorId===id)||state.world.schemes.some(s=>s.actorId===id&&s.status!=='resolved'))continue;
    leads.push({id,...definition,motive:owner.motive,locationId:actor.locationId});
  }
  return {privateToDM:true,source:adventure.id,version:adventure.version,route:{id:route.id,from,to,minutes:route.minutes},leads,
    use:'Preparation only. Check actual introductions, location, knowledge, means, refusals and permission before use. No automatic offers, travel, new roster members or transactions.'};
}
