import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {planLevel} from '../src/level-compiler.mjs';
import {advance} from '../src/level-up.mjs';
import {prepareSourceImport,sourceCampaignView,validateSourceState} from '../src/campaign-import.mjs';
import {importedV} from './fixtures/source-level.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';

const catalog=loadCharacterCatalog();
const plan=(s,c)=>planLevel(s,catalog,c);
const rogue={classId:'rogue',choices:{'class.rogue.expertise':['perception','insight']}};
const by=(arr,id)=>arr.find(row=>row.id===id);
function apply(state,changes){
  const p=plan(state,changes);
  assert.ok(p.ready,JSON.stringify(p.issues));
  advance(state,p,'level-'+p.summary.toLevel,changes);
  validateSourceState(state);
  return state.character;
}

test('an imported Fighter can advance but must qualify for the current class before entering Bard',()=>{
  const archive=sourceFixture({configure({files,state}){
    state.actors.v.resources={'Hit Dice':{current:0,max:1,recovery:'Long Rest'},'Second Wind':{current:0,max:1,recovery:'Short Rest'}};
    const path='trackers/csv/v/v-character.csv';
    files[path]=files[path].replace('Rogue1','Fighter1').replace('CHA,10,0,No,0','CHA,16,3,No,3')
      .replace('STR,10,0,No,0','STR,10,0,Yes,2').replace('CON,10,0,No,0','CON,10,0,Yes,2')
      .replace('DEX,10,0,Yes,2','DEX,10,0,No,0').replace('INT,10,0,Yes,2','INT,10,0,No,0');
    files['trackers/csv/v/v-skills.csv']=catalog.skills.map(skill=>skill.name+',DEX,No,No,0,0').join('\n');
  }});
  const s=prepareSourceImport(archive);
  const p=plan(s,{classId:'bard'});
  assert.equal(p.issues.length,1);
  assert.match(p.issues[0].message,/Fighter requires STR 13 or DEX 13/);
  const hero=apply(s,{classId:'fighter'});
  assert.equal(hero.level,2);
  assert.equal(hero.hitDice.current,1);
  assert.equal(by(hero.resources,'secondWind').current,0);
  assert.equal(by(hero.resources,'actionSurge').current,1);
});

test('V receives two new expertise picks without losing earlier training or spending a rest',()=>{
  const s=importedV(),a=s.character;
  a.hp.current-=9;
  a.hitDice.current--;a.hitDice.pools[0].current--;by(a.resources,'hitDice').current--;
  for(const id of ['actionSurge','psionicEnergyDice','martialPoints'])by(a.resources,id).current--;
  const snapshot=structuredClone(s);
  const pending=plan(s,{classId:'rogue'});
  assert.match(pending.issues[0].message,/2 more/);
  const g=pending.requirements.groups[0];
  assert.deepEqual(by(g.options,'deception').training,{labels:['Previously selected','Expertise'],blocked:true});
  assert.deepEqual(by(g.options,'perception').training,{labels:['Proficient'],blocked:false});
  assert.equal(plan(s,{classId:'rogue',choices:{'class.rogue.expertise':['deception','insight']}}).ready,false);
  assert.deepEqual(s,snapshot);
  const hero=apply(s,rogue);
  assert.deepEqual(s.progression.last.training.expertise,['perception','insight']);
  assert.deepEqual(hero.hp,{current:51,max:60});
  assert.deepEqual(hero.classLevels,{rogue:6,fighter:3});
  assert.equal(hero.classes[0].subclassId,'rogue-soulknife-tce');
  assert.equal(hero.classes[1].subclassId,'fighter-battle-master-phb');
  assert.equal(hero.hitDice.current,8);
  assert.equal(hero.hitDice.pools[0].max,6);
  for(const [id,current,max] of [['psionicEnergyDice',7,8],['knowledgeFromPastLife',4,4],['martialPoints',8,9],['actionSurge',0,1],['hitDice',8,9]]){
    const pool=by(hero.resources,id);
    assert.deepEqual([pool.current,pool.max],[current,max],id);
  }
  for(const key of ['clock','scene','party','liveState','sourceImport'])assert.deepEqual(s[key],snapshot[key]);
  for(const key of ['currency','inventory','conditions','homebrew','effects'])assert.deepEqual(hero[key],a[key]);
  assert.equal(by(hero.skills,'perception').modifier,9);
  assert.equal(by(hero.skills,'deception').modifier,11);
  assert.equal(by(hero.saves,'dex').modifier,9);
  assert.equal(hero.passivePerception,19);
  assert.equal(hero.attacks[0].attackBonus,a.attacks[0].attackBonus+1);
  const sheet=sourceCampaignView(s).character;
  assert.equal(sheet.level,9);
  assert.ok(sheet.expertise.includes('insight'));
  const next=apply(s,{classId:'rogue'});
  assert.equal(by(next.features,'source-sneak-attack').damageDice.count,4);
  assert.equal(next.expertise.length,4);
});

test('imported ASIs, tools, languages and additional Fighter levels use the same catalogue',()=>{
  const s=importedV();
  s.character.languages=['common'];
  const feat=featId=>plan(s,{classId:'fighter',choices:{asi:{kind:'feat',featId}}});
  const skilled=feat('skilled-phb').requirements.groups.find(g=>g.id.endsWith('skills-tools'));
  for(const id of ["tool:calligrapher's supplies","tool:thieves' tools","skill:history"]){
    const option=by(skilled.unavailable,id);
    assert.ok(option.training.blocked&&option.training.labels.includes('Proficient'),id);
  }
  const linguist=feat('linguist-phb').requirements.groups.find(g=>g.type==='language');
  assert.deepEqual(by([...(linguist.unavailable||[]),...linguist.options],'Common').training,{blocked:true,labels:['Known']});
  const hero=apply(s,{classId:'fighter',choices:{asi:{kind:'ability',increases:{dex:2}}}});
  assert.equal(hero.abilities.dex,20);
  assert.equal(hero.hp.max,61);
  assert.equal(hero.attacks[0].attackBonus,11);
  assert.deepEqual(hero.languages,['common']);
  assert.equal(apply(s,{classId:'fighter'}).attackCount,2);
});

test('imported prerequisites are checked before choices and cannot be bypassed by an altered sheet',()=>{
  const s=importedV();
  for(const [classId,expected] of [['wizard',/INT 13.*INT 10/],['paladin',/STR 13.*STR 7/],['monk',/WIS 13.*WIS 12/]]){
    const p=plan(s,{classId});
    assert.equal(p.issues[0].code,'MULTICLASS_PREREQUISITE');
    assert.match(p.issues[0].message,expected);
    assert.deepEqual(p.requirements.groups,[]);
  }
  const bard=plan(s,{classId:'bard'}).requirements.groups[0];
  assert.ok(by([...(bard.unavailable||[]),...bard.options],'perception').training.blocked);
  s.character.abilities.int=16;
  assert.equal(plan(s,{classId:'wizard'}).issues[0].code,'CLASS_HISTORY_MISMATCH');
  s.character.abilities.int=10;
  s.character.hitDice.pools[1].current--;
  assert.equal(plan(s,rogue).issues[0].code,'SOURCE_LEVEL_HISTORY');
  assert.equal(s.character.level,8);
});

test('imported progression is pinned across a reload and an incapacitated hero stays down',()=>{
  const s=importedV();
  s.character.hp.current=0;
  apply(s,rogue);
  assert.equal(s.character.hp.current,0);
  const restored=JSON.parse(JSON.stringify(s));
  assert.equal(plan(restored,{classId:'rogue'}).ready,true);
  restored.progression.sourcePin.catalogueSHA256='different';
  assert.equal(plan(restored,{classId:'rogue'}).issues[0].code,'SOURCE_LEVEL_HISTORY');
});
