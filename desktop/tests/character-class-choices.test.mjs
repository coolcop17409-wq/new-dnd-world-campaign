import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classChoiceRequirements,restrictedCasterSpellIssues} from '../src/character-class-choices.mjs';

const main=JSON.parse(readFileSync(new URL('../content/character-options.json',import.meta.url)));
const fragment=JSON.parse(readFileSync(new URL('../scripts/character-class-choices.fragment.json',import.meta.url)));
const options=new Map(main.optionalFeatures.filter(row=>!fragment.replaceOptionalFeatureIds.includes(row.id)).map(row=>[row.id,row]));
for(const row of fragment.optionalFeatures)options.set(row.id,row);
const catalog={...main,optionalFeatures:[...options.values()],classChoices:fragment.classChoices};
const cls=(id,level,subclassId)=>({...catalog.classes.find(c=>c.id===id),level,subclass:catalog.subclasses.find(s=>s.id===subclassId)});
const preview=(classes,choices={},extra={})=>classChoiceRequirements({classes,choices,catalog,...extra});
const group=(result,id)=>result.groups.find(g=>g.id===id);
const offers=(result,id,option)=>group(result,id)?.options.some(o=>o.id===option);

test('2014 progression counts follow class levels and subclass decisions',()=>{
 const result=preview([cls('fighter',10,'fighter-battle-master-phb'),cls('warlock',3,'warlock-the-fiend-phb')]);
 assert.equal(group(result,'class:fighter:fighting-style').count,1);
 assert.equal(group(result,'subclass:fighter-battle-master-phb:maneuvers').count,7);
 assert.equal(group(result,'class:warlock:eldritch-invocations').count,2);
 assert.equal(group(result,'class:warlock:pact-boon').count,1);
 assert.equal(group(preview([cls('sorcerer',17)]),'class:sorcerer:metamagic').count,4);
 assert.equal(group(preview([cls('artificer',18)]),'class:artificer:infusions').count,12);
 assert.equal(group(preview([cls('fighter',18,'fighter-arcane-archer-xge')]),'subclass:fighter-arcane-archer-xge:arcane-shots').count,6);
});

test('invocations require actual warlock level, pact and known spell',()=>{
 const id='class:warlock:eldritch-invocations';
 const picks={'class:warlock:pact-boon':['pact-of-the-blade-phb'],[id]:['agonizing-blast-phb','thirsting-blade-phb','eldritch-smite-xge']};
 const good=preview([cls('warlock',5)],picks,{spells:{warlock:{cantrips:['eldritch-blast-phb']}}});
 assert.equal(good.issues.length,0);
 assert.ok(offers(good,id,'thirsting-blade-phb'));
 const wrong=preview([cls('warlock',3),cls('fighter',10)],picks,{spells:{fake:{cantrips:['eldritch-blast-phb']}}});
 assert.ok(!offers(wrong,id,'agonizing-blast-phb'));
 assert.ok(!offers(wrong,id,'thirsting-blade-phb'));
 assert.ok(wrong.issues.some(i=>i.code==='PREREQUISITE'));
 const chain=preview([cls('warlock',5)],{'class:warlock:pact-boon':['pact-of-the-chain-phb']});
 assert.ok(offers(chain,id,'gift-of-the-ever-living-ones-xge'));
 assert.ok(!offers(chain,id,'thirsting-blade-phb'));
});

test('hex invocations accept the Hexblade curse without falsely requiring Hex',()=>{
 const r=preview([cls('warlock',7,'warlock-the-hexblade-xge')]);
 assert.ok(offers(r,'class:warlock:eldritch-invocations','maddening-hex-xge'));
 assert.ok(offers(r,'class:warlock:eldritch-invocations','relentless-hex-xge'));
});

test('Champion, multiclass and feat grants cannot duplicate a fighting style',()=>{
 const r=preview([cls('fighter',10,'fighter-champion-phb')],{'class:fighter:fighting-style':['defense-phb'],'subclass:fighter-champion-phb:fighting-style':['defense-phb']});
 assert.ok(r.issues.some(i=>i.code==='DUPLICATE_FEATURE'));
 const unique=preview([cls('fighter',10,'fighter-champion-phb')],{'class:fighter:fighting-style':['defense-phb'],'subclass:fighter-champion-phb:fighting-style':['archery-phb']});
 assert.equal(unique.issues.length,0);
});

test('infusion formula choices retain application requirements and never create equipment',()=>{
 const id='class:artificer:infusions',base=preview([cls('artificer',2)]);
 assert.ok(offers(base,id,'enhanced-defense-tce'));
 assert.ok(!offers(base,id,'arcane-propulsion-armor-tce'));
 const low=catalog.optionalFeatures.find(o=>o.replicatedItem?.name==='Bag Of Holding');
 const high=catalog.optionalFeatures.find(o=>o.replicatedItem?.name==='Winged Boots');
 assert.ok(low&&high);
 assert.ok(offers(base,id,low.id));assert.ok(!offers(base,id,high.id));
 const r=preview([cls('artificer',2)],{[id]:['enhanced-defense-tce','enhanced-weapon-tce','homunculus-servant-tce',low.id]});
 assert.equal(r.issues.length,0);
 assert.ok(r.selected.find(x=>x.id==='homunculus-servant-tce').applicationRequirements[0].includes('100 gp'));
 assert.equal(r.equipment,undefined);assert.ok(r.selected.every(o=>o.referenceOnly));
 assert.ok(!catalog.optionalFeatures.some(o=>o.id==='replicate-magic-item-tce'));
});

test('Four Elements requires starting Attunement but allows replacement from level six',()=>{
 const id='subclass:monk-way-of-the-four-elements-phb:elemental-disciplines';
 const start=preview([cls('monk',3,'monk-way-of-the-four-elements-phb')],{[id]:['water-whip-phb','unbroken-air-phb']});
 assert.ok(start.issues.some(i=>i.code==='REQUIRED_CHOICE'));
 assert.ok(!offers(start,id,'ride-the-wind-phb'));
 const later=preview([cls('monk',6,'monk-way-of-the-four-elements-phb')],{[id]:['water-whip-phb','unbroken-air-phb','clench-of-the-north-wind-phb']});
 assert.equal(later.issues.length,0);
});

test('Pact Tome and Ancient Secrets require separate explicit spell decisions',()=>{
 const pact='class:warlock:pact-boon',inv='class:warlock:eldritch-invocations';
 const tome=`${pact}:pact-of-the-tome-phb:spells`,ritual=`${inv}:book-of-ancient-secrets-phb:spells`;
 const picks={[pact]:['pact-of-the-tome-phb'],[inv]:['book-of-ancient-secrets-phb','armor-of-shadows-phb'],[tome]:['light-phb','guidance-phb','shillelagh-phb'],[ritual]:['find-familiar-phb','detect-magic-phb']};
 const r=preview([cls('warlock',3)],picks);
 assert.equal(r.issues.length,0);assert.equal(r.selectedSpells.filter(s=>[tome,ritual].includes(s.grantId)).length,5);
 assert.equal(r.selectedSpells.filter(s=>s.ritualOnly).length,2);
 assert.ok(r.selectedSpells.every(s=>s.castingAbility==='cha'));
 assert.equal(group(r,tome).count,3);assert.equal(group(r,ritual).count,2);
 assert.ok(r.usedGroupIds.includes(tome));
});

test('fixed feature spells retain ritual and Ki conditions without granting slots',()=>{
 const chain=catalog.optionalFeatures.find(o=>o.id==='pact-of-the-chain-phb');
 const wind=catalog.optionalFeatures.find(o=>o.id==='ride-the-wind-phb');
 const local={...catalog,optionalFeatures:catalog.optionalFeatures.map(o=>o.id===chain.id?{...o,additionalSpells:[{ability:'cha',innate:{_:{ritual:['find familiar']}}}]}:o.id===wind.id?{...o,additionalSpells:[{ability:'wis',resourceName:'Ki',innate:{_:{resource:{4:['fly']}}}}]}:o)};
 const r=classChoiceRequirements({classes:[cls('warlock',3),cls('monk',11,'monk-way-of-the-four-elements-phb')],catalog:local,choices:{'class:warlock:pact-boon':[chain.id],'subclass:monk-way-of-the-four-elements-phb:elemental-disciplines':[wind.id]}});
 const familiar=r.selectedSpells.find(s=>s.name==='Find Familiar'),fly=r.selectedSpells.find(s=>s.name==='Fly');
 assert.equal(familiar.ritualAllowed,true);assert.equal(familiar.ritualOnly,false);
 assert.deepEqual(fly.featureResource,{name:'Ki',cost:4});assert.equal(fly.atWill,false);assert.equal(fly.featureUses,undefined);
});

test('Superior Technique and the feat equivalents preserve additional decisions',()=>{
 const style='class:fighter:fighting-style',sub=`${style}:superior-technique-tce:maneuver`;
 const r=preview([cls('fighter',1)],{[style]:['superior-technique-tce'],[sub]:['trip-attack-phb']});
 assert.equal(r.issues.length,0);assert.ok(r.selected.some(o=>o.id==='trip-attack-phb'));
 const adept=catalog.feats.find(f=>f.name==='Eldritch Adept');
 const f=preview([cls('wizard',5)],{},{feats:[adept],spells:{wizard:{cantrips:['eldritch-blast-phb']}}});
 assert.ok(!offers(f,`feat:${adept.id}:options`,'agonizing-blast-phb'));
 assert.ok(offers(f,`feat:${adept.id}:options`,'armor-of-shadows-phb'));
});

test('manual subclass decision groups include every applicable tier',()=>{
 const hunter=preview([cls('ranger',15,'ranger-hunter-phb')]);
 assert.equal(hunter.groups.filter(g=>g.id.startsWith('subclass:ranger-hunter-phb:')).length,4);
 const totem=preview([cls('barbarian',14,'barbarian-path-of-the-totem-warrior-phb')]);
 const totemChoices=totem.groups.filter(g=>g.id.startsWith('subclass:barbarian-path-of-the-totem-warrior-phb:'));
 assert.equal(totemChoices.length,3);assert.ok(totemChoices.every(g=>g.options.length===5));
 const draconic=preview([cls('sorcerer',1,'sorcerer-draconic-bloodline-phb')]);
 assert.equal(group(draconic,'subclass:sorcerer-draconic-bloodline-phb:draconic-ancestor').options.length,10);
});

test('unknown option prerequisites and off-pool forged selections fail closed',()=>{
 const fake={id:'fake',name:'Fake',featureTypes:['EI'],unresolvedPrerequisites:true};
 const r=classChoiceRequirements({classes:[cls('warlock',2)],catalog:{...catalog,optionalFeatures:[...catalog.optionalFeatures,fake]},choices:{'class:warlock:eldritch-invocations':['fake','defense-phb']}});
 assert.ok(r.issues.some(i=>i.code==='PREREQUISITE'));
 assert.ok(r.issues.some(i=>i.code==='INVALID_CHOICE'));
 assert.equal(r.selected.length,0);
});

test('Eldritch Knight school limits retain the 3rd-level exception and later exceptions',()=>{
 const check=(level,known)=>restrictedCasterSpellIssues({classId:'fighter',subclassId:'fighter-eldritch-knight-phb',level,known,catalog});
 assert.equal(check(3,['shield-phb','magic-missile-phb','find-familiar-phb']).length,0);
 assert.ok(check(3,['shield-phb','sleep-phb','find-familiar-phb']).some(i=>i.code==='SPELL_SCHOOL'));
 assert.equal(check(8,['shield-phb','sleep-phb','find-familiar-phb']).length,0);
 assert.ok(check(13,['sleep-phb','find-familiar-phb','misty-step-phb']).length);
 assert.equal(check(14,['sleep-phb','find-familiar-phb','misty-step-phb']).length,0);
 assert.equal(check(20,['sleep-phb','find-familiar-phb','misty-step-phb','fly-phb']).length,0);
});

test('Arcane Trickster counts other cantrips separately from fixed Mage Hand',()=>{
 const check=(cantrips,known)=>restrictedCasterSpellIssues({classId:'rogue',subclassId:'rogue-arcane-trickster-phb',level:3,cantrips,known,catalog});
 assert.equal(check(['minor-illusion-phb','fire-bolt-phb'],['sleep-phb','disguise-self-phb','shield-phb']).length,0);
 assert.ok(check(['mage-hand-phb','fire-bolt-phb'],['sleep-phb','shield-phb','magic-missile-phb']).some(i=>i.code==='FIXED_CANTRIP'));
 assert.ok(check([],['sleep-phb','shield-phb','magic-missile-phb']).some(i=>i.code==='SPELL_SCHOOL'));
});

test('Ranger base choices grow at the correct levels and replacement choices are exclusive',()=>{
 const base={'class:ranger:favored-enemy-feature':['favored-enemy-phb'],'class:ranger:exploration-feature':['natural-explorer-phb'],'class:ranger:awareness-feature':['primeval-awareness-phb'],'class:ranger:concealment-feature':['hide-in-plain-sight-phb']};
 const r=preview([cls('ranger',14,'ranger-hunter-phb')],base);
 assert.equal(group(r,'class:ranger:favored-terrain').count,3);
 assert.deepEqual(r.groups.filter(g=>/^class:ranger:favored-enemy-\d+$/.test(g.id)).map(g=>g.id),['class:ranger:favored-enemy-1','class:ranger:favored-enemy-6','class:ranger:favored-enemy-14']);
 assert.ok(r.excludedFeatures.some(f=>f.featureId==='deft-explorer-tce'));
 assert.ok(r.excludedFeatures.some(f=>f.featureId==='favored-foe-tce'));
 const alternate={...base,'class:ranger:favored-enemy-feature':['favored-foe-tce'],'class:ranger:exploration-feature':['deft-explorer-tce'],'class:ranger:awareness-feature':['primal-awareness-tce'],'class:ranger:concealment-feature':['natures-veil-tce'],'class:ranger:canny-expertise':['survival'],'class:ranger:canny-languages':['Elvish','Giant']};
 const a=preview([cls('ranger',14,'ranger-hunter-phb')],alternate,{skills:['survival','stealth'],languages:['Common']});
 assert.ok(!group(a,'class:ranger:favored-terrain'));assert.ok(!group(a,'class:ranger:favored-enemy-1'));
 assert.deepEqual(a.grantedExpertise,['survival']);assert.deepEqual(a.grantedLanguages,['Elvish','Giant']);
 assert.ok(a.excludedFeatures.some(f=>f.featureId==='natural-explorer-phb'));
 assert.ok(a.excludedFeatures.some(f=>f.featureId==='favored-enemy-phb'));
 assert.equal(a.resources.find(r=>r.id==='rangerFavoredFoe').max,5);
 assert.equal(a.selectedSpells.filter(s=>s.grantingFeatureId==='primal-awareness-tce').length,4);
});

test('Beast Master selects a definition only, including optional primal forms',()=>{
 const base={'class:ranger:favored-enemy-feature':['favored-foe-tce'],'class:ranger:exploration-feature':['deft-explorer-tce'],'class:ranger:awareness-feature':['primal-awareness-tce'],'subclass:ranger-beast-master-phb:companion-feature':['primal-companion-tce'],'class:ranger:companion-definition':['companion-beast-of-the-sky-tce']};
 const r=preview([cls('ranger',3,'ranger-beast-master-phb')],base);
 assert.equal(r.companionDefinitions[0].status,'selected-definition');assert.equal(r.companionDefinitions[0].form,'sky');
 assert.equal(r.companionDefinitions[0].actor,undefined);
 assert.ok(r.excludedFeatures.some(f=>f.featureId==='rangers-companion-phb'));
 const b=preview([cls('ranger',3,'ranger-beast-master-phb')],{...base,'subclass:ranger-beast-master-phb:companion-feature':['rangers-companion-phb'],'class:ranger:companion-definition':['companion-wolf-mm']});
 assert.ok(b.companionDefinitions.some(c=>c.name==='Wolf'));
 const pool=group(b,'class:ranger:companion-definition').options;
 assert.ok(pool.length>50);assert.ok(!pool.some(o=>o.name==='Brown Bear'));
});

test('optional additions default off and Blessed Strikes replaces the domain damage feature',()=>{
 const r=preview([cls('barbarian',10)]);
 assert.ok(r.excludedFeatures.some(f=>f.featureId==='primal-knowledge-tce'));
 const selected=preview([cls('barbarian',10)],{'class:barbarian:optional:primal-knowledge-tce':['primal-knowledge-tce'],'class:barbarian:primal-knowledge-skills':['nature','survival']},{skills:['athletics','perception']});
 assert.deepEqual(selected.grantedSkills,['nature','survival']);
 const cleric=preview([cls('cleric',8,'cleric-life-domain-phb')],{'class:cleric:optional:blessed-strikes-tce':['blessed-strikes-tce']});
 assert.ok(cleric.excludedFeatures.some(f=>f.featureId.startsWith('divine-strike')));
});

test('source spell-set identities are asked once and reference resources preserve distinct restrictions',()=>{
 for(const [classId,id]of [['druid','druid-circle-of-the-land-phb'],['warlock','warlock-the-genie-tce'],['sorcerer','sorcerer-divine-soul-xge']]){
  const r=preview([cls(classId,3,id)]);assert.ok(!r.groups.some(g=>g.id.startsWith(`subclass:${id}:`)));
 }
 const r=preview([cls('fighter',18,'fighter-battle-master-phb')],{}, {feats:catalog.feats.filter(f=>['Martial Adept','Metamagic Adept'].includes(f.name))});
 assert.equal(r.resources.find(r=>r.id==='battleMasterSuperiorityDice').max,6);
 assert.equal(r.resources.find(r=>r.id==='battleMasterSuperiorityDice').dieSize,12);
 assert.equal(r.resources.find(r=>r.id==='martialAdeptSuperiorityDie').dieSize,6);
 assert.equal(r.resources.find(r=>r.id==='metamagicAdeptPoints').restriction,'Metamagic only');
});

test('actual Warlock invocation prerequisites recognize Tome, feat and species spell grants',()=>{
 const pact='class:warlock:pact-boon',inv='class:warlock:eldritch-invocations',tome=`${pact}:pact-of-the-tome-phb:spells`;
 const r=preview([cls('warlock',3)],{[pact]:['pact-of-the-tome-phb'],[inv]:['agonizing-blast-phb','armor-of-shadows-phb'],[tome]:['eldritch-blast-phb','guidance-phb','light-phb']},{spells:{warlock:{cantrips:['mage-hand-phb','minor-illusion-phb']}}});
 assert.equal(r.issues.length,0);assert.ok(offers(r,inv,'agonizing-blast-phb'));
 const spellSniper=catalog.feats.find(f=>f.name==='Spell Sniper');
 const granted=preview([cls('warlock',2)],{[`feat.${spellSniper.id}.spells.0.known.1.0`]:['eldritch-blast-phb']},{feats:[spellSniper]});
 assert.ok(offers(granted,inv,'agonizing-blast-phb'));
 const hexblood=catalog.species.find(s=>s.baseName==='Hexblood');
 const hex=preview([cls('warlock',5)],{},{species:hexblood});assert.ok(offers(hex,inv,'maddening-hex-xge'));
 const eldritchAdept=catalog.feats.find(f=>f.name==='Eldritch Adept');
 const nonWarlock=preview([cls('wizard',5)],{[`feat.${spellSniper.id}.spells.0.known.1.0`]:['eldritch-blast-phb']},{feats:[spellSniper,eldritchAdept]});
 assert.ok(!offers(nonWarlock,`feat:${eldritchAdept.id}:options`,'agonizing-blast-phb'));
});

test('Aberrant Mind replacements preserve spell level, class lists and schools',()=>{
 const id='sorcerer-aberrant-mind-tce',key=`subclass:${id}:replace:arms-of-hadar-phb`;
 const base=preview([cls('sorcerer',2,id)]);
 assert.ok(offers(base,key,'hex-phb'));assert.ok(!offers(base,key,'shield-phb'));assert.ok(!offers(base,key,'hold-person-phb'));
 const r=preview([cls('sorcerer',2,id)],{[key]:['hex-phb']});
 assert.deepEqual(r.extraSpellsToReplace.map(r=>[r.originalSpellId,r.replacementSpellId]),[['arms-of-hadar-phb','hex-phb']]);
 assert.ok(!r.issues.some(i=>i.code==='SPELL_REPLACEMENT_COUNT'));
 const invalid=preview([cls('sorcerer',2,id)],{[key]:['hex-phb'],[`subclass:${id}:replace:dissonant-whispers-phb`]:['charm-person-phb']});
 assert.ok(invalid.issues.some(i=>i.code==='SPELL_REPLACEMENT_COUNT'));
 assert.ok(!group(preview([cls('sorcerer',1,id)]),key));
});

test('Clockwork replacements allow one change per gained level and cannot duplicate remaining bonus spells',()=>{
 const id='sorcerer-clockwork-soul-tce',key=`subclass:${id}:replace:alarm-phb`;
 const r=preview([cls('sorcerer',3,id)],{[key]:['shield-phb'],[`subclass:${id}:replace:aid-phb`]:['levitate-phb']});
 assert.ok(!r.issues.some(i=>['SPELL_REPLACEMENT_COUNT','INVALID_CHOICE','DUPLICATE_SPELL'].includes(i.code)));
 assert.ok(!offers(r,key,'hex-phb'));assert.ok(offers(r,key,'absorb-elements-xge'));
 const tooMany=preview([cls('sorcerer',3,id)],{[key]:['shield-phb'],[`subclass:${id}:replace:aid-phb`]:['levitate-phb'],[`subclass:${id}:replace:lesser-restoration-phb`]:['enlarge-reduce-phb']});
 assert.ok(tooMany.issues.some(i=>i.code==='SPELL_REPLACEMENT_COUNT'));
 const duplicate=preview([cls('sorcerer',2,id)],{[key]:['protection-from-evil-and-good-phb']});
 assert.ok(duplicate.issues.some(i=>i.code==='DUPLICATE_SPELL'));
});
