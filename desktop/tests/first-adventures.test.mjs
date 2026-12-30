// Disposable local campaigns only. The provider supplies scripted tool calls,
// while real authority validation, state, level compiler, export and replay run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {GameService} from '../src/game.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {CampaignStore} from '../src/store.mjs';
import {publicIntroduction,firstAdventure,campaignOpening} from '../src/first-adventures.mjs';
import {reviewMilestone,announceMilestone,visibleAward,milestoneGuidance} from '../src/milestone-review.mjs';
import {sorcerer} from './fixtures/level-character.mjs';
import {geography} from '../src/local-research.mjs';
import {motives,openingScene} from '../src/opening-choice.mjs';
import {buildConversationContext} from '../src/conversation-context.mjs';
const catalog=loadCharacterCatalog(),content=loadBundledContent();
const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const batch=(...toolCalls)=>({id:randomUUID(),text:'',toolCalls,output:toolCalls.map(c=>({
  type:'function_call',namespace:'game',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments)
}))});
const reply=text=>({...batch(),text,output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
const finish=milestone=>call('finish_turn',{changed:true,pendingDecision:'Where do you go now?',milestone:milestone??null});
const fiction=(operationId,event)=>({operationId,eventJson:JSON.stringify(event),basis:'Disposable local exercise.',sourceRefs:[]});
const result=(id,description,outcome='succeeded')=>fiction(id,{kind:'attempt',actorId:'hero',description,outcome});
const recognize=(id,operationId,outcome)=>({id,operationId,outcome});
const gain=(targetLevel,classId='fighter',learnSpells=[],optionsJson=null)=>call('apply_level_up',{
  operationId:'gain',targetLevel,classId,learnSpells,optionsJson,basis:'Earned in play. Use only the player’s confirmed selections.'
});
function setup(t,origin='orath',custom=false){
  const root=mkdtempSync(join(tmpdir(),'sdnd-beginnings-'));
  const store=new CampaignStore(join(root,'save'));
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const queue=[],seen=[];
  const provider={async respond(req){
    if(req.tools.length===1&&req.tools[0].name==='review_player_authority'){
      const message=JSON.parse(req.input[0].content).currentPlayerMessage;
      return batch(call('review_player_authority',{decision:'authorized',playerQuote:message,previousQuestionQuote:null,
        finding:'Fixture supplies the exact action.',clarification:null}));
    }
    seen.push(req);
    const next=queue.shift();
    if(!next)throw Error('Fixture interrupted');
    return typeof next==='function'?next(req):next;
  }};
  const worldRepository=new WorldRepository({cacheDir:join(root,'world'),fetchImpl:async()=>{throw Error('Offline');}});
  const game=new GameService({store,provider,content,characterCatalog:catalog,conversationMode:'open',model:'fixture',worldRepository});
  const view=game.createCampaign({name:'Disposable',firstAdventureId:origin,openingAnswers:{},...(custom?{characterChoices:sorcerer()}:{characterName:'Pip',starterId:'wayfarer'})});
  const id=view.id;
  const submit=(input,requestId=randomUUID())=>game.submit({campaignId:id,input,requestId,expectedRevision:store.load(id).revision});
  return {id,root,store,game,view,seen,queue,submit,worldRepository};
}
const fixtures={
  orath:['We stopped the coach and found the way into the loft.','We freed the singers and replaced the captured addresses with a rehearsal.'],
  arden:['We got the passengers clear and reached the first boat.','We got both crews out, stopped the broker’s men and drained the lift.'],
  namarra:['We steadied the kitchen and reached the trapped millers.','The millers escaped, we cleared the outlet and led the hunters away.']
};
for(const start of publicIntroduction(2).starts){
  test(start.continent+' starts clean, verifies both larger sources and reaches level 3 through chat',async t=>{
    const {id,root,store,game,view,queue,seen,submit,worldRepository}=setup(t,start.id);
    const def=firstAdventure(start.id,2),initial=store.load(id),snap=await worldRepository.open({});
    const hierarchy=await geography(snap);
    assert.equal(view.character.level,1);
    assert.equal(view.scene.id,start.locationId);
    assert.ok(hierarchy.ids.has(start.locationId));
    assert.equal(view.introduction.id,start.id);
    assert.equal(view.rules.advancement,'milestone');
    assert.deepEqual([initial.revision,initial.world.schemes.length,initial.world.actors.length,
      view.transcript.length,view.known.actors.length,view.known.quests.length,store.events(id).length],[0,0,0,0,0,0,0]);
    assert.equal(view.character.creationWarnings?.some(x=>x.code==='STARTER_LEVEL')??false,false);
    assert.ok(!JSON.stringify([view,publicIntroduction(2)]).includes(def.cast[0]));
    for(const [title,,path] of def.bridges){
      const entry=snap.index.entries.find(e=>e.path==='content/adventure-templates/city-v1/'+path);
      assert.ok(entry,path);
      assert.ok((await snap.document(entry,true)).text.includes(title),title);
      assert.ok(!JSON.stringify(view).includes(title));
    }
    for(const [i,chapter] of def.chapters.entries()){
      const outcome=fixtures[start.id][i],award=recognize(chapter.id,'resolve',outcome);
      const attempt=result('resolve',outcome);
      const level=i+2;
      queue.push(i?batch(call('record_fiction',attempt),finish(award)):
        batch(call('record_scene',{events:[attempt],pendingDecision:'What next?',milestone:award,narration:null})),reply(outcome));
      const pending=await submit(i?'I carry out the agreed rescue.':'I help them get clear and find the route.');
      assert.equal(pending.character.level,level-1);
      assert.equal(pending.levelOffer.level,level);
      assert.match(pending.transcript.at(-1).content,new RegExp('earned level '+level));
      assert.ok(seen.at(-1).instructions.includes(chapter.goal));
      assert.ok(seen.at(-1).tools.find(t=>t.name==='finish_turn').parameters.required.includes('milestone'));
      assert.equal(game.openCampaign(id).levelOffer.level,level);
      const before=store.load(id);
      const next=gain(level,'fighter',[],i?JSON.stringify({subclassId:'fighter-champion-phb'}):null);
      queue.push(batch(next,finish()),reply('Your sheet has been updated.'));
      const raised=await submit(i?'Continue as a Fighter. I choose Champion.':'Stay with Fighter.');
      assert.equal(raised.character.level,level);
      assert.equal(raised.levelOffer,undefined);
      assert.deepEqual(raised.clock,before.clock);
      assert.equal(raised.pendingDecision,before.pendingDecision);
      assert.equal(store.load(id).progression.awards.length,i+1);
      assert.ok(store.load(id).progression.awards[i].appliedBy);
    }
    const final=store.load(id);
    for(const [title] of def.bridges)assert.ok(milestoneGuidance(final).includes(title));
    assert.equal(final.known.quests.length,0);
    assert.equal(final.revision,4);
    const path=join(root,'open.sdndsave');
    store.exportCampaign(id,path);
    const restored=store.importCampaign(path,{validateState:s=>game.validateImport(s)});
    assert.equal(game.openCampaign(restored.id).character.level,3);
    assert.equal(game.openCampaign(restored.id).introduction.id,start.id);
    assert.deepEqual(store.load(restored.id).progression,final.progression);
  });
}

test('a pending spell choice survives interruption and retry exactly once with no advance from OOC',async t=>{
  const {id,store,game,queue,submit,root}=setup(t,'arden',true);
  const outcome=fixtures.arden[0],request=randomUUID();
  queue.push(batch(call('record_fiction',result('rescue',outcome)),finish(recognize('flatboat','rescue',outcome))));
  await assert.rejects(submit('I help the passengers and find the lift.',request),/Fixture interrupted/);
  assert.equal(store.load(id).progression.awards.length,0);
  queue.push(reply('The passengers are clear.'));
  const retry=()=>game.retry({campaignId:id,requestId:request});
  const v=await retry();
  assert.match(v.transcript.at(-1).content,/1 spell/);
  await retry();
  assert.equal(store.load(id).progression.awards.length,1);
  const file=join(root,'earned.sdndsave');
  store.exportCampaign(id,file);
  const restored=store.importCampaign(file,{validateState:s=>game.validateImport(s)});
  assert.equal(game.openCampaign(restored.id).levelOffer.level,2);
  const before=store.load(id);
  queue.push(reply('You have a spell choice.'));
  const paused=await submit('OOC: Should I learn a spell?');
  assert.equal(paused.levelOffer.level,2);
  assert.deepEqual(store.load(id),before);
  queue.push(batch(gain(2,'sorcerer',['Magic Missile']),finish()),reply('Done.'));
  const next=await submit('Stay Sorcerer and learn Magic Missile.');
  assert.equal(next.character.level,2);
  assert.ok(next.character.spells.some(s=>s.id==='magic-missile'));
  assert.equal(next.levelOffer,undefined);
});

test('ordinary offers, declines, failed rolls, NPC acts and wrong sites cannot pay out. Combat defers a real award',t=>{
  const {id,store,game}=setup(t);
  const base=store.load(id),state=structuredClone(base);
  const op={kind:'attempt',id:'save',locationId:state.scene.id,result:{actorId:'hero',outcome:'succeeded'}};
  const ctx={state,base,changed:true,evidence:{operations:[op],outcomes:[]},request:{requestId:'r1'}};
  const goal=recognize('coach','save',fixtures.orath[0]);
  for(const patch of [{privateToDM:true},{preparationOnly:true},{locationId:'atlas.sarazir.ff89c602'},
    {kind:'quest',result:{status:'declined'}},{kind:'quest',result:{status:'offered'}},
    {result:{actorId:'hero',outcome:'failed'}},{result:{actorId:'someone',outcome:'succeeded'}}]){
    ctx.evidence.operations=[{...op,...patch}];
    assert.throws(()=>reviewMilestone(ctx,goal),{code:'INVALID_ACTION'});
  }
  ctx.evidence.operations=[op];
  assert.throws(()=>reviewMilestone(ctx,{...goal,id:'toll'}),{code:'INVALID_ACTION'});
  assert.throws(()=>reviewMilestone({...ctx,ooc:true},goal),{code:'INVALID_ACTION'});
  state.combat={round:1};
  reviewMilestone(ctx,goal);reviewMilestone(ctx,goal);
  assert.equal(state.progression.awards.length,1);
  assert.equal(announceMilestone(ctx,catalog),'');
  assert.deepEqual(visibleAward(state),{});
  state.combat=null;
  assert.match(announceMilestone(ctx,catalog),/earned level 2/);
  assert.equal(announceMilestone(ctx,catalog),'');
  assert.equal(visibleAward(state).levelOffer.level,2);
  state.initialization.firstAdventure.id='arden';
  assert.throws(()=>campaignOpening(state),{code:'CONTENT_INVALID'});
  assert.throws(()=>game.createCampaign({name:'Bad',characterName:'Pip',starterId:'wayfarer',firstAdventureId:'unknown'}));
  assert.throws(()=>game.createCampaign({name:'Bad',characterName:'Pip',starterId:content.starters[0].id,firstAdventureId:'arden'}));
});

test('a completed chapter triggers automatically and only a pinned old request accepts the former major shortcut',t=>{
  const {id,store}=setup(t);
  const base=store.load(id),state=structuredClone(base);
  const ctx={state,base,changed:true,evidence:{operations:[],outcomes:[]},request:{requestId:'q1'}};
  function quest(questId){
    base.known.quests.push({id:questId,status:'accepted'});
    state.known.quests.push({id:questId,status:'completed'});
    ctx.evidence.operations=[{kind:'quest',id:'out',locationId:state.scene.id,result:{questId,status:'completed',title:'Example'}}];
  }
  quest('intro-coach');
  reviewMilestone(ctx,null);
  assert.equal(state.progression.awards[0].level,2);
  assert.equal(state.progression.accomplishments[0].credited,6);
  ctx.request={requestId:'q2'};
  quest('another-arc');
  const prior=recognize('major','out','A separate major resolution.');
  assert.throws(()=>reviewMilestone(ctx,prior),{code:'INVALID_ACTION'});
  assert.equal(state.progression.awards.length,1);
  reviewMilestone(ctx,prior,1);
  assert.deepEqual(state.progression.awards.map(r=>r.level),[2,3]);
  assert.equal(state.character.level,1);
});

test('only decisive, recorded encounter outcomes can support a chapter without a formal quest',t=>{
  const {id,store}=setup(t,'namarra');
  const base=store.load(id),state=structuredClone(base);
  const op={id:'end',kind:'end-local-encounter',result:{encounterId:'orchard-peril',resolution:'ceasefire'}};
  const ctx={state,base,changed:true,evidence:{operations:[op],outcomes:[]},request:{requestId:'test'}};
  const review=recognize('orchard','end',fixtures.namarra[0]);
  state.world.localEncounters=[{id:'orchard-peril',actualLocationId:state.scene.id}];
  assert.throws(()=>reviewMilestone(ctx,review),{code:'INVALID_ACTION'});
  state.world.encounters.push({id:'orchard-peril',status:'resolved',resolution:'ceasefire'});
  reviewMilestone(ctx,null);
  assert.equal(state.progression.awards.length,0);
  reviewMilestone(ctx,review);
  assert.equal(visibleAward(state).levelOffer,undefined);
  state.scene.quiet=true;
  assert.equal(announceMilestone(ctx,catalog),'');
  state.scene.quiet=false;
  assert.match(announceMilestone(ctx,catalog),/earned level 2/);
  state.scene.locationId='atlas.sarazir.ff89c602';
  assert.ok(!milestoneGuidance(state).includes('Harven'));
});

test('a regional template no longer grants a whole level, while prior requests replay exactly',t=>{
  const {id,store}=setup(t);
  const base=store.load(id);
  const questId='star-crossing';
  base.known.quests.push({id:questId,status:'accepted'});
  const state=structuredClone(base);
  state.known.quests[0].status='completed';
  const op={id:'close',kind:'quest',result:{status:'completed',questId,title:'Star crossing'}};
  const ctx={state,base,changed:true,evidence:{operations:[op],outcomes:[]},request:{requestId:'first'}};
  reviewMilestone(ctx,null);
  assert.equal(state.progression.awards.length,0);
  base.world.living={owners:[{type:'undertaking',scope:'regional',questId,templateId:'star',
    definition:{id:'star',packageBlob:'pack',rootBlob:'root'},reference:{gitBlob:'root'}}]};
  reviewMilestone(ctx,null);
  assert.equal(state.progression.awards.length,0);
  reviewMilestone(ctx,null,1);
  ctx.request.requestId='later';
  reviewMilestone(ctx,null,1);
  assert.deepEqual(state.progression.awards.map(r=>[r.id,r.level]),[['major',2]]);
});

test('home and motive survive personal creation, DM context, restart and export with no starting events',t=>{
  const {game,root,store}=setup(t);
  const background='I am looking for the family who took me in.';
  const answers={home:'orath',motive:'wonder'};
  for(const start of publicIntroduction(2).starts)for(const m of motives){
    const openingAnswers={...answers,motive:m.id};
    const characterChoices={...sorcerer(),details:{pronouns:'they/them',backstory:background}};
    const view=game.createCampaign({name:'Crossroads',firstAdventureId:start.id,characterChoices,openingAnswers});
    const raw=store.load(view.id);
    assert.deepEqual(raw.initialization.firstAdventure.answers,openingAnswers);
    assert.deepEqual(view.introduction.answers,openingAnswers);
    assert.equal(view.scene.description,openingScene(start,m.id));
    assert.equal(view.introduction.scene,view.scene.description);
    assert.equal(view.pendingDecision,start.decision);
    assert.deepEqual([view.revision,view.known.quests.length,view.transcript.length,store.events(view.id).length],[0,0,0,0]);
    const dm=milestoneGuidance(raw);
    assert.ok(dm.includes(start.leads[m.id]));
    assert.ok(dm.includes(firstAdventure(start.id,2).cast[0]));
    assert.ok(!dm.includes(background));
    const {packet}=buildConversationContext({store,state:raw,input:'Who can I see?'});
    assert.equal(packet.characterIntroduction.backstory,background);
    assert.equal(packet.characterIntroduction.home,'orath');
    const json=JSON.stringify(view);
    for(const other of motives)if(other.id!==m.id)assert.ok(!json.includes(start.leads[other.id]));
    assert.ok(!/Sil Orrel|Daman|Harven|intro-coach|The Stone Harvest/.test(json));
    assert.deepEqual(game.openCampaign(view.id).introduction,view.introduction);
    if(m.id==='wonder'){
      const file=join(root,start.id+'.sdndsave');
      store.exportCampaign(view.id,file);
      const restored=store.importCampaign(file,{validateState:s=>game.validateImport(s)});
      assert.deepEqual(game.openCampaign(restored.id).introduction,view.introduction);
    }
    raw.initialization.firstAdventure.answers.home='arden';
    assert.throws(()=>game.validateImport(raw),{code:'CONTENT_INVALID'});
  }
});

test('Wayfarer takes the same public clues and invalid answers cannot extend the opening',t=>{
  const {game,store}=setup(t);
  const options={name:'Doors',characterName:'Rain',starterId:'wayfarer',firstAdventureId:'orath'};
  for(const openingAnswers of [null,[],{home:'Dunwall'},{motive:'constructor'},{motive:'danger'},{scene:'award'}]){
    assert.throws(()=>game.createCampaign({...options,openingAnswers}),{code:'INVALID_ACTION'});
  }
  const v=game.createCampaign({...options,openingAnswers:{motive:'shelter',home:'namarra'}});
  assert.equal(v.scene.description,openingScene(firstAdventure('orath',2).public,'shelter'));
  assert.equal(store.load(v.id).initialization.firstAdventure.edition,2);
});

test('Alpha 13 pins resolve to their own scenes, history, chapter IDs and DM notes',t=>{
  const {game,store,id}=setup(t);
  const old=[
    ['orath','f1c5c7a1c90978853323143eaa85aeb3a7230a57583f3cb3e940afa04d15a793','The Last Mile','coach'],
    ['arden','2521c79689abb9bde844c9df4ef4939cde6d1e2b93e683c84b82c8242a2163ba','A River Overhead','flatboat'],
    ['namarra','8eb1428bd835de71a43c116bae956d37fab6d8c54d01dcd10fd930c81ef18b8a','The Hunt in Borrowed Skins','hound']
  ];
  for(const [region,sha256,title,chapter] of old){
    const v=region==='orath'?{id}:game.createCampaign({name:'Earlier',characterName:'Pip',starterId:'wayfarer',firstAdventureId:region,openingAnswers:{}});
    const s=store.load(v.id);
    s.id=randomUUID();s.lineageId=randomUUID();
    s.initialization.firstAdventure={id:region,edition:1,sha256};
    const oldStory=campaignOpening(s);
    s.scene.description=oldStory.public.scene;
    s.scene.pendingDecision=s.pendingDecision=oldStory.public.decision;
    game.validateImport(s);
    store.create(s);
    const view=game.openCampaign(s.id);
    assert.equal(view.introduction.title,title);
    assert.equal(view.introduction.history[0].title,'The mile home');
    assert.equal(view.scene.description,view.introduction.scene);
    assert.equal(oldStory.chapters[0].id,chapter);
    assert.ok(milestoneGuidance(s).includes(oldStory.chapters[0].goal));
    assert.ok(!milestoneGuidance(s).includes(firstAdventure(region,2).chapters[0].goal));
    s.initialization.firstAdventure.edition=2;
    assert.throws(()=>game.validateImport(s),{code:'CONTENT_INVALID'});
  }
});
