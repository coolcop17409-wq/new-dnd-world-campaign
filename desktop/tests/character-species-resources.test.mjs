import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewCharacter,compileCharacter} from '../src/character-creator.mjs';
import {effectiveRecovery,normalizeHomebrew} from '../src/homebrew-rules.mjs';
const catalog=JSON.parse(readFileSync(new URL('../content/character-options.json',import.meta.url)));
const rules=normalizeHomebrew({restRecovery:true});
function character(speciesId,level=3) {
  const input={name:'Species resource regression',speciesId,backgroundId:'acolyte-phb',classes:[{classId:'barbarian',level,...(level>=3?{subclassId:'barbarian-path-of-the-berserker-phb'}:{})}],abilityMethod:'standard-array',abilities:{str:15,dex:14,con:13,int:12,wis:10,cha:8},equipmentMethod:'wealth',startingGoldRolls:[4,4],equipment:[],choices:{},spells:{},asi:level>=4?[{classId:'barbarian',level:4,kind:'ability',increases:{con:2}}]:[]};
  for(let attempt=0;attempt<15;attempt++) {
    const p=previewCharacter(input,catalog);
    if(p.requirements.sizes?.length>1)input.size=p.requirements.sizes[0];
    for(const g of p.requirements.groups) {
      const own=input.choices[g.id]||[],used=g.type==='skill'?new Set(p.character.skills.filter(s=>s.proficient&&!own.includes(s.id)).map(s=>s.id)):new Set();
      if(!own.length||own.length!==g.count||own.some(id=>!g.options.some(o=>o.id===id))) input.choices[g.id]=g.options.filter(o=>!used.has(o.id)).slice(0,g.count).map(o=>o.id);
    }
    if(!p.issues.length)return compileCharacter(input,catalog).character;
  }
  assert.deepEqual(previewCharacter(input,catalog).issues,[]);
}

test('real Reborn creation initializes species Past Life uses and class Rage remains a Long Rest resource',()=>{
  const actor=character('reborn-vrgr',5),past=actor.resources.find(r=>r.id==='knowledgeFromPastLife'),rage=actor.resources.find(r=>r.id==='rage');
  assert.equal(past.max,3);assert.equal(past.current,3);assert.equal(past.dieSize,6);assert.equal(past.origin.speciesId,'reborn-vrgr');
  assert.equal(effectiveRecovery(past,rules),'short');assert.equal(effectiveRecovery(rage,rules),'long');assert.equal(rage.origin.kind,'class');
  assert.equal(past.automation,'reference');
});

test('published Shifter versions preserve distinct original pool sizes and recovery',()=>{
  const original=character('shifter-longtooth-erlw',5).resources.find(r=>r.id==='shift');
  const later=character('shifter-longtooth-mpmm',5).resources.find(r=>r.id==='shift');
  assert.equal(original.max,1);assert.equal(original.recovery,'short rest');assert.equal(effectiveRecovery(original,{}),'short');
  assert.equal(later.max,3);assert.equal(later.recovery,'long rest');assert.equal(effectiveRecovery(later,{}),'long');assert.equal(effectiveRecovery(later,rules),'short');
});

test('actual Aasimar options initialize Healing Hands but gate transformation resources and cards until level three',()=>{
  for(const [speciesId,transformation] of [['aasimar-fallen-vgm','necroticShroud'],['aasimar-scourge-vgm','radiantConsumption'],['aasimar-necrotic-shroud-mpmm','celestialRevelation'],['aasimar-radiant-consumption-mpmm','celestialRevelation']]) {
    const first=character(speciesId,1),third=character(speciesId,3);
    assert.equal(first.resources.find(r=>r.id==='healingHands').max,1);
    assert.ok(!first.resources.some(r=>r.id===transformation));assert.ok(!first.features.some(f=>/Necrotic Shroud|Radiant Consumption/.test(f.name)));
    const pool=third.resources.find(r=>r.id===transformation);assert.equal(pool.max,1);assert.equal(pool.origin.kind,'species');assert.equal(effectiveRecovery(pool,rules),'short');
    assert.ok(third.features.find(f=>/Necrotic Shroud|Radiant Consumption/.test(f.name)).level===3);
  }
});

test('real Tiefling innate spells retain species ownership while their class resources stay separate',()=>{
  const actor=character('tiefling-phb',5),innate=actor.resources.filter(r=>r.id.startsWith('species.'));
  assert.ok(innate.length>=2);assert.ok(innate.every(r=>r.origin.kind==='species'&&r.origin.speciesId==='tiefling-phb'));
  assert.ok(innate.every(r=>effectiveRecovery(r,rules)==='short'));assert.equal(effectiveRecovery(actor.resources.find(r=>r.id==='rage'),rules),'long');
});
