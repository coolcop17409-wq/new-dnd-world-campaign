/** GameService adapter: all imported domain mutations are part of the pending local turn. */
import {saleTerms} from './market-purchase.mjs';
import { assertDomainDecision, replayingLegacy, domainTriggers, verifyDomainTriggers, verifyDomainActor, verifyDomainDisclosure } from './domain-activity.mjs';
export { assertDomainDecision } from './domain-activity.mjs';
import { createHash, randomInt } from 'node:crypto';
import { sourceText } from './campaign-import.mjs';
import { routineAccrual, RATE_SOURCE, importShiftSources, importedBoundaries } from './estate-import.mjs';
import {orderPath,scheduledOrders,economyPolicy} from './estate-orders.mjs';
import {workDue,assetPath,hiringRates} from './estate-work.mjs';
import {estateTemplates} from './estate-templates.mjs';
import {civicDue,tower,inheritancePolicy,unrestrictedCash} from './civic-tax.mjs';
import {shopPaths,marketTemplates} from './market-life.mjs';
import { applyDomainTransaction, campaignMoment, campaignStamp, reviewDueDomains, parseCSV } from './campaign-domains.mjs';

const copy = value => structuredClone(value);
const fail = (condition, message) => { if (!condition) throw Object.assign(new Error(message), { code: 'INVALID_ACTION' }); };
const text = value => typeof value === 'string' && value.trim().length > 0;
const field = (type, description, extra={}) => ({type,description,...extra});
const schema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const SOURCE_DOMAIN_TOOLS = [
 {type:'function',name:'inspect_source_domains',description:'Private DM-only source domain inspection. No state change, no knowledge disclosure, no clock advance. Preserved records may contain secrets and stale historical coverage.',strict:true,parameters:schema({kind:field('string','due, operations, companion, relationship, knowledge, economy (account or settlement), civic (site or filing ID), labor or fleet (site), estate, order, market, market_book (settlement), templates (town or village), scheme, source, or gaps'),id:field(['string','null'],'Exact record ID or source path; null lists IDs'),through:field(['string','null'],'Exact D###Thh:mm for due preview, or the last visit time for economy changes since then'),offset:field(['integer','null'],'Source text character offset for bounded paging; null means zero'),signalsJson:field(['string','null'],'JSON array of actual changed local signals for due preview; null means []')})},
 {type:'function',name:'roll_source_domain',description:'Execute one genuine persistent check for an eligible imported independent domain review. Source-grounded modifier/DC must be fixed before the roll. Never supply faces, retry for a different result, or roll for V.',strict:true,parameters:schema({operationId:field('string','Stable operation identity'),kind:field('string','scheme, market, or estate'),id:field('string','Exact due domain identity'),at:field('string','Actual check time inside this accepted interval'),sides:field('integer','Die sides'),modifier:field('integer','Source-grounded modifier'),dc:field('integer','DC grounded before rolling'),sourcePath:field('string','Pinned owning record path'),sourceQuote:field('string','Exact quotation from that record supporting this task/check'),basis:field('string','Actual uncertainty, means, source basis and fixed stakes'),signalsJson:field(['string','null'],'JSON array of actual changed local triggers; null means []')})},
 {type:'function',name:'apply_source_domains',description:'Stage one atomic, source-backed imported domain transaction in the current local turn. Does not advance the clock or commit separately. Use exact inspected records and actual actions/deliveries only. Resolve every due and intermediate review through the current fictional cutoff. Every operation needs sourceRefs and basis. No V speech, choice or spending. Uncertain operations supply rollIds from roll_source_domain; faces/outcomes are checked against durable receipts. Private changes remain private until actual disclosure.',strict:true,parameters:schema({operationId:field('string','Stable transaction identity'),through:field(['string','null'],'Exact staged review cutoff inside this already elapsed interval; null uses current clock. Partial review advances no gameplay time.'),operationsJson:field('string','JSON array of bounded campaign-domains operations; inspect source for exact records and cursors'),signalsJson:field('string','JSON array of actual changed local signals, or []'),basis:field('string','Actual accepted fictional event and evidence basis')})}
];

export const SOURCE_DOMAIN_OPERATION_HELP = {
 civic_tax:['All civic_tax, estate_labor and estate_fleet steps require accountId, day, beforeCashCp, prerequisiteRefs and both operational checkpoint and economic policy in sourceRefs. Use previous for each continuation or @1 for operation 1 of this same transaction. Resolve work before the estate close.',
  'Tower inheritance requires action inheritance, successionId, filingId inheritance-<successionId>, decedentId, payerId, transferDay, transferBasis, jurisdictionBasis, valuationBasis, complete true, assets:[{id,valueCp}], nextDay. Only an actual completed in-district succession. One exemption per estate. Use collect by payerId or defer, no conditions roll. Major repairs only via repair_bill then repair_payment with repairId, inspectionBasis, invoiceBasis, amountCp and on payment beforeReserveCp and tenderId.',
  'Western Customs Tower only. File at quarter midnight using action file, periodDay, filingId quarter-<day>, registerBasis, declarations:[{id,annualCp,variable}], retail:{ordinaryCp,luxuryCp,exemptCp,wholesaleCp} actual quarter amounts, nextDay. Only unresolved business profit varies. confirmRegister true only after verifying unchanged omitted accounts. Annual close needs every actual full-year declaration.',
  'action land at actual harvest with periodDay, harvestId, filingId land-<harvestId>, nextDay, parcels:[{id,payerId,rentalCp,agricultural,yield,benchmark,harvestBasis,cause:weather|flood|pest|other}]. Only the four established rental classes.',
  'Continue by filingId. round with staffBasis, conditionsBasis draws one durable d100. Use sharedWith for the same conditions as a companion round on that date. For disaster use resolve_loss with lossBasis and losses:[{id,annualCp}] for all variable accounts. collect with unique tenderId and payments:[{id,amountCp}] against specific bills. Use nextDay for balances or defer with obstruction and nextDay. Use defer_filing only for missing quarter evidence. Never supply a face.',
  'work_credit at midnight for a voluntary completed day at posted value requires filingId, previous, billId, workerId (registered payer), tenderId, rateCp, rateBasis, consentBasis, workBasis and nextDay for balances. For a census in either district use verified censusId, countBasis, beforeHouseholds, beforeCivilians (null if unknown), households and civilians.'],
 estate_site:['After independently verified title and standing mandate only. Use the civic_tax common fields plus fixed-assets source. Open a distinct empty business with action open, accountId, template from estateTemplates, assetId, locationId, unit, capacity, emptyBooks true, mandateRefs, titleBasis, inspectionBasis, staffBasis, staff:[{workerId,role,dailyCp}] with manager and template role. Establish real labor shifts.',
  'On this account cite assetId, units, custodyBasis. For actual goods or farm output use produce at staffed close with inspectionBasis, inputBasis, lotId and for farms harvestBasis. For signed terms use book with orderId, customerId, firstDay, lastDay, bookingBasis, feeCp. Reserve available goods for one pickup or service units for the agreed days. Continue via estate_order with policy and checkpoint refs, perform at staffed close with inspectionBasis plus routeBasis on ferry. Accept and collect separately.'],
 estate_labor:['Inspect labor for hiring rates. Record candidate with workerId, role, dailyCp, firstDay, lastDay, contactBasis, skillBasis, availabilityBasis. Use hire with workerId, previous, consentBasis, needBasis, fundingBasis. Use release with workerId, previous, releaseBasis after commitments. Hired shore workers join plans. On shift use cover:{vacantRosterId:qualifiedWorkerId} for replacements. Boat crew work via sail only.',
  'Use the same common fields as civic_tax. Plan actual duty via action plan, planId, firstDay,lastDay,cycleDays:6|7,workDays:[1..cycleDays],workerIds,assignment. Inspect labor for stable roster IDs. At each scheduled midnight shift with planId,previous,worked:[ids] and absenceBasis for missed work. cancel with reason before further work. Only pay actual obligations through estate_post.'],
 estate_fleet:['Use the same common fields as civic_tax plus hullId,custodyBasis and the fixed-assets source. Book an actual new charter with action book, jobId, bookingId, bookingBasis, customerId, routeId, reach:local|qualified, routeBasis, quantity (kg cargo or passenger seats), feeCp, firstDay, days for the full return trip and crew:[master,hand,hand] or [boatman] with crewBasis. Separate hires only.',
  'For overlapping freight use secondCrew true with distinct hires in order master, deckhand, deckhand, demandBasis, costBasis and nonlaborCp for full estimated overhead. Check positive contribution and funding. Estimated costs do not pay invoices.',
  'An authorized internal trip requires houseService true, customerId equal to the player ID or an estate, feeCp 0, mandateBasis and player or standing delegation authority. Record real crew wages. Handover completes internal work with no sale.',
  'Continue using jobId and previous. At each completed midnight sail with worked:[assigned crew IDs], crewBasis, returned (true on final leg). hold needs obstruction and nextDay. cancel before sailing with releaseBasis. accept at actual handover with releaseBasis, then collect using distinct tenderId and amountCp. damage or repair in port needs inspectionBasis. Record actual repair bills separately.'],
 estate_order:['accountId, orderId, previous (inspected or @1 for operation 1 in this transaction), beforeCashCp, custodyBasis, prerequisiteRefs, day (actual day or prior day at midnight). Cite operational-checkpoint.csv with eventId=recordId. Resolve due orders before estate_review. Reuse retentionId. Never repeat prior intake.',
 'action perform requires capacityBasis and slotId for distinct staffed shift (amendedTerms for delayed work). accept requires releaseBasis after final service. collect requires actual unique tenderId and amountCp. defer requires obstruction and nextDay. lost requires releaseBasis without unresolved charges or custody.',
 'For Blackthorn cite all four production sources and quantityTicks in 0.0001 tonnes. reserve then clear with inspectionId. dispatch with loadId, routeId and arrivalDay (amendedTerms for later delivery). accept or return exact loadId with releaseBasis. release unused reservation with releaseBasis.'],
 common: {correctionOf:'Optional current estate or stock adjustment only. Cite {transactionId,index,reason} from inspect receipt, using the original zero-based operation index. Never backdate.',basis:'Actual outcome/dependency evidence',sourceRefs:'Array of exact inspected sourceRef objects',authority:{kind:'dm_independent or standing_delegation or rules_consequence',evidence:'Actual authority'},at:'Exact time inside elapsed interval; omitted means transaction cutoff',uncertain:'true for roll-backed review',rollIds:'Durable roll_source_domain IDs',checkSucceeded:'Must equal actual check results; mandatory when uncertain'},
 scheme_review:['schemeId','previous','outcome: acted|blocked|choice|ended|reused','nextCheck: D###Thh:mm|signal|closed','action: required for acted/ended','wakeOn: optional signal array','originalEvent: required for reused','triggerEventId: witnessed current event ID for a suggested signal'],
 market_review:['dealerId','previous','outcome: acted|blocked|ended','nextDay: integer day or null','wakeCondition: exact observed discovery ID required for a blocked dealer with no scheduled day. An ended dealer stays closed.',
  'For uncertain single open offers cite rules and lot. Use acted with turnover:{lotId,pressure:normal|obstacle|funded|deadline,pressureBasis,choices:[{kind:sale|withdrawal|move|reprice,titleBasis,custodyBasis,...}]}. Omit impossible outcomes. Sale needs independent buyerId, fundsBasis, amountCp. Move requires toDealerId. Reprice requires priceGp and ownerApproval. Host rolls chance and weights, never supply dice or a second stock change.'],
 market_prepare:['At a newly observed local settlement only. Inspect market_book. Cite rules, events, dealers, templates and stock. Use locationId, observationId (this turn’s observed location discovery operation), scale: city|town|village, economyBasis, accessBasis. For a major city use packageId and compatibilityBasis. For rural use eligible:[{id,fit}] after screening templates. No prior contacts or prior preparation. No stock until physical listing.'],
 market_listing:['For a verified unique piece at an empty active contact use lotId,pieceId,priceGp,ownerApproval,titleBasis,custodyBasis. Cite lot source.'],
 market_supply:['Using listing fields plus action send, supplierId, routeId, arrivalDay opens an incoming piece. At due, action receive|delay|lost requires lotId,pieceId,previous,titleBasis,custodyBasis and a new arrivalDay for delay.'],
 trade_delay:['disruptionId,routeId,days,accessBasis. Cite the matched shipment sources. A verified interruption delays current loads only.'],
 estate_review:['accountId','previous','outcome: closed|blocked','action','nextCheck','closedThroughDay: next completed day only','prerequisiteRefs: required for closed. If civic agenda is due, cite its policy and give civicReview:{staffing,services,filings at quarter end,reconciliation at year end}. Use actual dispositions. No automatic tax or wage posting.','optional routine: from-register for a proven Blackthorn workday with the pinned staff rates cited. Creates wage and upkeep liabilities once. Optional repeatShiftDay (integer) for proven identical actual production or maintenance only. Cite the matching prior-week Work outcome record_id from data/estate/operational-checkpoint.csv in prerequisiteRefs and list that file, data/estate/events.csv, reports/estate-ledger.json and reports/blackthorn-operations.json in sourceRefs. Use rules_consequence only.'],
 estate_post:['accountId','beforeCashCp','kind: incur_expense|pay_liability|earn_receivable|collect_receivable|customer_advance|earn_advance','amountCp: positive integer','referenceId: exact bill/receivable/advance ID','prerequisiteRefs: actual accepted service for earning'],
 estate_transfer:['from','to','beforeFromCp','beforeToCp','amountCp','mandateId: exact imported shared-fund mandate','mandateRefs: exact shared-fund authority'],
 market_stock:['lotId','before','delta: signed integer','kind: actual_delivery|independent_sale|withdrawal|return','titleBasis','custodyBasis','For independent_sale require a funded non-player buyerId, fundsBasis and exact amountCp. Cite lot source.'],
 knowledge:['holder','factId','statement','before: exact record or null','knowledgeBasis: observation|delivered|inference|explicit_correction','visibility: private|player_known','sender and deliveryRefs for delivered','disclosureRefs for player_known'],
 relationship:['from','to','ownerPath','before: exact directed record or null','after: supported actual relationship facts'],
 disclose:['kind: companion|estate|market|relationship','id','statement: narrow public fact','deliveryFactId: actual public observation or heard statement with identical text','disclosureRefs']
};

export const SOURCE_DOMAIN_INSTRUCTIONS = 'Imported campaignDomains are private source-owned state. Use inspect_source_domains for exact records and due reviews, roll_source_domain for genuine uncertain checks, and apply_source_domains for supported actual changes. The application binds evidence to this local request and verifies source pins, exact time, prior balances, actual RNG and complete due review. On return inspect economy by account or settlement, through set to last visit. Keep private until actually observed or delivered. Inspect civic, labor and fleet by estate and operations for exact fields, hiring pools, second freight crew and actual inheritance. Use estate_site templates for authorized new properties. Confirm real workers and booked hulls at the daily close, and individual taxes at their proper filing or collection dates. Inspect order by ID and resolve due work before each estate close. Inspect market_book by settlement for sellers, prior preparations and incoming shipments. See operations for contract, supply, market_prepare, weighted turnover and delay fields. Financial time passage alone earns nothing. Never assume an offer was accepted or a letter delivered, invent missing stats/capacity/prerequisites, or turn proposal into history. A blocked dependency needs a specific reason and next check. Player decisions stop the interval and every later action. Inspect due before passing a deadline. Its triggers list identifies actual events. Supply matching signalsJson and triggerEventId for a material witnessed cause only. An observed discovery with the exact signal ID already requires review. Report a blocked attempt if evidence or communication is missing. For a player purchase inspect the market lot, verify title, seller, location and purses, then record the dealer’s actual public relationship trade offer using saleTerms.tradeItemId. Only after explicit player authorization use record_fiction {kind:"market_purchase",lotId,sellerId,quantity,amountCp,beforeStock,beforeCp,sellerBeforeCp} citing the lot source (stock.csv or templates.csv). Never combine separate item and coin actions to represent one purchase. Keep private results private. Only disclose the exact text of an existing public observation or heard statement using its deliveryFactId. Shared CSV records can still contain secrets; only explicitly disclosed player information is narrated.';

export function sourceDomainsDue(state) {
 if(!state.campaignDomains)return [];
 const due=reviewDueDomains(state.campaignDomains,{through:campaignStamp(state.clock)});
 for(const row of Object.values(state.campaignDomains.pendingChecks||{}))if(!due.some(entry=>entry.kind===row.kind&&entry.id===row.id))due.push({...copy(row),pendingCheck:true});
 return due;
}
function sourceRecord(ctx,path){
 const archive=ctx.state.sourceImport?.archive;
 if(archive)return sourceText(archive,path);
 return ctx.state.campaignDomains.sourceRecords?.[path];
}
function marketRows(ctx,path){
 const raw=sourceRecord(ctx,path);
 fail(raw&&ctx.state.campaignDomains.sourceRefs[path],'Missing pinned shop table.');
 return Array.isArray(raw)?raw:parseCSV(raw);
}
function sourceEvidence(ctx, refs, order) {
 const domains=ctx.state.campaignDomains;
 fail(Array.isArray(refs)&&refs.length>0,'Pinned source references required.');
 for(const ref of refs){
  fail(ref&&typeof ref==='object'&&text(ref.path),'References must use an inspected pinned source object.');
  const actual=domains.sourceRefs[ref.path];
  fail(actual&&typeof actual==='object','Source path is not part of this verified domain import.');
  fail(['repository','commit','path','gitBlob','sha256'].every(key=>actual[key]===undefined||actual[key]===ref[key]),'Source reference does not match the pinned import.');
  // Indexed dispositions were matched exactly to the pinned checkpoint at
  // import. Avoid reserializing that whole register once per daily action.
  if(ref.eventId&&!(ref.path===orderPath&&order?.recordId===ref.eventId))
    fail(text(ref.eventId)&&JSON.stringify(sourceRecord(ctx,ref.path))?.includes(ref.eventId),'Referenced original event is absent from its owning record.');
 }
}
function parseSignals(value){
 let parsed;try{parsed=JSON.parse(value||'[]');}catch{fail(false,'Changed signals must be a JSON array.');}
 fail(Array.isArray(parsed)&&parsed.every(text),'Invalid changed signals.');return parsed;
}
function domainActor(domains,kind,id){
 if(kind==='scheme')return domains.schemes[id]?.actor_id;
 if(kind==='market'&&domains.marketReviews[id])return `market:${id}`;
 if(kind==='estate'&&domains.estates[id])return `estate:${id}`;
 return null;
}
function pinnedRates(ctx) {
 const source=sourceRecord(ctx,RATE_SOURCE);
 return Array.isArray(source)?source:parseCSV(source);
}

// Private return-visit index. Times are actual accepted operation times.
// The player projection never reads this index or the proposed roll choices.
function inspectEconomy(d,args){
 const since=args.through?campaignMoment(args.through):null,offset=args.offset??0;
 fail(Number.isSafeInteger(offset)&&offset>=0,'Invalid history offset.');
 const sites=Object.values(d.estates).filter(a=>!args.id||args.id===a.id);
 const changes=[];
 const receipts=Object.values(d.receipts).sort((a,b)=>b.revision-a.revision);
 for(const entry of receipts){
  const tx=entry.original;
  if(!tx||since!==null&&campaignMoment(tx.at)<=since)continue;
  for(let i=tx.operations.length-1;i>=0;i--){
   const op=tx.operations[i],at=op.at||tx.at;
   if(since!==null&&campaignMoment(at)<=since||!(/^(?:estate_|market_|trade_delay$|civic_tax$)/.test(op.type)))continue;
   const receipt=tx.id+'/'+(i+1);
   const outcome=entry.developments?.find(r=>r.receipt===receipt);
   const lotId=op.lotId||outcome?.lotId;
   const place=op.accountId||d.markets[lotId]?.settlement||d.marketReviews[op.dealerId]?.raw.Settlement||outcome?.settlement;
   if(args.id&&![place,op.from,op.to].includes(args.id))continue;
   changes.push({at,receipt,place,type:op.type,lotId,orderId:op.orderId,action:outcome?.outcome||op.action||op.outcome||op.kind,
     basis:op.basis,delta:op.delta,amountCp:op.amountCp,routeId:op.routeId,jobId:op.jobId,planId:op.planId,filingId:op.filingId,
     wagesCp:outcome?.wagesCp,status:outcome?.status});
  }
 }
 return {privateToDM:true,asOf:d.through,commit:d.source?.commit,orderCoverage:copy(d.orderCoverage),
  sites:sites.map(a=>({id:a.id,enabled:a.enabled,closedThrough:a.review?.closedThroughDay,nextCheck:a.review?.nextCheck,
    cashCp:a.cashCp,owedCp:a.liabilitiesCp,receivablesCp:a.receivablesCp,incomeCp:a.incomeCp,expenseCp:a.expenseCp,
    assignments:workDue(a,a.review?.closedThroughDay+1),filings:civicDue(a,a.review?.closedThroughDay+1),
    dueOrders:scheduledOrders(a,a.review?.closedThroughDay+1),inTransit:Object.values(a.orders||{}).filter(r=>r.transit).map(r=>copy(r.transit))})),
  incoming:Object.values(d.markets).filter(l=>l.incoming&&(!args.id||l.settlement===args.id)).map(l=>({lotId:l.id,...copy(l.incoming)})),
  changes:copy(changes.slice(offset,offset+20)),nextOffset:offset+20<changes.length?offset+20:null,
  disclosure:'Check actual on-site observation or delivery separately before narrating any change.'};
}
function inspect(ctx,args){
 const domains=ctx.state.campaignDomains;fail(domains,'This campaign has no imported source domains.');
 if(args.kind==='operations')return {privateToDM:true,contract:copy(SOURCE_DOMAIN_OPERATION_HELP),estateSupport:copy(importedBoundaries),estateTemplates:copy(estateTemplates),inheritancePolicy:copy(inheritancePolicy)};
 if(args.kind==='economy')return inspectEconomy(domains,args);
 if(['civic','labor','fleet'].includes(args.kind)){
  const key=args.kind==='civic'?'district':args.kind;
  const sites=Object.values(domains.estates).filter(s=>s[key]);
  if(args.id===null)return {privateToDM:true,ids:sites.map(s=>s.id)};
  const a=sites.find(s=>s.id===args.id)||(key==='district'&&domains.estates[tower]);
  fail(a?.[key],'No verified register for this site. Inspect gaps.');
  const offset=args.offset??0;
  fail(Number.isSafeInteger(offset)&&offset>=0,'Invalid register offset.');
  const data=copy(a[key]);
  let rows=[];
  if(key==='district'&&args.id!==a.id){
    const f=data.levy?.filings[args.id];
    fail(f?.id===args.id,'Unknown civic filing.');
    rows=f.bills||f.rows||f.parcels;
    const {bills,parcels,rows:entries,...filing}=f;
    return {privateToDM:true,filing,items:rows.slice(offset,offset+25),total:rows.length,nextOffset:offset+25<rows.length?offset+25:null};
  }
  if(data.levy){
    rows=data.levy.register;delete data.levy.register;
    data.levy.filings=Object.values(data.levy.filings).map(({id,status,previous,nextDay,face,dueCp})=>({id,status,previous,nextDay,face,dueCp}));
  }
  if(data.shifts){
    data.hiringRates=copy(a.site?.rates??hiringRates[a.id]);
    for(const r of Object.values(data.pool||{}))if(r.status!=='released'&&r.lastDay<=a.review.closedThroughDay)r.status='expired';
  }
  if(data.levy)data.inheritancePolicy=copy(inheritancePolicy);
  if(data.shifts){rows=Object.entries(data.shifts).reverse();delete data.shifts;}
  if(data.trips){rows=Object.values(data.trips);delete data.trips;}
  return {privateToDM:true,accountId:a.id,beforeCashCp:a.cashCp,unrestrictedCp:unrestrictedCash(a),closedThrough:a.review.closedThroughDay,record:data,
    items:rows.slice(offset,offset+25),total:rows.length,nextOffset:offset+25<rows.length?offset+25:null,
    sources:[orderPath,economyPolicy,assetPath].map(p=>copy(domains.sourceRefs[p])).filter(Boolean)};
 }
 if(args.kind==='market_book'){
  const settlement=args.id;
  const dealers=Object.values(domains.marketReviews).filter(d=>d.raw.Settlement===settlement);
  const lots=Object.values(domains.markets).filter(l=>l.settlement===settlement);
  return {privateToDM:true,settlements:[...new Set([...Object.values(domains.marketReviews).map(r=>r.raw.Settlement),
    ...(domains.preparedMarkets||[]).map(r=>r.settlement)])],
    sources:Object.values(shopPaths).map(p=>copy(domains.sourceRefs[p])),
    preparation:copy(domains.preparedMarkets?.find(r=>r.settlement===settlement)||null),
    dealers:dealers.map(({id,previous,nextDay,lastOutcome,lastTurnover,proceedsCp,boundTo})=>({id,previous,nextDay,lastOutcome,lastTurnover,proceedsCp,boundTo})),
    lots:lots.map(({id,quantity,status,incoming,pieceId})=>({id,quantity,status,incoming,pieceId}))};
 }
 if(args.kind==='templates'){
  fail(['town','village'].includes(args.id),'Use town or village as the template scale.');
  const offset=args.offset??0;
  fail(Number.isSafeInteger(offset)&&offset>=0,'Invalid template offset.');
  const rows=marketTemplates(marketRows(ctx,shopPaths.templates),args.id);
  return {privateToDM:true,templates:rows.slice(offset,offset+20),total:rows.length,nextOffset:offset+20<rows.length?offset+20:null};
 }
 if(args.kind==='due')return {privateToDM:true,triggers:domainTriggers(ctx),through:args.through||campaignStamp(ctx.state.clock),reviews:reviewDueDomains(domains,{through:args.through||campaignStamp(ctx.state.clock),signals:parseSignals(args.signalsJson)}),operationTypes:Object.keys(SOURCE_DOMAIN_OPERATION_HELP).filter(k=>k!=='common')};
 if(args.kind==='order'){
  const accounts=Object.values(domains.estates);
  if(args.id===null)return {privateToDM:true,coverage:copy(domains.orderCoverage),ids:accounts.flatMap(a=>Object.keys(a.orders||{}))};
  const a=accounts.find(v=>Object.hasOwn(v.orders||{},args.id));
  fail(a,'Unknown or unreconciled order. Inspect gaps.');
  const r=a.orders[args.id];
  return {privateToDM:true,accountId:a.id,beforeCashCp:a.cashCp,record:copy(r),
    sourceRef:{...domains.sourceRefs[orderPath],...(a.site?{}:{eventId:r.recordId})},contract:copy(SOURCE_DOMAIN_OPERATION_HELP.estate_order)};
 }
 if(args.kind==='gaps')return {privateToDM:true,gaps:copy(domains.gaps),schemeCoverage:copy(domains.schemeCoverage||null),capabilities:copy(domains.capabilities),transferMandates:copy(domains.transferMandates||{})};
 if(args.kind==='source'){
  if(args.id===null)return {privateToDM:true,ids:Object.keys(domains.sourceRefs)};
  fail(Object.hasOwn(domains.sourceRefs,args.id),'Unknown pinned source path.');
  const record=sourceRecord(ctx,args.id),contents=typeof record==='string'?record:JSON.stringify(record);
  const offset=args.offset??0;fail(Number.isSafeInteger(offset)&&offset>=0&&offset<=contents.length,'Invalid source offset.');
  return {privateToDM:true,id:args.id,sourceRef:copy(domains.sourceRefs[args.id]),text:contents.slice(offset,offset+24000),offset,totalCharacters:contents.length,nextOffset:offset+24000<contents.length?offset+24000:null};
 }
 const map={receipt:domains.receipts,companion:domains.companions,relationship:domains.relationships,knowledge:domains.knowledge,estate:domains.estates,market:domains.markets,scheme:domains.schemes}[args.kind];
 fail(map,'Unsupported imported domain inspection.');
 if(args.id===null)return {privateToDM:true,ids:Object.keys(map)};
 fail(Object.hasOwn(map,args.id),'Unknown imported domain record.');
 const extra={};
 if(args.kind==='market'&&!replayingLegacy(ctx)){
  const lot=map[args.id];
  extra.saleTerms=saleTerms(lot,domains);
  if(lot.sourceRef&&ctx.evidence.sources)ctx.evidence.sources.push(copy(lot.sourceRef));
 }
 if(args.kind==='estate'&&map[args.id].enabled){
  extra.estateSupport=copy(importedBoundaries);
  if(args.id==='Blackthorn'&&domains.blackthornClose)extra.sourceReconciliation=copy(domains.blackthornClose);
  const path='reports/estate-ledger.json';
  if(domains.sourceRefs[path]){
   try{
    const raw=sourceRecord(ctx,path),data=typeof raw==='string'?JSON.parse(raw):raw;
    if(data.status==='PASS'&&data.estates?.[args.id]?.inventory_items)extra.openingInventory={source:domains.sourceRefs[path],asOf:'immutable imported cutoff only',items:data.estates[args.id].inventory_items};
   }catch{extra.inventoryUnavailable=true;}
  }
  if(args.id==='Blackthorn'&&domains.sourceRefs[RATE_SOURCE]){
   const day=map[args.id].review?.closedThroughDay+1;
   try{extra.ratePreview={day,...routineAccrual(pinnedRates(ctx),day),source:domains.sourceRefs[RATE_SOURCE],previewOnly:true};}
   catch{extra.ratesUnavailable=true;}
  }
 }
 return {privateToDM:true,id:args.id,record:copy(map[args.id]),...extra,...(args.kind==='source'?{sourceRef:copy(domains.sourceRefs[args.id])}:{sourceRefs:copy(domains.sourceRefs)})};
}

function acceptedStart(ctx) {
 const domainStart=campaignMoment(ctx.state.campaignDomains.through);
 if(!ctx.base?.clock||replayingLegacy(ctx))return domainStart;
 // Older quiet turns could leave 'through' behind the actual saved head.
 return Math.max(domainStart,campaignMoment(campaignStamp(ctx.base.clock)));
}

export function executeSourceDomainTool(service,ctx,name,args){
 assertDomainDecision(ctx,name);
 if(name==='inspect_source_domains')return inspect(ctx,args);
 const domains=ctx.state.campaignDomains;fail(domains,'This campaign has no imported source domains.');
 fail(!ctx.ooc,'OOC/reference work cannot mutate domains or roll gameplay dice.');
 fail(text(args.operationId)&&args.operationId.length<=150&&text(args.basis)&&args.basis.length<=4000,'Stable operation identity and actual evidence are required.');
 fail(!ctx.evidence.operations.some(op=>op.id===args.operationId),'Operation identity already used in this request.');
 if(name==='roll_source_domain'){
  const start=acceptedStart(ctx),at=campaignMoment(args.at),end=campaignMoment(campaignStamp(ctx.state.clock));
  fail(at>=start&&at<=end,'A domain roll cannot occur outside actual elapsed game time.');
  const actorId=domainActor(domains,args.kind,args.id);fail(actorId&&actorId!==domains.playerId,'An existing independent domain actor is required.');
  const changedSignals=parseSignals(args.signalsJson);
  const triggers=verifyDomainTriggers(ctx,changedSignals,args.at);
  const due = reviewDueDomains(domains,{through:args.at,signals:changedSignals}).find(row=>row.kind===args.kind&&row.id===args.id);
  const trigger=args.kind==='scheme'?verifyDomainActor(ctx,args.id,null,changedSignals,triggers,args.at):null;
  fail(due,'This domain review is not due at the supplied actual time.');
  fail(Number.isSafeInteger(args.sides)&&args.sides>=2&&args.sides<=1000&&Number.isSafeInteger(args.modifier)&&Math.abs(args.modifier)<=100&&Number.isSafeInteger(args.dc),'Invalid check dice/modifier/DC.');
  const record=sourceRecord(ctx,args.sourcePath);fail(record&&text(args.sourceQuote)&&args.sourceQuote.length>=8&&(typeof record==='string'?record:JSON.stringify(record)).includes(args.sourceQuote),'Check basis requires an exact quote from the pinned owning source.');
  const sourceRef=domains.sourceRefs[args.sourcePath];sourceEvidence(ctx,[sourceRef]);
  // The canonical review predecessor fixes one attempt. Neither retiming nor renaming can reroll it.
  const semantic=`domain-check:${createHash('sha256').update(JSON.stringify([args.kind,args.id,due.previous])).digest('hex')}`;
  const spec={...(trigger?{triggerEventId:trigger.eventId}:{}),kind:args.kind,domainId:args.id,previous:due.previous,at:args.at,signals:changedSignals,actorId,sides:args.sides,modifier:args.modifier,dc:args.dc,sourceRef,sourceQuote:args.sourceQuote,basis:args.basis};
  fail(!domains.pendingChecks?.[semantic]||replayingLegacy(ctx),'This independent check has already been drawn. Apply the saved roll to its original review.');
  const result=service.store.receipt(ctx.id,ctx.request.requestId,semantic,spec,()=>{
   const face=randomInt(1,args.sides+1),total=face+args.modifier;
   return {id:semantic,...spec,face,total,success:total>=args.dc,source:'node_crypto_randomInt',visibility:'dm',purpose:semantic,faces:[face],count:1};
  });
  if(!ctx.evidence.rolls.some(roll=>roll.id===result.id))ctx.evidence.rolls.push(copy(result));
  domains.pendingChecks ||= {};domains.pendingChecks[semantic]={kind:args.kind,id:args.id,previous:due.previous,at:args.at,rollId:result.id};ctx.changed=true;
  ctx.evidence.operations.push({id:args.operationId,kind:name,basis:args.basis});
  return {ok:true,privateToDM:true,roll:copy(result),pendingSave:true};
 }
 fail(name==='apply_source_domains','Unknown source domain tool.');
 let operations,signals;try{operations=JSON.parse(args.operationsJson);signals=JSON.parse(args.signalsJson);}catch{fail(false,'Domain operations and signals must be JSON.');}
 fail(Array.isArray(operations)&&operations.length<=200&&Array.isArray(signals)&&signals.every(text),'Invalid bounded domain transaction.');
 const at=args.through||campaignStamp(ctx.state.clock);
 const legacyReplay=replayingLegacy(ctx);
 const start=acceptedStart(ctx);
 fail(campaignMoment(at)>=start&&campaignMoment(at)<=campaignMoment(campaignStamp(ctx.state.clock)),'Staged review must stay inside actual elapsed time.');
 if(!legacyReplay&&!operations.length&&campaignMoment(at)===start){
  fail(!signals.length,'An event signal requires its actual review.');
  return {ok:true,privateToDM:true,changed:false,pendingSave:false,revision:domains.revision,cutoff:domains.through};
 }
 if(!legacyReplay){
  for(const [id,check] of Object.entries(domains.pendingChecks||{})){
   if(campaignMoment(check.at)<campaignMoment(at))
    fail(operations.some(entry=>Array.isArray(entry?.rollIds)&&entry.rollIds.includes(id)),
      'Resolve the already drawn check before closing its interval.');
  }
 }
 const triggers=verifyDomainTriggers(ctx,signals,at);
 for(const op of operations){
  fail(op&&typeof op==='object'&&!Array.isArray(op),'Invalid domain operation.');
  fail(campaignMoment(op.at||at)>=start,'This interval was already accepted. Record a supported correction at the current time with its original evidence.');
  const order=op.type==='estate_order'?domains.estates[op.accountId]?.orders?.[op.orderId]:null;
  for(const key of ['sourceRefs','prerequisiteRefs','mandateRefs','disclosureRefs','deliveryRefs'])if(op[key])sourceEvidence(ctx,op[key],order);
  fail(legacyReplay||!Object.hasOwn(op,'deliveryEventId'),'Delivery evidence must come from the host.');
  verifyDomainDisclosure(ctx,op,op.at||at);
  fail(!Object.hasOwn(op,'trigger')||legacyReplay,'Event evidence must come from the host.');
  if(op.type==='scheme_review'){
   verifyDomainActor(ctx,op.schemeId,op,signals,triggers,op.at||at);
   if(!legacyReplay&&op.trigger){
    const index=triggers.findIndex(row=>row.schemeId===op.schemeId&&row.eventId===op.trigger.eventId);
    fail(index!==-1,'A single event cannot wake the same scheme twice.');
    triggers.splice(index,1);
   }
  }
  fail(op.playerChoice!==true&&op.playerSpend!==true&&op.from!==domains.playerId,
    (ctx.openDM?'Player':'V')+' choices and spending require a dedicated reviewed player action.');
  fail(op.authority&&['dm_independent','standing_delegation','rules_consequence'].includes(op.authority.kind),'Independent action requires actual NPC/rule/standing authority.');
  if(op.authority.kind==='standing_delegation')fail(Array.isArray(op.mandateRefs)&&op.mandateRefs.length,'Standing authority requires the exact source mandate.');
  if(op.type==='estate_site'&&op.action==='open'){
    const assets=sourceRecord(ctx,assetPath);
    fail(assets&&typeof op.assetId==='string'&&!(Array.isArray(assets)?assets:parseCSV(assets)).some(row=>
      row.asset_id?.trim().toLowerCase()===op.assetId.trim().toLowerCase()),'Do not assign a pinned asset to another estate.');
  }
  if(Object.hasOwn(op,'repeatShiftDay'))fail(op.routine==='from-register','A repeated grade shift requires the confirmed staff register.');
  if(typeof op.type==='string'&&op.type.startsWith('estate_'))fail(['estate_transfer','estate_post','estate_review','estate_order','estate_labor','estate_fleet','estate_site'].includes(op.type),importedBoundaries.held);
  fail(!Object.hasOwn(op,'routineCp'),'The app computes actual routine amounts.');
  if(op.routine){
   fail(op.type==='estate_review'&&op.accountId==='Blackthorn'&&op.outcome==='closed'&&op.routine==='from-register'&&
    op.sourceRefs?.some(ref=>ref.path===RATE_SOURCE),'Cite the actual Blackthorn staff register on a proven daily close.');
  }
  fail(legacyReplay||op.rollIds===undefined||Array.isArray(op.rollIds)&&op.rollIds.every(text)&&new Set(op.rollIds).size===op.rollIds.length,
    'Supply distinct durable roll IDs.');
  fail(op.rolls===undefined,'Never supply die faces; use durable rollIds.');
  const reviewKind=op.type==='scheme_review'?'scheme':op.type==='market_review'?'market':op.type==='estate_review'?'estate':null;
  const reviewId=op.schemeId||op.dealerId||op.accountId;
  const drawn=reviewKind?ctx.evidence.rolls.filter(row=>row.kind===reviewKind&&row.domainId===reviewId&&row.previous===op.previous):[];
  fail(!drawn.length||op.uncertain===true&&drawn.every(row=>op.rollIds?.includes(row.id)),'A persisted uncertain attempt cannot be omitted or relabeled deterministic.');
  if(op.uncertain===true){
   fail(Array.isArray(op.rollIds)&&op.rollIds.length>0,'Uncertain outcomes require actual persisted roll IDs.');
   const rows=op.rollIds.map(id=>ctx.evidence.rolls.find(roll=>roll.id===id&&roll.visibility==='dm'&&roll.source==='node_crypto_randomInt'));
   fail(rows.every(Boolean),'Unknown or unpersisted domain roll.');
   const kind=op.type==='scheme_review'?'scheme':op.type==='market_review'?'market':op.type==='estate_review'?'estate':null;
   fail(kind,'Uncertain financial/stock postings must follow a separately resolved domain review.');
   const id=op.schemeId||op.dealerId||op.accountId;
   fail(rows.every(row=>!row.triggerEventId||row.triggerEventId===op.trigger?.eventId),'The drawn check is tied to the original event.');
   fail(rows.every(row=>row.kind===kind&&row.domainId===id&&(legacyReplay||row.previous===op.previous)&&row.at===(op.at||at)),'Roll belongs to another domain or actual time.');
   fail(typeof op.checkSucceeded==='boolean'&&op.checkSucceeded===rows.every(row=>row.success),'Declared outcome contradicts actual check result.');
   op.rolls=rows.map(row=>({id:row.id,source:row.source,sides:row.sides,face:row.face,modifier:row.modifier,total:row.total,dc:row.dc}));
  }else fail(!op.rollIds?.length,'Roll-backed operations must declare uncertainty.');
  if(op.outcome==='choice'){
   fail(at===campaignStamp(ctx.state.clock),'The played clock cannot pass an actual player decision.');
   if(!legacyReplay){
    fail(op.type==='scheme_review','Only a scheme review can create this decision.');
    fail(op===operations.at(-1),'No operation can follow a player decision.');
    fail(!service.dueSchemes?.(ctx.state)?.length,'Resolve due local events at this instant before recording the decision.');
    fail(Object.keys(domains.pendingChecks||{}).every(id=>operations.some(entry=>Array.isArray(entry?.rollIds)&&entry.rollIds.includes(id))),'Finish the already drawn checks before the decision.');
   }
  }
  if(op.type==='disclose'&&(!ctx.openDM||legacyReplay)){
   // A private remote domain result cannot become V's knowledge just because it was resolved.
   fail(op.deliveryFactId&&Object.values(domains.knowledge).some(row=>row.holder===domains.playerId&&row.factId===op.deliveryFactId&&row.visibility==='player_known'),'Disclosure requires a previously accepted player knowledge/delivery fact.');
  }
 }
 // accepted=true is supplied only by the host; the original request and resulting state
 // still commit atomically in GameService. This never writes a standalone accepted event.
 const transaction={id:`${ctx.request.requestId}/${args.operationId}`,expectedRevision:domains.revision,at,signals,
  acceptedEvent:{id:`${ctx.request.requestId}/${args.operationId}`,accepted:true,at,evidence:`Local request ${ctx.request.requestId}: ${args.basis}`},operations};
 let updated,shift,rates;
 const readShift=()=>shift??=importShiftSources(path=>{
   const raw=sourceRecord(ctx,path);
   if(typeof raw!=='string')return raw;
   return path.endsWith('.json')?JSON.parse(raw):parseCSV(raw);
 });
 const market={
  read:path=>marketRows(ctx,path),
  location:op=>{
   const state=ctx.state,here=state.scene?.locationId||state.scene?.id;
   const place=state.known.locations.find(r=>r.id===here);
   const seen=ctx.evidence.operations.find(r=>r.id===op.observationId&&r.kind==='discovery');
   fail(place?.name&&here===op.locationId&&seen?.locationId===here&&seen.result?.subject==='location'&&
     seen.result.id===here&&seen.result.certainty==='observed'&&!seen.preparationOnly&&
     campaignStamp(seen.at)===(op.at||at)&&at===campaignStamp(state.clock),
     'Require an actual observation at the present settlement. A map, rumor or prior visit cannot bind a market.');
   fail(!['city','town','village'].includes(place.type)||place.type===op.scale,'Use the verified settlement scale.');
   return place;
  },
  draw:(identity,terms,produce)=>{
   const rules=marketRows(ctx,shopPaths.rules);
   const topics=identity[0]==='availability'?['Rural market rolls','Rural vendor draw']:['Chance of change','Choose the development','Market pressure'];
   fail(topics.every(t=>rules.some(r=>r.Topic?.startsWith(t))),'Verify the market rules before drawing.');
   const id='market-draw:'+createHash('sha256').update(JSON.stringify(identity)).digest('hex');
   return service.store.receipt(ctx.id,ctx.request.requestId,id,{identity,terms},()=>produce(randomInt));
  }
 };
 const civicDraw=(filingId,filing,op)=>{
   const id='civic-conditions:'+createHash('sha256').update(JSON.stringify([tower,filingId,filing.previous])).digest('hex');
   const spec={filingId,filing:copy(filing),day:op.day,staff:op.staffBasis,conditions:op.conditionsBasis};
   return service.store.receipt(ctx.id,ctx.request.requestId,id,spec,()=>randomInt(1,101));
 };
 try{updated=applyDomainTransaction(domains,transaction,{readRates:()=>rates??=pinnedRates(ctx),readShift,legacyReplay,market,civicDraw});}
 catch(error){
  // Only the pure reducer runs here. Its unsupported domain operations and
  // rejected postings are repairable. Receipt/storage failures stay outside.
  if(error.constructor===Error && !error.code)error.code='INVALID_ACTION';
  throw error;
 }
 for(const op of operations)for(const id of op.rollIds||[])if(updated.pendingChecks)delete updated.pendingChecks[id];
 ctx.state.campaignDomains=updated;ctx.changed=true;
 ctx.evidence.operations.push({id:args.operationId,kind:name,basis:args.basis});
 const decision=!legacyReplay&&operations.some(op=>op.outcome==='choice')?{stopForDecision:true,at}:{};
 ctx.evidence.outcomes.push({...decision,kind:'source-domain-transaction',privateToDM:true,transactionId:transaction.id,revision:updated.revision});
 const results=updated.receipts[transaction.id].developments;
 return {ok:true,...decision,privateToDM:true,revision:updated.revision,cutoff:updated.through,transactionId:transaction.id,
   ...(results?{developments:copy(results)}:{}),pendingSave:true};
}
