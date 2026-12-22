import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewCharacter,compileCharacter} from '../src/character-creator.mjs';

// These tests exercise the shipped catalogue through the real compiler, rather
// than merging a test-only fragment or inventing a reduced class definition.
const catalog=JSON.parse(readFileSync(new URL('../content/character-options.json',import.meta.url)));
function warlock(level=3){
 return {name:'Chain creator regression',speciesId:'human-phb',backgroundId:'sage-phb',classes:[{classId:'warlock',level,subclassId:'warlock-the-fiend-phb'}],abilityMethod:'standard-array',abilities:{str:8,dex:14,con:13,int:12,wis:10,cha:15},choices:{'species.language':['Dwarvish'],'background.language':['Elvish','Giant'],'class.warlock.skills':['deception','intimidation'],'class:warlock:pact-boon':['pact-of-the-chain-phb'],'class:warlock:eldritch-invocations':level<7?['agonizing-blast-phb','voice-of-the-chain-master-phb']:['agonizing-blast-phb','voice-of-the-chain-master-phb','gift-of-the-ever-living-ones-xge','eldritch-sight-phb']},asi:level>=4?[{classId:'warlock',level:4,kind:'ability',increases:{cha:2}}]:[],spells:{warlock:{cantrips:level<4?['eldritch-blast-phb','mage-hand-phb']:['eldritch-blast-phb','mage-hand-phb','minor-illusion-phb'],known:level<7?['hex-phb','armor-of-agathys-phb','burning-hands-phb','invisibility-phb']:['hex-phb','armor-of-agathys-phb','hellish-rebuke-phb','invisibility-phb','fireball-phb','scorching-ray-phb','wall-of-fire-phb','counterspell-phb']}},equipmentMethod:'wealth',startingGoldRolls:[2,2,2,2],equipment:[]};
}
test('actual Warlock 3 creation accepts Chain, prerequisite invocation and Fiend spell choices',()=>{
 const result=previewCharacter(warlock(),catalog);
 assert.deepEqual(result.issues,[]);
 const compiled=compileCharacter(warlock(),catalog).character;
 assert.ok(compiled.features.some(f=>f.id==='voice-of-the-chain-master-phb'));
 assert.ok(compiled.spells.some(s=>s.id==='find-familiar'));
 assert.ok(compiled.spells.some(s=>s.id==='burning-hands'));
 assert.equal(compiled.resources.find(r=>r.id==='pactMagic').max,2);
 assert.equal(compiled.resources.find(r=>r.id==='pactMagic').slotLevel,2);
});
test('actual Warlock 7 creation uses four invocations, third cantrip, level-four Pact Magic and fixed feature spells',()=>{
 const result=compileCharacter(warlock(7),catalog).character;
 assert.ok(result.features.some(f=>f.id==='gift-of-the-ever-living-ones-xge'));
 assert.ok(result.spells.some(s=>s.id==='detect-magic'));
 assert.ok(result.spells.some(s=>s.id==='wall-of-fire'));
 assert.equal(result.resources.find(r=>r.id==='pactMagic').slotLevel,4);
 assert.equal(result.resources.find(r=>r.id==='pactMagic').max,2);
});
test('actual Warlock compiler rejects Blade invocation on Chain and unknown extra feature choices',()=>{
 const input=warlock(7);input.choices['class:warlock:eldritch-invocations'][3]='thirsting-blade-phb';
 assert.ok(previewCharacter(input,catalog).issues.some(i=>i.code==='PREREQUISITE'&&i.message.includes('Pact of the Blade')));
 input.choices['class:warlock:forged-benefit']=['pact-of-the-blade-phb'];
 assert.ok(previewCharacter(input,catalog).issues.some(i=>i.path.includes('forged-benefit')));
});
test('actual catalogue exposes source-defined Hunter and Draconic creation choices',()=>{
 const input=warlock();input.classes=[{classId:'sorcerer',level:1,subclassId:'sorcerer-draconic-bloodline-phb'}];input.choices={};input.spells={};
 const r=previewCharacter(input,catalog);
 const ancestor=r.requirements.groups.find(g=>g.id==='subclass:sorcerer-draconic-bloodline-phb:draconic-ancestor');
 assert.equal(ancestor.options.length,10);
 assert.ok(r.issues.some(i=>i.path===`choices.${ancestor.id}`&&i.code==='CHOICE_COUNT'));
 input.classes=[{classId:'ranger',level:15,subclassId:'ranger-hunter-phb'}];
 const hunter=previewCharacter(input,catalog);
 assert.equal(hunter.requirements.groups.filter(g=>g.id.startsWith('subclass:ranger-hunter-phb:')).length,4);
});

function thirdCaster(classId){
 const input=warlock();input.name='Third caster creator regression';input.classes=[{classId,level:3,subclassId:classId==='fighter'?'fighter-eldritch-knight-phb':'rogue-arcane-trickster-phb'}];
 input.choices={'species.language':['Dwarvish'],'background.language':['Elvish','Giant']};
 if(classId==='fighter'){
  input.choices['class.fighter.skills']=['athletics','perception'];input.choices['class:fighter:fighting-style']=['defense-phb'];input.startingGoldRolls=[2,2,2,2,2];
  input.spells={fighter:{cantrips:['fire-bolt-phb','light-phb'],known:['shield-phb','magic-missile-phb','find-familiar-phb']}};
 }else{
  input.choices['class.rogue.skills']=['acrobatics','deception','stealth','sleight-of-hand'];input.choices['class.rogue.expertise']=['stealth','sleight-of-hand'];
  input.spells={rogue:{cantrips:['minor-illusion-phb','fire-bolt-phb'],known:['sleep-phb','disguise-self-phb','shield-phb']}};
 }
 return input;
}
test('actual Eldritch Knight compiler permits one exceptional spell and rejects a second',()=>{
 const input=thirdCaster('fighter');assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;
 assert.ok(actor.spells.some(s=>s.id==='find-familiar'));assert.equal(actor.resources.find(r=>r.id==='spellSlots1').max,2);
 input.spells.fighter.known=['shield-phb','sleep-phb','find-familiar-phb'];
 assert.ok(previewCharacter(input,catalog).issues.some(i=>i.code==='SPELL_SCHOOL'));
});
test('actual Arcane Trickster grants Mage Hand plus two distinct choices and enforces school limits',()=>{
 const input=thirdCaster('rogue');assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;
 assert.equal(actor.spells.filter(s=>s.level===0).length,3);assert.ok(actor.spells.some(s=>s.id==='mage-hand'));
 input.spells.rogue.cantrips=['mage-hand-phb','fire-bolt-phb'];
 assert.ok(previewCharacter(input,catalog).issues.some(i=>i.code==='FIXED_CANTRIP'));
 input.spells.rogue.known=['sleep-phb','shield-phb','magic-missile-phb'];
 assert.ok(previewCharacter(input,catalog).issues.some(i=>i.code==='SPELL_SCHOOL'));
});

function ranger(primal=false){
 const input=warlock();input.name='Ranger creator regression';input.classes=[{classId:'ranger',level:3,subclassId:'ranger-beast-master-phb'}];input.startingGoldRolls=[2,2,2,2,2];
 input.spells={ranger:{cantrips:[],known:['hunters-mark-phb','hail-of-thorns-phb','ensnaring-strike-phb']}};
 input.choices={'species.language':['Dwarvish'],'background.language':['Elvish','Giant'],'class.ranger.skills':['athletics','survival','animal-handling'],'class:ranger:fighting-style':['archery-phb'],'class:ranger:favored-enemy-feature':[primal?'favored-foe-tce':'favored-enemy-phb'],'class:ranger:exploration-feature':[primal?'deft-explorer-tce':'natural-explorer-phb'],'class:ranger:awareness-feature':[primal?'primal-awareness-tce':'primeval-awareness-phb'],'subclass:ranger-beast-master-phb:companion-feature':[primal?'primal-companion-tce':'rangers-companion-phb'],'class:ranger:companion-definition':[primal?'companion-beast-of-the-sky-tce':'companion-wolf-mm']};
 if(primal){input.choices['class:ranger:canny-expertise']=['survival'];input.choices['class:ranger:canny-languages']=['Infernal','Celestial'];}
 else{input.choices['class:ranger:favored-enemy-1']=['fiends-phb'];input.choices['class:ranger:favored-language-1']=['Infernal'];input.choices['class:ranger:favored-terrain']=['favored-terrain-forest'];}
 return input;
}
test('actual PHB Ranger compiles explicit favored enemies, terrain, language and a companion definition',()=>{
 const input=ranger();assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;
 assert.ok(actor.features.some(f=>f.id==='natural-explorer-phb'));
 assert.ok(!actor.features.some(f=>f.id==='deft-explorer-tce'));
 assert.ok(!actor.features.some(f=>f.id==='favored-foe-tce'));
 assert.ok(actor.languages.includes('Infernal'));
 assert.deepEqual(actor.features.filter(f=>f.id==='rangers-companion-phb').map(f=>f.level),[3]);
 assert.ok(!actor.features.some(f=>f.id==='primal-companion-tce'));
 assert.equal(actor.companionDefinitions[0].name,'Wolf');assert.equal(actor.companionDefinitions[0].status,'selected-definition');
});
test('actual Tasha Ranger replaces PHB features without granting both and records a primal form',()=>{
 const input=ranger(true);assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;
 assert.ok(actor.features.some(f=>f.id==='deft-explorer-tce'));
 assert.ok(!actor.features.some(f=>f.id==='natural-explorer-phb'));
 assert.ok(!actor.features.some(f=>f.id==='favored-enemy-phb'));
 assert.ok(!actor.features.some(f=>f.id==='rangers-companion-phb'));
 assert.ok(actor.spells.some(s=>s.id==='speak-with-animals'));
 assert.ok(actor.expertise.includes('survival'));
 assert.equal(actor.companionDefinitions[0].form,'sky');assert.equal(actor.resources.find(r=>r.id==='rangerFavoredFoe').max,2);
});

test('actual Tome Warlock may qualify for Agonizing Blast through a Tome cantrip',()=>{
 const input=warlock();input.spells.warlock.cantrips=['mage-hand-phb','minor-illusion-phb'];
 input.choices['class:warlock:pact-boon']=['pact-of-the-tome-phb'];input.choices['class:warlock:eldritch-invocations']=['agonizing-blast-phb','armor-of-shadows-phb'];
 input.choices['class:warlock:pact-boon:pact-of-the-tome-phb:spells']=['eldritch-blast-phb','guidance-phb','light-phb'];
 assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;assert.ok(actor.spells.some(s=>s.id==='eldritch-blast'));
 assert.ok(actor.features.some(f=>f.id==='agonizing-blast-phb'));
});
function sorcerer(subclassId){
 const input=warlock();input.name='Bonus-spell replacement regression';input.classes=[{classId:'sorcerer',level:2,subclassId}];input.startingGoldRolls=[2,2,2];
 input.choices={'species.language':['Dwarvish'],'background.language':['Elvish','Giant'],'class.sorcerer.skills':['deception','insight']};
 input.spells={sorcerer:{cantrips:['fire-bolt-phb','light-phb','mage-hand-phb','prestidigitation-phb'],known:['magic-missile-phb','mage-armor-phb','burning-hands-phb']}};
 return input;
}
test('actual Clockwork Soul compilation replaces the original bonus spell',()=>{
 const input=sorcerer('sorcerer-clockwork-soul-tce');input.choices['subclass:sorcerer-clockwork-soul-tce:replace:alarm-phb']=['shield-phb'];
 assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;assert.ok(actor.spells.some(s=>s.id==='shield'));assert.ok(!actor.spells.some(s=>s.id==='alarm'));
});
test('actual Aberrant Mind compilation preserves a legal learned replacement and rejects wrong schools',()=>{
 const input=sorcerer('sorcerer-aberrant-mind-tce'),key='subclass:sorcerer-aberrant-mind-tce:replace:arms-of-hadar-phb';input.choices[key]=['hex-phb'];
 assert.deepEqual(previewCharacter(input,catalog).issues,[]);
 const actor=compileCharacter(input,catalog).character;assert.ok(actor.spells.some(s=>s.id==='hex'));assert.ok(!actor.spells.some(s=>s.id==='arms-of-hadar'));
 input.choices[key]=['shield-phb'];assert.ok(previewCharacter(input,catalog).issues.some(i=>i.path===`choices.${key}`&&i.code==='INVALID_CHOICE'));
});
