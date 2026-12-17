// Private, instance-owned adjudication. Never run from startup, maintenance or panels.
import {canHear,canSpeak} from './knowledge-boundaries.mjs';
import {creditNews} from './closure-news.mjs';
import {STORY_GUIDE,actorSite,prepareStory,personalPlan,recordDevelopment,discloseDevelopment} from './story-initiative.mjs';
import {actorIsPresent} from './local-interaction.mjs';
import {currentOffer} from './market-access.mjs';
import { replayingLegacy } from './domain-activity.mjs';
import { campaignMoment, campaignStamp, assessPositiveProfitCp, accrueDailyRatesCp, copperToGp } from './campaign-domains.mjs';
import {ESTATE_GUIDE,resolveEstate,closeEstate,estateContext} from './estate-operations.mjs';
import {DELIVERY_GUIDE,openingEvent,checkTemplate,verifyOpeningOffer} from './adventure-delivery.mjs';
import {PLAN_GUIDE,validatePlan,triggerPlan,validateParticipants,clockCheck} from './independent-plans.mjs';
import createInformationNetwork from './compiled/information-network.mjs';
const network=createInformationNetwork({moment:campaignMoment});
const minute=clock=>clock.day*1440+clock.minute;
const stamp=n=>campaignStamp({day:Math.floor(n/1440),minute:n%1440});
const rows=v=>Array.isArray(v)?v:[];
const clone=structuredClone;
const sectors=['political','military','religious','criminal','supernatural','economic','estate','market','personal'];
const scopes=['local','city','regional','multi-state','continental','global','companion'];
const livingEvents = new Set(['undertaking','dispatch','review','sale','deed','settle','opportunity','signal','briefing']);
export const isLivingEvent=kind=>livingEvents.has(kind);
const isActorAt=(a,id)=>a?.locationId===id&&!a.absent&&a.present!==false&&!a.defeated&&!a.dead;
const moneyKeys=['unitCp','wagesCp','upkeepCp','taxBps','outputPerDay','capacity','product'];
const dueError='SCHEME_REVIEW_REQUIRED';

export const LIVING_GUIDE=`DM-private record_fiction schemas. Imports allow local dispatch, briefing, personal plans, linked story plans and their own review, signal and opportunity steps. Imported source schemes and businesses retain their own resolvers. Use when grounded by actual local history or retrieved shared definitions. No imported outcomes. Read campaign_record_read living by id, or world/living for the ledger.
undertaking {kind,id,actorId,name,scope:local|city|regional|multi-state|continental|global|companion,sector:political|military|religious|criminal|supernatural|economic|estate|market|personal,goal,constraint,steps,effort,nextDue,triggerId?,knowledgeId?,storyId?,onCompletion?,template?,templateId?,plan?,check?:{dc,modifier},business?:{product,unitCp,wagesCp,upkeepCp,taxBps,outputPerDay,capacity,payees?:{payroll?,upkeep?,tax?}}}. An NPC or faction's actual lead, finite effort, milestone count and optional uncertain d20 fixed before resolution. nextDue is absolute day*1440+minute. Cite verified sourceRefs, or triggerId of actual event known to lead. Template is a read shared path, local adaptation only. Offer via quest with optional undertakingId separately. Business is an NPC enterprise with daily costs, empty opening stock and cash; no free property or player obligations.
dispatch {kind,id,newsId,recipientId,mode:road|ship|official-courier|guild|temple,minutes}. Established private news to a located NPC via real route.
For pigeon or magical mode additionally give transport:{senderId,origin,destination,poolId,before,basis} and cite the exact channel source. The actual independent sender must own a verified available dedicated resource. A homing-pigeon pool must name its trained homeLoft. A message-channel pool must name the exact recipientId and destination. One bird or use leaves at dispatch. No implicit reverse service, spellcasting, paired stones, replies or refunds. Review at arrival and hold or end if delivery fails.
review {kind,id,expectedNextDue,action:attempt|hold|end,nextDue:number|null}. For earliest due living-world plan. Hold requires actual obstruction and next time. Attempt resolves fixed check and effort, or delivers dispatch. Give next time for ongoing work; closes automatically on completion/exhaustion. No offscreen disclosure.
sale {kind,id,buyerId,quantity,beforeStock,beforeCp}. Actual agreed local sale from enterprise stock. State actual terms and cite interactions. Seller relationship trade agreement sets itemId=id, quantity, amountCp=total. No auto-payment.
deed {kind,id,beforeCp,priceCp,sellerBeforeCp} actual player purchase with NPC operator retained, trade itemId=deed-<id>, quantity 1. settle {kind,id,account:payroll|upkeep|tax,beforeCashCp,beforeDueCp,amountCp,recipientBeforeCp} pays a pre-established local NPC creditor only from enterprise cash. Player property needs explicit authority.
${DELIVERY_GUIDE}
${PLAN_GUIDE}
${STORY_GUIDE}
${ESTATE_GUIDE}`;

export function livingContext(state) {
  const living=state.world?.living;
  if(!living)return undefined;
  const now=minute(state.clock);
  const index=rows(living.owners).filter(o=>o.status==='waiting').sort((a,b)=>a.nextDue-b.nextDue||a.id.localeCompare(b.id));
  const compact=({id,actorId,scope,sector,name,nextDue,effort,steps,progress,locationId})=>({id,actorId,scope,sector,name,nextDue,effort,steps,progress,locationId});
  const signals=[];
  // Identify plausible actual signals, preserving the DM's judgment about causation.
  const recent=rows(state.world.events).slice(-32).reverse();
  for(const owner of index.filter(o=>o.plan?.wakeOn?.length&&o.nextDue>now).slice(0,12)){
    const actor=rows(state.world.actors).find(a=>a.id===owner.actorId)||rows(state.party).find(a=>a.id===owner.actorId);
    if(!actor)continue;
    const previous=owner.lastOutcome?.eventId||owner.provenance.requestId+':'+owner.provenance.operationId;
    for(const event of recent){
      if(event.id===previous)break;
      if(!owner.plan.wakeOn.includes(event.kind)||!witnessed(state,actor,event.id,event))continue;
      signals.push({id:owner.id,eventId:event.id,kind:event.kind,expectedNextDue:owner.nextDue});break;
    }
    if(signals.length>=3)break;
  }
  const heldStock=rows(living.owners).filter(o=>o.status!=='waiting'&&o.business?.stock>0).slice(0,8)
    .map(o=>({id:o.id,product:o.business.product,onHand:o.business.stock,tool:o.business.operations?'settle':'sale'}));
  return {privateToDM:true,clockMinute:now,...estateContext(state),...(heldStock.length?{heldStock}:{}),
    ...(signals.length?{possibleSignals:signals,signalRule:'Only signal a material cause, never event type alone.'}:{}),due:index.filter(o=>o.nextDue<=now).length,total:index.length,
    upcoming:index.slice(0,8).map(compact),nearby:index.slice(8).filter(o=>o.locationId===(state.scene.locationId||state.scene.id)).slice(0,4).map(compact),
    read:'campaign_record_read living by id. Preparations are not player knowledge. Use review only for living-world deadlines.'};
}

// The executable rates are case-specific. No campaign-specific settler, wages,
// estate or tax schedule is seeded into a second player's world.
function closePeriod(owner,at,producing,need) {
  const b=owner.business;
  const days=Math.floor((at-b.throughMinute)/1440);
  const rates=[['Payroll',b.wagesCp],['Upkeep',b.upkeepCp]].map(([type,cp])=>({type,unit:'day',rate_gp:copperToGp(cp)}));
  const accrue=type=>days?accrueDailyRatesCp(rates,{openingDay:0,startDay:1,throughDay:days,type}):0;
  const payroll=accrue('Payroll'),upkeep=accrue('Upkeep');
  const units=producing?Math.min(days*b.outputPerDay,b.capacity-b.stock):0;
  const tax=assessPositiveProfitCp(b.salesCp-payroll-upkeep,b.taxBps);
  const invoice={days,throughMinute:b.throughMinute+1440*days,output:units,salesCp:b.salesCp,payrollCp:payroll,upkeepCp:upkeep,taxCp:tax};
  b.stock+=units;
  b.throughMinute=invoice.throughMinute;
  b.payrollDueCp+=payroll;b.upkeepDueCp+=upkeep;b.taxDueCp+=tax;
  b.salesCp=0;
  need([b.taxDueCp,b.payrollDueCp,b.upkeepDueCp,b.stock].every(Number.isSafeInteger),'Economic totals exceed supported precision.');
  return invoice;
}

function witnessed(state,actor,id,origin=rows(state.world.events).find(e=>e.id===id)) {
  if(!origin||origin.preparationOnly||!origin.at||minute(origin.at)>minute(state.clock))return false;
  if(origin.kind==='dialogue'&&(origin.speakerId===actor.id||rows(origin.audienceIds).includes(actor.id)))return true;
  const matches=row=>row?.provenance&&row.provenance.requestId===origin.provenance?.requestId&&row.provenance.operationId===origin.provenance?.operationId;
  return rows(actor.knowledge).some(matches)||rows(state.known.facts).some(f=>f.speakerId===actor.id&&origin.kind==='dialogue'&&(
      f.sourceEventId===origin.id||(!f.sourceEventId&&f.id===origin.provenance?.operationId&&
        rows(state.world.events).filter(row=>row.kind==='dialogue'&&row.provenance?.operationId===f.id).length===1)))||
    rows(state.world.news).some(n=>n.speakerId===actor.id&&matches(n))||
    rows(state.world.attempts).some(a=>a.actorId===actor.id&&matches(a))||
    rows(state.world.schemes).some(s=>s.actorId===actor.id&&matches(s))||
    rows(state.world.living?.ledger).some(l=>l.eventId===id&&l.actorId===actor.id);
}

export function questOwner(state,event,need,requestId) {
  if(event.undertakingId==null){
    // An established refusal cannot be bypassed by substituting a speaker.
    // Legacy local quests continue under the former transition rules.
    if(event.status==='offered'){
      const linked=rows(state.world.living?.owners).find(o=>o.questId===event.id);
      const quest=state.known.quests.find(q=>q.id===event.id);
      if(linked?.opening&&quest?.status==='declined'){
        const declined=quest.lastEvidence.requestId+':'+quest.lastEvidence.operationId;
        need(linked.opening.revisit?.declined===declined&&linked.opening.revisit.requestId===requestId,
          'Keep this refusal. Revisit it only on the player’s explicit request.');
      }
    }
    return;
  }
  const owner=state.world.living?.owners.find(o=>o.id===event.undertakingId);
  need(owner?.type==='undertaking'&&owner.status==='waiting'&&!owner.questId&&!owner.storyId&&owner.actorId===event.offererId&&event.status==='offered'&&
    !state.known.quests.some(q=>q.id===event.id),'Link a new actual offer by an active undertaking’s lead. A private plan cannot backdate an accepted quest.');
  verifyOpeningOffer(state,owner,need);
  owner.questId=event.id;
}

export async function resolveLiving(service,ctx,args,e,h) {
  const {need,keys,text,safeId,integer,actorById,awake,remember,record,provenance,authorize,money,setMoney}=h;
  const state=ctx.state,now=minute(state.clock),world=state.world;
  const localDelivery=e.kind==='dispatch'||e.kind==='briefing'||e.kind==='review'&&
    world.living?.owners?.some(o=>o.id===e.id&&o.type==='dispatch');
  const existing=world.living?.owners?.find(o=>o.id===e.id);
  const localStory=e.kind==='undertaking'?personalPlan(e):
    ['opportunity','signal','review'].includes(e.kind)&&personalPlan(existing);
  need(ctx.modern&&(!state.sourceImport||localDelivery||localStory),'Use the imported campaign’s owning domains for this operation.');
  const living=world.living||={version:1,owners:[],ledger:[]};
  const owner=living.owners.find(o=>o.id===e.id),scheme=world.schemes.find(s=>s.id===e.id);
  const eventId=ctx.request.requestId+':'+args.operationId;
  need(safeId(e.id)&&!living.ledger.some(l=>l.eventId===eventId),'A stable unique independent event identity is required.');
  const future=t=>integer(t,now+1,now+525600*10);
  const independent=id=>{const a=actorById(state,id);need(a&&a.id!==state.character.id,'An actual independent NPC must own this role.');return a;};
  const save=(o,result,prep=false,privateToDM=true)=>{
    const proof=provenance(ctx,args,true);
    living.ledger.push({id:o.id,actorId:o.actorId,eventId,at:now,...clone(result),provenance:proof});
    return record(ctx,args,{kind:e.kind,id:o.id,eventId,...result},e.kind,{privateToDM,preparationOnly:prep});
  };
  if(e.kind==='opportunity')return openingEvent(service,ctx,args,e,h,owner,save);
  if(e.kind==='briefing'){
    const fields=['kind','id','speakerId'];keys(e,fields,fields);
    const n=rows(world.news).find(n=>n.id===e.id);
    const speaker=independent(e.speakerId);
    const delivery=living.owners.find(o=>o.type==='dispatch'&&o.newsId===e.id&&o.recipientId===speaker.id&&o.status==='delivered');
    need(n&&!n.disclosure&&(replayingLegacy(ctx)?awake(speaker):canSpeak(speaker)&&canHear(state.character))&&actorIsPresent(state,speaker)&&
      state.known.actors.some(a=>a.id===speaker.id)&&(n.speakerId===speaker.id||delivery),
      'A fresh report requires an actual informed speaker present and known here.');
    const source=delivery?.lastOutcome.eventId||n.sourceEventId;
    const fact={id:eventId,sourceEventId:eventId,speakerId:speaker.id,speakerName:speaker.name,certainty:'reported',text:n.statement};
    state.known.facts.push(fact);
    const disclosure={eventId,speakerId:speaker.id,source,at:clone(state.clock)};
    discloseDevelopment(state,n.sourceEventId,speaker,eventId,need,{byNews:true});
    creditNews(ctx,n,disclosure);
    n.disclosure=disclosure;
    return save({id:n.id,actorId:speaker.id},{speakerId:speaker.id,statement:n.statement,certainty:'reported'},false,false);
  }
  if(e.kind==='settle' && Object.hasOwn(e,'entries')) return resolveEstate(service,ctx,args,e,h,{owner,scheme,now,save,independent});
  const schedule=o=>{
    need(!owner&&!scheme&&future(o.nextDue),'Require a unique plan with a future deadline.');
    const proof=provenance(ctx,args,true);
    const row={...o,status:'waiting',provenance:proof};
    living.owners.push(row);
    world.schemes.push({id:o.id,actorId:o.actorId,objective:o.name,resolver:'living-world',status:'waiting',nextDue:o.nextDue,provenance:proof});
    return save(row,{status:'waiting',nextDue:o.nextDue,summary:o.name},o.type==='undertaking');
  };
  if(e.kind==='undertaking'){
    const required=['kind','id','actorId','name','goal','constraint','sector','scope','steps','effort','nextDue'];
    keys(e,[...required,'triggerId','template','templateId','plan','check','business','storyId','knowledgeId','onCompletion'],required);
    const a=independent(e.actorId);
    const site=personalPlan(e)?actorSite(state,a):a.locationId;
    need(awake(a)&&site&&text(e.name,120)&&text(e.goal,1200)&&text(e.constraint,1200)&&scopes.includes(e.scope)&&sectors.includes(e.sector),'Require a located, capable lead, named goal, scope and actual constraints.');
    need(integer(e.effort,1,10000)&&integer(e.steps,1,e.effort),'Commit finite effort and reachable progress before attempting a plan.');
    const row={...clone(e),type:e.kind,locationId:site,progress:0};
    if(personalPlan(row)){
      need(!state.campaignDomains?.schemes?.[row.id],'Use a distinct local identity. Imported schemes keep their own review history.');
      prepareStory(state,row,a,witnessed,need);
    }else{
      need(e.knowledgeId==null&&e.onCompletion==null&&e.storyId==null,'Link these fields to an actual companion or story plan.');
      need(e.triggerId!=null?witnessed(state,a,e.triggerId):args.sourceRefs.length>0,'Require an actual trigger known to this NPC, or verified source references.');
    }
    if(e.templateId!=null){
      need(safeId(e.templateId)&&typeof e.template==='string'&&!living.owners.some(o=>o.templateId===e.templateId),
        'Identify a unique verified shared template. Continue an established adaptation from its local owner.');
      row.definition=await checkTemplate(ctx.worldSnapshot,e.templateId,e.template,e.scope,need);
    }
    if(e.plan!=null)validatePlan(state,row,independent,h);
    if(e.template!=null){
      const source=ctx.evidence.sources.find(s=>s?.path===e.template&&s.gitBlob&&s.sha256&&s.commit===ctx.worldPin?.commit);
      const folder=['global','multi-state'].includes(e.scope)?'continental':e.scope;
      need(source&&(!row.definition||source.gitBlob===row.definition.rootBlob)&&typeof e.template==='string'&&e.scope!=='companion'&&args.sourceRefs.includes(e.template)&&e.template.startsWith('content/adventure-templates/'+folder+'-v1/')&&
        e.template.endsWith('.md')&&(!['global','continental','multi-state'].includes(e.scope)||e.template.includes('/global-')===(e.scope==='global')),
        'Read and cite the scope-matched shared template from this campaign’s pinned world. No campaign history or automatic adoption.');
      row.reference={path:source.path,commit:source.commit,gitBlob:source.gitBlob,sha256:source.sha256,usage:'local-adaptation'};
    }
    if(e.check!=null){
      keys(e.check,['dc','modifier'],['dc','modifier']);
      need(integer(e.check.dc,1,100)&&integer(e.check.modifier,-50,100),'Provide the grounded d20 difficulty and modifier before a check.');
    }
    if(e.business!=null){
      const b=e.business;
      keys(b,[...moneyKeys,'payees'],moneyKeys);
      if(b.payees!==undefined){
        keys(b.payees,['payroll','upkeep','tax']);
        for(const recipient of Object.values(b.payees))independent(recipient);
      }
      need(['estate','market','economic'].includes(e.sector)&&args.sourceRefs.length&&text(b.product,100)&&
        integer(b.outputPerDay,1,10000)&&integer(b.capacity,1,100000)&&integer(b.unitCp,1,10000000)&&
        integer(b.wagesCp,0,10000000)&&integer(b.upkeepCp,0,10000000)&&integer(b.taxBps,0,10000),
        'An NPC enterprise needs supported output, rates per full day, prices, tax, and capacity from verified evidence.');
      row.business={...clone(b),ownerId:a.id,throughMinute:now,stock:0,salesCp:0,cashCp:0,payrollDueCp:0,upkeepDueCp:0,taxDueCp:0};
    }
    return schedule(row);
  }
  if(e.kind==='dispatch'){
    const fields=['kind','id','newsId','recipientId','mode','minutes'];keys(e,[...fields,'afterId','transport'],fields);
    const news=rows(world.news).find(n=>n.id===e.newsId),recipient=independent(e.recipientId);
    need(news&&recipient.locationId&&integer(e.minutes,1,525600)&&['road','ship','official-courier','guild','temple','pigeon','magical'].includes(e.mode),'Use an actual private report, grounded route and travel duration.');
    const previous=e.afterId!=null?living.owners.find(o=>o.id===e.afterId):null;
    need(e.afterId==null||previous?.type==='dispatch'&&previous.status==='delivered'&&previous.newsId===news.id&&
      previous.lastOutcome.route.hops.length<24,'Relay only a verified earlier delivery of the same report.');
    const sender=independent(previous?.recipientId||news.speakerId);
    const origin=previous?.locationId||news.locationId;
    need(isActorAt(sender,origin)&&awake(sender)&&sender!==recipient&&recipient.id!==news.speakerId,
      'The dispatch needs its actual sender at the origin and a different recipient.');
    need(!living.owners.some(o=>o.newsId===news.id&&o.recipientId===recipient.id&&o.status!=='ended'),'This addressee already has a delivery or a dispatch in transit.');
    let transport;
    if(['pigeon','magical'].includes(e.mode)){
      const data=e.transport,required=['senderId','origin','destination','poolId','before','basis'];
      keys(data,required,required);
      const pool=sender.resources?.find(r=>r.id===data.poolId);
      need(data.senderId===sender.id&&data.origin===origin&&data.destination===recipient.locationId&&origin!==data.destination&&
        text(data.basis,700)&&pool&&integer(pool.current,1,pool.max)&&pool.current===data.before&&
        pool.sourceRef&&args.sourceRefs.includes(pool.sourceRef)&&pool.minutes===e.minutes&&
        !pool.shared&&!pool.spellSlot&&!pool.disabled&&!pool.unavailable,
        'Verify the sender, actual origin, route duration and available dedicated resource against the cited source.');
      const pigeon=e.mode==='pigeon';
      need(pigeon?pool.kind==='homing-pigeon'&&pool.homeLoft===data.destination&&text(pool.loftBasis,500):
        pool.kind==='message-channel'&&pool.recipientId===recipient.id&&pool.destination===data.destination&&text(pool.channelBasis,500),
        'A trained home loft or an established magical channel to this actual recipient is required.');
      transport={...clone(data),sourceRef:pool.sourceRef,...(pigeon?{home_loft:pool.homeLoft,loft_basis:pool.loftBasis}:
        {channel_basis:pool.channelBasis,availability_basis:data.basis})};
      pool.current--;
    }else need(e.transport===undefined,'Use special transport only for a verified bird or magical channel.');
    return schedule({type:e.kind,id:e.id,name:'Deliver report',newsId:news.id,actorId:sender.id,recipientId:recipient.id,mode:e.mode,
      ...(previous?{afterId:previous.id}:{}),...(transport?{transport}:{}),origin:sender.locationId,locationId:recipient.locationId,departed:now,nextDue:now+e.minutes});
  }
  // Closing an undertaking stops further work. It does not destroy title
  // to the goods already produced or extinguish outstanding obligations.
  const finishedSale=e.kind==='sale'&&owner?.business&&owner.nextDue===null&&
    ['completed','exhausted','ended'].includes(owner.status);
  need(owner&&scheme?.resolver==='living-world'&&(owner.status==='waiting'||e.kind==='settle'||finishedSale)&&
    owner.nextDue===scheme.nextDue,'Choose an active living-world record or remaining stock.');
  const actor=independent(owner.actorId);
  if(e.kind==='signal')return triggerPlan(ctx,e,owner,scheme,now,witnessed,actor,save,h);
  if(owner.business?.operations && ['settle','sale'].includes(e.kind))need(false,'Use settle with entries for the detailed estate ledger.');
  if(e.kind==='deed'||e.kind==='settle'){
    const b=owner.business,player=state.character;
    need(b&&awake(actor)&&isActorAt(actor,owner.locationId)&&(owner.nextDue===null||owner.nextDue>now),'Verify active local operator and close due accounting first.');
    if(e.kind==='deed'){
      const fields=['kind','id','beforeCp','priceCp','sellerBeforeCp'];keys(e,fields,fields);
      const quote=world.localAgreements?.[actor.id+':trade'];
      const relation=world.directedRelationships?.[actor.id+'->'+player.id];
      need(awake(player)&&(state.scene.locationId||state.scene.id)===owner.locationId&&b.ownerId===actor.id&&
        (replayingLegacy(ctx)||currentOffer(quote)&&currentOffer(relation)&&currentOffer(relation.agreement)&&
          relation.agreement.kind==='trade'&&relation.agreement.itemId===quote.itemId&&relation.agreement.quantity===1&&
          relation.agreement.amountCp===quote.amountCp&&relation.provenance?.requestId===quote.provenance?.requestId&&
          relation.provenance?.operationId===quote.provenance?.operationId)&&
        quote?.itemId==='deed-'+owner.id&&quote.quantity===1&&quote.withId===player.id&&quote.sourceLocationId===owner.locationId&&quote.amountCp===e.priceCp,
        'A present current owner must agree to the exact title price and continued stewardship.');
      need(integer(e.priceCp,1,100000000)&&money(player)===e.beforeCp&&e.beforeCp>=e.priceCp&&money(actor)===e.sellerBeforeCp&&
        e.sellerBeforeCp+e.priceCp<=10000000000,'Verify both purses and price before conveying title.');
      await authorize(service,ctx,args,'mechanical-resolution','Purchase '+owner.name+' for '+e.priceCp+' cp, retaining the current steward, stock, cash and liabilities.',{...e,currentAccounts:clone(b)});
      setMoney(player,e.beforeCp-e.priceCp);setMoney(actor,e.sellerBeforeCp+e.priceCp);
      delete world.localAgreements[actor.id+':trade'];
      b.ownerId=player.id;
      const summary='Acquired '+owner.name+' for '+e.priceCp+' cp with its current account and obligations.';
      state.known.facts.push({id:eventId,sourceEventId:eventId,text:summary,certainty:'observed'});
      return save(owner,{ownerId:player.id,priceCp:e.priceCp,summary},false,false);
    }
    const fields=['kind','id','account','beforeCashCp','beforeDueCp','amountCp','recipientBeforeCp'];keys(e,fields,fields);
    need(['payroll','upkeep','tax'].includes(e.account)&&b.payees?.[e.account],'Pay only the actual pre-established creditor.');
    const creditor=independent(b.payees[e.account]),due=e.account+'DueCp';
    need(isActorAt(creditor,owner.locationId)&&awake(creditor)&&money(creditor)===e.recipientBeforeCp&&
      b.cashCp===e.beforeCashCp&&b[due]===e.beforeDueCp&&integer(e.amountCp,1,Math.min(b.cashCp,b[due]))&&
      e.recipientBeforeCp+e.amountCp<=10000000000,'Check actual creditor, cash, accrued obligation and payment.');
    if(b.ownerId===player.id)await authorize(service,ctx,args,'mechanical-resolution','Pay '+e.amountCp+' cp from '+owner.name+' to '+creditor.name+' toward '+e.account+'.',{...e,creditorId:creditor.id});
    setMoney(creditor,e.recipientBeforeCp+e.amountCp);
    b.cashCp-=e.amountCp;b[due]-=e.amountCp;
    return save(owner,{account:e.account,creditorId:creditor.id,amountCp:e.amountCp,remainingCp:b[due],cashCp:b.cashCp},false,b.ownerId!==player.id);
  }
  if(e.kind==='sale'){
    const fields=['kind','id','buyerId','beforeStock','beforeCp','quantity'];keys(e,fields,fields);
    const b=owner.business,buyer=actorById(state,e.buyerId);
    need(b&&buyer&&buyer!==actor&&isActorAt(actor,owner.locationId)&&(buyer===state.character?(state.scene.locationId||state.scene.id)===owner.locationId:isActorAt(buyer,owner.locationId))&&awake(actor)&&awake(buyer)&&(finishedSale||owner.nextDue>now),'Resolve due production first. Require present and capable parties.');
    const trade=world.localAgreements?.[actor.id+':trade'];
    need(trade?.withId===buyer.id&&trade.sourceLocationId===owner.locationId&&trade.itemId===owner.id&&trade.quantity===e.quantity&&trade.amountCp===e.quantity*b.unitCp,'Obtain exact NPC trade terms with itemId equal to the enterprise id, quantity and total amountCp.');
    const price=trade.amountCp;
    const current=(from,to,terms)=>{
      const rel=world.directedRelationships?.[from.id+'->'+to.id];
      return replayingLegacy(ctx)||currentOffer(terms)&&currentOffer(rel)&&currentOffer(rel.agreement)&&
        rel.agreement.amountCp===terms.amountCp&&rel.agreement.itemId===terms.itemId&&rel.agreement.quantity===terms.quantity&&
        rel.agreement.kind===terms.kind&&rel.provenance?.requestId===terms.provenance?.requestId&&
        rel.provenance?.operationId===terms.provenance?.operationId;
    };
    need(current(actor,buyer,trade),'The quoted trade terms have been superseded.');
    need(e.beforeStock===b.stock&&integer(e.quantity,1,b.stock)&&integer(e.beforeCp,price)&&money(buyer)===e.beforeCp,'Insufficient stock, unknown funds or stale quotation.');
    need(b.ownerId!==buyer.id,'An enterprise sale requires a separate buyer.');
    if(b.ownerId===state.character.id)await authorize(service,ctx,args,'mechanical-resolution','Sell '+e.quantity+' '+b.product+' from '+owner.name+' for '+price+' cp to '+buyer.name+'.',{...e,priceCp:price,product:b.product});
    if(buyer===state.character)await authorize(service,ctx,args,'mechanical-resolution','Buy '+e.quantity+' '+b.product+' for '+price+' cp at '+owner.name+'. Charge only this exact authorized purchase.',{...e,priceCp:price,product:b.product});
    else {
      const agreement=world.localAgreements?.[buyer.id+':exchange'];
      need(agreement?.withId===actor.id&&agreement.amountCp===price&&agreement.sourceLocationId===owner.locationId,'A nonplayer buyer needs actual exact exchange authority.');
      need(current(buyer,actor,agreement),'The buyer has changed the exchange terms.');
    }
    const itemId='goods-'+owner.id+'-'+living.ledger.length;
    need(Array.isArray(buyer.inventory)&&!buyer.inventory.some(item=>item.id===itemId)&&integer(b.cashCp+price)&&integer(b.salesCp+price),'Stock identity collision or accounting overflow.');
    setMoney(buyer,e.beforeCp-price);
    if(buyer!==state.character)delete world.localAgreements[buyer.id+':exchange'];
    delete world.localAgreements[actor.id+':trade'];
    b.stock-=e.quantity;b.salesCp+=price;b.cashCp+=price;
    buyer.inventory.push({id:itemId,...(replayingLegacy(ctx)?{}:{ownerId:buyer.id,custody:'carried',titleEventId:eventId}),name:b.product,quantity:e.quantity,kind:'goods',equipped:false,source:'Local sale',sourceReferences:clone(owner.provenance.sourceReferences)});
    return save(owner,{buyerId:buyer.id,itemId,quantity:e.quantity,priceCp:price,summary:'Sale of '+e.quantity+' '+b.product+' for '+price+' cp.'},false,buyer!==state.character&&b.ownerId!==state.character.id);
  }
  const fields=['kind','id','action','expectedNextDue','nextDue'];keys(e,owner.business?.operations?[...fields,'followUps']:fields,fields);
  need(e.kind==='review'&&e.expectedNextDue===owner.nextDue&&now>=owner.nextDue&&service.dueSchemes(state)[0]?.id===owner.id,'Review the earliest actual deadline with its unchanged cursor.',dueError);
  // Existing owners retain their original review policy. A scoped plan may
  // have several real deadlines within the same elapsed travel interval.
  const continues=owner.plan?t=>integer(t)&&t===owner.nextDue+owner.plan.intervalMinutes:future;
  need(['hold','attempt','end'].includes(e.action)&&
    (e.action==='hold'?continues(e.nextDue):e.action==='end'?e.nextDue===null:e.nextDue===null||continues(e.nextDue)),'Describe a real hold with a new future deadline, attempt or end.');
  const result={action:e.action,due:owner.nextDue,summary:args.basis};
  let status=e.action==='end'?'ended':'waiting';
  if(owner.type==='dispatch'&&e.action==='attempt'){
    const news=world.news.find(n=>n.id===owner.newsId),recipient=independent(owner.recipientId);
    need(news&&isActorAt(recipient,owner.locationId)&&(replayingLegacy(ctx)?awake(recipient):canHear(recipient))&&e.nextDue===null,'A delivery needs the addressee present and capable. Hold or end if unreachable.');
    const hop={from:owner.origin,to:owner.locationId,sender:actor.id,recipient:recipient.id,basis:args.basis,mode:owner.mode,
      departed_at:stamp(owner.departed),arrived_at:stamp(now),certainty:'reported'};
    if(owner.transport)for(const key of ['home_loft','loft_basis','channel_basis','availability_basis'])
      if(owner.transport[key])hop[key]=owner.transport[key];
    const route={origin:hop.from,destination:hop.to,speaker:recipient.id,occurred_at:campaignStamp(news.at),departed_at:hop.departed_at,arrived_at:hop.arrived_at,heard_at:stamp(now),certainty:'reported',hops:[hop]};
    if(owner.afterId){
      const previous=living.owners.find(o=>o.id===owner.afterId&&o.status==='delivered'&&o.newsId===news.id&&o.recipientId===actor.id);
      need(previous?.lastOutcome?.route,'The earlier delivery is missing.');
      const prior=previous.lastOutcome.route;
      route.hops=[...clone(prior.hops),hop];route.origin=prior.origin;route.departed_at=prior.departed_at;
    }
    try{network.validate(route);}catch{need(false,'Verify the contiguous route, times and speaker knowledge.');}
    remember(recipient,{id:eventId,text:news.statement,speakerId:actor.id,certainty:'reported',sourceEventId:news.sourceEventId,provenance:provenance(ctx,args)});
    result.route=route;status='delivered';
  }
  if(owner.type==='undertaking'){
    if(e.action==='attempt'){
      need(awake(actor)&&(!owner.business||isActorAt(actor,owner.locationId)),'Lead unavailable. Record an actual hold or end.');
      if(owner.plan)validateParticipants(owner,state,independent,h);
      const couldContinue=owner.effort>1&&(owner.check||owner.steps-owner.progress>1);
      need(!couldContinue||continues(e.nextDue),'Supply the fallback future review before attempting the step.');
      let roll;
      if(owner.check){
        // Different causal signals can land in the same fictional minute.
        // Finite remaining effort identifies the actual step across retries.
        const key='living-'+owner.id+'-'+owner.nextDue+(owner.plan?'-'+owner.effort:'');
        roll=service.draw({...ctx,openDMOperationId:key},key,key,{actorId:actor.id,sides:20,...owner.check,visibility:'dm'});
        result.roll=clone(roll);
      }
      owner.effort--;
      result.success=!roll||roll.success;
      if(result.success)owner.progress++;
      if(owner.progress>=owner.steps)status='completed';
      else if(!owner.effort)status='exhausted';
    }
    if(owner.business?.operations){
      const o=owner.business.operations;
      const due=o.leads.filter(l=>l.nextContact!=null&&l.nextContact<=now);
      const replies=e.followUps??[];
      need(Array.isArray(replies)&&replies.length===due.length&&new Set(replies.map(r=>r?.leadId)).size===due.length,
        'Give one actual outcome per due customer contact.');
      for(const lead of due){
        const reply=replies.find(r=>r?.leadId===lead.id);
        need(reply&&['retry','lost','quote'].includes(reply.outcome)&&text(reply.basis,1200),'Record a dated retry, lost customer or actual quote.');
        const quote=reply.outcome==='quote',lost=reply.outcome==='lost';
        const required=['leadId','basis','outcome',...(lost?[]:['nextContact']),...(quote?['gradeId','quantity','amountCp']:[])];
        keys(reply,required,required);
        need(lost||status==='waiting'&&integer(reply.nextContact,e.nextDue),'Schedule a real follow-up at or after the next business review.');
        if(quote){
          const customer=independent(lead.actorId);
          need(result.success&&lead.stewardId===actor.id&&awake(customer)&&isActorAt(customer,owner.locationId)&&
            o.grades.some(g=>g.id===reply.gradeId)&&integer(reply.quantity,1,10000)&&integer(reply.amountCp,1,100000000),
            'Quote only after successful contact with the available buyer at this site.');
          lead.quote={gradeId:reply.gradeId,quantity:reply.quantity,amountCp:reply.amountCp};
        }else delete lead.quote;
        Object.assign(lead,{status:quote?'quoted':reply.outcome,nextContact:reply.nextContact??null,lastContactEvent:eventId});
      }
      if(due.length)result.followUps=clone(replies);
      for(const lead of o.leads.filter(l=>l.nextContact!=null)){
        if(status!=='waiting')Object.assign(lead,{status:'closed',nextContact:null});
        else need(lead.nextContact>=e.nextDue,'The next review cannot skip a customer appointment.');
      }
      result.period=closeEstate(owner,state,now,result.success===true,need);
    }else if(owner.business)result.period=closePeriod(owner,now,result.success===true,need);
    result.progress=owner.progress;result.effort=owner.effort;
  }
  result.status=status;
  result.nextDue=status==='waiting'?e.nextDue:null;
  if(owner.plan)clockCheck(owner,result,eventId,need);
  if(personalPlan(owner))recordDevelopment(state,owner,result,eventId,actor,remember,provenance(ctx,args,true));
  owner.status=scheme.status=status;
  owner.nextDue=scheme.nextDue=result.nextDue;
  if(status!=='waiting')scheme.status='resolved';
  scheme.provenance=provenance(ctx,args,true);
  owner.lastOutcome=scheme.lastOutcome={...clone(result),eventId,at:clone(state.clock)};
  return save(owner,result);
}
