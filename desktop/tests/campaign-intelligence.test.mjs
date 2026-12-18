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
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {applicableInstructions,assembleIntelligence,changedTopics,selectIntelligence,situation,turnSignals,verifySelectedRules} from '../src/campaign-intelligence.mjs';
import {homebrewRulePin} from '../src/homebrew-rules.mjs';
import {buildConversationContext} from '../src/conversation-context.mjs';

function fixture(t,respond){
  const dir=mkdtempSync(join(tmpdir(),'sdnd-director-'));
  const store=new CampaignStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const opts=name=>({cacheDir:join(dir,name),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const worldRepository=new WorldRepository(opts('world'));
  const projectGuidance=new ProjectGuidance(opts('guide'));
  const game=new GameService({store,content:loadBundledContent(),worldRepository,projectGuidance,conversationMode:'open',provider:{respond},model:'fixture'});
  const {id}=game.createCampaign({name:'Isolated',characterName:'Arin',starterId:'fighter'});
  return {store,game,worldRepository,projectGuidance,id,state:store.load(id)};
}
const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const response=(text,...toolCalls)=>({id:randomUUID(),text,toolCalls,output:toolCalls.length?
  toolCalls.map(c=>({type:'function_call',namespace:'game',name:c.name,arguments:JSON.stringify(c.arguments),call_id:c.id})):
  [{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
const packet=request=>JSON.parse(request.input[0].content.slice(request.input[0].content.indexOf('{')));

test('retrieval signals have no action semantics and do not force an encounter or advance time',async t=>{
  const {store,state,worldRepository,projectGuidance}=fixture(t);
  const guidance=await projectGuidance.snapshot(),snapshot=await worldRepository.open();
  const original=structuredClone(state);
  const pairs=[
    ['I enter Ilarath','city'],['I meet her again','recurring'],['Who has the final say?','politics'],['I explore a ruin','exploration'],
    ['What if I attack?','combat'],['I report back to the guild','closure'],['A few weeks by caravan?','travel'],['I sleep until dawn','rest'],
    ['How much did the steward collect?','economy'],['Who gave their word before?','history'],['I find an ivory key','visual']
  ];
  for(const [input,topic] of pairs)assert.ok(turnSignals(state,input).has(topic),topic);
  const neutral=await assembleIntelligence({store,state,snapshot,guidance,input:'OOC: Would a priest simply get to decide?'});
  assert.ok(neutral.topics.has('politics'));
  assert.ok(!neutral.topics.has('city')&&!neutral.topics.has('encounter'));
  assert.ok(!turnSignals(state,'I spend the afternoon resting on the covered seat. No hit dice.').has('combat'));
  const info=await assembleIntelligence({store,state,snapshot,guidance,input:'OOC: What if a basilisk threatens me on the road?'});
  const selected=selectIntelligence(info,20000);
  const row=selected.body.reference2014.blocks.find(r=>r.key==='monsters/basilisk');
  assert.equal(row.row.name,'Basilisk');
  assert.ok(selected.sources.some(r=>r.kind==='srd-2014'&&r.key===row.key));
  assert.ok(selected.body.procedures.some(r=>r.topic==='travel'));
  assert.equal(selectIntelligence(info,500),null);
  assert.deepEqual(state,original);
  assert.deepEqual(store.events(state.id),[]);
});

test('scoped owner excerpts require an exact compatible pin and preserve independent ruleset choices',async t=>{
  const {projectGuidance,state}=fixture(t),snapshot=await projectGuidance.snapshot();
  const topics=new Set(['recurring','combat']);
  const active=applicableInstructions(snapshot,topics);
  assert.match(active.procedures.find(p=>p.topic==='recurring').text,/7\. Which specific/);
  assert.doesNotMatch(JSON.stringify(active.procedures),/\b(Valenthia|Mara|Fenar|Cirren|V)\b/);
  const stale={...snapshot,sourceReferences:snapshot.sourceReferences.map(r=>({...r,gitBlob:'a'.repeat(40)}))};
  const checked=applicableInstructions(stale,topics);
  assert.equal(checked.procedures.length,0);
  assert.equal(checked.unavailable.length,1);
  state.rules.homebrew={restRecovery:true,martialPoints:false};
  state.rules.homebrewPin=homebrewRulePin(state.rules.homebrew);
  assert.equal(verifySelectedRules(state).dawnToLongRest,true);
  assert.equal(verifySelectedRules(state).speciesLongToShortRest,true);
  assert.equal(verifySelectedRules(state).martialPoints,undefined);
  state.rules.homebrewPin.sha256='0'.repeat(64);
  assert.throws(()=>verifySelectedRules(state),{code:'RULESET_CHANGED'});
});

test('a staged arrival prompts exact private refresh without another model call and survives retry',async t=>{
  const input='I look at the people on the quay.',requestId=randomUUID();
  const responses=[],provider=async request=>{
    responses.push(request);
    if(responses.length===1){
      const p=packet(request);
      assert.equal(request.input.at(-1).content,input);
      assert.equal(p.intelligence.scope.revision,0);
      assert.ok(p.intelligence.connections);
      const event={kind:'actor',id:'new-clerk',name:'Ledger clerk',description:'A clerk in a blue apron.',motive:'A private hope.',locationId:p.current.scene.locationId||p.current.scene.id,visible:true,localFiction:true};
      return response('',call('record_fiction',{operationId:'meet',eventJson:JSON.stringify(event),basis:'Visible person.',sourceRefs:[]}));
    }
    if(responses.length===2)throw Error('network interruption');
    if(responses.length===3){
      assert.deepEqual(request.input,responses[1].input);
      assert.match(request.input.at(-1).content,/Updated private scene references/);
      return response('',call('finish_turn',{changed:true,pendingDecision:'What do you do?'}));
    }
    return response('A clerk in a blue apron looks up.');
  };
  const {game,store,id}=fixture(t,provider);
  await assert.rejects(game.submit({campaignId:id,requestId,input,expectedRevision:0}),/network interruption/);
  assert.equal(store.load(id).revision,0);
  const saved=store.requestReceipt(id,requestId,'director:scene:0');
  assert.ok(saved.spec.changes.includes('dialogue'));
  await game.retry({campaignId:id,requestId});
  await game.retry({campaignId:id,requestId});
  assert.equal(responses.length,4);
  assert.deepEqual(store.requestReceipt(id,requestId,'director:scene:0'),saved);
  assert.equal(store.events(id).length,1);
  assert.equal(store.load(id).world.actors.filter(a=>a.id==='new-clerk').length,1);
  assert.doesNotMatch(JSON.stringify(game.view(id)),/A private hope|Updated private scene references|excerptSha256/);
});

test('an optional large source may be deferred without clipping HP, conditions, rolls or player text',t=>{
  const {state,store}=fixture(t);
  const before=situation(state);
  assert.deepEqual(changedTopics(before,situation(state)),[]);
  const after={...before,place:'new-place',day:before.day+20,closures:'test-closure'};
  assert.deepEqual(changedTopics(before,after),['city','visual','closure','plans']);
  const input='What do I remember?';
  const intelligence={maxChars:7000,groups:[{key:'scope',data:{triggers:['history']},bytes:200,sources:[]},
    {key:'connections',data:{text:'a'.repeat(50000)},bytes:50000,sources:[{path:'unused'}]}]};
  const ctx=buildConversationContext({store,state,input,intelligence});
  assert.deepEqual(ctx.packet.current.character.hp,state.character.hp);
  assert.equal(ctx.input.at(-1).content,input);
  assert.deepEqual(ctx.packet.intelligence.deferred,['connections']);
  assert.equal(ctx.coverage.currentStateClipped,false);
  assert.equal(ctx.sourceReferences.some(x=>x.path==='unused'),false);
});
