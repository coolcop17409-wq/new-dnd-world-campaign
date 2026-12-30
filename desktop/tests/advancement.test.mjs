import test from 'node:test';
import assert from 'node:assert/strict';
import {advancementPoints,advancementStatus} from '../src/advancement.mjs';
import {reviewMilestone,announceMilestone,milestoneGuidance,visibleAward,withMilestoneReview} from '../src/milestone-review.mjs';
import {validateOpenToolArguments} from '../src/open-dm.mjs';
import {checkLevelDraft,executeLevel} from '../src/level-up.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {importedV} from './fixtures/source-level.mjs';
import {isReference} from '../src/turn-mode.mjs';
import {advancementInquiry,playerLevelText} from '../src/milestone-review.mjs';

const catalog=loadCharacterCatalog();
const fresh=level=>({character:{level,id:'hero',hp:{current:5}},revision:0,clock:{day:12},
  world:{encounters:[]},known:{quests:[],facts:[]},scene:{}});
const attempt=(state,id='act')=>({id,kind:'attempt',result:{actorId:state.character.id,outcome:'succeeded'}});
function turn(state,operations=[attempt(state)]) {
  return {state,base:structuredClone(state),changed:true,request:{requestId:'reply-'+state.revision++},
    evidence:{operations,outcomes:[]}};
}
function score(id,m=5,s=5,extra={}) {
  return {objectiveId:id,adventureId:id,operationId:'act',outcome:'Secured '+id,meaning:m,substance:s,
    rationale:'Lasting change through several difficult choices.',...extra};
}
const award=(state,m,s)=>reviewMilestone(turn(state),[score('result-'+state.revision,m,s)]);
function ending(scale='continental',kind='adventure',depth=20) {
  return {scale,ending:kind,priorObjectiveId:null,impact:'The player broke the blockade after winning the alliance. The fleet withdrew.',
    scores:{depth,stakes:16,challenge:16,agency:10,consequences:10,resolution:8}};
}
function finishQuest(state,id,completion,scope=completion?.scale) {
  state.known.quests.push({id,status:'active'});
  (state.world.living??={owners:[]}).owners.push({type:'undertaking',questId:id,scope});
  const ctx=turn(state,[{kind:'quest',id:'act',result:{questId:id,status:'completed'}}]);
  state.known.quests.at(-1).status='completed';
  return reviewMilestone(ctx,[score(id,5,4,{completion})]);
}
function acceptForFixture(state) {
  const row=state.progression.awards.at(-1);
  assert.equal(row.level,state.character.level+1);
  row.appliedBy='fixture';
  state.character.level=row.level;
}

test('all costs, threshold floors and independent opening alternatives',()=>{
  const costs=[6,12,90,115,140,165,190,215,240,265,290,315,340,365];
  assert.deepEqual(costs.map((_,i)=>advancementStatus(fresh(i+1)).cost),costs);
  assert.equal(costs.reduce((a,b)=>a+b),2748);
  for(let m=0;m<=5;m++)for(let s=0;s<=5;s++)
    assert.equal(advancementPoints(m,s),m>=3&&s>=2?m*s:0);
  for(const n of [-1,6,1.5,NaN,'4'])assert.throws(()=>advancementPoints(n,4),{code:'INVALID_ACTION'});
  const state=fresh(1);
  award(state,2,5);
  assert.equal(state.progression,undefined);
  assert.equal(award(state,3,2).level,2);
  acceptForFixture(state);
  for(let i=0;i<2;i++)award(state,3,2);
  assert.equal(advancementStatus(state).met,false);
  assert.equal(award(state,4,3).level,3);
  acceptForFixture(state);
  assert.deepEqual([advancementStatus(state).points,advancementStatus(state).met],[12,false]);
});

test('the strongest accomplishments must be distinct and earned at this level',()=>{
  for(const level of [3,4,5,6,7,8,9]){
    const state=fresh(level), threshold=advancementStatus(state).cost;
    while(advancementStatus(state).points<threshold)award(state,3,3);
    assert.equal(state.progression.awards,undefined);
    const ctx=turn(state),hit=score('key',4,level<5?3:4);
    reviewMilestone(ctx,[hit]);
    reviewMilestone(ctx,[hit]);
    reviewMilestone(turn(state),[hit]);
    assert.equal(state.progression.accomplishments.filter(e=>e.objectiveId==='key').length,1);
    if(level>=8) {
      assert.equal(state.progression.awards,undefined);
      award(state,4,4);
    }
    assert.equal(state.progression.awards.length,1);
    assert.equal(state.progression.awards[0].level,level+1);
    assert.equal(state.character.level,level);
    const carry=advancementStatus(state).points;
    assert.ok(carry>0);
    acceptForFixture(state);
    assert.deepEqual([advancementStatus(state).points,advancementStatus(state).met],[carry,false]);
  }
});

test('one unscored quest, private events, failed actions, routine play and malformed batches cannot grant points',()=>{
  const state=fresh(8);
  const ctx=turn(state);
  reviewMilestone(ctx,null);
  for(const bad of [{...ctx,ooc:true},{...ctx,changed:false}])
    assert.throws(()=>reviewMilestone(bad,[score('bad')]),{code:'INVALID_ACTION'});
  for (const op of [{privateToDM:true},{preparationOnly:true},{kind:'time'},{kind:'dialogue'},
    {kind:'quest',result:{status:'accepted'}},{kind:'quest',result:{status:'completed',questId:'never-accepted'}},
    {result:{actorId:'hero',outcome:'failed'}},{result:{actorId:'npc',outcome:'succeeded'}}]) {
    const c=turn(state,[attempt(state),{...attempt(state,'invalid'),...op}]);
    assert.throws(()=>reviewMilestone(c,[score('good'),score('bad',5,5,{operationId:'invalid'})]),{code:'INVALID_ACTION'});
    assert.equal(state.progression,undefined);
  }
  assert.throws(()=>reviewMilestone(ctx,{id:'major',operationId:'act',outcome:'Claim'}),{code:'INVALID_ACTION'});
});

test('separate outcomes can share a reply, while hand-ins and second citations cannot duplicate credit',()=>{
  const s=fresh(5), c=turn(s,[
    {kind:'relationship',id:'truce',result:{fromId:'ally',toId:'hero',disposition:'trusted'}},
    {kind:'discovery',id:'route',result:{id:'bridge',subject:'fact',certainty:'observed'}},
    {kind:'end-local-encounter',id:'peace',result:{encounterId:'bridge',resolution:'ceasefire'}}]);
  s.world.encounters.push({id:'bridge',status:'resolved',resolution:'ceasefire'});
  reviewMilestone(c,[score('pact',4,4,{operationId:'truce'}),score('way',3,2,{operationId:'route'}),
    score('pact',4,5,{operationId:'peace'}),score('alias',5,5,{operationId:'route'})]);
  assert.equal(advancementStatus(s).points,22);
  assert.deepEqual(c.evidence.advancement.map(e=>[e.objectiveId,e.day,e.level]),[['pact',12,5],['way',12,5]]);
  finishQuest(s,'pact',null,'regional');
  assert.equal(advancementStatus(s).points,22);
});

test('regional completions cannot bypass the AP cap, actual scope, grade or unique ending',()=>{
  const s=fresh(10);
  for(let i=0;i<18;i++)award(s,5,5);
  assert.equal(advancementStatus(s).points,265);
  assert.equal(finishQuest(s,'local',null,'regional'),undefined);
  s.known.quests.push({id:'merely-accepted',status:'accepted'});
  const unplayed=turn(s,[{kind:'quest',id:'act',result:{questId:'merely-accepted',status:'completed'}}]);
  s.known.quests.at(-1).status='completed';
  assert.throws(()=>reviewMilestone(unplayed,[score('merely-accepted',5,5,{completion:ending()})]),/Acceptance alone/);
  assert.throws(()=>finishQuest(s,'regional',ending(),'regional'),{code:'INVALID_ACTION'});
  assert.equal(finishQuest(s,'short',ending('continental','adventure',19)),undefined);
  assert.equal(advancementStatus(s).met,false);
  assert.equal(finishQuest(s,'fleet',ending()).level,11);
  assert.equal(advancementStatus(s).points,20);
  acceptForFixture(s);
  assert.equal(advancementStatus(s).met,false);
  const c=turn(s), reuse=ending('continental','decisive-adventure');
  reuse.priorObjectiveId='fleet';
  assert.throws(()=>reviewMilestone(c,[score('second',5,4,{adventureId:'fleet',completion:reuse})]),{code:'INVALID_ACTION'});
  assert.equal(advancementStatus(s).points,20);
});

test('a major ending can precede the AP threshold, without crossing a border or taking a quest',()=>{
  const s=fresh(10);
  const c=ending();
  c.priorObjectiveId='alliance';
  assert.throws(()=>reviewMilestone(turn(s),[score('fleet',5,5,{completion:c})]),{code:'INVALID_ACTION'});
  reviewMilestone(turn(s),[score('alliance',4,4,{adventureId:'fleet'})]);
  reviewMilestone(turn(s),[score('fleet',5,5,{completion:c})]);
  assert.equal(advancementStatus(s).met,true);
  assert.equal(s.progression.awards,undefined);
  for(let i=0;i<9;i++)award(s,5,5);
  assert.equal(s.progression.awards[0].level,11);
  assert.equal(advancementStatus(s).points,1);
});

test('levels 11 through 15 require independently resolved conflicts at the correct scale',()=>{
  const s=fresh(10);
  for (const [id,scale,kind] of [['first','continental','adventure'],['turn','continental','decisive-adventure'],
    ['peace','continental','storyline'],['threat','global','adventure'],['end','global','storyline']]) {
    const {level,cost}=advancementStatus(s);
    if(level>10) {
      finishQuest(s,'insufficient-'+level,ending(level===14?'global':'continental','adventure'));
      assert.equal(advancementStatus(s).met,false);
    }
    assert.equal(finishQuest(s,id,ending(scale,kind)),undefined);
    assert.equal(advancementStatus(s).met,true);
    for(let i=0;i<Math.ceil(cost/25)&&!advancementStatus(s).pending;i++)award(s,5,5);
    acceptForFixture(s);
  }
  assert.equal(s.character.level,15);
  assert.equal(s.progression.awards.length,5);
  assert.throws(()=>award(s,5,5),{code:'INVALID_ACTION'});
  assert.match(milestoneGuidance(s),/no further levels/);
});

test('an imported character has no starting credit, holds an offer through danger and receives it exactly once',async()=>{
  const s=importedV(), before=structuredClone(s.character), clock=structuredClone(s.clock);
  assert.equal(advancementStatus(s).points,0);
  assert.match(milestoneGuidance(s),/two distinct victories/);
  assert.equal(s.progression,undefined);
  s.combat={round:1};
  for(let i=0;i<9;i++)award(s,5,5);
  const c=turn(s);
  assert.ok(checkLevelDraft({...c,reviewMilestones:2},'You have earned level 9!'));
  assert.equal(announceMilestone(c,catalog),'');
  assert.deepEqual(visibleAward(s),{});
  s.combat=null;
  s.world.journey={incident:{pending:true}};
  assert.equal(announceMilestone(c,catalog),'');
  delete s.world.journey;
  assert.equal(announceMilestone({...c,ooc:true},catalog),'');
  assert.match(announceMilestone(c,catalog),/earned level 9/);
  assert.equal(announceMilestone(c,catalog),'');
  assert.deepEqual(visibleAward(s),{levelOffer:{level:9}});
  assert.deepEqual(s.character,before);
  assert.deepEqual(s.clock,clock);
  const tracked=importedV();
  award(tracked,4,4);
  await assert.rejects(executeLevel({characterCatalog:catalog},{...turn(tracked),reviewMilestones:2},'apply_level_up',
    {targetLevel:9,classId:'rogue',learnSpells:[],optionsJson:null,basis:'Give me a level.'}),/No confirmed award/);
});

test('standalone questions are read-only without swallowing real choices or actions',()=>{
  for(const phrase of ['Can I level up?','Can we level up now?','Have I earned level 3 yet?',
    'Could I advance to level 2?','Am I eligible for level 5?','Did we earn a level-up?'])
    assert.ok(isReference(phrase),phrase);
  for(const phrase of ['Can I level up? I choose Fighter, fixed HP.','I open the gate. Can I level up?',
    'I take Fighter 2, fixed HP.','Level up the ground by the gate.'])
    assert.ok(!isReference(phrase),phrase);
});

for(const [level,cost,small,final] of [[1,6,0,[3,2]],[2,12,2,[3,4]],[3,90,15,[3,4]],
  [4,115,20,[3,4]],[5,140,24,[4,4]]]){
  test('level '+level+' pressure, qualifying result, delayed offer, honest readback and no duplicate credit',()=>{
    const s=fresh(level);
    const reply=message=>checkLevelDraft({state:s,base:s,reviewMilestones:2,ooc:true,changed:false,
      request:{input:'Can I level up now?'}},message);
    for(let i=0;i<small;i++)award(s,3,2);
    const before=structuredClone(s);
    assert.ok(!advancementStatus(s).met);
    if(small){
      assert.ok(advancementStatus(s).points>=cost);
      assert.match(advancementInquiry(s),/enough progress overall/);
    }
    assert.ok(reply('Yes, you can level up now.'));
    assert.ok(reply('You have earned level '+(level+1)+'.'));
    assert.deepEqual(s,before);
    s.scene.protected=true;
    assert.equal(award(s,...final).level,level+1);
    assert.equal(advancementStatus(s).points,small*6+final[0]*final[1]-cost);
    assert.match(advancementInquiry(s),/held for the next safe pause/);
    assert.match(reply('You’ve already earned level '+(level+1)+'. You can level up now.').fallback,/next safe pause/);
    assert.equal(reply('You’ve earned level '+(level+1)+'. We’ll wait until it’s safe.'),null);
    assert.deepEqual(visibleAward(s),{});
    s.scene.protected=false;
    s.progression.awards[0].announcedBy='safe';
    assert.match(advancementInquiry(s),/available now/);
    assert.equal(reply('You’ve earned level '+(level+1)+'. You can level up now.'),null);
    assert.ok(reply('You have earned level '+(level+2)+'.'));
    assert.ok(reply('You haven’t earned your next level yet.'));
    assert.equal(s.progression.awards.length,1);
    assert.equal(s.character.level,level);
  });
}

test('player replies explain progress even when asked for private scores, keeping health and choices intact',()=>{
  const s=fresh(3),ctx={state:s,request:{input:'OOC: How many AP do I have?'}};
  for(let i=0;i<10;i++)award(s,3,3);
  for(const draft of ['90/90 AP.','You have 90 advancement points.','Progress 90/90','You have 90 out of 90.','You have 90 points.']){
    const result=playerLevelText(ctx,draft);
    assert.match(result,/significant breakthrough/);
    assert.doesNotMatch(result,/\bAP\b|points|90/i);
  }
  const hp='You have 6/12 HP. You can increase Strength by 2.';
  assert.equal(playerLevelText(ctx,hp),hp);
  assert.equal(playerLevelText({...ctx,changed:true},'The family escapes. You earned 12 AP. What next?'),'The family escapes. What next?');
});

test('an early class selection cannot promise automatic application or lose a held award',()=>{
  const s=fresh(3);
  const ctx={state:s,base:s,reviewMilestones:2,changed:false,request:{input:'I choose Fighter 4, +2 Strength and fixed HP. Apply it now.'}};
  assert.ok(checkLevelDraft(ctx,'I’ll apply your chosen advancement at the next eligible safe pause.'));
  assert.ok(checkLevelDraft(ctx,'Your choices are noted for when level 4 unlocks.'));
  for(let i=0;i<5;i++)award(s,5,4);
  s.scene.protected=true;
  assert.match(checkLevelDraft(ctx,'Your choices are confirmed. You won’t need to repeat them.').fallback,/earned level 4/);
  assert.equal(checkLevelDraft(ctx,'Level 4 is earned. Choose at the next safe pause.'),null);
  assert.equal(s.character.level,3);
});

test('a delayed level choice retains all ordinary surplus and resets the next qualifying result',()=>{
  const s=fresh(1);
  award(s,5,5);
  award(s,4,4);
  assert.equal(advancementStatus(s).points,35);
  assert.equal(s.progression.awards.length,1);
  acceptForFixture(s);
  assert.equal(advancementStatus(s).met,false);
  assert.equal(award(s,4,3).level,3);
  assert.equal(advancementStatus(s).points,35);
});

test('finding an already visible item again never grants investigation credit',()=>{
  const s=fresh(1);
  s.world.objects=[{id:'letter',discovered:true}];
  const ctx=turn(s,[{kind:'discovery',id:'act',result:{subject:'item',certainty:'observed',id:'letter'}}]);
  assert.throws(()=>reviewMilestone(ctx,[score('letter')]),{code:'INVALID_ACTION'});
  assert.equal(s.progression,undefined);
});

test('both tool menus require structured reviews and preserve the old schema for retries',()=>{
  for(const name of ['finish_turn','record_scene']){
    const tool={name,parameters:{type:'object',required:[],properties:{}}};
    const current=withMilestoneReview(tool,2,10).parameters;
    assert.throws(()=>validateOpenToolArguments({},current));
    validateOpenToolArguments({milestone:null},current);
    validateOpenToolArguments({milestone:[score('final',5,5,{completion:ending()})]},current);
    const old={milestone:{id:'major',operationId:'act',outcome:'Ended'}};
    assert.throws(()=>validateOpenToolArguments(old,current));
    validateOpenToolArguments(old,withMilestoneReview(tool,1).parameters);
    assert.deepEqual(tool.parameters.required,[]);
  }
});
