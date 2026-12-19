import {questDirection} from './adventure-pacing.mjs';
// All work here is a projection of one verified head. These routines have no
// provider, dice, save or clock writer and are safe on disconnected computers.
import {createHash} from 'node:crypto';
import {estateContext,auditBusiness} from './estate-operations.mjs';
import {storyContext} from './story-initiative.mjs';
import {simulationStatus} from './simulation-status.mjs';
import {marketOpen,saleReleased,dealerKey} from './market-access.mjs';
import {reviewDueDomains,dueMinute} from './campaign-domains.mjs';
import {campaignOpening,localContent} from './first-adventures.mjs';
import {openingEvidence} from './opening-play.mjs';
import {marketResearch} from './market-research.mjs';

export const lanes=['atlas','estates','quests','shops','maintenance'];
export const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const list=x=>Array.isArray(x)?x:[];
const values=x=>Object.values(x||{});
const brief=(v,n=180)=>typeof v==='string'?v.slice(0,n):'';
const minute=c=>c.day*1440+c.minute;
const order=(a,b)=>(a.due??Infinity)-(b.due??Infinity)||String(a.id).localeCompare(String(b.id));
const fields=(v,names)=>Object.fromEntries(names.split(' ').filter(k=>v?.[k]!=null).map(k=>[k,v[k]]));
const focus=(rows,offset,limit)=>rows.length<=limit?rows:Array.from({length:limit},(_,i)=>rows[(i+offset)%rows.length]);

// Only player-known names and their already disclosed containment relationships
// belong in the renderer. No inferred routes, offscreen travel or hidden maps.
export function gazetteer(known){
  const places=new Map(list(known?.locations).filter(x=>x?.name&&x.id).map(x=>[x.id,x]));
  return [...places.values()].map(p=>{
    const seen=new Set([p.id]),parents=[];
    let ancestor=places.get(p.parentId);
    while(ancestor&&!seen.has(ancestor.id)){
      seen.add(ancestor.id);parents.unshift(ancestor.name);ancestor=places.get(ancestor.parentId);
    }
    return {id:p.id,name:p.name,parents};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}

function atlas(s,previous,story){
  const places=gazetteer(s.known),old=new Map(list(previous?.places).map(p=>[p.id,p]));
  const index=new Map(places.map(p=>[p.id,p])),names=new Map(),issues=[];
  for(const p of places){
    const before=old.get(p.id);
    p.firstIndexed=before?.firstIndexed??s.revision;
    p.changed=before?.name===p.name&&digest(before.parents)===digest(p.parents)?before.changed:s.revision;
    const key=p.name.toLowerCase().trim(),other=names.get(key);
    if(other)issues.push({id:p.id,also:other,check:'distinguish names by parent and local source'});
    names.set(key,p.id);
  }
  for(const p of list(s.known?.locations)){
    if(p.parentId&&!index.has(p.parentId))issues.push({id:p.id,check:'parent still unconfirmed to player'});
  }
  const here=s.scene?.locationId||s.scene?.id;
  // The base package includes a different starter. Only the selected
  // adventure can supply edges. A private exit grants no player discovery.
  const content=!s.sourceImport&&s.contentSnapshot?localContent(s.contentSnapshot,story):null;
  const nodes=new Map([...list(content?.atlas?.locations),...list(s.world.locations)].map(p=>[p.id,p]));
  const nearby=new Set();
  for(let id=here;id&&!nearby.has(id);id=nodes.get(id)?.parentId)nearby.add(id);
  // A past traversal is evidence of access on that date only. Never infer
  // reverse access or add an untravelled branch to the player's map.
  const journeys=list(s.world.journeys).filter(j=>j.status==='arrived'&&j.arrived&&list(j.actorIds).includes(s.character.id));
  const traversed=journeys.filter(j=>j.from===here||j.to===here);
  const routes=list(content?.adventure?.routes).filter(r=>r.from===here||r.to===here&&r.bidirectional)
    .map(r=>{
      const destination=r.from===here?r.to:r.from;
      nearby.add(destination);
      const trips=traversed.filter(j=>j.from===here&&j.to===destination&&(!j.routeId||r.id===j.routeId));
      return {...fields(r,'id from to minutes basis bidirectional'),destination,name:nodes.get(destination)?.name,
        pastOutboundTrips:trips.length,lastArrival:trips.at(-1)?.arrived,
        destinationKnown:index.has(destination)};
    }).sort((a,b)=>a.minutes-b.minutes);
  const local=list(s.world.locations).map(p=>({...fields(p,'id name parentId mapId'),known:index.has(p.id),refs:list(p.sourceReferences).slice(0,3)}));
  // A distant duplicate still needs both player-known records to investigate it.
  // Do not look up missing parents or aliases in the private atlas.
  const known=new Map(list(s.known?.locations).map(p=>[p.id,p]));
  const localIssue=p=>nearby.has(p.id)||nearby.has(p.also);
  const conflicts=issues.slice().sort((a,b)=>Number(localIssue(b))-Number(localIssue(a))).slice(0,5)
    .map(p=>({...p,local:localIssue(p),places:[p.id,p.also].filter(id=>index.has(id)).map(id=>({
      ...fields(index.get(id),'id name parents'),...fields(known.get(id),'region')
    }))}));
  return {places,issues,routes,brief:{here,completedLegs:journeys.length,
    recentTrips:traversed.slice(-5).map(j=>fields(j,'routeId from to minutes arrived')),
    recent:places.filter(p=>nearby.has(p.id)||p.changed>0)
    .sort((a,b)=>Number(nearby.has(b.id))-Number(nearby.has(a.id))||b.changed-a.changed).slice(0,8),
    local:local.filter(p=>nearby.has(p.id)).slice(-5),routes:routes.slice(0,8),edition:content?.adventure?.id,
    issues:conflicts,placeCount:places.length,issueCount:issues.length,omittedIssues:issues.length-conflicts.length}};
}

function operatingHistory(ops,ledger,through,now){
  const bills={};
  for(const b of ops.bills){
    const row=bills[b.type]??={chargedCp:0,paidCp:0,overdueCp:0,dueNowCp:0,futureCp:0};
    row.chargedCp+=b.originalCp;
    row.paidCp+=b.originalCp-b.dueCp;
    const dueAt=through+(b.dueDay-ops.days)*1440;
    row[dueAt>now?'futureCp':dueAt===now?'dueNowCp':'overdueCp']+=b.dueCp;
  }
  const shifts=ledger.filter(r=>r.period?.days>0);
  const total=k=>shifts.reduce((n,r)=>n+(r.period[k]||0),0);
  const latest=shifts.at(-1),accepted=ops.orders.filter(o=>['accepted','paid'].includes(o.status));
  const periods=shifts.map(r=>r.period);
  const gaps=periods.filter((p,i)=>p.throughMinute-p.days*1440!==
    (i?periods[i-1].throughMinute:through-ops.days*1440)).length;
  return {bills,recordedDays:total('days'),production:total('output'),materialsUsed:total('consumed'),
    discontinuities:gaps,acceptedUnits:accepted.reduce((n,o)=>n+o.quantity,0),
    recentAcceptances:accepted.slice(-3).map(o=>fields(o,'id actorId gradeId quantity amountCp acceptedAt status')),
    currentTaxBaseCp:ops.revenueCp-ops.expenseCp-ops.openingProfitCp+ops.lossCarryCp,
    payrollCp:total('payrollCp'),upkeepCp:total('upkeepCp'),assessedTaxCp:total('taxCp'),
    revenueCp:ops.revenueCp,expenseCp:ops.expenseCp,completedOrders:ops.orders.filter(r=>r.status==='paid').length,
    latestClose:latest&&{id:latest.eventId,...fields(latest.period,'throughMinute days output blocked')},
    last30Days:shifts.filter(r=>r.period.throughMinute>through-30*1440).reduce((totals,r)=>{
      const p=r.period;
      if(p.throughMinute-p.days*1440<through-30*1440){totals.partial=true;return totals;}
      totals.days+=p.days;totals.output+=p.output;
      if(p.blocked)totals.lastBlock=p.blocked;
      return totals;
    },{days:0,output:0})};
}

function estates(s,now,imported){
  const postings=new Map();
  for(const row of list(s.world.living?.ledger)){
    if(!postings.has(row.id))postings.set(row.id,[]);
    postings.get(row.id).push(row);
  }
  const owners=list(s.world.living?.owners).filter(o=>o.business||o.type==='property');
  const books=owners.map(o=>{
    if(o.type==='property')return {id:o.id,name:o.name,locationId:o.locationId,title:o.title,
      account:{ownerId:o.title.ownerId},status:'held',checks:['Title held. Verify operating terms before any work.']};
    const b=o.business,ops=b.operations;
    const account=ops?estateContext({world:{living:{owners:[o]}}}).accounts[0]:
      fields(b,'ownerId cashCp payrollDueCp upkeepDueCp taxDueCp stock salesCp capacity');
    const days=Math.max(0,Math.floor((now-b.throughMinute)/1440))||0;
    const bills=list(ops?.bills).filter(b=>b.dueCp>0);
    const orders=list(ops?.orders).filter(x=>!['paid','cancelled'].includes(x.status));
    const checks=[];
    let audit;
    if(ops){
      try{audit=auditBusiness(b);}catch{audit={balanced:false};}
      if(!audit.balanced)checks.push('balance mismatch, verify original postings before any further work');
    }
    if(days)checks.push('verify every elapsed shift and roster before closing');
    if(account.blocked?.length)checks.push('verify production gates');
    if(account.availableCp<0)checks.push('insufficient free reserve');
    if(bills.length)checks.push('verify creditor, balance and mandate before disbursement');
    if(orders.length)checks.push('check reservation, transport, acceptance and collections separately');
    if(o.status==='waiting'&&o.nextDue<=now)checks.push('review before moving time');
    const through=b.throughMinute,operations=ops&&{
      history:operatingHistory(ops,postings.get(o.id)||[],through,now),
      through,closedShifts:ops.days,mandate:ops.mandate??null,startedAt:through-ops.days*1440,
      nextPayroll:through+(ops.payEveryDays-ops.days%ops.payEveryDays)*1440,
      nextTax:through+(ops.periodDays-ops.days%ops.periodDays)*1440,
      calendar:fields(ops,'cycleDays workDays payOnRestDays payEveryDays periodDays bands'),
      assigned:list(ops.staff).map(r=>{
        const a=s.world.actors.find(a=>a.id===r.actorId);
        return {...fields(r,'actorId role dailyCp'),recorded:!!a,...fields(a,'locationId absent present dead defeated')};
      }),
      capacity:b.capacity,storage:b.stock,inputs:list(ops.inputs).map(r=>fields(r,'material stock costCp')),
      grades:list(ops.grades).map(r=>fields(r,'id stock reserved costCp material perUnit unit'))
    };
    if(ops&&(operations.history.recordedDays!==ops.days||operations.history.discontinuities))checks.push('reconcile elapsed days against the posting history');
    return {id:o.id,...(o.title?{name:o.name,locationId:o.locationId,title:o.title}:{}),due:o.nextDue,operator:o.actorId,account,days,checks,operations,balanced:audit?.balanced,
      through,unpostedMinutes:now-through,billCount:bills.length,orderCount:orders.length,
      rates:fields(b,'product unitCp wagesCp upkeepCp outputPerDay capacity taxBps payees'),
      bills:[...bills].sort((a,b)=>a.dueDay-b.dueDay).slice(0,6).map(x=>({
        ...fields(x,'id type creditorId originalCp dueCp'),operatingDay:x.dueDay,
        dueAt:operations.startedAt+x.dueDay*1440,payableNow:operations.startedAt+x.dueDay*1440<=now})),
      orders:orders.slice(0,6).map(x=>fields(x,'id actorId status gradeId quantity amountCp receivableCp advanceCp confirmedAt firstDay lastDay'))};
  });
  for(const [id,a] of Object.entries(s.campaignDomains?.estates||{})){
    const reviews=imported.filter(r=>r.id===id||r.estateId===id);
    const balances=records=>values(records).reduce((sum,item)=>sum+item.balanceCp,0);
    const balanced=a.enabled!==false&&balances(a.obligations)===a.liabilitiesCp&&balances(a.receivables)===a.receivablesCp;
    const expected=list(a.coverage?.open_order_ids);
    const open=values(a.orders).filter(x=>x.nextDay!==null).sort((x,y)=>x.nextDay-y.nextDay);
    // Imported obligations are keyed by ledger reference, not by a nested id.
    const unpaid=Object.entries(a.obligations||{}).filter(([,x])=>x.balanceCp>0)
      .map(([id,x])=>({id,...fields(x,'balanceCp creditorId dueDay dueAt')}));
    books.push({id,imported:true,due:reviews[0]?.due,lastClosed:a.review?.closedThroughDay,balanced,
      missingOrderIds:expected.filter(key=>!Object.hasOwn(a.orders||{},key)),orderCount:open.length,
      billCount:unpaid.length,unpaidTotalCp:unpaid.reduce((n,x)=>n+x.balanceCp,0),
      account:fields(a,'cashCp liabilitiesCp receivablesCp incomeCp expenseCp'),
      unpaid:unpaid.slice(0,32),orders:open.slice(0,32).map(o=>fields(o,'id status nextDay')),reviews:reviews.slice(0,4)});
  }
  books.sort(order);
  const totals=key=>books.reduce((n,b)=>n+(b[key]||0),0);
  const coverage={asOf:now,count:books.length,due:books.filter(b=>b.due!=null&&b.due<=now).length,
    next:books.find(b=>b.due>now)?.due,openOrders:totals('orderCount'),outstandingBills:totals('billCount'),
    missingOrderCount:books.reduce((n,b)=>n+list(b.missingOrderIds).length,0),
    elapsedFullShifts:totals('days'),unverified:books.filter(b=>b.balanced!==true||b.missingOrderIds?.length).map(b=>b.id)};
  const priority=[...books].sort((a,b)=>Number(b.balanced===false)-Number(a.balanced===false)||order(a,b));
  return {books,brief:{accounts:priority.slice(0,12),count:books.length,coverage,upcoming:imported.slice(0,8)}};
}

function quests(s,now,story,store){
  const stories=list(s.known?.quests),plans=list(s.world.living?.owners);
  const byId=new Map(stories.map(q=>[q.id,q]));
  const roster=stories.map(q=>({id:q.id,title:brief(q.title),status:q.status,
    offerer:q.offererId,
    ...((q.terms||q.description)?.length>600?{termsTruncated:true,terms:'Read the complete quest before relying on any terms.'}:
      {terms:brief(q.terms||q.description,600)}),last:q.lastEvidence?.requestId}));
  const openings=plans.filter(o=>o.opening||o.storyId||o.questId||o.template).map(o=>{
    const quest=byId.get(o.questId||o.storyId);
    return {id:o.id,actor:o.actorId,lead:brief(o.goal),due:o.nextDue,plan:o.status,
      disposition:quest?.status||'unintroduced',trigger:brief(o.opening?.nextTrigger),constraint:brief(o.constraint)};
  }).sort(order);
  const available=roster.filter(q=>['active','accepted','offered','open'].includes(q.status));
  const holds=roster.filter(q=>!available.includes(q));
  const guidance=row=>{
    const q=byId.get(row.id);
    return {...row,...(!row.termsTruncated?{pacing:questDirection(q)}:{})};
  };
  const waiting=openings.filter(o=>o.plan==='waiting'&&o.disposition==='unintroduced');
  let opening;
  if(story?.edition===3){
    const chapter=story.chapters.find(c=>!s.progression.awards.some(a=>a.id===c.id));
    const evidence=openingEvidence(s,story,chapter,store);
    if(evidence){
      const events=list(evidence.observed);
      opening={id:story.public.id,edition:3,source:s.initialization.firstAdventure.sha256,
        closed:!chapter,...evidence,observed:events.slice(-12),eventCount:events.length,
        alreadyPaid:events.some(e=>e.paid),witnessedChanges:events.flatMap(e=>e.changes.map(c=>c.code))};
    }
  }
  return {roster,openings,brief:{opening,active:focus(available,s.revision,6).map(guidance),protected:holds.slice(-6).map(guidance),openings:waiting.slice(0,4),
    dispositions:holds.map(q=>fields(q,'id status')),completedChapters:list(s.progression?.awards).map(a=>a.id),
    activeCount:available.length,unintroducedCount:waiting.length,initiative:storyContext(s),
    pending:list(s.world.closureNews).filter(r=>!r.delivery).slice(-4),now}};
}

function shops(s,now,imported){
  const d=s.campaignDomains;
  const history=list(s.world.marketHistory).filter(r=>r.lotId&&r.outcome);
  const dealers=list(s.world.localMarkets).map(m=>({id:m.id,location:m.locationId,seller:m.sellerId,
    status:m.status,due:m.nextDue,revision:m.revision,trade:m.trade,tillCp:m.tillCp,
    retired:m.lots.filter(l=>!['available','incoming'].includes(l.status)).map(l=>fields(l,'id name status buyerId')),
    stock:m.lots.filter(l=>['available','incoming'].includes(l.status)).map(l=>fields(l,'id name priceCp status arrival route due effect titleBasis reviewDays')),
    action:m.nextDue<=now&&m.nextDue!==null?'review':m.status==='open'?'verify live terms':'hold'}));
  if(d){
    const lots=values(d.markets),byDealer=new Map();
    for(const lot of lots){
      const id=dealerKey(lot);
      if(!byDealer.has(id))byDealer.set(id,[]);
      byDealer.get(id).push({id:lot.id,name:lot.name,quantity:lot.quantity,priceGp:lot.priceGp,
        released:!!(lot.quantity>0&&marketOpen(d,lot)&&saleReleased(lot)),incoming:lot.incoming?.arrivalDay});
    }
    for(const [id,row] of Object.entries(d.marketReviews||{})){
      dealers.push({id,imported:true,location:row.raw?.Settlement,seller:row.raw?.Dealer,
        due:imported.find(r=>r.id===id)?.due??(Number.isInteger(row.nextDay)?row.nextDay*1440:null),
        stock:byDealer.get(id)||[],signal:row.pendingSignal?.signal,status:row.lastOutcome||row.raw?.Status});
    }
  }
  dealers.sort(order);
  const short=m=>({...m,stock:m.stock.slice(0,4),lotCount:m.stock.length,retired:m.retired?.slice(-4),retiredCount:m.retired?.length});
  const here=s.scene.locationId||s.scene.id;
  const survey=list(s.world.marketSurveys).find(r=>r.locationId===here);
  const coverage={asOf:now,due:dealers.filter(m=>m.due!=null&&m.due<=now).length,
    next:dealers.find(m=>m.due>now)?.due,lots:dealers.reduce((n,m)=>n+m.stock.length,0)};
  const candidates=!survey&&!s.sourceImport&&!d?marketResearch(here):undefined;
  return {dealers,brief:{count:dealers.length,coverage,candidates,upcoming:imported.slice(0,6),reviews:dealers.slice(0,4).map(short),
    history:{reviewCount:history.length,receipts:history.filter(r=>r.outcome==='arrive').length,
      rolls:history.filter(r=>r.roll).length,latest:history.slice(-5).map(r=>fields(r,'id lotId at outcome priceCp nextDue'))},
    survey:survey&&{scale:survey.scale,contacts:survey.contacts,at:survey.at},
    nearby:dealers.filter(m=>m.location===here||m.location===s.scene.name).slice(0,3).map(short)}};
}

function knowledge(actor,s){
  const memory=actor===s.character?s.known?.facts:actor.knowledge;
  const facts=typeof memory==='string'?[memory]:list(memory);
  return {count:facts.length,recent:facts.slice(-4).map(f=>({
    ...fields(f,'id certainty speakerId'),text:brief(typeof f==='string'?f:f.text||f.description,220),
    source:f.provenance?.operationId||f.lastEvidence?.requestId}))};
}

// Evidence is deliberately per person. Being in the party, standing nearby
// and owning an item are all distinct from witnessing or learning a fact.
export function reviewSubjects(s,lane,plan){
  if(lane==='atlas')return [];
  const party=[s.character,...list(s.party)],here=s.scene.locationId||s.scene.id;
  const ids=new Set(lane==='shops'?plan.shops.dealers.map(d=>d.seller):
    lane==='estates'?plan.estates.brief.accounts.flatMap(b=>[b.operator,...list(b.operations?.assigned).map(r=>r.actorId),
      ...list(b.bills).map(r=>r.creditorId),...list(b.orders).map(r=>r.actorId)]):[]);
  const story=['quests','maintenance'].includes(lane);
  const actors=story?[...party,...s.world.actors.filter(a=>a.locationId===here)]:
    s.world.actors.filter(a=>ids.has(a.id));
  return actors.slice(0,10).map(a=>({
    ...fields(a,'id name locationId absent present visible dead defeated statsComplete'),
    ...(!story?{}:{
      role:a===s.character?'player':party.includes(a)?'companion':'local',
      indexedForPlayer:party.includes(a)||list(s.known?.actors).some(r=>r.id===a.id),
      knowledge:knowledge(a,s),motive:brief(a.motive,250),
      ...fields(a,'languages hp ac passivePerception'),...(lane==='maintenance'?{currency:a.currency}:{}),
      ...(party.includes(a)?{currency:a.currency,resources:list(a.resources).slice(0,16).map(r=>fields(r,'id current max recovery')),
        effects:list(a.effects).slice(-8).map(r=>fields(r,'id name sourceId expiresAt duration')),
        concentration:a.concentration?.id||a.concentration?.spellId||!!a.concentration,
        conditions:list(a.conditions).slice(-8).map(c=>typeof c==='string'?c:fields(c,'id kind name until')),
        inventoryCount:list(a.inventory).length,
        inventory:lane==='maintenance'?list(a.inventory).slice(0,24).map(i=>fields(i,'id name quantity equipped attuned titleEventId')):undefined}:{}),
    })
  }));
}

// Receipt by the intended NPC and disclosure to the player can be months
// apart. Keep them distinct even after the original event leaves the tail.
function developments(s){
  const owners=list(s.world.living?.owners);
  const independent=owners.filter(o=>o.type==='undertaking'&&!o.business);
  const counts=new Map();
  for(const event of list(s.world.living?.ledger)){
    if(!['attempt','hold'].includes(event.action))continue;
    const row=counts.get(event.id)||{attempts:0,successfulAttempts:0,failedAttempts:0,holds:0};
    if(event.action==='hold')row.holds++;
    else{
      row.attempts++;
      if(event.success===true)row.successfulAttempts++;
      if(event.success===false)row.failedAttempts++;
    }
    counts.set(event.id,row);
  }
  const dispatches=owners.filter(o=>o.type==='dispatch');
  const news=list(s.world.news);
  return {planCount:independent.length,
    plans:[...independent].sort((a,b)=>(a.nextDue??Infinity)-(b.nextDue??Infinity)).slice(0,8).map(o=>({
      ...fields(o,'id actorId scope sector status nextDue'),recorded:counts.get(o.id)||{attempts:0,holds:0},
      stepsRequired:o.steps,stepsAchieved:o.progress,stepsRemaining:Math.max(0,o.steps-o.progress),effortRemaining:o.effort,
      goal:brief(o.goal),constraint:brief(o.constraint),last:fields(o.lastOutcome,'at success eventId')})),
    transmissions:dispatches.length,deliveredToNPC:dispatches.filter(o=>o.status==='delivered').length,
    sharedWithPlayer:news.filter(n=>n.disclosure).length,
    reports:news.slice(-6).map(n=>({...fields(n,'id at speakerId sourceEventId'),statement:brief(n.statement),
      playerReceipt:n.disclosure?fields(n.disclosure,'at speakerId eventId'):null,
      dispatches:dispatches.filter(d=>d.newsId===n.id).slice(-4).map(d=>({
        ...fields(d,'id actorId recipientId status departed nextDue mode'),arrival:d.lastOutcome?.route?.arrived_at}))}))};
}

function maintenance(s,now,history){
  const schemes=list(s.world.schemes).filter(o=>o.status!=='resolved').map(o=>({
    id:o.id,actor:o.actorId,due:o.nextDue,goal:brief(o.objective||o.description),resolver:o.resolver
  })).sort(order);
  const problems=[],ids=new Set();
  for(const o of list(s.world.living?.owners)){
    if(o.status==='waiting'&&!schemes.some(r=>r.id===o.id&&r.due===o.nextDue))problems.push({id:o.id,check:'missing or mismatched review'});
  }
  for(const m of list(s.world.localMarkets)){
    const lots=m.lots.filter(l=>['available','incoming'].includes(l.status));
    if(lots.length&&(!schemes.some(r=>r.id===m.id&&r.due===m.nextDue)||m.nextDue!==Math.min(...lots.map(l=>l.due))))
      problems.push({id:m.id,check:'dealer stock review mismatch'});
  }
  let items=0,resources=0;
  for(const a of [s.character,...list(s.party),...list(s.world.actors)].filter(Boolean)){
    for(const r of list(a.resources)){
      resources++;
      if(Number.isFinite(r.current)&&(r.current<0||Number.isFinite(r.max)&&r.current>r.max))
        problems.push({id:a.id,resource:r.id,check:'verify resource balance against source and latest use'});
    }
    for(const item of list(a.inventory)){
      items++;
      const key=item.titleEventId&&item.id+'@'+item.titleEventId;
      if(key&&ids.has(key))problems.push({id:item.id,check:'verify split custody'});
      if(key)ids.add(key);
    }
  }
  const due=schemes.filter(r=>r.due!=null&&r.due<=now);
  const reports=list(s.world.news).filter(n=>!n.disclosure).map(n=>fields(n,'id sourceEventId locationId speakerId'));
  return {schemes,problems,brief:{history,reviewed:{items,resources,schemes:schemes.length,due:due.length,undisclosedToPlayer:reports.length},
    problems:problems.slice(0,6),due:due.slice(0,8),next:schemes.slice(0,8),
    undisclosedToPlayer:reports.slice(-5),coverage:simulationStatus(s),pendingDecision:brief(s.pendingDecision)}};
}

export function planWorld(state,previous,history,store){
  const now=minute(state.clock);
  const imported=state.campaignDomains?reviewDueDomains(state.campaignDomains,{through:'D99999T23:59'}).map(r=>({
    ...fields(r,'id kind estateId'),due:dueMinute(r)
  })).sort(order):[];
  const story=campaignOpening(state);
  const lanesData={atlas:atlas(state,previous?.atlas,story),
    estates:estates(state,now,imported.filter(r=>['estate','order'].includes(r.kind))),
    quests:quests(state,now,story,store),shops:shops(state,now,imported.filter(r=>['market','supply'].includes(r.kind))),
    maintenance:maintenance(state,now,history)};
  lanesData.maintenance.brief.importedSchemes=imported.filter(r=>r.kind==='scheme').slice(0,8);
  const offscreen=developments(state);
  lanesData.quests.brief.offscreen=offscreen;
  const {routes,recentTrips}=lanesData.atlas.brief;
  lanesData.quests.brief.travel={routes,recentTrips};
  lanesData.maintenance.brief.offscreen=offscreen;
  lanesData.maintenance.brief.crossChecks={estates:lanesData.estates.brief.coverage,shops:lanesData.shops.brief.coverage,
    outstanding:lanesData.estates.brief.accounts.filter(b=>b.billCount).map(b=>({
      id:b.id,count:b.billCount,balances:fields(b.account,'cashCp dueCp availableCp liabilitiesCp'),
      first:(b.bills||b.unpaid||[]).slice(0,3)})),
    dealerChecks:lanesData.shops.brief.reviews.map(m=>({id:m.id,due:m.due,revision:m.revision,
      lotCount:m.lotCount,recorded:m.stock.map(l=>fields(l,'id status priceCp priceGp arrival due released'))})),
    knownPlaces:lanesData.atlas.places.length,localConflicts:lanesData.atlas.brief.issues.filter(p=>p.local),
    currentTerms:lanesData.quests.brief.active.map(q=>fields(q,'id offerer title terms status termsTruncated')),
    protected:lanesData.quests.brief.dispositions.slice(-12),
    activeQuests:lanesData.quests.brief.activeCount,openingChapter:lanesData.quests.brief.opening?.chapter?.id};
  const opening=lanesData.quests.brief.opening;
  if(opening)lanesData.maintenance.brief.opening=fields(opening,'id source elapsed site layout visibility funding alreadyPaid observed closed');
  for(const book of lanesData.estates.books){
    const gap=book.operations&&(book.operations.history.recordedDays!==book.operations.closedShifts||book.operations.history.discontinuities);
    if(book.balanced!==false&&!book.missingOrderIds?.length&&!gap)continue;
    const issue={id:book.id,check:gap?'reconcile missing shift postings':book.missingOrderIds?.length?'reconcile missing order references':'verify estate balances from the actual ledger'};
    lanesData.maintenance.problems.push(issue);lanesData.maintenance.brief.problems.push(issue);
  }
  // Remove absent optional fields before hashing and storage.
  return JSON.parse(JSON.stringify(lanesData));
}
