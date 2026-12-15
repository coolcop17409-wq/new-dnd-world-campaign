import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacterCatalog } from '../src/character-catalog.mjs';
import { compileCharacter } from '../src/character-creator.mjs';
import { planLevel } from '../src/level-compiler.mjs';
import { sorcerer } from './fixtures/level-character.mjs';

const catalog = loadCharacterCatalog();
const {id,edition,version,sha256} = catalog;
const advance = {classId:'Sorc',learnSpells:['Magic Missile']};
const third = {classId:'sorcerer',learnSpells:['Misty Step'],choices:{'class:sorcerer:metamagic':['twinned-spell-phb','quickened-spell-phb']}};

function setup(choices = sorcerer()) {
  const initial = compileCharacter(choices,catalog);
  return {
    character:initial.character, rules:{edition},
    initialization:{characterChoices:initial.choices, characterCatalog:{id,edition,version,sha256}, characterProvenance:initial.provenance}
  };
}

function step(state, changes) {
  const result = planLevel(state,catalog,changes);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.ready,true);
  assert.deepEqual(compileCharacter(result.choices,catalog).character,result.compiled);
  return {...state, character:result.compiled, progression:{characterChoices:result.choices}};
}

function reject(state, changes, code) {
  const result = planLevel(state,catalog,changes);
  assert.equal(result.ready,false);
  assert.equal(result.compiled,null);
  assert.equal(result.choices,null);
  assert(result.issues.some(i => i.code === code),JSON.stringify(result.issues));
  return result;
}

function otherClass(classId, level) {
  const x = sorcerer();
  x.classes = [{classId,level}];
  x.startingGoldRolls = Array(catalog.classes.find(cls => cls.id === classId).startingWealth.dice).fill(4);
  x.choices = {
    'species.language':['Dwarvish'],'background.language':['Elvish','Giant'],
    ['class.'+classId+'.skills']:classId === 'wizard' ? ['arcana','history'] : ['athletics','perception']
  };
  x.spells = {};
  return x;
}

test('reported milestone • Sorc 2 learns Magic Missile from the real 2014 catalogue', () => {
  const state = setup(), original = structuredClone(state);
  const result = planLevel(state,catalog,advance);
  assert.equal(result.ready,true);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.previous,state.character);
  assert.equal(result.compiled.level,2);
  assert.equal(result.compiled.classLevels.sorcerer,2);
  assert.equal(result.compiled.hitDice.pools[0].max,2);
  assert.equal(result.compiled.hp.max,16); // 9 + 4 fixed + 2 Con + 1 Draconic
  assert.equal(result.compiled.resources.find(r => r.id === 'spellSlots1').max,3);
  assert.equal(result.compiled.resources.find(r => r.id === 'sorceryPoints').max,2);
  assert(result.compiled.features.some(f => f.name === 'Font of Magic'));
  assert.equal(result.compiled.spells.find(s => s.id === 'magic-missile').prepared,true);
  assert.deepEqual(result.choices.spells.sorcerer.known,['mage-armor-phb','shield-phb','magic-missile-phb']);
  assert.deepEqual(result.summary.learnedSpells,['Magic Missile']);
  for (const id of ['magic-missile','magic-missile-phb','MAGIC MISSILE'])
    assert.deepEqual(planLevel(state,catalog,{learnSpells:[id]}).compiled,result.compiled);
  assert.deepEqual(state,original);
});

test('missing, unavailable, duplicate and excessive spell choices remain pending', () => {
  const state = setup();
  const pending = reject(state,{classId:'sorcerer'},'SPELL_COUNT');
  assert.equal(pending.requirements.spells.known,1);
  assert.match(pending.issues[0].message,/1 more known spell/);
  reject(state,{learnSpells:['Misty Step']},'SPELL_UNAVAILABLE');
  reject(state,{learnSpells:['Goodberry']},'SPELL_UNAVAILABLE');
  reject(state,{learnSpells:['Shield']},'DUPLICATE_SPELL');
  reject(state,{learnSpells:['Magic Missile','Sleep']},'SPELL_COUNT');
  reject(state,{...advance,prepareSpells:['Shield']},'NO_PREPARATION');
});

test('can explicitly swap one previously known leveled spell and learn another', () => {
  const state = setup(), swap = {from:'Shield',to:'Sleep'};
  const next = step(state,{...advance,replaceSpells:[swap]});
  assert.deepEqual(next.progression.characterChoices.spells.sorcerer.known,['mage-armor-phb','sleep-phb','magic-missile-phb']);
  reject(state,{...advance,replaceSpells:[swap,swap]},'SPELL_REPLACEMENT');
  reject(state,{...advance,replaceSpells:[{from:'Light',to:'Sleep'}]},'SPELL_REPLACEMENT');
});

test('later levels retain earlier selections and ask for metamagic, an ASI or feat, and the new cantrip', () => {
  const original = setup(), level2 = step(original,advance);
  const pending = reject(level2,{learnSpells:['Misty Step']},'CHOICE_COUNT');
  assert.equal(pending.requirements.groups.find(g => g.id === 'class:sorcerer:metamagic').count,2);
  const level3 = step(level2,third);
  const fourth = {learnSpells:['Minor Illusion','Invisibility']};
  assert.equal(reject(level3,fourth,'ASI_REQUIRED').requirements.asi[0].level,4);
  const level4 = step(level3,{...fourth,choices:{asi:{kind:'ability',increases:{cha:2}}}});
  assert.equal(level4.character.abilities.cha,18);
  assert.equal(level4.character.spellSaveDC,14);
  assert.deepEqual(level4.initialization.characterChoices,sorcerer());
  assert(level4.character.spells.some(s => s.id === 'magic-missile'));
  const tough = step(level3,{...fourth,choices:{asi:{kind:'feat',featId:'tough-phb'}}});
  assert.equal(tough.character.hp.max,level4.character.hp.max + 8);
  reject(level3,{...fourth,choices:{asi:{kind:'ability',increases:{cha:9}}}},'ASI_ALLOCATION');
});

test('mixed HP choices keep fixed levels distinct from player-reported die results', () => {
  const state = setup();
  for (const hpGain of [0,-1,7,2.5,'6']) reject(state,{...advance,hpGain},'HP_ROLL_FACE');
  for (const [first,second] of [[null,6],[6,null]]) {
    const next = step(step(state,{...advance,hpGain:first}),{...third,hpGain:second});
    assert.equal(next.progression.characterChoices.hpMethod,'mixed');
    assert.deepEqual(next.progression.characterChoices.hpRolls,[first,second]);
    assert.equal(next.character.hp.max,25);
  }
});

test('barbarian subclass is earned at level three, with no implicit choice', () => {
  const state = setup(otherClass('barbarian',2));
  const pending = reject(state,{},'SUBCLASS_REQUIRED');
  const subclassId = pending.requirements.subclasses.find(s => s.name.includes('Berserker')).id;
  const next = step(state,{subclassId});
  assert.equal(next.character.classes[0].subclassId,subclassId);
  assert.equal(next.character.level,3);
  reject(next,{subclassId:'Path of the Totem Warrior'},'SUBCLASS_INVALID');
});

test('wizard spellbook and preparation are distinct, retaining the current list by default', () => {
  const x = otherClass('wizard',1);
  x.spells.wizard = {
    cantrips:['fire-bolt-phb','light-phb','mage-hand-phb'],
    spellbook:['mage-armor-phb','shield-phb','sleep-phb','identify-phb','alarm-phb','detect-magic-phb'],
    prepared:['shield-phb']
  };
  const state = setup(x);
  const input = {subclassId:'wizard-school-of-evocation-phb',learnSpells:['Magic Missile','Charm Person']};
  const next = step(state,input);
  assert.deepEqual(next.progression.characterChoices.spells.wizard.prepared,['shield-phb']);
  assert.equal(next.progression.characterChoices.spells.wizard.spellbook.length,8);
  const changed = step(state,{...input,prepareSpells:['Magic Missile','Shield']});
  assert.deepEqual(changed.progression.characterChoices.spells.wizard.prepared,['magic-missile-phb','shield-phb']);
  reject(state,{...input,prepareSpells:['Disguise Self']},'SPELLBOOK_REQUIRED');
  reject(state,{...input,replaceSpells:[{from:'Shield',to:'Disguise Self'}]},'SPELL_REPLACEMENT');
});

test('no re-spec, arbitrary class, actor injection, campaign import or incompatible rules', () => {
  const state = setup();
  reject(state,{...advance,level:20},'INVALID_LEVEL_CHOICES');
  reject(state,{...advance,choices:{hp:900}},'INVALID_LEVEL_CHOICES');
  reject(state,{...advance,choices:JSON.parse('{"__proto__":["x"]}')},'INVALID_LEVEL_CHOICES');
  reject(state,{...advance,choices:{'class.sorcerer.skills':['persuasion','deception']}},'LOCKED_CHOICE');
  reject(state,{...advance,choices:{asi:{kind:'ability',increases:{cha:2}}}},'UNAVAILABLE_ASI');
  reject(state,{...advance,subclassId:'sorcerer-wild-magic-phb'},'SUBCLASS_INVALID');
  reject(state,{classId:'fighter'},'CLASS_REQUIRED');
  reject({...state,sourceImport:{}},advance,'MISSING_CREATION_CHOICES');
  reject({...state,character:{...state.character,level:2}},advance,'CLASS_HISTORY_MISMATCH');
  reject({...state,rules:{edition:'2024'}},advance,'CATALOG_MISMATCH');
  reject({...state,initialization:{...state.initialization,characterCatalog:{sha256:'0'.repeat(64)}}},advance,'CATALOG_MISMATCH');
  delete state.initialization.characterCatalog;
  assert.equal(step(state,advance).character.level,2);
});

test('multiclass gains append to class order and use the selected class Hit Die', () => {
  const x = sorcerer();
  x.classes.push({classId:'fighter',level:1});
  x.choices['class:fighter:fighting-style'] = ['defense-phb'];
  const state = setup(x);
  reject(state,{},'CLASS_REQUIRED');
  reject(state,{...advance,hpGain:10},'HP_ROLL_FACE');
  const martial = step(state,{classId:'fighter',hpGain:10});
  assert.deepEqual(martial.character.classLevels,{sorcerer:1,fighter:2});
  const arcane = step(martial,advance);
  assert.deepEqual(arcane.progression.characterChoices.classOrder,['sorcerer','fighter','fighter','sorcerer']);
  assert.deepEqual(arcane.character.classLevels,{sorcerer:2,fighter:2});
  assert.equal(arcane.character.resources.find(r => r.id === 'spellSlots1').max,3);
  assert.equal(arcane.character.level,4);
});

test('level 20 is a hard cap even with a valid saved build', () => {
  const x = otherClass('barbarian',20);
  x.classes[0].subclassId = 'barbarian-path-of-the-berserker-phb';
  x.asi = ['str','str','dex','wis','cha'].map((ability,i) =>
    ({classId:'barbarian',level:[4,8,12,16,19][i],kind:'ability',increases:{[ability]:2}}));
  reject(setup(x),{classId:'barbarian'},'LEVEL_CAP');
});
