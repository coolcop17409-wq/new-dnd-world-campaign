import {catalog,fixture,classRow,rows,classFor} from './fixtures.mjs';
import {previewCharacter} from '../../src/character-creator.mjs';
import assert from 'node:assert/strict';
import {writeFileSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const slots=[[],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2]];
function expected(classes){
 const full=['wizard','cleric','druid','bard','sorcerer'];
 const contributions=classes.map(({classId:id,level:l,subclassId:s})=>{
  if(full.includes(id))return [l,1];
  if(['ranger','paladin'].includes(id)&&l>=2)return [l,2];
  if(id==='artificer')return [Math.ceil(l/2),1];
  if(['fighter-eldritch-knight-phb','rogue-arcane-trickster-phb'].includes(s))return [l,3];
 }).filter(Boolean);
 const points=contributions.reduce((p,[n,d])=>p+(contributions.length===1?Math.ceil(n/d):Math.floor(n/d)),0);
 return slots[points];
}
export function checkSheet(classes){
 const {input,character:h,provenance}=fixture(classes);
 const level=classes.reduce((n,c)=>n+c.level,0);
 assert.equal(h.level,level);assert.equal(h.proficiencyBonus,level>=5?3:2);
 assert.deepEqual(h.classLevels,Object.fromEntries(classes.map(c=>[c.classId,c.level])));
 assert.equal(provenance.acceptedEvents,0);
 assert.equal(h.hitDice.max,level);assert.equal(h.hp.max,h.hp.current);
 assert.ok(h.hp.max>0&&h.skills.length===18);
 const con=Math.floor((h.abilities.con-10)/2);
 const hp=classes.reduce((sum,c,i)=>{const die=classFor(c.classId).hitDie;return sum+c.level*(die/2+1+con)+(i===0?die/2-1:0)},0);
 const dragon=classes.find(c=>c.subclassId==='sorcerer-draconic-bloodline-phb');
 assert.equal(h.hp.max,hp+(dragon?.level||0),'fixed HP');
 const extra=classes.some(c=>(['barbarian','fighter','monk','ranger','paladin'].includes(c.classId)&&c.level>=5)||
   c.level>=6&&/college-of-(swords|valor)|bladesinging/.test(c.subclassId)||c.level>=5&&/armorer|battle-smith/.test(c.subclassId));
 assert.equal(h.attackCount,extra?2:1,'extra attacks');
 assert.deepEqual(h.resources.filter(x=>/^spellSlots\d+$/.test(x.id)).map(x=>x.max),expected(classes),'spell slot progression');
 const war=h.classLevels.warlock,pact=h.resources.find(x=>x.id==='pactMagic');
 assert.equal(pact?.max,war?(war===1?1:2):undefined);
 if(war)assert.equal(pact.slotLevel,Math.ceil(war/2));
 assert.equal(h.resources.some(x=>/^(martialPoints|martial-points|mp)$/.test(x.id)),false);
 assert.ok(!h.spells.some(s=>catalog.policy.bannedSpellIds.includes(s.id)),'banned spell granted');
 assert.ok(h.resources.every(s=>s.current>=0&&s.current<=s.max));
 assert.equal(new Set(h.expertise).size,h.expertise.length);
 for(const c of classes){
  const sc=catalog.subclasses.find(s=>s.id===c.subclassId);
  assert.equal(h.classes.find(x=>x.id===c.classId).subclassId,sc?.id||null);
  if(sc)assert.equal(sc.classId,c.classId);
 }
 const bad=structuredClone(input);
 if(classes.length>1){
  for(const x of Object.keys(bad.abilities))bad.abilities[x]=8;
  assert.ok(previewCharacter(bad,catalog).issues.some(e=>e.code==='MULTICLASS_PREREQUISITE'),'illegal multiclass accepted');
 }else{
  const first=bad.classes[0];
  if(first.subclassId)delete first.subclassId;
  else first.subclassId=catalog.subclasses.find(s=>s.classId===first.classId).id;
  assert.ok(previewCharacter(bad,catalog).issues.some(e=>/^SUBCLASS_(REQUIRED|INVALID)$/.test(e.code)),'illegal subclass accepted');
 }
 return {level,hp:h.hp.max,spells:h.spells.length,features:h.features.length};
}
const mode=process.argv[2]||'single';
const cases=mode==='multi'?rows('Multiclass').map(([id,a,b,,l,m])=>[id,[classRow(a,l),classRow(b,m)]]):
 rows('Subclass paths').map(([id,c,l,s])=>[id,[classRow(c,l,s)]]);
const dir=mkdtempSync(join(tmpdir(),'sdnd-'+mode+'-'));
console.log(dir);
const results=[];
for(const [id,classes]of cases){
 try{results.push({id,...checkSheet(classes),pass:true})}
 catch(e){results.push({id,pass:false,message:e.message.slice(0,330),actual:e.actual,expected:e.expected})}
 if(results.length%250===0)console.log('completed',results.length);
}
const failures=results.filter(x=>!x.pass);
writeFileSync(join(dir,'results.json'),JSON.stringify(results));
console.log(JSON.stringify({planned:cases.length,failed:failures.length,sample:failures.slice(0,3)}));
if(failures.length)process.exitCode=1;
