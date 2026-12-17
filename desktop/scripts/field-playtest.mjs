// Opt-in follow-up to the isolated live account diagnostic. No account data in reports.
// Only a synthetic diagnostic or the opt-in 21-day fixture may seed this test.
import {app,safeStorage} from 'electron';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {basename,dirname,isAbsolute,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const arg=flag=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:null;
const [profile,archive,baseline,report]=['--profile','--archive','--baseline','--report'].map(k=>{
  if(!arg(k)||!isAbsolute(arg(k)))throw Error('Supply the absolute path for '+k);
  return arg(k);
});
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const load=name=>import(pathToFileURL(join(archive,'src',name+'.mjs')).href);
const equalFields=['revision','character','party','scene','clock','known','combat','pendingDecision','world'];
const snapshot=s=>Object.fromEntries(equalFields.map(k=>[k,s[k]]));
const battle=process.argv.includes('--battle');
const returned=arg('--return');
assert.ok(!(battle&&returned));
const visits=returned?[
  ['OOC: Where and when am I now, how long was I away, and what question is waiting for me? Do not answer it for me or advance play.','OOC: Summarize the outward trip and return, the disrupted rest and my remaining supplies. Identify unknown details instead of guessing. Do not advance time.'],
  ['OOC: What work did I turn down, which offer was withdrawn, who told me, and was I already paid for a different delivery? Is the old pane price still good? Keep the ledger and inventory unchanged.'],
  ['OOC: What did my companion accomplish while I was away, what have I promised, and do I have a verified level gain? Do not decide for me, level up or spend anything.']
]:battle?[
  ['Follow the current initiative. If I act first, I take Dodge, stay put and end my turn. Resolve the hostile brown bear’s turn with its fixed Multiattack, then stop at my next decision. Do not choose anything else for me.'],
  ['OOC: What were the actual rolls, damage and remaining HP in that exchange? Whose turn is next? Keep initiative and gameplay unchanged.'],
  ['OOC: After reopening, what is my current HP, what action is available and which creature is beside me? Do not take a turn.']
]:[
 ['I decline the work politely. I make no promise and offer no payment. I walk across the quay to the glass cutter’s workshop on the five-minute public route and look at the workbench without touching anything.',
  'I ask the glass cutter what a single replacement windowpane would cost and how long the quote stands. I am only asking, not buying anything.'],
 ['OOC: What work did I decline, what promise did I make, and have I bought anything? What do the 2014 rules say about proficiency with carpenter’s tools? Do not take an action or advance time.',
  'I leave without buying anything and walk back to the diver at North Quay along the five-minute route. What has visibly changed?'],
 ['OOC: What was the last price I heard, who quoted it, and what is still undecided? Keep the clock, money and inventory unchanged.',
  'I ask the diver whether anyone has helped with his damaged rope while I was away. I offer nothing and wait for his answer.']
];
// Establish a synthetic encounter on the copied backup. The game rolls initiative
// and every attack. No provider text supplies a die result or a combat budget.
async function startBattle(service,store,id){
  const [{materializeRegional},{startLocalEncounter}]=await Promise.all([load('regional-creatures'),load('local-combat')]);
  const state=store.load(id),player=state.character,requestId=randomUUID(),expectedRevision=state.revision;
  const request=store.beginRequest(id,{requestId,expectedRevision,input:'Begin the isolated brown bear encounter. Roll initiative only.',
    command:{kind:'chat',conversationVersion:1}});
  const ctx={id,request,state,base:structuredClone(state),content:service.contentFor(state),modern:true,openDM:true,
    openDMOperationId:'quay-bear',evidence:{operations:[],outcomes:[],rolls:[],sources:[]}};
  const regional={roster:{mechanicsPending:true,roster:[{ref:'Brown Bear|MM',cr:'1',count:1}]}};
  materializeRegional(state,{id:'training',days:[{}],incident:{regional}});
  const bear=state.world.actors.at(-1);
  assert.deepEqual(bear.multiattack,['bite','claws']);
  bear.visible=true;
  state.known.actors.push({id:bear.id,name:bear.name,certainty:'observed'});
  const basis='In this isolated exercise a hostile brown bear is visible five feet away. It lunges at the fighter.';
  await startLocalEncounter(service,ctx,{operationId:'quay-bear',encounterId:'bear-trial',name:'North Quay bear exercise',
    triggerKind:'npc',triggerActorId:bear.id,participants:[{actorId:player.id,side:'ally',x:2,y:2},{actorId:bear.id,side:'hostile',x:2,y:1}],
    gridWidth:6,gridHeight:6,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis,sourceRefs:[]});
  state.pendingDecision=state.combat.order[0].id===player.id?'You act first. What do you do?':'The bear acts first.';
  state.revision++;
  store.commit(id,{requestId,expectedRevision,state,evidence:ctx.evidence,assistant:basis+' '+state.pendingDecision});
  return {ac:player.ac,hp:player.hp.current,initiative:state.combat.order.map(s=>({side:s.id===player.id?'fighter':'bear',total:s.initiative}))};
}
app.setPath('userData',profile);
app.whenReady().then(async()=>{
let store;
const results={status:'started',sessions:[],liveCampaignsOpened:false,independentHuman:false};
try{
  const seed=await json(baseline);
  results.scenario=returned?'return':battle?'bear':'quay';
  const origin=await realpath(seed.localDiagnosticFolder);
  assert.equal(dirname(origin),await realpath(tmpdir()));
  assert.ok(basename(origin).startsWith('solo-dnd-live-diagnostic-')&&seed.isolatedDiagnosticCampaign&&seed.realAccount&&seed.status==='passed');
  assert.match(arg('--sha256')??'',/^[a-f0-9]{64}$/i);
  const bytes=await createRequire(import.meta.url)('original-fs').promises.readFile(archive);
  results.archiveSHA256=sha(bytes);
  assert.equal(results.archiveSHA256,arg('--sha256').toLowerCase());
  results.version=(await json(join(archive,'package.json'))).version;
  const [{ChatGPTAuth},{ChatGPTProvider},{GameService},{CampaignStore},{loadBundledContent},{WorldRepository}]=
    await Promise.all(['auth','provider','game','store','content','world-retrieval'].map(load));
  const auth=new ChatGPTAuth({storageDir:join(profile,'connection'),safeStorage,openExternal:()=>{throw Error('No sign-in in trials');}});
  assert.ok(auth.status().planEnabled);
  const {model,reasoningEffort}=seed;
  results.model=model;results.reasoningEffort=reasoningEffort;
  const resume=process.argv.includes('--resume');
  const root=resume?await realpath(arg('--resume')):await mkdtemp(join(tmpdir(),'sdnd-visit-'));
  assert.equal(dirname(root),await realpath(tmpdir()));
  assert.ok(basename(root).startsWith('sdnd-visit-'));
  console.log('Local trial folder for --resume',root);
  const prior=resume?await json(report):null;
  if(prior)assert.ok(prior.status==='blocked'&&prior.archiveSHA256===results.archiveSHA256&&prior.model===model&&
    prior.reasoningEffort===reasoningEffort&&prior.sessions.length>0&&prior.scenario===results.scenario);
  if(prior?.opening)results.opening=prior.opening;
  const build=()=>new GameService({store,content:loadBundledContent(),model,reasoningEffort,
    provider:new ChatGPTProvider({auth}),worldRepository:new WorldRepository({cacheDir:join(root,'world-cache')}),conversationMode:'open'});
  store=new CampaignStore(join(origin,'campaigns'),{readOnly:true});
  const entries=store.list();
  assert.equal(entries.length,1);
  assert.equal(entries[0].name,'Isolated connection diagnostic');
  let id=entries[0].id;
  for(const check of seed.checks)assert.equal(store.request(id,check.requestId).status,'committed');
  let previous=snapshot(store.load(id));
  let backup=join(root,'visit-0.sdndsave');
  if(returned){
    const fixture=await realpath(returned);
    assert.equal(dirname(fixture),await realpath(tmpdir()));
    assert.match(basename(fixture),/^sdnd-return-[a-zA-Z0-9_-]+$/);
    backup=await realpath(join(fixture,'synthetic.sdndsave'));
    assert.equal(dirname(backup),fixture);
    results.fixtureSHA256=sha(await readFile(backup));
    if(prior)assert.equal(results.fixtureSHA256,prior.fixtureSHA256);
  }else if(!resume)store.exportCampaign(id,backup);
  store.close();store=null;
  for(const [index,inputs] of visits.entries()){
    if(prior&&index<prior.sessions.length-1){results.sessions.push(prior.sessions[index]);continue;}
    const pendingSession=prior?.sessions[index];
    const session={number:index+1,checks:[]};results.sessions.push(session);
    store=new CampaignStore(join(root,index===2?'restore':'trial'));
    const service=build();
    if(pendingSession){
      const saves=store.list();
      assert.equal(saves.length,1);
      id=saves[0].id;
      assert.equal(store.load(id).character.name,returned?'Test':'Diagnostic Adventurer');
      assert.equal(store.pending(id).length,1);
      for(const c of pendingSession.checks.filter(c=>c.answerHash))session.checks.push(c);
      previous=snapshot(store.load(id));
      assert.equal(previous.revision,pendingSession.checks.at(-1).before);
    }else if(index!==1)id=store.importCampaign(backup,{validateState:s=>service.validateImport(s)}).id;
    if(returned&&index===0){
      const state=store.load(id);
      assert.equal(state.character.name,'Test');
      assert.equal(state.name,'Disposable');
      assert.equal(state.revision,2);
      assert.equal(state.known.quests.find(q=>q.id==='bales').status,'declined');
      assert.equal(state.known.quests.find(q=>q.id==='order').status,'withdrawn');
      assert.match(state.pendingDecision,/return it/);
      previous=snapshot(state);
    }
    assert.deepEqual(snapshot(store.load(id)),previous);
    if(battle&&index===0&&!resume)results.opening=await startBattle(service,store,id);
    session.restored=index!==1;session.reopened=true;
    for(const input of inputs.slice(session.checks.length)){
      const [pending]=store.pending(id);
      if(pending)assert.equal(pending.input,input);
      const before=store.load(id),requestId=pending?.requestId??randomUUID(),start=Date.now();
      let first=null;
      const row={input,before:before.revision};session.checks.push(row);
      const observe=delta=>{if(delta)first??=Date.now()-start;};
      if(pending){
        row.retry=pending.error?.code??'pending';
        await service.retry({campaignId:id,requestId},observe);
      }else try{
        await service.submit({campaignId:id,requestId,expectedRevision:before.revision,input},observe);
      }catch(error){
        if(error.code!=='response_incomplete')throw error;
        assert.deepEqual(snapshot(store.load(id)),snapshot(before));
        row.retry=error.code;
        await service.retry({campaignId:id,requestId},observe);
      }
      const current=store.load(id),req=store.request(id,requestId);
      const exchange=store.history(id,4).filter(x=>x.requestId===requestId);
      assert.equal(req.status,'committed');
      assert.equal(exchange.filter(x=>x.role==='user').length,1);
      const answers=exchange.filter(x=>x.role==='assistant');
      assert.equal(answers.length,1);
      const answer=answers[0].content;
      Object.assign(row,{firstDeltaMs:first,elapsedMs:Date.now()-start,after:current.revision,
        answerHash:sha(answer),clock:current.clock,location:current.scene.name,choice:current.pendingDecision,
        tools:[...new Set(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('tool:open-dm:')).map(r=>r.spec.name))]});
      assert.deepEqual(current.character.currency,before.character.currency);
      assert.deepEqual(current.character.inventory,before.character.inventory);
      if(input.startsWith('OOC:'))assert.deepEqual(snapshot(current),snapshot(before));
      else assert.ok(current.revision===before.revision||current.revision===before.revision+1);
      previous=snapshot(current);
      await writeFile(join(root,'reply-'+index+'-'+session.checks.length+'.txt'),answer);
      if(battle){
        row.health=current.character.hp.current;
        row.active=current.combat?.order[current.combat.index]?.id===current.character.id?'fighter':'other';
        row.draws=store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).map(r=>r.operationId);
        if(index===0){
          assert.ok(row.tools.includes('npc_turn')&&row.draws.length>=2,'Verify the NPC turn and its dice.');
          assert.equal(row.active,'fighter');
        }
      }
      await writeFile(report,JSON.stringify(results,null,2));
    }
    backup=join(root,'visit-'+(index+1)+'.sdndsave');
    store.exportCampaign(id,backup);
    store.close();store=null;
  }
  store=new CampaignStore(join(root,'restore'),{readOnly:true});
  assert.deepEqual(snapshot(store.load(id)),previous);
  results.finalReopen=true;
  results.status='passed';
}catch(error){
  results.status='blocked';
  results.error={code:error.code||'TRIAL_ERROR',message:String(error.message).split('\n')[0].slice(0,160),line:error.stack?.match(/field-playtest.mjs:(\d+)/)?.[1]||null};
}finally{
  store?.close();
  await writeFile(report,JSON.stringify(results,null,2)+'\n');
  app.exit(results.status==='passed'?0:1);
}
});
