import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {WorldJobs,refreshWork,reviewContext,readReview,fitReview} from '../src/world-jobs.mjs';
import {gazetteer,planWorld} from '../src/world-planning.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {prepareSourceImport} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {checkIPC} from '../src/ipc-security.mjs';
import {purseCopper} from '../src/purse.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {seedReviewScenario} from './fixtures/world-work.mjs';
import {marketResearch} from '../src/market-research.mjs';
import {defaultPreferences} from '../src/opening-choice-v3.mjs';

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'world-jobs-')),store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline');}});
  const calls=[];
  const service=new GameService({store,content:loadBundledContent(),model:'synthetic',worldRepository,conversationMode:'open'});
  service.provider={respond:async req=>{
    calls.push(req);
    const args=Object.fromEntries(req.tools[0].parameters.required.map(k=>[k,'Secret-design-'+k]));
    const {candidates}=JSON.parse(req.input[0].content).review;
    if(candidates)args.terms=candidates.slice(0,2).map(r=>r.name+' 250 gp').join(', ');
    return {toolCalls:[{name:'prepare',arguments:args}]};
  }};
  const create=()=>service.createCampaign({name:'TEST synthetic local',characterName:'Meri',starterId:'fighter'}).id;
  const id=create(),options={store,service,id,account:'device',now:()=>Date.UTC(2026,11,18)};
  return {...options,dir,create,calls,options,jobs:new WorldJobs(options)};
}

test('automatic connected reviews, offline checks, daily limit, separate saves and portable recovery',async t=>{
  const {store,id,dir,jobs,service,calls,create,options}=fixture(t);
  const second=create(),before=store.load(id);
  const offline=new WorldJobs({...options,account:null});
  assert.equal(offline.status().enabled,false);
  await offline.tick();
  assert.equal(calls.length,0);
  assert.deepEqual(jobs.status().jobs.map(x=>x.local),Array(5).fill('checked'));
  assert.equal(jobs.status().enabled,true);
  for(let i=0;i<7;i++)await jobs.tick();
  assert.deepEqual(jobs.status().jobs.map(x=>x.ai),Array(5).fill('ready'));
  assert.equal(calls.length,5);
  assert.ok(calls.some(req=>JSON.parse(req.input[0].content).refs.length));
  assert.match(reviewContext(store,before,'I buy magic items'),/Secret-design-dealer/);
  assert.doesNotMatch(JSON.stringify(service.view(id)),/Secret-design/);
  assert.doesNotMatch(JSON.stringify(jobs.status()),/Secret-design/);
  assert.deepEqual(store.load(id),before);
  assert.equal(store.events(id).length,0);
  assert.equal(new WorldJobs({...options,id:second}).status().enabled,true);
  await new WorldJobs({...options,account:'other'}).tick();
  assert.equal(calls.length,5);
  assert.equal(reviewContext(store,store.load(second),'shop'),'');
  const file=join(dir,'fixture.sdndsave');
  store.exportCampaign(id,file);
  const restored=store.importCampaign(file);
  const copy=new WorldJobs({...options,id:restored.id});
  assert.equal(copy.status().enabled,true);
  await copy.tick();
  assert.match(reviewContext(store,restored.state,'shop'),/Secret-design/);
  assert.equal(calls.length,6);
  assert.equal(jobs.check(0).current,true);
  assert.equal(jobs.configure(false,0).enabled,false);
  store.deleteCampaign(id,0);
  assert.equal(store.campaignWork(id).version,0);
  assert.equal(store.campaignWork(restored.id).body.drafts.length,6);
});

test('an explicit off survives reconnect, model changes and a restart before the first tick',async t=>{
  const {id,jobs,service,store,calls,options,create}=fixture(t);
  const next=create();
  assert.equal(jobs.configure(false,0).enabled,false);
  service.model='another-test-model';
  const connected=new WorldJobs({...options,account:'reconnected'});
  await connected.tick();
  assert.equal(connected.status().enabled,false);
  assert.equal(calls.length,0);
  assert.equal(new WorldJobs({...options,id:next}).status().enabled,true);
  connected.configure(true,0);
  service.modelAvailable=false;
  await connected.tick();
  assert.equal(connected.status().available,false);
  assert.equal(calls.length,0);
  service.modelAvailable=true;
  await connected.tick();
  assert.equal(calls.length,1);
  assert.equal(store.events(id).length,0);
});

test('a connection change while preparing cannot publish a draft or retry the same daily slot',async t=>{
  const {id,service,store,options,calls}=fixture(t);
  let account='first';
  const jobs=new WorldJobs({...options,account:()=>account});
  const original=service.provider.respond;
  service.provider.respond=async req=>{account='next';return original(req);};
  await jobs.tick(undefined,'estates');
  await jobs.tick(undefined,'estates');
  assert.equal(calls.length,1);
  assert.deepEqual(store.campaignWork(id).body.drafts,[]);
});

test('an interrupted AI request cannot publish across a pending turn or retry its reserved slot',async t=>{
  const {store,id,jobs,service,calls}=fixture(t);
  jobs.configure(true,0);
  const respond=service.provider.respond;
  let request;
  service.provider.respond=async req=>{
    request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Test',command:{kind:'chat'}});
    return respond(req);
  };
  await jobs.tick();
  assert.equal(store.campaignWork(id).body.drafts.length,0);
  assert.equal(jobs.status().waiting,true);
  assert.throws(()=>jobs.check(0),/pending/);
  await jobs.tick();
  assert.equal(calls.length,1);
  assert.equal(refreshWork(store,id),null);
  const state=store.load(id);state.revision++;
  store.commit(id,{requestId:request.requestId,expectedRevision:0,state,evidence:{synthetic:true},assistant:'Test'});
  service.provider.respond=respond;
  await jobs.tick();
  assert.equal(jobs.status().revision,1);
  assert.equal(store.campaignWork(id).body.history.revision,1);
  assert.equal(store.campaignWork(id).body.drafts[0].lane,'estates');
  assert.equal(store.campaignWork(id).attempts.quests.status,'reserved');
  assert.throws(()=>jobs.configure(false,0),/superseded/);
});

test('untrusted AI output is discarded and the next job can proceed',async t=>{
  const {store,id,jobs,service}=fixture(t);
  jobs.configure(true,0);
  service.provider.respond=async()=>({toolCalls:[{name:'prepare',arguments:{newState:'forged'}}]});
  assert.equal(await jobs.tick(),'quests');
  assert.equal(await jobs.tick(),'estates');
  assert.equal(store.campaignWork(id).body.drafts.length,0);
  assert.equal(jobs.status().jobs.find(x=>x.lane==='estates').ai,'failed');
  assert.equal(store.load(id).revision,0);
});

test('reconciliation preserves known geography, quest refusals and handles a source campaign',t=>{
  const {store,id}=fixture(t);
  const s=store.load(id);
  s.known.locations=[{id:'district',name:'Dock',parentId:'city'},{id:'city',name:'Sea',parentId:'state'},{id:'state',name:'Isles'}];
  s.world.locations=[{id:'secret',name:'Private cove'}];
  s.known.quests=[{id:'closed',title:'Old task',status:'declined'}];
  const result=planWorld(s,null,{revision:0});
  assert.deepEqual(gazetteer(s.known)[0].parents,['Isles','Sea']);
  assert.doesNotMatch(JSON.stringify(result.atlas.places),/Private cove/);
  assert.equal(result.quests.brief.protected[0].id,'closed');
  assert.equal(result.quests.brief.activeCount,0);
  const imported=prepareSourceImport(sourceFixture());
  assert.ok(planWorld(imported,null,{revision:0}).maintenance.brief.coverage.privateToDM);
});

function opening(t,region='orath'){
  const {store,service,calls,options}=fixture(t);
  service.characterCatalog=loadCharacterCatalog();
  const id=service.createCampaign({name:'Isolated world review',characterName:'Meri',starterId:'wayfarer',firstAdventureId:region}).id;
  return {store,service,id,calls,jobs:new WorldJobs({...options,id})};
}

test('Day 1 workers share the chosen opening, private exits, personal balances and sight limits',async t=>{
  const {store,id,jobs,calls}=opening(t);
  const state=store.load(id),here=state.scene.locationId;
  jobs.configure(true,0);
  for(let i=0;i<5;i++)await jobs.tick();
  const [q,e,m,a,h]=calls.map(req=>JSON.parse(req.input[0].content));
  assert.equal(q.sceneEvidence,state.scene.description);
  assert.equal(q.review.opening.funding.gp,60);
  assert.equal(q.review.opening.alreadyPaid,false);
  assert.equal(q.review.opening.chapter.id,'marr');
  assert.equal(q.review.activeCount,0);
  assert.equal(q.regional.openings,undefined);
  assert.ok(q.refs.some(r=>r.path==='content/city-maps/dunwall.json'));
  assert.ok(!JSON.stringify(q).includes('adventure-templates'));
  assert.deepEqual(a.review.routes.map(r=>r.minutes),[1,14,15]);
  assert.ok(a.review.routes.every(r=>r.from===here&&!r.destinationKnown&&r.bidirectional&&r.basis));
  assert.doesNotMatch(JSON.stringify(a),/quay-glazier/);
  assert.deepEqual(m.subjects,[]);
  assert.deepEqual(e.subjects,[]);
  assert.deepEqual(m.review.candidates,marketResearch(here));
  assert.ok(m.review.candidates.every(c=>c.key.startsWith('magic-items/')&&c.mechanics.length&&c.sha256));
  const hero=h.subjects.find(a=>a.role==='player');
  assert.deepEqual(hero.currency,state.character.currency);
  assert.deepEqual(hero.inventory.map(i=>i.id),state.character.inventory.map(i=>i.id));
  assert.deepEqual(h.jobCoverage.map(j=>j.status),Array(4).fill('ready'));
  assert.ok(h.subjects.every(a=>a.knowledge.count===0));
  assert.equal(h.pendingDecision,state.pendingDecision);
  assert.equal(h.review.history.revision,0);
  assert.deepEqual(store.load(id),state);
  store.savePreferences(id,{play:{...defaultPreferences(),exclude:['War']}});
  assert.equal(jobs.status().current,false);
  assert.equal(reviewContext(store,state,'What can I do?'),'');
  assert.throws(()=>readReview(store,state,{id:'quests'}),/checked save/);
  const rebuilt=refreshWork(store,id);
  assert.equal(rebuilt.body.drafts.length,0);
  assert.equal(rebuilt.body.plan.quests.brief.opening,undefined);
});

test('all three regional openings have only their own private local routes',t=>{
  for(const region of ['arden','orath','namarra']){
    const {store,id}=opening(t,region);
    const state=store.load(id),plan=planWorld(state,null,{revision:0});
    assert.equal(plan.quests.brief.opening.id,region);
    assert.ok(plan.atlas.routes.length>0);
    assert.deepEqual(plan.atlas.routes.map(r=>r.destination).sort(),plan.quests.brief.opening.exits.map(e=>e.to).sort());
    assert.ok(plan.atlas.routes.every(r=>r.id.startsWith('v3-')));
  }
});

test('unsourced mundane supplies cannot pass as research and zero contacts forbid new candidates',async t=>{
  const {store,id,service,jobs}=opening(t);
  service.worldRepository=null;
  const fake=service.provider.respond;
  service.provider.respond=async req=>{
    const response=await fake(req);
    const args=response.toolCalls[0].arguments;
    if(args.terms)args.terms='Torch 1 cp and healer kit 5 gp';
    return response;
  };
  jobs.configure(true,0);
  for(let i=0;i<3;i++)await jobs.tick();
  assert.equal(jobs.status().jobs.find(j=>j.lane==='shops').ai,'failed');
  const s=store.load(id);
  s.world.marketSurveys=[{locationId:s.scene.locationId,scale:'village',contacts:[],at:2100}];
  const plan=planWorld(s,null,{revision:0});
  assert.deepEqual(plan.shops.brief.survey.contacts,[]);
  assert.equal(plan.shops.brief.candidates,undefined);
});

test('operating-day review reconciles a gated business and one actual seller on a fresh save',async t=>{
  const {store,service,id,jobs,calls}=opening(t);
  await seedReviewScenario(service,id);
  const initial=store.load(id);
  jobs.configure(true,1);
  for(let i=0;i<5;i++)await jobs.tick();
  const [,estates,shops,,maintenance]=calls.map(req=>JSON.parse(req.input[0].content));
  assert.equal(estates.review.coverage.outstandingBills,2);
  assert.equal(estates.review.coverage.elapsedFullShifts,0);
  const book=estates.review.accounts[0];
  assert.deepEqual(book.account.blocked,['inspection']);
  assert.equal(book.account.dueCp,15);
  assert.deepEqual(book.bills.map(b=>[b.creditorId,b.dueAt,b.payableNow]),[['dealer',3540,true],['manager',4980,false]]);
  assert.deepEqual(estates.subjects.map(a=>a.id).sort(),['dealer','manager']);
  assert.equal(book.operations.storage,0);
  assert.equal(book.balanced,true);
  assert.equal(shops.review.candidates,undefined);
  assert.deepEqual(shops.subjects.map(a=>a.id),['dealer']);
  assert.equal(shops.review.nearby[0].stock[0].priceCp,32000);
  assert.equal(shops.review.coverage.due,0);
  assert.equal(maintenance.review.history.revision,1);
  assert.equal(maintenance.review.crossChecks.shops.lots,1);
  assert.equal(maintenance.review.crossChecks.estates.outstandingBills,2);
  assert.deepEqual(store.load(id),initial);
});

test('the atlas names distant collisions without importing private locations or marking them local',t=>{
  const {store,id}=fixture(t),s=store.load(id);
  s.known.locations=[{id:'a',name:'Old Dock',region:'West'},{id:'b',name:'Old dock',region:'West'}];
  s.world.locations=[{id:'hidden',name:'Secret dock',parentId:'a'}];
  const plan=planWorld(s,null,{revision:0});
  const {issues,issueCount,omittedIssues}=plan.atlas.brief;
  assert.deepEqual([issueCount,issues.length,omittedIssues],[1,1,0]);
  assert.deepEqual(issues[0].places.map(p=>p.id).sort(),['a','b']);
  assert.ok(issues[0].places.every(p=>p.region==='West'&&!p.parents.length));
  assert.doesNotMatch(JSON.stringify(issues),/Secret dock/);
  assert.deepEqual(plan.maintenance.brief.crossChecks.localConflicts,[]);
});

test('imported estate review keeps all seven books, their keyed balances and open orders',()=>{
  const s=prepareSourceImport(sourceFixture());
  const obligations=Object.fromEntries(Array.from({length:7},(_,i)=>['ledger-'+i,{balanceCp:i+1}]));
  const orders=Object.fromEntries(Array.from({length:20},(_,i)=>['order-'+i,{id:'order-'+i,nextDay:12,status:'booked'}]));
  s.campaignDomains.estates=Object.fromEntries(Array.from({length:7},(_,i)=>['site-'+i,
    {obligations,orders,liabilitiesCp:28,receivablesCp:0}]));
  const {brief}=planWorld(s,null,{revision:0}).estates;
  const {review}=JSON.parse(fitReview({earlier:[],refs:[],subjects:[],review:brief}));
  assert.deepEqual([review.accounts.length,review.omittedAccounts],[7,0]);
  assert.equal(review.coverage.openOrders,140);
  for(const book of review.accounts){
    assert.ok(book.balanced);
    assert.deepEqual(book.unpaid.map(b=>b.id),Object.keys(obligations));
    assert.deepEqual([book.unpaidTotalCp,book.omittedBills,book.orders.length,book.omittedOrders],[28,0,20,0]);
  }
});

test('an accepted inquiry can have a deferred trip but a draft cannot defer the entire quest',async t=>{
  const {store,id,service,jobs,calls}=fixture(t),requestId=randomUUID();
  const description='ACCEPTED. '+('Evidence collected. '.repeat(10))+'Only the crossing is deferred.';
  store.beginRequest(id,{requestId,expectedRevision:0,input:'Test acceptance',command:{kind:'chat'}});
  const state=store.load(id);
  state.known.quests.push({id:'case-name',title:'Yara’s inquiry',status:'accepted',description});
  state.revision++;
  store.commit(id,{requestId,expectedRevision:0,state,evidence:{synthetic:true},assistant:'Test acceptance'});
  const respond=service.provider.respond;
  service.provider.respond=async req=>{
    const result=await respond(req);
    result.toolCalls[0].arguments.basis=calls.length===1?"Yara's inquiry stays deferred.":
      'Yara’s inquiry remains accepted. The crossing is deferred.';
    return result;
  };
  jobs.configure(true,1);
  await jobs.tick(undefined,'quests');
  await jobs.tick(undefined,'quests');
  await jobs.tick(undefined,'maintenance');
  assert.equal(calls.length,2);
  assert.equal(JSON.parse(calls[0].input[0].content).review.active.find(q=>q.id==='case-name').terms,description);
  assert.equal(store.campaignWork(id).attempts.quests.status,'failed');
  assert.deepEqual(store.campaignWork(id).body.drafts.map(d=>d.lane),['maintenance']);
  assert.equal(store.load(id).known.quests.at(-1).status,'accepted');
});

test('large ledgers keep coverage and actual deadlines inside a bounded request',()=>{
  const accounts=Array.from({length:5},(_,i)=>({id:'site'+i,due:100+i,operations:{
    assigned:Array.from({length:100},(_,j)=>({actorId:'worker'+j,role:'a'.repeat(120),dailyCp:12}))}}));
  const packet=JSON.parse(fitReview({earlier:[],refs:[],subjects:[],review:{accounts:structuredClone(accounts),coverage:{count:7,due:5}}}));
  assert.equal(packet.omittedRecords.staff,460);
  assert.equal(packet.review.omittedAccounts,2);
  assert.deepEqual(packet.review.coverage,{count:7,due:5});
  assert.deepEqual(packet.review.accounts.map(b=>b.due),[100,101,102,103,104]);
  assert.equal(accounts[0].operations.assigned.length,100);
});

test('a later revision keeps earlier reviews available for comparison without repeating obsolete terms',async t=>{
  const {jobs,id,store}=fixture(t);
  jobs.configure(true,0);
  await jobs.tick(undefined,'quests');
  const requestId=randomUUID();
  store.beginRequest(id,{requestId,expectedRevision:0,input:'Test refusal',command:{kind:'chat'}});
  const state=store.load(id);
  state.known.quests.push({id:'past',title:'Declined job',status:'declined'});
  state.revision++;
  store.commit(id,{requestId,expectedRevision:0,state,evidence:{synthetic:true},assistant:'Test refusal'});
  refreshWork(store,id);
  const context=reviewContext(store,state,'What now?');
  assert.doesNotMatch(context,/Secret-design-hook/);
  assert.match(context,/olderDraftsForComparisonOnly/);
  assert.match(context,/Declined job/);
  assert.match(readReview(store,state,{id:'quests'}).text,/Secret-design-hook/);
});

test('job controls reject unknown flags and invalid revisions',()=>{
  assert.throws(()=>checkIPC('sdnd://app/index.html','setWorldJobs',{campaignId:'abc',enabled:'true',revision:0}));
  assert.throws(()=>checkIPC('sdnd://app/index.html','checkWorldJobs',{campaignId:'abc',revision:0,roll:true}));
  assert.doesNotThrow(()=>checkIPC('sdnd://app/index.html','setWorldJobs',{campaignId:'abc',enabled:true,revision:0}));
});

async function market(t,scale='city'){
  const f=fixture(t),{store,id,service}=f,base=store.load(id);
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Synthetic market',command:{kind:'chat'}});
  const ctx={id,base,request,modern:true,openDM:true,state:structuredClone(base),content:service.content,
    evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'fixture.md'}]}};
  ctx.state.world.schemes=[];
  const here=base.scene.locationId||base.scene.id;
  const run=(event,operationId=randomUUID())=>executeDMAdjudication(service,ctx,'record_fiction',{
    eventJson:JSON.stringify(event),operationId,basis:'A verified synthetic source and actual terms.',sourceRefs:['fixture.md']});
  await run({kind:'actor',id:'dealer',name:'Rae',locationId:here,description:'Local maker',localFiction:true,visible:true});
  const survey={kind:'market_survey',locationId:here,scale,candidates:[{sellerId:'dealer',trade:'Boat builder',item:'Lamp'}]};
  const result=await run(survey);
  const shop=result.contacts[0]?.id;
  const list=async()=>{
    await run({kind:'item',id:'lamp',name:'Lamp',description:'Test light',ownerId:'dealer',quantity:1,locationId:here,localFiction:true});
    return run({kind:'market_list',id:shop,expectedRevision:0,objectId:'lamp',effect:'Cold light',priceCp:10,titleBasis:'Made by the seller',reviewDays:15});
  };
  return {...f,run,ctx,shop,here,survey,list};
}

test('a fresh dealer has finite custody, quote, actual player authorization and paired proceeds',async t=>{
  const {service,run,ctx,shop,list}=await market(t);
  await list();
  const buyer=ctx.state.character;
  const before=purseCopper(buyer);
  const buy={kind:'market_buy',id:shop,expectedRevision:1,lotId:'lamp',amountCp:10,beforeCp:before};
  await assert.rejects(run(buy),/current public/);
  await run({kind:'relationship',fromId:'dealer',toId:buyer.id,disposition:'Willing',public:true,agreement:{kind:'trade',itemId:'lamp',quantity:1,amountCp:10}});
  service.authorizeDMOperation=async()=>{throw Error('No permission');};
  await assert.rejects(run(buy),/No permission/);
  assert.equal(purseCopper(ctx.state.character),before);
  service.authorizeDMOperation=async()=>{};
  await run(buy);
  assert.equal(purseCopper(ctx.state.character),before-10);
  assert.equal(ctx.state.world.localMarkets[0].tillCp,10);
  assert.equal(ctx.state.world.objects.length,0);
  assert.equal(ctx.state.character.inventory.filter(x=>x.id==='lamp').length,1);
  await assert.rejects(run(buy),/revision/);
});

test('new local dealer deadlines stop time and bind real private turnover dice across replay',async t=>{
  const {service,run,ctx,shop,list,store,id}=await market(t);
  const {due}=await list();
  assert.throws(()=>service.elapse(ctx.state,15*1440+1,ctx),/review/);
  service.elapse(ctx.state,15*1440,ctx);
  const snapshot=structuredClone(ctx.state);
  const event={kind:'market_review',id:shop,expectedRevision:1,lotId:'lamp',expectedNextDue:due,action:'turnover',pressure:'normal',
    choices:[{kind:'withdrawal'},{kind:'reprice',priceCp:50}]};
  const result=await run(event);
  assert.ok(result.roll.face>=1&&result.roll.face<=100);
  assert.equal(ctx.evidence.rolls.at(-1).privateToDM,true);
  ctx.state=structuredClone(snapshot);
  assert.deepEqual((await run(event)).roll,result.roll);
  ctx.state=structuredClone(snapshot);
  await assert.rejects(run({...event,pressure:'deadline'}),/different|specification/i);
  assert.equal(store.events(id).length,0);
});

test('one rural survey per place, including a possible zero-contact result',async t=>{
  const {ctx,run,survey}=await market(t,'village');
  assert.ok(ctx.state.world.marketSurveys[0].draw.countFace>=1);
  await assert.rejects(run(survey),/existing survey/);
  assert.equal(ctx.evidence.rolls.length,1);
});

test('the active DM can page a pinned adventure draft, with no grant of knowledge or source authority',async t=>{
  const {store,id,service,jobs}=fixture(t);
  jobs.configure(true,0);
  await jobs.tick();
  const state=store.load(id);
  const review=readReview(store,state,{id:'quests',maxChars:20});
  assert.equal(review.nextStart,20);
  assert.deepEqual(review.sourceReferences,[]);
  assert.doesNotMatch(reviewContext(store,state,'I look around','changed-edition'),/Secret-design/);
  const requestId=randomUUID();
  let rounds=0;
  service.provider.respond=async req=>{
    const input=JSON.stringify(req.input);
    assert.match(input,/Secret-design-hook/);
    assert.equal(req.input.some(row=>row.role==='user'&&row.content==='I look for interesting work nearby.'),true);
    if(rounds++===0){
      const args={collection:'review',id:'quests',start:null,maxChars:null};
      return {id:'fixture',toolCalls:[{name:'campaign_record_read',namespace:'game',id:'read',arguments:args}],text:'',
        output:[{type:'function_call',name:'campaign_record_read',call_id:'read',arguments:JSON.stringify(args)}]};
    }
    const result=JSON.parse(req.input.find(r=>r.type==='function_call_output').output);
    assert.equal(result.advisoryOnly,true);
    assert.match(result.text,/Secret-design-hook/);
    return {id:'fixture-two',toolCalls:[],text:'Your next decision remains open.',output:[]};
  };
  const view=await service.submit({campaignId:id,requestId,expectedRevision:0,input:'I look for interesting work nearby.'},()=>{});
  assert.doesNotMatch(JSON.stringify(view),/Secret-design/);
  assert.equal(store.events(id).length,0);
  assert.deepEqual(store.load(id),state);
});

test('shipment deadlines, holds and real receipt are separate from a sale',async t=>{
  const {run,ctx,shop,here,service}=await market(t);
  const now=ctx.state.clock.day*1440+ctx.state.clock.minute;
  await run({kind:'location',id:'shed',name:'Shed',description:'A dockside shed.',localFiction:true});
  await run({kind:'item',id:'parcel',name:'Torch',description:'A cold flame',ownerId:'dealer',quantity:1,locationId:'shed',localFiction:true});
  const listing=await run({kind:'market_list',id:shop,expectedRevision:0,objectId:'parcel',priceCp:100,titleBasis:'Owned by maker',
    effect:'No heat',reviewDays:21,route:'Downriver by boat',arrival:now+30});
  const resolve={kind:'market_review',id:shop,expectedRevision:1,lotId:'parcel',expectedNextDue:listing.due,action:'arrive'};
  await assert.rejects(run(resolve),/earliest/);
  service.elapse(ctx.state,30,ctx);
  await run({...resolve,action:'hold',retryAt:now+65});
  assert.equal(ctx.state.world.localMarkets[0].lots[0].status,'incoming');
  service.elapse(ctx.state,35,ctx);
  await run({...resolve,expectedRevision:2,expectedNextDue:now+65});
  const dealer=ctx.state.world.localMarkets[0];
  assert.equal(dealer.lots[0].item.locationId,here);
  assert.equal(dealer.lots[0].status,'available');
  assert.equal(dealer.tillCp,0);
  assert.equal(dealer.nextDue,now+65+21*1440);
});

test('competing review handles cannot overwrite a newer setting, and interrupted consent can be revoked',t=>{
  const {store,id,jobs}=fixture(t);
  const prior=store.campaignWork(id);
  jobs.configure(true,0);
  assert.throws(()=>store.saveCampaignWork(id,0,prior),/superseded/);
  store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Paused',command:{kind:'chat'}});
  assert.equal(jobs.configure(false,0).enabled,false);
  assert.equal(store.pending(id).length,1);
});

test('unverified cache can be discarded without affecting accepted evidence',t=>{
  const {store,id,jobs}=fixture(t);
  jobs.configure(true,0);
  jobs.check(0);
  const baseline=store.load(id);
  store.db.prepare("UPDATE campaign_work SET body='bad' WHERE campaign_id=?").run(id);
  assert.equal(jobs.status().enabled,false);
  assert.equal(jobs.check(0).current,true);
  assert.deepEqual(store.load(id),baseline);
});
