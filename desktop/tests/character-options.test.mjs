import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const bytes=readFileSync(new URL('../content/character-options.json',import.meta.url));
const catalog=JSON.parse(bytes);
const manifest=JSON.parse(readFileSync(new URL('../content/character-options.manifest.json',import.meta.url)));
const rules=JSON.parse(readFileSync(new URL('../content/rules.json',import.meta.url)));
const option=(collection,id)=>catalog[collection].find(row=>row.id===id);
const species=id=>option('species',id);

test('creator package has an exact independent integrity pin',()=>{
 assert.equal(manifest.schemaVersion,1);
 assert.equal(manifest.edition,'2014');
 assert.equal(manifest.bytes,bytes.length);
 assert.equal(manifest.sha256,createHash('sha256').update(bytes).digest('hex'));
 assert.equal(manifest.id,catalog.id);
 assert.equal(manifest.version,catalog.version);
 assert.ok(bytes.length<8*1024*1024);
});

test('all thirteen classic classes and supplement option families are represented',()=>{
 assert.deepEqual(catalog.classes.map(c=>c.id).sort(),['artificer','barbarian','bard','cleric','druid','fighter','monk','paladin','ranger','rogue','sorcerer','warlock','wizard']);
 for(const id of ['artificer-armorer-tce','fighter-echo-knight-egw','cleric-twilight-domain-tce','wizard-order-of-scribes-tce'])assert.ok(option('subclasses',id),id);
 for(const source of ['PHB','SCAG','XGE','TCE','FTD','MPMM','ERLW','GGR','EGW','MOT','VRGR','AAG','SCC','DSotDQ','BGG','BMT','SatO'])assert.ok(catalog.sources.some(s=>s.id===source),source);
 assert.ok(catalog.subclasses.length>=120);
 assert.ok(catalog.spells.length>=500);
 assert.ok(catalog.backgrounds.length>=100);
 assert.ok(catalog.feats.length>=100);
 const foe=option('classes','ranger').features.find(f=>f.name==='Favored Foe');assert.ok(foe.optional&&foe.isClassFeatureVariant);assert.equal(foe.page,56);
 const primal=option('subclasses','ranger-beast-master-phb').features.find(f=>f.name==='Primal Companion');assert.ok(primal.optional&&primal.isClassFeatureVariant);
});

test('flight and changeling exclusions include inherited and later flight',()=>{
 assert.ok(catalog.species.every(s=>s.eligible&&!s.flightGranted&&!s.changeling&&!s.npcOnly));
 for(const pattern of ['Aarakocra','Fairy','Owlin','Siren','Changeling','Gem','Protector','Radiant Soul','Winged'])assert.ok(catalog.policy.excluded.some(s=>s.name.includes(pattern)),pattern);
 for(const id of ['tiefling-phb','aasimar-fallen-vgm','aasimar-scourge-vgm','aasimar-necrotic-shroud-mpmm','aasimar-radiant-consumption-mpmm'])assert.ok(species(id),id);
 for(const name of ['Dhampir','Hexblood','Reborn']){
  const row=catalog.species.find(s=>s.baseName===name);assert.ok(row);assert.equal(row.retainedFlightForbidden,true);
 }
 assert.ok(catalog.policy.excluded.some(s=>s.name==='Skeleton'&&s.npcOnly));
 assert.ok(species('aasimar-dmg'));
});

test('printed base and subrace bonuses merge without combining alternative sets',()=>{
 assert.deepEqual(species('dwarf-hill-phb').abilityBonuses,[{con:2,wis:1}]);
 assert.deepEqual(species('elf-high-phb').abilityBonuses,[{dex:2,int:1}]);
 assert.deepEqual(species('human-phb').abilityBonuses,[{str:1,dex:1,con:1,int:1,wis:1,cha:1}]);
 assert.equal(species('human-variant-phb').grantedFeatCount,1);
 for(const prefix of ['human','half-orc']){
  const marked=species(`${prefix}-variant-mark-of-finding-erlw`);
  assert.deepEqual(marked.abilityBonuses,[{wis:2,con:1}]);assert.equal(marked.grantedFeatCount,undefined);assert.deepEqual(marked.skills,[]);
 }
 for(const row of catalog.species)assert.equal(row.abilityBonusesMode,'alternatives');
 assert.equal(species('half-elf-variant-mark-of-detection-erlw').skillChoices.length,0);
});

test('replacement legacies do not retain standard Tiefling spells or features',()=>{
 const row=species('tiefling-baalzebul-mtf');
 assert.equal(row.additionalSpells.length,1);
 assert.ok(JSON.stringify(row.additionalSpells).includes('ray of sickness'));
 assert.ok(!JSON.stringify(row.additionalSpells).includes('hellish rebuke'));
 assert.ok(!row.traits.some(t=>t.name==='Infernal Legacy'));
 assert.ok(row.traits.some(t=>t.name==='Legacy of Maladomini'));
});

test('modern origins, minority languages and variable size retain factual grants',()=>{
 for(const row of catalog.species.filter(s=>s.source==='MPMM')){
  assert.ok(row.languages.includes('Common'),row.id);assert.equal(row.languageChoices,1,row.id);
 }
 assert.ok(catalog.species.every(s=>!s.languages.includes('Other')));
 assert.ok(species('kalashtar-erlw').languages.includes('Quori'));
 assert.deepEqual(species('verdan-ai').sizeByLevel,{'1':'S','5':'M'});
 assert.equal(species('human-ixalan-psx').languageChoices,1);
 assert.equal(species('merfolk-ixalan-blue-psx').languageChoices,1);
});

test('background and feat grants retain choices instead of granting every alternative',()=>{
 const custom=option('backgrounds','custom-background-phb');
 assert.equal(custom.customProficiencyCount,2);assert.equal(custom.languageChoices,0);assert.equal(custom.toolAndLanguageChoices.count,2);
 const houses=catalog.backgrounds.filter(b=>b.name.startsWith('House Agent — '));assert.equal(houses.length,13);
 assert.equal(option('backgrounds','house-agent-cannith-erlw').toolProficiencies.length,2);
 assert.equal(option('backgrounds','rewarded-bmt').featRulesMode,'alternatives');
 assert.equal(option('backgrounds','rewarded-bmt').featRules.length,3);
 assert.deepEqual(option('feats','moderately-armored-phb').armorProficiencies,['medium','shield']);
 assert.equal(option('feats','weapon-master-phb').weaponChoices[0].count,4);
 assert.ok(!option('feats','weapon-master-phb').weaponChoices[0].from.some(n=>n.includes('laser')));
 const hobgoblin=species('hobgoblin-vgm').weaponChoices[0];assert.equal(hobgoblin.count,2);assert.ok(hobgoblin.from.includes('longsword'));assert.ok(!hobgoblin.from.includes('dagger'));
});

test('starting equipment has mundane packs, tools, focuses and explicit price absence',()=>{
 for(const name of ["Burglar's Pack","Explorer's Pack","Thieves' Tools",'Spellbook','Component Pouch','Amulet','Crossbow Bolt','Arrow','Leather Armor'])assert.ok(catalog.equipment.some(i=>i.name===name),name);
 assert.ok(catalog.equipment.some(i=>i.selectableGroup));
 assert.ok(catalog.equipment.some(i=>i.costCp===null));
 assert.ok(catalog.equipment.filter(i=>/laser|antimatter/i.test(i.name)).every(i=>i.campaignRestricted));
});

test('current world spell exclusions apply across all source records',()=>{
 assert.deepEqual([...catalog.policy.bannedSpellIds].sort(),[...rules.bannedSpells].sort());
 for(const name of rules.bannedSpells){
  const rows=catalog.spells.filter(s=>s.runtimeId===name);assert.ok(rows.length,name);assert.ok(rows.every(s=>s.eligible===false&&s.exclusionReason));
 }
 assert.ok(catalog.spells.find(s=>s.runtimeId==='fly').eligible);
 assert.ok(option('optionalFeatures','armor-of-shadows-phb').additionalSpells);
 assert.ok(catalog.classChoices.length>=12);
});

test('source references and mechanical facts ship without sourcebook entry trees',()=>{
 const sources=new Set(catalog.sources.map(s=>s.id));
 for(const key of ['classes','subclasses','species','backgrounds','feats','spells','equipment','optionalFeatures']){
  assert.equal(new Set(catalog[key].map(x=>x.id)).size,catalog[key].length,key);
  for(const row of catalog[key]){assert.ok(sources.has(row.source),row.id);assert.equal(row.edition,'2014');assert.ok(!/^UA|^XPHB$|^XDMG$|^EFA$/.test(row.source),row.id);}
 }
 const walk=value=>{
  if(Array.isArray(value))return value.forEach(walk);
  if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){assert.ok(!['entries','entry','fluff','_copy','_mod'].includes(key),key);walk(item);}
 };
 walk(catalog);
 assert.deepEqual(catalog.coverage.warnings,[]);
});
