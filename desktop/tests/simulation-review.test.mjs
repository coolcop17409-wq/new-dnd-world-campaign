import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {prepareSourceImport,previewSourceImport,projectImportedPlans,gitObjectHash} from '../src/campaign-import.mjs';
import {applyDomainTransaction,reviewDueDomains,reconcileSchemes} from '../src/campaign-domains.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {executeSourceDomainTool} from '../src/source-domain-tools.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';

const pathA='data/npcs/schemes.csv',pathB='prep/dm-only/npcs/schemes.csv';
const header='scheme_id,actor_id,last_review,wake_on,next_check,in_game_trigger\n';
const table=header+'letter,mara,original,sealed,signal,Private seal\n';
const stock='trackers/csv/magic-shops/stock.csv',dealers='trackers/csv/magic-shops/dealers.csv';
const dealer=JSON.stringify(['Fixture place','Fixture companion']);
const archive=(edit=()=>{})=>sourceFixture({configure:args=>{
  const {profile,head,state,files}=args;
  profile.scheme_paths=[pathA,pathB];
  files[pathA]=table;
  files[pathB]=header+'visit,mara,scheduled,arrival,D5T11:05,Private appointment\n';
  head.scheme_pins={[pathA]:gitObjectHash(Buffer.from(table)),[pathB]:gitObjectHash(Buffer.from(header))};
  state.schemes.letter={scheme_id:'letter',owner_path:pathA,actor_id:'mara',last_review:'original',
    wake_on:'sealed',next_check:'signal',in_game_trigger:'Private seal'};
  edit(args);
}});

test('new timed owner is enrolled at the exact deadline without changing the packet or public view',()=>{
  const a=archive(),before=structuredClone(a),preview=previewSourceImport(a);
  const state=prepareSourceImport(a);
  assert.deepEqual(a,before);
  assert.equal(preview.continuity.find(r=>r.domain==='Next triggers').status,'verified');
  assert.ok(preview.warnings.some(r=>r.code==='SCHEME_REFRESH'));
  assert.doesNotMatch(JSON.stringify(preview),/Private appointment|Private seal/);
  assert.deepEqual(Object.keys(state.liveState.schemes),['letter']);
  const d=state.campaignDomains;
  assert.deepEqual(reviewDueDomains(d,{through:'D5T11:04'}),[]);
  assert.deepEqual(reviewDueDomains(d,{through:'D5T11:05'}).map(r=>[r.id,r.previous]),[['visit','scheduled']]);
  assert.equal(state.revision,0);
});

for(const [problem,edit] of [
  ['missing table',({files})=>delete files[pathB]],
  ['duplicate identity',({files})=>files[pathB]=table],
  ['removed owner',({files})=>files[pathA]=header],
  ['unverified pin',({head})=>delete head.scheme_pins[pathA]],
  ['conflicting closure',({state})=>state.schemes.letter.next_check='closed']
]) test(problem+' cannot yield verified triggers',()=>{
  const a=archive(edit),preview=previewSourceImport(a);
  assert.equal(preview.continuity.find(r=>r.domain==='Next triggers').status,'partial');
  assert.ok(preview.warnings.some(r=>r.code==='SCHEME_COVERAGE'));
  const state=prepareSourceImport(a);
  assert.equal(state.campaignDomains.schemes.letter.next_check,state.liveState.schemes.letter.next_check);
  assert.throws(()=>GameService.prototype.elapse(state,1,{}),/incomplete plan/);
});

test('reconciliation resumes after the owner’s last accepted receipt, preserves a closure and rejects a fork',()=>{
  const checks=[{scheme:'letter',previous:'original',next_check:'signal',outcome:'blocked'},
    {scheme:'letter',previous:'review/1',next_check:'closed',outcome:'ended',basis:'Delivered.'}];
  const prior={scheme_id:'letter',actor_id:'mara',last_review:'review/2',next_check:'closed',wake_on:'sealed',last_verified_milestone:'Delivered.'};
  const head={scheme_pins:{[pathA]:'a'.repeat(40)},turns:[{request_id:'review',npc_review:{checks}}],state:{schemes:{letter:prior}}};
  const owners=table.replace('original','review/1');
  const rebuild=()=>reconcileSchemes({head,profile:{scheme_paths:[pathA]},readText:()=>owners});
  assert.equal(rebuild().coverage.status,'verified');
  assert.deepEqual(rebuild().schemes.letter,{...prior,owner_path:pathA,in_game_trigger:'Private seal'});
  checks[1].previous='fork';
  assert.equal(rebuild().coverage.status,'partial');
  assert.deepEqual(rebuild().schemes.letter,prior);
});

function book(d,ops,at=d.through,signals=[],id='review-'+d.revision) {
  return applyDomainTransaction(d,{id,at,signals,expectedRevision:d.revision,
    acceptedEvent:{id,at,accepted:true,evidence:'Synthetic accepted interval.'},
    operations:ops.map(op=>({basis:'Witnessed review.',sourceRefs:['fixture'],authority:{kind:'rules_consequence',evidence:'Test'},...op}))});
}
const empty=()=>prepareSourceImport(sourceFixture()).campaignDomains;
const estate=(day=3)=>({review:{previous:'prior',closedThroughDay:day,nextCheck:'D'+(day+2)+'T00:00'}});
const close=(day,previous='prior',at)=>({type:'estate_review',accountId:'A',previous,outcome:'closed',action:'Verified journal.',
  closedThroughDay:day,prerequisiteRefs:['journal'],nextCheck:'D100T00:00',...(at?{at}:{})});

test('a distant review date cannot conceal elapsed operating days, including in an older save',()=>{
  const d=empty();d.through='D12T00:00';d.estates.A=estate();
  assert.throws(()=>book(d,[close(4)]),/Outstanding/);
  d.estates.A.review.nextCheck='D100T00:00';
  assert.equal(reviewDueDomains(d)[0].due,'D5T00:00');
  const all=Array.from({length:8},(_,i)=>close(4+i,i?'review-0/'+i:'prior'));
  const updated=book(d,all);
  assert.equal(updated.estates.A.review.closedThroughDay,11);
  assert.equal(updated.estates.A.review.nextCheck,'D13T00:00');
});

test('a three-week batch and sequential midnight closes cover the same days without creating money',()=>{
  const d=empty();d.through='D5T11:00';d.estates.A=estate(4);d.estates.A.cashCp=900;
  let daily=d;
  const batch=[];
  for(let i=0;i<21;i++){
    const at='D'+(i+6)+'T00:00';
    batch.push(close(i+5,i?'batch/'+i:'prior',at));
    daily=book(daily,[close(i+5,daily.estates.A.review.previous)],at);
  }
  const once=book(d,batch,daily.through,[],'batch');
  for(const row of [daily,once]){
    assert.equal(row.estates.A.review.closedThroughDay,25);
    assert.equal(row.estates.A.cashCp,900);
    assert.deepEqual(reviewDueDomains(row),[]);
    assert.equal(reviewDueDomains(row,{through:'D27T00:00'})[0].due,'D27T00:00');
  }
});

test('travel, waits and transactions cannot jump an earlier market or estate review',()=>{
  const state=prepareSourceImport(sourceFixture());
  const d=state.campaignDomains;
  d.estates.A=estate(4);
  d.marketReviews.shop={id:'shop',nextDay:6,previous:'prior',raw:{}};
  const wait=minutes=>GameService.prototype.elapse(state,minutes,{modern:true});
  assert.throws(()=>wait(781),/780 minutes/);
  assert.throws(()=>book(d,[close(5)],'D6T00:01'),/Outstanding/);
  wait(780);
  assert.deepEqual(reviewDueDomains(d,{through:'D6T00:00'}).map(r=>r.kind),['estate','market']);
  assert.throws(()=>wait(1),/0 minutes/);
});

function fixture(){
  const state=prepareSourceImport(sourceFixture({configure:({files,state})=>{
    state.actors.v.purse_cp=125;state.actors.mara.purse_cp=0;
    files[stock]='Settlement,Dealer,Lot,Units on hand,GP per unit,Status\nFixture place,Fixture companion,Paper,3,0.01,For sale\n';
    files[dealers]='Settlement,Dealer,Last review / turnover,Next due,Status\nFixture place,Fixture companion,4,6,Active\n';
  }}));
  const lot=Object.values(state.campaignDomains.markets)[0],ref=lot.sourceRef;
  const here=state.scene.locationId||state.scene.id;
  state.known.locations.push({id:'harbor',name:'Harbor'});
  const route={id:'road',from:here,to:'harbor',minutes:5,unobstructed:true};
  const ctx={state,base:structuredClone(state),modern:true,openDM:true,trustVersion:1,
    content:{adventure:{routes:[route]}},request:{requestId:randomUUID(),input:'Wait here.'},
    evidence:{rolls:[],operations:[],outcomes:[],sources:[ref]}};
  const approvals=[];
  const service={authorizeDMOperation:async(_,op)=>approvals.push(op)};
  const event=event=>executeDMAdjudication(service,ctx,'record_fiction',{operationId:randomUUID(),eventJson:JSON.stringify(event),
    sourceRefs:[stock],basis:'Actual witnessed interaction.'});
  const walk=(actorIds=['v'])=>event({kind:'travel',fromId:here,toId:'harbor',actorIds,minutes:5,description:'Walk down the road.'});
  const inspect=()=>executeSourceDomainTool(service,ctx,'inspect_source_domains',{kind:'market',id:lot.id});
  const quote={kind:'relationship',fromId:'mara',toId:'v',public:true,disposition:'One sheet for one copper.',
    agreement:{kind:'trade',itemId:inspect().saleTerms.tradeItemId,quantity:1,amountCp:1}};
  const purchase={kind:'market_purchase',sellerId:'mara',lotId:lot.id,quantity:1,amountCp:1,beforeStock:3,beforeCp:125,sellerBeforeCp:0};
  const job={kind:'quest',id:'cargo',title:'Unload a boat',description:'One shift on the pier.',terms:'One silver.',offererId:'mara',status:'offered'};
  return {ctx,approvals,lot,event,walk,inspect,route,quote,purchase,job};
}

test('unassigned preparation cannot receive a delivery or offer stock',()=>{
  const {ctx,lot,inspect}=fixture();
  lot.settlement='UNASSIGNED-CITY-01';
  assert.equal(inspect().saleTerms.eligibleForQuote,false);
  assert.throws(()=>book(ctx.state.campaignDomains,[{type:'market_stock',kind:'actual_delivery',lotId:lot.id,before:3,
    delta:1,titleBasis:'Recorded.',custodyBasis:'Recorded.'}]),/unbound/);
  assert.equal(lot.quantity,3);
});

test('a specific observed signal wakes a blocked dealer once and requires review before sale',async()=>{
  const {ctx,event,inspect}=fixture();
  const op={type:'market_review',dealerId:dealer,previous:'4',outcome:'blocked',nextDay:null,wakeCondition:'doors-open'};
  const blocked=book(ctx.state.campaignDomains,[op],'D6T00:00');
  assert.equal(reviewDueDomains(blocked,{signals:['wrong']}).length,0);
  assert.equal(reviewDueDomains(blocked,{signals:['doors-open']})[0].id,dealer);
  ctx.state.campaignDomains=blocked;ctx.state.clock={day:6,minute:0};
  await event({kind:'discovery',subject:'fact',certainty:'observed',id:'doors-open',text:'The doors open.'});
  assert.equal(inspect().saleTerms.eligibleForQuote,false);
  const d=ctx.state.campaignDomains;
  assert.equal(reviewDueDomains(d)[0].id,dealer);
  ctx.state.campaignDomains=book(d,[{type:'market_review',dealerId:dealer,previous:'review-0/1',outcome:'acted',nextDay:8}]);
  assert.deepEqual(reviewDueDomains(ctx.state.campaignDomains),[]);
  assert.equal(inspect().saleTerms.eligibleForQuote,true);
});

for(const cause of ['closed','cancelled','changed review','changed terms'])test(cause+' invalidates an offer without authorization or money movement',async()=>{
  const {ctx,approvals,event,quote,purchase}=fixture();
  await event(quote);
  if(cause==='closed')ctx.state.campaignDomains.marketReviews[dealer].raw.Status='Closed';
  if(cause==='cancelled')ctx.state.world.localAgreements['mara:trade'].cancelled=true;
  if(cause==='changed review')ctx.state.campaignDomains.marketReviews[dealer].previous='newer';
  if(cause==='changed terms')ctx.state.world.directedRelationships['mara->v'].agreement.quantity=2;
  const before=structuredClone(ctx.state);
  await assert.rejects(event(purchase),/permission|offer/);
  assert.deepEqual(ctx.state,before);
  assert.deepEqual(approvals,[]);
});

test('free-form and scripted travel reject a blocked route before moving or requesting approval',async()=>{
  const {ctx,route,walk,approvals}=fixture();
  route.unobstructed=false;
  const before=structuredClone(ctx.state);
  await assert.rejects(walk(),/access/);
  ctx.content.atlas={locations:[{id:'harbor',name:'Harbor'}]};
  assert.throws(()=>GameService.prototype.travel(ctx,{locationId:'harbor'},'walk'),/access/);
  route.unobstructed=true;
  ctx.state.world.routeAccess={[route.from+'->harbor']:{open:false}};
  await assert.rejects(walk(),/blocked/);
  delete ctx.state.world.routeAccess;
  assert.deepEqual(ctx.state,before);
  assert.deepEqual(approvals,[]);
});

test('an explicit absence beats a stale marker for journeys and in-person offers',async()=>{
  const {ctx,walk,event,job}=fixture();
  ctx.state.party[0].absent=true;
  ctx.state.party[0].locationId=ctx.state.scene.locationId;
  await assert.rejects(walk(['v','mara']),/absent/);
  await assert.rejects(event(job),/present/);
  assert.equal(ctx.state.known.quests.length,0);
  assert.equal(ctx.state.world.events.length,0);
});

test('a refusal survives a split party and SQLite restart, and a companion left behind learns nothing',async t=>{
  const {ctx,walk,event,job,route}=fixture();
  await event(job);
  await event({kind:'quest',id:job.id,expectedStatus:'offered',status:'declined'});
  await assert.rejects(event({...job,expectedStatus:'declined'}),/refusal/);
  await walk();
  const dir=mkdtempSync(join(tmpdir(),'split-party-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  store.create(ctx.state);store.close();store=new CampaignStore(dir);
  ctx.state=store.load(ctx.state.id);
  assert.equal(ctx.state.party[0].locationId,route.from);
  assert.equal(ctx.state.known.quests[0].status,'declined');
  ctx.state.world.actors.push({id:'porter',name:'Porter',locationId:'harbor',hp:{current:3}});
  const say={kind:'dialogue',speakerId:'porter',statement:'A private remark.',audienceIds:['v','mara']};
  await assert.rejects(event(say),/absent/);
  await event({...say,audienceIds:['v']});
  assert.equal(ctx.state.party[0].knowledge,undefined);
  assert.equal(ctx.state.known.facts.at(-1).text,say.statement);
  await event({kind:'travel',fromId:'harbor',toId:route.from,actorIds:['v'],minutes:5,description:'Return to the pier.'});
  await assert.rejects(event({...job,expectedStatus:'declined'}),/refusal/);
  await event({...job,expectedStatus:'declined',revisit:true});
  assert.equal(ctx.state.known.quests[0].status,'offered');
});

function previousImport(){
  const state=prepareSourceImport(archive());
  delete state.campaignDomains.schemeCoverage;
  delete state.campaignDomains.schemes.visit;
  return state;
}

test('refresh keeps the later local closure and holds an unexplained change for review',()=>{
  const state=previousImport();
  state.campaignDomains=book(state.campaignDomains,[{type:'scheme_review',schemeId:'letter',previous:'original',
    outcome:'ended',action:'Delivered.',nextCheck:'closed'}],'D5T11:00',['sealed']);
  const before=structuredClone(state);
  const updated=projectImportedPlans(state);
  assert.deepEqual(state,before);
  assert.deepEqual(updated.campaignDomains.schemes.letter,state.campaignDomains.schemes.letter);
  assert.deepEqual(updated.campaignDomains.receipts,state.campaignDomains.receipts);
  assert.equal(updated.campaignDomains.schemes.visit.last_review,'scheduled');
  assert.equal(projectImportedPlans(updated),updated);
  state.campaignDomains.schemes.letter.last_review='unknown-receipt';
  const held=projectImportedPlans(state);
  assert.equal(held.campaignDomains.schemeCoverage.status,'partial');
  assert.equal(held.campaignDomains.schemes.letter.last_review,'unknown-receipt');
});

test('three weeks away preserve a refusal, unsold stock, outstanding debt and a rival’s next choice after restart',async t=>{
  const {ctx,event,walk,route,job,lot,quote,purchase}=fixture();
  const d=ctx.state.campaignDomains;
  d.estates.A={...estate(4),id:'A',cashCp:700,obligations:{rent:{balanceCp:90}},liabilitiesCp:90};
  d.schemes.rival={scheme_id:'rival',actor_id:'clerk',last_review:'prior',next_check:'D9T00:00',
    wake_on:'contact',last_verified_milestone:'Bid pending'};
  await event(job);
  await event({kind:'quest',id:job.id,status:'declined',expectedStatus:'offered'});
  await event(quote);
  await walk();
  const wait=minutes=>event({kind:'time',minutes,description:'Stay at the harbor.'});
  await assert.rejects(wait(21*1440),{code:'SCHEME_REVIEW_REQUIRED'});
  const overnight=async day=>{
    await wait(1440-ctx.state.clock.minute);
    const at='D'+day+'T00:00',previous=ctx.state.campaignDomains;
    const operations=[close(day-1,previous.estates.A.review.previous)];
    if(day===6)operations.push({type:'market_review',dealerId:dealer,previous:'4',outcome:'blocked',
      nextDay:null,wakeCondition:'reopened'});
    if(day===9)operations.push({type:'scheme_review',schemeId:'rival',previous:'prior',
      outcome:'blocked',nextCheck:'D26T11:00',basis:'The clerk awaits the return appointment.'});
    const next=book(previous,operations,at,[],'night-'+day);
    assert.deepEqual(applyDomainTransaction(next,next.receipts['night-'+day].original),next);
    ctx.state.campaignDomains=next;
  };
  for(let day=6;day<=15;day++)await overnight(day);
  const dir=mkdtempSync(join(tmpdir(),'three-weeks-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const saved=store.create(ctx.state);
  ctx.state=structuredClone(saved);
  const finish=async()=>{
    for(let day=16;day<=26;day++)await overnight(day);
    await wait(655);
    await event({kind:'travel',fromId:'harbor',toId:route.from,actorIds:['v'],minutes:5,description:'Return by the same road.'});
    await assert.rejects(wait(1),{code:'SCHEME_REVIEW_REQUIRED'});
    await assert.rejects(event(purchase),/permission|offer/);
    const domains=ctx.state.campaignDomains;
    const due=reviewDueDomains(domains,{through:'D26T11:00'});
    assert.deepEqual(due.map(r=>[r.id,r.previous]),[['rival','night-9/2']]);
    assert.equal(domains.schemes.rival.last_verified_milestone,'Bid pending');
    assert.equal(domains.markets[lot.id].quantity,3);
    assert.equal(domains.estates.A.cashCp,700);
    assert.equal(domains.estates.A.obligations.rent.balanceCp,90);
    assert.equal(domains.estates.A.review.closedThroughDay,25);
    assert.equal(ctx.state.known.quests[0].status,'declined');
    assert.equal(ctx.state.party[0].locationId,route.from);
    assert.deepEqual(ctx.state.clock,{day:26,minute:660});
    return {domains,clock:ctx.state.clock,knowledge:ctx.state.known,pending:ctx.state.pendingDecision};
  };
  const continuous=await finish();
  store.close();store=new CampaignStore(dir);
  ctx.state=store.load(saved.id);
  assert.deepEqual(await finish(),continuous);
});

test('a prior import is backed up before adoption, survives a disconnect, and refreshes once with the next accepted turn',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-refresh-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const old=store.create(previousImport()),campaignId=old.id,requestId=randomUUID();
  const response=(name,args,text='')=>{
    const id=randomUUID(),toolCalls=name?[{id,namespace:'game',name,arguments:args}]:[];
    return {id:randomUUID(),text,toolCalls,output:name?[{type:'function_call',namespace:'game',name,
      call_id:id,arguments:JSON.stringify(args)}]:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]};
  };
  const rounds=[
    response('record_fiction',{operationId:'remark',eventJson:JSON.stringify({kind:'dialogue',
      speakerId:'mara',audienceIds:['v'],statement:'The pier is quiet.'}),sourceRefs:[],basis:'A local remark.'}),
    Error('Simulated connection loss'),
    response('finish_turn',{changed:true,pendingDecision:'Do you stay here?'}),
    response(null,null,'“The pier is quiet.” Do you stay here?')
  ];
  const provider={async respond(){
    const step=rounds.shift();
    if(step instanceof Error)throw step;
    assert.ok(step,'Unexpected model call');return step;
  }};
  const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline');}});
  const game=()=>new GameService({store,provider,content:loadBundledContent(),worldRepository,conversationMode:'open',model:'synthetic'});
  const backups=()=>readdirSync(dir).filter(file=>file.startsWith('before-plan-refresh-'));
  await assert.rejects(game().submit({campaignId,requestId,expectedRevision:0,input:'I listen.'}),/Simulated connection loss/);
  assert.equal(backups().length,1);
  assert.deepEqual(store.load(campaignId),old);
  store.close();store=new CampaignStore(dir);
  await game().retry({campaignId,requestId});
  await game().retry({campaignId,requestId});
  const updated=store.load(campaignId);
  assert.equal(updated.campaignDomains.schemes.visit.last_review,'scheduled');
  assert.deepEqual(updated.liveState,old.liveState);
  assert.deepEqual(updated.sourceImport.archive,old.sourceImport.archive);
  assert.deepEqual(updated.clock,old.clock);
  assert.equal(store.events(campaignId).length,1);
  assert.equal(backups().length,1);
  const restored=store.importCampaign(join(dir,backups()[0]));
  assert.deepEqual(restored.state.campaignDomains,old.campaignDomains);
  assert.equal(store.pending(restored.id).length,0);
});
