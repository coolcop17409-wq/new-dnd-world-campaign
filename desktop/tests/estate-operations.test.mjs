import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {progressiveTaxCp,closeEstate} from '../src/estate-operations.mjs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {parseCSV,createCampaignDomains} from '../src/campaign-domains.mjs';
import {routineAccrual,RATE_SOURCE,SHIFT_SOURCES} from '../src/estate-import.mjs';
import {executeSourceDomainTool} from '../src/source-domain-tools.mjs';
import {livingContext} from '../src/living-world.mjs';
import {planWorld} from '../src/world-planning.mjs';

const minute=c=>c.day*1440+c.minute;
const setup=t=>{
  const directory=mkdtempSync(join(tmpdir(),'sdnd-local-world-'));
  const store=new CampaignStore(directory),content=loadBundledContent();
  const worldRepository=new WorldRepository({cacheDir:join(directory,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const service=new GameService({store,content,model:'synthetic',conversationMode:'open',worldRepository});
  const id=service.createCampaign({name:'TEST fixtures',characterName:'Meri',starterId:'fighter',delegateDice:false}).id;
  t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true});});
  return {directory,store,service,content,id,worldRepository};
};
const npc=(locationId,id='keeper')=>({kind:'actor',id,name:'Fixture '+id,locationId,description:'An independent warehouse custodian.',visible:true,localFiction:true});
const start=(now,patch={})=>({kind:'undertaking',id:'council',actorId:'keeper',scope:'city',sector:'political',name:'Private council action',goal:'Fill the harbour office',constraint:'Requires a quorum',steps:2,effort:3,nextDue:now+5,...patch});
const step=(id,expectedNextDue,nextDue,action='attempt')=>({kind:'review',action,id,expectedNextDue,nextDue});
const wait=minutes=>({kind:'time',minutes,description:'Actual authorized wait.'});
const fixture=async t=>{
  const f=setup(t),{id,store,content,service}=f;
  const base=store.load(id),request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Synthetic fixture transaction',command:{kind:'chat',conversationVersion:1}});
  const ctx={id,request,base,state:structuredClone(base),content,openDM:true,modern:true,evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'synthetic/local-rates.md'}]}};
  // Isolate the queue from the two starter-adventure deadlines in this reducer test.
  ctx.state.world.schemes=[];
  const authority=[];
  service.authorizeDMOperation=async(_ctx,op)=>{authority.push(op);};
  const run=(event,refs=['synthetic/local-rates.md'],operationId=randomUUID())=>executeDMAdjudication(service,ctx,'record_fiction',{operationId,eventJson:JSON.stringify(event),sourceRefs:refs,basis:'Synthetic fixture with actual operating conditions.'});
  const place=base.scene.locationId||base.scene.id;
  await run(npc(place));
  return {...f,ctx,run,authority,now:minute(base.clock),place};
};

const open={id:'rates',action:'open',staff:[
  {actorId:'keeper',role:'manager',dailyCp:10},{actorId:'guard',role:'guard',dailyCp:10},{actorId:'crafter',role:'worker',dailyCp:30}],
  grades:[{id:'prime',material:'grain',perUnit:2,unit:'loaf'},{id:'rough',material:null,perUnit:0,unit:'piece'}],
  periodDays:2,payEveryDays:2,gates:['works']};
const cash=a=>a.currency.gp*100+a.currency.sp*10+a.currency.cp;
const bench=async (t,{terms=open,capacity=12}={})=>{
  const f=await fixture(t),{ctx,run,place,now}=f;
  const actor=id=>ctx.state.world.actors.find(a=>a.id===id);
  for(const id of ['keeper','supplier','customer','guard','crafter']){
    if(id!=='keeper')await run(npc(place,id));
    actor(id).currency={gp:10,cp:0,sp:0};
  }
  actor('supplier').inventory.push({id:'grain',quantity:20,name:'Wheat',kind:'goods'});
  const business={product:'Bread',unitCp:100,wagesCp:50,upkeepCp:10,taxBps:1000,outputPerDay:5,capacity,payees:{tax:'guard',upkeep:'supplier'}};
  await run(start(now,{sector:'estate',business,steps:20,effort:20,nextDue:now+1440}));
  const book=()=>ctx.state.world.living.owners.find(o=>o.id==='council').business;
  const ops=()=>book().operations;
  const settle=(...entries)=>run({kind:'settle',id:'council',expectedRevision:ops()?.revision||0,entries});
  const agreement=(fromId,toId,agreement)=>run({kind:'relationship',fromId,toId,public:true,disposition:'Established trade terms.',agreement});
  const trade=(fromId,toId,itemId,quantity,amountCp)=>agreement(fromId,toId,{kind:'trade',itemId,quantity,amountCp});
  const tender=amountCp=>agreement('customer','keeper',{kind:'exchange',amountCp});
  const fund=async()=>{
    await settle(terms,{action:'fund',id:'capital',beforeCp:1000,amountCp:500});
    await trade('supplier','keeper','grain',20,60);
    await settle({action:'buy',id:'grainlot',actorId:'supplier',itemId:'grain',material:'grain',quantity:20,amountCp:60});
  };
  const check=async()=>{
    await run({kind:'attempt',actorId:'keeper',description:'Completed an inspection.',outcome:'succeeded'});
    return ctx.state.world.events.at(-1).id;
  };
  const ready=async()=>{await fund();await settle({action:'commission',id:'inspect',gateId:'works',proofId:await check()});};
  const shift=async(action='attempt')=>{
    const start=minute(ctx.state.clock);
    await run(wait(1440));
    return run(step('council',start+1440,start+2880,action));
  };
  const deal=async(id='client')=>{
    await trade('customer','keeper','contract-'+id,3,300);
    await settle({action:'contract',id,actorId:'customer',gradeId:'prime',quantity:3,amountCp:300});
  };
  return {...f,actor,book,ops,settle,trade,tender,fund,ready,check,shift,deal};
};

test('local world review audits real posted estate books and flags discrepancies without repair',async t=>{
  const {book,ready,shift,ctx}=await bench(t);
  await ready();await shift();
  const snapshot=structuredClone(ctx.state);
  const checked=planWorld(ctx.state,null,{revision:0});
  assert.equal(checked.estates.books[0].balanced,true);
  assert.equal(checked.estates.books[0].operations.storage,5);
  assert.deepEqual(ctx.state,snapshot);
  book().cashCp++;
  const discrepancy=planWorld(ctx.state,null,{revision:0});
  assert.equal(discrepancy.estates.books[0].balanced,false);
  assert.ok(discrepancy.maintenance.problems.some(p=>p.id==='council'));
  assert.equal(book().cashCp,441);
});

test('stock, signed terms, receivable, COGS, earned advance, delivery and real payment reconcile across export',async t=>{
  const {book,ops,ready,shift,ctx,deal,tender,trade,settle,actor,store,id,directory,service}=await bench(t);
  await ready();
  const produced=(await shift()).period;
  assert.equal(produced.output,5);assert.equal(produced.inventoryAddedCp,60);
  assert.equal(produced.profitCp,-30);assert.equal(book().cashCp,440);
  assert.equal(ops().inputs[0].stock,10);
  await deal();
  assert.equal(ops().revenueCp,0);assert.equal(ops().grades[0].reserved,0);
  await tender(80);
  await settle({action:'advance',id:'deposit',orderId:'client',amountCp:80,beforeCp:1000},
    {action:'reserve',id:'set-aside',orderId:'client'});
  assert.equal(ops().revenueCp,0);
  assert.equal(ops().grades[0].reserved,3);assert.equal(book().cashCp,520);
  await settle({action:'ship',id:'barge',orderId:'client'});
  const order=()=>ops().orders[0];
  assert.equal(book().stock,2);assert.equal(order().costCp,36);
  assert.equal(order().receivableCp,0);assert.equal(ops().revenueCp,0);
  await assert.rejects(settle({action:'accept',id:'receipt',orderId:'client'}),/terms/);
  await trade('customer','keeper','accept-client',3,300);
  await settle({action:'accept',id:'receipt',orderId:'client'});
  assert.equal(order().receivableCp,220);assert.equal(ops().expenseCp,66);
  assert.equal(order().advanceCp,0);assert.equal(order().recognizedCostCp,36);
  assert.equal(actor('customer').inventory.at(-1).quantity,3);
  await tender(220);
  await settle({action:'collect',id:'final',orderId:'client',amountCp:220,beforeCp:920});
  assert.equal(ops().revenueCp,300);assert.equal(book().cashCp,740);
  assert.equal(cash(actor('customer')),700);
  await assert.rejects(settle({action:'collect',id:'twice',orderId:'client',amountCp:220,beforeCp:700}),/receivable/);
  await deal('repeat');assert.equal(ops().orders.at(-1).repeatOf,'client');
  const closed=(await shift()).period;
  assert.equal(closed.profitCp,204);assert.equal(closed.taxCp,20);
  assert.equal(closed.taxAccruedCp,0);
  assert.equal(book().payrollDueCp,100);
  await settle({action:'pay',billId:'pay:1:crafter',id:'paid',amountCp:30,beforeCp:1000});
  assert.equal(book().payrollDueCp,70);assert.equal(ops().expenseCp,96);
  await assert.rejects(settle({action:'pay',billId:'pay:1:crafter',id:'duplicate',amountCp:30,beforeCp:1030}),/obligation/);
  assert.equal(livingContext(ctx.state).accounts[0].profitCp,204);
  assert(!JSON.stringify(ctx.state.known).includes('receivableCp'));
  ctx.state.revision++;
  store.commit(id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'The shift is over.'});
  assert.equal(store.events(id).length,1);
  const file=join(directory,'closed.json');store.exportCampaign(id,file);
  const restored=store.importCampaign(file,{validateState:s=>service.validateImport(s)});
  assert.deepEqual(restored.state.world.living,ctx.state.world.living);
  assert.ok(!JSON.stringify(service.view(id)).includes('receivableCp'));
});

test('gates, material availability, grade choice, damage, repair, improvement and outreach need real evidence',async t=>{
  const {ops,shift,book,settle,check,trade}=await bench(t);
  await settle(open);
  assert.equal((await shift()).period.blocked,'Awaiting commissioning');
  await assert.rejects(settle({action:'commission',id:'gate',gateId:'works',proofId:'missing'}),/evidence/);
  await settle({action:'commission',id:'gate',gateId:'works',proofId:await check()});
  assert.equal((await shift()).period.output,0);
  await settle({action:'plan',id:'second-grade',gradeId:'rough'});
  assert.equal((await shift()).period.output,5);
  await settle({action:'damage',id:'broken',proofId:await check()});
  assert.equal((await shift()).period.blocked,'Repair required');
  const done=await check();await trade('supplier','keeper','bill-fix',1,20);
  await settle({action:'repair',id:'fix',actorId:'supplier',amountCp:20,proofId:done});
  assert.equal(ops().broken,false);
  await assert.rejects(settle({action:'lead',id:'fictitious',actorId:'customer',proofId:done}),/evidence/);
  await trade('supplier','keeper','bill-capital',1,100);
  const expense=ops().expenseCp;
  await settle({action:'improve',id:'capital',actorId:'supplier',amountCp:100,proofId:await check()},
    {action:'lead',id:'seek',actorId:'customer',proofId:await check()});
  assert.equal(ops().assetsCp,100);assert.equal(ops().expenseCp,expense);
  assert.equal(ops().leads.length,1);assert.equal(ops().orders.length,0);assert.equal(book().cashCp,0);
  assert.equal((await shift()).period.output,5);
  assert.equal((await shift()).period.output,2);assert.equal(book().stock,12);
  assert.equal((await shift()).period.output,0);assert.equal(ops().revenueCp,0);
});

test('a refused lot restores quantity and exact cost; refund clears liability once',async t=>{
  const {ready,shift,deal,settle,tender,trade,book,ops,actor}=await bench(t);
  await ready();await shift();await deal();await tender(60);
  await settle({action:'reserve',id:'s1',orderId:'client'},{action:'ship',id:'s2',orderId:'client'},
    {action:'advance',id:'s3',orderId:'client',amountCp:60,beforeCp:1000});
  await trade('customer','keeper','return-client',3,300);
  await settle({action:'return',id:'s4',orderId:'client'},
    {action:'refund',id:'s5',orderId:'client',amountCp:60,beforeCp:940});
  assert.equal(ops().orders[0].status,'cancelled');
  assert.equal(ops().grades[0].costCp,60);assert.equal(book().stock,5);assert.equal(book().cashCp,440);
  assert.equal(cash(actor('customer')),1000);assert.equal(ops().revenueCp,0);
});

test('owner mandate, refusal, stale revision and no partial cash movements on batch failure',async t=>{
  const {ready,shift,settle,ctx,run,trade,tender,service,actor,authority,ops,book}=await bench(t);
  await ready();await shift();
  const hero=ctx.state.character.id;
  await trade('keeper',hero,'deed-council',1,100);
  await run({kind:'deed',id:'council',beforeCp:cash(ctx.state.character),priceCp:100,sellerBeforeCp:500});
  assert.equal(book().ownerId,hero);
  await shift();
  const pay=(id)=>({action:'pay',billId:'pay:1:crafter',id,amountCp:30,beforeCp:1000});
  const mandate={action:'mandate',id:'permit',untilDay:ctx.state.clock.day+5,payLimitCp:30,saleLimit:1};
  const prior=service.authorizeDMOperation;
  service.authorizeDMOperation=async()=>{throw Error('Denied');};
  await assert.rejects(settle(mandate),/Denied/);assert.equal(ops().mandate,undefined);
  await assert.rejects(settle(pay('rejected')),/Denied/);assert.equal(cash(actor('crafter')),1000);
  service.authorizeDMOperation=prior;
  await settle(mandate);
  await assert.rejects(settle(pay('first'),pay('second')),/obligation/);
  assert.equal(ops().mandate.payLimitCp,30);assert.equal(cash(actor('crafter')),1000);
  const count=authority.length;
  await settle(pay('first'));assert.equal(ops().mandate.payLimitCp,0);
  await trade('keeper','customer','council-prime',1,100);await tender(100);
  await settle({action:'sale',id:'independent',actorId:'customer',gradeId:'prime',quantity:1,amountCp:100,beforeCp:1000});
  assert.equal(ops().mandate.saleLimit,0);assert.equal(authority.length,count);
  assert.equal(cash(actor('customer')),900);assert.equal(book().stock,9);
  await assert.rejects(run({kind:'settle',id:'council',expectedRevision:1,entries:[pay('bad')]}),/revision/);
  await assert.rejects(settle(pay('first')),/unique/);
  await assert.rejects(run({kind:'sale',id:'council',buyerId:hero,beforeStock:9,beforeCp:cash(ctx.state.character),quantity:1}),/detailed/);
});

test('fixed point marginal brackets apply to incremental portions and round once',()=>{
  const bands=[{aboveCp:0,bps:0},{aboveCp:5000,bps:500},{aboveCp:15000,bps:1000}];
  assert.equal(progressiveTaxCp(5000,bands),0);
  assert.equal(progressiveTaxCp(15005,bands),501);
  assert.equal(progressiveTaxCp(-30,bands),0);
  assert.throws(()=>progressiveTaxCp(100,[{aboveCp:10,bps:5}]));
});

test('no standing market sale from elapsed time or a lead, offscreen cash terms consumed exactly once',async t=>{
  const {ready,ctx,settle,shift,book,actor,ops}=await bench(t);
  await ready();
  ctx.state.scene.locationId='elsewhere'; // isolated non-player transaction
  const review=await shift();
  assert.equal(ops().revenueCp,0);
  const terms={gradeId:'prime',quantity:1,amountCp:130};
  await settle({action:'lead',id:'outside',actorId:'customer',proofId:review.eventId,cashTerms:terms});
  assert.equal(ops().revenueCp,0);assert.equal(book().stock,5);
  const sale={action:'sale',id:'sale',actorId:'customer',leadId:'outside',...terms,beforeCp:1000};
  await assert.rejects(settle({...sale,amountCp:100}),/terms/);
  await settle(sale);
  assert.equal(book().stock,4);assert.equal(cash(actor('customer')),870);
  await assert.rejects(settle({...sale,id:'again',beforeCp:870}),/terms/);
  assert.equal(ops().revenueCp,130);
  assert.equal(ctx.state.scene.locationId,'elsewhere');
});

test('no failed inspection, unverifiable source or unearned salary can satisfy a gate',async t=>{
  const {run,settle,ctx,ops}=await bench(t);
  await assert.rejects(run({kind:'settle',id:'council',expectedRevision:0,entries:[open]},['invented']),/source/);
  await settle(open);
  await run({kind:'attempt',actorId:'keeper',description:'The gate is not ready.',outcome:'failed'});
  await assert.rejects(settle({id:'try',action:'commission',gateId:'works',proofId:ctx.state.world.events.at(-1).id}),/evidence/);
  assert.equal(ops().gates[0].proofId,null);
  await assert.rejects(settle({action:'pay',id:'bad',billId:'pay:1:crafter',beforeCp:1000,amountCp:1}),/obligation/);
  assert.equal(ops().bills.length,0);
});

// Values cross-checked against automation/routine_accruals.py generate() on
// a hypothetical seven-day interval. The production campaign is never opened.
const rates=readFileSync(new URL('../../data/estate/blackthorn-rates.csv',import.meta.url),'utf8');
test('actual source precision and date ranges reproduce weekly accrual with cumulative rounding',()=>{
  const rows=parseCSV(rates);
  const expected=[179,179,178,179,178,179,178];
  for(const [i,upkeepCp] of expected.entries()){
    assert.deepEqual(routineAccrual(rows,462+i),{managementCp:700,productionCp:760,upkeepCp});
  }
  const alternate=structuredClone(rows);alternate[0].through_day='461';
  assert.equal(routineAccrual(alternate,462).managementCp,200);
  assert.throws(()=>routineAccrual([...rows,rows[0]],462),/identity/);
});

test('imported register posting is host-calculated, gated on actual full-day closure and private',()=>{
  const ref={path:RATE_SOURCE,gitBlob:'fixture-pin'};
  const account={id:'Blackthorn',enabled:true,cashCp:9000,expenseCp:0,incomeCp:0,liabilitiesCp:0,receivablesCp:0,
    obligations:{},receivables:{},review:{closedThroughDay:461,previous:'covered',nextCheck:'D463T00:00'}};
  const domains={schemaVersion:1,revision:0,through:'D462T11:00',playerId:'local-fixture',receipts:{},
    sourceRefs:{[RATE_SOURCE]:ref},sourceRecords:{[RATE_SOURCE]:rates},companions:{},relationships:{},knowledge:{},
    disclosures:{},localFacts:{},markets:{},marketReviews:{},estates:{Blackthorn:account},schemes:{}};
  const ctx={state:{campaignDomains:domains,clock:{day:463,minute:0}},request:{requestId:'test'},evidence:{operations:[],outcomes:[],rolls:[]}};
  const inspect=()=>executeSourceDomainTool({},ctx,'inspect_source_domains',{kind:'estate',id:'Blackthorn'});
  const step={type:'estate_review',accountId:'Blackthorn',previous:'covered',outcome:'closed',closedThroughDay:462,
    action:'Synthetic earned shift',basis:'Fixture rates',sourceRefs:[ref],prerequisiteRefs:[ref],
    routine:'from-register',nextCheck:'D464T00:00',authority:{kind:'rules_consequence',evidence:'Synthetic day'}};
  const apply=(patch={},extra=[])=>executeSourceDomainTool({},ctx,'apply_source_domains',{operationId:'closure-'+ctx.state.campaignDomains.revision,
    basis:'Synthetic example',operationsJson:JSON.stringify([{...step,...patch},...extra]),signalsJson:'[]'});
  assert.equal(inspect().ratePreview.upkeepCp,179);assert.equal(inspect().privateToDM,true);
  assert.throws(()=>apply({routineCp:{productionCp:2}}),/app computes/);
  assert.throws(()=>apply({sourceRefs:[{...ref,gitBlob:'different'}]}),/pinned/);
  assert.throws(()=>apply({closedThroughDay:463}),/completed/);
  assert.throws(()=>apply({},[{...step,routine:undefined,type:'estate_post',kind:'incur_expense',amountCp:179,beforeCashCp:9000,referenceId:'BT-UPKEEP'}]),/Reconcile/);
  assert.equal(ctx.state.campaignDomains.revision,0);
  assert.equal(apply().privateToDM,true);
  const actual=inspect().record;
  assert.equal(actual.liabilitiesCp,1639);assert.equal(actual.expenseCp,879);
  assert.equal(actual.obligations['BT-PAYROLL-PRODUCTION'].balanceCp,760);
  assert.equal(actual.cashCp,9000);assert.equal(actual.incomeCp,0);
  assert.throws(()=>apply(),/stale/);
  assert.equal(inspect().ratePreview.day,463);
  assert.equal(inspect().record.liabilitiesCp,1639);
});

test('six-grade imported bridge matches the pinned production ledger, separate sub-copper payable and maintenance day',()=>{
  const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const sourceReference=path=>({path,gitBlob:'fixture'});
  const head={checkpoint:'isolated',revision:0,state:{actors:{},clock:{day:462,minute:660}}};
  const d=createCampaignDomains({source:{commit:'fixture'},head,profile:{player_id:'fixture'},readText:read,sourceReference});
  const a=d.estates.Blackthorn;
  // Only this test book has due dates; no writer or live campaign is involved.
  // This fixture exercises production in isolation from signed customer work.
  a.orders={};
  d.estates={Blackthorn:a};d.marketReviews={};
  const paths=[RATE_SOURCE,...SHIFT_SOURCES];
  d.sourceRecords=Object.fromEntries(paths.map(path=>[path,read(path)]));
  const ctx={state:{campaignDomains:d,clock:{day:463,minute:0}},request:{requestId:'test-shift'},evidence:{operations:[],outcomes:[],rolls:[]}};
  const account=()=>ctx.state.campaignDomains.estates.Blackthorn;
  const apply=(day,repeatShiftDay=day-7)=>{
    ctx.state.clock.day=day+1;
    const op={type:'estate_review',accountId:'Blackthorn',previous:account().review.previous,outcome:'closed',closedThroughDay:day,
      action:'Synthetic verified matching roster and capacity',basis:'Fixture only',sourceRefs:paths.map(sourceReference),
      prerequisiteRefs:[{...sourceReference(SHIFT_SOURCES[3]),eventId:'D462-ROSTER-'+repeatShiftDay}],
      routine:'from-register',repeatShiftDay,nextCheck:'D'+(day+2)+'T00:00',authority:{kind:'rules_consequence',evidence:'Fixture'}};
    return executeSourceDomainTool({},ctx,'apply_source_domains',{operationId:'shift-'+day,
      basis:'Synthetic example only',operationsJson:JSON.stringify([op]),signalsJson:'[]'});
  };
  assert.throws(()=>apply(462,461),/equivalent/);
  assert.equal(account().production,undefined);
  apply(462);
  const first=account();
  assert.equal(first.cashCp,a.cashCp);assert.equal(first.incomeCp,0);
  assert.equal(first.expenseCp,879);
  assert.equal(first.production.supplierTicks,179360);
  assert.equal(first.obligations['BT-NONLABOR'].balanceCp,1794);
  assert.equal(first.routine[462].stockCostTicks,165800);
  assert.equal(first.production.grades['BT-STOCK-ROUGH-STONE'].quantityTicks,4560);
  assert.equal(first.production.grades['BT-STOCK-ROUGH-STONE'].costTicks,19800);
  assert.equal(Object.keys(first.production.grades).length,6);
  for(let day=463;day<=468;day++)apply(day);
  assert.equal(account().routine[467].allocation,'maintenance');
  assert.equal(account().expenseCp,4900+1250+760);
  assert.equal(account().production.supplierTicks,89680*7);
  assert.equal(account().cashCp,a.cashCp);assert.equal(account().incomeCp,0);
  assert.equal(account().review.closedThroughDay,468);
});

test('a hire needs agreed pay, cannot be duplicated and starts prospectively',async t=>{
  const {ready,shift,trade,book,settle,ops}=await bench(t);
  await ready();await shift();
  const hire={id:'new-hand',action:'hire',actorId:'customer',role:'worker',dailyCp:22};
  await assert.rejects(settle(hire),/terms/);
  await trade('customer','keeper','hire-new-hand',1,22);
  await settle(hire);
  assert.equal(book().payrollDueCp,50);
  assert.equal(ops().staff.at(-1).fromDay,2);
  await assert.rejects(settle({...hire,id:'extra'}),/distinct/);
  await shift();assert.equal(book().payrollDueCp,122);
});

test('two six-day weeks reconcile goods, delayed cash, expenses, loss, tax, retry and restart',async t=>{
  const terms={...open,periodDays:7,payEveryDays:7,workDays:[1,2,3,4,5,6],payOnRestDays:false};
  const {ctx,book,ops,ready,shift,deal,tender,trade,settle,actor,store,service,id,content,directory,worldRepository}=
    await bench(t,{terms,capacity:60});
  await ready();
  assert.equal(book().cashCp,500-60); // capital less actual grain purchase
  const days=[];
  for(let n=1;n<=2;n++)days.push((await shift()).period);
  await deal('client');
  await settle({action:'reserve',id:'client-stock',orderId:'client'},{action:'ship',id:'outbound',orderId:'client'});
  await trade('customer','keeper','accept-client',3,300);
  await settle({action:'accept',id:'receipt',orderId:'client'});
  assert.equal(ops().orders[0].receivableCp,300);
  assert.equal(book().cashCp,440);
  await deal('unaccepted');
  await settle({action:'reserve',id:'unaccepted-stock',orderId:'unaccepted'},{action:'ship',id:'in-transit',orderId:'unaccepted'});
  await deal('held');
  await settle({action:'reserve',id:'reserved',orderId:'held'},{action:'plan',id:'grade',gradeId:'rough'});
  for(let n=3;n<=7;n++)days.push((await shift()).period);
  assert.deepEqual(days.map(d=>d.output),[5,5,5,5,5,5,0]);
  assert.equal(days[6].scheduledWorkDays,0);
  assert.deepEqual([days[6].profitCp,days[6].taxCp,book().payrollDueCp,book().upkeepDueCp],[74,7,300,70]);
  assert.equal(ops().orders[1].status,'shipped');
  assert.equal(ops().orders[1].receivableCp,0);
  await assert.rejects(settle({action:'collect',id:'invalid',orderId:'unaccepted',amountCp:300,beforeCp:1000}),/receivable/);
  assert.equal(ops().revenueCp,300);
  await shift('hold'); // A second period starts before the first order pays.
  await tender(300);
  await settle({action:'collect',id:'late',orderId:'client',amountCp:300,beforeCp:1000});
  assert.equal(cash(actor('customer')),700);
  const payments=ops().bills.filter(r=>r.dueDay<=7).map(r=>structuredClone(r));
  for(const bill of payments)await settle({action:'pay',id:'settled-'+bill.id,billId:bill.id,
    amountCp:bill.dueCp,beforeCp:cash(actor(bill.creditorId))});
  for(let n=9;n<=14;n++)await shift('hold');
  function verify(saved){
    const {owners,ledger}=saved.world.living,b=owners[0].business,o=b.operations;
    const periods=ledger.filter(row=>row.period).map(row=>row.period);
    const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
    const units=sum(periods,'output'),reserved=sum(o.grades,'reserved'),free=b.stock-reserved;
    const transit=sum(o.orders.filter(r=>r.status==='shipped'),'quantity');
    const sold=sum(o.orders.filter(r=>r.status==='paid'),'quantity');
    assert.deepEqual([units,reserved,free,transit,sold],[30,3,21,3,3]);
    assert.equal(units,reserved+free+transit+sold);
    const wages=sum(periods,'payrollCp'),costs=sum(periods,'upkeepCp'),paid=sum(payments,'dueCp');
    assert.deepEqual([wages,costs,o.assessedCp,paid],[600,140,7,377]);
    assert.deepEqual([o.lossCarryCp,o.revenueCp,o.expenseCp],[-370,300,596]);
    assert.equal(b.cashCp,500-60+300-paid);
    assert.equal(b.payrollDueCp+b.upkeepDueCp+b.taxDueCp,wages+costs+o.assessedCp-paid);
    assert.equal(b.cashCp+sum(o.grades,'costCp')+sum(o.orders,'costCp')-sum(o.bills,'dueCp'),
      o.capitalCp+o.revenueCp-o.expenseCp-o.assessedCp);
    assert.equal(saved.world.actors.find(a=>a.id==='customer').inventory.at(-1).quantity,3);
    assert.equal(periods.length,14);
  }
  verify(ctx.state);
  const requestId=ctx.request.requestId;
  ctx.state.revision++;
  store.commit(id,{requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'The second period has closed.'});
  await service.retry({campaignId:id,requestId});
  verify(store.load(id));
  store.close();
  const restarted=new CampaignStore(directory);
  try{
    const game=new GameService({store:restarted,content,model:'synthetic',conversationMode:'open',worldRepository});
    await game.retry({campaignId:id,requestId});
    verify(restarted.load(id));
    assert.equal(restarted.events(id).length,1);
    assert.deepEqual(restarted.load(id).world.living,ctx.state.world.living);
  }finally{restarted.close();}
});

test('a missed appointment stays private while away and the next visit needs a current exact quote',async t=>{
  const {ready,shift,ctx,run,settle,ops,trade,actor}=await bench(t);
  await ready();const first=await shift(),due=first.nextDue;
  await settle({id:'regular',action:'lead',actorId:'customer',proofId:first.eventId,nextContact:due});
  const place=ctx.state.scene.locationId||ctx.state.scene.id;
  ctx.state.scene.locationId='away';
  actor('customer').absent=true;
  await run(wait(1440));
  await assert.rejects(run(step('council',due,due+1440)),/outcome/);
  const reply={leadId:'regular',basis:'Customer travelling',nextContact:due+1440,outcome:'retry'};
  const quote={...reply,basis:'Offer made',outcome:'quote',quantity:2,amountCp:230,gradeId:'prime'};
  await assert.rejects(run({...step('council',due,due+1440),followUps:[quote]}),/available buyer/);
  await run({...step('council',due,due+1440),followUps:[reply]});
  assert.equal(ops().leads[0].status,'retry');
  actor('customer').absent=false;
  await run(wait(1440));
  await run({...step('council',due+1440,due+2880),followUps:[{...quote,nextContact:due+2880}]});
  assert.equal(ops().leads[0].status,'quoted');assert.equal(ops().revenueCp,0);
  assert.ok(!JSON.stringify(ctx.state.known).includes('Offer made'));
  ctx.state.scene.locationId=place;
  const book={action:'contract',id:'agreed',actorId:'customer',leadId:'regular',gradeId:'prime',quantity:2,amountCp:230};
  await trade('customer','keeper','contract-agreed',2,230);
  await assert.rejects(settle({...book,amountCp:220}),/quote/);
  ctx.state.world.localAgreements['customer:trade'].cancelled=true;
  await assert.rejects(settle(book),/agreed/);
  await trade('customer','keeper','contract-agreed',2,230);
  await settle(book);
  assert.equal(ops().leads[0].status,'booked');assert.equal(ops().revenueCp,0);
  await assert.rejects(settle({...book,id:'again'}),/quote/);
});

test('sixty six-day cycles match four quarters and 360 individual closes without changing seven-day payroll',async t=>{
  const {ready,ctx}=await bench(t,{terms:{...open,cycleDays:6,workDays:[1,2,3,4,5],payOnRestDays:false,payEveryDays:6,periodDays:90}});
  await ready();
  const initial=ctx.state.world.living.owners.find(r=>r.id==='council');
  const simulate=(step,cycle=6)=>{
    const owner=structuredClone(initial),b=owner.business,o=b.operations;
    o.cycleDays=cycle;o.payEveryDays=cycle;
    let scheduled=0;
    for(let day=0;day<360;day+=step)
      scheduled+=closeEstate(owner,ctx.state,b.throughMinute+step*1440,true,assert.ok).scheduledWorkDays;
    const {revision,...accounts}=o;
    return {scheduled,accounts,wages:b.payrollDueCp,upkeep:b.upkeepDueCp};
  };
  const weekly=simulate(6);
  assert.equal(weekly.scheduled,300);
  assert.equal(weekly.wages,15000);assert.equal(weekly.upkeep,3600);
  assert.deepEqual(weekly,simulate(90));
  assert.deepEqual(weekly,simulate(1));
  assert.equal(simulate(1,7).scheduled,258);
  assert.equal(simulate(90,7).accounts.bills.find(r=>r.type==='payroll').dueDay,7);
});

test('reusable business templates require commissioning, crop windows and staff for actual output',async t=>{
  for(const template of ['goods-producer','farm']){
    const terms={...open,template,assetId:'bakery',...(template==='farm'?{harvestDays:[2]}:{})};
    const f=await bench(t,{terms});await f.ready();
    assert.equal((await f.shift()).period.output,template==='farm'?0:5);
    assert.equal((await f.shift()).period.output,5);
    assert.equal(f.book().stock,template==='farm'?5:10);
    assert.equal(f.ops().revenueCp,0);
  }
});

test('service templates reserve actual capacity, earn only at acceptance, never deliver goods and reconcile cash',async t=>{
  for(const template of ['inn','storage','landlord-security','ferry-taxi']){
    const terms={...open,template,assetId:'site',grades:[{id:'room',material:null,perUnit:0,unit:'occupied unit'}]};
    const f=await bench(t,{terms}),{settle,trade,book,ops,actor,check,shift,tender}=f;
    await settle(terms,{action:'commission',id:'inspect',gateId:'works',proofId:await check()});
    const booking={action:'contract',id:'stay',actorId:'customer',gradeId:'room',quantity:3,amountCp:300,
      firstDay:1,lastDay:2,serviceBasis:'Confirmed staffed use'};
    await trade('customer','keeper','contract-stay',3,300);
    await settle(booking);
    const quantity=template==='ferry-taxi'?1:3;
    await trade('customer','keeper','contract-conflict',quantity,300);
    await assert.rejects(settle({...booking,id:'conflict',quantity}),/already committed/);
    const before=structuredClone(actor('customer').inventory);
    assert.equal((await shift()).period.serviceUnits,3);
    assert.equal(ops().orders[0].status,'confirmed');
    await shift();
    assert.equal(ops().orders[0].status,'performed');assert.equal(ops().revenueCp,0);assert.equal(book().stock,0);
    await trade('customer','keeper','accept-stay',3,300);
    await settle({action:'accept',orderId:'stay',id:'received'});
    assert.equal(ops().revenueCp,300);assert.equal(book().cashCp,0);
    assert.deepEqual(actor('customer').inventory,before);
    await tender(300);
    await settle({action:'collect',orderId:'stay',id:'paid',amountCp:300,beforeCp:1000});
    assert.equal(book().cashCp,300);assert.equal(ops().orders[0].status,'paid');
  }
});

test('an interrupted inn booking keeps its advance refundable and cannot earn the full stay',async t=>{
  const terms={...open,template:'inn',assetId:'inn',grades:[{id:'room',material:null,perUnit:0,unit:'room'}]};
  const {settle,trade,ops,check,shift,tender,book}=await bench(t,{terms});
  await settle(terms,{action:'commission',id:'inspect',gateId:'works',proofId:await check()});
  await trade('customer','keeper','contract-stay',2,200);
  await settle({action:'contract',id:'stay',actorId:'customer',gradeId:'room',quantity:2,amountCp:200,
    firstDay:1,lastDay:2,serviceBasis:'Two rooms and nights'});
  await tender(100);await settle({action:'advance',orderId:'stay',id:'deposit',amountCp:100,beforeCp:1000});
  await shift();await settle({action:'damage',id:'closed',proofId:await check()});
  await shift();
  assert.equal(ops().orders[0].status,'interrupted');
  await assert.rejects(settle({action:'accept',orderId:'stay',id:'early'}),/completed work/);
  await trade('customer','keeper','return-stay',2,200);
  await settle({action:'return',orderId:'stay',id:'release'},{action:'refund',orderId:'stay',id:'refund',amountCp:100,beforeCp:900});
  assert.equal(ops().orders[0].status,'cancelled');assert.equal(book().cashCp,0);assert.equal(ops().revenueCp,0);
});
