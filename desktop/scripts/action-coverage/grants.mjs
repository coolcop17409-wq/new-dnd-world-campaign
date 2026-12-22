// Independent source checks for flat subclass grants and Lore Bard selections.
// A reference-only spell is a general adjudication dependency, never evidence of casting.
import {catalog,fixture,classRow,classFor} from './fixtures.mjs';
import {previewCharacter} from '../../src/character-creator.mjs';
import {arena,service,report} from './arena.mjs';
import assert from 'node:assert/strict';
const test=report('grants');
const banned=new Set(['goodberry','purify-food-and-drink','create-food-and-water','create-or-destroy-water']);
const canon=x=>x.split('#')[0].split('|')[0].trim().toLowerCase().replaceAll('’',"'");
for(const sub of catalog.subclasses.filter(x=>x.additionalSpells?.length)){
 const cls=sub.classId,unlock=classFor(cls).subclassLevel;
 for(let level=unlock;level<=8;level++)for(const [n,def]of sub.additionalSpells.entries()){
  await test.test(sub.id+'.'+(n+1)+'.L'+level,()=>{
   const picks=sub.additionalSpells.length===1?{}:{['subclass.'+sub.id+'.spell-set']:['option-'+(n+1)]};
   const f=fixture([classRow(cls,level,sub.id)],{picks});
   const spells=f.character.spells;
   const options=new Set(f.requirements.classes[0]?.spellOptions||[]);
   const offered=[],locked=[],review=[];
   for(const mode of ['known','prepared','expanded','innate']){
    for(const [gate,items]of Object.entries(def[mode]||{})){
     if(!Array.isArray(items)||!/^s?\d+$/.test(gate)){review.push([mode,gate]);continue}
     const due=gate.startsWith('s')?Number(gate.slice(1))<=Math.ceil(level/2):Number(gate)<=level;
     for(const ref of items){
      if(typeof ref!=='string'){review.push([mode,gate]);continue}
      const sp=catalog.spells.find(s=>canon(s.name)===canon(ref));
      assert.ok(sp,ref);
      const available=due&&!banned.has(sp.runtimeId);
      const held=spells.find(x=>x.id===sp.runtimeId);
      if(mode==='expanded'){
       // Native class spells can also appear without the expansion.
       if(available||!sp.classes.includes(cls))assert.equal(options.has(sp.id),available,ref);
      }else if(available){
       assert.ok(held?.castingProfiles.some(p=>p.classId===cls&&p.prepared),ref);
      }else if(held)assert.notEqual(held.grantId,'subclass.'+sub.id,ref);
      (available?offered:locked).push(sp.id);
     }
    }
   }
   return {kind:'subclass',offered,locked,review};
  });
 }
}
const choice='class.bard.magical-secrets.6';
for(const level of [5,6,7,8]){
 const f=fixture([classRow('bard',level,'College of Lore')]);
 const list=f.requirements.groups.find(g=>g.id===choice)?.options.map(x=>x.id)??[];
 const pool=catalog.spells.filter(s=>s.level<=3&&!banned.has(s.runtimeId));
 await test.test('lore.pool.'+level,()=>assert.deepEqual(new Set(list),new Set(level>=6?pool.map(x=>x.id):[])));
 if(level!==6)continue;
 for(const sp of catalog.spells)await test.test('lore.'+sp.id,()=>{
  const input=structuredClone(f.input);
  input.choices[choice]=[sp.id,sp.id==='fireball-phb'?'fly-phb':'fireball-phb'];
  const observed=previewCharacter(input,catalog);
  if(banned.has(sp.runtimeId)||sp.level>3){
   assert.ok(observed.issues.some(i=>i.path==='choices.'+choice&&i.code==='INVALID_CHOICE'));return {kind:'denied'};
  }
  assert.deepEqual(observed.issues.map(i=>i.code),[]);
  const actual=observed.character.spells.find(x=>x.id===sp.runtimeId);
  assert.ok(actual?.castingProfiles.some(p=>p.classId==='bard'&&p.prepared));
  return {kind:'secrets',spell:sp.id};
 });
}
// Check the direct command route for every ordinary learned spell. Unsupported
// spells must stay available to the DM without silently spending a slot.
for(const sp of catalog.spells.filter(s=>s.level<=4&&!banned.has(s.runtimeId))){
 const cls=sp.classes.find(c=>['wizard','bard','cleric','druid','sorcerer','warlock','ranger','paladin','artificer'].includes(c)&&(!['paladin','ranger','artificer'].includes(c)||sp.level<=2&&sp.level>0));
 if(!cls)continue;
 await test.test('route.'+sp.id,()=>{
  const h=fixture([classRow(cls,8)],{focus:sp.id}).character;
  const actual=h.spells.find(x=>x.id===sp.runtimeId);
  assert.ok(actual?.prepared===true);
  const direct=['fire-bolt','magic-missile','light','mage-hand','misty-step','mage-armor','shield'].includes(sp.runtimeId);
  assert.equal(actual.supported,direct);
  if(direct)return {kind:'direct',spell:sp.id};
  const ctx=arena(h);
  assert.throws(()=>service.cast(ctx,'direct',{spellId:sp.runtimeId,targetId:h.id,options:{}}),{code:'UNSUPPORTED_ACTION'});
  assert.deepEqual(ctx.base,ctx.state);assert.deepEqual(ctx.evidence.rolls,[]);
  return {kind:'adjudication',spell:sp.id};
 });
}
test.finish();
