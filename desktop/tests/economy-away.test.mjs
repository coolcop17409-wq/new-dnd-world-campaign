import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createCampaignDomains,applyDomainTransaction,parseCSV,projectCampaignDomains,reviewDueDomains} from '../src/campaign-domains.mjs';
import {executeSourceDomainTool} from '../src/source-domain-tools.mjs';
import {gitObjectHash} from '../src/campaign-import.mjs';
import {CampaignStore} from '../src/store.mjs';
import {importShiftSources,SHIFT_SOURCES} from '../src/estate-import.mjs';
import {indexOrders,orderPath,scheduledOrders,economyPolicy,attachCivicCalendar,civicAgenda} from '../src/estate-orders.mjs';
import {shopPaths,ruralDraw,marketTemplates} from '../src/market-life.mjs';
import {dealerKey} from '../src/market-access.mjs';
import {saleTerms} from '../src/market-purchase.mjs';
import {reconcileBlackthorn,closeConfig} from '../src/blackthorn-close.mjs';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const ref=path=>({path,gitBlob:gitObjectHash(Buffer.from(read(path)))});
const opening=createCampaignDomains({source:{commit:'fixture'},head:JSON.parse(read('campaigns/valenthia/live/current.json')),
  profile:JSON.parse(read('campaigns/valenthia/profile.json')),readText:read,sourceReference:ref});
const sources=importShiftSources(p=>p.endsWith('.json')?JSON.parse(read(p)):parseCSV(read(p)));
const shopRefs=Object.values(shopPaths).map(ref);
const rosterRef=ref(orderPath);
const common={authority:{kind:'dm_independent',evidence:'Fixture independent contractor'},basis:'Disposable test only',
  sourceRefs:shopRefs,titleBasis:'Proven independent owner',custodyBasis:'Verified receipt',prerequisiteRefs:[rosterRef]};
function fixture(){
  // Only the scopes exercised by this fixture are scheduled.
  const d=structuredClone(opening);
  d.schemes={};d.markets={};d.marketReviews={};d.estates={};
  return d;
}
function apply(d,ops,at=d.through,market){
  const id='test-'+d.revision;
  return applyDomainTransaction(d,{id,expectedRevision:d.revision,at,
    acceptedEvent:{id,at,accepted:true,evidence:'Fixture journal'},
    operations:ops.map(op=>({...common,...op}))},{market,readShift:()=>sources});
}
const close=(a,day)=>({type:'estate_review',accountId:a.id,action:'Fixture accounting close',outcome:'closed',
  previous:a.review.previous,closedThroughDay:day,nextCheck:'D'+(day+2)+'T00:00',sourceRefs:[rosterRef],
  ...(civicAgenda(a,day)?{sourceRefs:[rosterRef,{path:economyPolicy,gitBlob:'fixture'}],
    civicReview:{staffing:'Dated fixture roster',services:'Fixture services reconciled',filings:'Reviewed',reconciliation:'Reviewed'}}:{})});
function step(a,r,day,action,props={}){
  const sources=r.quantityTicks?SHIFT_SOURCES.map(p=>opening.sourceRefs[p]):[rosterRef];
  return {type:'estate_order',accountId:a.id,orderId:r.id,day,action,previous:r.previous,beforeCashCp:a.cashCp,
    sourceRefs:sources.map(ref=>ref.path===orderPath?{...ref,eventId:r.recordId}:ref),...props};
}
const midnight=day=>'D'+day+'T00:00';
const fee=(a,r,day,amountCp,previous)=>step(a,r,day,'collect',{amountCp,previous,tenderId:'tender-'+r.id+'-'+day});

test('69 signed orders reconcile to opening custody, receivables and prior retention without disclosure',()=>{
  assert.deepEqual(opening.orderCoverage,{indexed:69,held:0});
  const all=Object.values(opening.estates).flatMap(a=>Object.values(a.orders||{}));
  assert.equal(new Set(all.map(r=>r.id)).size,69);
  assert.equal(all.reduce((s,r)=>s+r.openingEarnedCp,0),244);
  assert.equal(all.filter(r=>r.nextDay===462).length,12);
  assert.equal(reviewDueDomains(opening,{through:midnight(463)}).flatMap(r=>r.orders||[]).length,12);
  assert.ok(all.find(o=>o.retentionId&&o.performed===3));
  assert.ok(!JSON.stringify(projectCampaignDomains(opening)).includes(all[0].id));
  const older=structuredClone(opening);
  const broken=all[0].recordId;
  indexOrders(older,sources.roster.filter(r=>r.record_id!==broken),gp=>Math.round(gp*100));
  assert.deepEqual(older.orderCoverage,{indexed:68,held:1});
  assert.ok(older.gaps.some(g=>g.domain==='order:'+all[0].id));
});

test('each of 21 elapsed days resolves all seven sites and 69 orders with the same balances after a SQLite restart',t=>{
  let d=fixture();d.estates=structuredClone(opening.estates);
  const start=structuredClone(d),dir=mkdtempSync(join(tmpdir(),'orders-away-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const advance=(initial,from,end)=>{
    let current=initial;
    for(let day=from;day<=end;day++){
      const ops=[];
      for(const review of reviewDueDomains(current,{through:midnight(day+1)})){
        const a=current.estates[review.id];
        let cash=a.cashCp;
        for(const {id} of scheduledOrders(a,day)){
          const r=a.orders[id];
          const add=(action,extra={})=>ops.push(step(a,r,day,action,{beforeCashCp:cash,...extra}));
          // Three stone orders wait on actual inventory. One unstarted
          // service loses its customer. All other shifts have fixture proof.
          if(r.quantityTicks){add('defer',{nextDay:day+1,obstruction:'No verified free load'});continue;}
          if(r.line==='OF-RETURN'){add('lost',{releaseBasis:'Customer cancelled before work'});continue;}
          let previous=r.previous;
          if(r.performed<r.days.length){
            add('perform',{slotId:id+'-shift',capacityBasis:'Assigned staff, space and equipment checked'});
            if(day<r.end)continue;
            previous='@'+ops.length;
          }
          add('accept',{releaseBasis:'Confirmed release to named customer',previous});
          add('collect',{amountCp:r.feeCp,tenderId:'tender-'+id,previous:'@'+ops.length});
          cash+=r.feeCp;
        }
        ops.push(close(a,day));
      }
      current=apply(current,ops,midnight(day+1));
    }
    return current;
  };
  d=advance(d,462,472);
  const saved=store.create({id:randomUUID(),lineageId:randomUUID(),schemaVersion:1,name:'Disposable order book',revision:0,
    clock:{day:473,minute:0},campaignDomains:d});
  store.close();store=new CampaignStore(dir);
  const result=advance(store.load(saved.id).campaignDomains,473,482);
  const uninterrupted=advance(start,462,482);
  // Both paths are persisted so the source-archive content hashes also match.
  const control=store.create({id:randomUUID(),lineageId:randomUUID(),schemaVersion:1,name:'Uninterrupted control',revision:0,
    clock:{day:483,minute:0},campaignDomains:uninterrupted});
  assert.deepEqual(result,store.load(control.id).campaignDomains);
  const all=Object.values(result.estates).flatMap(a=>Object.values(a.orders||{}));
  assert.equal(all.filter(r=>r.status==='paid').length,64);
  const waiting=all.filter(r=>r.status==='awaiting_release');
  assert.deepEqual(waiting.map(r=>[r.nextDay,r.earnedCp,r.collectedCp]),[[483,200,0]]);
  assert.equal(all.filter(r=>r.status==='lost').length,1);
  for(const a of Object.values(result.estates)){
    const before=start.estates[a.id],orders=Object.values(a.orders||{});
    assert.equal(a.review.closedThroughDay,482);
    assert.equal(a.cashCp-before.cashCp,orders.reduce((s,o)=>s+o.collectedCp,0));
    assert.equal(a.incomeCp,orders.reduce((s,o)=>s+o.earnedCp-o.openingEarnedCp,0));
    assert.equal(a.receivablesCp,before.receivablesCp+a.incomeCp-(a.cashCp-before.cashCp));
  }
  assert.deepEqual(applyDomainTransaction(result,result.receipts['test-20'].original),result);
});

test('a daily close cannot bypass a missed shift, duplicate slot or premature invoice',()=>{
  const d=fixture(),a=d.estates.Miregate=structuredClone(opening.estates.Miregate);
  const [r,s]=Object.values(a.orders).filter(o=>o.nextDay===462);
  const perform=r=>step(a,r,462,'perform',{slotId:'same',capacityBasis:'Single work slot'});
  assert.throws(()=>apply(d,[close(a,462)],midnight(463)),/Outstanding order/);
  assert.throws(()=>apply(d,[perform(r)]),/overnight/);
  assert.throws(()=>apply(d,[perform(r),perform(s)],midnight(463)),/unused capacity/);
  assert.throws(()=>apply(d,[step(a,r,462,'accept',{releaseBasis:'Early'})]),/Finish/);
  assert.throws(()=>apply(d,[fee(a,r,462,1,r.previous)]),/tender/);
  assert.throws(()=>apply(d,[{type:'estate_post',accountId:a.id,referenceId:r.referenceId,
    kind:'collect_receivable',amountCp:1,beforeCashCp:a.cashCp}]),/estate_order/);
  assert.equal(a.incomeCp,0);
});

test('split pickup protects the prior reservation, returns rejected cost, recognizes COGS and collects exactly once',()=>{
  let d=fixture();
  const acct=()=>d.estates.Blackthorn,order=()=>Object.values(acct().orders)[0];
  const a=d.estates.Blackthorn=structuredClone(opening.estates.Blackthorn);
  const r=Object.values(a.orders).find(r=>r.line==='dressed');
  a.orders={[r.id]:r};
  for(let day=462;day<467;day++)d=apply(d,[close(acct(),day)],midnight(day+1));
  const act=(action,props={})=>{d=apply(d,[step(acct(),order(),467,action,{quantityTicks:2500,...props})]);};
  const send=loadId=>act('dispatch',{loadId,routeId:'yard',arrivalDay:467});
  const grade=()=>acct().production.grades['BT-STOCK-DRESSED-STONE'];
  act('reserve',{quantityTicks:5000});
  assert.equal(grade().openingReservedTicks,20000);
  assert.throws(()=>send('cart'),/clearance/);
  act('clear',{inspectionId:'review-1',quantityTicks:5000});
  send('cart');
  assert.equal(acct().expenseCp,0);assert.equal(acct().incomeCp,0);
  act('return',{loadId:'cart',releaseBasis:'Rejected at gate'});
  assert.equal(grade().costTicks,5687162);
  act('reserve');
  assert.throws(()=>act('clear',{inspectionId:'review-1'}),/inspection/);
  act('clear',{inspectionId:'review-2'});
  send('cart-2');
  act('accept',{loadId:'cart-2',releaseBasis:'Buyer inspected first load'});
  assert.equal(acct().incomeCp,700);assert.equal(acct().cashCp,a.cashCp);
  assert.throws(()=>send('cart-2'),/unique load/);
  send('cart-3');
  act('accept',{loadId:'cart-3',releaseBasis:'Buyer accepted balance'});
  assert.equal(acct().incomeCp,1400);assert.equal(acct().receivablesCp,1400);
  assert.equal(grade().costTicks+order().soldCostTicks,5687162);
  assert.equal(acct().expenseCp,Math.round(order().soldCostTicks/100));
  assert.equal(grade().quantityTicks,968880);assert.equal(grade().reservedTicks,0);
  act('collect',{amountCp:600,tenderId:'first'});
  assert.throws(()=>act('collect',{amountCp:600,tenderId:'first'}),/tender/);
  act('collect',{amountCp:800,tenderId:'second'});
  assert.throws(()=>act('collect',{amountCp:800,tenderId:'second'}),/finished/);
  assert.equal(acct().cashCp,a.cashCp+1400);
  assert.equal(acct().receivablesCp,0);
});

const sampleMarket=(d,day=463)=>{
  const lot=structuredClone(Object.values(opening.markets).find(l=>l.dealer==='Thornmere Pattern Weaver'));
  const id=dealerKey(lot);
  d.markets[lot.id]=lot;
  d.marketReviews[id]={...structuredClone(opening.marketReviews[id]),nextDay:day};
  return lot;
};
const referenceMarket=(faces=[],name='Glassport')=>({
  location:()=>({id:'test-city',name}),read:p=>parseCSV(read(p)),draw:(key,terms,producer)=>producer((a,b)=>{
    const n=faces.shift();assert.ok(n>=a&&n<b);return n;
  })
});
const prepare={type:'market_prepare',scale:'city',packageId:'UNASSIGNED-CITY-01',compatibilityBasis:'Suitable ports',
  accessBasis:'Visited the settlement',economyBasis:'Working harbor and cloth trade'};

test('city package binds once, sets actual review offsets and waits for distinct physical title',()=>{
  const d=fixture(),pack=prepare.packageId;
  for(const r of Object.values(opening.marketReviews))if(r.raw.Settlement===pack)d.marketReviews[r.id]=r;
  for(const l of Object.values(opening.markets))if(l.settlement===pack)d.markets[l.id]=l;
  const bound=apply(d,[prepare],d.through,referenceMarket());
  assert.equal(bound.preparedMarkets[0].contacts.length,11);
  const lot=Object.values(bound.markets).find(l=>l.settlement==='Glassport'&&l.dealer==='Pattern Loft');
  assert.equal(bound.marketReviews[dealerKey(lot)].nextDay,476);
  assert.equal(lot.quantity,0);
  assert.throws(()=>apply(bound,[prepare],d.through,referenceMarket([],'Other city')),/unused|existing/);
  const op={type:'market_listing',lotId:lot.id,pieceId:'owner-needle',priceGp:'2200',ownerApproval:'Authorized sale'};
  const listed=apply(bound,[op]);
  assert.equal(saleTerms(listed.markets[lot.id],listed).eligibleForQuote,true);
  assert.throws(()=>apply(listed,[op]),/empty/);
  assert.equal(Object.values(listed.markets).filter(l=>l.settlement===pack&&l.quantity).length,0);
});

test('rural preparation preserves no sellers and draws a sale before services in numeric order',()=>{
  const templates=parseCSV(read(shopPaths.templates));
  assert.equal(marketTemplates(templates,'town').length,150);
  assert.equal(marketTemplates(templates,'village').length,105);
  const pool=[{id:'R03',kind:'SERVICE',name:'A',item:'fit'},{id:'R100',kind:'SALE',name:'B',item:'thread'}];
  assert.deepEqual(ruralDraw(pool,'town',()=>45).draws.map(r=>r.id),['R100','R03']);
  const d=fixture(),op={...prepare,scale:'village',eligible:[{id:'R01',fit:'River landing'}]};
  const n=apply(d,[op],d.through,referenceMarket([25]));
  assert.deepEqual(n.preparedMarkets[0].contacts,[]);
  assert.throws(()=>apply(n,[op],d.through,referenceMarket([98])),/existing/);
  const pair=apply(d,[op],d.through,referenceMarket([86]));
  assert.equal(pair.preparedMarkets[0].count,2);
  assert.equal(pair.preparedMarkets[0].contacts.length,1);
  assert.equal(Object.values(pair.markets)[0].quantity,0);
});

test('turnover uses separate chance and weights, preserves an unsold lot and credits a real sale once',()=>{
  const d=fixture(),lot=sampleMarket(d),id=dealerKey(lot);
  const sale={kind:'sale',buyerId:'quilter',amountCp:3500,fundsBasis:'Cash verified',titleBasis:'Owner sale',custodyBasis:'Handed over'};
  const revise={kind:'reprice',priceGp:'32',ownerApproval:'Owner accepted new terms',titleBasis:'Consignor',custodyBasis:'Same shelf'};
  const op={type:'market_review',dealerId:id,previous:d.marketReviews[id].previous,nextDay:484,outcome:'acted',
    turnover:{lotId:lot.id,pressure:'normal',pressureBasis:'No special pressure',choices:[revise,sale]}};
  const run=faces=>apply(d,[op],midnight(463),referenceMarket(faces));
  const quiet=run([36]);
  assert.equal(quiet.markets[lot.id].quantity,1);
  const revised=run([35,6]);assert.equal(revised.markets[lot.id].priceGp,'32');
  const sold=run([35,5]);
  assert.equal(sold.marketReviews[id].proceedsCp,3500);
  assert.equal(sold.markets[lot.id].quantity,0);
  assert.deepEqual(applyDomainTransaction(sold,sold.receipts['test-0'].original),sold);
  sale.buyerId=d.playerId;
  assert.throws(()=>run([]),/funded buyer/);
});

test('an evidenced route interruption postpones only the matching shipment and supplier with no price change',()=>{
  let d=fixture();
  const lot=sampleMarket(d,484);
  lot.quantity=0;
  const a=d.estates.Blackthorn=structuredClone(opening.estates.Blackthorn);
  const r=Object.values(a.orders).find(r=>r.line==='dressed');
  a.orders={[r.id]:r};
  for(let day=462;day<467;day++)d=apply(d,[close(d.estates.Blackthorn,day)],midnight(day+1));
  const stone=(action,extra)=>step(a,r,467,action,{quantityTicks:5000,...extra});
  const send={type:'market_supply',action:'send',lotId:lot.id,pieceId:'new-item',supplierId:'weaver',ownerApproval:'New consignment',
    priceGp:'36',routeId:'ford',arrivalDay:469};
  d=apply(d,[stone('reserve'),stone('clear',{inspectionId:'sound',previous:'@1'}),
    stone('dispatch',{previous:'@2',routeId:'ford',arrivalDay:469,loadId:'wagon',amendedTerms:'Buyer agreed transit'}),send]);
  const delay={type:'trade_delay',routeId:'ford',days:2,disruptionId:'storm',accessBasis:'Carrier stranded',sourceRefs:[...shopRefs,rosterRef]};
  assert.throws(()=>apply(d,[{...delay,routeId:'unaffected'}]),/No current/);
  d=apply(d,[delay]);
  assert.throws(()=>apply(d,[delay]),/interruption/);
  const incoming=()=>d.markets[lot.id].incoming;
  assert.equal(incoming().arrivalDay,471);
  assert.equal(d.estates.Blackthorn.orders[r.id].nextDay,471);
  assert.equal(d.markets[lot.id].priceGp,lot.priceGp);
  const receive=()=>({...send,action:'receive',previous:incoming().previous});
  assert.throws(()=>apply(d,[receive()]),/early/);
  for(let day=467;day<470;day++)d=apply(d,[close(d.estates.Blackthorn,day)],midnight(day+1));
  const last=close(d.estates.Blackthorn,470);
  assert.throws(()=>apply(d,[last],midnight(471)),/Outstanding/);
  d=apply(d,[last,receive()],midnight(471));
  assert.equal(d.markets[lot.id].quantity,1);assert.equal(d.markets[lot.id].priceGp,'36');
  assert.equal(d.estates.Blackthorn.incomeCp,0);
});

function serviceFixture(t,d){
  const dir=mkdtempSync(join(tmpdir(),'trade-tool-')),store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const id=randomUUID(),state={id,lineageId:id,schemaVersion:1,name:'Private economy test',revision:0,
    known:{locations:[{id:'port',name:'Glassport',type:'town'}]},world:{events:[]},
    scene:{locationId:'port'},clock:{day:462,minute:660},campaignDomains:d};
  store.create(state);
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Synthetic test',command:{kind:'chat'}});
  const ctx={id,request,state,openDM:true,modern:true,evidence:{rolls:[],outcomes:[],operations:[]}};
  const call=(name,args)=>executeSourceDomainTool({store},ctx,name,args);
  const inspect=(kind,id=null)=>call('inspect_source_domains',{kind,id,through:null,offset:null,signalsJson:null});
  const commit=ops=>call('apply_source_domains',{basis:'Synthetic verified evidence',operationId:randomUUID(),signalsJson:'[]',
    operationsJson:JSON.stringify(ops.map(op=>({...common,...op})))});
  return {ctx,commit,inspect};
}

test('the DM adapter accepts only a present observed settlement and reuses its durable rural selection',t=>{
  const d=fixture();
  for(const p of [shopPaths.rules,shopPaths.templates,shopPaths.events])d.sourceRecords[p]=read(p);
  const {ctx,commit,inspect}=serviceFixture(t,d);
  const op={...prepare,locationId:'port',observationId:'seen',scale:'town',eligible:[{id:'R01',fit:'Local river trade'}]};
  assert.equal(inspect('templates','village').total,105);
  assert.throws(()=>commit([op]),/actual observation/);
  const result={kind:'discovery',id:'port',subject:'location',certainty:'reported'};
  ctx.evidence.operations.push({kind:'discovery',id:'seen',locationId:'port',at:ctx.state.clock,result});
  assert.throws(()=>commit([op]),/actual observation/);
  result.certainty='observed';
  assert.throws(()=>commit([{...op,scale:'city'}]),/scale/);
  const before=structuredClone(ctx.state.campaignDomains);
  commit([op]);
  const first=inspect('market_book','Glassport');
  assert.equal(first.privateToDM,true);
  assert.ok(first.preparation.countFace>=1&&first.preparation.countFace<=100);
  assert.equal(first.lots[0].quantity,0);
  assert.throws(()=>commit([op]),/existing/);
  ctx.state.campaignDomains=before; // interrupted before the local turn commits
  commit([op]);
  assert.deepEqual(inspect('market_book','Glassport').preparation.draws,first.preparation.draws);
  assert.equal(inspect('market_book','Glassport').preparation.countFace,first.preparation.countFace);
  assert.equal(projectCampaignDomains(ctx.state.campaignDomains).disclosedRecords.length,0);
});

test('the DM adapter inspects and posts one actual order against its pinned disposition',t=>{
  const d=fixture(),a=d.estates.Reedbed=structuredClone(opening.estates.Reedbed);
  const r=Object.values(a.orders).find(o=>o.line==='dock');
  d.sourceRecords[orderPath]=sources.roster.filter(s=>s.record_id===r.recordId);
  const {ctx,inspect,commit}=serviceFixture(t,d);
  const before=inspect('order',r.id);
  assert.equal(before.sourceRef.eventId,r.recordId);
  const lost=step(a,r,462,'lost',{releaseBasis:'Cancelled by customer before intake.'});
  assert.throws(()=>commit([{...lost,sourceRefs:[{...before.sourceRef,gitBlob:'unverified'}]}]),/pinned/);
  assert.throws(()=>commit([{...lost,sourceRefs:[rosterRef]}]),/exact order/);
  commit([lost]);
  assert.equal(inspect('order',r.id).record.status,'lost');
  const beforeRead=structuredClone(ctx.state.campaignDomains);
  const report=inspect('economy','Reedbed');
  assert.equal(report.changes[0].orderId,r.id);
  assert.equal(report.changes[0].action,'lost');
  assert.ok(report.privateToDM);
  assert.deepEqual(ctx.state.campaignDomains,beforeRead);
  assert.deepEqual(projectCampaignDomains(beforeRead).disclosedRecords,[]);
  assert.equal(ctx.state.campaignDomains.estates.Reedbed.cashCp,a.cashCp);
  assert.throws(()=>commit([lost]),/stale/);
});

test('the Tower calendar flags 60 cycles, four quarter filings and one annual review without booking projected income',()=>{
  const d=fixture(),a=d.estates['Western Customs Tower']=structuredClone(opening.estates['Western Customs Tower']);
  a.orders={};
  attachCivicCalendar(d,'D356-WT-OPERATING-SCHEDULE-001 60 cycles/year Days90,180,270,360');
  const due=Array.from({length:360},(_,i)=>civicAgenda(a,i+361)).filter(Boolean);
  assert.equal(due.length,60);
  assert.deepEqual(due.filter(r=>r.quarterClose).map(r=>r.day),[450,540,630,720]);
  assert.deepEqual(due.filter(r=>r.yearClose).map(r=>r.day),[720]);
  assert.equal(reviewDueDomains(d,{through:midnight(463)})[0].civic.cycle,17);
  const op=close(a,462);
  assert.throws(()=>apply(d,[{...op,civicReview:null}],midnight(463)),/civic/);
  const after=apply(d,[op],midnight(463)).estates[a.id];
  assert.equal(after.civicCloses.length,1);
  assert.equal(after.cashCp,a.cashCp);
  assert.deepEqual(after.obligations,a.obligations);
  assert.equal(after.incomeCp,0);
});

test('Blackthorn source close separates posted tax, payments, accrual and the unknown exact Carrow carry',()=>{
  const report=opening.blackthornClose;
  assert.equal(report?.matched,true);
  assert.equal(report.through,461);
  assert.equal(report.readOnly,true);
  assert.deepEqual(report.periods.map(p=>[p.id,p.baseCp,p.assessmentCp,p.paidCp,p.bookedCp,p.closed]),[
    ['TAX-59',149206,14921,14921,0,true],['TAX-272',57427,5743,5743,0,true],
    ['TAX-362',36578,3658,3658,0,true],['TAX-452',4745,475,0,475,false]]);
  assert.equal(report.carrow.openingUnpaidCp,7328);
  assert.equal(report.carrow.paidSinceCheckpointCp,20568);
  assert.equal(report.carrow.unpaidCp,512);
  assert.equal(report.carrow.grossCarry,null);
  assert.ok(!JSON.stringify(projectCampaignDomains(opening)).includes('paidSinceCheckpointCp'));
});

test('four full Blackthorn quarters without sales accrue only documented costs and no forecast, payment or new tax',()=>{
  const config=JSON.parse(read(closeConfig));
  const key='OPEN-BLACKTHORN-carrow-unpaid-gp-D230';
  const account={id:'Blackthorn',enabled:true,coverage:{calendar_through:631},obligations:{[key]:{balanceCp:7328}}};
  const before=structuredClone(account);
  const forecast={event_id:'projection',estate:'Blackthorn',status:'projected',event_type:'sale',effective_day:320,income_delta_gp:'5100'};
  const run=(legs,rates=parseCSV(read('data/estate/blackthorn-rates.csv')))=>reconcileBlackthorn(account,legs,rates,parseCSV(read('data/estate/opening-liabilities.csv')),config);
  const result=run([forecast]);
  assert.deepEqual(run([]),result);
  assert.equal(result.periods.length,5);
  assert.ok(result.periods.slice(1).every(p=>p.closed&&p.baseCp<0&&p.incomeCp===0&&p.assessmentCp===0&&p.paidCp===0&&p.bookedCp===null));
  assert.equal(result.matched,false);
  assert.equal(result.carrow.unpaidCp,7328);
  assert.deepEqual(account,before);
  assert.throws(()=>run([],[]),/rates/);
  const bad={...forecast,status:'posted',event_type:'carrow_payment',liability_id:key,cash_delta_gp:'0',liability_delta_gp:'-1'};
  assert.throws(()=>run([bad]),/remittance/);
  assert.throws(()=>run([bad,bad]),/unique/);
});
