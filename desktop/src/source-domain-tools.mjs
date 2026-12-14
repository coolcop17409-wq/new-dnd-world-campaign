/** GameService adapter: all imported domain mutations are part of the pending local turn. */
import { createHash, randomInt } from 'node:crypto';
import { sourceText } from './campaign-import.mjs';
import { routineAccrual, RATE_SOURCE, importShiftSources, importedBoundaries } from './estate-import.mjs';
import { applyDomainTransaction, campaignMoment, campaignStamp, reviewDueDomains, parseCSV } from './campaign-domains.mjs';

const copy = value => structuredClone(value);
const fail = (condition, message) => { if (!condition) throw Object.assign(new Error(message), { code: 'INVALID_ACTION' }); };
const text = value => typeof value === 'string' && value.trim().length > 0;
const field = (type, description, extra={}) => ({type,description,...extra});
const schema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const SOURCE_DOMAIN_TOOLS = [
 {type:'function',name:'inspect_source_domains',description:'Private DM-only source domain inspection. No state change, no knowledge disclosure, no clock advance. Preserved records may contain secrets and stale historical coverage.',strict:true,parameters:schema({kind:field('string','due, operations, companion, relationship, knowledge, estate, market, scheme, source, or gaps'),id:field(['string','null'],'Exact record ID or source path; null lists IDs'),through:field(['string','null'],'Proposed exact fictional cutoff D###Thh:mm for due preview only'),offset:field(['integer','null'],'Source text character offset for bounded paging; null means zero'),signalsJson:field(['string','null'],'JSON array of actual changed local signals for due preview; null means []')})},
 {type:'function',name:'roll_source_domain',description:'Execute one genuine persistent check for an eligible imported independent domain review. Source-grounded modifier/DC must be fixed before the roll. Never supply faces, retry for a different result, or roll for V.',strict:true,parameters:schema({operationId:field('string','Stable operation identity'),kind:field('string','scheme, market, or estate'),id:field('string','Exact due domain identity'),at:field('string','Actual check time inside this accepted interval'),sides:field('integer','Die sides'),modifier:field('integer','Source-grounded modifier'),dc:field('integer','DC grounded before rolling'),sourcePath:field('string','Pinned owning record path'),sourceQuote:field('string','Exact quotation from that record supporting this task/check'),basis:field('string','Actual uncertainty, means, source basis and fixed stakes'),signalsJson:field(['string','null'],'JSON array of actual changed local triggers; null means []')})},
 {type:'function',name:'apply_source_domains',description:'Stage one atomic, source-backed imported domain transaction in the current local turn. Does not advance the clock or commit separately. Use exact inspected records and actual actions/deliveries only. Resolve every due and intermediate review through the current fictional cutoff. Every operation needs sourceRefs and basis. No V speech, choice or spending. Uncertain operations supply rollIds from roll_source_domain; faces/outcomes are checked against durable receipts. Private changes remain private until actual disclosure.',strict:true,parameters:schema({operationId:field('string','Stable transaction identity'),through:field(['string','null'],'Exact staged review cutoff inside this already elapsed interval; null uses current clock. Partial review advances no gameplay time.'),operationsJson:field('string','JSON array of bounded campaign-domains operations; inspect source for exact records and cursors'),signalsJson:field('string','JSON array of actual changed local signals, or []'),basis:field('string','Actual accepted fictional event and evidence basis')})}
];

export const SOURCE_DOMAIN_OPERATION_HELP = {
 common: {basis:'Actual outcome/dependency evidence',sourceRefs:'Array of exact inspected sourceRef objects',authority:{kind:'dm_independent or standing_delegation or rules_consequence',evidence:'Actual authority'},at:'Exact time inside elapsed interval; omitted means transaction cutoff',uncertain:'true for roll-backed review',rollIds:'Durable roll_source_domain IDs',checkSucceeded:'Must equal actual check results; mandatory when uncertain'},
 scheme_review:['schemeId','previous','outcome: acted|blocked|choice|ended|reused','nextCheck: D###Thh:mm|signal|closed','action: required for acted/ended','wakeOn: optional signal array','originalEvent: required for reused'],
 market_review:['dealerId','previous','outcome: acted|blocked|ended','nextDay: integer day or null','wakeCondition: required for null nextDay'],
 estate_review:['accountId','previous','outcome: closed|blocked','action','nextCheck','closedThroughDay: next completed day only','prerequisiteRefs: required for closed','optional routine: from-register for a proven Blackthorn workday with the pinned staff rates cited. Creates wage and upkeep liabilities once. Optional repeatShiftDay (integer) for proven identical actual production or maintenance only. Cite the matching prior-week Work outcome record_id from data/estate/operational-checkpoint.csv in prerequisiteRefs and list that file, data/estate/events.csv, reports/estate-ledger.json and reports/blackthorn-operations.json in sourceRefs. Use rules_consequence only.'],
 estate_post:['accountId','beforeCashCp','kind: incur_expense|pay_liability|earn_receivable|collect_receivable|customer_advance|earn_advance','amountCp: positive integer','referenceId: exact bill/receivable/advance ID','prerequisiteRefs: actual accepted service for earning'],
 estate_transfer:['from','to','beforeFromCp','beforeToCp','amountCp','mandateId: exact imported shared-fund mandate','mandateRefs: exact shared-fund authority'],
 market_stock:['lotId','before','delta: signed integer','kind: actual_delivery|independent_sale|withdrawal|return','titleBasis','custodyBasis'],
 knowledge:['holder','factId','statement','before: exact record or null','knowledgeBasis: observation|delivered|inference|explicit_correction','visibility: private|player_known','sender and deliveryRefs for delivered','disclosureRefs for player_known'],
 relationship:['from','to','ownerPath','before: exact directed record or null','after: supported actual relationship facts'],
 disclose:['kind: companion|estate|market|relationship','id','statement: narrow public fact','deliveryFactId: previously accepted player-known fact','disclosureRefs']
};

export const SOURCE_DOMAIN_INSTRUCTIONS = 'Imported campaignDomains are private source-owned state. Use inspect_source_domains for exact records and due reviews, roll_source_domain for genuine uncertain checks, and apply_source_domains for supported actual changes. The application binds evidence to this local request and verifies source pins, exact time, prior balances, actual RNG and complete due review. Financial time passage alone earns nothing. Never assume an offer was accepted or a letter delivered, invent missing stats/capacity/prerequisites, or turn proposal into history. A blocked dependency needs a specific reason and next check. V decisions stop the interval. Shared CSV records can still contain secrets; only explicitly disclosed player information is narrated.';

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
function sourceEvidence(ctx, refs) {
 const domains=ctx.state.campaignDomains;
 fail(Array.isArray(refs)&&refs.length>0,'Pinned source references required.');
 for(const ref of refs){
  fail(ref&&typeof ref==='object'&&text(ref.path),'References must use an inspected pinned source object.');
  const actual=domains.sourceRefs[ref.path];
  fail(actual&&typeof actual==='object','Source path is not part of this verified domain import.');
  fail(['repository','commit','path','gitBlob','sha256'].every(key=>actual[key]===undefined||actual[key]===ref[key]),'Source reference does not match the pinned import.');
  if(ref.eventId)fail(JSON.stringify(sourceRecord(ctx,ref.path)).includes(ref.eventId),'Referenced original event is absent from its owning record.');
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
function inspect(ctx,args){
 const domains=ctx.state.campaignDomains;fail(domains,'This campaign has no imported source domains.');
 if(args.kind==='operations')return {privateToDM:true,contract:copy(SOURCE_DOMAIN_OPERATION_HELP),estateSupport:copy(importedBoundaries)};
 if(args.kind==='due')return {privateToDM:true,through:args.through||campaignStamp(ctx.state.clock),reviews:reviewDueDomains(domains,{through:args.through||campaignStamp(ctx.state.clock),signals:parseSignals(args.signalsJson)}),operationTypes:['scheme_review','market_review','estate_review','estate_post','estate_transfer','market_stock','knowledge','relationship','disclose']};
 if(args.kind==='gaps')return {privateToDM:true,gaps:copy(domains.gaps),capabilities:copy(domains.capabilities),transferMandates:copy(domains.transferMandates||{})};
 if(args.kind==='source'){
  if(args.id===null)return {privateToDM:true,ids:Object.keys(domains.sourceRefs)};
  fail(Object.hasOwn(domains.sourceRefs,args.id),'Unknown pinned source path.');
  const record=sourceRecord(ctx,args.id),contents=typeof record==='string'?record:JSON.stringify(record);
  const offset=args.offset??0;fail(Number.isSafeInteger(offset)&&offset>=0&&offset<=contents.length,'Invalid source offset.');
  return {privateToDM:true,id:args.id,sourceRef:copy(domains.sourceRefs[args.id]),text:contents.slice(offset,offset+24000),offset,totalCharacters:contents.length,nextOffset:offset+24000<contents.length?offset+24000:null};
 }
 const map={companion:domains.companions,relationship:domains.relationships,knowledge:domains.knowledge,estate:domains.estates,market:domains.markets,scheme:domains.schemes}[args.kind];
 fail(map,'Unsupported imported domain inspection.');
 if(args.id===null)return {privateToDM:true,ids:Object.keys(map)};
 fail(Object.hasOwn(map,args.id),'Unknown imported domain record.');
 const extra={};
 if(args.kind==='estate'&&map[args.id].enabled){
  extra.estateSupport=copy(importedBoundaries);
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

export function executeSourceDomainTool(service,ctx,name,args){
 if(name==='inspect_source_domains')return inspect(ctx,args);
 const domains=ctx.state.campaignDomains;fail(domains,'This campaign has no imported source domains.');
 fail(!ctx.ooc,'OOC/reference work cannot mutate domains or roll gameplay dice.');
 fail(text(args.operationId)&&args.operationId.length<=150&&text(args.basis)&&args.basis.length<=4000,'Stable operation identity and actual evidence are required.');
 fail(!ctx.evidence.operations.some(op=>op.id===args.operationId),'Operation identity already used in this request.');
 if(name==='roll_source_domain'){
  const start=campaignMoment(domains.through),at=campaignMoment(args.at),end=campaignMoment(campaignStamp(ctx.state.clock));
  fail(at>=start&&at<=end,'A domain roll cannot occur outside actual elapsed game time.');
  const actorId=domainActor(domains,args.kind,args.id);fail(actorId&&actorId!==domains.playerId,'An existing independent domain actor is required.');
  const changedSignals=parseSignals(args.signalsJson);
  const due = reviewDueDomains(domains,{through:args.at,signals:changedSignals}).find(row=>row.kind===args.kind&&row.id===args.id);
  fail(due,'This domain review is not due at the supplied actual time.');
  fail(Number.isSafeInteger(args.sides)&&args.sides>=2&&args.sides<=1000&&Number.isSafeInteger(args.modifier)&&Math.abs(args.modifier)<=100&&Number.isSafeInteger(args.dc),'Invalid check dice/modifier/DC.');
  const record=sourceRecord(ctx,args.sourcePath);fail(record&&text(args.sourceQuote)&&args.sourceQuote.length>=8&&(typeof record==='string'?record:JSON.stringify(record)).includes(args.sourceQuote),'Check basis requires an exact quote from the pinned owning source.');
  const sourceRef=domains.sourceRefs[args.sourcePath];sourceEvidence(ctx,[sourceRef]);
  // The canonical review predecessor fixes one attempt. Neither retiming nor renaming can reroll it.
  const semantic=`domain-check:${createHash('sha256').update(JSON.stringify([args.kind,args.id,due.previous])).digest('hex')}`;
  const spec={kind:args.kind,domainId:args.id,previous:due.previous,at:args.at,signals:changedSignals,actorId,sides:args.sides,modifier:args.modifier,dc:args.dc,sourceRef,sourceQuote:args.sourceQuote,basis:args.basis};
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
 fail(campaignMoment(at)>=campaignMoment(domains.through)&&campaignMoment(at)<=campaignMoment(campaignStamp(ctx.state.clock)),'Staged review must stay inside actual elapsed time.');
 for(const op of operations){
  fail(op&&typeof op==='object'&&!Array.isArray(op),'Invalid domain operation.');
  for(const key of ['sourceRefs','prerequisiteRefs','mandateRefs','disclosureRefs','deliveryRefs'])if(op[key])sourceEvidence(ctx,op[key]);
  fail(op.playerChoice!==true&&op.playerSpend!==true&&op.from!==domains.playerId,'V choices and spending require a dedicated reviewed player action.');
  fail(op.authority&&['dm_independent','standing_delegation','rules_consequence'].includes(op.authority.kind),'Independent action requires actual NPC/rule/standing authority.');
  if(op.authority.kind==='standing_delegation')fail(Array.isArray(op.mandateRefs)&&op.mandateRefs.length,'Standing authority requires the exact source mandate.');
  if(Object.hasOwn(op,'repeatShiftDay'))fail(op.routine==='from-register','A repeated grade shift requires the confirmed staff register.');
  if(typeof op.type==='string'&&op.type.startsWith('estate_'))fail(['estate_transfer','estate_post','estate_review'].includes(op.type),importedBoundaries.held);
  fail(!Object.hasOwn(op,'routineCp'),'The app computes actual routine amounts.');
  if(op.routine){
   fail(op.type==='estate_review'&&op.accountId==='Blackthorn'&&op.outcome==='closed'&&op.routine==='from-register'&&
    op.sourceRefs?.some(ref=>ref.path===RATE_SOURCE),'Cite the actual Blackthorn staff register on a proven daily close.');
  }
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
   fail(rows.every(row=>row.kind===kind&&row.domainId===id&&row.at===(op.at||at)),'Roll belongs to another domain or actual time.');
   fail(typeof op.checkSucceeded==='boolean'&&op.checkSucceeded===rows.every(row=>row.success),'Declared outcome contradicts actual check result.');
   op.rolls=rows.map(row=>({id:row.id,source:row.source,sides:row.sides,face:row.face,modifier:row.modifier,total:row.total,dc:row.dc}));
  }else fail(!op.rollIds?.length,'Roll-backed operations must declare uncertainty.');
  if(op.outcome==='choice')fail(at===campaignStamp(ctx.state.clock),'The played clock cannot pass an actual V decision.');
  if(op.type==='disclose'){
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
 try{updated=applyDomainTransaction(domains,transaction,{readRates:()=>rates??=pinnedRates(ctx),readShift});}
 catch(error){
  if(operations.some(op=>op.routine) && !error.code)error.code='INVALID_ACTION';
  throw error;
 }
 for(const op of operations)for(const id of op.rollIds||[])if(updated.pendingChecks)delete updated.pendingChecks[id];
 ctx.state.campaignDomains=updated;ctx.changed=true;
 ctx.evidence.operations.push({id:args.operationId,kind:name,basis:args.basis});
 ctx.evidence.outcomes.push({kind:'source-domain-transaction',privateToDM:true,transactionId:transaction.id,revision:updated.revision});
 return {ok:true,privateToDM:true,revision:updated.revision,cutoff:updated.through,transactionId:transaction.id,pendingSave:true};
}
