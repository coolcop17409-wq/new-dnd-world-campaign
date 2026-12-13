import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryGroups,spellGroups,featureGroups,actionGroups} from '../src/renderer/sheet.ts';
import {discoveries,related} from '../src/renderer/discoveries.ts';

test('equipment precedes named containers and each physical stack occurs once',()=>{
 const inventory=[{id:'bag',name:'Satchel'},{id:'one',name:'Ink',containerId:'bag'},{id:'two',name:'Ink',container:'pack'},{id:'three',name:'Ring',equipped:true,container:'bag'}];
 const groups=inventoryGroups({inventory});
 assert.deepEqual(groups.map(g=>[g.name,g.entries.map(i=>i.id)]),[['Equipment',['three','bag']],['Pack',['two']],['Satchel',['one']]]);
});
test('spell groups sort numerically then alphabetically, without losing pact slots or unlevelled imports',()=>{
 const c={spells:[{level:2,name:'Zen'},{level:0,name:'Mark'},{level:'2',name:'Axe'},{name:'Old magic'}],resources:[{id:'spellSlots1'},{slotLevel:2,id:'pactMagic'}]};
 assert.deepEqual(spellGroups(c).map(g=>[g.level,g.entries.map(s=>s.name),g.pools.length]),[[0,['Mark'],0],[1,[],1],[2,['Axe','Zen'],1],[-1,['Old magic'],0]]);
});
test('multiclass and older sheets group by actual granting source and leave unknown origins separate',()=>{
 const c={ancestry:'Elf',background:'Sailor',backgroundId:'sea',classes:[{id:'rogue',name:'Rogue',subclassId:'thief',subclassName:'Thief'}],features:[
 {id:'a',classId:'rogue',name:'Sneak Attack'},{id:'b',subclassId:'thief',name:'Fast Hands'},{id:'c',origin:{kind:'species'},name:'Keen Senses'},
 {id:'d',name:'Ship Passage'},{id:'e',name:'Alert'},{id:'f',name:'Unknown'},{id:'g',classId:'fighter',name:'Action Surge'}]};
 const original=structuredClone(c);
 assert.deepEqual(featureGroups(c,{backgrounds:[{id:'sea',features:[{id:'d'}]}],feats:[{id:'e'}]}).map(g=>g.name),['Rogue','Rogue · Thief','Background · Sailor','Elf traits','Feats','Fighter','Other features']);
 assert.deepEqual(c,original);
});
test('only pinned spells and items join inherent actions, with no rests, route choices or unavailable inventory ghosts',()=>{
 const view={character:{features:[{name:'Cunning Action'},{name:'Thief',actionType:'passive'}],inventory:[{id:'a',name:'Staff'},{id:'b',name:'Rope'}],attacks:[{id:'x',itemId:'a',name:'Strike'}],spells:[{id:'a',name:'Shield',castingTime:'1 reaction'}]},
 actions:[{name:'Strike',command:{actionId:'attack',attackId:'x'},actionType:'Action'},{name:'Shield',command:{actionId:'cast',spellId:'a'}},
 {name:'One qualifying overnight',command:{actionId:'overnight-rest'},actionType:'Rest'},{name:'Travel',command:{actionId:'travel'}},{name:'Arcane recovery',actionType:'short rest',featureId:'a'}]};
 const entries=()=>actionGroups(view).flatMap(g=>g.entries);
 const before=structuredClone(view),names=entries().map(e=>e.name);
 assert.ok(names.includes('Dash')&&names.includes('Cunning Action')&&names.includes('Unarmed strike'));
 assert.deepEqual(names.filter(n=>/Strike|Shield|Travel|Rope|overnight|recovery|Thief/.test(n)),[]);
 assert.deepEqual(view,before);
 view.preferences={actionList:{items:['a','b']}};
 assert.deepEqual(entries().filter(e=>e.from).map(e=>e.name),['Strike','Rope']);
 view.preferences.actionList.spells=['a'];
 assert.equal(entries().find(e=>e.name==='Shield').bucket,'Reactions');
 view.character.inventory=[];view.character.spells=[];
 assert.deepEqual(entries().map(e=>e.name),names);
});
test('player-visible discoveries preserve attribution and uncertainty, excluding DM-only data',()=>{
 const view={known:{actors:[{name:'Ana',id:'speaker'}],facts:[{text:'A rumor from Port Azul.',speakerId:'speaker',certainty:'rumor'}]},domains:{knownFacts:[{statement:'The Missing Sail was offered.'}],sourceRecords:[{text:'secret'}]},world:{actors:[{name:'hidden'}]}};
 const facts=discoveries(view);
 assert.equal(facts.length,2);assert.equal(facts[0].speaker,'Ana');assert.equal(facts[0].certainty,'rumor');
 assert.ok(related(facts[0],{id:'speaker'}));assert.ok(related(facts[0],{name:'Port Azul'}));
 assert.ok(related(facts[1],{title:'The Missing Sail'}));assert.equal(related(facts[0],{name:'Rum'}),false);
 assert.doesNotMatch(JSON.stringify(facts),/secret|hidden/);
});
