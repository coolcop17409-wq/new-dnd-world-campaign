import {fixture,catalog,classRow,classFor} from './fixtures.mjs';
import {planLevel} from '../../src/level-compiler.mjs';
import {mergeLevel} from '../../src/level-merge.mjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const folder=mkdtempSync(join(tmpdir(),'sdnd-levels-'));
console.log(folder);
const results=[];
for(const sub of catalog.subclasses){
 const cid=sub.classId,cls=classFor(cid);
 const load=l=>fixture([classRow(cid,l,l>=cls.subclassLevel?sub.id:null)]);
 const first=load(1);
 let old=first.input;
 const s={initialization:{characterCatalog:{sha256:catalog.sha256},characterChoices:old},rules:{edition:'2014'},character:first.character};
 s.character.hp.current--;
 for(let l=2;l<=8;l++){
  const id=sub.id+'.L'+l;
  try{
   const fresh=load(l),goal=fresh.input;
   const changes={classId:cid,choices:{}};
   if(l===cls.subclassLevel)changes.subclassId=sub.id;
   const improve=goal.asi.find(x=>x.level===l);
   if(improve)changes.choices.asi={kind:'ability',increases:improve.increases};
   for(const [k,v]of Object.entries(goal.choices)){
    const previous=old.choices[k]||[];
    if(v.length>previous.length)changes.choices[k]=v.filter(x=>!previous.includes(x)).slice(0,v.length-previous.length);
   }
   if(goal.spells[cid]){
    const spells=goal.spells[cid],was=old.spells?.[cid]||{};
    changes.learnSpells=['known','cantrips','spellbook'].flatMap(k=>spells[k].filter(id=>!was[k]?.includes(id)).slice(0,Math.max(0,spells[k].length-(was[k]?.length||0))));
    if(spells.prepared.length)changes.prepareSpells=spells.prepared;
   }
   const before=structuredClone(s),plan=planLevel(s,catalog,changes);
   assert.deepEqual(s,before);
   if(!plan.ready)throw Error(plan.issues.map(x=>x.code+' '+x.path+' '+x.message).join(' / '));
   const actor=mergeLevel(s,plan);
   assert.equal(actor.hp.current,actor.hp.max-1,'healed while advancing');
   for(const k of ['level','proficiencyBonus','attackCount','abilities','classLevels','ac'])assert.deepEqual(actor[k],fresh.character[k],k);
   assert.equal(actor.hp.max,fresh.character.hp.max);
   for(const r of fresh.character.resources)assert.equal(actor.resources.find(x=>x.id===r.id)?.max,r.max,r.id);
   s.character=actor;old=plan.choices;s.progression={characterChoices:old};
   results.push({id,pass:true});
  }catch(e){results.push({id,pass:false,message:e.message.slice(0,250),actual:e.actual,expected:e.expected});break}
 }
}
const bad=results.filter(x=>!x.pass);
console.log('Level transitions',results.length,'failed',bad.length);
console.log(JSON.stringify(bad.slice(0,4)));
writeFileSync(join(folder,'results.json'),JSON.stringify(results));
if(bad.length)process.exitCode=1;
