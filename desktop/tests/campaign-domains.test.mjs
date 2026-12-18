import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createCampaignDomains,projectCampaignDomains,applyDomainTransaction,reviewDueDomains,gpToCopper,copperToGp,assessPositiveProfitCp,accrueDailyRatesCp,parseCSV} from '../src/campaign-domains.mjs';

const ref = {path:'source.csv',gitBlob:'abc'};
test('companion views omit retired pools on restore without changing original sheets or spending active dice', () => {
  const old = state();
  old.companions.cirren.sheet.resources.martialPoints = {current:7,max:7};
  const dice = {id:'superiorityDice',current:3,max:4};
  const current = {cirren:{resources:[{id:'martialPoints',current:7,max:7},dice]}};
  const before = structuredClone({old,current});
  const fallback = projectCampaignDomains(old).companions[0];
  assert.deepEqual(fallback.resources,{spell:{current:1,max:2}});
  const actor = projectCampaignDomains(old,current).companions[0];
  assert.deepEqual(actor.resources,[dice]);
  actor.resources[0].current = 0;
  assert.deepEqual({old,current},before);
});
const baseOp = {basis:'Actual accepted action with source evidence',sourceRefs:[ref],authority:{kind:'dm_independent',evidence:'Standing local stewardship'}};
function state() {return {schemaVersion:1,revision:0,through:'D462T11:00',playerId:'v',receipts:{},sourceRefs:{'source.csv':ref},sourceRecords:{'source.csv':[{evidence:'actual source'}]},companions:{cirren:{id:'cirren',sheet:{name:'Cirren',controller:'dm',hp:{current:59,max:59},resources:{spell:{current:1,max:2}},secret:'never expose'}}},relationships:{},knowledge:{},disclosures:{},localFacts:{},schemes:{},marketReviews:{},markets:{lot:{id:'lot',name:'Rope',quantity:2,raw:{secret:'hidden buyer'},priceGp:'10'}},estates:{A:{id:'A',enabled:true,cashCp:10000,liabilitiesCp:500,receivablesCp:1000,incomeCp:0,expenseCp:0,obligations:{bill:{balanceCp:500}},receivables:{debt:{balanceCp:1000}}}}};}
function tx(operations, extra={}) {return {id:'turn-1',expectedRevision:0,at:'D462T11:00',acceptedEvent:{id:'event-1',accepted:true,at:'D462T11:00',evidence:'Actual local immutable original'},operations:operations.map(op=>({...baseOp,...op})),...extra};}
function scheme(next='D462T11:05'){return {scheme_id:'letter',actor_id:'cirren',next_check:next,last_review:'original/1',wake_on:'letter-arrival',last_verified_milestone:'In courier custody, no arrival'};}

test('money uses decimal HALF_UP and integer copper, including negative/sub-copper values',()=>{
 assert.equal(gpToCopper('1.005'),101);assert.equal(gpToCopper('-1.005'),-101);assert.equal(gpToCopper('.14'),14);assert.equal(copperToGp(-1),'-0.01');
 assert.equal(assessPositiveProfitCp(10005),1001);assert.equal(assessPositiveProfitCp(-1),0);assert.throws(()=>gpToCopper('NaN'));assert.throws(()=>copperToGp(.1));
 assert.equal(accrueDailyRatesCp([{type:'Payroll',unit:'day',rate_gp:'1.25',from_day:'1',through_day:'5'}],{openingDay:2,startDay:1,throughDay:7}),375);
});
test('CSV retains quoted commas and multiline accepted evidence',()=>assert.deepEqual(parseCSV('id,text\r\na,"hello,\nworld"\r\n'),[{id:'a',text:'hello,\nworld'}]));
test('payment clears a named bill without re-expensing, exact retry is idempotent',()=>{
 const initial=state(), action=tx([{type:'estate_post',accountId:'A',kind:'pay_liability',amountCp:200,beforeCashCp:10000,referenceId:'bill'}]);
 const next=applyDomainTransaction(initial,action);assert.equal(initial.estates.A.cashCp,10000);assert.equal(next.estates.A.cashCp,9800);assert.equal(next.estates.A.liabilitiesCp,300);assert.equal(next.estates.A.expenseCp,0);
 assert.deepEqual(applyDomainTransaction(next,action),next);assert.throws(()=>applyDomainTransaction(next,{...action,operations:[]}),/identity reused/);
 assert.throws(()=>applyDomainTransaction(next,{...action,id:'other',expectedRevision:1}),/event already applied/);
});
test('collection clears only actual receivable and never re-earns income',()=>{
 const next=applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind:'collect_receivable',amountCp:400,beforeCashCp:10000,referenceId:'debt'}]));
 assert.equal(next.estates.A.cashCp,10400);assert.equal(next.estates.A.receivablesCp,600);assert.equal(next.estates.A.incomeCp,0);
 assert.throws(()=>applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind:'collect_receivable',amountCp:1001,beforeCashCp:10000,referenceId:'debt'}])),/exceeds/);
});
test('advances are liabilities until actual service acceptance; payments cannot spend unknown funds',()=>{
 const next=applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind:'customer_advance',amountCp:500,beforeCashCp:10000,referenceId:'advance'},{type:'estate_post',accountId:'A',kind:'earn_advance',amountCp:300,beforeCashCp:10500,referenceId:'advance',prerequisiteRefs:[ref]}]));
 assert.equal(next.estates.A.cashCp,10500);assert.equal(next.estates.A.liabilitiesCp,700);assert.equal(next.estates.A.incomeCp,300);
 assert.throws(()=>applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind:'earn_receivable',amountCp:300,beforeCashCp:10000,referenceId:'new'}])),/prerequisite/);
});
test('independent actions cannot authorize V spending or a one-sided market purchase',()=>{
 assert.throws(()=>applyDomainTransaction(state(),tx([{type:'market_stock',lotId:'lot',before:2,delta:-1,kind:'player_purchase',titleBasis:'actual',custodyBasis:'actual'}])),/paired character/);
 assert.throws(()=>applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind:'pay_liability',amountCp:100,beforeCashCp:10000,referenceId:'bill',playerSpend:true}])),/player authority/);
});
test('private due review honors exact time and signals but never resolves by inspection',()=>{
 const s=state();s.schemes.letter=scheme();const before=structuredClone(s);
 assert.equal(reviewDueDomains(s,{through:'D462T11:04'}).length,0);assert.equal(reviewDueDomains(s,{through:'D462T11:05'}).length,1);
 assert.equal(reviewDueDomains(s,{through:'D462T11:00',signals:['letter-arrival']}).length,1);assert.deepEqual(s,before);
});
test('time advance rejects missing review and newly scheduled intermediate reviews',()=>{
 const s=state();s.schemes.letter=scheme();
 const extra={at:'D462T12:00',acceptedEvent:{id:'event-1',accepted:true,at:'D462T12:00',evidence:'actual hour'}};
 assert.throws(()=>applyDomainTransaction(s,tx([],extra)),/Outstanding/);
 const op={type:'scheme_review',schemeId:'letter',previous:'original/1',at:'D462T11:05',outcome:'blocked',nextCheck:'D462T11:30'};
 assert.throws(()=>applyDomainTransaction(s,tx([op],extra)),/Outstanding/);
 const next=applyDomainTransaction(s,tx([op,{...op,previous:'turn-1/1',at:'D462T11:30',nextCheck:'D462T12:30'}],extra));assert.equal(next.through,'D462T12:00');assert.equal(next.schemes.letter.last_review,'turn-1/2');
});
test('cannot pass a reachable V decision or invent an action from a blocked check',()=>{
 const s=state();s.schemes.letter=scheme();
 assert.throws(()=>applyDomainTransaction(s,tx([{type:'scheme_review',schemeId:'letter',previous:'original/1',at:'D462T11:05',outcome:'choice',nextCheck:'signal'}],{at:'D462T11:06',acceptedEvent:{id:'event-1',accepted:true,at:'D462T11:06',evidence:'actual'}})),/V decision/);
 assert.throws(()=>applyDomainTransaction(s,tx([{type:'scheme_review',schemeId:'letter',previous:'original/1',outcome:'acted',nextCheck:'signal'}],{at:'D462T11:05',acceptedEvent:{id:'event-1',accepted:true,at:'D462T11:05',evidence:'actual'}})),/action required/);
});
test('uncertain outcome requires actual face/modifier/DC arithmetic',()=>{
 const op={type:'market_stock',lotId:'lot',before:2,delta:-1,kind:'independent_sale',titleBasis:'seller owner',custodyBasis:'actual customer',uncertain:true};
 assert.throws(()=>applyDomainTransaction(state(),tx([op])),/RNG/);
 assert.throws(()=>applyDomainTransaction(state(),tx([{...op,rolls:[{id:'roll',source:'persisted',sides:20,face:8,modifier:2,total:11,dc:10}]}])),/mismatch/);
 assert.equal(applyDomainTransaction(state(),tx([{...op,rolls:[{id:'roll',source:'persisted',sides:20,face:8,modifier:2,total:10,dc:10}]}])).markets.lot.quantity,1);
});
test('knowledge delivery needs sender knowledge and actual contact; directed relations stay private',()=>{
 const s=state();
 assert.throws(()=>applyDomainTransaction(s,tx([{type:'knowledge',holder:'v',factId:'letter',statement:'Arrived',knowledgeBasis:'delivered',sender:'cirren',visibility:'player_known',deliveryRefs:[ref],disclosureRefs:[ref]}])),/Sender knowledge/);
 const next=applyDomainTransaction(s,tx([{type:'relationship',from:'cirren',to:'v',ownerPath:'relationships.csv',after:{trust:'demonstrated'}},{type:'knowledge',holder:'cirren',factId:'letter',statement:'Arrived',knowledgeBasis:'observation',visibility:'private'},{type:'knowledge',holder:'v',factId:'letter',statement:'Arrived',knowledgeBasis:'delivered',sender:'cirren',visibility:'player_known',deliveryRefs:[ref],disclosureRefs:[ref]}]));
 assert.equal(Object.keys(next.relationships).length,1);assert.equal(projectCampaignDomains(next).knownFacts.length,1);assert.equal(projectCampaignDomains(next).disclosedRecords.length,0);
 assert.throws(()=>applyDomainTransaction(s,tx([{type:'relationship',from:'v',to:'cirren',ownerPath:'relationships.csv',after:{trust:'assumed'}}])),/player authority/);
});
test('safe projection reveals neither motives nor hidden market/estate state',()=>{
 const s=state();s.schemes.letter=scheme();s.knowledge.secret={holder:'cirren',factId:'secret',statement:'secret plan',visibility:'private'};
 const output=JSON.stringify(projectCampaignDomains(s));assert(!output.includes('secret'));assert(!output.includes('Rope'));assert(!output.includes('10000'));assert(!output.includes('courier'));assert(output.includes('Cirren'));
 const next=applyDomainTransaction(s,tx([{type:'disclose',kind:'market',id:'lot',statement:'The seller offers two ropes at ten gold each.',disclosureRefs:[ref]}]));assert(projectCampaignDomains(next).disclosedRecords[0].statement.includes('two ropes'));
});
test('daily estate review cannot create income or skip unverified closes',()=>{
 const s=state();s.estates.A.review={previous:'coverage',nextCheck:'D463T00:00',closedThroughDay:461};
 const extra={at:'D463T00:00',acceptedEvent:{id:'event-1',accepted:true,at:'D463T00:00',evidence:'elapsed day'}};
 assert.throws(()=>applyDomainTransaction(s,tx([],extra)),/Outstanding/);
 const op={type:'estate_review',accountId:'A',previous:'coverage',outcome:'closed',action:'Verified actual journals and open obligations',closedThroughDay:462,nextCheck:'D464T00:00',prerequisiteRefs:[ref]};
 const n=applyDomainTransaction(s,tx([op],extra));assert.equal(n.estates.A.cashCp,10000);assert.equal(n.estates.A.review.closedThroughDay,462);
 assert.throws(()=>applyDomainTransaction(s,tx([{...op,closedThroughDay:463}],extra)),/next completed/);
});
test('actual pinned Valenthia baseline imports all domains without changing playable pause',()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url));const read=path=>readFileSync(root+path,'utf8');
 const head=JSON.parse(read('campaigns/valenthia/live/current.json')),before=structuredClone(head);
 const d=createCampaignDomains({source:{commit:'3935fb4e31c8550e1b51ce298a759783cd250770'},head,profile:JSON.parse(read('campaigns/valenthia/profile.json')),readText:read});
 assert.deepEqual(head,before);assert.equal(d.through,'D462T11:00');
 assert.equal(Object.keys(head.state.schemes).length,27);
 assert.equal(d.schemeCoverage.status,'verified',d.schemeCoverage.reason);
 assert.deepEqual(d.schemeCoverage.changed,['prep/dm-only/npcs/schemes.csv']);
 const owners=Object.keys(head.scheme_pins).flatMap(path=>parseCSV(read(path)).map(row=>({...row,owner_path:path})));
 assert.equal(owners.length,131);
 assert.deepEqual(d.schemes,Object.fromEntries(owners.map(row=>[row.scheme_id,row])));
 const timed=reviewDueDomains(d,{through:'D522T11:00'}).filter(r=>r.kind==='scheme');
 assert.equal(timed.length,16);
 assert.equal(owners.filter(row=>row.next_check==='closed').length,2);
 assert.deepEqual(timed.map(r=>[r.id,r.previous,r.due]).sort(),owners.filter(row=>row.next_check.startsWith('D')).map(r=>[r.scheme_id,r.last_review,r.next_check]).sort());
 assert.equal(Object.keys(d.markets).length,188);assert.equal(Object.keys(d.estates).length,7);assert(Object.values(d.estates).every(a=>a.enabled));assert.equal(d.estates.Blackthorn.cashCp,111336);assert.equal(reviewDueDomains(d).length,0);assert.equal(reviewDueDomains(d,{through:'D463T00:00'}).filter(r=>r.kind==='estate').length,7);
 assert.deepEqual(projectCampaignDomains(d).companions.map(c=>c.id),['cirren','fenar','mara']);
 assert(!JSON.stringify(projectCampaignDomains(d)).includes('association-voice'));
});

test('customer advance cannot reclassify or earn an unrelated payroll bill',()=>{
 for(const kind of ['customer_advance','earn_advance'])assert.throws(()=>applyDomainTransaction(state(),tx([{type:'estate_post',accountId:'A',kind,amountCp:100,beforeCashCp:10000,referenceId:'bill',prerequisiteRefs:[ref]}])),/classification/);
});
test('cross-estate transfer requires the exact imported mandate, not merely a source reference',()=>{
 const s=state();s.estates.B={...structuredClone(s.estates.A),id:'B',cashCp:0,liabilitiesCp:0,obligations:{}};
 const op={type:'estate_transfer',from:'A',to:'B',beforeFromCp:10000,beforeToCp:0,amountCp:100,mandateRefs:[ref],mandateId:'mandate'};
 assert.throws(()=>applyDomainTransaction(s,tx([op])),/No imported mandate/);s.transferMandates={mandate:{accounts:['A','B'],sourceRef:ref}};
 const n=applyDomainTransaction(s,tx([op]));assert.equal(n.estates.A.cashCp,9900);assert.equal(n.estates.B.cashCp,100);
});
