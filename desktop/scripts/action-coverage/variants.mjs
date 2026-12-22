import assert from 'node:assert/strict';
import {catalog,rows,fixture,classRow,classFor} from './fixtures.mjs';
import {previewCharacter} from '../../src/character-creator.mjs';
import {report} from './arena.mjs';

const run=report('variants');
const replacements={
 'favored-foe-tce':['class:ranger:favored-enemy-feature','favored-foe-tce','favored-enemy-phb'],
 'deft-explorer-tce':['class:ranger:exploration-feature','deft-explorer-tce','natural-explorer-phb'],
 'deft-explorer-improvement-tce':['class:ranger:exploration-feature','deft-explorer-tce','natural-explorer-phb'],
 'primal-awareness-tce':['class:ranger:awareness-feature','primal-awareness-tce','primeval-awareness-phb'],
 'primal-companion-tce':['subclass:ranger-beast-master-phb:companion-feature','primal-companion-tce','rangers-companion-phb']
};
for(const [id,cls,level,sub,name] of rows('Feature register')){
 const [ownerId,,key]=id.split('.');
 const owner=sub==='Base'?classFor(cls):catalog.subclasses.find(x=>x.id===ownerId);
 const f=owner.features.find(x=>x.id===key&&x.level===level);
 if(!f.optional&&!f.isClassFeatureVariant)continue;
 await run.test(id,()=>{
  const spec=[classRow(cls,level,sub==='Base'?undefined:ownerId)];
  const [group,pick,removed]=replacements[key]||['class:'+classFor(cls).id+':optional:'+key,key];
  const on=fixture(spec,{picks:{[group]:[pick]}}),off=fixture(spec);
  const present=(x,k)=>x.character.features.some(a=>a.id===k);
  assert.equal(present(off,key),false,'silent default '+key);
  assert.ok(present(on,key),'missing opt-in '+key);
  assert.deepEqual(on.input.choices[group],[pick]);
  const removedKeys=removed?[removed]:key==='blessed-strikes-tce'?
    owner.features.filter(x=>x.level<=level&&/^(Divine Strike|Potent Spellcasting)/i.test(x.name)).map(x=>x.id):[];
  for(const k of removedKeys){
   assert.ok(present(off,k),'missing original '+k);assert.ok(!present(on,k),'replacement failed '+k);
  }
  const bad=structuredClone(on.input);bad.choices[group]=[pick,pick];
  assert.ok(previewCharacter(bad,catalog).issues.some(x=>x.code==='CHOICE_COUNT'||x.code==='DUPLICATE_CHOICE'));
  if(level>1){
   const before=fixture([classRow(cls,level-1,sub==='Base'?undefined:ownerId)],
    key==='deft-explorer-improvement-tce'?{picks:{[group]:[pick]}}:{});
   assert.ok(!present(before,key));
  }
  return {name,group,pick,removedKeys,level,kind:'explicit grant'};
 });
}
assert.equal(run.cases.length,46,'Review newly added or removed optional class features.');
await run.test('find-greater-steed-xge',()=>{
 const spell=catalog.spells.find(x=>x.id==='find-greater-steed-xge');
 assert.equal(spell.level,4);assert.deepEqual(spell.classes,['paladin']);
 const base=fixture([classRow('paladin',8)]),req=base.requirements.classes[0];
 assert.equal(req.maxSpellLevel,2);assert.ok(!req.spellOptions.includes(spell.id));
 const input=structuredClone(base.input);
 input.spells.paladin.prepared[0]=spell.id;
 assert.ok(previewCharacter(input,catalog).issues.some(x=>x.code==='SPELL_UNAVAILABLE'));
 return {kind:'above ordinary class rank',level:spell.level,maxRank:req.maxSpellLevel};
});
run.finish();
