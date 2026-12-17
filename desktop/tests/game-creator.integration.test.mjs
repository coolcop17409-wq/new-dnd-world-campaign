import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { loadCharacterCatalog } from '../src/character-catalog.mjs';

// Explicit synthetic initialization choices. Reported wealth faces here are test
// inputs, not generated player rolls or accepted events in any real campaign.
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'solo-creator-runtime-')),store=new CampaignStore(dir);
  const content=loadBundledContent(),characterCatalog=loadCharacterCatalog(),game=new GameService({store,content,characterCatalog});
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {dir,store,content,characterCatalog,game};
}
function barbarian() {
  return {name:'Synthetic barbarian',speciesId:'human-phb',backgroundId:'soldier-phb',classes:[{classId:'barbarian',level:1}],abilityMethod:'standard-array',abilities:{str:15,dex:14,con:13,int:10,wis:12,cha:8},equipmentMethod:'wealth',startingGoldRolls:[4,4],equipment:[{itemId:'greataxe-phb',quantity:1,equipped:true}],choices:{'species.language':['Elvish'],'background.tool.0':['dice set'],'class.barbarian.skills':['animal-handling','survival']},spells:{}};
}
function wizard() {
  return {name:'Synthetic wizard',speciesId:'human-phb',backgroundId:'soldier-phb',classes:[{classId:'wizard',level:1}],abilityMethod:'standard-array',abilities:{str:10,dex:14,con:13,int:15,wis:12,cha:8},equipmentMethod:'wealth',startingGoldRolls:[4,4,4,4],equipment:[{itemId:'dagger-phb',quantity:1,equipped:true},{itemId:'crystal-phb',quantity:1,equipped:false}],choices:{'species.language':['Elvish'],'background.tool.0':['dice set'],'class.wizard.skills':['arcana','investigation']},spells:{wizard:{cantrips:['fire-bolt-phb','mage-hand-phb','light-phb'],spellbook:['magic-missile-phb','shield-phb','mage-armor-phb','detect-magic-phb','identify-phb','sleep-phb'],prepared:['magic-missile-phb','shield-phb','mage-armor-phb']}}};
}
function multiclass() {
  const choices=wizard();choices.name='Synthetic multiclass';choices.classes=[{classId:'fighter',level:2},{classId:'wizard',level:1}];choices.abilities={str:15,dex:12,con:14,int:13,wis:10,cha:8};choices.startingGoldRolls=[4,4,4,4,4];
  delete choices.choices['class.wizard.skills'];choices.choices['class.fighter.skills']=['perception','survival'];choices.choices['class:fighter:fighting-style']=['defense-phb'];return choices;
}
function create(game,choices) {return game.createCampaign({name:'Synthetic creator integration',characterName:choices.name,characterChoices:choices,delegateDice:false});}

test('custom martial initialization records immutable choices and source pins without accepted play',t=>{
  const {game,store,content,characterCatalog}=fixture(t),choices=barbarian();
  const view=create(game,choices),state=store.load(view.id);
  assert.equal(view.revision,0);assert.equal(store.history(view.id,100).length,0);assert.equal(store.events(view.id).length,0);
  assert.equal(view.character.classLevels.barbarian,1);assert.equal(view.character.hp.max,14);assert.equal(view.character.ac,14);
  assert.equal(view.character.attacks.find(a=>a.itemId==='greataxe-phb').attackBonus,5);
  assert.deepEqual(view.character.hitDice.pools,[{classId:'barbarian',sides:12,current:1,max:1}]);
  assert.ok(view.character.resources.some(r=>r.id==='rage'&&r.max===2));assert.ok(view.character.features.some(f=>f.name==='Rage'&&f.automation==='reference'));
  assert.deepEqual(state.initialization.characterChoices,choices);assert.deepEqual(state.initialization.characterCatalog,{id:characterCatalog.id,version:characterCatalog.version,sha256:characterCatalog.sha256,edition:'2014'});
  assert.equal(state.initialization.acceptedEvents,0);assert.equal(state.initialization.characterProvenance.acceptedEvents,0);
  assert.equal(state.rules.characterCreationPolicy.date,'2026-12-11');assert.ok(view.character.creationWarnings.some(w=>w.code==='STARTER_LEVEL'));
  assert.equal(state.contentSnapshot.characterOptions,undefined);assert.deepEqual(state.contentSnapshot,content);
  assert.equal(state.world.actors.find(a=>a.id==='yard-guardian-1').hp.max,13,'The level 1 build does not rescale the existing level 3 adventure.');
});

test('custom caster initializes known spell sources, prepared choices, slots and a usable class focus',t=>{
  const {game,store}=fixture(t),view=create(game,wizard()),hero=view.character;
  assert.equal(hero.hp.max,8);assert.equal(hero.spellSaveDC,13);assert.equal(hero.spellAttack,5);
  assert.equal(hero.resources.find(r=>r.id==='spellSlots1').max,2);assert.equal(hero.spells.find(s=>s.id==='mage-armor').prepared,true);
  assert.equal(hero.spells.find(s=>s.id==='sleep').automation,'reference');assert.equal(hero.spells.find(s=>s.id==='fire-bolt').classId,'wizard');
  const state=store.load(view.id),ctx={state,content:state.contentSnapshot};
  const result=game.cast(ctx,'synthetic-focus',{spellId:'mage-armor'});assert.equal(result.action,'cast');assert.equal(state.character.ac,15);assert.equal(state.character.resources.find(r=>r.id==='spellSlots1').current,1);
  assert.equal(store.load(view.id).character.resources.find(r=>r.id==='spellSlots1').current,2,'Direct synthetic calculation does not commit play.');
});

test('custom creation export and offline resume never recompile with a changed or absent catalogue',t=>{
  const {game,store,content,characterCatalog,dir}=fixture(t),view=create(game,multiclass());
  const path=join(dir,'synthetic-save.json');store.exportCampaign(view.id,path);
  const changed=structuredClone(characterCatalog);changed.species=[];changed.sha256='0'.repeat(64);
  const newer=new GameService({store,content,characterCatalog:changed});assert.deepEqual(newer.view(view.id).character,view.character);
  const offline=new GameService({store,content}),imported=store.importCampaign(path,{validateState:state=>offline.validateImport(state)});
  assert.notEqual(imported.id,view.id);assert.deepEqual(offline.view(imported.id).character,view.character);
  assert.deepEqual(store.load(imported.id).initialization,store.load(view.id).initialization);assert.equal(offline.view(imported.id).revision,0);
});

test('creation rejects unverified catalogues, forged actor fields and excluded species before saving',t=>{
  const {game,store,content,characterCatalog}=fixture(t),choices=barbarian();
  assert.throws(()=>create(new GameService({store,content}),choices),{code:'CHARACTER_CONTENT_INVALID'});
  assert.throws(()=>create(game,{...choices,hp:{current:999,max:999}}),e=>e.code==='CHARACTER_INVALID'&&e.issues.some(i=>i.code==='UNKNOWN_FIELD'));
  assert.throws(()=>create(game,{...choices,speciesId:'changeling-erlw'}),e=>e.code==='CHARACTER_INVALID'&&e.issues.some(i=>['SPECIES_BANNED','SPECIES_REQUIRED'].includes(i.code)));
  const flightFixture=structuredClone(characterCatalog);flightFixture.species.find(s=>s.id===choices.speciesId).flightGranted=true;
  assert.throws(()=>create(new GameService({store,content,characterCatalog:flightFixture}),choices),e=>e.code==='CHARACTER_INVALID'&&e.issues.some(i=>i.code==='SPECIES_BANNED'));
  assert.equal(store.list().length,0);
});

test('legacy preset initialization stays compatible without new creation policy or catalogue dependency',t=>{
  const {store,content}=fixture(t),game=new GameService({store,content});
  const view=game.createCampaign({name:'Synthetic preserved preset',characterName:'Legacy test',starterId:'fighter',delegateDice:false}),state=store.load(view.id);
  assert.equal(view.character.class,'Fighter');assert.equal(view.character.level,3);assert.equal(state.initialization.starterId,'fighter');assert.equal(state.initialization.characterCatalog,undefined);assert.equal(state.rules.characterCreationPolicy,undefined);assert.equal(view.revision,0);
  assert.equal(game.view(view.id).character.hp.max,view.character.hp.max);
});


test('multiclass initialization uses first-class saves, per-class Hit Dice and class-level resources',t=>{
  const {game,store}=fixture(t),view=create(game,multiclass()),hero=view.character;
  assert.equal(hero.level,3);assert.equal(hero.hp.max,26);assert.deepEqual(hero.classLevels,{fighter:2,wizard:1});
  assert.deepEqual(hero.hitDice.pools,[{classId:'fighter',sides:10,current:2,max:2},{classId:'wizard',sides:6,current:1,max:1}]);
  assert.equal(hero.resources.find(r=>r.id==='secondWind').max,1);assert.equal(hero.resources.find(r=>r.id==='actionSurge').max,1);assert.equal(hero.resources.find(r=>r.id==='spellSlots1').max,2);
  assert.equal(hero.saves.find(s=>s.id==='str').proficient,true);assert.equal(hero.saves.find(s=>s.id==='int').proficient,false);assert.equal(hero.spellAttack,4);
  assert.equal(store.load(view.id).revision,0);assert.equal(store.history(view.id,100).length,0);
});
