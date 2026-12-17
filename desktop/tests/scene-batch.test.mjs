import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sceneBatchTool,sceneDraft,sceneIllustration,sceneSteps,sceneBrief} from '../src/scene-batch.mjs';

const event={eventJson:JSON.stringify({kind:'dialogue'})};
const object={kind:'object',id:'boat',label:'Wooden skiff'};
const call={arguments:{events:[event],pendingDecision:'Where next?',narration:'A quote only. Where next?',
  illustrations:[{kind:'object',id:'boat',query:'wooden skiff'}]}};
test('deterministic scene illustrations follow successful actions and require an exact verified selection',()=>{
  const steps=sceneSteps(call,'abc');
  assert.deepEqual(steps.map(s=>s.name),['record_fiction','finish_turn','search_visuals']);
  const search=steps.at(-1);
  const result={review:{status:'reviewed',matches:['checked']},requiredSubjects:[object],results:[{id:'checked'}]};
  const show=sceneIllustration(search,result);
  assert.equal(show.name,'show_visual');
  assert.deepEqual(show.arguments.subjects,[object]);
  assert.equal(show.arguments.assetId,'checked');
  assert.equal(sceneIllustration(search,{...result,requiredSubjects:[]}),null);
  assert.equal(sceneIllustration(search,{...result,review:{status:'timeout'}}),null);
  assert.equal(sceneIllustration(search,{...result,results:[{id:'different'}]}),null);
  assert.equal(sceneIllustration(search,{...result,results:[]}).name,'visual_unavailable');
  assert.equal(sceneIllustration({...search,subjectId:'hidden'},result),null);
});
test('a proposed reply cannot be used after a roll, an interrupted journey, a conflict or a partial batch',()=>{
  const steps=sceneSteps(call,'one');
  const results=steps.map(()=>({ok:true}));
  const ctx={finished:true,state:{pendingDecision:call.arguments.pendingDecision},actionErrors:[],evidence:{rolls:[]}};
  assert.equal(sceneDraft(call,results,ctx,steps),call.arguments.narration);
  assert.equal(sceneDraft(call,results.slice(0,-1),ctx,steps),null);
  for(const patch of [{finished:false},{actionErrors:[{}]},{evidence:{rolls:[{}]}},{state:{...ctx.state,world:{journey:{}}}},{state:{pendingDecision:'Other?'}}]){
    assert.equal(sceneDraft(call,results,{...ctx,...patch},steps),null);
  }
  for(const r of [{stopForDecision:true},{status:'encounter'},{ok:false}]){
    assert.equal(sceneDraft(call,[r,...results.slice(1)],ctx,steps),null);
  }
});
test('old pending requests keep their previous tool definitions and only public atlas locations enter the brief',()=>{
  const record={parameters:{type:'object'}};
  assert.deepEqual(sceneBatchTool(record,1).parameters.required,['events','pendingDecision']);
  assert.deepEqual(sceneBatchTool(record,2).parameters.required,['events','pendingDecision','narration']);
  assert.deepEqual(sceneBatchTool(record,3).parameters.required,['events','pendingDecision','narration','illustrations']);
  const here={id:'hill',name:'Harbor overlook'},there={id:'atlas.port',name:'North Quay'};
  const brief=sceneBrief({scene:here,known:{locations:[here,there]},world:{locations:[{id:'hidden',name:'Secret shipyard'}]}},'I return to North Quay and look for the secret shipyard.');
  assert.match(brief,/atlas.port/);
  assert.doesNotMatch(brief,/Secret shipyard/);
});
