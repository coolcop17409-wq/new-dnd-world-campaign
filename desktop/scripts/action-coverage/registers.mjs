import {catalog,rows,build,fixture,classRow,classFor} from './fixtures.mjs';
import {previewCharacter} from '../../src/character-creator.mjs';
import {hero,report} from './arena.mjs';
import {cast} from '../../src/companion-cast.mjs';
import {candidates,companionBuild,checkRoster} from '../../src/companions.mjs';
import assert from 'node:assert/strict';
const run=report('registers');
const casters=['wizard','bard','cleric','druid','sorcerer','warlock','ranger','paladin','artificer'];
const spellbook=new Map(catalog.spells.map(s=>[s.id,s]));
const pools=new Map(casters.map(k=>[k,fixture([classRow(k,8)])]));
const banned=new Set(['goodberry','purify-food-and-drink','create-food-and-water','create-or-destroy-water']);
for(const [id,name,level] of rows('Spell register'))await run.test(id,()=>{
 const sp=spellbook.get(id);assert.equal(sp.name,name);assert.equal(sp.level,level);
 const eligible=sp.classes.filter(c=>casters.includes(c)&&level<=(['artificer','paladin','ranger'].includes(c)?2:4)&&!(level===0&&['ranger','paladin'].includes(c))&&!banned.has(sp.runtimeId));
 let supported=false;
 for(const cls of eligible){
  const base=pools.get(cls),req=base.requirements.classes.find(c=>c.classId===cls);
  assert.ok(req.spellOptions.includes(id),'Missing '+cls+' '+id);
  const input=structuredClone(base.input),fields=level===0?['cantrips']:cls==='wizard'?['spellbook','prepared']:req.known?['known']:['prepared'];
  for(const key of fields){
   const list=input.spells[cls][key];assert.ok(list.length>0,cls+' '+key);
   if(!list.includes(id))list[0]=id;
  }
  const {issues,character}=previewCharacter(input,catalog);
  assert.equal(issues.length,0,cls+' '+issues.map(i=>i.code).join(','));
  const grant=character.spells.find(s=>s.id===sp.runtimeId);
  assert.ok(grant?.castingProfiles.some(c=>c.classId===cls&&c.prepared),cls+' missing profile');
  supported=grant.supported;
 }
 // Attempt to inject a missing/off-list spell in a real prepared list.
 const foreign=Array.from(pools).find(([cls,f])=>!f.requirements.classes[0].spellOptions.includes(id));
 if(foreign){
  const [cls,base]=foreign,input=structuredClone(base.input),p=input.spells[cls];
  const list=level===0?p.cantrips:p.known.length?p.known:p.prepared;list[0]=id;
  assert.ok(previewCharacter(input,catalog).issues.some(i=>i.code==='SPELL_UNAVAILABLE'));
 }
 if(banned.has(sp.runtimeId)||level>4)for(const [,f]of pools)assert.ok(!f.requirements.classes[0].spellOptions.includes(id));
 return {kind:'spell',eligible,supported,negative:!!foreign,scope:banned.has(sp.runtimeId)?'prohibited':level>4?'higher rank':eligible.length?'selected':'special grant review'};
});
console.log('Spells',run.cases.filter(c=>!c.pass).length);
const fighter=fixture([classRow('fighter',8)]),base=fighter.input;
for(const [key,kind,name] of rows('Option register'))await run.test(key,()=>{
 const group=key.split('.')[0],id=key.slice(group.length+1);
 const records=group==='excluded'?catalog.policy.excluded:catalog[group];
 const item=records.find(r=>(r.id??r)===id);assert.equal(item?.name??item,name);
 if(group==='equipment'){
  const input={...base,equipmentMethod:'wealth',startingGoldRolls:[4,4,4,4,4],equipment:[{itemId:id,quantity:1,equipped:false}],choices:Object.fromEntries(Object.entries(base.choices).filter(([k])=>!k.startsWith('equipment.')))};
  const result=previewCharacter(input,catalog);
  const denied=item.magic||item.campaignRestricted||item.rarity&&!['none','unknown'].includes(item.rarity)||!Number.isInteger(item.costCp)||item.costCp<0||item.costCp>20000;
  if(denied)assert.ok(result.issues.some(i=>['SETTING_EQUIPMENT','MAGIC_STARTING_ITEM','ITEM_PRICE','EQUIPMENT_BUDGET'].includes(i.code)));
  else{
   assert.deepEqual(result.issues.map(i=>i.code),[]);
   assert.equal(result.requirements.equipmentRemainingCP,20000-item.costCp);
   assert.equal(result.character.inventory.find(r=>r.id===id)?.quantity,1);
  }
  const bad=previewCharacter({...input,equipment:[{itemId:id,quantity:-1}]},catalog);
  assert.ok(bad.issues.some(i=>i.code==='ITEM_QUANTITY'));return {kind,scope:denied?'refused':'purchased'};
 }
 if(group==='excluded'){
  assert.ok(!catalog.species.some(s=>s.id===id));
  assert.ok(previewCharacter({...base,speciesId:id},catalog).issues.some(i=>/species/i.test(i.path)));return {kind,scope:'refused'};
 }
 if(['species','backgrounds','feats'].includes(group)){
  const field={species:'speciesId',backgrounds:'backgroundId',feats:'feat'}[group];
  const trial=build([classRow('fighter',8)],{[field]:id});
  if(trial.issues.length)return {kind,scope:'review',issues:trial.issues.map(i=>i.code)};
  if(group!=='feats')assert.equal(trial.character[field],id);
  else assert.equal(trial.input.asi[0].featId,id);
  return {kind,scope:'compiled'};
 }
 if(group==='skills')assert.equal(fighter.character.skills.find(s=>s.id===id).name,name);
 if(group==='classChoices')for(const option of item.optionIds)assert.ok(catalog.optionalFeatures.some(x=>x.id===option),option);
 if(group==='optionalFeatures')assert.ok(item.featureTypes?.length&&item.source);
 return {kind,scope:'inventory'};
});
console.log('Options',run.cases.filter(c=>!c.pass).length);
for(const [id,cls,level,sub,name] of rows('Feature register'))await run.test(id,()=>{
 const key=id.split('.')[2],owner=sub==='Base'?classFor(cls):catalog.subclasses.find(s=>s.id===id.split('.')[0]);
 const src=owner.features.find(f=>f.id===key&&f.level===level);assert.equal(src.name,name);
 const path=sub==='Base'?undefined:owner.id;
 const grant=hero(cls,level,path).features.find(f=>f.id===key);
 const before=level>1?hero(cls,level-1,path).features.some(f=>f.id===key):false;
 return {kind:'feature',scope:grant?'sheet':'review',before,automation:grant?.automation,referenceOnly:src.referenceOnly===true};
});
const pairs=[];
for(const [i,a]of cast.entries())for(const b of cast.slice(i+1))pairs.push([a,b]);
const allies=new Map();
for(let l=1;l<=7;l++)for(const p of cast)await run.test(p.id+'.'+l,()=>{
 const actor=companionBuild(p,l,catalog);assert.equal(actor.level,l);assert.equal(actor.classLevels[p.role],l);
 allies.set(p.id+l,{...actor,recruitId:p.id});return {kind:'companion'};
});
for(const [a,b] of pairs)await run.test('pair.'+a.id+'.'+b.id,()=>{
 for(let l=1;l<=7;l++){
  const s={character:{level:l+1,classLevels:{fighter:l+1}},scene:{id:'world.continent.'+a.region},party:[allies.get(a.id+l),allies.get(b.id+l)],world:{actors:[]},known:{actors:[]}};
  checkRoster(s,assert.ok);assert.deepEqual(candidates(s,{}),[]);
  assert.throws(()=>checkRoster({...s,party:[...s.party,allies.get(cast.find(x=>x!==a&&x!==b).id+l)]},assert.ok));
  s.party=[];assert.ok(candidates(s,{}).includes(a));
  s.character.classLevels[a.role]=1;s.character.classLevels.fighter--;
  assert.ok(!candidates(s,{}).includes(a));
  s.character.level=1;assert.deepEqual(candidates(s,{}),[]);
 }
 return {kind:'pair'};
});
// Compare each origin grant with the ordinary list and exercise both a
// prepared spellbook and a pact caster. Rank five remains out of scope.
for(const [key,origins]of [['speciesId',catalog.species],['backgroundId',catalog.backgrounds]]){
 for(const origin of origins){
  const groups=(origin.additionalSpells||[]).filter(d=>d.expanded);
  if(!groups.length)continue;
  for(const cls of ['wizard','warlock'])await run.test('expanded.'+origin.id+'.'+cls,()=>{
   const opts={[key]:origin.id},classes=[classRow(cls,8)];
   const list=fixture(classes,opts).requirements.classes[0].spellOptions;
   const expected=new Set(pools.get(cls).requirements.classes[0].spellOptions);
   const offered=[],denied=[];
   for(const d of groups)for(const [rank,refs]of Object.entries(d.expanded))for(const ref of refs){
    const sp=catalog.spells.find(s=>s.name.toLowerCase()===ref.split('|')[0].split('#')[0].toLowerCase());
    assert.ok(sp,ref);assert.match(rank,/^s[0-5]$/);
    if(sp.level>4||+rank.slice(1)>4||banned.has(sp.runtimeId)){denied.push(sp.id);continue;}
    expected.add(sp.id);offered.push(sp.id);
    const result=fixture(classes,{...opts,focus:sp.id});
    assert.ok(result.character.spells.some(x=>x.id===sp.runtimeId&&x.castingProfiles.some(p=>p.classId===cls&&p.prepared)),sp.id);
   }
   assert.deepEqual(new Set(list),expected);
   return {kind:'expanded',cls,offered,denied};
  });
 }
}
for(const school of ['wizard-chronurgy-magic-egw','wizard-graviturgy-magic-egw']){
 for(const sp of catalog.spells.filter(s=>s.source==='EGW'&&s.level<=4))await run.test(school+'.'+sp.id,()=>{
  const grant=fixture([classRow('wizard',8,school)],{focus:sp.id});
  assert.ok(grant.character.spells.some(x=>x.id===sp.runtimeId&&x.castingProfiles.some(p=>p.classId==='wizard'&&p.prepared)));
  return {kind:'school',spell:sp.id};
 });
}
run.finish();
