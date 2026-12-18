import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {titleOffer} from './fixtures/title-offer.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {purseCopper} from '../src/purse.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {livingContext} from '../src/living-world.mjs';
import {missingTitle} from '../src/estate-title.mjs';
import {refreshWork} from '../src/world-jobs.mjs';

async function trial(t,options){
  const root=mkdtempSync(join(tmpdir(),'title-trial-')),store=new CampaignStore(join(root,'saves'));
  t.after(()=>{store.close();rmSync(root,{force:true,recursive:true});});
  const service=new GameService({store,model:'test',conversationMode:'open',content:loadBundledContent(),
    worldRepository:new WorldRepository({cacheDir:join(root,'world'),fetchImpl:async()=>{throw Error('Offline');}})});
  const {id}=service.createCampaign({name:'Isolated title trial',characterName:'Liora',starterId:'fighter'});
  const offer=await titleOffer(service,id,options);
  const request={requestId:randomUUID(),input:offer.input,expectedRevision:1};
  const path='synthetic/local-terms.md';
  const ctx={id,base:offer.state,state:structuredClone(offer.state),request,openDM:true,modern:true,
    content:service.contentFor(offer.state),evidence:{operations:[],outcomes:[],rolls:[],sources:[{path}]}};
  const run=e=>executeDMAdjudication(service,ctx,'record_fiction',{operationId:randomUUID(),basis:'Synthetic local test.',sourceRefs:[path],eventJson:JSON.stringify(e)});
  return {...offer,root,id,ctx,store,service,run,request};
}

for(const operating of [true,false])test('fresh non-V DM corrects an unsupported acquisition, records '+(operating?'a working business':'a grant')+' exactly once and restores it',async t=>{
  const {root,service,store,id,request,hero,name,state,deed}=await trial(t,{operating,priceCp:operating?100:0});
  const call=(name,args)=>({name,arguments:args,id:randomUUID(),namespace:'game'});
  const answer=(tools=[],text='')=>({id:randomUUID(),toolCalls:tools,text,output:tools.map(c=>({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)}))});
  const statement=name+' is now yours.';
  const acquire=call('record_fiction',{operationId:'take-title',eventJson:JSON.stringify(deed),sourceRefs:[],basis:'Exact agreement with Mira.'});
  const finish=call('finish_turn',{changed:true,pendingDecision:'What do you do next?'});
  let round=0,reviews=0;
  service.provider={respond:async req=>{
    if(req.tools[0].name==='review_player_authority'){
      reviews++;
      return answer([call('review_player_authority',{decision:'authorized',playerQuote:request.input,previousQuestionQuote:null,
        finding:'The offer matches the stated terms.',clarification:null})]);
    }
    assert.match(req.instructions,/record the deed in the same turn/);
    assert.match(req.instructions,/deed-reedbank|reedbank/);
    switch(++round){
      case 1:return answer([],statement);
      case 2:
        assert.match(req.input.at(-1).content,/No verified title/);
        return answer([acquire,finish]);
      case 3:throw Object.assign(Error('Synthetic interruption'),{code:'connection_error'});
      case 4:return answer([],statement);
      default:throw Error('Unexpected round');
    }
  }};
  await assert.rejects(service.submit({campaignId:id,...request},()=>{}),/Synthetic interruption/);
  assert.deepEqual(store.load(id),state);
  await service.retry({campaignId:id,requestId:request.requestId});
  assert.equal(reviews,1);
  const after=store.load(id);
  const owners=after.world.living.owners;
  assert.equal(owners.length,1);
  assert.equal(owners[0].title.ownerId,hero);
  assert.equal(after.world.events.filter(e=>e.kind==='deed').length,1);
  assert.equal(after.known.facts.filter(f=>f.sourceEventId===owners[0].title.eventId).length,1);
  assert.equal(purseCopper(state.character)-purseCopper(after.character),deed.priceCp);
  assert.equal(purseCopper(after.world.actors.find(a=>a.id==='mira')),200+deed.priceCp);
  if(operating){
    assert.deepEqual(owners[0].business,{...state.world.living.owners[0].business,ownerId:hero});
    assert.equal(owners[0].nextDue,state.world.living.owners[0].nextDue);
  }else{
    assert.equal(owners[0].status,'held');
    assert.equal(owners[0].business,undefined);
    assert.equal(after.world.schemes.some(o=>o.id==='reedbank'),false);
  }
  const check=campaignId=>{
    const work=refreshWork(store,campaignId,{force:true});
    const [book]=work.body.plan.estates.books;
    assert.equal(book.id,'reedbank');
    assert.equal(book.account.ownerId,hero);
    assert.equal(livingContext(store.load(campaignId)).holdings[0].name,name);
    assert.equal(work.body.plan.estates.brief.count,1);
  };
  check(id);
  const path=join(root,'title.sdndsave');
  store.exportCampaign(id,path);
  check(store.importCampaign(path).id);
});

test('held property becomes one authorized producing business on its operating date',async t=>{
  const {service,store,id,run,ctx,deed,hero,now,name}=await trial(t,{operating:false,priceCp:100});
  store.beginRequest(id,{...ctx.request,command:{kind:'chat'}});
  const approvals=[];
  service.authorizeDMOperation=async(_ctx,proposal)=>approvals.push(proposal);
  await run(deed);
  const title=structuredClone(ctx.state.world.living.owners[0].title);
  await assert.rejects(run(deed));
  const start={kind:'undertaking',id:'reedbank',actorId:'mira',name,scope:'local',sector:'estate',goal:'Produce clay',
    constraint:'Limited storage',steps:12,effort:12,nextDue:now+1440,
    business:{product:'Clay',unitCp:20,outputPerDay:3,capacity:9,wagesCp:10,upkeepCp:5,taxBps:1000}};
  await assert.rejects(run({...start,id:'different'}),/existing holding/);
  await assert.rejects(run({...start,name:'Some other place'}),/existing holding/);
  const activation=await run(start);
  assert.equal(activation.preparationOnly,false);
  assert.equal(activation.ownerId,hero);
  assert.equal(approvals.length,2);
  assert.equal(ctx.state.world.living.owners.length,1);
  const [owner]=ctx.state.world.living.owners;
  assert.deepEqual(owner.title,title);
  assert.equal(owner.business.ownerId,hero);
  assert.equal(owner.business.stock,0);
  service.elapse(ctx.state,1440,ctx);
  for(let i=0;i<20;i++){
    const [due]=service.dueSchemes(ctx.state);
    if(due.id==='reedbank')break;
    service.reviewScheme(ctx,{operationId:'opening-'+i,schemeId:due.id,basis:'Earlier opening deadline.'});
  }
  await run({kind:'review',id:'reedbank',action:'attempt',expectedNextDue:now+1440,nextDue:now+2880});
  assert.equal(owner.business.stock,3);
  assert.equal(owner.business.cashCp,0);
  assert.equal(owner.business.payrollDueCp,10);
  assert.equal(owner.business.upkeepDueCp,5);
});

test('offers, unapproved, stale and fabricated transfers never grant title or move money',async t=>{
  const {service,deed,ctx,state,run,hero,agreement}=await trial(t,{});
  service.authorizeDMOperation=async()=>{throw Error('Declined');};
  assert.equal(missingTitle(ctx,'If you buy the estate, what happens?'),undefined);
  assert.equal(missingTitle(ctx,'You buy a loaf at the bakery.'),undefined);
  assert.equal(missingTitle(ctx,'The room at the inn is yours.'),undefined);
  assert.equal(missingTitle(ctx,'You buy a farm horse.'),undefined);
  assert.match(missingTitle(ctx,'You now own Reedbank Estate.'),/No verified/);
  await assert.rejects(run({kind:'discovery',subject:'fact',id:'fake',certainty:'observed',text:'Reedbank Estate is yours.'}),/No verified/);
  await assert.rejects(run({...deed,priceCp:50}),/title price/);
  await assert.rejects(run({...deed,beforeCp:deed.beforeCp+1}),/purses/);
  await assert.rejects(run({...deed,sellerId:hero}),/independent/);
  await assert.rejects(run(deed),/Declined/);
  assert.deepEqual(ctx.state,state);
  await run({kind:'relationship',fromId:'mira',toId:hero,disposition:'Withdrawn',public:true});
  await assert.rejects(run(deed),/title price/);
  await assert.rejects(run({kind:'relationship',fromId:'mira',toId:hero,disposition:'Unverified location',public:true,
    agreement:{...agreement,property:{...agreement.property,locationId:'unknown-land'}}}),/established location/);
  assert.deepEqual(ctx.state.character,state.character);
  assert.equal(ctx.state.world.living?.owners?.length||0,0);
});
