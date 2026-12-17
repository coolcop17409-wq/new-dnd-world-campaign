import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {buildConversationContext,readCampaignContextTool} from '../src/conversation-context.mjs';
import {pendingRollText} from '../src/renderer/turn-presentation.ts';
import {playerSheetChanges,publicRollRecord} from '../src/roll-record.mjs';
import {beginTurnTiming,timeTool,redactedDiagnostics} from '../src/turn-diagnostics.mjs';
import {fixtureAuthority,fixtureCall,fixtureTools,fixtureMessage,assertFixtureResults} from '../scripts/open-dm-fixture-helpers.mjs';

const purpose='Balance on the slick quay stones';
const command='I try to balance on the slick stones.';
const input='I rolled 2, 17';
const output='You find your footing. What do you do next?';
const roll={purpose,mode:'advantage',sides:20,count:2,modifier:3,dc:14,visibility:'public'};
function setup(t) {
  const root=mkdtempSync(join(tmpdir(),'solo-roll-test-')), dir=join(root,'save');
  const store=new CampaignStore(dir),responses=[];
  t.after(()=>{store.close();rmSync(root,{force:true,recursive:true});});
  const provider={async respond(req){
    const approval=fixtureAuthority(req,text=>text===command);
    if(approval)return approval;
    assertFixtureResults(req.input);
    // Even a draft arriving before a tool call must remain private.
    req.onDelta?.('SECRET interim provider draft');
    assert.ok(responses.length,'Unexpected extra DM call');
    return responses.shift()(req);
  }};
  const game=new GameService({store,content:loadBundledContent(),conversationMode:'open',model:'synthetic',provider,
    worldRepository:new WorldRepository({cacheDir:join(root,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}})});
  const id=game.createCampaign({name:'Disposable',characterName:'Ari',starterId:'fighter',delegateDice:false}).id;
  const actorId=store.load(id).character.id;
  const base={basis:'An actual attempt to balance on slippery stones.',sourceRefs:[]};
  responses.push(()=>fixtureTools([fixtureCall('roll_dice',{...base,operationId:'balance',actorId,...roll})]));
  responses.push(({input})=>{
    const report=JSON.parse(input.find(r=>r.type==='function_call_output'&&r.call_id==='roll_dice').output);
    assert.deepEqual(report.faces,[2,17]);
    const event={kind:'attempt',actorId,description:'Find footing on the quay.',outcome:'succeeded',rollIds:[report.id]};
    return fixtureTools([fixtureCall('record_fiction',{...base,operationId:'observed',eventJson:JSON.stringify(event)}),
      fixtureCall('finish_turn',{pendingDecision:'What do you do next?',changed:true})]);
  });
  responses.push(()=>fixtureMessage(output));
  const stream=[];
  const submit=(input,requestId)=>game.submit({campaignId:id,input,requestId,expectedRevision:0},(value,meta)=>stream.push({value,...meta}));
  return {store,dir,id,game,submit,stream};
}

test('manual advantage keeps the prompt and exact reply in chat, search and future context after restart',async t=>{
  const {store,dir,id,game,submit,stream}=setup(t);
  const requestId=randomUUID(),reply=randomUUID();
  await assert.rejects(submit(command,requestId),{code:'PLAYER_ROLL_REQUIRED'});
  const pending=game.view(id).pending[0];
  assert.equal(pending.requiredRoll.originalPurpose,purpose);
  assert.equal(pending.requiredRoll.mode,'advantage');
  assert.match(pendingRollText(pending),/Balance on the slick quay stones.*2d20.*DC 14.*advantage.*higher d20/);
  assert.doesNotMatch(pendingRollText(pending),/purpose-[a-f0-9]/);
  await assert.rejects(submit('I rolled 2, 80',randomUUID()),{code:'PLAYER_ROLL_REQUIRED'});
  assert.deepEqual(store.searchTranscript(id,'I rolled'),[]);
  const view=await submit(input,reply);
  assert.deepEqual(stream.filter(x=>x.value).map(x=>[x.phase,x.value]),[['saved',output]]);
  assert.equal(view.revision,1);
  const [record]=view.transcript.at(-1).publicRolls;
  assert.deepEqual(record,{purpose,count:2,sides:20,modifier:3,mode:'advantage',faces:[2,17],total:20,dc:14,result:'Success',source:'player_reported'});
  assert.deepEqual(view.transcript.slice(-3).map(x=>x.content),[command,input,output]);
  await submit(input,reply);
  assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
  const report=redactedDiagnostics(store,id,'test').turns[0];
  assert.equal(report.transcriptMessages,3);
  assert.equal(report.timing.attempts,2);
  assert.ok(Number.isInteger(report.timing.firstMeaningfulTextMs));
  assert.ok(report.timing.verifiedCompletionMs>=report.timing.firstMeaningfulTextMs);
  assert.doesNotMatch(JSON.stringify(report),/SECRET|slick|I rolled/);
  const reopened=new CampaignStore(dir,{readOnly:true});
  try {
    const state=reopened.load(id);
    const [bubble]=reopened.searchTranscript(id,'I ROLLED 2, 17');
    assert.equal(bubble.content,input);
    assert.equal(bubble.parentRequestId,requestId);
    assert.equal(bubble.requestId,reply);
    assert.deepEqual(reopened.history(id,2).map(x=>x.content),[command,output]);
    const history=reopened.historyForDM(id,2);
    assert.ok(history[0].content.startsWith(command));
    assert.ok(history[0].content.endsWith(input));
    const read=(name,args)=>readCampaignContextTool({store:reopened,state,name,args});
    const hit=read('campaign_history_search',{query:input,limit:1}).rows[0];
    assert.equal(hit.text,history[0].content);
    assert.equal(read('campaign_history_read',{sequence:hit.sequence}).text,history[0].content);
    assert.ok(JSON.stringify(buildConversationContext({store:reopened,state,input:'What did I roll?',model:'test'}).input).includes(input));
  } finally {reopened.close();}
});

test('old opaque prompts recover their readable reason and disadvantage without changing their identity',()=>{
  const hash='purpose-'+'a'.repeat(32),request={requiredRoll:{purpose:hash,sides:20,count:2,modifier:3,dc:14},
    error:{message:'Player roll required: Balance on the slick quay stones, 2d20+3, DC 14 with disadvantage. Reply with your actual die faces in chat.'}};
  const prompt=pendingRollText(request);
  assert.match(prompt,/Balance on the slick quay stones.*2d20.*disadvantage.*lower d20/);
  assert.equal(request.requiredRoll.purpose,hash);
  delete request.error;
  assert.ok(!pendingRollText(request).includes(hash));
});

test('roll records omit private rolls, private causes, unverified totals and irrelevant sheet data',()=>{
  const valid={...roll,faces:[2,17],total:20,source:'node_crypto_randomInt',basis:'secret',actorId:'secret'};
  const visible=publicRollRecord([valid,{...valid,total:22},{...valid,purpose:'scheme-secret'},
    {...valid,visibility:'dm'},{...valid,privateToDM:true},{...valid,visibility:undefined}]);
  assert.equal(visible.length,1);
  assert.ok(!JSON.stringify(visible).includes('secret'));
  const before={id:'hero',hp:{current:5,max:10},resources:[],level:1,spells:[]};
  const after={...before,hp:{current:10,max:15},level:2,knowledge:'secret',spells:[{id:'m',name:'Magic Missile'}],
    resources:[{id:'a',name:'Sorcery Points',current:2,max:2},{id:'b',name:'secret',privateToDM:true,current:1,max:1}]};
  assert.deepEqual(playerSheetChanges(before,after),[
    {name:'Level',before:'1',after:'2'},{name:'HP',before:'5/10',after:'10/15'},
    {name:'Sorcery Points',before:null,after:'2/2'},{name:'Added spell',before:null,after:'Magic Missile'}]);
});

test('local timing separates repeated reads and image work and never presents activity as text',async t=>{
  const {store,id}=setup(t),requestId=randomUUID();
  const request=store.beginRequest(id,{requestId,expectedRevision:0,input:'secret',command:{kind:'chat',conversationVersion:1}});
  const timing=beginTurnTiming(store,id,request,()=>{});
  timing.onDelta('draft',{phase:'composing'});
  await timeTool({request},'search_visuals',()=>new Promise(resolve=>setTimeout(resolve,10)));
  for(const index of [1,2])store.receipt(id,requestId,'tool:open-dm:'+index,
    {name:'campaign_history_search',callId:String(index),arguments:{query:'secret'}},()=>({readOnly:true}));
  const baseline=store._exportPayload(id);
  timing.finish(false);
  assert.deepEqual(store._exportPayload(id),baseline);
  const report=redactedDiagnostics(store,id,'test').turns[0];
  assert.equal(report.repeatedReads,1);
  assert.equal(report.timing.firstMeaningfulTextMs,null);
  assert.equal(report.timing.verifiedCompletionMs,null);
  assert.ok(report.timing.imageToolMs>0);
  assert.ok(!JSON.stringify(report).includes('secret'));
});
