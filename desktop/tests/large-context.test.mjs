import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {buildConversationContext,readCampaignContextTool} from '../src/conversation-context.mjs';

const input='I think it is time we get a guard and confront Orlan himself';
const sha=value=>createHash('sha256').update(value).digest('hex');
const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const response=(text,...toolCalls)=>({id:randomUUID(),text,toolCalls,output:toolCalls.length?
  toolCalls.map(c=>({type:'function_call',namespace:'game',name:c.name,arguments:JSON.stringify(c.arguments),call_id:c.id})):
  [{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
function fixture(t,respond){
  const dir=mkdtempSync(join(tmpdir(),'sdnd-size-'));
  const opts=name=>({cacheDir:join(dir,name),fetchImpl:async()=>{throw Error('Offline fixture');}});
  let store,game;
  function open(){
    store=new CampaignStore(dir);
    game=new GameService({store,content:loadBundledContent(),worldRepository:new WorldRepository(opts('world')),
      projectGuidance:new ProjectGuidance(opts('guide')),conversationMode:'open',provider:{respond},model:'fixture'});
  }
  open();
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const example=game.createCampaign({name:'Local',characterName:'Test',starterId:'fighter'});
  const state=store.load(example.id);
  state.id=randomUUID();
  state.world.actors.push({id:'old-acquaintance',name:'Jory',locationId:state.scene.locationId||state.scene.id,
    knowledge:Array.from({length:98},(_,i)=>'A personal recollection '+i+' '+('rain fell on the quay. '.repeat(110))),
    visible:true,hp:{current:11,max:11},resources:[],conditions:[{name:'poisoned',remainingRounds:2}]});
  state.known.actors.push({id:'old-acquaintance',name:'Jory'});
  return {get store(){return store;},get game(){return game;},state,restart(){store.close();open();}};
}
const build=f=>buildConversationContext({store:f.store,state:f.state,input,allowRecordPaging:true,toolChars:48000,reservedInstructionChars:19000});
const read=(f,handle,start=0,maxChars=24000)=>readCampaignContextTool({store:f.store,state:f.state,name:'campaign_record_read',
  args:{collection:handle.collection,id:handle.id,start,maxChars}});

test('a long local campaign keeps the live turn, resolves every deferred byte and never crosses campaigns or actor identities',t=>{
  const f=fixture(t),s=f.state;
  s.combat={round:2,order:[{id:'hero',initiative:13}],pendingReaction:{actorId:'hero'},index:0};
  s.scene.description='Several paragraphs of original scene evidence. '.repeat(5100);
  f.store.create(s);
  const before=structuredClone(s);
  assert.throws(()=>buildConversationContext({store:f.store,state:s,input}),{code:'CONTEXT_CURRENT_STATE_TOO_LARGE'});
  const {coverage,packet,instructions}=build(f),cur=packet.current;
  assert.equal(coverage.currentStateClipped,false);
  assert.equal(coverage.recordPaging.fields,2);
  assert.ok(JSON.stringify(packet).length+instructions.length+67000+input.length+300<=196000);
  assert.deepEqual(cur.combat,before.combat);
  assert.deepEqual(cur.character.hp,before.character.hp);
  assert.deepEqual(cur.character.resources.map(({effectiveRecovery,...r})=>r),before.character.resources);
  assert.deepEqual(cur.clock,before.clock);
  assert.deepEqual(cur.scene.markers,before.scene.markers);
  const actor=cur.presentActors.find(a=>a.id==='old-acquaintance');
  assert.equal(actor.hp.current,11);
  assert.deepEqual(actor.conditions,s.world.actors.at(-1).conditions);
  for(const [handle,value] of [[actor.knowledge,s.world.actors.at(-1).knowledge],[cur.scene.description,s.scene.description]]){
    let offset=0,body='';
    do{
      const page=read(f,handle,offset);
      assert.equal(page.privateToDM,true);
      assert.equal(page.sourceReferences[0].campaignId,s.id);
      assert.equal(page.sourceReferences[0].sha256,handle.sha256);
      body+=page.text;
      offset=page.nextStart;
    }while(offset!==null);
    assert.equal(sha(body),handle.sha256);
    assert.deepEqual(JSON.parse(body),value);
  }
  assert.deepEqual(s,before);
  s.world.actors.reverse();
  assert.equal(read(f,actor.knowledge).sourceReferences[0].sha256,actor.knowledge.sha256);
  s.world.actors=s.world.actors.filter(a=>a.id!==actor.id);
  assert.throws(()=>read(f,actor.knowledge),{code:'CONTEXT_RECORD_MISSING'});
  for(const path of [['__proto__'],['current','constructor'],['sourceImport','archive','files'],['current','party',0]])
    assert.throws(()=>read(f,{collection:'packet-field',id:JSON.stringify(path)}));
});

test('guard and Orlan reach the DM, a read survives disconnection, and retry cannot duplicate a turn',async t=>{
  const requestId=randomUUID(),calls=[];
  const f=fixture(t,async request=>{
    calls.push(request);
    if(calls.length===1){
      assert.equal(request.input.at(-1).content,input);
      const dev=request.input[0].content;
      const scene=JSON.parse(dev.slice(dev.indexOf('{'))).current;
      const {collection,id}=scene.presentActors.find(a=>a.id==='old-acquaintance').knowledge;
      assert.equal(collection,'packet-field');
      return response('',call('campaign_record_read',{collection,id,start:0,maxChars:500}));
    }
    if(calls.length===2)throw Error('disconnected');
    if(calls.length===3){
      const original=rows=>rows.map(r=>r.type==='function_call_output'?{...r,output:JSON.parse(r.output)}:r);
      assert.deepEqual(original(request.input),original(calls[1].input));
      assert.match(request.input.findLast(row=>row.type==='function_call_output').output,/personal recollection/);
      return response('',call('finish_turn',{changed:false,pendingDecision:'How would you like to proceed?'}));
    }
    return response('Where will you look for the guard?');
  });
  const campaignId=f.state.id;
  f.store.create(f.state);
  await assert.rejects(f.game.submit({campaignId,requestId,input,expectedRevision:0}),/disconnected/);
  assert.equal(f.store.pending(campaignId)[0].input,input);
  const before=f.store.requestReceipt(campaignId,requestId,'provider:open-dm:context');
  assert.ok(before.result.coverage.recordPaging.fields);
  f.restart();
  await f.game.retry({campaignId,requestId});
  await f.game.retry({campaignId,requestId});
  assert.deepEqual(f.store.requestReceipt(campaignId,requestId,'provider:open-dm:context'),before);
  assert.equal(calls.length,4);
  assert.equal(f.store.pending(campaignId).length,0);
  assert.deepEqual(f.store.history(campaignId).map(r=>r.content),[input,'Where will you look for the guard?']);
  assert.deepEqual(f.store.events(campaignId),[]);
  assert.deepEqual(f.store.load(campaignId),f.state);
});

test('long effect evidence is paged without changing a timer or rebinding it to a new condition',t=>{
  const f=fixture(t);
  const source='Historical record and effect explanation. '.repeat(7000);
  f.state.character.conditions=[{name:'poisoned',source,remainingRounds:3}];
  f.store.create(f.state);
  const cur=build(f).packet.current;
  const effect=cur.character.conditions[0];
  assert.equal(effect.remainingRounds,3);
  assert.equal(effect.name,'poisoned');
  assert.equal(read(f,effect.source).sourceReferences[0].sha256,sha(JSON.stringify(source)));
  f.state.character.conditions[0].remainingRounds=2;
  assert.throws(()=>read(f,effect.source),{code:'CONTEXT_RECORD_MISSING'});
});
