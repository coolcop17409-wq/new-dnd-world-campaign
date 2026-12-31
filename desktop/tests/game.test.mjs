import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CampaignStore } from '../src/store.mjs';
import { GameService, GAME_TOOLS } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

// All played states in this file are isolated synthetic fixtures in temporary
// directories. No provider authentication or real player playtest is claimed.
const call=(name,args,id=name)=>({id,name,namespace:'game',arguments:args});
const action=(actionId,extra={})=>({operationId:'authorized-action',actionId,targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'Explicit fixture command against initialized state.',...extra});
const finished=changed=>call('finish_turn',{changed,pendingDecision:'What do you do next?'});
const output=(calls=[],text='Adjudication finished.')=>({id:randomUUID(),text,toolCalls:calls,output:calls.length?calls.map(c=>({type:'function_call',namespace:c.namespace,name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
class FixtureProvider {
  constructor(rounds=[]) {this.rounds=rounds;this.calls=[];this.narration=[];}
  async respond(request) {
    this.calls.push(request);
    if(request.instructions.includes('You are the narrator')){this.narration.push(request);return output([],'You steady yourself. The quay is still busy. What do you do next?');}
    const next=this.rounds.shift();if(next instanceof Error)throw next;
    assert.ok(next,'Fixture provider has no planned response');return typeof next==='function'?next(request):next;
  }
}
function fixture(t,{starterId='fighter',delegateDice=true,rounds=[]}={}) {
  const dir=mkdtempSync(join(tmpdir(),'solo-runtime-test-'));const store=new CampaignStore(dir);
  const provider=new FixtureProvider(rounds);const content=loadBundledContent();const game=new GameService({store,content,provider,model:'fixture-model'});
  const view=game.createCampaign({name:'Synthetic test campaign',characterName:'Ari',starterId,delegateDice});
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {dir,store,provider,content,game,id:view.id};
}
function cloneCampaign(store,id,mutate) {const s=store.load(id);s.id=randomUUID();s.name='Synthetic altered initialization';mutate(s);store.create(s);return s.id;}
function submit(game,id,input,command,extra={}) {return game.submit({campaignId:id,requestId:randomUUID(),expectedRevision:0,input,command,...extra});}

test('independent initialization is not play, carries content, and hides private actors',t=>{
  const {game,store,id}=fixture(t);const a=game.view(id);const b=game.createCampaign({name:'Second',characterName:'Bea',starterId:'wizard',delegateDice:false});
  assert.equal(a.revision,0);assert.equal(store.history(id).length,0);assert.equal(a.known.actors.length,0);assert.equal(a.known.quests.length,0);
  assert.notEqual(a.id,b.id);assert.equal(a.character.resources.find(r=>r.id==='secondWind').current,1);assert.ok(b.character.spells.length>0);
  const text=JSON.stringify(a);assert.ok(!text.includes('orlan-extraction'));assert.ok(!text.includes('contentSnapshot'));assert.ok(!text.includes('dangerous debt'));
  assert.ok(a.scene.map.areas.length);assert.ok(a.atlas.maps.find(m=>m.id==='atlas-orsaven').areas.length);assert.ok(!a.atlas.maps.find(m=>m.id==='lens-chamber'));
});

test('opening every reference is read-only and preserves exact accepted head',t=>{
  const {game,store,id}=fixture(t);const before=store.load(id);game.view(id);game.actions(before);assert.deepEqual(store.load(id),before);assert.equal(store.events(id).length,0);
});

test('explicit Second Wind spends once and retry returns committed result',async t=>{
  const {game,store,provider,id:seed}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(true)]),output()]});
  const id=cloneCampaign(store,seed,s=>s.character.hp.current=10),requestId=randomUUID();
  const result=await submit(game,id,'Use Second Wind.',{kind:'action',actionId:'second-wind'},{requestId});
  assert.equal(result.revision,1);assert.equal(result.character.resources.find(r=>r.id==='secondWind').current,0);assert.ok(result.character.hp.current>=14&&result.character.hp.current<=23);
  const calls=provider.calls.length;const again=await game.retry({campaignId:id,requestId});assert.equal(provider.calls.length,calls);assert.deepEqual(again.character,result.character);
  assert.equal(store.events(id).length,1);assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
});

test('typed supported instruction follows the same validated action path',async t=>{
  const {game,id}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(true)]),output()]});
  const result=await submit(game,id,'I use Second Wind.');assert.equal(result.character.resources.find(r=>r.id==='secondWind').current,0);assert.equal(result.revision,1);
});

test('interrupted post-dice inference resumes exact persisted die and commits once',async t=>{
  const interruption=Object.assign(new Error('Network disconnected'),{code:'connection_error'});
  const {game,store,provider,id}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(true)]),interruption]});
  const requestId=randomUUID();await assert.rejects(submit(game,id,'Use Second Wind',{kind:'action',actionId:'second-wind'},{requestId}),/Network/);
  assert.equal(store.load(id).revision,0);assert.equal(store.load(id).character.resources.find(r=>r.id==='secondWind').current,1);
  const original=store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result;
  provider.rounds.push(output());await game.retry({campaignId:id,requestId});
  assert.deepEqual(store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result,original);assert.equal(store.load(id).revision,1);
});

test('player-owned dice pause with exact stakes and continue without changing original input',async t=>{
  const {game,store,id}=fixture(t,{delegateDice:false,rounds:[output([call('perform_action',action('second-wind')),finished(true)]),output()]});
  const requestId=randomUUID();await assert.rejects(submit(game,id,'Use Second Wind',{kind:'action',actionId:'second-wind'},{requestId}),e=>e.code==='PLAYER_ROLL_REQUIRED');
  const pending=game.view(id).pending[0];assert.equal(pending.requiredRoll.sides,10);assert.equal(pending.requiredRoll.modifier,3);
  assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
  await game.provideRolls({campaignId:id,requestId,purpose:pending.requiredRoll.purpose,faces:[7]});
  const roll=store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result;assert.deepEqual(roll.faces,[7]);assert.equal(roll.source,'player_reported');assert.equal(store.load(id).revision,1);
});

test('model-supplied resource permission cannot authorize spending',async t=>{
  const {game,store,id}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(false)]),output()]});
  const view=await submit(game,id,'Tell me what Second Wind does.');assert.equal(view.revision,0);assert.equal(view.character.resources.find(r=>r.id==='secondWind').current,1);
  assert.equal(store.receipts(id,view.transcript[0].requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
});

test('wrong model tool namespace cannot execute an action',async t=>{
  const c=call('perform_action',action('second-wind'));c.namespace='filesystem';
  const {game,store,id}=fixture(t,{rounds:[output([c])]});await assert.rejects(submit(game,id,'Use Second Wind',{kind:'action',actionId:'second-wind'}),e=>e.code==='UNSUPPORTED_TOOL');assert.equal(store.load(id).revision,0);
});

test('stale panel revision rejected before provider inference',async t=>{
  const {game,provider,id}=fixture(t);await assert.rejects(submit(game,id,'Use Second Wind',{kind:'action',actionId:'second-wind'},{expectedRevision:4}));assert.equal(provider.calls.length,0);
});

test('OOC discussion and notes do not create a gameplay event',async t=>{
  const {game,store,id}=fixture(t,{rounds:[output([finished(false)]),output()]});
  await submit(game,id,'OOC: explain my character');assert.equal(store.load(id).revision,0);assert.equal(store.events(id).length,0);
  store.saveNote(id,{id:'theory',title:'Theory',body:'I suspect a traitor.',tags:[],expectedRevision:0});assert.equal(store.load(id).known.facts.length,0);
});

test('failed action rolls back staged mutation and no exhausted action rolls dice',async t=>{
  const {game,store,id:seed}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(false)]),output()]});
  const id=cloneCampaign(store,seed,s=>{s.combat={order:[{id:'hero',initiative:20},{id:'nessa-reed',initiative:10}],index:0,round:1,budgets:{hero:{action:0,bonus:0,reaction:1,movement:30}},pendingReaction:null};});
  const requestId=randomUUID();const view=await submit(game,id,'Use Second Wind',{kind:'action',actionId:'second-wind'},{requestId});assert.equal(view.revision,0);assert.equal(view.character.resources.find(r=>r.id==='secondWind').current,1);assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
});

test('Mage Armor recasting keeps original base AC and uses one slot per accepted action',async t=>{
  const rounds=[output([call('perform_action',action('cast',{spellId:'mage-armor'})),finished(true)]),output(),output([call('perform_action',action('cast',{spellId:'mage-armor'})),finished(true)]),output()];
  const {game,store,id}=fixture(t,{starterId:'wizard',rounds});
  await submit(game,id,'Cast Mage Armor',{kind:'action',actionId:'cast',spellId:'mage-armor'});
  await submit(game,id,'Cast Mage Armor again',{kind:'action',actionId:'cast',spellId:'mage-armor'},{expectedRevision:1});
  const state=store.load(id);assert.equal(state.character.ac,15);assert.equal(state.character.effects.find(e=>e.id==='mage-armor').baseAC,12);assert.equal(state.character.resources.find(r=>r.id==='spellSlots1').current,2);
  game.elapse(state,480);assert.equal(state.character.ac,12);
});

test('player narrator receives only public state and no private adjudication text',async t=>{
  const {game,provider,id}=fixture(t,{rounds:[output([call('inspect',{kind:'actor',id:'orlan-voss'}),finished(false)]),output([],'SECRET: Orlan intends to sell the prism.')]});
  await submit(game,id,'OOC: describe the quay');assert.equal(provider.narration.length,1);const packet=JSON.stringify(provider.narration[0]);assert.ok(!packet.includes('dangerous debt'));assert.ok(!packet.includes('SECRET:'));assert.ok(!packet.includes('orlan-extraction'));assert.deepEqual(provider.narration[0].tools,[]);
});

test('content snapshot tampering blocks resume instead of silently adopting changed definitions',t=>{
  const {game,store,id}=fixture(t);const state=store.load(id);state.contentSnapshot.starters[0].character.ac=99;assert.throws(()=>game.validateImport(state),/content|snapshot|pinned|source/i);
});

test('reference-only spell cannot spend a slot',async t=>{
  const {game,id}=fixture(t,{starterId:'wizard',rounds:[output([call('perform_action',action('cast',{spellId:'web'})),finished(false)]),output()]});
  const view=await submit(game,id,'Cast Web',{kind:'action',actionId:'cast',spellId:'web'});assert.equal(view.revision,0);assert.equal(view.character.resources.find(r=>r.id==='spellSlots2').current,2);
});

test('normal same-world rules do not inherit Valenthia house resources',t=>{
  const {game,id}=fixture(t);const v=game.view(id);assert.ok(!v.character.resources.some(r=>/martial|psionic|past life/i.test(r.name)));assert.equal(v.rules.edition,'2014');assert.equal(v.character.name,'Ari');
});

test('strict tools have no arbitrary filesystem, network, patch, or shell capability',()=>{
  assert.ok(GAME_TOOLS.every(t=>t.strict&&t.parameters.additionalProperties===false));assert.ok(!GAME_TOOLS.some(t=>/shell|file|execute|patch|fetch/.test(t.name)));
});

function combatContext(game,store,id,{wizard=false}={}) {
  const state=store.load(id),enemy=state.world.actors.find(a=>a.id==='yard-guardian-1');
  state.scene={id:'desktop.glasshouse.yard',name:'Synthetic yard combat',description:'Test diagram',mapId:'glasshouse-yard',markers:[{id:'hero',x:320,y:320,visible:true},{id:enemy.id,x:360,y:320,visible:true}],approximate:false,gridSize:40,gridWidth:800,gridHeight:520,feetPerCell:5,coordinateScale:0.125,solidAreas:[],cover:{}};
  state.known.actors.push({id:enemy.id,name:enemy.name,description:'A visible skeleton'});enemy.visible=true;
  state.combat={order:[{id:'hero',initiative:20},{id:enemy.id,initiative:10}],index:0,round:1,budgets:{hero:{action:1,bonus:1,reaction:1,movement:30},[enemy.id]:{action:1,bonus:1,reaction:1,movement:30}},pendingReaction:null,advantages:{}};
  return {id,request:{requestId:'fixture-direct',command:{kind:'action',actionId:'attack',attackId:'longsword',targetId:enemy.id},input:'Explicit test action'},state,base:structuredClone(state),content:state.contentSnapshot,evidence:{operations:[],rolls:[],sources:[],outcomes:[],proposals:[]},performed:false,finished:false,changed:false,ooc:false,actionErrors:[]};
}
function deterministicDice(game,faces) {
  game.draw=(ctx,op,purpose,spec)=>{const values=Array.from({length:spec.count||1},()=>faces.shift()??10);const r={id:`fixture-${op}-${purpose}`,...spec,purpose,faces:values,total:values.reduce((a,b)=>a+b,0)+(spec.modifier||0),source:'synthetic-arithmetic-fixture',success:spec.dc==null?undefined:values.reduce((a,b)=>a+b,0)+(spec.modifier||0)>=spec.dc};ctx.evidence.rolls.push(r);return r;};
}

test('combat attack uses exact pixels-to-feet range and consumes exactly one action',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);deterministicDice(game,[20,1,1]);
  const result=game.perform(ctx,action('attack',{attackId:'longsword',targetId:'yard-guardian-1'}));
  assert.equal(result.hit,true);assert.equal(result.critical,true);assert.equal(result.damage,7);assert.equal(ctx.state.combat.budgets.hero.action,0);assert.equal(ctx.state.world.actors.find(a=>a.id==='yard-guardian-1').hp.current,6);
});

test('a transferred weapon cannot still be attacked with through an old attack definition',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);ctx.state.character.inventory=ctx.state.character.inventory.filter(i=>i.id!=='longsword');let rolls=0;game.draw=()=>rolls++;
  assert.throws(()=>game.perform(ctx,action('attack',{attackId:'longsword',targetId:'yard-guardian-1'})),/own and equip/);assert.equal(rolls,0);
});

test('Shield protects subsequent attacks until the start of the caster next turn',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id);const hero=ctx.state.character,enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');hero.effects.push({id:'shield',acBonus:5});ctx.state.combat.index=1;deterministicDice(game,[10]);
  const attack=game.attackRoll(ctx,'enemy',enemy,hero,enemy.attacks[0]);assert.equal(attack.total,14);assert.equal(attack.ac,17);assert.equal(attack.hit,false);
  game.nextTurn(ctx.state);assert.equal(ctx.state.combat.order[ctx.state.combat.index].id,'hero');assert.ok(!hero.effects.some(e=>e.id==='shield'));
});

test('damage absorbed by temporary HP still causes a concentration saving throw',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id),hero=ctx.state.character;hero.hp.temp=10;hero.concentration={spell:'web'};deterministicDice(game,[1]);
  const result=game.damage(ctx,'test-damage',hero,3,'bludgeoning');assert.equal(hero.hp.current,20);assert.equal(hero.hp.temp,7);assert.equal(result.concentration.dc,10);assert.equal(hero.concentration,null);
});

test('a dying character death save advances to the next actor instead of trapping the turn',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);ctx.state.character.hp.current=0;ctx.state.character.conditions=['unconscious','prone'];deterministicDice(game,[10]);
  const outcome=game.deathSave(ctx,'save');assert.equal(outcome.deathSaves.successes,1);assert.equal(outcome.nextActorId,'yard-guardian-1');
});

for(const [label,faces] of [['death',[1,4]],['stable',[11,13,19]],['recovery',[20]],['massive',[]]]){
  test('Valenthia preserves downed opponents in initiative until '+label,t=>{
    const {game,store,id}=fixture(t),ctx=combatContext(game,store,id),s=ctx.state;
    s.sourceImport={mode:'independent-local',archive:{source:{campaignId:'valenthia'}}};
    s.initialization={sourceCampaignId:'valenthia'};
    s.character.id=s.combat.order[0].id='v';
    const foe=s.world.actors.find(a=>a.id===s.combat.order[1].id);
    foe.hp={current:5,max:10};
    delete foe.deathSaves;
    deterministicDice(game,[...faces]);
    game.damage(ctx,'fall',foe,label==='massive'?15:6,'force');
    game.maybeEndCombat(s,ctx);
    for(const face of faces){
      assert.ok(s.combat);
      game.nextTurn(s,ctx);
      assert.equal(ctx.evidence.outcomes.at(-1).roll.faces[0],face);
      game.maybeEndCombat(s,ctx);
    }
    if(label==='recovery'){
      assert.equal(foe.hp.current,1);
      assert.equal(foe.defeated,false);
      assert.equal(s.combat.order[s.combat.index].id,foe.id);
    }else{
      assert.equal(s.combat,null);
      if(label==='stable')assert.equal(foe.deathSaves.successes,3);
      else assert.equal(foe.dead,true);
    }
  });
}

test('independent melee NPC can approach and act with bounded actual movement',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');enemy.attacks=[enemy.attacks[0]];ctx.state.scene.markers[1].x=80;ctx.state.combat.index=1;deterministicDice(game,[1]);
  const outcome=game.npcTurn(ctx,{operationId:'npc',actorId:enemy.id,targetId:'hero',action:'attack',basis:'Synthetic hostile guard approaches the known hero.'});assert.equal(outcome.hit,false);assert.equal(ctx.state.scene.markers[1].x,280);assert.equal(outcome.nextActorId,'hero');
});

test('secret disclosure rationale cannot reach player projection or narrator',async t=>{
  const sentinel='SECRET-MOTIVE-SENTINEL';
  const {game,store,provider,id:seed}=fixture(t,{rounds:[output([call('reveal',{operationId:'meet',kind:'actor',id:'nessa-reed',basis:sentinel}),finished(true)]),output()]});
  const id=cloneCampaign(store,seed,s=>{s.scene.id='atlas.north-quay-glazier.a8e604f7';s.scene.locationId=s.scene.id;});await submit(game,id,'I greet the glazier.');
  assert.ok(!JSON.stringify(game.view(id)).includes(sentinel));assert.ok(!JSON.stringify(provider.narration[0]).includes(sentinel));assert.ok(JSON.stringify(store.events(id)).includes(sentinel));
});

test('proposals refuse hidden transfer options before presenting player authority',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);
  assert.throws(()=>game.execute(ctx,'propose_action',{actionId:'transfer',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,options:{toId:'hidden-npc',quantity:1000}}),/dedicated/);assert.equal(ctx.evidence.proposals.length,0);
  assert.throws(()=>game.execute(ctx,'propose_action',{actionId:'second-wind',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,options:{toId:'hidden-npc'}}),/undisclosed/);
});

test('changing models after interruption preserves all completed rounds and original dice',async t=>{
  const {game,store,provider,id}=fixture(t,{rounds:[output([call('perform_action',action('second-wind')),finished(true)]),Object.assign(new Error('Account changed'),{code:'model_unavailable'})]});
  const requestId=randomUUID();await assert.rejects(submit(game,id,'Second Wind',{kind:'action',actionId:'second-wind'},{requestId}));const old=store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result;
  game.setModel('new-account-model');provider.rounds.push(output());await game.retry({campaignId:id,requestId});assert.deepEqual(store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')).result,old);
  assert.deepEqual(store.request(id,requestId).result.evidence.providerModels,[{round:0,model:'fixture-model'},{round:1,model:'new-account-model'}]);
});

test('Nessa scheme uses fictional time and delivers only a request after actual travel interval',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);ctx.state.combat=null;ctx.state.clock={day:1,minute:1080};
  const result=game.reviewScheme(ctx,{operationId:'seek-watch',schemeId:'nessa-search',basis:'Actual day-one evening trigger, no returned apprentice.'});assert.equal(result.outcome.kind,'seeking-watch');assert.equal(game.dueSchemes(ctx.state).length,0);
  ctx.state.clock.minute=1090;const delivered=game.reviewScheme(ctx,{operationId:'contact-watch',schemeId:'nessa-search',basis:'Ten accepted fictional minutes elapsed and the actual patrol remains present.'});assert.equal(delivered.outcome.kind,'request-delivered');assert.equal(ctx.state.world.actors.find(a=>a.id==='quay-guard').heardReports.length,1);assert.equal(ctx.state.known.facts.length,0);
});

test('Orlan cannot complete a prepared extraction before time and actual prerequisites permit it',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);ctx.state.combat=null;ctx.state.clock={day:2,minute:1080};ctx.state.world.schemes.find(s=>s.id==='nessa-search').status='resolved';
  const start=game.reviewScheme(ctx,{operationId:'begin-hoist',schemeId:'orlan-extraction',basis:'The actual contracted workers and apparatus remain present.'});assert.equal(start.status,'in-progress');assert.equal(ctx.state.world.mechanism,undefined);
  ctx.state.clock.minute=1092;deterministicDice(game,[12]);const result=game.reviewScheme(ctx,{operationId:'finish-hoist',schemeId:'orlan-extraction',basis:'The prepared twelve-minute interval elapsed without an intervening threat.'});assert.equal(result.roll.source,'synthetic-arithmetic-fixture');assert.equal(ctx.state.world.mechanism.prismRemoved,true);assert.equal(ctx.state.world.mechanism.custody.holderId,'orlan-voss');assert.equal(ctx.state.known.facts.length,0);
});

test('multiclass Second Wind heals using fighter level rather than total level',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.level=5;hero.classLevels={fighter:2,wizard:3};hero.hp.current=1;
  ctx.request.command={kind:'action',actionId:'second-wind'};deterministicDice(game,[7]);
  const result=game.perform(ctx,action('second-wind'));
  assert.equal(result.roll.modifier,2);assert.equal(result.healed,9);assert.equal(hero.hp.current,10);
});

test('Extra Attack continues the same action across explicit attack requests and respects loading',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character,budget=ctx.state.combat.budgets.hero;
  hero.attackCount=2;const enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');enemy.hp={current:100,max:100,temp:0};
  deterministicDice(game,[1,1,1]);
  game.playerAttack(ctx,'first',ctx.request.command);assert.equal(budget.action,0);assert.equal(budget.attacksRemaining,1);
  game.playerAttack(ctx,'second',ctx.request.command);assert.equal(budget.action,0);assert.equal(budget.attacksRemaining,0);
  assert.throws(()=>game.playerAttack(ctx,'third',ctx.request.command),/No action remaining/);
  budget.action=1;hero.attacks.find(a=>a.id==='longsword').loading=true;
  game.playerAttack(ctx,'loading-first',ctx.request.command);assert.equal(budget.attacksRemaining,1);
  assert.throws(()=>game.playerAttack(ctx,'loading-second',ctx.request.command),/loading weapon/);
});

test('two available Action Surge uses cannot both be spent on the same combat turn',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),pool=ctx.state.character.resources.find(r=>r.id==='actionSurge');pool.current=pool.max=2;
  ctx.request.command={kind:'action',actionId:'action-surge'};
  game.perform(ctx,action('action-surge'));ctx.performed=false;
  assert.throws(()=>game.perform(ctx,action('action-surge')),/only once/);assert.equal(pool.current,1);
});

test('multiclass short rest requires exact class dice and keeps aggregate pool synchronized',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character;
  ctx.state.combat=null;ctx.state.scene.safeShortRest=true;hero.level=5;hero.hp={current:1,max:60,temp:0};
  hero.hitDice={current:5,max:5,sides:null,pools:[{classId:'fighter',sides:10,current:2,max:2},{classId:'wizard',sides:6,current:3,max:3}]};
  const pool=hero.resources.find(r=>r.id==='hitDice');pool.current=pool.max=5;
  assert.throws(()=>game.rest(ctx,'ambiguous',{actionId:'short-rest',options:{hitDice:1}}),/each class/);assert.equal(hero.hp.current,1);
  deterministicDice(game,[8,4]);game.rest(ctx,'precise',{actionId:'short-rest',options:{hitDiceByClass:{fighter:1,wizard:1}}});
  assert.deepEqual(ctx.evidence.rolls.map(r=>r.sides),[10,6]);assert.equal(hero.hp.current,17);assert.equal(hero.hitDice.current,3);assert.equal(pool.current,3);assert.deepEqual(hero.hitDice.pools.map(p=>p.current),[1,2]);
});

test('multiclass long rest demands recovery allocation when different spent dice compete',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character;
  ctx.state.combat=null;ctx.state.scene.safeLongRest=true;hero.level=5;hero.hp.current=1;
  hero.hitDice={current:0,max:5,sides:null,pools:[{classId:'fighter',sides:10,current:0,max:2},{classId:'wizard',sides:6,current:0,max:3}]};
  const pool=hero.resources.find(r=>r.id==='hitDice');pool.current=0;pool.max=5;
  assert.throws(()=>game.rest(ctx,'ambiguous',{actionId:'long-rest'}),/which class/);assert.equal(hero.hp.current,1);
  game.rest(ctx,'chosen',{actionId:'long-rest',options:{recoverHitDiceByClass:{fighter:2}}});
  assert.equal(hero.hp.current,hero.hp.max);assert.equal(pool.current,2);assert.deepEqual(hero.hitDice.pools.map(p=>p.current),[2,0]);
});

test('high-level supported spell may use an explicit higher slot without changing another pool',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.resources.push({id:'spellSlots9',name:'9th-level slots',current:1,max:1,recovery:'long rest'});
  const first=hero.resources.find(r=>r.id==='spellSlots1');const before=first.current;
  const result=game.cast(ctx,'upcast',{spellId:'mage-armor',options:{slotLevel:9}});
  assert.equal(result.slotLevel,9);assert.equal(hero.resources.find(r=>r.id==='spellSlots9').current,0);assert.equal(first.current,before);
});

test('pact slot use is an explicit pool choice and unavailable standard slots are not substituted',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.resources.push({id:'pactMagic',name:'Pact Magic',slotLevel:3,current:2,max:2,recovery:'short rest'});
  const before=hero.resources.find(r=>r.id==='spellSlots1').current;
  assert.throws(()=>game.cast(ctx,'no-substitution',{spellId:'mage-armor',options:{slotLevel:3}}),/selected pool/);
  const result=game.cast(ctx,'pact',{spellId:'mage-armor',options:{slotLevel:3,slotResourceId:'pactMagic'}});
  assert.equal(result.slotResourceId,'pactMagic');assert.equal(hero.resources.find(r=>r.id==='pactMagic').current,1);assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before);
});

test('cantrip scaling uses total level and casting armor restrictions prevent spending',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.level=17;hero.classLevels={wizard:3,fighter:14};ctx.state.world.actors.find(a=>a.id==='yard-guardian-1').hp={current:100,max:100,temp:0};
  ctx.state.scene.markers.find(m=>m.id==='yard-guardian-1').x=400;deterministicDice(game,[18,1,2,3,4]);game.cast(ctx,'scaled',{spellId:'fire-bolt',targetId:'yard-guardian-1'});
  assert.equal(ctx.evidence.rolls.find(r=>r.purpose==='damage').count,4);
  ctx.state.combat.budgets.hero.action=1;hero.castingBlockedByArmor=true;
  const before=hero.resources.find(r=>r.id==='spellSlots1').current;assert.throws(()=>game.cast(ctx,'armor',{spellId:'mage-armor'}),/armor without proficiency/);assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before);
});

test('unarmed flat damage rolls only the attack and does not require a manufactured inventory item',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.attacks.push({id:'unarmed',name:'Unarmed strike',unarmed:true,reach:5,attackBonus:5,damage:{count:0,sides:0,modifier:4,type:'bludgeoning'}});
  ctx.state.world.actors.find(a=>a.id==='yard-guardian-1').vulnerabilities=[];deterministicDice(game,[20]);const result=game.playerAttack(ctx,'unarmed',{attackId:'unarmed',targetId:'yard-guardian-1'});
  assert.equal(result.critical,true);assert.equal(result.damage,4);assert.equal(ctx.evidence.rolls.length,1);assert.equal(result.damageRoll,undefined);
});

test('reach melee weapons avoid ranged adjacency disadvantage and long-range shots apply disadvantage',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character,enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');
  deterministicDice(game,[15,15,8]);const melee=game.attackRoll(ctx,'reach',hero,enemy,{id:'glaive',reach:10,ranged:false,attackBonus:5,damage:'1d10+3'},{player:true});
  assert.equal(melee.roll.count,1);ctx.state.scene.markers.find(m=>m.id===enemy.id).x=640;
  const ranged=game.attackRoll(ctx,'long-range',hero,enemy,{id:'shortbow',range:30,longRange:120,ranged:true,attackBonus:4,damage:'1d6+2'},{player:true});
  assert.equal(ranged.roll.count,2);assert.equal(ranged.face,8);
});

test('reference-only innate grants cannot use an automated spell resolver or spend a class slot',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'});const ctx=combatContext(game,store,id),hero=ctx.state.character,spell=hero.spells.find(s=>s.id==='mage-armor');
  spell.castingProfiles=[{classId:'innate-grant',ability:'cha',prepared:true,referenceOnly:true}];spell.supported=false;spell.automation='reference';
  const before=hero.resources.find(r=>r.id==='spellSlots1').current;
  assert.throws(()=>game.cast(ctx,'innate',{spellId:'mage-armor'}),{code:'UNSUPPORTED_ACTION'});assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before);assert.equal(ctx.state.combat.budgets.hero.action,1);
  spell.castingProfiles.push({classId:'wizard',ability:'int',spellAttackModifier:5,spellSaveDC:13,prepared:true});
  assert.throws(()=>game.cast(ctx,'wrong-profile',{spellId:'mage-armor',options:{castingClassId:'innate-grant'}}),{code:'UNSUPPORTED_ACTION'});
  const result=game.cast(ctx,'normal-profile',{spellId:'mage-armor',options:{castingClassId:'wizard'}});assert.equal(result.spellId,'mage-armor');assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before-1);
});

test('nonproficient armor physical checks request two actual d20 and persist the lower result once',async t=>{
  const {game,store,id:initial}=fixture(t,{delegateDice:false,rounds:[output([call('perform_action',action('check',{skillId:'athletics',dc:10})),finished(true)]),output()]});
  const id=cloneCampaign(store,initial,s=>{s.character.castingBlockedByArmor=true;}),requestId=randomUUID();
  await assert.rejects(submit(game,id,'Make the established Strength check.',{kind:'action',actionId:'check',skillId:'athletics'},{requestId}),e=>e.code==='PLAYER_ROLL_REQUIRED'&&e.details.count===2&&e.details.mode==='disadvantage');
  assert.equal(store.load(id).revision,0);assert.equal(store.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
  const pending=game.view(id).pending[0];await game.provideRolls({campaignId:id,requestId,purpose:pending.requiredRoll.purpose,faces:[19,2]});
  const receipt=store.receipts(id,requestId).find(r=>r.operationId.startsWith('dice:')),check=store.load(id).world.checks.at(-1);
  assert.deepEqual(receipt.result.faces,[19,2]);assert.equal(receipt.result.total,7);assert.equal(receipt.result.mode,'disadvantage');assert.equal(check.success,false);
  await game.retry({campaignId:id,requestId});assert.equal(store.events(id).length,1);assert.deepEqual(store.receipts(id,requestId).find(r=>r.operationId===receipt.operationId).result,receipt.result);
});

test('monk unarmed mechanics reevaluate current weapons instead of retaining a stale Martial Arts benefit',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),hero=ctx.state.character,enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');
  hero.classLevels={monk:3};hero.abilities.dex=18;for(const i of hero.inventory)i.equipped=i.id==='longsword';hero.attacks.find(a=>a.id==='longsword').monkWeapon=false;
  hero.attacks.push({id:'unarmed',unarmed:true,requiresMonkWeapons:true,monkLevel:3,name:'Unarmed strike',reach:5,attackBonus:6,damage:{count:1,sides:4,modifier:4,type:'bludgeoning'}});
  enemy.vulnerabilities=[];enemy.hp={current:100,max:100,temp:0};deterministicDice(game,[20,20,2,3]);
  const armed=game.playerAttack(ctx,'non-monk-weapon',{attackId:'unarmed',targetId:enemy.id});assert.equal(armed.damage,4);assert.equal(armed.attack.modifier,5);
  hero.inventory.find(i=>i.id==='longsword').equipped=false;ctx.state.combat.budgets.hero.action=1;
  const unarmed=game.playerAttack(ctx,'martial-arts',{attackId:'unarmed',targetId:enemy.id});assert.equal(unarmed.damage,9);assert.equal(unarmed.attack.modifier,6);
});

test('reference-only natural attacks reject before equipment, action budget or dice',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id);
  ctx.state.character.attacks.push({id:'reference-grapple',name:'Reference natural attack',natural:true,supported:false,automation:'reference'});
  assert.throws(()=>game.playerAttack(ctx,'reference-natural',{attackId:'reference-grapple',targetId:'yard-guardian-1'}),{code:'UNSUPPORTED_ACTION'});
  assert.equal(ctx.state.combat.budgets.hero.action,1);assert.equal(ctx.evidence.rolls.length,0);
});

test('occupied hands stop somatic casting before slot spend while a two-handed weapon can be held in one hand',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'}),ctx=combatContext(game,store,id),hero=ctx.state.character;
  const weapon=hero.inventory.find(i=>hero.attacks.some(a=>(a.itemId||a.id)===i.id));weapon.equipped=true;hero.attacks.find(a=>(a.itemId||a.id)===weapon.id).twoHanded=true;
  hero.inventory.push({id:'synthetic-shield',name:'Synthetic shield',quantity:1,equipped:true,armorCategory:'shield',shield:true});
  const before=hero.resources.find(r=>r.id==='spellSlots1').current;
  assert.throws(()=>game.cast(ctx,'hands-full',{spellId:'mage-armor'}),e=>e.code==='UNSUPPORTED_ACTION'&&/free hand/.test(e.message));
  assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before);assert.equal(ctx.state.combat.budgets.hero.action,1);assert.equal(ctx.evidence.rolls.length,0);
  hero.inventory.find(i=>i.id==='synthetic-shield').equipped=false;
  const result=game.cast(ctx,'one-hand-hold',{spellId:'mage-armor'});assert.equal(result.spellId,'mage-armor');assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,before-1);
});

test('material casting with occupied hands requires an explicit class-appropriate holy-symbol shield mount',t=>{
  const {game,store,id}=fixture(t),ctx=combatContext(game,store,id),hero=ctx.state.character;
  hero.spells.push({id:'light',name:'Light',level:0,prepared:true,components:'V, M',classId:'cleric',supported:true});
  hero.inventory.push({id:'synthetic-holy-symbol',name:'Synthetic holy symbol',kind:'holy-symbol',allowedClassIds:['cleric'],quantity:1,equipped:false});
  assert.throws(()=>game.cast(ctx,'unrecorded-mount',{spellId:'light'}),{code:'UNSUPPORTED_ACTION'});assert.equal(ctx.state.combat.budgets.hero.action,1);
  hero.inventory.find(i=>i.id==='synthetic-holy-symbol').mountedOnItemId='shield';
  const result=game.cast(ctx,'recorded-mount',{spellId:'light'});assert.equal(result.spellId,'light');assert.ok(hero.effects.some(e=>e.id==='light'));
});

test('Dueling recalculates its damage bonus when current held weapons differ from creation',t=>{
  const {game,store,id}=fixture(t),ctx=combatContext(game,store,id),hero=ctx.state.character,enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');
  const attack=hero.attacks.find(a=>a.id==='longsword');attack.duelingStyle=true;attack.duelingBonusApplied=2;attack.ranged=false;
  hero.inventory.push({id:'synthetic-offhand',name:'Offhand weapon',quantity:1,equipped:true});hero.attacks.push({id:'synthetic-offhand',itemId:'synthetic-offhand'});
  enemy.vulnerabilities=[];enemy.hp={current:100,max:100,temp:0};deterministicDice(game,[15,1,15,1]);
  const dual=game.playerAttack(ctx,'two-weapons',{attackId:'longsword',targetId:enemy.id});assert.equal(dual.damage,4);
  hero.inventory.find(i=>i.id==='synthetic-offhand').equipped=false;ctx.state.combat.budgets.hero.action=1;
  const single=game.playerAttack(ctx,'one-weapon',{attackId:'longsword',targetId:enemy.id});assert.equal(single.damage,6);
});

test('Artificer Tools Required applies to supported spells even without a printed material component',t=>{
  const {game,store,id}=fixture(t,{starterId:'wizard'}),ctx=combatContext(game,store,id),hero=ctx.state.character,spell=hero.spells.find(s=>s.id==='fire-bolt');
  spell.castingProfiles=[{classId:'artificer',ability:'int',spellAttackModifier:5,spellSaveDC:13,prepared:true,requiredFocus:'artificer-tools'}];
  assert.throws(()=>game.cast(ctx,'no-tools',{spellId:'fire-bolt',targetId:'yard-guardian-1'}),/focus or material component/);assert.equal(ctx.state.combat.budgets.hero.action,1);assert.equal(ctx.evidence.rolls.length,0);
  hero.inventory.push({id:'synthetic-thieves-tools',name:'Proficient tools fixture',kind:'tool-focus',allowedClassIds:['artificer'],quantity:1,equipped:false});
  ctx.state.scene.markers.find(m=>m.id==='yard-guardian-1').x=400;deterministicDice(game,[17,5]);
  const result=game.cast(ctx,'with-tools',{spellId:'fire-bolt',targetId:'yard-guardian-1'});assert.equal(result.damage,5);assert.equal(ctx.state.combat.budgets.hero.action,0);
});

test('transcript expansion uses one scoped batch for many parents and preserves reply placement',t=>{
  const {game,store,id}=fixture(t);
  for(let i=0;i<5;i++){
    const requestId='parent-'+i;
    store.beginRequest(id,{requestId,expectedRevision:i,input:'input '+i});
    store.receipt(id,requestId,'player-input-chat:1',{},()=>({replyRequestId:'r-'+i,input:'reply '+i}));
    store.commit(id,{requestId,expectedRevision:i,state:{...store.load(id),revision:i+1},assistant:'result '+i});
  }
  const batch=store.chatReplies.bind(store);
  let batches=0;
  store.chatReplies=(...args)=>{batches++;return batch(...args);};
  store.receipts=()=>assert.fail('Read one parent at a time');
  const view=game.view(id);
  assert.equal(batches,1);
  assert.deepEqual(view.transcript.map(row=>row.content),[0,1,2,3,4].flatMap(i=>['input '+i,'reply '+i,'result '+i]));
  assert.deepEqual(game.conversationHistory(id,3).map(row=>row.content),['result 3','input 4','reply 4','result 4']);
});
