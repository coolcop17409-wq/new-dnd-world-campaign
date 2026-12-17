import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {isReference} from '../src/turn-mode.mjs';
import {checkTurnFacts,unverifiedGain,recapRolls} from '../src/turn-facts.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent,starterStatus} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';

const call=(name,args={},id=randomUUID())=>({name,arguments:args,id,namespace:'game'});
const reply=(text,...toolCalls)=>({text,toolCalls,output:[
  ...toolCalls.map(c=>({type:'function_call',call_id:c.id,namespace:c.namespace,name:c.name,arguments:JSON.stringify(c.arguments)})),
  ...(text?[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]:[])
]});
function fixture(t,rounds) {
  const root=mkdtempSync(join(tmpdir(),'turn-trust-')),store=new CampaignStore(root);
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const requests=[],stream=[];
  const provider={async respond(request){
    requests.push(request);const next=rounds.shift();assert.ok(next,'unexpected provider request');
    if(next instanceof Error)throw next;
    request.onDelta('UNVERIFIED DRAFT');
    return next;
  }};
  const game=new GameService({store,content:loadBundledContent(),characterCatalog:loadCharacterCatalog(),
    worldRepository:new WorldRepository({cacheDir:join(root,'world'),fetchImpl:async()=>{throw Error('offline');}}),
    provider,model:'fixture',conversationMode:'open'});
  const id=game.createCampaign({name:'Disposable',starterId:'fighter',characterName:'Ari'}).id;
  const send=(input,requestId=randomUUID())=>game.submit({campaignId:id,requestId,input,expectedRevision:store.load(id).revision},
    (value,meta)=>{if(value)stream.push([value,meta.phase,store.request(id,meta.requestId)?.status]);});
  return {game,id,store,send,stream,requests};
}
test('prefixes and marked asides make explicit reference mode read only',async t=>{
  for(const value of ['OOC:', '(OOC)', '/ooc', '[OOC]', 'O.O.C.', '**OOC:**', 'Out-of-character:', 'Reference:', 'Out of character']) {
    assert.ok(isReference(' '+value+' How tall?'),value);
  }
  assert.ok(isReference('How tall? (OOC)'));
  for(const phrase of ['I walk toward the reference desk.','Tell her I am out of character.','ooclook'])assert.ok(!isReference(phrase));
  const f=fixture(t,[reply('',call('more_tools')),reply('You are on North Quay.')]);
  const before=f.store.load(f.id);
  await f.send('(OOC) Where am I?');
  assert.ok(f.requests[1].tools.length>f.requests[0].tools.length);
  for(const request of f.requests) {
    assert.ok(request.tools.every(t=>!['resolve_action','apply_effects','record_fiction','roll_dice','apply_level_up','finish_turn'].includes(t.name)));
  }
  assert.deepEqual(f.store.load(f.id),before);
  assert.deepEqual(f.stream,[['You are on North Quay.','saved','committed']]);
});
test('bad batch identity cannot leave an applied prefix, or wait forever on retry',async t=>{
  const first=call('record_fiction',{operationId:'read-sign',basis:'Visible sign',sourceRefs:[],
    eventJson:JSON.stringify({kind:'discovery',subject:'fact',id:'shop-sign',text:'This is a sign.',certainty:'observed'})});
  const malformed=reply('The sign is there.',first,call('finish_turn',{changed:true,pendingDecision:'What next?'},first.id));
  const f=fixture(t,[malformed,malformed,reply('The pause is unchanged.')]);
  const view=await f.send('I look up.');
  assert.equal(view.pending.length,0);
  assert.equal(view.revision,0);
  assert.ok(!view.transcript.some(r=>r.content?.includes('The sign is there.')));
  const next=await f.send('OOC: Where am I?');
  assert.equal(next.revision,0);
});
test('a completed refusal, including a previously blank refusal envelope, does not hold the next turn',async t=>{
  const empty={text:'',toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'refusal',refusal:'I cannot answer that.'}]}]};
  const f=fixture(t,[empty,reply(''),reply('You can still ask questions.')]);
  for(const input of ['OOC: Is it open?', 'OOC: Who knows?', 'OOC: Can we continue?']){
    const view=await f.send(input);
    assert.equal(view.pending.length,0);assert.equal(view.revision,0);
  }
  assert.deepEqual(f.stream.map(([text])=>text).filter(t=>t.includes('UNVERIFIED')),[]);
  assert.equal(f.stream[0][0],'I cannot answer that.');
});
test('a false outcome that persists after correction bypasses neither search nor silent drafts',async t=>{
  const falseResult='You rolled 18 + 4 = 22 against DC 13. Success.';
  const f=fixture(t,[reply(falseResult),reply(falseResult),reply('No such result is recorded.')]);
  await f.send('I test my balance.');
  assert.match(f.requests[1].input.at(-1).content,/complete replacement answer/);
  await f.send('OOC: What happened?');
  assert.equal(f.store.searchTranscript(f.id,'18 + 4').length,0);
  assert.ok(!JSON.stringify(f.requests.at(-1).input).includes(falseResult));
  assert.ok(!JSON.stringify(f.stream).includes('18 + 4'));
  assert.equal(f.store.load(f.id).revision,0);
});
const hero={id:'player',currency:{gp:2},hp:{current:7,max:12},class:'Sorcerer',classes:[{id:'sorcerer',level:1}],
  level:1,resources:[],spells:[{id:'shield',name:'Shield'}]};
const context=()=>({evidence:{outcomes:[],rolls:[]},request:{input:'Sorcerer 2'},state:{character:structuredClone(hero)},base:{character:hero}});
const roll={actorId:'player',id:'balance',purpose:'balance',sides:20,count:1,faces:[12],modifier:3,total:15,dc:14,success:true,
  source:'player_reported',visibility:'public'};
test('a check needs its actor, faces, modifier, DC, mode and result on the same public record',()=>{
  const ctx=context();
  ctx.evidence.rolls.push(roll,{...roll,faces:[19],total:22,actorId:'npc'},{...roll,faces:[16],total:19,visibility:'dm'});
  assert.equal(checkTurnFacts(ctx,'You rolled 12 + 3 = 15 against DC 14. Success.'),null);
  for(const text of ['You rolled 12 + 4 = 16 against DC 14. Success.', 'You rolled 12 against DC 15.',
    'You rolled 12 against DC 14. Failure.', 'You rolled 19.', 'You rolled 16.', 'You rolled 12 with advantage.',
    'You rolled 12 with a modifier of +4.'])assert.ok(checkTurnFacts(ctx,text),text);
  assert.equal(checkTurnFacts(context(),'If you roll 12 + 3 = 15 against DC 14, that would work.'),null);
});
test('a percentile die label cannot manufacture a zero in a travel recap',()=>{
  const ctx={...context(),ooc:true,recapRolls:[{sides:100,faces:[97],total:97,modifier:0}]};
  assert.equal(checkTurnFacts(ctx,'All 21 daytime and nine nighttime occurrence rolls were 97 on a d100.'),null);
  assert.equal(checkTurnFacts(context(),'Travel checks use a d100.'),null);
  assert.ok(checkTurnFacts(ctx,'The occurrence rolls were 96 on a d100.'));
  assert.ok(checkTurnFacts(ctx,'The result was d100: 0.'));
  assert.ok(checkTurnFacts(context(),'The rolls were 97 on a d100.'));
});
test('a recap can refer back to an accepted public receipt without rolling or reusing it in play',t=>{
  const f=fixture(t,[]),before=f.store.load(f.id),next=structuredClone(before);
  const requestId=randomUUID();
  next.revision++;
  f.store.beginRequest(f.id,{requestId,expectedRevision:0,input:'Synthetic fixture.',command:{kind:'fixture'}});
  f.store.commit(f.id,{requestId,expectedRevision:0,state:next,assistant:'Test record.',changed:true,
    evidence:{rolls:[{...roll,actorId:before.character.id},{...roll,visibility:'dm'}],outcomes:[]}});
  const ctx=context();
  ctx.recapRolls=recapRolls(f.store,next,'What did I roll?');
  assert.equal(ctx.recapRolls.length,1);
  assert.ok(checkTurnFacts(ctx,'You rolled 12.'));
  ctx.ooc=true;
  assert.equal(checkTurnFacts(ctx,'You rolled 12.'),null);
  assert.deepEqual(ctx.evidence.rolls,[]);
});
test('concrete spending and spell claims cannot borrow an unrelated state change',()=>{
  const ctx=context();ctx.changed=true;
  for(const draft of ['You spend 1 gp.', 'You spent one spell slot.', 'You cast Shield.', 'You take 4 damage.'])assert.ok(checkTurnFacts(ctx,draft),draft);
  ctx.state.character.currency={gp:1};
  assert.equal(checkTurnFacts(ctx,'You pay 1 gp.'),null);
  assert.ok(checkTurnFacts(ctx,'You pay 2 gp.'));
  assert.ok(unverifiedGain(ctx,'You reach Sorcerer 2.'));
  assert.ok(unverifiedGain(ctx,'You learned Magic Missile.',loadCharacterCatalog()));
  assert.ok(!unverifiedGain(ctx,'You learned Shield.'));
});
test('starter status works offline, preserves prior selections and distinguishes references',()=>{
  const bundled=loadBundledContent();
  assert.equal(starterStatus(bundled,true).channel,'bundled');
  assert.match(starterStatus(bundled).message,/current/);
  assert.equal(starterStatus({...bundled,sha256:'a'.repeat(64)},true).channel,'local');
});

test('a roll table needs actual public dice even when its rows use no verbs',()=>{
  const ctx=context();
  const table='| Check | Die face | Modifier | Total | Outcome |\n|---|---|---|---|---|\n|Balance|12|+3|15|Success|';
  assert.ok(checkTurnFacts(ctx,table));
  ctx.evidence.rolls.push(roll);
  assert.equal(checkTurnFacts(ctx,table),null);
  assert.ok(checkTurnFacts(ctx,table.replace('|15|','|19|')));
});
test('a due delivery without an attempt counter is a serializable tool result',t=>{
  const f=fixture(t,[]),state=f.store.load(f.id);
  state.world.schemes=[{id:'courier',actorId:'porter',resolver:'living-world',objective:'Deliver the note.',status:'waiting',nextDue:0}];
  const due=f.game.dueSchemes(state);
  assert.equal(due[0].id,'courier');
  assert.deepEqual(JSON.parse(JSON.stringify(due)),due);
});

test('a delayed statement cannot swap the dispatch, delivery and public disclosure clocks',()=>{
  const ctx=context();ctx.request.requestId='now';ctx.trustVersion=1;
  ctx.state.world={news:[{disclosure:{eventId:'now:briefing',source:'delivery'}}],
    living:{owners:[{type:'dispatch',lastOutcome:{eventId:'delivery',route:{departed_at:'D2T11:00',arrived_at:'D2T12:00'}}}]}};
  assert.match(checkTurnFacts(ctx,'Brin sent word at noon.'),/left at D2T11:00/);
  assert.match(checkTurnFacts(ctx,'The message arrived at 12:25 pm.'),/arrived at D2T12:00/);
  assert.equal(checkTurnFacts(ctx,'He sent the message at 11 am. I got word at noon.'),null);
});

test('a pending reaction question and existing equipment do not manufacture a cast or image requirement',async()=>{
  const {narrativeIntroductions}=await import('../src/visual-introductions.mjs');
  assert.deepEqual(narrativeIntroductions('A deep breath steadies your sword hand.'),[]);
  assert.equal(narrativeIntroductions('You see a silver locket.').length,1);
  assert.equal(checkTurnFacts(context(),'**Do you cast Shield or let the touch land?**'),null);
  assert.ok(checkTurnFacts(context(),'You cast Shield. What next?'));
});

test('a local scene with old mirror fields saves only the current decision and clock',async t=>{
  const pendingDecision='A line of silver paint shows on the column. Examine it or move on?';
  const first=call('record_fiction',{operationId:'read-sign',basis:'Visible column',sourceRefs:[],
    eventJson:JSON.stringify({kind:'discovery',subject:'fact',id:'column',text:'A column bears silver paint.',certainty:'observed'})});
  const f=fixture(t,[reply('',first,call('finish_turn',{changed:true,pendingDecision})),reply('Silver paint catches the light.')]);
  const before=f.store.load(f.id);
  const copy=structuredClone(before);
  copy.id=randomUUID();copy.lineageId=randomUUID();
  copy.scene.pendingDecision='An earlier question';
  copy.scene.clock={...before.clock,minute:1};
  f.store.create(copy);
  await f.game.submit({campaignId:copy.id,requestId:'column',expectedRevision:0,input:'I glance at the column.'});
  const saved=f.store.load(copy.id);
  assert.equal(saved.pendingDecision,pendingDecision);
  assert.equal(saved.scene.pendingDecision,saved.pendingDecision);
  assert.deepEqual(saved.scene.clock,saved.clock);
  assert.deepEqual(f.store.load(f.id),before);
});

test('a shared initiative sentence checks player dice against the player clause in both orders',()=>{
  const ctx=context();
  const init={...roll,dc:null,purpose:'initiative',success:undefined};
  ctx.evidence.rolls.push({...init,actorId:'ren',faces:[7],modifier:1,total:8},
    {...init,faces:[2],modifier:2,total:4},
    {...init,actorId:'ren',purpose:'attack',faces:[5],modifier:3,total:8});
  const line='**Initiative** — Ren rolled 7 + 1 = **8**, you rolled 2 + 2 = **4**. His opening attack rolled 5 + 3 = **8** against AC 18. A miss.';
  assert.equal(checkTurnFacts(ctx,line),null);
  assert.equal(checkTurnFacts(ctx,'You rolled 2 + 2 = 4 and Ren rolled 7 + 1 = 8.'),null);
  assert.ok(checkTurnFacts(ctx,line.replace('2 + 2 = **4**','7 + 1 = **8**')));
  assert.ok(checkTurnFacts(ctx,line.replace('7 + 1 = **8**','9 + 1 = **10**')));
  ctx.evidence.rolls[0].visibility='dm';
  assert.ok(checkTurnFacts(ctx,line));
});
