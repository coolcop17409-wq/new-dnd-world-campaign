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

async function setup(t){
  const root=mkdtempSync(join(tmpdir(),'adv-delivery-'));
  const store=new CampaignStore(root),content=loadBundledContent();
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const worldRepository=new WorldRepository({cacheDir:join(root,'cache'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const service=new GameService({store,content,worldRepository,model:'synthetic',conversationMode:'open'});
  const id=service.createCampaign({name:'Disposable',characterName:'Test',starterId:'fighter'}).id;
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
