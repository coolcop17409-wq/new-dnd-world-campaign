// Disposable SQLite campaigns and real scoped references. No live campaign.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';
import {livingContext} from '../src/living-world.mjs';
import {sceneLeads} from '../src/local-research.mjs';
import {prepareSourceImport,sourceCampaignView} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';

const template='content/adventure-templates/city-v1/orsaven.md',templateId='city-orsaven-v1';
const review=(id,expectedNextDue,nextDue,action='attempt')=>({kind:'review',id,action,expectedNextDue,nextDue});
const wait=minutes=>({kind:'time',minutes,description:'Actual elapsed interval in the disposable fixture.'});
const npc=(id,locationId,visible=true)=>({kind:'actor',id,name:'Test '+id,locationId,visible,description:'A Guild warden.',localFiction:true});
const speak=(speakerId,...audienceIds)=>({kind:'dialogue',speakerId,audienceIds,statement:'I need hands at the ferry today.'});
const start=(now,options={})=>({kind:'undertaking',id:'guild-plan',actorId:'warden',scope:'city',sector:'political',name:'Ferry hearings',
  goal:'Find the missing ferryman',constraint:'One ship and a rising tide',steps:2,effort:3,nextDue:now+10,templateId,template,
  plan:{means:'One skiff',knowledge:'Knows the river',participants:[],intervalMinutes:15,wakeOn:['dialogue']},...options});
const opening={kind:'opportunity',stage:'eligible',id:'guild-plan',access:'Local landing',knowledge:'Runs this ferry',
  opposition:'A tide that could swamp the skiff',firstStep:'Inspect the ferry',alternatives:'Take the bridge or leave',
  funding:'No payment requested or offered',levelMin:1,levelMax:4};
const offer={kind:'quest',undertakingId:'guild-plan',id:'ferry',title:'The ferry',description:'Investigate a missing boat.',
   status:'offered',offererId:'warden',terms:'No reward promised.'};
const q=(status,expectedStatus)=>({kind:'quest',id:'ferry',status,expectedStatus});

async function setup(t,imported=false,archive=null){
  const root=mkdtempSync(join(tmpdir(),'adv-delivery-'));
  const store=new CampaignStore(root),content=loadBundledContent();
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const worldRepository=new WorldRepository({cacheDir:join(root,'cache'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const service=new GameService({store,content,worldRepository,model:'synthetic',conversationMode:'open'});
  const id=imported?store.create(prepareSourceImport(archive??sourceFixture())).id:service.createCampaign({name:'Disposable',characterName:'Test',starterId:'fighter'}).id;
  const state=store.load(id),base=structuredClone(state);
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Test',command:{kind:'chat',conversationVersion:1}});
  const snapshot=await worldRepository.open();
  const source=(await snapshot.read(template,{sharedOnly:true,startLine:17,endLine:24})).source;
  const ctx={id,request,state,base,content,worldPin:snapshot.pin,worldSnapshot:snapshot,modern:true,openDM:true,
    evidence:{operations:[],outcomes:[],rolls:[],sources:[source]}};
  state.world.schemes=[]; // separate fixture from existing adventure
  const here=state.scene.locationId||state.scene.id;
  const reviews=[];
  service.authorizeDMOperation=async(ctx,op)=>{reviews.push(op);};
  const run=(event,refs=[template])=>executeDMAdjudication(service,ctx,'record_fiction',{
    operationId:randomUUID(),eventJson:JSON.stringify(event),sourceRefs:refs,basis:'Disposable local test.'});
  await run(npc('warden',here));
  return {ctx,run,snapshot,service,store,state,here,reviews,now:state.clock.day*1440+state.clock.minute,
    lastId:()=>ctx.state.world.events.at(-1).id,context:()=>adventureContext({state:ctx.state,snapshot})};
}

test('scoped city and regional openings, conditional tracks and refusal filtering never enroll the campaign',async t=>{
  const {state,snapshot}=await setup(t);
  const before=structuredClone(state);
  const localScene=await sceneLeads(snapshot,state);
  const packet=await adventureContext({state,snapshot,localScene});
  assert.equal(packet.preparation[0].id,templateId);
  assert.ok(packet.preparation.some(r=>r.scope==='regional'));
  assert.ok(packet.conditionalLink?.condition);
  assert.equal(packet.sourceReferences[0].path,template);
  assert.match(packet.preparation[0].excerpt,/Arrival/);
  const source=packet.sourceReferences[0];
  const exact=await snapshot.read(template,{startLine:source.startLine,endLine:source.endLine,maxChars:source.endChar-source.startChar,sharedOnly:true});
  assert.equal(packet.preparation[0].excerpt,exact.text);
  assert.deepEqual(state,before);
  state.known.quests.push({id:'refused',title:localScene.candidates[0].title,status:'declined'});
  const later=await adventureContext({state,snapshot,localScene});
  assert.equal(later.preparation.some(r=>r.id===templateId),false);
  assert.equal(later.doNotRepeat[0].id,'refused');
  assert.equal((await adventureContext({state,snapshot,localScene:{...localScene,ambiguous:true}})).preparation,undefined);
  assert.equal(await adventureContext({state:{...state,sourceImport:{}},snapshot,localScene}),undefined);
});

test('an actual witnessed opening, missed chance, introduction, offer, authorized acceptance and aftermath remain distinct',async t=>{
  const {ctx,run,now,lastId,reviews,context}=await setup(t);
  await assert.rejects(run(start(now,{templateId:'city-waymeet-v1'})),/template ID/);
  await run(start(now));
  await assert.rejects(run(start(now,{id:'other'})),/unique verified/);
  await assert.rejects(run({...opening,levelMin:10,levelMax:12}),/current party/);
  await run(opening);
  await assert.rejects(run(offer),/introduction/);
  assert.equal(ctx.state.known.quests.length,0);
  const stage=(stage,extra={})=>({kind:'opportunity',id:'guild-plan',stage,eventId:lastId(),...extra});
  await assert.rejects(run(stage('missed',{nextTrigger:'Evening bell'})),/conversation/);
  await run(speak('warden','hero'));
  const source=lastId();
  assert.equal((await context()).local[0].reviewContact,source);
  assert.equal((await context()).local[0].missed,0);
  await run(stage('missed',{nextTrigger:'At the ferry'}));
  assert.equal((await context()).local[0].missed,1);
  await assert.rejects(run(stage('introduced',{eventId:source})),/conversation/);
  await run(speak('warden','hero'));
  await run(stage('introduced'));
  assert.equal((await context()).local[0].status,'introduced');
  assert.equal(ctx.state.known.quests.length,0);
  await run(offer);
  assert.equal((await context()).local[0].status,'offered');
  assert.equal(reviews.length,0);
  await run(q('accepted','offered'));
  assert.equal(reviews[0].kind,'quest-choice');
  await run(q('active','accepted'));
  await run(q('completed','active'));
  assert.equal((await context()).reviewConsequences[0].id,'ferry');
  await assert.rejects(run(stage('consequence')),/later consequential/);
  await run(speak('warden','hero'));
  await run(stage('consequence'));
  assert.equal((await context()).reviewConsequences,undefined);
  assert.ok(!JSON.stringify(ctx.state.known).includes('guild-plan'));
});

test('review intervening deadlines in order including hidden actors, preserving failures, dependencies and checks',async t=>{
  const {run,now,ctx,service}=await setup(t);
  const source=readFileSync(new URL('../../engine/world-clock.js',import.meta.url),'utf8').replaceAll('\r\n','\n');
  assert.ok(readFileSync(new URL('../src/compiled/world-clock.mjs',import.meta.url),'utf8').endsWith('export default '+source+';\n'));
  await run({kind:'location',id:'courtyard',name:'West Court',description:'A hidden meeting place.',localFiction:true});
  await run(npc('unseen','courtyard',false));
  await run(start(now,{actorId:'unseen',check:{dc:25,modifier:0}}));
  await run(speak('warden','hero'));
  const anchor=ctx.state.world.events.at(-1).id;
  await run(start(now,{id:'other',template:undefined,templateId:undefined,triggerId:anchor,nextDue:now+15,
    plan:{...start(now).plan,dependsOn:['guild-plan']}}));
  await assert.rejects(run(wait(27)),{code:'SCHEME_REVIEW_REQUIRED'});
  // Exercise a catch-up cursor after the regular per-activity cut-off
  // separately refuses to pass through a pending choice.
  service.elapse(ctx.state,27);
  await assert.rejects(run(review('other',now+15,now+30)),{code:'SCHEME_REVIEW_REQUIRED'});
  await assert.rejects(run(review('guild-plan',now+10,now+50)),/future deadline/);
  const failed=await run(review('guild-plan',now+10,now+25));
  assert.equal(failed.reviewMinute,now+10);
  assert.equal(failed.success,false);
  assert.equal(failed.roll.source,'node_crypto_randomInt');
  assert.equal(failed.roll.visibility,'dm');
  await assert.rejects(run(review('other',now+15,now+30)),/earlier plan/);
  await run(review('other',now+15,now+30,'hold'));
  await run(review('guild-plan',now+25,now+40));
  assert.equal(ctx.evidence.rolls.length,2);
  assert.equal(service.dueSchemes(ctx.state).length,0);
  assert.equal(ctx.state.world.living.owners[1].effort,3);
  assert.ok(!JSON.stringify(ctx.state.known).includes('unseen'));
});

test('an actual new witnessed signal moves the review forward and no one else gains knowledge',async t=>{
  const {run,here,now,ctx,lastId,service}=await setup(t);
  await run(npc('scribe',here));
  await run(start(now,{check:{dc:12,modifier:1}}));
  const signal={kind:'signal',id:'guild-plan',expectedNextDue:now+10};
  await run(speak('scribe','hero'));
  await assert.rejects(run({...signal,eventId:lastId()}),/known to its lead/);
  await run(speak('scribe','warden'));
  const eventId=lastId();
  const unchanged=structuredClone(ctx.state);
  assert.equal(livingContext(ctx.state).possibleSignals[0].eventId,eventId);
  assert.deepEqual(ctx.state,unchanged);
  await run({...signal,eventId});
  assert.equal(service.dueSchemes(ctx.state)[0].nextDue,now);
  const first=await run(review('guild-plan',now,now+15));
  await assert.rejects(run({...signal,eventId,expectedNextDue:now+15}),/known to its lead/);
  assert.equal(livingContext(ctx.state).possibleSignals,undefined);
  await run({...speak('scribe','warden'),statement:'The watch now has a witness.'});
  await run({...signal,eventId:lastId(),expectedNextDue:now+15});
  const second=await run(review('guild-plan',now,now+15));
  assert.notEqual(first.roll.id,second.roll.id);
  assert.equal(ctx.evidence.rolls.length,2);
});

test('two hops require real elapsed time and a knowledgeable speaker before one local report',async t=>{
  const {run,here,now,ctx,context}=await setup(t);
  await run(npc('clerk',here));
  await run({kind:'location',id:'outpost',name:'Outpost',description:'A relay post.',localFiction:true});
  await run(npc('runner','outpost',false));
  await run(start(now,{steps:1}));
  await run(wait(10));
  const result=await run(review('guild-plan',now+10,null));
  await run({kind:'news',id:'report',sourceEventId:result.eventId,speakerId:'warden',statement:'The hearing ended.',channel:'witness',locationId:here});
  await run({kind:'dispatch',id:'to-post',newsId:'report',recipientId:'runner',mode:'road',minutes:2});
  const second={kind:'dispatch',id:'to-clerk',newsId:'report',recipientId:'clerk',mode:'guild',minutes:3,afterId:'to-post'};
  const disclose={kind:'briefing',id:'report',speakerId:'clerk'};
  await assert.rejects(run(second),/verified earlier delivery/);
  await run(wait(2));
  await run(review('to-post',now+12,null));
  await run(second);
  await assert.rejects(run(disclose),/informed speaker/);
  await run(wait(3));
  const last=await run(review('to-clerk',now+15,null));
  assert.equal(last.route.hops.length,2);
  assert.equal(last.route.hops[0].recipient,last.route.hops[1].sender);
  assert.ok((await context()).newsChannels[0].speakers.includes('clerk'));
  assert.ok(!JSON.stringify(ctx.state.known).includes('hearing ended'));
  await run(disclose);
  assert.equal(ctx.state.known.facts.at(-1).certainty,'reported');
  assert.equal(ctx.state.known.facts.at(-1).text,'The hearing ended.');
  await assert.rejects(run(disclose),/informed speaker/);
});


for (const imported of [false,true]) test((imported?'imported':'new')+' refusal follows disclosed work across titles and messengers', async t=>{
  const {run,here,ctx}=await setup(t,imported);
  await run(npc('courier',here));
  const {undertakingId,...local}=offer;
  const job={...local,terms:'Watch the red barge. No payment.'};
  await run(job);
  await run(q('declined','offered'));
  const alias={...job,id:'new-job',title:'Cargo safety',offererId:'courier',
    terms:'  WATCH  the RED barge — no payment!',description:'A new name.'};
  await assert.rejects(run({...alias,revisit:true}),/refusal/);
  assert.ok(!ctx.state.known.quests.some(q=>q.id===alias.id));
  await run({...alias,terms:'Count the blue sails. No payment.'});
  await assert.rejects(run({...alias,expectedStatus:'offered'}),/refusal/);
  await run({...local,id:'lost'});
  await run({...q('declined','offered'),id:'lost'});
  await assert.rejects(run({...local,id:'missing',title:'Lost boat'}),/refusal/);
  await run({...local,id:'music',description:'Sing at the fair.'});
  await run({...q('offered','declined'),revisit:true});
  assert.equal(ctx.state.known.quests.find(q=>q.id===job.id).status,'offered');
});

test('tracked quest refusal suppresses candidate and needs fresh authority even with a new messenger',async t=>{
  const {run,ctx,now,lastId,context,service,reviews}=await setup(t);
  await run(start(now));
  await run(opening);
  await run(speak('warden','hero'));
  await run({kind:'opportunity',id:'guild-plan',stage:'introduced',eventId:lastId()});
  await run(offer);
  await run(q('declined','offered'));
  assert.equal((await context()).doNotRepeat[0].id,'ferry');
  assert.equal((await context()).local.length,0);
  await assert.rejects(run({...q('offered','declined'),offererId:'courier'}),/refusal/);
  const reopen={kind:'opportunity',id:'guild-plan',stage:'reopen'};
  const review=service.authorizeDMOperation;
  service.authorizeDMOperation=async()=>{throw Object.assign(Error('Unrequested'),{code:'ACTION_AUTHORITY_REQUIRED'});};
  await assert.rejects(run(reopen),{code:'ACTION_AUTHORITY_REQUIRED'});
  await assert.rejects(run(q('offered','declined')),/refusal/);
  service.authorizeDMOperation=review;
  await run(reopen);
  assert.equal(reviews.at(-1).kind,'quest-choice');
  const id=ctx.request.requestId;
  ctx.request.requestId=randomUUID();
  await assert.rejects(run(q('offered','declined')),/refusal/);
  ctx.request.requestId=id;
  await run(q('offered','declined'));
  assert.equal(ctx.state.known.quests[0].status,'offered');
  assert.doesNotMatch(JSON.stringify(ctx.state.known),/guild-plan|curated_draft|Ferry hearings|Only one skiff/);
});

test('companion motivation derives from a local witness and multi-state/global threads are distinct',async t=>{
  const {run,ctx,now,here,lastId,snapshot,context}=await setup(t);
  const personal=start(now,{id:'personal',scope:'companion',sector:'personal',template:undefined,templateId:undefined});
  await run(speak('warden','hero'));
  personal.triggerId=lastId();
  await assert.rejects(run(personal),/companion/);
  const warden=ctx.state.world.actors.find(a=>a.id==='warden');
  warden.motive='Locate the local ferryman.';
  ctx.state.party.push(warden);
  ctx.state.world.actors=ctx.state.world.actors.filter(a=>a.id!=='warden');
  await run(personal);
  assert.equal((await context()).personal[0].id,'warden');
  await run(npc('ambassador',here));
  for(const [scope,templateId,slug] of [['multi-state','continental-or-c01-v1','orath-expansion'],['global','continental-gl-c01-v1','global-great-wyrms']]){
    const template='content/adventure-templates/continental-v1/'+slug+'.md';
    const exact=await snapshot.read(template,{sharedOnly:true,startLine:1,endLine:9});
    ctx.evidence.sources.push(exact.source);
    await run(start(now,{id:scope,scope,template,templateId,actorId:'ambassador'}),[template]);
    const owner=ctx.state.world.living.owners.at(-1);
    assert.equal(owner.definition.id,templateId);
    assert.equal(owner.definition.rootBlob,exact.source.gitBlob);
    assert.ok(owner.definition.packageBlob);
  }
  assert.equal(ctx.state.known.quests.length,0);
  assert.doesNotMatch(JSON.stringify(await context()),/Valenthia|Mara Venn|Fenar|Cirren/i);
  await assert.rejects(run({...opening,id:'multi-state'}),/outside the reviewed challenge/);
});


test('the real open DM and portable save retain hidden plan details while the player sees disclosed terms only',async t=>{
  const {service,store,here,now}=await setup(t);
  const id=service.createCampaign({name:'Playtest',characterName:'Test',starterId:'fighter'}).id;
  const requestId=randomUUID();
  const tool=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
  const record=(event,operationId=randomUUID())=>tool('record_fiction',{
    operationId,eventJson:JSON.stringify(event),sourceRefs:[template],basis:'Synthetic local adaptation test.'});
  const queue=[
    [tool('world_read',{path:template,startLine:17,endLine:24,startChar:null,maxChars:null})],
    [record(npc('warden',here)),record(start(now)),record(opening)],
    [record(speak('warden','hero'),'notice')],
    [record({kind:'opportunity',id:'guild-plan',stage:'introduced',eventId:requestId+':notice'}),
      record(offer),tool('finish_turn',{changed:true,pendingDecision:'What will you ask?'})],[]];
  service.provider={async respond(req){
    for(const row of req.input.filter(item=>item.type==='function_call_output')){
      const answer=JSON.parse(row.output);
      assert.notEqual(answer.ok,false,answer.message);
    }
    const toolCalls=queue.shift();
    assert.ok(toolCalls);
    return {id:randomUUID(),toolCalls,text:toolCalls.length?'':'The warden needs help at the ferry.',
      output:toolCalls.map(c=>({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)}))};
  }};
  const outcome=await service.submit({campaignId:id,requestId,expectedRevision:0,input:'I look for work around the quay.'});
  assert.equal(outcome.known.quests.find(q=>q.id==='ferry').status,'offered');
  const hidden=/guild-plan|Ferry hearings|One skiff|adventure-templates|Knows the river/;
  assert.doesNotMatch(JSON.stringify(outcome),hidden);
  const owner=store.load(id).world.living.owners[0];
  assert.equal(owner.opening.stage,'introduced');
  assert.equal(owner.questId,'ferry');
  assert.equal(owner.plan.means,'One skiff');
  const folder=mkdtempSync(join(tmpdir(),'adv-playtest-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'adventure.sdndsave');
  store.exportCampaign(id,file);
  const imported=store.importCampaign(file);
  assert.deepEqual(store.load(imported.id).world.living.owners[0],owner);
  assert.doesNotMatch(JSON.stringify(service.view(imported.id)),hidden);
  assert.equal(store.events(imported.id).length,1);
  assert.equal((await service.retry({campaignId:id,requestId})).revision,1);
  assert.equal(store.events(id).length,1);
});

test('the private opening prompt distinguishes an informed companion from a bystander without disclosing the report',async t=>{
  const {run,here,ctx,context,lastId}=await setup(t);
  await run(npc('friend',here));
  await run(npc('observer',here));
  const actor=id=>ctx.state.world.actors.find(a=>a.id===id);
  ctx.state.party.push(actor('friend'),actor('observer'));
  ctx.state.world.actors=ctx.state.world.actors.filter(a=>!['friend','observer'].includes(a.id));
  const secrets=structuredClone(ctx.state.known);
  await run(speak('warden','friend'));
  const before=structuredClone(ctx.state);
  const options=(await context()).personal;
  assert.equal(options.find(p=>p.id==='friend').privateLead.sourceEventId,lastId());
  assert.equal(options.find(p=>p.id==='observer')?.privateLead,undefined);
  assert.deepEqual(ctx.state.known,secrets);
  assert.deepEqual(ctx.state,before);
  ctx.state.character.conditions=['deafened'];
  assert.equal((await context()).personal,undefined);
});

for(const imported of [false,true])test((imported?'imported':'new')+' closures survive a quiet scene and restart, one credit per source',async t=>{
  const {ctx,run,context,here,lastId}=await setup(t,imported);
  await run(npc('clerk',here));
  for(const [id,status] of [['first','completed'],['second','failed'],['third','completed'],['other','active']]){
    const {undertakingId,...plain}=offer;
    await run({...plain,id,title:'Task '+id});
    await run({...q('accepted','offered'),id});
    await run({...q(status,'accepted'),id});
  }
  const blocked={kind:'defer_news',questId:'first',reason:'The family asked for privacy.',nextTrigger:'When the clerk reopens the quay.'};
  await run(blocked);
  await assert.rejects(run(blocked),/already recorded/);
  await assert.rejects(run({...q('completed','completed'),id:'first'}));
  ctx.state.scene.quiet=true;
  const before=structuredClone(ctx.state);
  assert.equal((await context()).closureNews.protected,true);
  assert.deepEqual(ctx.state,before);
  const dir=mkdtempSync(join(tmpdir(),'pending-news-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const reopen=()=>{
    const store=new CampaignStore(dir);
    try{ctx.state.id=randomUUID();store.create(ctx.state);}
    finally{store.close();}
    const again=new CampaignStore(dir);
    try{ctx.state=again.load(ctx.state.id);}
    finally{again.close();}
    ctx.request.requestId=randomUUID();
  };
  reopen();
  const queue=(await context()).closureNews;
  assert.deepEqual(queue.pending.map(r=>r.questId),['first','second','third']);
  assert.equal(queue.pending[0].nextTrigger,blocked.nextTrigger);
  assert.equal(queue.pending[0].reason,blocked.reason);
  assert.ok(!JSON.stringify(ctx.state.known).includes(blocked.reason));
  if(imported)assert.ok(!JSON.stringify(sourceCampaignView(ctx.state)).includes(blocked.reason));
  delete ctx.state.scene.quiet;
  const statement='The pass has reopened beyond the north ridge.';
  await run({...speak('warden','clerk'),statement});
  const sourceEventId=lastId();
  const news={kind:'news',id:'ridge',sourceEventId,speakerId:'warden',locationId:here,statement,channel:'witness',arcQuestId:'other'};
  await assert.rejects(run({...news,arcQuestId:'no-such-quest'}),/established storyline/);
  await run(news);
  await run({...news,id:'copy',speakerId:'clerk'});
  assert.ok(!JSON.stringify(ctx.state.known).includes(statement));
  assert.equal((await context()).closureNews.count,3);
  await run({kind:'briefing',id:'ridge',speakerId:'warden'});
  assert.equal((await context()).closureNews.count,2);
  assert.equal(ctx.state.world.closureNews[0].delivery.sourceEventId,sourceEventId);
  reopen();
  await run({kind:'briefing',id:'copy',speakerId:'clerk'});
  assert.equal((await context()).closureNews.count,2);
  assert.ok(ctx.state.known.facts.some(f=>f.text===statement&&f.certainty==='reported'));
  assert.ok(ctx.state.known.quests.some(q=>q.id==='other'&&q.status==='active'));
});

test('an imported local courier needs elapsed time and a present recipient, without taking over source schemes',async t=>{
  const {run,here,ctx,now,lastId,service}=await setup(t,true);
  const baseline=structuredClone(ctx.state.liveState);
  await run(npc('scribe',here));
  await run(npc('clerk',here));
  await assert.rejects(run(start(now)),/owning domains/);
  await run(speak('warden','scribe'));
  await run({kind:'news',id:'petition',speakerId:'warden',sourceEventId:lastId(),channel:'witness',locationId:here,statement:'The ferry petition arrived.'});
  await run({kind:'dispatch',id:'toward-quay',newsId:'petition',recipientId:'clerk',mode:'road',minutes:7});
  const disclose={kind:'briefing',id:'petition',speakerId:'clerk'};
  await assert.rejects(run(disclose),/informed speaker/);
  await assert.rejects(run(review('toward-quay',now+7,null)),/earliest/);
  await run(wait(7));
  assert.equal(service.dueSchemes(ctx.state)[0].id,'toward-quay');
  await run(review('toward-quay',now+7,null));
  assert.ok(!JSON.stringify(ctx.state.known).includes('petition arrived'));
  await run(disclose);
  assert.ok(ctx.state.known.facts.some(f=>f.text==='The ferry petition arrived.'));
  assert.deepEqual(ctx.state.liveState,baseline);
});

const personalWork=(actorId,now,triggerId,more={})=>({
  ...start(now,{actorId,id:'private-search',scope:'companion',sector:'personal',template:undefined,templateId:undefined,triggerId}),
  name:'PRIVATE missing book',goal:'Find the missing tide book',constraint:'Only one clerk can check the stacks',...more
});
const sayTo=(speakerId,recipient,statement)=>({kind:'dialogue',speakerId,statement,audienceIds:[recipient]});
const hireVolunteer=async f=>{
  const {run,ctx,here}=f;
  await run({...npc('reed',here),motive:'PRIVATE find my missing book'});
  const join={...sayTo('reed',ctx.state.character.id,'I would like to come with you.'),companion:'join'};
  await assert.rejects(run(join),/verified statistics/);
  await run({kind:'actor_stats',actorId:'reed',hp:{current:8,max:8},ac:11,speed:30,abilities:{str:10,dex:12,con:10,int:13,wis:12,cha:10}});
  await run(join);
  return 'reed';
};
const split=async(f,minutes=2)=>{
  const {run,ctx,here}=f,s=ctx.state;
  if(!s.known.locations.some(l=>l.id===here))s.known.locations.push({id:here,name:'Quay'});
  s.known.locations.push({id:'ridge',name:'Ridge'});
  const travel=(fromId,toId)=>run({kind:'travel',fromId,toId,minutes,actorIds:[ctx.state.character.id],
    description:'I walk alone on the local path.'});
  await travel(here,'ridge');
  return ()=>travel('ridge',here);
};

for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' companion pursues a private goal across a split, obstruction and reunion',async t=>{
    const f=await setup(t,imported),{ctx,run,context,lastId,now,service,store,reviews}=f;
    const id=imported?'mara':await hireVolunteer(f),player=ctx.state.character.id;
    const original=structuredClone(ctx.state.liveState);
    await run(sayTo('warden',id,'PRIVATE I saw your tide book on the upper shelf.'));
    const trigger=lastId(),plan=personalWork(id,now,trigger);
    assert.equal((await context()).personal.find(a=>a.id===id).privateLead.sourceEventId,trigger);
    await run(plan);
    await assert.rejects(run({...plan,id:'double'}),/existing commitment/);
    const back=await split(f);
    assert.equal((await context()).personal,undefined);
    assert.equal((await context()).initiative.find(a=>a.id===id).canMeet,false);
    await assert.rejects(run(wait(9)),/review is due in 8/);
    await run(wait(8));
    assert.equal(service.dueSchemes(ctx.state)[0].id,'private-search');
    const due=now+10;
    await run(review(plan.id,due,due+15));
    const first=lastId();
    await assert.rejects(run(review(plan.id,due,due+15)),/earliest/);
    assert.equal(ctx.state.world.living.owners[0].progress,1);
    await run(wait(15));
    ctx.state.party.find(a=>a.id===id).conditions.push('unconscious');
    await assert.rejects(run(review(plan.id,due+15,null)),/unavailable/);
    await run(review(plan.id,due+15,due+30,'hold'));
    assert.equal(ctx.state.world.living.owners[0].effort,2);
    ctx.state.party.find(a=>a.id===id).conditions=[];
    await run(wait(15));
    const result=await run(review(plan.id,due+30,null));
    assert.equal(result.status,'completed');
    assert.equal(ctx.state.world.living.owners[0].development.eventId,result.eventId);
    const disclose={...sayTo(id,player,'I found my tide book. Could you help me return it?'),developmentId:result.eventId};
    await assert.rejects(run(disclose),/present speaking/);
    const copy=store.create({...ctx.state,id:randomUUID()});
    assert.doesNotMatch(JSON.stringify(service.view(copy.id)),/PRIVATE missing book|PRIVATE I saw|PRIVATE find my/);
    ctx.state=store.load(copy.id);
    await back();
    assert.deepEqual((await context()).personal.find(a=>a.id===id).developments,[result.eventId]);
    await assert.rejects(run({...disclose,developmentId:first}),/fresh development/);
    await assert.rejects(run({...disclose,speakerId:'warden'}),/fresh development/);
    ctx.state.scene.protected=true;
    await assert.rejects(run(disclose),/compatible meeting/);
    delete ctx.state.scene.protected;
    assert.ok(!ctx.state.known.facts.some(row=>row.text.includes('my tide book')));
    const question=await run({...disclose,askPlayer:true});
    assert.equal(question.stopForDecision,true);
    await assert.rejects(run(wait(1)),/player decision/);
    ctx.evidence.outcomes=[]; // start the next reply at the same pause
    await assert.rejects(run(disclose),/fresh development/);
    assert.equal(ctx.state.known.facts.filter(row=>row.text===disclose.statement).length,1);
    assert.equal(ctx.state.known.quests.length,0);
    assert.equal(reviews.some(r=>r.kind==='companion-join'),!imported);
    assert.deepEqual(ctx.state.liveState,original);
  });

  test(label+' unaccepted terms can lapse privately and require a genuine report',async t=>{
    const f=await setup(t,imported),{ctx,run,context,lastId,now}=f;
    const {undertakingId,...plain}=offer;
    await run(plain);
    const plan=personalWork('warden',now,lastId(),{scope:'local',storyId:offer.id,onCompletion:'withdraw',steps:1});
    await run(plan);
    const back=await split(f);
    await run(wait(8));
    const result=await run(review(plan.id,now+10,null));
    assert.equal(result.withdrawnOffer,offer.id);
    const pending=(await context()).storylines.review.find(r=>r.questId===offer.id);
    assert.equal(pending.minutesSinceUpdate,10);
    assert.equal(pending.termsLapsed,true);
    assert.equal(ctx.state.known.quests[0].status,'offered');
    await assert.rejects(run(q('accepted','offered')),/lapsed/);
    await back();
    await run({...sayTo('warden',ctx.state.character.id,'Another crew took the job. My offer is withdrawn.'),developmentId:result.eventId});
    assert.equal(ctx.state.known.quests[0].status,'withdrawn');
    await assert.rejects(run(q('accepted','withdrawn')),/silently reopened/);
    assert.equal((await context()).storylines,undefined);
    assert.equal(ctx.state.world.closureNews,undefined);
  });
}

test('archived holder facts can ground a plan but private limits, refusals and another holder’s evidence cannot',async t=>{
  const archive=sourceFixture({configure({state}){
    state.domain_facts={
      note:{kind:'npc_knowledge',visibility:'private',value:{holder:'mara',statement:'PRIVATE ink mark',learning_basis:'Inspected the page.'}},
      limits:{kind:'npc_knowledge',visibility:'private',value:{holder:'mara',statement:'Do not infer.',learning_basis:'source_profile_limits'}},
      other:{kind:'npc_knowledge',visibility:'private',value:{holder:'v',statement:'The trip',learning_basis:'Direct account'}},
      job:{kind:'quest',visibility:'player_known',value:{arc:'Count the boats',status:'accepted'},disclosure:'Count the boats.'},
      refused:{kind:'quest',visibility:'player_known',value:{arc:'Count the birds',status:'declined'},disclosure:'Pass on the bird count.'}
    };
  }});
  const f=await setup(t,true,archive),{ctx,run,now,context}=f;
  const quest=status=>ctx.state.known.quests.find(q=>q.status===status);
  const activeId=quest('accepted').id;
  const initial=structuredClone(ctx.state.known);
  const plan=personalWork('mara',now,undefined,{storyId:activeId,knowledgeId:'note',steps:1});
  assert.equal((await context()).initiative[0].knowledgeId,'note');
  await assert.rejects(run({...plan,knowledgeId:'other'}),/held by this actor/);
  await assert.rejects(run({...plan,knowledgeId:'limits'}),/Profile limits/);
  await assert.rejects(run({...plan,storyId:quest('declined').id}),/Preserve refusals/);
  await assert.rejects(run({...plan,storyId:'missing'}),/open storyline/);
  await run(plan);
  await split(f);
  await run(wait(8));
  const r=await run(review(plan.id,now+10,null));
  const item=(await context()).storylines.review.find(o=>o.questId===activeId);
  assert.equal(item.developmentId,r.eventId);
  assert.equal(item.sinceImportOnly,true);
  assert.equal(item.minutesSinceUpdate,10);
  for(const key of ['facts','quests','actors'])assert.deepEqual(ctx.state.known[key],initial[key]);
  assert.equal(quest('declined').description,'Pass on the bird count.');
  assert.equal((await context()).personal,undefined);
  assert.doesNotMatch(JSON.stringify(sourceCampaignView(ctx.state)),/PRIVATE ink mark|private-search/);
  await assert.rejects(run({...plan,id:'repeat',nextDue:now+20}),/already initiated/);
});

test('consent, a private companion roll and a voluntary local departure preserve agency',async t=>{
  const f=await setup(t),{ctx,run,service,now,lastId}=f;
  const auth=service.authorizeDMOperation;
  service.authorizeDMOperation=async()=>{throw Error('No invitation');};
  await assert.rejects(hireVolunteer(f),/No invitation/);
  assert.equal(ctx.state.party.length,0);
  service.authorizeDMOperation=auth;
  const agree={...sayTo('reed','hero','I will help with the records.'),companion:'join'};
  await run(agree);
  await run(sayTo('warden','hero','This concerns the archives.'));
  await assert.rejects(run(personalWork('reed',now,lastId())),/personally witnessed/);
  await run(sayTo('warden','reed','The archives will shut at dusk.'));
  const plan=personalWork('reed',now,lastId(),{effort:1,steps:1,check:{dc:60,modifier:0}});
  await run(plan);
  await run(wait(10));
  const r=await run(review(plan.id,now+10,null));
  assert.equal(r.roll.visibility,'dm');
  assert.equal(r.status,'exhausted');
  assert.equal(r.progress,0);
  assert.equal(ctx.evidence.rolls.length,1);
  await assert.rejects(run(review(plan.id,now+10,null)));
  assert.equal(ctx.evidence.rolls.length,1);
  await run({...sayTo('reed','hero','I will remain here.'),companion:'leave'});
  assert.equal(ctx.state.party.length,0);
  assert.equal(ctx.state.world.actors.filter(a=>a.id==='reed').length,1);
  assert.equal(ctx.state.world.actors.find(a=>a.id==='reed').knowledge.at(-1).sourceEventId,r.eventId);
});

for(const imported of [false,true])test((imported?'imported':'new')+' story plan cannot revoke accepted terms or reopen a refusal',async t=>{
  for(const choice of ['accepted','declined']){
    const f=await setup(t,imported),{ctx,run,lastId,now,context}=f;
    const {undertakingId,...plain}=offer;
    await run(plain);
    const plan=personalWork('warden',now,lastId(),{scope:'local',storyId:'ferry',onCompletion:'withdraw',steps:1});
    await run(plan);
    await run(q(choice,'offered'));
    await split(f);
    await run(wait(8));
    const r=await run(review(plan.id,now+10,null));
    assert.equal(r.withdrawnOffer,undefined);
    assert.equal(ctx.state.known.quests[0].status,choice);
    if(choice==='declined')assert.equal((await context()).storylines,undefined);
    assert.equal(ctx.state.world.closureNews,undefined);
  }
});

test('a missed opening needs real contact, preserves the reason and follows the plan while the player is away',async t=>{
  const f=await setup(t),{ctx,run,now,context,lastId}=f;
  await run(start(now,{steps:1}));
  await run(opening);
  await run(speak('warden','hero'));
  const missed={kind:'opportunity',id:'guild-plan',stage:'missed',eventId:lastId(),nextTrigger:'Evening bell'};
  ctx.state.scene.quiet=true;
  await assert.rejects(run(missed),/quiet or protected/);
  delete ctx.state.scene.quiet;
  await run(missed);
  await split(f);
  await run(wait(8));
  await run(review('guild-plan',now+10,null));
  const snapshot=structuredClone(ctx.state);
  const lead=(await context()).storylines.review[0];
  assert.equal(lead.reason,'Disposable local test.');
  assert.equal(lead.nextTrigger,'Evening bell');
  assert.equal(lead.state,'completed');
  assert.equal(lead.status,'eligible');
  assert.equal(lead.missed,1);
  assert.equal((await context()).local.length,0);
  assert.deepEqual(ctx.state,snapshot);
  assert.equal(ctx.state.known.quests.length,0);
});

for(const imported of [false,true])test((imported?'imported':'new')+' away review saves once in chat and stays private after export, reload and retry',async t=>{
  const f=await setup(t,imported),{ctx,store,service,now,run,lastId}=f;
  const companion=imported?'mara':await hireVolunteer(f);
  await run(sayTo('warden',companion,'PRIVATE the keeper has a duplicate.'));
  const trigger=lastId();
  await split(f);
  const id=store.create({...ctx.state,id:randomUUID()}).id;
  const requestId=randomUUID();
  const tool=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
  const record=(event,operationId=randomUUID())=>tool('record_fiction',{
    operationId,eventJson:JSON.stringify(event),sourceRefs:[],basis:'The clerk has time to check the register while the player is away.'});
  const plan=personalWork(companion,now,trigger,{steps:1});
  const queue=[[record(plan),record(wait(8))],
    [record(review(plan.id,now+10,null),'resolve'),tool('finish_turn',{changed:true,pendingDecision:'Where next?'})],[]];
  service.provider={async respond(req){
    for(const row of req.input.filter(item=>item.type==='function_call_output')){
      const answer=JSON.parse(row.output);
      assert.notEqual(answer.ok,false,answer.message);
    }
    const toolCalls=queue.shift();
    assert.ok(toolCalls);
    return {id:randomUUID(),toolCalls,text:toolCalls.length?'':'Eight minutes pass on the ridge.',
      output:toolCalls.map(c=>({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)}))};
  }};
  const view=await service.submit({campaignId:id,requestId,expectedRevision:0,input:'I wait eight minutes on the ridge.'});
  const secret=/PRIVATE|private-search|check the register/;
  assert.doesNotMatch(JSON.stringify(view),secret);
  assert.equal(store.load(id).world.living.owners[0].development.eventId,requestId+':resolve');
  assert.equal((await service.retry({campaignId:id,requestId})).revision,1);
  assert.equal(store.events(id).length,1);
  const dir=mkdtempSync(join(tmpdir(),'companion-away-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'away.sdndsave');
  store.exportCampaign(id,file);
  const restored=store.importCampaign(file);
  const saved=store.load(restored.id);
  assert.equal(saved.world.living.owners[0].progress,1);
  assert.equal(saved.world.living.owners[0].status,'completed');
  assert.equal(saved.world.living.ledger.filter(r=>r.action==='attempt').length,1);
  assert.doesNotMatch(JSON.stringify(service.view(restored.id)),secret);
  assert.equal(saved.clock.day*1440+saved.clock.minute,now+10);
});

test('a recruited companion chooses each leg and a missed opening cannot be inferred from protected speech',async t=>{
  const f=await setup(t),{ctx,here,run,now,lastId,context}=f;
  await hireVolunteer(f);
  await run(start(now));
  await run(opening);
  ctx.state.scene.quiet=true;
  await run(speak('warden','hero'));
  const contact=lastId();
  delete ctx.state.scene.quiet;
  await assert.rejects(run({kind:'opportunity',id:'guild-plan',stage:'missed',eventId:contact,nextTrigger:'Evening bell'}),/conversation/);
  assert.equal((await context()).local[0].reviewContact,undefined);
  ctx.state.known.locations.push({id:'pier',name:'Pier'});
  const step={kind:'travel',fromId:here,toId:'pier',description:'Walk to the pier.',minutes:2,actorIds:['hero','reed']};
  await assert.rejects(run(step),/willing to travel this leg/);
  await run({kind:'relationship',fromId:'reed',toId:'hero',disposition:'I will come this far.',public:true,
    agreement:{kind:'travel',destinationId:'pier'}});
  await run(step);
  assert.equal(ctx.state.party[0].locationId,'pier');
  assert.equal(ctx.state.world.localAgreements['reed:travel'],undefined);
});

test('an imported companion opening can be introduced and refused without importing a template or changing a source scheme',async t=>{
  const f=await setup(t,true),{ctx,now,lastId,context,run}=f;
  const baseline=structuredClone(ctx.state.campaignDomains.schemes);
  await run(sayTo('warden','mara','The tide record is missing.'));
  const personal=personalWork('mara',now,lastId());
  await run(personal);
  await run({...opening,id:personal.id});
  await run(sayTo('mara','v','I need help finding the tide record.'));
  assert.equal((await context()).localOpenings[0].reviewContact,lastId());
  await run({kind:'opportunity',id:personal.id,stage:'introduced',eventId:lastId()});
  await run({...offer,undertakingId:personal.id,offererId:'mara'});
  await run(q('declined','offered'));
  assert.equal((await context()).refused[0].id,'ferry');
  assert.equal((await context()).localOpenings,undefined);
  await run(wait(10));
  await run(review(personal.id,now+10,now+25));
  assert.equal(ctx.state.known.quests[0].status,'declined');
  assert.deepEqual(ctx.state.campaignDomains.schemes,baseline);
});

test('a credible courier can deliver a privately withdrawn offer to the player without the absent lead',async t=>{
  const f=await setup(t,true),{ctx,now,lastId,run}=f;
  const {undertakingId,...plain}=offer;
  await run(plain);
  const job=personalWork('warden',now,lastId(),{scope:'local',storyId:offer.id,steps:1,onCompletion:'withdraw'});
  await run(job);
  await split(f);
  await run(npc('courier','ridge'));
  await run(wait(8));
  const r=await run(review(job.id,now+10,null));
  const news={kind:'news',id:'change',sourceEventId:r.eventId,speakerId:'warden',arcQuestId:offer.id,channel:'witness',
    locationId:f.here,statement:'The warden has withdrawn the ferry job.'};
  await run(news);
  await run({kind:'dispatch',id:'express',newsId:'change',recipientId:'courier',mode:'road',minutes:4});
  await run(wait(4));
  await run(review('express',now+14,null));
  assert.equal(ctx.state.known.quests[0].status,'offered');
  await run({kind:'briefing',id:'change',speakerId:'courier'});
  assert.equal(ctx.state.known.quests[0].status,'withdrawn');
  assert.equal(ctx.state.known.facts.at(-1).certainty,'reported');
  assert.equal(ctx.state.known.facts.at(-1).speakerId,'courier');
});

for(const imported of [false,true])test((imported?'imported':'new')+' neglect clock rotates blocked stories, rechecks changes and never postpones a real deadline',async t=>{
  const f=await setup(t,imported),{ctx,run,now,context,lastId,store}=f;
  const {undertakingId,...plain}=offer;
  for(let i=0;i<7;i++)await run({...plain,id:'job-'+i,title:'Book '+i});
  const plan=personalWork('warden',now,lastId(),{scope:'local',storyId:'job-6',steps:1,onCompletion:'withdraw'});
  await run(plan);
  await run(wait(1));
  const leads=async()=> (await context()).storylines;
  assert.equal((await leads()).count,7);
  const defer={kind:'defer_story',questId:'job-0',expectedStatus:'offered',reason:'PRIVATE ferry is blocked',nextTrigger:'Check at the next crossing.',nextCheck:now+6};
  await assert.rejects(run({...defer,nextCheck:now}),/future review/);
  await run(defer);
  await assert.rejects(run(defer),/pending reminder/);
  assert.ok((await leads()).review.some(r=>r.questId==='job-6'));
  await run({...defer,questId:'job-1'});
  await run({...defer,questId:'job-6',nextCheck:now+40});
  assert.equal((await leads()).postponed,3);
  const copy=store.create({...ctx.state,id:randomUUID()});
  ctx.state=store.load(copy.id);
  assert.equal((await leads()).nextCheck,now+6);
  await run({...q('accepted','offered'),id:'job-1'});
  assert.equal((await leads()).postponed,2);
  await run(wait(6));
  assert.equal((await leads()).review[0].reason,defer.reason);
  assert.equal((await leads()).review[0].reviewDue,now+6);
  await assert.rejects(run(wait(4)),/due in 3/);
  await run(wait(3));
  await run(review(plan.id,now+10,null));
  assert.equal((await leads()).review[0].termsLapsed,true);
  assert.equal((await leads()).postponed,undefined);
  assert.doesNotMatch(JSON.stringify(ctx.state.known),/PRIVATE ferry/);
});

test('all pinned template packages resolve and the two reviewed cities expose usable neutral text only',async t=>{
  const {adventureCatalogue}=await import('../src/scene-index.mjs');
  const {ctx}=await setup(t);
  const snap=ctx.worldSnapshot,registry=await adventureCatalogue(snap);
  assert.equal(registry.templates.length,123);
  for(const candidate of registry.templates){
    const p=await registry.packageFor(candidate);
    assert.equal(p.verified,true,candidate.id);
    if(!['city-harrowdelve-v1','city-gorvath-v1'].includes(candidate.id))continue;
    for(const path of [p.packagePath,candidate.source.path,...p.dependencies]){
      assert.ok(!path.includes('companion-v1'));
      const doc=await snap.document(registry.entries.get(path),true);
      assert.ok(doc.text.trim().length>100);
      if(path===p.packagePath&&candidate.id==='city-harrowdelve-v1'){
        assert.match(doc.text,/Centerbridge Exchange/);
        assert.doesNotMatch(doc.text,/mara-convergence|companion-v1/);
      }
    }
  }
});

test('Orsaven routine leads follow verified access and local decisions without seeding another save',async t=>{
  const {quayPilot,simulationStatus}=await import('../src/simulation-status.mjs');
  const {ctx}=await setup(t);
  const a=ctx.state,b=structuredClone(a),before=structuredClone(b);
  const initial=quayPilot(a);
  assert.equal(initial.route.minutes,5);
  assert.ok(initial.leads.some(r=>r.id==='nessa-reed'));
  assert.ok(initial.leads.some(r=>r.id==='orlan-voss'));
  assert.ok(initial.leads.some(r=>r.id==='tammel-vane'));
  a.world.actors.find(r=>r.id==='tammel-vane').absent=true;
  assert.ok(!quayPilot(a).leads.some(r=>r.id==='tammel-vane'));
  a.world.routeAccess={[initial.route.from+'->'+initial.route.to]:{blocked:true}};
  assert.equal(quayPilot(a),undefined);
  assert.deepEqual(quayPilot(b),initial);
  assert.deepEqual(b,before);
  assert.equal(quayPilot({...b,sourceImport:{}}),undefined);
  b.world.schemes=[{id:'later',nextDue:8012},{id:'sooner',nextDue:7121}];
  assert.equal(simulationStatus(b).nextReview,7121);
});
