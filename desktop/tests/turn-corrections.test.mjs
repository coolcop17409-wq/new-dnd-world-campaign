// Temporary SQLite campaigns with scripted model decisions. No live gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';

const message='**Caution:** Dellen keeps watch for Orlan while Rue closes both shutters in succession. You then operate the wheel.';
const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const reply=(...toolCalls)=>({id:randomUUID(),text:'',toolCalls,output:toolCalls.map(c=>({
  type:'function_call',name:c.name,namespace:c.namespace,arguments:JSON.stringify(c.arguments),call_id:c.id
}))});
const say=text=>({text,toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
const finish=(changed=true)=>call('finish_turn',{changed,pendingDecision:'What do you do next?'});
const fiction=(operationId,event)=>call('record_fiction',{operationId,eventJson:JSON.stringify(event),basis:'Synthetic scene at the pressure controls.',sourceRefs:[]});
const mechanism=(operationId,step)=>call('resolve_action',{operationId,basis:'The player operates the lower wheel.',dc:null,
  commandJson:JSON.stringify({kind:'action',actionId:'mechanism',options:{step}})});
const attempt=subjectId=>fiction('operate',{kind:'attempt',actorId:'hero',description:'Try the control.',outcome:'uncertain',subjectId});
const watch=()=>fiction('watch',{kind:'attempt',actorId:'dellen-saye',description:'Keep watch for Orlan.',outcome:'uncertain',subjectId:'orlan-voss'});
const shutter=side=>fiction('shutter-'+side,{kind:'shutter',actorId:'rue-alken',side});
const consent=()=>fiction('agree',{kind:'relationship',fromId:'rue-alken',toId:'hero',public:true,disposition:'Willing to close both shutters.',agreement:{kind:'help',scope:'shutters'}});
const checks=rows=>rows.filter(x=>x.operationId.startsWith('authority:'));

function fixture(t,prepare=()=>{}) {
  const dir=mkdtempSync(join(tmpdir(),'sdnd-correction-'));
  const content=loadBundledContent(),rounds=[],reviews=[],decisions=[];
  const provider={async respond(request){
    if(request.tools.length===1&&request.tools[0].name==='review_player_authority'){
      const packet=JSON.parse(request.input[0].content);
      assert.equal(packet.currentPlayerMessage,message);
      reviews.push(packet.proposedOperation);
      const decision=decisions.shift()||'authorized';
      return reply(call('review_player_authority',{decision,playerQuote:message,previousQuestionQuote:null,
        finding:'Synthetic permission finding.',clarification:decision==='authorized'?null:'Which control did you intend?'}));
    }
    const next=rounds.shift();
    assert.ok(next,'Unexpected model request');
    if(next instanceof Error)throw next;
    return typeof next==='function'?next(request):next;
  }};
  const worldRepository=new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  let store,game;
  function open(){
    store=new CampaignStore(dir);
    game=new GameService({store,content,provider,worldRepository,model:'fixture',conversationMode:'open'});
  }
  open();
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const initial=game.createCampaign({name:'Fixture',characterName:'Test',starterId:'fighter'});
  const state=store.load(initial.id),id=state.id=randomUUID(),requestId=randomUUID();
  state.scene={id:'desktop.glasshouse.lens-chamber',mapId:'lens-chamber',name:'Lens chamber',description:'Synthetic scene',
    approximate:false,gridSize:40,feetPerCell:5,markers:[{id:'hero',name:'Test',x:240,y:240,visible:true}]};
  for(const actor of state.world.actors.filter(a=>a.locationId===state.scene.id)){
    actor.visible=true;
    state.known.actors.push({id:actor.id,name:actor.name});
  }
  prepare(state);
  store.create(state);
  return {id,dir,requestId,rounds,reviews,decisions,get store(){return store;},get game(){return game;},
    receipts:()=>store.receipts(id,requestId),state:()=>store.load(id),
    submit:()=>game.submit({campaignId:id,expectedRevision:0,input:message,requestId}),
    retry:()=>game.retry({campaignId:id,requestId}),restart(){store.close();open();}};
}

test('a different correction after local rejection gets its own exact review and resumes once after restart',async t=>{
  const f=fixture(t);
  f.rounds.push(reply(watch(),attempt('missing-control')),reply(attempt('orlan-voss')),new Error('offline after correction'));
  await assert.rejects(f.submit(),/offline after correction/);
  assert.equal(f.state().revision,0);
  const prior=checks(f.receipts());
  assert.equal(prior.length,2);
  assert.equal(prior[0].spec.proposal.changes.subjectId,'missing-control');
  assert.equal(prior[1].spec.proposal.changes.subjectId,'orlan-voss');
  assert.equal(f.store.pending(f.id)[0].input,message);
  f.restart();
  f.rounds.push(reply(finish()),say('The control resists.'));
  await f.retry();
  await f.retry();
  assert.equal(f.reviews.length,2);
  assert.deepEqual(checks(f.receipts()),prior);
  assert.deepEqual(f.state().world.attempts.map(row=>row.actorId),['dellen-saye','hero']);
  const events=f.store.events(f.id);
  assert.equal(events.length,1);
  assert.equal(events[0].evidence.authorityReviews.length,1);
  assert.equal(events[0].evidence.authorityReviews[0].receiptId,prior[1].operationId);
  assert.deepEqual(f.store.history(f.id).map(x=>x.content),[message,'The control resists.']);
});

const lastResult=request=>JSON.parse(request.input.findLast(x=>x.type==='function_call_output').output);
const lookout=()=>call('roll_dice',{operationId:'lookout-check',actorId:'dellen-saye',purpose:'watch for movement',sides:20,count:1,modifier:0,dc:11,mode:'normal',visibility:'public',basis:'Synthetic lookout check',sourceRefs:[]});

test('watch, shutters and wheel recover in chat without changing an earlier roll or acting twice',async t=>{
  const f=fixture(t);
  f.rounds.push(reply(lookout(),watch(),consent()),reply(mechanism('turn-wheel','turn')),
    reply(mechanism('turn-wheel','vent')),request=>{
      const failure=lastResult(request);
      assert.equal(failure.applied,false);
      assert.match(failure.instruction,/shutter/);
      return reply(shutter('left'),shutter('right'));
    },reply(mechanism('turn-wheel','vent')),new Error('connection lost'));
  await assert.rejects(f.submit(),/connection lost/);
  const before=f.receipts();
  const dice=before.filter(r=>r.operationId.startsWith('dice:'));
  assert.equal(dice.length,1);
  assert.equal(dice[0].result.source,'node_crypto_randomInt');
  assert.equal(f.state().revision,0);
  assert.equal(f.reviews.length,2);
  f.restart();
  f.rounds.push(reply(mechanism('turn-wheel','vent')),reply(mechanism('turn-wheel','lift-active')),request=>{
    assert.equal(lastResult(request).code,'OPERATION_COLLISION');
    return reply(mechanism('turn-wheel','vent'),mechanism('wheel-two','vent'));
  },reply(finish()),say('The wheel turns.'));
  await f.retry();
  await f.retry();
  const rows=f.receipts(),state=f.state(),m=state.world.mechanism;
  assert.equal(f.reviews.length,3);
  for(const previous of before)assert.deepEqual(rows.find(r=>r.operationId===previous.operationId),previous);
  assert.deepEqual(rows.filter(r=>r.operationId.startsWith('dice:')),dice);
  assert.deepEqual(m.history.map(r=>[r.kind,r.actorId]),[['cover-left','rue-alken'],['cover-right','rue-alken'],['vent',undefined],['vent',undefined]]);
  assert.deepEqual(state.scene.markers.map(r=>[r.id,r.x,r.y]),[['hero',600,400],['rue-alken',640,80]]);
  assert.deepEqual(m.covered,{left:true,right:true});
  assert.equal(m.ventActions,2);
  assert.equal(m.pressureActive,false);
  assert.equal(m.prismRemoved,false);
  assert.equal(m.hazard,null);
  assert.equal(state.world.playerActionSequence,2);
  assert.equal(state.revision,1);
  assert.equal(f.store.pending(f.id).length,0);
  assert.equal(f.store.events(f.id).length,1);
  assert.equal(f.store.history(f.id)[0].content,message);
});

test('a request for clarification cannot be turned into permission by changing the rejected proposal',async t=>{
  const f=fixture(t);
  f.decisions.push('clarify');
  f.rounds.push(reply(attempt('missing-control')),reply(attempt('orlan-voss')),request=>{
    assert.equal(lastResult(request).code,'ACTION_AUTHORITY_REQUIRED');
    return reply(finish(false));
  },say('Which control did you intend?'));
  await f.submit();
  assert.equal(f.reviews.length,1);
  assert.equal(f.state().revision,0);
  assert.equal(f.store.events(f.id).length,0);
});

test('an unauthorized correction cannot fall back to the earlier authorized but invalid step',async t=>{
  const f=fixture(t);
  f.decisions.push('authorized','declined');
  f.rounds.push(reply(attempt('missing-control')),reply(attempt('orlan-voss')),reply(attempt('missing-control')),request=>{
    assert.equal(lastResult(request).code,'ACTION_AUTHORITY_REQUIRED');
    return reply(finish(false));
  },say('Which control did you intend?'));
  await f.submit();
  assert.equal(f.reviews.length,2);
  assert.equal(f.state().revision,0);
});

test('a player request alone cannot move Rue or substitute the player at her control',async t=>{
  const f=fixture(t);
  const wrong=mechanism('wrong','cover-left');
  wrong.arguments.commandJson=JSON.stringify({kind:'action',actionId:'mechanism',options:{step:'cover-left',actorId:'rue-alken'}});
  f.rounds.push(reply(shutter('left')),request=>{
    assert.match(lastResult(request).message,/agree/);
    return reply(wrong);
  },request=>{
    assert.equal(lastResult(request).code,'HELPER_REQUIRED');
    throw new Error('disconnected');
  });
  await assert.rejects(f.submit(),/disconnected/);
  f.restart();
  f.rounds.push(reply(finish(false)),say('Rue has yet to agree.'));
  await f.retry();
  assert.equal(f.state().revision,0);
  assert.equal(f.reviews.length,0);
});

const skill=skillId=>call('resolve_action',{operationId:'check',dc:10,basis:'A delegated skill check in the fixture.',
  commandJson:JSON.stringify({kind:'action',actionId:'check',skillId})});
const diceRows=f=>f.receipts().filter(row=>row.operationId.startsWith('dice:'));

for(const when of ['before draw','after draw','after checkpoint']){
  test('a corrected check resumes without losing or repeating a roll on disconnect '+when,async t=>{
    const f=fixture(t,state=>{state.authority.delegateDice=true;});
    const draw=f.game.draw.bind(f.game);
    f.game.draw=(...args)=>{
      if(when==='before draw')throw new Error('disconnected');
      const result=draw(...args);
      if(when==='after draw')throw new Error('disconnected');
      return result;
    };
    f.rounds.push(reply(skill('invalid-skill')),reply(skill('athletics')));
    if(when==='after checkpoint')f.rounds.push(new Error('disconnected'));
    await assert.rejects(f.submit(),/disconnected/);
    const dice=diceRows(f);
    assert.equal(dice.length,when==='before draw'?0:1);
    f.restart();
    f.rounds.push(reply(finish()),say('The check resolves.'));
    await f.retry();
    await f.retry();
    assert.equal(f.reviews.length,2);
    assert.equal(diceRows(f).length,1);
    assert.equal(diceRows(f)[0].result.source,'node_crypto_randomInt');
    if(dice.length)assert.deepEqual(diceRows(f),dice);
    assert.equal(f.state().revision,1);
    assert.equal(f.store.events(f.id).length,1);
  });
}

test('a failed step that already drew dice cannot change the stakes or the skill',async t=>{
  const f=fixture(t,state=>{state.authority.delegateDice=true;});
  const draw=f.game.draw.bind(f.game);
  f.game.draw=(...args)=>{
    draw(...args);
    throw Object.assign(new Error('fixture failure after the draw'),{code:'INVALID_ACTION'});
  };
  const alteredDC=skill('athletics');
  alteredDC.arguments.dc=3;
  f.rounds.push(reply(skill('athletics')),reply(skill('perception')),request=>{
    assert.equal(lastResult(request).code,'OPERATION_COLLISION');
    return reply(alteredDC);
  },request=>{
    assert.equal(lastResult(request).code,'OPERATION_COLLISION');
    return reply(finish(false));
  },say('The original check remains unresolved.'));
  await f.submit();
  assert.equal(diceRows(f).length,1);
  assert.equal(diceRows(f)[0].result.dc,10);
  assert.equal(f.reviews.length,1);
  assert.equal(f.state().revision,0);
});


test('a different type of step under an existing ID is recoverable after restart',async t=>{
  const f=fixture(t);
  f.rounds.push(reply(attempt('missing-control')),reply(mechanism('operate','vent')),request=>{
    assert.equal(lastResult(request).code,'OPERATION_COLLISION');
    throw new Error('disconnected');
  });
  await assert.rejects(f.submit(),/disconnected/);
  f.restart();
  f.rounds.push(reply(finish(false)),say('Which control?'));
  await f.retry();
  assert.equal(f.reviews.length,1);
  assert.equal(f.state().revision,0);
});

test('general help or withdrawn consent cannot operate the shutters',async t=>{
  const f=fixture(t);
  const generic=fiction('lookout-help',{kind:'relationship',fromId:'rue-alken',toId:'hero',public:true,disposition:'Willing to watch.',agreement:{kind:'help'}});
  const withdraw=fiction('withdraw',{kind:'relationship',fromId:'rue-alken',toId:'hero',public:true,disposition:'Refuses to proceed.'});
  f.rounds.push(reply(generic,shutter('left')),request=>{
    assert.match(lastResult(request).message,/agree/);
    return reply(consent(),withdraw,shutter('right'));
  },request=>{
    assert.match(lastResult(request).message,/agree/);
    return reply(finish());
  },say('The shutters stay open.'));
  await f.submit();
  assert.equal(f.state().scene.markers.length,1);
  assert.equal(f.state().world.mechanism?.covered.left??false,false);
});
