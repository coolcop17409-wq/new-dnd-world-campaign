import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewCharacter, compileCharacter, ABILITIES } from '../src/character-creator.mjs';
import { json } from '../src/store.mjs';
const catalog=JSON.parse(readFileSync(new URL('../content/character-options.json',import.meta.url)));
const names={artificer:'Alchemist',barbarian:'Berserker',bard:'Valor',cleric:'Life',druid:'Land',fighter:'Champion',monk:'Open Hand',paladin:'Devotion',ranger:'Hunter',rogue:'Thief',sorcerer:'Draconic',warlock:'Fiend',wizard:'Evocation'};
function base(classId='barbarian',level=1,extras={}){
 const cls=catalog.classes.find(c=>c.id===classId),sub=catalog.subclasses.find(s=>s.classId===classId&&s.name.includes(names[classId]));
 return {name:'Compiler test',speciesId:'human-phb',backgroundId:'acolyte-phb',classes:[{classId,level,...(level>=cls.subclassLevel?{subclassId:sub.id}:{})}],abilityMethod:'standard-array',abilities:{str:15,dex:14,con:13,int:12,wis:10,cha:8},equipmentMethod:'wealth',startingGoldRolls:Array(cls.startingWealth.dice).fill(4),equipment:[],choices:{},spells:{},asi:[],...extras};
}
// This helper selects legal fixtures; it is test code, never a runtime default or RNG.
function fill(x,source=catalog){
 for(let pass=0;pass<30;pass++){
  const p=previewCharacter(x,source);
  for(const g of p.requirements.groups){
   const own=x.choices[g.id]||[],used=g.type==='skill'?new Set(p.character.skills.filter(s=>s.proficient&&!own.includes(s.id)).map(s=>s.id)):new Set();
   const styles=new Set(Object.entries(x.choices).filter(([id])=>id!==g.id&&(id.includes('fighting-style')&&g.id.includes('fighting-style')||id.includes('favored-enemy-')&&g.id.includes('favored-enemy-')||id.includes('favored-terrain-')&&g.id.includes('favored-terrain-'))).flatMap(([,v])=>v));
   const eligible=g.options.filter(o=>!used.has(o.id)&&!styles.has(o.id));
   if(!x.choices[g.id]||own.length!==g.count||own.some(id=>styles.has(id)||!g.options.some(o=>o.id===id)))x.choices[g.id]=[...(g.requiredIds||[]),...eligible.filter(o=>!(g.requiredIds||[]).includes(o.id)).slice(0,g.count-(g.requiredIds||[]).length).map(o=>o.id)];
  }
  const added={};
  for(const a of p.requirements.asi)if(!x.asi.some(v=>v.classId===a.classId&&v.level===a.level)){
   const increases={};let left=2;
   for(const ability of ['str','con','dex','wis','int','cha']){const n=Math.min(left,Math.max(0,20-p.character.abilities[ability]-(added[ability]||0)));if(n){increases[ability]=n;left-=n;added[ability]=(added[ability]||0)+n;}if(!left)break;}
   x.asi.push({classId:a.classId,level:a.level,kind:'ability',increases});
  }
  for(const req of p.requirements.classes){
   if(x.spells[req.classId]?.fixtureLocked)continue;
   const pool=req.spellOptions.map(id=>source.spells.find(s=>s.id===id)),leveled=pool.filter(s=>s.level>0).sort((a,b)=>a.level-b.level);
   if(req.classId==='wizard'&&req.level>=20){const thirds=leveled.filter(s=>s.level===3).slice(0,2);leveled.splice(Math.max(0,req.spellbook-2),0,...thirds);}
   x.spells[req.classId]={cantrips:pool.filter(s=>s.level===0).slice(0,req.cantrips).map(s=>s.id),known:leveled.slice(0,req.known).map(s=>s.id),spellbook:leveled.slice(0,req.spellbook).map(s=>s.id),prepared:[]};
  }
  if(!p.issues.length)return {choices:x,result:p};
 }
 return {choices:x,result:previewCharacter(x,source)};
}
const assertValid=(x)=>{const r=compileCharacter(x,catalog);assert.doesNotThrow(()=>json(r.character));assert.doesNotThrow(()=>json(r.provenance));return r;};

test('all 13 classes compile at levels 1, 3, 5, 11 and 20 using actual catalogue',()=>{
 for(const cls of catalog.classes)for(const level of [1,3,5,11,20]){
  const {choices,result}=fill(base(cls.id,level));assert.deepEqual(result.issues,[],`${cls.id} ${level}`);
  const compiled=assertValid(choices);assert.equal(compiled.character.level,level);assert.equal(compiled.character.proficiencyBonus,2+Math.floor((level-1)/4));assert.equal(compiled.character.hitDice.pools[0].max,level);assert.equal(compiled.provenance.acceptedEvents,0);
 }
});
test('compilation rejects raw actor authority, fake policy, arbitrary sizes, and invalid scores',()=>{
 const {choices}=fill(base());for(const field of ['hp','ac','character','resources','bannedSpells'])assert.throws(()=>compileCharacter({...choices,[field]:field==='bannedSpells'?[]:999},catalog),e=>e.code==='CHARACTER_INVALID'&&e.issues.some(i=>i.code==='UNKNOWN_FIELD'));
 assert.throws(()=>compileCharacter({...choices,size:'Gargantuan'},catalog),e=>e.issues.some(i=>i.code==='SIZE_CHOICE'));
 for(const abilities of [{...choices.abilities,str:18},{...choices.abilities,str:0}])assert(previewCharacter({...choices,abilityMethod:'point-buy',abilities},catalog).issues.some(i=>i.code==='POINT_BUY'));
});
test('point buy, reported rolls and species alternatives never create local RNG',()=>{
 let {choices}=fill(base());choices.abilityMethod='point-buy';choices.abilities={str:15,dex:14,con:13,int:12,wis:10,cha:8};assertValid(choices);
 const bad=previewCharacter({...choices,abilityMethod:'manual',manualRolls:Array(6).fill([6,6,6,6])},catalog);assert(bad.issues.some(i=>i.code==='ROLL_MISMATCH'));
 const modern=catalog.species.find(s=>s.id==='orc-mpmm');assert(modern);
 ({choices}=fill(base('barbarian',1,{speciesId:modern.id})));const r=assertValid(choices);assert.equal(Object.values(r.character.abilities).reduce((a,b)=>a+b,0)-72,3);
 assert.equal(r.provenance.dice.method,'not-rolled');
});
test('species flight and changeling exclusions include inherited grants and copied stale IDs',()=>{
 const {choices}=fill(base());for(const patch of [{id:'forged-flight',name:'Legal sounding',flightGranted:true},{id:'forged-changeling',name:'Changeling',changeling:true},{id:'forged-later-flight',name:'Later wing',traits:[{name:'Wings',level:5,grantsFlight:true}]}]){
  const source={...catalog,species:[...catalog.species,{...catalog.species.find(s=>s.id==='human-phb'),...patch}]};assert(previewCharacter({...choices,speciesId:patch.id},source).issues.some(i=>i.code==='SPECIES_BANNED'));
 }
});
test('source equipment package and reported wealth are exclusive and budget checked',()=>{
 let {choices}=fill(base('barbarian',1,{equipmentMethod:'package'}));let r=assertValid(choices);assert.equal(r.character.inventory.find(i=>i.name==='Handaxe').quantity,2);assert.equal(r.character.inventory.find(i=>i.name==='Javelin').quantity,4);assert.equal(r.character.currency.gp,15);assert(r.character.inventory.some(i=>i.name==='Amulet'));
 ({choices}=fill(base('barbarian',1,{startingGoldRolls:[1,1]})));r=assertValid(choices);assert.equal(r.character.currency.gp,20);assert.equal(r.character.inventory.length,0);
 assert(previewCharacter({...choices,equipment:[{itemId:'plate-armor-phb',quantity:1,equipped:true}]},catalog).issues.some(i=>i.code==='EQUIPMENT_BUDGET'));
 assert(previewCharacter({...choices,startingGoldRolls:[]},catalog).issues.some(i=>i.code==='WEALTH_ROLLS'));
});
test('high level derived numbers include fixed HP per level, class ASIs and Primal Champion',()=>{
 let {choices}=fill(base('barbarian',20,{asi:[4,8,12,16,19].map((level,i)=>({classId:'barbarian',level,kind:'ability',increases:{[i<2?'str':'con']:2}}))}));let r=assertValid(choices);assert.equal(r.character.abilities.str,24);assert.equal(r.character.abilities.con,24);assert.equal(r.character.hp.max,285);assert.equal(r.character.attackCount,2);
 ({choices}=fill(base('fighter',20)));r=assertValid(choices);assert.equal(r.requirements.asi.length,7);assert.equal(r.character.attackCount,4);
 ({choices}=fill(base('sorcerer',1)));r=assertValid(choices);assert.equal(r.character.hp.max,9);assert.equal(r.character.ac,15);
});
test('multiclass hit dice, proficiency and slots use class levels and first class',()=>{
 const x=base('fighter',2,{classes:[{classId:'fighter',level:2},{classId:'wizard',level:1}],classOrder:['fighter','wizard','fighter']});const {choices}=fill(x),r=assertValid(choices);
 assert.deepEqual(r.character.hitDice.pools.map(p=>[p.classId,p.sides,p.max]),[['fighter',10,2],['wizard',6,1]]);assert.equal(r.character.hp.max,26);assert.equal(r.character.resources.find(x=>x.id==='spellSlots1').max,2);assert.deepEqual(r.character.saves.filter(s=>s.proficient).map(s=>s.id),['str','con']);
 const p=base('paladin',3,{abilities:{str:15,dex:8,con:12,int:10,wis:13,cha:14},classes:[{classId:'paladin',level:3,subclassId:'paladin-oath-of-devotion-phb'},{classId:'warlock',level:1,subclassId:'warlock-the-fiend-phb'}]});const filled=fill(p);assert.deepEqual(filled.result.issues,[]);const pr=assertValid(filled.choices);assert.equal(pr.character.resources.find(r=>r.id==='spellSlots1').max,3);assert.equal(pr.character.resources.find(r=>r.id==='pactMagic').max,1);
});
test('multiclass prerequisites are checked when entered, not after later ASIs',()=>{
 const x=base('fighter',1,{abilities:{str:15,dex:14,con:13,int:10,wis:12,cha:8},classes:[{classId:'fighter',level:1},{classId:'wizard',level:4,subclassId:'wizard-school-of-evocation-phb'}],asi:[{classId:'wizard',level:4,kind:'ability',increases:{int:2}}]});const {result}=fill(x);assert.equal(result.character.abilities.int,13);assert(result.issues.some(i=>i.code==='MULTICLASS_PREREQUISITE'));
});
test('earlier feat prerequisites cannot be supplied by later spellcasting levels',()=>{
 const x=base('fighter',1,{speciesId:'human-variant-phb',classes:[{classId:'fighter',level:1},{classId:'wizard',level:1}],choices:{'species.ability.0':['int','str'],'species.feat':['war-caster-phb']}});const {result}=fill(x);assert(result.issues.some(i=>i.code==='PREREQUISITE'&&i.path.startsWith('species.feat')));
});
test('spells enforce counts, book preparation, world bans and per-class casting profiles',()=>{
 const {choices}=fill(base('wizard',3));let r=assertValid(choices);assert.equal(r.character.resources.find(x=>x.id==='spellSlots2').max,2);assert.equal(r.requirements.classes[0].spellbook,10);
 const invalid=structuredClone(choices);invalid.spells.wizard.cantrips=[];assert(previewCharacter(invalid,catalog).issues.some(i=>i.code==='SPELL_COUNT'));
 const banned=catalog.spells.find(s=>s.runtimeId==='create-or-destroy-water');invalid.spells.wizard.spellbook[0]=banned.id;assert(previewCharacter(invalid,catalog).issues.some(i=>i.code==='SPELL_UNAVAILABLE'));
 const notInBook=catalog.spells.find(s=>s.level===1&&s.classes.includes('wizard')&&!choices.spells.wizard.spellbook.includes(s.id));invalid.spells.wizard.prepared=[notInBook.id];assert(previewCharacter(invalid,catalog).issues.some(i=>i.code==='SPELLBOOK_REQUIRED'));
});
test('Tasha origin is explicit, uses source amounts, and cannot grant flight',()=>{
 const species=catalog.species.find(s=>s.id==='dwarf-mountain-phb');assert(species);
 const {choices}=fill(base('barbarian',1,{speciesId:species.id,customOrigin:true}));const r=assertValid(choices);assert.equal(Object.values(r.character.abilities).reduce((a,b)=>a+b,0),76);assert.equal(r.provenance.creationPolicy.customOrigin,true);assert.equal(r.character.speed,25);assert(r.requirements.groups.some(g=>g.id.startsWith('origin.armorProficiencies.')));
});
test('earned subclass armor qualifies feats and source-acquired tool expertise persists',()=>{
 const valor=base('bard',4,{asi:[{classId:'bard',level:4,kind:'feat',featId:'medium-armor-master-phb'}]});assert.deepEqual(fill(valor).result.issues,[]);assertValid(valor);
 const life=base('cleric',4,{asi:[{classId:'cleric',level:4,kind:'feat',featId:'heavy-armor-master-phb'}]});assert.deepEqual(fill(life).result.issues,[]);assertValid(life);
 const {choices}=fill(base('rogue',1));const p=previewCharacter(choices,catalog),g=p.requirements.groups.find(g=>g.id==='class.rogue.expertise'),tool=g.options.find(o=>/thieves/.test(o.id));assert(tool);choices.choices[g.id]=[tool.id,g.options.find(o=>o.id!==tool.id).id];const r=assertValid(choices);assert(r.character.expertise.includes(tool.id));assert(r.character.toolProficiencies.some(x=>/thieves/.test(x)));
});
test('Verdan grows to its source-defined Medium size at level five',()=>{
 const species=catalog.species.find(s=>s.name==='Verdan');assert(species);const {choices}=fill(base('barbarian',5,{speciesId:species.id}));const r=assertValid(choices);assert.equal(r.character.size,'M');assert.deepEqual(r.requirements.sizes,['M']);
});
test('artificer casting profiles require its proficient tools focus',()=>{
 const {choices}=fill(base('artificer',1,{equipmentMethod:'package'}));const r=assertValid(choices);assert(r.character.spells.every(s=>s.castingProfiles.every(p=>p.requiredFocus==='artificer-tools')));assert(r.character.inventory.some(i=>i.kind==='tool-focus'&&i.allowedClassIds.includes('artificer')));
});
test('known casters cannot fill every selection with newly unlocked highest-tier spells',()=>{
 for(const [classId,level]of [['sorcerer',3],['bard',3],['ranger',5],['warlock',7]]){
  const {choices,result}=fill(base(classId,level));assert.deepEqual(result.issues,[]);const req=result.requirements.classes.find(r=>r.classId===classId);const pool=req.spellOptions.map(id=>catalog.spells.find(s=>s.id===id)).filter(s=>s.level>0).sort((a,b)=>b.level-a.level);choices.spells[classId].known=pool.slice(0,req.known).map(s=>s.id);assert(previewCharacter(choices,catalog).issues.some(i=>i.code==='SPELL_LEARNING'),`${classId} must respect one replacement per level`);
 }
});
test('Skilled records three explicit mixed proficiencies',()=>{
 const {choices,result}=fill(base('fighter',4,{asi:[{classId:'fighter',level:4,kind:'feat',featId:'skilled-phb'}]}));assert.deepEqual(result.issues,[]);const g=result.requirements.groups.find(g=>g.id.endsWith('skills-tools'));assert.equal(g.count,3);const tool=g.options.find(o=>o.id.startsWith('tool:'));choices.choices[g.id][0]=tool.id;const r=assertValid(choices);assert(r.character.toolProficiencies.includes(tool.id.slice(5)));assert.equal(r.character.skills.filter(s=>s.proficient).length,6);
});
test('Elemental Adept repeat acquisitions retain distinct selected damage cards',()=>{
 const {choices,result}=fill(base('wizard',8,{asi:[4,8].map(level=>({classId:'wizard',level,kind:'feat',featId:'elemental-adept-phb'}))}));assert.deepEqual(result.issues,[]);const r=assertValid(choices);assert.deepEqual(r.character.features.filter(f=>f.selectedDamageType).map(f=>f.selectedDamageType),['acid','cold']);choices.choices['asi.wizard.8.damage-type']=['acid'];assert(previewCharacter(choices,catalog).issues.some(i=>i.code==='INVALID_CHOICE'));
});
test('Rune Shaper selects half-proficiency runes and Ritual Caster has ritual-only grants',()=>{
 let {choices,result}=fill(base('wizard',4,{asi:[{classId:'wizard',level:4,kind:'feat',featId:'rune-shaper-bgg'}]}));assert.deepEqual(result.issues,[]);let r=assertValid(choices);assert.equal(r.requirements.groups.find(g=>g.id==='feat.rune-shaper-bgg.runes').count,1);assert.equal(r.character.spells.filter(s=>s.castingProfiles.some(p=>p.grantId==='feat.rune-shaper-bgg')).length,2);
 ({choices,result}=fill(base('wizard',4,{asi:[{classId:'wizard',level:4,kind:'feat',featId:'ritual-caster-phb'}]})));assert.deepEqual(result.issues,[]);r=assertValid(choices);const profiles=r.character.spells.flatMap(s=>s.castingProfiles.filter(p=>p.grantId==='feat.ritual-caster-phb'));assert.equal(profiles.length,2);assert(profiles.every(p=>p.ritualOnly));assert(!r.character.resources.some(r=>r.id.startsWith('feat.ritual-caster-phb')));assert(r.character.inventory.some(i=>i.id==='ritual-book'));
});
test('Giant feat followups require the actual selected strike branch',()=>{
 const {choices,result}=fill(base('fighter',6,{asi:[{classId:'fighter',level:4,kind:'feat',featId:'strike-of-the-giants-bgg'},{classId:'fighter',level:6,kind:'feat',featId:'ember-of-the-fire-giant-bgg'}],choices:{'asi.fighter.4.giant-strike':['fire']}}));assert.deepEqual(result.issues,[]);const r=assertValid(choices);assert.equal(r.character.resources.find(r=>r.id==='strikeOfTheGiants').selectedVariant,'fire');choices.choices['asi.fighter.4.giant-strike']=['cloud'];assert(previewCharacter(choices,catalog).issues.some(i=>i.code==='PREREQUISITE'&&i.path==='asi.fighter.6'));
});
