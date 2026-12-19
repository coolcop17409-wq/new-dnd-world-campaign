import {initialSceneArt} from '../src/visual-delivery.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {starterChoices,starters} from '../src/quick-start.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {previewCharacter} from '../src/character-creator.mjs';
import {directCompanion,soloDirection,stopSequence} from '../src/solo-play.mjs';
import {sealSourceSnapshot,validateSourceArchive} from '../src/campaign-import.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {journalGroups,combatOptions,draftAction,sideInvitations} from '../src/renderer/play-options.ts';
import {duplicateRollTable} from '../src/renderer/reply-tables.ts';
import {chooseMode} from '../src/turn-mode.mjs';

const catalog=loadCharacterCatalog();
for(const role of starters)test(role.id+' starter compiles with equipped gear and without rolls',()=>{
  const choice=starterChoices(role.id);
  const {character,issues}=previewCharacter({...choice,name:role.name},catalog);
  assert.deepEqual(issues,[]);
  assert.equal(character.ac,{fighter:19,rogue:14,wizard:12}[role.id]);
  assert.equal(character.level,1);
  assert.ok(character.inventory.some(i=>i.equipped));
  assert.deepEqual(choice.startingGoldRolls,[]);
  assert.equal(choice.equipmentMethod,'package');
  assert.notEqual(choice.choices,starterChoices(role.id).choices);
});
test('spoken questions remain scoped to a single companion outside action windows',()=>{
  const s={sourceImport:{},party:[{id:'c',name:'Sol Dar'}]};
  assert.equal(directCompanion(s,'Sol, are you hungry?'),'c');
  for(const q of ['Sol, can you scout?','Sol, attack?','Sol, wait for me?','Sol, cast a spell?','Is someone there?'])
    assert.equal(directCompanion(s,q),null);
  for(const extra of [{world:{journey:{}}},{combat:{}},{party:[...s.party,{id:'d',name:'Sol Un'}]}])
    assert.equal(directCompanion({...s,...extra},'Sol, are you hungry?'),null);
  assert.equal(chooseMode(s,'OOC: Sol, are you hungry?',new Set(),'c'),'reference');
  assert.equal(chooseMode(s,'Sol, are you hungry?',new Set(['combat']),'c'),'play');
});
test('a frozen validated snapshot is internally immutable and cannot vouch for a changed or mispinned copy',()=>{
  const archive=sourceFixture();
  sealSourceSnapshot({sourceImport:{archive}});
  assert.throws(()=>{archive.files[0].path='wrong';},TypeError);
  assert.throws(()=>validateSourceArchive(archive,{expectedRepository:'different/repo'}));
  assert.throws(()=>validateSourceArchive(archive,{expectedCommit:'e'.repeat(40)}));
  const other=Object.freeze(structuredClone(archive));
  other.files[0].path='wrong';
  assert.throws(()=>validateSourceArchive(other),/manifest changed/);
});
test('combat packets break on player, round, reaction, lost target or adjudication',()=>{
  const state={combat:{index:0,round:2,order:[{id:'a'},{id:'hero'}]},character:{id:'hero',hp:{current:20}},world:{actors:[]}};
  const r={nextActorId:'a'};
  assert.equal(stopSequence(state,r,2),false);
  for(const extra of [{pendingReaction:true},{stopForDecision:true},{ok:false},{completed:false},{defeated:true},{nextActorId:'b'}])
    assert.equal(stopSequence(state,{...r,...extra},2),true);
  assert.equal(stopSequence(state,r,1),true);
  state.world.actors.push({id:'victim',hp:{current:0}});
  assert.equal(stopSequence(state,r,2,'victim'),true);
  state.combat.index=1;
  assert.equal(stopSequence(state,{nextActorId:'hero'},2),true);
});
test('public combat drafts preserve bonus action and visibility boundaries',()=>{
  const action=(id,name,type,kind)=>({id,name,actionType:type,command:{kind:'action',actionId:kind}});
  const view={character:{id:'h',hp:{current:20}},combat:{currentActorId:'h',order:[{id:'h'},{id:'a'},{id:'x'}],playerBudget:{action:0,bonus:1,movement:0}},
    actions:[action('t','Quick Toss','Bonus action','attack'),action('s','Sword','Action','attack'),
      action('cast-shield','Shield','Reaction','cast'),action('decline-reaction','Decline','Reaction','decline-reaction')],
    scene:{markers:[{id:'h'},{id:'a',name:'Wolf'},{id:'x',name:'Private',visible:false}]}};
  const {actions,targets}=combatOptions(view);
  assert.deepEqual(targets.map(t=>t.id),['a']);
  assert.deepEqual(actions.map(a=>a.id),['t']);
  assert.equal(draftAction(actions[0],targets[0]),'I use Quick Toss on Wolf');
  view.combat.pendingReaction={kind:'shield'};
  assert.deepEqual(combatOptions(view).actions.map(a=>a.id),['cast-shield','decline-reaction']);
  view.combat.pendingReaction=null;view.combat.currentActorId='a';
  assert.deepEqual(combatOptions(view).actions,[]);
});
test('folding a table requires an exact match to a public roll and numeric columns only',()=>{
  const part={headers:['Roll','Modifier','Total'],body:[['15','+2','17']]};
  const rolls=[{faces:[15],modifier:2,total:17}];
  assert.ok(duplicateRollTable(part,rolls));
  assert.ok(!duplicateRollTable(part,[]));
  assert.ok(!duplicateRollTable({...part,body:[['15','+2','17 gp']]},rolls));
  assert.ok(!duplicateRollTable({...part,headers:[...part.headers,'Choice']},rolls));
});
test('journal grouping is lossless and preserves uncertain or declined records',()=>{
  const quests=['accepted','offered','deferred','declined','recorded','unknown'].map(status=>({status}));
  const groups=journalGroups(quests);
  assert.deepEqual(groups.flatMap(g=>g.items),quests);
  assert.equal(groups[3].title,'History');
  assert.deepEqual(groups.at(-1).items,quests.slice(-2));
});
test('optional local story seeds follow only the chosen invitation and stay out of combat and travel',()=>{
  const story=sideInvitations.map(input=>soloDirection({},input));
  assert.equal(new Set(story).size,3);
  assert.ok(story.every(s=>s.includes('Optional local preparation')));
  for(const s of [{combat:{}},{world:{journey:{}}}])
    assert.ok(!soloDirection(s,sideInvitations[0]).includes('Optional local preparation'));
  assert.ok(!soloDirection({},'I want a quiet evening.').includes('Optional local preparation'));
});

test('first scene art is requested by public ID and never repeats a deferred scene notice',()=>{
  const scene={id:'ridge',name:'Fixture place'};
  const state={scene,world:{},known:{actors:[]},party:[],character:{id:'hero'}};
  const s={store:{visualHistory:()=>[]}};
  const ctx={state,base:state,id:'fixture'};
  assert.match(initialSceneArt(s,ctx),/ridge/);
  assert.equal(initialSceneArt(s,{...ctx,ooc:true}),'');
  s.store.visualHistory=()=>[{kind:'visual-unavailable',site:'ridge',subjects:[{kind:'scene',id:'ridge',label:scene.name}]}];
  assert.equal(initialSceneArt(s,ctx),'');
});
