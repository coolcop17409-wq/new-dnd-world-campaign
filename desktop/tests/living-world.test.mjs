import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {campaignMoment} from '../src/campaign-domains.mjs';
import {livingContext} from '../src/living-world.mjs';

const minute=c=>c.day*1440+c.minute;
const setup=t=>{
  const directory=mkdtempSync(join(tmpdir(),'sdnd-local-world-'));
  const store=new CampaignStore(directory),content=loadBundledContent();
  const worldRepository=new WorldRepository({cacheDir:join(directory,'world'),fetchImpl:async()=>{throw Error('Offline fixture');}});
  const service=new GameService({store,content,model:'synthetic',conversationMode:'open',worldRepository});
  const id=service.createCampaign({name:'TEST fixtures',characterName:'Meri',starterId:'fighter',delegateDice:false}).id;
  t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true});});
  return {directory,store,service,content,id,worldRepository};
};
const npc=(locationId,id='keeper')=>({kind:'actor',id,name:'Fixture '+id,locationId,description:'An independent warehouse custodian.',visible:true,localFiction:true});
const start=(now,patch={})=>({kind:'undertaking',id:'council',actorId:'keeper',scope:'city',sector:'political',name:'Private council action',goal:'Fill the harbour office',constraint:'Requires a quorum',steps:2,effort:3,nextDue:now+5,...patch});
const step=(id,expectedNextDue,nextDue,action='attempt')=>({kind:'review',action,id,expectedNextDue,nextDue});
const wait=minutes=>({kind:'time',minutes,description:'Actual authorized wait.'});
const fixture=async t=>{
  const f=setup(t),{id,store,content,service}=f;
  const base=store.load(id),request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Synthetic fixture transaction',command:{kind:'chat',conversationVersion:1}});
  const ctx={id,request,base,state:structuredClone(base),content,openDM:true,modern:true,evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'synthetic/local-rates.md'}]}};
  // Isolate the queue from the two starter-adventure deadlines in this reducer test.
  ctx.state.world.schemes=[];
  const authority=[];
  service.authorizeDMOperation=async(_ctx,op)=>{authority.push(op);};
  const run=(event,refs=['synthetic/local-rates.md'],operationId=randomUUID())=>executeDMAdjudication(service,ctx,'record_fiction',{operationId,eventJson:JSON.stringify(event),sourceRefs:refs,basis:'Synthetic fixture with actual operating conditions.'});
  const place=base.scene.locationId||base.scene.id;
  await run(npc(place));
  return {...f,ctx,run,authority,now:minute(base.clock),place};
};

test('pinned shared adventure source, private stages, declared lead and public terms remain separate',async t=>{
  const {run,ctx,worldRepository,now,authority}=await fixture(t);
  const snapshot=await worldRepository.open();
  ctx.worldPin=snapshot.pin;
  const paths=['city-v1/orsaven.md','continental-v1/arden-god-battles.md','continental-v1/global-great-wyrms.md'];
  for(const [i,scope] of ['city','continental','global'].entries()){
    const template='content/adventure-templates/'+paths[i];
    const source=(await snapshot.read(template,{startLine:1,endLine:3})).source;
    assert.ok(source.gitBlob&&source.sha256);ctx.evidence.sources.push(source);
    await run(start(now,{id:'thread-'+i,scope,template,nextDue:now+i+1}),[template]);
  }
  await assert.rejects(run(start(now,{template:'content/adventure-templates/'+paths[1]}),['content/adventure-templates/'+paths[1]]),/scope-matched/);
  assert.equal(ctx.state.known.quests.length,0);
  for(let i=0;i<3;i++){
    await run(wait(1));
    await run(step('thread-'+i,now+i+1,now+100+i));
  }
  assert.deepEqual(ctx.state.world.living.owners.map(o=>o.progress),[1,1,1]);
  assert.equal(ctx.state.known.quests.length,0);
  await run({kind:'quest',id:'quay',title:'The broken rope',description:'A missing boat.',offererId:'keeper',status:'offered',terms:'Five gold on return.',undertakingId:'thread-1'});
  assert.equal(ctx.state.known.quests[0].status,'offered');
  assert.ok(!Object.hasOwn(ctx.state.known.quests[0],'undertakingId'));
  await run({kind:'quest',id:'quay',status:'accepted',expectedStatus:'offered'});
  assert.equal(authority.at(-1).kind,'quest-choice');
  await run({kind:'quest',id:'quay',status:'active',expectedStatus:'accepted'});
  await assert.rejects(run({kind:'quest',id:'quay',status:'offered',expectedStatus:'active'}),/reopened/);
  assert.equal(ctx.state.known.quests[0].status,'active');
});

test('NPC enterprise records verified full days, wages, upkeep, stock, authorized sales and tax once',async t=>{
  const {ctx,run,authority,service,now}=await fixture(t);
  const b={product:'Bread',unitCp:80,outputPerDay:5,capacity:7,wagesCp:25,upkeepCp:5,taxBps:1000};
  await run(npc(ctx.state.scene.locationId||ctx.state.scene.id,'collector'));
  for(const actorId of ['keeper','collector'])ctx.state.world.actors.find(a=>a.id===actorId).currency={gp:0,sp:0,cp:0};
  b.payees={tax:'collector'};
  await run(start(now,{id:'bakery',sector:'estate',business:b,steps:4,effort:4,nextDue:now+1440}));
  const book=()=>ctx.state.world.living.owners[0].business;
  const purse=()=>{const p=ctx.state.character.currency;return p.gp*100+p.sp*10+p.cp;};
  const before=purse();
  await assert.rejects(run(wait(1441)),{code:'SCHEME_REVIEW_REQUIRED'});
  assert.equal(minute(ctx.state.clock),now);
  await run(wait(1440));
  assert.equal(book().stock,0);
  const result=await run(step('bakery',now+1440,now+2880));
  assert.equal(result.period.output,5);assert.equal(book().payrollDueCp,25);assert.equal(book().upkeepDueCp,5);
  assert.equal(book().cashCp,0);assert.equal(purse(),before);
  const sale={kind:'sale',id:'bakery',quantity:2,buyerId:ctx.state.character.id,beforeCp:before,beforeStock:5};
  await assert.rejects(run(sale),/trade terms/);
  await run({kind:'relationship',fromId:'keeper',toId:ctx.state.character.id,public:true,disposition:'trading',agreement:{kind:'trade',itemId:'bakery',amountCp:160,quantity:2}});
  const auth=service.authorizeDMOperation;
  service.authorizeDMOperation=async()=>{throw Error('No permission');};
  await assert.rejects(run(sale),/No permission/);
  assert.equal(book().stock,5);assert.equal(purse(),before);
  service.authorizeDMOperation=auth;
  await run(sale);
  assert.equal(purse(),before-160);assert.equal(book().stock,3);assert.equal(book().cashCp,160);
  assert.equal(authority.at(-1).changes.priceCp,160);
  assert.equal(ctx.state.character.inventory.at(-1).quantity,2);
  await assert.rejects(run(sale),/trade terms/);
  await run(wait(1440));
  await run(step('bakery',now+2880,now+4320,'hold'));
  assert.equal(book().stock,3);assert.equal(book().payrollDueCp,50);assert.equal(book().taxDueCp,13);
  await assert.rejects(run(step('bakery',now+2880,now+4320)),{code:'SCHEME_REVIEW_REQUIRED'});
  await run(wait(1440));await run(step('bakery',now+4320,now+5760));
  assert.equal(book().stock,7);assert.equal(book().taxDueCp,13);
  assert.equal(book().cashCp,160);
  const deed={kind:'deed',id:'bakery',beforeCp:purse(),sellerBeforeCp:0,priceCp:30};
  await assert.rejects(run(deed),/title price/);
  await run({kind:'relationship',fromId:'keeper',toId:ctx.state.character.id,public:true,disposition:'seller',agreement:{kind:'trade',itemId:'deed-bakery',amountCp:30,quantity:1}});
  await run(deed);
  assert.equal(book().ownerId,ctx.state.character.id);
  assert.equal(purse(),before-190);
  assert.equal(authority.at(-1).changes.currentAccounts.taxDueCp,13);
  const pay={kind:'settle',id:'bakery',account:'tax',beforeCashCp:160,beforeDueCp:13,amountCp:13,recipientBeforeCp:0};
  await run(pay);
  assert.equal(book().taxDueCp,0);assert.equal(book().cashCp,147);
  assert.equal(authority.at(-1).changes.creditorId,'collector');
  assert.deepEqual(ctx.state.world.actors.find(a=>a.id==='collector').currency,{gp:0,sp:1,cp:3});
  await assert.rejects(run(pay),/creditor/);
});

test('private dispatch uses the hosted route verifier and never teleports news or reveals it to the player',async t=>{
  const {run,ctx,now,place}=await fixture(t);
  const source=readFileSync(new URL('../../engine/information-network.js',import.meta.url),'utf8').replaceAll('\r\n','\n');
  assert.ok(readFileSync(new URL('../src/compiled/information-network.mjs',import.meta.url),'utf8').endsWith('export default '+source+';\n'));
  const hosted=runInNewContext(source,{})({moment:campaignMoment});
  await run({kind:'location',id:'remote-quay',name:'Far bank',description:'Test destination.',localFiction:true});
  await run({...npc('remote-quay','scribe'),visible:false});
  const scribe=()=>ctx.state.world.actors.find(a=>a.id==='scribe');
  await run(start(now));await run(wait(5));
  const review=await run(step('council',now+5,now+50));
  await run({kind:'news',id:'vote',speakerId:'keeper',locationId:place,sourceEventId:review.eventId,channel:'dispatch',statement:'The quorum was reached.'});
  const send={kind:'dispatch',id:'post',newsId:'vote',recipientId:'scribe',mode:'road',minutes:11};
  await assert.rejects(run({...send,minutes:0}),/duration/);
  await run(send);
  await assert.rejects(run(step('post',now+16,null)),{code:'SCHEME_REVIEW_REQUIRED'});
  assert.equal(scribe().knowledge.length,0);
  await run(wait(11));
  const result=await run(step('post',now+16,null));
  assert.equal(result.status,'delivered');assert.equal(result.privateToDM,true);
  assert.equal(hosted.validate(result.route).arrival,now+16);
  assert.equal(scribe().knowledge[0].certainty,'reported');
  assert.ok(!JSON.stringify(ctx.state.known).includes('quorum'));
  await assert.rejects(run({...send,id:'another'}),/already/);
});

// Chat integration uses scripted tool calls. Genuine private RNG, state, model
// receipts, SQLite recovery and disclosure checks all use production code.
test('open DM saves an independent campaign across ten exchanges, one interrupted review and an export without leaking private outcomes',async t=>{
  const {service,store,id,directory}=setup(t),base=store.load(id);
  const here=base.scene.locationId||base.scene.id,now=minute(base.clock);
  const call=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
  const answer=(tools=[],text='')=>({id:randomUUID(),toolCalls:tools,text,output:tools.map(c=>({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)}))});
  const record=(event,id=randomUUID())=>call('record_fiction',{operationId:id,eventJson:JSON.stringify(event),basis:'Isolated synthetic scenario.',sourceRefs:[]});
  const finish=()=>call('finish_turn',{changed:true,pendingDecision:'Your next choice at the quay.'});
  const queue=[];
  service.provider={async respond(req){
    if(req.tools.length===1&&req.tools[0].name==='review_player_authority'){
      return answer([call('review_player_authority',{decision:'authorized',playerQuote:JSON.parse(req.input[0].content).currentPlayerMessage,previousQuestionQuote:null,finding:'Authorized wait in the test scenario.',clarification:null})]);
    }
    for(const x of req.input.filter(x=>x.type==='function_call_output')){
      const output=JSON.parse(x.output);
      assert.notEqual(output.ok,false,JSON.stringify(output));
    }
    const next=queue.shift();
    if(next instanceof Error)throw next;
    assert.ok(next,'Empty scripted provider queue');
    return next;
  }};
  const send=(input,requestId)=>service.submit({campaignId:id,requestId,expectedRevision:store.load(id).revision,input},()=>{});
  const chosen='private-guild-contract',open=randomUUID();
  queue.push(answer([
    record(npc(here)),record({kind:'dialogue',speakerId:'keeper',statement:'The boat was here at noon.',audienceIds:[base.character.id]},'question'),
    record(start(now,{id:chosen,sector:'criminal',name:'Private guild militia plot',triggerId:open+':question',check:{dc:14,modifier:2},steps:9,effort:9})),
    finish()
  ]),answer([],'The boat was here at noon.'));
  const first=await send('I ask where they saw the boat.',open);
  assert.doesNotMatch(JSON.stringify(first),/Private guild militia plot/);
  for(let i=1;i<=9;i++){
    const req=randomUUID(),old=store.load(id),due=now+5*i;
    const index=livingContext(old);
    assert.equal(index.upcoming[0].nextDue,due);
    queue.push(answer([record(wait(5)),record(step(chosen,due,i<9?due+5:null)),finish()]));
    if(i===4){
      queue.push(Object.assign(Error('Synthetic interruption'),{code:'connection_error'}));
      await assert.rejects(send('I wait five minutes.',req),/interruption/);
      const rolls=store.receipts(id,req).filter(r=>r.operationId.startsWith('dice:'));
      assert.equal(rolls.length,1);
      assert.deepEqual(store.load(id),old);
      queue.push(answer([],'The tide rises a little.'));
      await service.retry({campaignId:id,requestId:req});
      assert.deepEqual(store.receipts(id,req).filter(r=>r.operationId.startsWith('dice:')),rolls);
    }else{
      queue.push(answer([],'The tide rises a little.'));
      await send('I wait five minutes.',req);
    }
    const saved=store.load(id),receipt=saved.world.living.ledger.at(-1);
    assert.equal(receipt.roll.source,'node_crypto_randomInt');
    assert.equal(receipt.roll.visibility,'dm');
    assert.equal(receipt.success,receipt.roll.faces[0]+2>=14);
    assert.equal(minute(saved.clock),due);
    assert.equal(saved.revision,i+1);
    assert.doesNotMatch(JSON.stringify(service.view(id)),/Private guild militia plot|private-guild-contract/);
  }
  const final=store.load(id);
  assert.equal(final.world.living.owners[0].progress,final.world.living.ledger.filter(l=>l.success).length);
  assert.equal(final.world.living.owners[0].effort,0);
  assert.equal(final.known.quests.length,0);
  assert.equal(service.dueSchemes(final).length,0);
  assert.equal(store.events(id).length,10);
  const path=join(directory,'export.sdndsave');
  assert.equal(store.exportCampaign(id,path).containsCredentials,false);
  const restored=store.importCampaign(path);
  assert.notEqual(restored.id,id);
  assert.deepEqual(store.load(restored.id).world.living,final.world.living);
  assert.deepEqual(store.events(restored.id),store.events(id));
  const other=service.createCampaign({name:'Isolated other save',starterId:'fighter',characterName:'Other',delegateDice:false});
  assert.equal(store.load(other.id).world.living,undefined);
});

test('the final five units remain sellable after production ends, with no repeat payment on retry',async t=>{
  const {ctx,run,authority,now,store,service,id}=await fixture(t);
  const business={product:'Bread',unitCp:20,outputPerDay:5,capacity:5,wagesCp:25,upkeepCp:5,taxBps:1000};
  await run(start(now,{id:'bakery',sector:'estate',business,steps:1,effort:1,nextDue:now+1440}));
  await run(wait(1440));
  assert.equal((await run(step('bakery',now+1440,null))).period.output,5);
  const owner=()=>ctx.state.world.living.owners[0];
  const buyerId=ctx.state.character.id;
  ctx.state.character.currency={cp:125};
  const sale={kind:'sale',id:'bakery',quantity:5,buyerId,beforeCp:125,beforeStock:5};
  await assert.rejects(run(sale),/trade terms/);
  await run({kind:'relationship',fromId:'keeper',toId:buyerId,public:true,disposition:'Selling the last batch.',
    agreement:{kind:'trade',itemId:'bakery',amountCp:100,quantity:5}});
  await assert.rejects(run({...sale,beforeCp:124}),/stale/);
  assert.equal(owner().business.stock,5);
  await run(sale);
  assert.equal(authority.at(-1).changes.priceCp,100);
  await assert.rejects(run(sale),/trade terms/);
  assert.equal(owner().status,'completed');
  assert.equal(owner().nextDue,null);
  const requestId=ctx.request.requestId;
  ctx.state.revision++;
  store.commit(id,{requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'The last batch is yours.'});
  await service.retry({campaignId:id,requestId});
  const saved=store.load(id),sold=saved.world.living.owners[0].business;
  assert.deepEqual([sold.stock,sold.cashCp],[0,100]);
  assert.deepEqual(saved.character.currency,{gp:0,sp:2,cp:5});
  assert.equal(saved.character.inventory.at(-1).quantity,5);
  assert.equal(saved.character.inventory.at(-1).ownerId,buyerId);
  assert.equal(saved.world.living.ledger.filter(r=>r.buyerId===buyerId).length,1);
  assert.equal(store.events(id).length,1);
});

for(const mode of ['pigeon','magical'])for(const succeeds of [true,false]){
  test(mode+' dispatch uses the verified route once and '+(succeeds?'informs only the recipient':'fails without delivery or refund'),async t=>{
    const {run,ctx,now,place}=await fixture(t);
    await run({kind:'location',id:'far-bank',name:'Far bank',description:'Known destination.',localFiction:true});
    await run({...npc('far-bank','scribe'),visible:false});
    const sender=()=>ctx.state.world.actors.find(a=>a.id==='keeper');
    const recipient=()=>ctx.state.world.actors.find(a=>a.id==='scribe');
    const capability=mode==='pigeon'?{kind:'homing-pigeon',homeLoft:'far-bank',loftBasis:'Trained on the far bank.'}:
      {kind:'message-channel',destination:'far-bank',recipientId:'scribe',channelBasis:'Dedicated one-way link to the scribe.'};
    sender().resources.push({id:'post-use',name:'Dispatch',...capability,current:1,max:1,minutes:12,sourceRef:'synthetic/local-rates.md'});
    await run(start(now));await run(wait(5));
    const review=await run(step('council',now+5,now+60));
    await run({kind:'news',id:'vote',speakerId:'keeper',locationId:place,sourceEventId:review.eventId,channel:'dispatch',statement:'The quorum was reached.'});
    const transport={senderId:'keeper',origin:place,destination:'far-bank',poolId:'post-use',before:1,basis:'Actual authorized channel available.'};
    const e={kind:'dispatch',id:'post',newsId:'vote',recipientId:'scribe',mode,minutes:12,transport};
    await assert.rejects(run(e,[]));
    await assert.rejects(run({...e,minutes:1}));
    for(const patch of [{senderId:'scribe'},{before:2},{destination:place},{poolId:'absent'}])
      await assert.rejects(run({...e,transport:{...transport,...patch}}));
    assert.equal(sender().resources.at(-1).current,1);
    await run(e);
    await assert.rejects(run({...e,id:'copy'}));
    await run(wait(12));
    const result=await run(step('post',now+17,null,succeeds?'attempt':'end'));
    assert.equal(result.status,succeeds?'delivered':'ended');
    assert.equal(recipient().knowledge.length,Number(succeeds));
    assert.equal(sender().resources.at(-1).current,0);
    assert.ok(!JSON.stringify(ctx.state.known).includes('quorum'));
  });
}
