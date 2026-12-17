import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {gitObjectHash,prepareSourceImport,projectImportedPlans,sourceReference} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {createCampaignDomains,applyDomainTransaction,reviewDueDomains,projectCampaignDomains,parseCSV} from '../src/campaign-domains.mjs';
import {executeSourceDomainTool} from '../src/source-domain-tools.mjs';
import {orderPath,economyPolicy} from '../src/estate-orders.mjs';
import {assetPath} from '../src/estate-work.mjs';
import {assessIncome,parcelTax,variancePercent,tower,crossing} from '../src/civic-tax.mjs';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const ref=path=>({path,gitBlob:gitObjectHash(Buffer.from(read(path)))});
const opening=createCampaignDomains({source:{commit:'fixture'},head:JSON.parse(read('campaigns/valenthia/live/current.json')),
  profile:JSON.parse(read('campaigns/valenthia/profile.json')),readText:read,sourceReference:ref});
const sourceRefs=[orderPath,economyPolicy,assetPath].map(ref);

test('older imports adopt only verified open operations without rewinding an advanced site',()=>{
  const archive=sourceFixture({configure({files}){
    files[orderPath]=read(orderPath).split(/\r?\n/).filter((line,i)=>!i||
      /^(D356-WT-G2G-TAX-LEDGER-003|D451-WT-RECEIPTS|D450-WT-QUARTER|D356-SW-PROFIT-TIMELINE-001|D462-BOAT-LOCATIONS|D462-RIVER-TRANSPORT-ACTUALS),/.test(line)).join('\n');
    for(const path of [economyPolicy,assetPath])files[path]=read(path);
  }});
  const state=prepareSourceImport(archive),d=state.campaignDomains;
  d.estates=structuredClone(opening.estates);
  d.orderCoverage=structuredClone(opening.orderCoverage);
  for(const a of Object.values(d.estates)){delete a.district;delete a.labor;delete a.fleet;}
  delete d.operatingVersion;
  delete d.sourceRefs[assetPath];
  for(const path of [orderPath,economyPolicy])d.sourceRefs[path]=sourceReference(archive,path);
  d.estates.Miregate.review.closedThroughDay=465;
  const before=structuredClone(d);
  assert.equal(projectImportedPlans(state,true,false),state);
  const projected=projectImportedPlans(state,true,true),n=projected.campaignDomains;
  assert.deepEqual(d,before);
  assert.equal(projected.sourceImport,state.sourceImport);
  assert.deepEqual(n.estates.Miregate,d.estates.Miregate);
  assert.ok(n.gaps.some(g=>g.domain==='fleet:Miregate'));
  assert.equal(Object.keys(n.estates.Reedbed.fleet.hulls).length,2);
  assert.equal(n.estates[tower].district.levy.register.length,148);
  assert.deepEqual(n.receipts,before.receipts);
  assert.equal(projectImportedPlans(projected,true,true),projected);
});

const basis={sourceRefs,prerequisiteRefs:[sourceRefs[0]],authority:{kind:'dm_independent',evidence:'Actual fixture staff'},
  basis:'Disposable fixture at the accepted cutoff',custodyBasis:'Fixture insured inventory'};
const stamp=day=>'D'+day+'T00:00';
const rb='Reedbed',mg='Miregate';
function fixture(day=462,...sites){
  const d=structuredClone(opening);
  d.through=stamp(day);d.schemes={};d.markets={};d.marketReviews={};d.estates={};
  for(const name of sites){
    const a=d.estates[name]=structuredClone(opening.estates[name]);
    a.orders={}; // Isolate forward activity from unrelated historical orders.
    a.review={previous:'opening',closedThroughDay:day-1,nextCheck:stamp(day+1)};
  }
  return d;
}
function issue(d,ops,at=d.through,face){
  const id='book-'+d.revision;
  return applyDomainTransaction(d,{id,at,expectedRevision:d.revision,operations:ops.map(o=>({...basis,...o})),
    acceptedEvent:{id,at,accepted:true,evidence:'Fixture only'}},{civicDraw:typeof face==='function'?face:()=>face});
}
function close(a,day){
  return {type:'estate_review',accountId:a.id,previous:a.review.previous,outcome:'closed',closedThroughDay:day,
    nextCheck:stamp(day+2),action:'Books verified',civicReview:{staffing:'Actual roster',services:'Actual services',
      filings:'Checked declarations',reconciliation:'Compared installments'}};
}
const overnight=(d,day,ops=[],face)=>issue(d,[...ops,...Object.values(d.estates).map(a=>close(a,day))],stamp(day+1),face);
const step=(d,site,type,day,action,extra={})=>({accountId:site,type,day,action,beforeCashCp:d.estates[site].cashCp,...extra});
const tax=(d,day,action,extra={})=>step(d,tower,'civic_tax',day,action,{filingId:'quarter-540',...extra});
const filing=(d,id='quarter-540')=>d.estates[tower].district.levy.filings[id];
const declaration=(d,day=540)=>tax(d,day,'file',{periodDay:day,filingId:'quarter-'+day,nextDay:day+1,confirmRegister:true,
  declarations:[],registerBasis:'All normal bases confirmed by factor',retail:{ordinaryCp:150000,luxuryCp:75000,exemptCp:450000,wholesaleCp:1e6}});
const round=(d,day=541,id='quarter-540')=>tax(d,day,'round',{filingId:id,previous:filing(d,id).previous,
  staffBasis:'Factor and escort present',conditionsBasis:'Quarter-specific uncertainty recorded before check'});
const payment=(d,day,id='quarter-540')=>tax(d,day,'collect',{filingId:id,previous:filing(d,id).previous,tenderId:'coins-'+day+'-'+id,
  payments:filing(d,id).bills.filter(p=>p.dueCp).map(p=>({id:p.id,amountCp:p.dueCp}))});

test('the prior 148 individual bills replay exactly, including wage brackets and account-specific credits',()=>{
  const a=opening.estates[tower],register=a.district.levy.register;
  assert.equal(register.length,148);assert.equal(a.district.census.civilians,608);
  const historical=JSON.parse(parseCSV(read(orderPath)).find(r=>r.record_id==='D451-WT-RECEIPTS').source_and_limits).quarters;
  const actual=assessIncome(register,81);
  assert.deepEqual(actual.map(p=>[p.id,p.billCp]),historical.map(p=>[p.account,p.bill_cp]));
  assert.equal(actual.reduce((n,r)=>n+r.billCp,0),68990);
  const annual=assessIncome(register,50,true);
  assert.equal(annual.reduce((n,r)=>n+r.billCp,0),260360);
  assert.deepEqual(annual[0],{id:'farm-01',grossCp:500,creditCp:500,levyCp:750,billCp:750});
  assert.equal(annual.find(p=>p.id==='Voss').billCp,28000);
  assert.equal(annual.find(p=>p.id==='trade-01').billCp,3000);
  assert.deepEqual([1,2,10,11,79,80,95,96,100].map(variancePercent),[null,95,95,100,100,105,105,110,110]);
  assert.equal(a.incomeCp,0);assert.equal(a.district.receiptsCp,0);
  assert.equal(opening.estates[crossing].district.levy,null);
});

test('quarter close freezes evidence, assesses once and carries individual coin balances without spending the designation',()=>{
  let d=fixture(540,tower);
  const start=d.estates[tower].cashCp;
  assert.throws(()=>overnight(d,540),/civic filing/);
  assert.throws(()=>issue(d,[declaration(d)]),/completed quarter/);
  d=overnight(d,540,[declaration(d)]);
  assert.equal(filing(d).status,'filed');assert.equal(d.estates[tower].incomeCp,0);
  assert.throws(()=>issue(d,[{...round(d),face:100}]),/host-only/);
  d=issue(d,[round(d)],d.through,81);
  assert.equal(filing(d).dueCp,72740);
  assert.equal(d.estates[tower].cashCp,start);
  assert.equal(d.estates[tower].receivablesCp,72740);
  assert.throws(()=>issue(d,[round(d)]),/first staffed/);
  assert.throws(()=>issue(d,[{...payment(d,541),payments:[{id:'farm-01',amountCp:198}]}]),/payer/);
  const partial={...payment(d,541),nextDay:543,payments:[{id:'farm-01',amountCp:100}]};
  d=overnight(d,541,[partial]);
  assert.equal(filing(d).bills[0].dueCp,97);
  assert.equal(d.estates[tower].district.designatedCp,5);
  assert.throws(()=>issue(d,[payment(d,542)]),/early/);
  d=overnight(d,542);
  assert.throws(()=>overnight(d,543),/civic filing/);
  assert.throws(()=>issue(d,[{...payment(d,543),tenderId:partial.tenderId}]),/distinct/);
  d=issue(d,[payment(d,543)]);
  const a=d.estates[tower];
  assert.equal(a.cashCp,start+72740);assert.equal(a.receivablesCp,0);
  assert.equal(a.district.designatedCp,3637);assert.equal(a.expenseCp,0);
  assert.equal(filing(d).face,81);assert.equal(filing(d).status,'settled');
  assert.throws(()=>issue(d,[{type:'estate_post',accountId:tower,kind:'earn_receivable',beforeCashCp:a.cashCp,
    referenceId:'WT-LOCAL-quarter-540',amountCp:50}]),/owning/);
  assert.deepEqual(projectCampaignDomains(d),projectCampaignDomains(opening));
});

test('a disaster holds the variable basis until actual losses are known and cannot reroll',()=>{
  let d=fixture(540,tower);
  d=overnight(d,540,[declaration(d)]);
  d=issue(d,[round(d)],d.through,1);
  assert.equal(filing(d).status,'loss_review');
  assert.equal(d.estates[tower].receivablesCp,0);
  assert.throws(()=>issue(d,[round(d)],d.through,81),/first staffed/);
  const loss=tax(d,541,'resolve_loss',{previous:filing(d).previous,lossBasis:'Verified crop reports and business accounts',losses:[]});
  assert.throws(()=>issue(d,[loss]),/every variable/);
  loss.losses=filing(d).rows.filter(r=>r.variable).map(r=>({id:r.id,annualCp:0}));
  d=issue(d,[loss]);
  assert.equal(filing(d).dueCp,17090+3750);
  assert.equal(filing(d).face,1);
});

test('136 actual parcel assessments reconcile to 146 gp. Relief is local and the threshold is strict',()=>{
  const parcel={id:'parcel',payerId:'farm-01',agricultural:true,benchmark:100,yield:100,harvestBasis:'Observed harvest',cause:'flood'};
  const amounts=[600,1000,3000,6000].map(rentalCp=>parcelTax({...parcel,rentalCp,agricultural:rentalCp!==600}));
  assert.deepEqual(amounts,[5,25,175,475]);
  assert.equal(amounts.reduce((n,p,i)=>n+p*[40,48,32,16][i],0),14600);
  assert.deepEqual([0,40,50].map(yieldAmount=>parcelTax({...parcel,rentalCp:3000,yield:yieldAmount})),[0,70,175]);
  assert.throws(()=>parcelTax({...parcel,rentalCp:2500}),/rental/);
  let d=fixture(540,tower);
  const land=tax(d,540,'land',{filingId:'land-brook',harvestId:'brook',periodDay:540,nextDay:541,
    parcels:[{...parcel,rentalCp:3000,yield:40}]});
  d=overnight(d,540,[declaration(d),land]);
  assert.throws(()=>issue(d,[{...land,periodDay:541,day:541,nextDay:542,harvestId:'other',filingId:'land-other'}]),/Duplicate/);
  let draws=0;
  d=issue(d,[round(d),{...round(d,541,'land-brook'),sharedWith:'quarter-540'}],d.through,()=>{draws++;return 97;});
  assert.equal(draws,1);
  assert.equal(filing(d,'land-brook').dueCp,70);
  assert.equal(filing(d,'land-brook').face,97);
});

test('annual reconciliation credits prior quarterly assessments instead of charging four new quarters',()=>{
  let d=fixture(540,tower);
  for(const day of [540,630,720]){
    // Advance genuine daily cursors across each intervening quarter.
    for(let i=d.estates[tower].review.closedThroughDay+1;i<day;i++)d=overnight(d,i);
    const file=declaration(d,day),id=file.filingId;
    if(day===720){
      assert.throws(()=>overnight(d,day,[file]),/Annual reconciliation/);
      file.declarations=d.estates[tower].district.levy.register.map(r=>({id:r.id,annualCp:r.annualCp,variable:false}));
    }
    d=overnight(d,day,[file]);
    d=issue(d,[round(d,day+1,id)],d.through,50);
    d=overnight(d,day+1,[payment(d,day+1,id)]);
  }
  const due=filing(d,'quarter-720').bills;
  assert.equal(due[0].priorCp,197+188*2);
  assert.equal(due[0].billCp,750-due[0].priorCp);
  assert.equal(d.estates[tower].incomeCp+68990,260360+3750*3);
});

const boat=(d,day,action,props={},site=rb)=>step(d,site,'estate_fleet',day,action,{
  hullId:'RB-BARGE-01',jobId:'ferry',...props});
const booking=(d,extra={})=>boat(d,462,'book',{bookingId:'job-1',routeId:'east',customerId:'buyer',reach:'qualified',quantity:8000,
  firstDay:462,days:4,feeCp:3200,bookingBasis:'Actual confirmed contracted load',crew:['alma','ben','jay'],
  crewBasis:'One qualified master and two hands',routeBasis:'Qualified reach and return verified',...extra});
const trip=d=>d.estates[rb].fleet.trips.ferry;
const sail=(d,day)=>boat(d,day,'sail',{previous:trip(d).previous,worked:trip(d).crew,crewBasis:'Full crew aboard',returned:trip(d).remaining===1});

test('vessel, reach, demand, working condition and distinct paid operators constrain bookings',()=>{
  let d=fixture(462,rb,mg);
  assert.deepEqual(Object.keys(d.estates[rb].fleet.hulls),['RB-BARGE-01','RB-BARGE-02']);
  for(const bad of [{quantity:8001},{hullId:'RB-BARGE-02'},{crew:['alma','jay','JAY']},{crew:['Meret','ben','jay']},
    {crew:['a','b']},{customerId:d.playerId},{bookingBasis:''},{reach:'local',quantity:12001}])
    assert.throws(()=>issue(d,[booking(d,bad)]));
  d=issue(d,[boat(d,462,'damage',{inspectionBasis:'Leaking in port'})]);
  assert.throws(()=>issue(d,[booking(d)]),/hull/);
  d=issue(d,[boat(d,462,'repair',{inspectionBasis:'Hull repaired and inspected'}),booking(d)]);
  assert.throws(()=>issue(d,[booking(d,{hullId:'RB-BARGE-02',jobId:'other',bookingId:'job-2',crew:['a','b','c'],reach:'local'})]),/freight crew/);
  const passenger={...booking(d),accountId:mg,beforeCashCp:d.estates[mg].cashCp,hullId:'MG-SKIFF-01',jobId:'guest',bookingId:'guest-1',quantity:2,crew:['alma'],reach:'local',days:3};
  assert.throws(()=>issue(d,[passenger]),/crew member/);
  assert.throws(()=>issue(d,[{...passenger,quantity:3,crew:['dockhand']}]),/load cap/);
  const n=issue(d,[{...passenger,crew:['dockhand']}]);
  assert.equal(n.estates[rb].incomeCp,0);assert.equal(n.estates[mg].expenseCp,0);
});

test('an authorized House crossing uses actual boat time and wages without creating ticket sales',()=>{
  let d=fixture(462,mg);
  const initial=d.estates[mg];
  const crossingJob=(day,action,fields)=>boat(d,day,action,{hullId:'MG-PUNT-01',...fields},mg);
  const order=crossingJob(462,'book',{customerId:d.playerId,houseService:true,quantity:2,feeCp:0,days:3,
    bookingId:'house-1',bookingBasis:'Confirmed passage for two',mandateBasis:'Standing authority for the actual crossing',
    firstDay:462,crew:['river-guide'],crewBasis:'Hired boatman',reach:'local',routeId:'near',routeBasis:'Verified reach'});
  assert.throws(()=>issue(d,[order]),/authorized/);
  order.authority={kind:'standing_delegation',evidence:'House travel authorized'};
  assert.throws(()=>issue(d,[{...order,feeCp:600}]),/unbilled/);
  d=issue(d,[order]);
  const previous=()=>d.estates[mg].fleet.trips.ferry.previous;
  for(let day=462;day<=464;day++)d=overnight(d,day,[crossingJob(day,'sail',{previous:previous(),
    worked:order.crew,crewBasis:'Boatman worked',returned:day===464})]);
  d=issue(d,[crossingJob(465,'accept',{previous:previous(),releaseBasis:'Safe return and accepted service'})]);
  const final=d.estates[mg];
  assert.equal(final.fleet.trips.ferry.status,'complete');
  assert.equal(final.expenseCp-initial.expenseCp,300);
  assert.equal(final.receivablesCp,initial.receivablesCp);
  assert.equal(final.incomeCp,initial.incomeCp);
  assert.equal(final.cashCp,initial.cashCp);
});

test('a delayed voyage conserves custody, wages, and receipts through a restart',t=>{
  let d=fixture(462,rb);
  const initial=d.estates[rb],cash=initial.cashCp;
  d=issue(d,[booking(d)]);
  assert.throws(()=>overnight(d,462),/voyage/);
  assert.throws(()=>issue(d,[sail(d,462)]),/daily close/);
  assert.throws(()=>overnight(d,462,[{...sail(d,462),worked:['alma'] }]),/actual crew/);
  d=overnight(d,462,[sail(d,462)]);
  assert.equal(trip(d).wagesCp,400);
  d=issue(d,[{type:'trade_delay',routeId:'east',days:2,disruptionId:'flood',accessBasis:'River not passable'}]);
  assert.equal(trip(d).nextDay,465);
  assert.equal(d.estates[rb].fleet.hulls['RB-BARGE-01'].location,'east');
  assert.throws(()=>overnight(d,463,[sail(d,463)]),/actual crew/);
  assert.throws(()=>issue(d,[booking(d,{day:463,firstDay:463,jobId:'competing',bookingId:'competing'})]),/Hull/);
  const dir=mkdtempSync(join(tmpdir(),'fleet-restart-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const saved=store.create({id:randomUUID(),lineageId:randomUUID(),schemaVersion:1,name:'Test voyage',revision:0,clock:{day:463,minute:0},campaignDomains:d});
  store.close();store=new CampaignStore(dir);
  const restored=store.load(saved.id).campaignDomains;
  const complete=start=>{
    let current=start;
    for(let day=463;day<468;day++)current=overnight(current,day,day<465?[]:[sail(current,day)]);
    return current;
  };
  const control=complete(d);
  d=complete(restored);
  assert.deepEqual(d.estates,control.estates);
  assert.deepEqual(d.receipts,control.receipts);
  assert.equal(trip(d).status,'returned');
  assert.equal(d.estates[rb].expenseCp,1600);
  assert.equal(d.estates[rb].liabilitiesCp-initial.liabilitiesCp,1600);
  assert.equal(d.estates[rb].incomeCp,0);
  const accept=boat(d,468,'accept',{previous:trip(d).previous,releaseBasis:'Buyer accepted delivered goods'});
  d=issue(d,[accept]);
  assert.equal(d.estates[rb].receivablesCp,initial.receivablesCp+3200);assert.equal(d.estates[rb].cashCp,cash);
  const collect=boat(d,468,'collect',{previous:trip(d).previous,amountCp:3200,tenderId:'receipt'});
  d=issue(d,[collect]);
  assert.equal(d.estates[rb].cashCp,cash+3200);assert.equal(d.estates[rb].receivablesCp,initial.receivablesCp);
  assert.throws(()=>issue(d,[{...collect,beforeCashCp:d.estates[rb].cashCp}]),/settled/);
  assert.deepEqual(applyDomainTransaction(d,d.receipts['book-'+(d.revision-1)].original),d);
});

const plan=(d,site,opts={})=>step(d,site,'estate_labor',462,'plan',{planId:'staff',assignment:'On-site service',
  firstDay:462,lastDay:482,cycleDays:6,workDays:[1,2,3,4,5,6],workerIds:Object.keys(d.estates[site].labor.ratesCp),...opts});
const shift=(d,site,day,absent=[])=>{
  const p=d.estates[site].labor.plans.staff;
  return step(d,site,'estate_labor',day,'shift',{planId:p.id,previous:p.previous,worked:p.workerIds.filter(id=>!absent.includes(id)),
    ...(absent.length?{absenceBasis:'Recorded absence'}:{})});
};
test('switching from manual to planned payroll cannot double-charge the same open day',()=>{
  const d=fixture(462,rb);
  const manual=step(d,rb,'estate_post',462,'record',{kind:'incur_expense',referenceId:'RB-PAYROLL',amountCp:620});
  assert.throws(()=>issue(d,[manual,plan(d,rb)]),/Manual payroll/);
  assert.throws(()=>issue(d,[plan(d,rb),manual]),/managed payroll/);
  const posted=issue(d,[manual]);
  assert.throws(()=>issue(posted,[booking(posted)]),/Manual payroll/);
  const scheduled=issue(posted,[plan(posted,rb,{firstDay:463})]);
  assert.equal(scheduled.estates[rb].expenseCp,620);
  assert.equal(scheduled.estates[rb].labor.plans.staff.nextDay,463);
});

test('three weeks away preserve six-day reviews, seven-day payables, rest days and site-specific missed wages',()=>{
  let d=fixture(462,tower,crossing,rb,mg);
  const prior=structuredClone(d.estates);
  d=issue(d,[plan(d,tower),plan(d,crossing,{cycleDays:7,workDays:[1,2,3,4,5,6]}),
    plan(d,mg,{workerIds:['Meret','Isbet']}),plan(d,rb)]);
  assert.equal(reviewDueDomains(d,{through:stamp(463)}).filter(r=>r.assignments.length).length,4);
  assert.throws(()=>issue(d,[plan(d,mg,{planId:'second',workerIds:['Meret']})]),/same worker/);
  assert.throws(()=>issue(d,[plan(d,rb,{planId:'second',workerIds:['Meret']})]),/verified staff/);
  assert.throws(()=>issue(d,[shift(d,tower,462)]),/actual completed/);
  assert.throws(()=>overnight(d,462),/scheduled shift/);
  for(let day=462;day<=482;day++){
    const ops=Object.values(d.estates).filter(a=>a.labor.plans.staff.nextDay===day)
      .map(a=>shift(d,a.id,day,day===465&&a.id===tower?['Voss']:[]));
    d=overnight(d,day,ops);
  }
  const a=d.estates[tower];
  assert.equal(a.expenseCp,1460*21-500);assert.equal(a.civicCloses.length,4);
  assert.equal(a.obligations['WT-STAFF-PAY-467'].balanceCp,6720);
  assert.equal(a.obligations['WT-VOSS-PAY-467'].balanceCp,3000);
  assert.equal(d.estates[crossing].expenseCp,500*18);
  assert.equal(d.estates[rb].expenseCp,620*21);
  assert.equal(d.estates[mg].expenseCp,700*21);
  for(const site of Object.values(d.estates)){
    assert.equal(site.liabilitiesCp-prior[site.id].liabilitiesCp,site.expenseCp);
    assert.equal(site.cashCp,prior[site.id].cashCp);
    assert.equal(site.labor.plans.staff.nextDay,null);
  }
  assert.throws(()=>issue(d,[{type:'estate_post',kind:'incur_expense',accountId:mg,referenceId:'MG-PAYROLL',
    amountCp:700,beforeCashCp:d.estates[mg].cashCp}]),/managed payroll/);
});

test('renaming a slot cannot bypass a missing millhand or the site milling limit',()=>{
  let d=fixture(462,mg);
  const r=structuredClone(Object.values(opening.estates[mg].orders).find(r=>r.line==='market'&&r.nextDay===462));
  const second={...r,id:'other-lot',referenceId:'other-invoice',recordId:'other-record',previous:'other-record'};
  d.estates[mg].orders={[r.id]:r,[second.id]:second};
  d=issue(d,[plan(d,mg,{workerIds:['Isbet','millhand-1','millhand-2','millhand-3']})]);
  const work=o=>step(d,mg,'estate_order',462,'perform',{orderId:o.id,previous:o.previous,slotId:o.id,
    capacityBasis:'Verified actual market shift',sourceRefs:[{...sourceRefs[0],eventId:o.recordId}]});
  assert.throws(()=>overnight(d,462,[shift(d,mg,462,['millhand-1']),work(r)]),/hands/);
  assert.throws(()=>overnight(d,462,[shift(d,mg,462),work(r),work(second)]),/capacity exceeded/);
  assert.equal(d.estates[mg].expenseCp,0);
  delete d.estates[mg].orders[second.id];
  d=overnight(d,462,[shift(d,mg,462),work(r)]);
  assert.equal(d.estates[mg].fleet.usage[462].mill,2500);
  assert.equal(d.estates[mg].expenseCp,380);
  assert.equal(d.estates[mg].incomeCp,0);
});

test('a full barge still consumes the same 16 tonne loading yard as other customers',()=>{
  let d=fixture(463,rb);
  const lines=Object.values(opening.estates[rb].orders).filter(r=>['handling-match','dock'].includes(r.line)&&r.nextDay===463);
  const a=d.estates[rb];
  a.orders=Object.fromEntries(lines.map(r=>[r.id,r]));
  d=issue(d,[booking(d,{firstDay:463,day:463,quantity:12000,reach:'local'})]);
  const ops=lines.map(r=>step(d,rb,'estate_order',463,'perform',{orderId:r.id,previous:r.previous,slotId:r.id,
    capacityBasis:'Actual handling',sourceRefs:[{...sourceRefs[0],eventId:r.recordId}]}));
  assert.throws(()=>overnight(d,463,[sail(d,463),...ops]),/capacity exceeded/);
  assert.throws(()=>overnight(d,463,[...ops,sail(d,463)]),/booked loading/);
  assert.equal(d.estates[rb].expenseCp,0);
});

test('a separate Silverward census can be verified without copying Tower population or tax rates',()=>{
  let d=fixture(462,tower,crossing);
  const count=step(d,crossing,'civic_tax',462,'census',{censusId:'fictional-count',households:4,civilians:11,
    beforeHouseholds:null,beforeCivilians:null,countBasis:'Test count of present households'});
  d=issue(d,[count]);assert.equal(d.estates[crossing].district.census.civilians,11);
  assert.equal(d.estates[tower].district.census.civilians,608);
  assert.throws(()=>issue(d,[count]),/verified local count/);
  assert.throws(()=>issue(d,[{...count,action:'file'}]),/verified district/);
  assert.equal(d.estates[crossing].incomeCp,0);
});

test('the DM tool persists its actual tax draw across interruption and rejects supplied results',t=>{
  let d=fixture(540,tower,rb);
  d=overnight(d,540,[declaration(d)]);
  const dir=mkdtempSync(join(tmpdir(),'conditions-draw-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const id=randomUUID(),state={id,lineageId:id,schemaVersion:1,name:'Local fixture',revision:0,
    clock:{day:541,minute:0},campaignDomains:d,world:{events:[]}};
  store.create(state);
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Private test review',command:{kind:'chat'}});
  const ctx={id,request,state,modern:true,openDM:true,evidence:{operations:[],outcomes:[],rolls:[]}};
  const inspect=(kind,id)=>executeSourceDomainTool({store},ctx,'inspect_source_domains',{kind,id,through:null,offset:null,signalsJson:null});
  const apply=op=>executeSourceDomainTool({store},ctx,'apply_source_domains',{operationId:randomUUID(),basis:basis.basis,
    signalsJson:'[]',operationsJson:JSON.stringify([{...basis,...op}])});
  assert.equal(inspect('civic',tower).total,148);
  assert.equal(inspect('fleet',rb).record.hulls['RB-BARGE-02'].localKg,10000);
  assert.equal(inspect('labor',tower).record.ratesCp.factor,200);
  assert.throws(()=>apply({...round(d),face:42}),/host-only/);
  assert.throws(()=>apply({...round(d),sourceRefs:[sourceRefs[0]]}),/policy/);
  const first=apply(round(d)).developments[0].face;
  assert.ok(first>=1&&first<=100);
  store.close();store=new CampaignStore(dir);
  ctx.state=store.load(id);
  const again=apply(round(d));
  assert.equal(again.developments[0].face,first);
  assert.equal(inspect('civic','quarter-540').filing.face,first);
  assert.ok(again.privateToDM);
  assert.throws(()=>apply(round(d)),/stale/);
});

test('voluntary service offsets the correct resident without a second wage, cash receipt or reserve',()=>{
  let d=fixture(540,tower);
  d=overnight(d,540,[declaration(d)]);
  d=issue(d,[round(d)],d.through,50);
  const a=d.estates[tower],r=filing(d);
  const work=tax(d,541,'work_credit',{previous:r.previous,workerId:'farm-01',billId:'farm-01',tenderId:'volunteer',
    consentBasis:'Chosen by resident',workBasis:'Completed records sorting',rateBasis:'Agreed and posted rate',rateCp:60,nextDay:542});
  assert.throws(()=>issue(d,[work]),/completed voluntary/);
  assert.throws(()=>overnight(d,541,[{...work,workerId:'farm-02'}]),/billed resident/);
  assert.throws(()=>overnight(d,541,[{...work,consentBasis:''}]),/consent/);
  d=overnight(d,541,[work]);
  assert.equal(filing(d).bills[0].dueCp,r.bills[0].dueCp-60);
  assert.equal(filing(d).bills[1].dueCp,r.bills[1].dueCp);
  assert.equal(d.estates[tower].cashCp,a.cashCp);
  assert.equal(d.estates[tower].receivablesCp,a.receivablesCp-60);
  assert.equal(d.estates[tower].expenseCp,60);
  assert.equal(d.estates[tower].district.designatedCp,0);
  assert.equal(d.estates[tower].labor.shifts[541][0].wages.length,0);
  assert.throws(()=>overnight(d,542,[{...work,day:542,nextDay:543,previous:filing(d).previous}]),/distinct tender/);
});

test('annual reductions clear only the same account’s arrears and leave already-paid credit for review',()=>{
  let d=fixture(540,tower);
  for(const day of [540,630,720]){
    for(let i=d.estates[tower].review.closedThroughDay+1;i<day;i++)d=overnight(d,i);
    const op=declaration(d,day),id=op.filingId;
    if(day===720)op.declarations=d.estates[tower].district.levy.register.map(r=>({id:r.id,
      annualCp:r.id==='farm-01'?0:r.annualCp,variable:false}));
    d=overnight(d,day,[op]);
    d=issue(d,[round(d,day+1,id)],d.through,50);
    if(day!==720)d=overnight(d,day+1,[tax(d,day+1,'defer',{filingId:id,previous:filing(d,id).previous,nextDay:725,obstruction:'Awaiting receipts'})]);
  }
  const adjustment=filing(d,'quarter-720').bills[0];
  assert.equal(adjustment.billCp,0);
  assert.equal(adjustment.pendingCreditCp,197);
  for(const id of ['quarter-540','quarter-630']){
    const f=filing(d,id);
    assert.equal(f.bills[0].dueCp,0);
    assert.equal(f.bills[1].dueCp,188);
    assert.equal(f.dueCp,d.estates[tower].receivables['WT-LOCAL-'+id].balanceCp);
  }
  assert.equal(d.estates[tower].cashCp,opening.estates[tower].cashCp);
});

test('missing quarter evidence keeps a dated filing due, not an estimated receipt',()=>{
  let d=fixture(540,tower);
  d=overnight(d,540,[tax(d,540,'defer_filing',{obstruction:'Absent declaration',nextDay:542})]);
  d=overnight(d,541);
  assert.throws(()=>overnight(d,542),/civic filing/);
  d=issue(d,[{...declaration(d),day:542,nextDay:543}]);
  assert.equal(filing(d).periodDay,540);
  assert.equal(filing(d).status,'filed');
  assert.equal(d.estates[tower].receivablesCp,0);
});

const succession=(d,valueCp,extra={})=>tax(d,462,'inheritance',{
  successionId:'orchard',filingId:'inheritance-orchard',decedentId:'former-owner',payerId:'farm-01',
  transferDay:462,complete:true,transferBasis:'Accepted title and transfer',jurisdictionBasis:'Verified district land',
  valuationBasis:'All transferable assets valued',assets:[{id:'orchard',valueCp}],nextDay:463,...extra});
test('one exemption per actual estate, no recurring levy, no revenue on an exempt inheritance',()=>{
  const d=fixture(462,tower),id='inheritance-orchard';
  for(const [value,expected] of [[0,0],[100000,0],[100009,0],[100010,1],[200000,5000]]){
    const n=issue(d,[succession(d,value)]);
    assert.equal(filing(n,id).dueCp,expected);
    assert.equal(n.estates[tower].cashCp,d.estates[tower].cashCp);
    assert.equal(n.estates[tower].district.levy.nextQuarter,540);
    assert.equal(n.estates[tower].incomeCp,expected);
    if(value<=100000)assert.equal(filing(n,id).status,'exempt');
    assert.throws(()=>issue(n,[succession(n,value,{successionId:'renamed',filingId:'inheritance-renamed'})]),/twice/);
  }
  for(const bad of [{complete:false},{transferBasis:''},{transferDay:463},{jurisdictionBasis:''},{valuationBasis:''},
    {assets:[{id:'acre',valueCp:1},{id:'acre',valueCp:2}]},{payerId:d.playerId}])
    assert.throws(()=>issue(d,[succession(d,200000,bad)]));
});

test('inheritance installments fund major repairs only, with neither a second 5% designation nor payroll leakage',()=>{
  let d=fixture(462,tower);d.estates[tower].cashCp=0;
  const id='inheritance-orchard';
  d=overnight(d,462,[succession(d,0,{assets:[{id:'house',valueCp:80000},{id:'land',valueCp:70000}]})]);
  assert.equal(filing(d,id).dueCp,2500);
  assert.throws(()=>issue(d,[round(d,463,id)]),/first staffed/);
  d=overnight(d,463,[{...payment(d,463,id),payments:[{id:'farm-01',amountCp:1000}],nextDay:464}]);
  assert.equal(filing(d,id).dueCp,1500);
  const pay=(kind)=>({type:'estate_post',kind,accountId:tower,referenceId:'general',beforeCashCp:1000,amountCp:50});
  assert.throws(()=>issue(d,[pay('incur_expense'),pay('pay_liability')]),/routine spending/);
  d=issue(d,[payment(d,464,id)]);
  const district=d.estates[tower].district;
  assert.equal(district.inheritanceReceiptsCp,2500);
  assert.equal(district.designatedCp,0);assert.equal(district.receiptsCp,0);
  const repair={repairId:'bridge',inspectionBasis:'Verified structural repair',invoiceBasis:'Actual contractor invoice',amountCp:1100};
  d=issue(d,[tax(d,464,'repair_bill',repair),tax(d,464,'repair_payment',{...repair,beforeReserveCp:2500,tenderId:'bridge-coins'})]);
  assert.equal(d.estates[tower].district.inheritanceReserveCp,1400);
  assert.equal(d.estates[tower].cashCp,1400);
  assert.equal(d.estates[tower].obligations['WT-MAJOR-REPAIR-bridge'].balanceCp,0);
});

const recruit=(d,site,workerId,role,dailyCp,lastDay=472)=>[
  step(d,site,'estate_labor',462,'candidate',{workerId,role,dailyCp,firstDay:462,lastDay,
    contactBasis:'In-person contact',skillBasis:'Proven work',availabilityBasis:'Agreed dates'}),
  step(d,site,'estate_labor',462,'hire',{workerId,previous:'@1',needBasis:'Real work',consentBasis:'Accepted terms',fundingBasis:'Cash verified'})];

test('local pools require consent, finite availability and wages only for actual replacement work',()=>{
  let d=fixture(462,mg,rb);
  const worker='helping-hand';
  const hire=recruit(d,mg,worker,'millhand',60,462);
  assert.throws(()=>issue(d,[hire[0],{...hire[1],consentBasis:''}]),/willing/);
  assert.throws(()=>issue(d,recruit(d,mg,'Meret','millhand',60)),/independent worker/);
  d=issue(d,hire);
  assert.equal(d.estates[mg].expenseCp,0);
  assert.throws(()=>issue(d,recruit(d,rb,worker,'yard-hand',60)),/distinct available/);
  assert.throws(()=>issue(d,[plan(d,mg,{workerIds:[worker]})]),/verified staff/);
  const r=structuredClone(Object.values(opening.estates[mg].orders).find(r=>r.line==='market'&&r.nextDay===462));
  d.estates[mg].orders={[r.id]:r};
  d=issue(d,[plan(d,mg,{workerIds:['Isbet','millhand-1','millhand-2','millhand-3',worker],lastDay:462})]);
  const task=step(d,mg,'estate_order',462,'perform',{orderId:r.id,previous:r.previous,slotId:r.id,
    capacityBasis:'Real staffed mill shift',sourceRefs:[{...sourceRefs[0],eventId:r.recordId}]});
  const actual=shift(d,mg,462,['millhand-1']);
  assert.throws(()=>overnight(d,462,[{...actual,cover:{Isbet:worker}},task]),/qualified substitute/);
  d=overnight(d,462,[{...actual,cover:{'millhand-1':worker}},task]);
  assert.equal(d.estates[mg].expenseCp,380);
  assert.equal(d.estates[mg].fleet.usage[462].mill,2500);
});

test('two independently funded crews share a yard, work different routes and settle only the voyage that returned',()=>{
  let d=fixture(462,rb);
  for(const [w,role,rate] of [['linn','master',200],['max','deckhand',100],['ted','deckhand',100]])
    d=issue(d,recruit(d,rb,w,role,rate));
  d=issue(d,[booking(d)]);
  const other=booking(d,{jobId:'river',hullId:'RB-BARGE-02',bookingId:'river-customer',routeId:'west',reach:'local',
    feeCp:3200,crew:['linn','max','ted'],secondCrew:true,demandBasis:'Parallel contracted cargo',costBasis:'Full budget',nonlaborCp:800});
  for(const patch of [{quantity:9000},{feeCp:2400},{crew:['max','linn','ted']},{demandBasis:''},{secondCrew:false}])
    assert.throws(()=>issue(d,[{...other,...patch}]));
  const poor=structuredClone(d);poor.estates[rb].cashCp=3900;
  assert.throws(()=>issue(poor,[{...other,beforeCashCp:3900}]),/funding/);
  d=issue(d,[other]);
  const second=()=>d.estates[rb].fleet.trips.river;
  const move=day=>boat(d,day,'sail',{hullId:other.hullId,jobId:'river',previous:second().previous,
    worked:other.crew,crewBasis:'On duty',returned:second().remaining===1});
  const release=step(d,rb,'estate_labor',462,'release',{workerId:'linn',previous:d.estates[rb].labor.pool.linn.previous,releaseBasis:'End'});
  assert.throws(()=>issue(d,[release]),/outstanding assignments/);
  d=overnight(d,462,[sail(d,462),move(462)]);
  assert.equal(d.estates[rb].fleet.usage[462].yard,16000);
  d=issue(d,[{type:'trade_delay',routeId:'east',days:2,disruptionId:'flood',accessBasis:'Eastern channel closed'}]);
  for(let day=463;day<=465;day++)d=overnight(d,day,[...(day===465?[sail(d,day)]:[]),move(day)]);
  assert.equal(trip(d).status,'underway');assert.equal(second().status,'returned');
  assert.equal(d.estates[rb].expenseCp,2400);assert.equal(d.estates[rb].incomeCp,0);
  d=issue(d,[boat(d,466,'accept',{hullId:other.hullId,jobId:'river',previous:second().previous,releaseBasis:'West cargo accepted'})]);
  assert.equal(d.estates[rb].incomeCp,3200);
  assert.equal(d.estates[rb].fleet.hulls['RB-BARGE-01'].location,'east');
  assert.equal(d.estates[rb].fleet.hulls['RB-BARGE-02'].location,rb);
});

test('new imported properties keep their own titles, workers, capacity, products and invoices for all six templates',()=>{
  for(const template of ['storage','inn','goods-producer','farm','landlord-security','ferry-taxi']){
    const name='New property',goods=['goods-producer','farm'].includes(template);
    let d=fixture(462);
    const open={type:'estate_site',action:'open',accountId:name,template,day:462,beforeCashCp:0,assetId:'fresh-asset',unit:'unit',
      capacity:4,emptyBooks:true,titleBasis:'Verified distinct deed',inspectionBasis:'Commissioned',locationId:'new-town',
      authority:{kind:'standing_delegation',evidence:'Signed authorization'},mandateRefs:[sourceRefs[0]],staffBasis:'Actual staff',
      staff:[{workerId:'ollie',role:'manager',dailyCp:100},{workerId:'may',role:template==='landlord-security'?'guard':'worker',dailyCp:60}]};
    assert.throws(()=>issue(d,[{...open,titleBasis:''}]),/title/);
    d=issue(d,[open]);
    assert.throws(()=>issue(d,[{...open,accountId:'Copied'}]),/title/);
    assert.equal(d.estates[name].cashCp,0);assert.equal(d.estates[name].district,undefined);
    d=issue(d,[plan(d,name,{lastDay:463})]);
    const book=()=>step(d,name,'estate_site',goods?463:462,'book',{assetId:open.assetId,orderId:'booking',units:3,
      customerId:'client',firstDay:463,lastDay:463,bookingBasis:'Signed terms',feeCp:400});
    if(goods){
      assert.throws(()=>issue(d,[{...book(),day:462}]),/on-hand/);
      const output=step(d,name,'estate_site',462,'produce',{assetId:open.assetId,units:4,lotId:'first',
        inputBasis:'Actual inputs used',inspectionBasis:'Release approved'});
      if(template==='farm')assert.throws(()=>overnight(d,462,[shift(d,name,462),output]),/harvest/);
      d=overnight(d,462,[shift(d,name,462),{...output,harvestBasis:'Crop actually gathered'}]);
    }
    d=issue(d,[book()]);
    assert.throws(()=>issue(d,[{...book(),orderId:'second',units:template==='ferry-taxi'?1:2}]));
    if(!goods)d=overnight(d,462,[shift(d,name,462)]);
    const order=(day,action,extra)=>step(d,name,'estate_order',day,action,{orderId:'booking',
      previous:d.estates[name].orders.booking.previous,...extra});
    const work=order(463,'perform',{slotId:'first',inspectionBasis:'Safe operation',capacityBasis:'Actual slot',routeBasis:'Clear route'});
    assert.throws(()=>overnight(d,463,[work]),/staff/);
    d=overnight(d,463,[shift(d,name,463),work]);
    assert.equal(d.estates[name].incomeCp,0);
    d=issue(d,[order(464,'accept',{releaseBasis:'On site acceptance'})]);
    assert.equal(d.estates[name].cashCp,0);assert.equal(d.estates[name].receivablesCp,400);
    assert.equal(d.estates[name].site.stock,goods?1:0);
    d=issue(d,[order(464,'collect',{amountCp:400,tenderId:'coins'})]);
    assert.equal(d.estates[name].cashCp,400);assert.equal(d.estates[name].expenseCp,320);
    assert.equal(d.estates[name].receivablesCp,0);
  }
});
