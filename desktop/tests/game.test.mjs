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

test('independent melee NPC can approach and act with bounded actual movement',t=>{
  const {game,store,id}=fixture(t);const ctx=combatContext(game,store,id),enemy=ctx.state.world.actors.find(a=>a.id==='yard-guardian-1');enemy.attacks=[enemy.attacks[0]];ctx.state.scene.markers[1].x=80;ctx.state.combat.index=1;deterministicDice(game,[1]);
  const outcome=game.npcTurn(ctx,{operationId:'npc',actorId:enemy.id,targetId:'hero',action:'attack',basis:'Synthetic hostile guard approaches the known hero.'});assert.equal(outcome.hit,false);assert.equal(ctx.state.scene.markers[1].x,280);assert.equal(outcome.nextActorId,'hero');
});

test('secret disclosure rationale cannot reach player projection or narrator',async t=>{
  const sentinel='SECRET-MOTIVE-SENTINEL';
  const {game,store,provider,id:seed}=fixture(t,{rounds:[output([call('reveal',{operationId:'meet',kind:'actor',id:'nessa-reed',basis:sentinel}),finished(true)]),output()]});
  const id=cloneCampaign(store,seed,s=>s.scene.id='atlas.north-quay-glazier.a8e604f7');await submit(game,id,'I greet the glazier.');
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
