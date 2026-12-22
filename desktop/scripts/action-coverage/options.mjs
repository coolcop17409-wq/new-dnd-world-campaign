import {catalog,fixture,classRow,build} from './fixtures.mjs';
import {report} from './arena.mjs';
import {previewCharacter} from '../../src/character-creator.mjs';
import assert from 'node:assert/strict';
const run=report('options');
const species={halfling:'halfling-lightfoot-phb',dragonborn:'dragonborn-red-phb',elf:'elf-high-phb',dwarf:'dwarf-hill-phb',gnome:'gnome-forest-phb','Vampire (Ixalan)':'vampire-ixalan-psx',deep:'gnome-deep-mtf',drow:'elf-drow-phb',high:'elf-high-phb',wood:'elf-wood-phb'};
for(const feat of catalog.feats)await run.test(feat.id,()=>{
 const pre=feat.prerequisites?.[0]||{},race=pre.race?.[0],bound=pre.feat?.[0];
 const parent=bound&&catalog.feats.find(x=>x.name.toLowerCase()===bound.split('|')[0]&&x.source.toLowerCase()===bound.split('|')[1].toLowerCase());
 const speciesId=race?(species[race.subrace||race.name]||race.name+'-phb'):'human-phb';
 const picks={};
 if(feat.id==='fighting-initiate-tce')picks['feat:fighting-initiate-tce:options']=['archery-phb'];
 if(bound)assert.ok(parent);
 if(parent?.id==='strike-of-the-giants-bgg')picks['asi.fighter.4.giant-strike']=[bound.split('(')[1].split(' ')[0]];
 else if(parent&&bound.includes('(')){
  const i=parent.additionalSpells.findIndex(s=>bound.endsWith('('+s.name.toLowerCase()+')'));
  assert.ok(i>=0);picks['feat.'+parent.id+'.spell-set']=['option-'+(i+1)];
 }
 let last;
 for(const [name,sub] of [['fighter','fighter-champion-phb'],['wizard'],['bard'],['cleric'],['rogue'],['ranger']]){
  const result=build([classRow(name,8,sub)],{feats:parent?[parent.id,feat.id]:[feat.id],speciesId,picks});
  if(result.issues.length){last=result.issues;continue}
  const duplicated=structuredClone(result.input);
  duplicated.asi[duplicated.asi.length-1]={...duplicated.asi.at(-1),kind:'feat',featId:feat.id};delete duplicated.asi.at(-1).increases;
  if(result.input.asi.at(-1).featId!==feat.id&&!feat.repeatable&&feat.id!=='elemental-adept-phb')assert.ok(previewCharacter(duplicated,catalog).issues.length,'Duplicate '+feat.id);
  assert.ok(result.character.features.some(f=>f.id===feat.id||f.id.startsWith(feat.id+'-')));
  if(parent){
   const missing=structuredClone(result.input);missing.asi[0]={classId:name,level:4,kind:'ability',increases:{str:2}};
   assert.ok(previewCharacter(missing,catalog).issues.some(x=>/PREREQUISITE/.test(x.code)));
  }
  return {kind:'feat',status:'compiled',name,speciesId,parent:parent?.id};
 }
 throw Error(last.map(i=>i.code+' '+i.message).join(' / '));
});
const optional=new Set(catalog.optionalFeatures.map(x=>x.id)),targets=new Map(),seen=new Set();
function scan(classes,picks={}){
 const result=build(classes,{picks});
 if(result.issues.length)return;
 for(const g of result.requirements.groups){
  if(!g.id.includes(':'))continue;
  for(const opt of g.options){
   if(!optional.has(opt.id)&&!g.id.includes('optional:')&&!g.id.endsWith('-feature'))continue;
   const key=g.id+'/'+opt.id;if(seen.has(key))continue;
   seen.add(key);targets.set(key,{classes,g,opt,picks});
  }
 }
}
for(const sub of catalog.subclasses)scan([classRow(sub.classId,8,sub.id)]);
for(const boon of ['blade','tome','talisman'])scan([classRow('warlock',8)],{'class:warlock:pact-boon':['pact-of-the-'+boon+(boon==='talisman'?'-tce':'-phb')]});
scan([classRow('ranger',8)],{'class:ranger:favored-enemy-1':['humanoids-two-kinds-phb']});
scan([classRow('ranger',8)],{'subclass:ranger-beast-master-phb:companion-feature':['primal-companion-tce']});
const obtained=new Set();
// These groups use the creator's spell-set selector instead of a second, conflicting choice.
for(const sub of catalog.subclasses.filter(x=>['druid-circle-of-the-land-phb','sorcerer-divine-soul-xge','warlock-the-genie-tce'].includes(x.id))){
 for(const [i,def]of sub.additionalSpells.entries())await run.test(sub.id+'/'+def.name,()=>{
  const g='subclass.'+sub.id+'.spell-set',selected='option-'+(i+1);
  const x=fixture([classRow(sub.classId,8,sub.id)],{picks:{[g]:[selected]}});
  assert.deepEqual(x.requirements.groups.find(r=>r.id===g).selected,[selected]);
  const match=catalog.optionalFeatures.find(f=>f.id.startsWith(sub.id+'-')&&f.id.endsWith('-'+def.name.toLowerCase()));
  assert.ok(match);obtained.add(match.id);
  return {kind:'selection',status:'compiled',group:g,option:match.id};
 });
}
for(const [key,{classes,g,opt,picks}] of targets)await run.test(key,()=>{
 const ids=[...new Set([opt.id,...g.selected,...g.options.map(x=>x.id)])].slice(0,g.count);
 const newPicks={...picks,[g.id]:ids};
 if(g.id.endsWith('favored-enemy-6')&&ids[0]==='aberrations-phb')newPicks['class:ranger:favored-enemy-1']=['beasts-phb'];
 const built=build(classes,{picks:newPicks});
 const group=built.requirements.groups.find(row=>row.id===g.id);
 if(built.issues.length)return {kind:'selection',status:'review',codes:built.issues.map(x=>x.code)};
 assert.ok(group?.selected.includes(opt.id));
 const invalid=structuredClone(built.input);invalid.choices[g.id]=[...ids,ids[0]];
 assert.ok(previewCharacter(invalid,catalog).issues.length,'selection limit');
 obtained.add(opt.id);
 return {kind:'selection',status:'compiled',group:g.id,option:opt.id};
});
for(const opt of catalog.optionalFeatures)if(!obtained.has(opt.id)){
 const min=Math.min(...(opt.prerequisites||[]).map(x=>Number(x.level?.level||x.level||0)),...catalog.classChoices.filter(g=>g.optionIds.includes(opt.id)).map(g=>Number(Object.keys(g.progression)[0])));
 run.cases.push({id:'unselected.'+opt.id,kind:'unselected',status:Number.isFinite(min)&&min>8?'above cap':'review',family:opt.featureTypes[0],pass:null});
}
const missing=run.cases.filter(r=>r.pass===null);console.log('Unselected',missing.length,'of which above level 8',missing.filter(x=>x.status==='above cap').length);
run.finish();
