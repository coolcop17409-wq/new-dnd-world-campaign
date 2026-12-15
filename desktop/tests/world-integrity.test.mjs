import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {prepareSourceImport} from '../src/campaign-import.mjs';
import {executeSourceDomainTool,sourceDomainsDue} from '../src/source-domain-tools.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {copperPurse,purseCopper} from '../src/purse.mjs';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';

const stockPath='trackers/csv/magic-shops/stock.csv';
function example(){
  const archive=sourceFixture({configure:({state,files})=>{
    state.actors.v.purse_cp=125;
    state.actors.mara.purse_cp=0;
    files[stockPath]='Settlement,Dealer,Lot,Units on hand,GP per unit,Status\n'+
      state.scene.location+','+state.actors.mara.name+',Paper,3,0.01,For sale\n';
  }});
  const state=prepareSourceImport(archive),d=state.campaignDomains;
  const lot=Object.values(d.markets)[0],ref=lot.sourceRef;
  const ctx={id:state.id,openDM:true,trustVersion:1,modern:true,state,base:structuredClone(state),
    request:{requestId:randomUUID(),input:'Buy one sheet for one copper.'},
    evidence:{operations:[],outcomes:[],rolls:[],sources:[ref]}};
  const approvals=[],service={authorizeDMOperation:async(_ctx,op)=>approvals.push(op)};
  const event=(event,operationId=randomUUID())=>executeDMAdjudication(service,ctx,'record_fiction',
    {operationId,eventJson:JSON.stringify(event),sourceRefs:[stockPath],basis:'The witnessed local event.'});
  const inspect=(kind,id=null)=>executeSourceDomainTool(service,ctx,'inspect_source_domains',
    {kind,id,signalsJson:'[]',through:null,offset:null});
  const review=(outcome,patch={})=>({type:'scheme_review',schemeId:'letter',outcome,previous:'prior',
    nextCheck:'signal',basis:'The clerk reviews the actual correspondence.',sourceRefs:[ref],
    authority:{kind:'dm_independent',evidence:'An independent duty.'},...patch});
  const apply=(operations,signals=[])=>executeSourceDomainTool(service,ctx,'apply_source_domains',
    {operationId:randomUUID(),operationsJson:JSON.stringify(operations),signalsJson:JSON.stringify(signals),
      through:null,basis:'Actual review.'});
  const scheme=(next_check='signal')=>ctx.state.campaignDomains.schemes.letter={scheme_id:'letter',
    actor_id:'mara',next_check,wake_on:'letter-arrival',last_review:'prior',last_event:'sent',
    last_verified_milestone:'Letter dispatched.'};
  const tradeItemId=inspect('market',lot.id).saleTerms.tradeItemId;
  const quote={kind:'relationship',fromId:'mara',toId:'v',public:true,disposition:'Offering one sheet.',
    agreement:{kind:'trade',itemId:tradeItemId,amountCp:1,quantity:1}};
  const purchase={kind:'market_purchase',sellerId:'mara',lotId:lot.id,quantity:1,amountCp:1,
    beforeStock:3,beforeCp:125,sellerBeforeCp:0};
  return {ctx,event,inspect,apply,review,scheme,service,approvals,lot,quote,purchase};
}

test('exact observation wakes a review automatically and a choice ends all later mutations',async()=>{
  const {ctx,event,inspect,apply,review,scheme}=example();
  scheme();
  assert.throws(()=>apply([review('blocked')],['letter-arrival']),/triggering event/);
  await event({kind:'discovery',id:'letter-arrival',subject:'fact',certainty:'observed',text:'The letter arrives.'});
  assert.equal(sourceDomainsDue(ctx.state).length,1);
  const trigger=inspect('due').triggers[0];
  assert.equal(trigger.eventId,ctx.state.world.events.at(-1).id);
  await assert.rejects(event({kind:'time',minutes:1,description:'A short wait.'}),{code:'SCHEME_REVIEW_REQUIRED'});
  assert.throws(()=>apply([review('choice'),review('blocked')]),/follow a player decision/);
  assert.equal(apply([review('choice')]).stopForDecision,true);
  assert.equal(sourceDomainsDue(ctx.state).length,0);
  const accepted=structuredClone(ctx.state);
  await assert.rejects(event({kind:'time',minutes:1,description:'A short wait.'}),/decision/);
  assert.throws(()=>apply([]),/decision/);
  assert.deepEqual(ctx.state,accepted);
  const row=ctx.state.campaignDomains.schemes.letter;
  assert.equal(row.last_trigger.eventId,trigger.eventId);
  assert.equal(row.last_event,'sent');
});

test('timed attempts stop a multi-minute action at the first deadline and preserve blocked history',async()=>{
  const {ctx,event,apply,review,scheme}=example();
  scheme('D5T11:05');
  await assert.rejects(event({kind:'time',minutes:20,description:'Wait.'}),/due in 5 minutes/);
  assert.deepEqual(ctx.state.clock,{day:5,minute:660});
  await event({kind:'time',minutes:5,description:'Wait.'});
  ctx.state.party[0].conditions=['unconscious'];
  assert.throws(()=>apply([review('acted',{action:'Sign the letter.'})]),/unavailable actor/);
  apply([review('blocked')]);
  const row=ctx.state.campaignDomains.schemes.letter;
  assert.deepEqual([row.last_event,row.last_verified_milestone,row.last_disposition],['sent','Letter dispatched.','blocked']);
  assert.equal(row.last_review_basis,'The clerk reviews the actual correspondence.');
});

test('hearsay, offscreen events and guessed triggers cannot empower a distant actor',async()=>{
  const {ctx,event,apply,review,scheme,inspect}=example();
  scheme();
  ctx.state.party[0].locationId='faraway';
  await event({kind:'discovery',id:'rumor',subject:'fact',certainty:'reported',text:'A rumor about a letter arrival.'});
  assert.deepEqual(inspect('due').triggers,[]);
  await event({kind:'discovery',id:'letter-arrival',subject:'fact',certainty:'observed',text:'A letter arrives.'});
  assert.equal(inspect('due').triggers[0].witnessed,false);
  assert.throws(()=>apply([review('acted',{action:'Read the letter.'})]),/no verified access/);
  apply([review('blocked')]);
  assert.equal(ctx.state.campaignDomains.schemes.letter.last_event,'sent');
});

test('a suggested signal requires a witnessed, current, unreused event identity',async()=>{
  const {ctx,event,apply,review,scheme,inspect}=example();
  scheme();
  await event({kind:'attempt',actorId:'mara',description:'Check the letter arrival.',outcome:'succeeded'});
  const trigger=inspect('due').triggers[0],signals=['letter-arrival'];
  assert.equal(trigger.witnessed,true);
  assert.throws(()=>apply([review('acted',{action:'Sign.',triggerEventId:'unrelated'})],signals),/triggerEventId/);
  apply([review('acted',{action:'Sign.',triggerEventId:trigger.eventId})],signals);
  const row=ctx.state.campaignDomains.schemes.letter;
  assert.equal(row.last_trigger.eventId,trigger.eventId);
  assert.throws(()=>apply([review('blocked',{previous:row.last_review,triggerEventId:trigger.eventId})],signals),/triggering event/);
});

test('a lagging older domain cutoff never permits a posting before the actual accepted head',()=>{
  const {ctx,apply,lot}=example();
  ctx.state.campaignDomains.through='D5T10:00';
  assert.throws(()=>apply([{type:'market_stock',kind:'withdrawal',before:3,at:'D5T10:10',lotId:lot.id,delta:-1,
    titleBasis:'Owner',custodyBasis:'Held',basis:'Old removal.',sourceRefs:[lot.sourceRef],
    authority:{kind:'dm_independent',evidence:'Owner.'}}]),/already accepted/);
  assert.equal(ctx.state.campaignDomains.markets[lot.id].quantity,3);
});

test('purses normalize integer copper without treating unknown or ambiguous values as free funds',()=>{
  assert.equal(purseCopper({currency:{cp:125}}),125);
  assert.deepEqual(copperPurse(125),{gp:1,sp:2,cp:5});
  for(const currency of [null,{},[],{cp:-1},{cp:0.5},{gp:Number.MAX_SAFE_INTEGER},{cp:1,pp:2},{gp:null}]){
    assert.throws(()=>purseCopper({currency}),{code:'INVALID_ACTION'});
  }
});

test('a market purchase needs actual release, agreement, both exact purses, stock and player approval',async()=>{
  const {ctx,event,service,purchase,quote,lot}=example();
  assert.equal(purseCopper(ctx.state.party[0]),0);
  await assert.rejects(event(purchase),/offer/);
  await event(quote);
  const before=structuredClone(ctx.state);
  for(const stale of [{beforeStock:4},{beforeCp:123},{sellerBeforeCp:123},{quantity:2},{amountCp:0}]){
    await assert.rejects(event({...purchase,...stale}),{code:'STALE_RESOURCE'});
    assert.deepEqual(ctx.state,before);
  }
  ctx.state.campaignDomains.markets[lot.id].status='Family heirloom';
  await assert.rejects(event(purchase),/permission/);
  ctx.state.campaignDomains.markets[lot.id].status='For sale';
  service.authorizeDMOperation=async()=>{throw new Error('Declined by player.');};
  await assert.rejects(event(purchase),/Declined/);
  assert.deepEqual(ctx.state,before);
});

const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const response=(calls=[],text='')=>({id:randomUUID(),text,toolCalls:calls,output:[
  ...calls.map(c=>({type:'function_call',namespace:'game',name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})),
  ...(text?[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]:[])
]});
test('one imported purchase through Open DM survives interruption, retry and SQLite restart',async t=>{
  const {ctx,lot,quote,purchase}=example();
  const dir=mkdtempSync(join(tmpdir(),'synthetic-market-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  store.create(ctx.state);
  const fiction=(operationId,event)=>call('record_fiction',{operationId,eventJson:JSON.stringify(event),
    sourceRefs:[stockPath],basis:'In person at the shop, one sheet for one copper.'});
  const rounds=[
    response([call('inspect_source_domains',{kind:'market',id:lot.id,through:null,offset:null,signalsJson:null})]),
    response([fiction('quote',quote),fiction('purchase',purchase)]),
    Object.assign(new Error('Synthetic disconnect'),{code:'connection_error'}),
    response([call('finish_turn',{changed:true,pendingDecision:'Do you want to leave the shop?'})]),
    response([],'You pay 1 cp and receive one sheet. Do you want to leave the shop?')
  ];
  let approvals=0;
  const provider={async respond(request){
    if(request.tools?.length===1&&request.tools[0].name==='review_player_authority'){
      approvals++;
      return response([call('review_player_authority',{decision:'authorized',playerQuote:ctx.request.input,
        previousQuestionQuote:null,finding:'The player explicitly requests this purchase.',clarification:null})]);
    }
    const next=rounds.shift();
    assert.ok(next,'Unexpected model request');
    if(next instanceof Error){
      const result=JSON.parse(request.input.findLast(row=>row.type==='function_call_output').output);
      assert.equal(result.ok,true,JSON.stringify(result));
      throw next;
    }
    return next;
  }};
  const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const game=()=>new GameService({store,provider,content:loadBundledContent(),worldRepository,conversationMode:'open',model:'synthetic'});
  const campaignId=ctx.id,requestId=randomUUID();
  await assert.rejects(game().submit({campaignId,requestId,expectedRevision:0,input:ctx.request.input}),/Synthetic disconnect/);
  assert.equal(store.events(campaignId).length,0);
  assert.equal(purseCopper(store.load(campaignId).character),125);
  store.close();
  store=new CampaignStore(dir);
  await game().retry({campaignId,requestId});
  await game().retry({campaignId,requestId});
  const saved=store.load(campaignId);
  assert.equal(approvals,1);
  assert.equal(store.events(campaignId).length,1);
  assert.equal(saved.campaignDomains.markets[lot.id].quantity,2);
  assert.equal(saved.campaignDomains.revision,1);
  assert.equal(purseCopper(saved.character),124);
  assert.equal(purseCopper(saved.party[0]),1);
  const item=saved.character.inventory.at(-1);
  assert.deepEqual([item.name,item.quantity,item.ownerId,item.custody],['Paper',1,'v','carried']);
  assert.equal(saved.campaignDomains.receipts[item.titleEventId].original.operations[0].itemId,item.id);
  assert.equal(saved.world.localAgreements['mara:trade'],undefined);
  assert.equal(rounds.length,0);
});

test('an actual public observation can be disclosed without leaking the private market key or a different statement',async()=>{
  const {ctx,lot,event,apply}=example();
  const disclose={type:'disclose',id:lot.id,kind:'market',statement:'A shop is open.',deliveryFactId:'notice',
    sourceRefs:[lot.sourceRef],disclosureRefs:[lot.sourceRef],basis:'A posted sign.',authority:{kind:'dm_independent',evidence:'Owner posted it.'}};
  assert.throws(()=>apply([disclose]),/previously observed/);
  await event({kind:'discovery',subject:'fact',id:'notice',text:disclose.statement,certainty:'observed'});
  assert.throws(()=>apply([{...disclose,statement:'The shop has a secret stash.'}]),/previously observed/);
  apply([disclose]);
  const {projectCampaignDomains}=await import('../src/campaign-domains.mjs');
  const shown=projectCampaignDomains(ctx.state.campaignDomains).disclosedRecords;
  assert.equal(shown[0].statement,disclose.statement);
  assert.ok(!JSON.stringify(shown).includes(lot.name));
});

test('an adjustment cites an existing immutable posting and never rewrites or reopens it',async()=>{
  const {ctx,event,apply,lot}=example();
  ctx.state.campaignDomains.estates.Town={id:'Town',enabled:true,cashCp:1000,liabilitiesCp:0,
    receivablesCp:0,obligations:{},receivables:{},incomeCp:0,expenseCp:0};
  const bill={type:'estate_post',accountId:'Town',beforeCashCp:1000,kind:'incur_expense',amountCp:50,referenceId:'rent',
    sourceRefs:[lot.sourceRef],authority:{kind:'dm_independent',evidence:'Clerk.'},basis:'Verified rent.'};
  const {transactionId}=apply([bill]);
  const original=structuredClone(ctx.state.campaignDomains.receipts[transactionId]);
  await event({kind:'time',minutes:5,description:'A short wait.'});
  const adjustment={...bill,amountCp:5,correctionOf:{transactionId,index:0,reason:'The clerk verified a shortfall.'}};
  assert.throws(()=>apply([{...adjustment,referenceId:'different'}]),/exact prior/);
  assert.throws(()=>apply([{...adjustment,at:'D5T11:00'}]),/current cutoff/);
  apply([adjustment]);
  assert.deepEqual(ctx.state.campaignDomains.receipts[transactionId],original);
  assert.equal(ctx.state.campaignDomains.estates.Town.liabilitiesCp,55);
  assert.equal(ctx.state.campaignDomains.through,'D5T11:05');
});

test('a request pinned before the upgrade can correct an interrupted stale bill without rerolling',async t=>{
  const {ctx,lot,scheme,review}=example();
  scheme('D5T11:00');
  ctx.state.campaignDomains.estates.Town={id:'Town',enabled:true,cashCp:1000,liabilitiesCp:0,
    receivablesCp:0,obligations:{},receivables:{},incomeCp:0,expenseCp:0};
  const dir=mkdtempSync(join(tmpdir(),'prior-domain-'));
  let store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const campaignId=ctx.id,requestId=randomUUID();
  store.create(ctx.state);
  store.beginRequest(campaignId,{requestId,input:'Check the clerk’s stock count and rent entry.',
    expectedRevision:0,command:{kind:'chat',conversationVersion:1}});
  store.receipt(campaignId,requestId,'dm:capabilities',{version:1},()=>({version:1,imported:true}));
  const persist=store.receipt.bind(store);
  store.receipt=(id,request,operation,spec,produce)=>{
    // Simulate the old stopping point after the provider response and die
    // became durable, before the rejected operation acquired a checkpoint.
    if(operation.startsWith('tool:open-dm:')&&spec.name==='apply_source_domains')
      throw Error('Interrupted before the invalid posting could be checkpointed.');
    return persist(id,request,operation,spec,produce);
  };
  let originalRoll;
  const submit=beforeCashCp=>response([call('apply_source_domains',{
    operationId:'review',through:null,signalsJson:'[]',basis:'The clerk counts stock and records rent.',
    operationsJson:JSON.stringify([
      review('blocked',{uncertain:true,checkSucceeded:originalRoll.success,rollIds:[originalRoll.id]}),
      {type:'estate_post',accountId:'Town',kind:'incur_expense',beforeCashCp,amountCp:50,referenceId:'rent',
        sourceRefs:[lot.sourceRef],basis:'Verified rent due.',authority:{kind:'dm_independent',evidence:'Clerk.'}}
    ])
  })]);
  const rounds=[
    response([call('roll_source_domain',{operationId:'count',kind:'scheme',id:'letter',at:'D5T11:00',
      sides:20,modifier:0,dc:12,sourcePath:stockPath,sourceQuote:'Paper,3,0.01',
      basis:'The clerk checks whether the paper stock can cover the letter.',signalsJson:null})]),
    result=>{assert.ok(result.roll);originalRoll=result.roll;return submit(900);},
    result=>{assert.equal(result.ok,false);assert.match(result.message,/Stale estate cash/);return submit(1000);},
    result=>{assert.equal(result.ok,true);return response([call('finish_turn',{changed:true,pendingDecision:'Do you stay?'})]);},
    response([],'Do you stay?')
  ];
  const provider={async respond(request){
    const next=rounds.shift();
    assert.ok(next,'Unexpected model request');
    return typeof next==='function'?next(JSON.parse(request.input.findLast(row=>row.type==='function_call_output').output)):next;
  }};
  const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const game=()=>new GameService({store,provider,content:loadBundledContent(),worldRepository,conversationMode:'open',model:'synthetic'});
  await assert.rejects(game().retry({campaignId,requestId}),/Interrupted before/);
  assert.equal(store.load(campaignId).revision,0);
  assert.equal(store.events(campaignId).length,0);
  store.close();
  store=new CampaignStore(dir);
  await game().retry({campaignId,requestId});
  await game().retry({campaignId,requestId});
  const saved=store.load(campaignId);
  assert.equal(saved.campaignDomains.estates.Town.liabilitiesCp,50);
  assert.equal(saved.campaignDomains.schemes.letter.last_event,'sent');
  assert.equal(saved.campaignDomains.schemes.letter.last_check.rolls[0].face,originalRoll.face);
  const draws=store.receipts(campaignId,requestId).filter(row=>row.operationId.startsWith('domain-check:'));
  assert.equal(draws.length,1);
  assert.deepEqual(draws[0].result,originalRoll);
  assert.equal(store.events(campaignId).length,1);
  assert.equal(rounds.length,0);
});

test('a local deadline protects travel, waits and time-consuming effects before a player review or debit',async()=>{
  const {ctx,event,service,approvals}=example();
  delete ctx.state.campaignDomains;
  delete ctx.state.sourceImport;
  const here=ctx.state.scene.locationId||ctx.state.scene.id;
  ctx.state.world.schemes=[{id:'council',resolver:'open-dm',status:'waiting',nextDue:5*1440+665}];
  const before=structuredClone(ctx.state);
  const error={code:'SCHEME_REVIEW_REQUIRED'};
  await assert.rejects(event({kind:'travel',fromId:here,toId:here,actorIds:['v'],minutes:10,description:'Walk around the plaza.'}),error);
  await assert.rejects(event({kind:'time',minutes:10,description:'Wait outside.'}),error);
  await assert.rejects(executeDMAdjudication(service,ctx,'apply_effects',{
    operationId:'delay',sourceRefs:[stockPath],basis:'Check and pay after ten minutes.',
    effectsJson:JSON.stringify({actorId:'v',elapsedMinutes:10,budget:'none',
      effects:[{kind:'currency',fromId:'v',toId:'mara',amountCp:1,beforeCp:125}]})
  }),error);
  assert.equal(approvals.length,0);
  assert.deepEqual(ctx.state,before);
  await event({kind:'time',minutes:5,description:'Wait outside for five minutes.'});
  assert.equal(ctx.state.clock.minute,665);
  assert.equal(approvals.length,1);
});

test('a witnessed signal can be verified from an earlier local turn without writing preparation into the public event',async()=>{
  const {ctx,event,apply,review,scheme,inspect}=example();
  scheme();
  await event({kind:'attempt',actorId:'mara',description:'Check the letter arrival.',outcome:'succeeded'});
  const trigger=inspect('due').triggers[0];
  const saved=structuredClone(ctx.state);
  ctx.state=structuredClone(saved);
  ctx.base=saved;
  ctx.request={...ctx.request,requestId:randomUUID()};
  ctx.evidence={...ctx.evidence,operations:[],outcomes:[]};
  assert.equal(ctx.state.world.events.at(-1).signalCandidates,undefined);
  assert.equal(inspect('due').triggers[0].eventId,trigger.eventId);
  apply([review('acted',{action:'Sign the receipt.',triggerEventId:trigger.eventId})],['letter-arrival']);
  assert.deepEqual(inspect('due').triggers,[]);
});
