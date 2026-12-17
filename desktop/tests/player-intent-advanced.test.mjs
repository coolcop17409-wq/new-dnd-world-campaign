import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretAdvancedPlayerIntent, getAttemptScope } from '../src/player-intent-advanced.mjs';
import { interpretPlayerIntent, getIntentClarification, resolveIntentClarification } from '../src/player-intent.mjs';

function fixture(){
 const room='desktop.glasshouse.lens-chamber';
 const state={character:{id:'hero',name:'V',homebrew:{martialEnrolled:true},skills:[{id:'arcana',name:'Arcana',modifier:1,proficient:false},{id:'survival',name:'Survival',modifier:5,proficient:true}],inventory:[{id:'diamond',name:'Diamond',quantity:2},{id:'potion',name:'Potion of Healing',quantity:1}],resources:[{id:'martialPoints',name:'Martial Points',current:5}]},party:[{id:'fenar',name:'Fenar',locationId:room},{id:'cirren',name:'Cirren',locationId:room},{id:'nessa',name:'Nessa Reed',aliases:['Nessa'],locationId:room,resources:[{id:'spellSlots3',name:'Level 3 spell slot',current:1}]}],known:{actors:[{id:'tammel',name:'Tammel Vane',aliases:['Tammel']}],quests:[{id:'lens',title:'Missing Lens',status:'accepted',rewards:[{id:'payment',name:'Guild rescue payment',amountCp:2500,available:true,status:'earned'}]}]},scene:{id:room,markers:[{id:'hero'},{id:'tammel'}]},world:{actors:[{id:'tammel',name:'Tammel Vane',locationId:room},{id:'hidden',name:'Secret helper',locationId:room}],relationships:{tammel:{mechanismHelp:true}},revivalOpportunities:[]},rules:{homebrew:{martialPoints:true,revival:true}}};
 const content={adventure:{id:'glass-below-the-water',mechanism:{id:'glass-pressure-engine',locationId:room},quests:[{id:'lens',rewards:[{id:'payment',amountCp:2500}]}]}};
 return {state,content};
}
function parse(input,change){const f=fixture();change?.(f.state,f.content);return interpretAdvancedPlayerIntent(input,f.state,f.content);}
const noAction=result=>result===null||result.kind==='chat';
function source(state,status){state.sourceImport={};state.scene.id='silareth-final-approach';state.liveState={scene:{id:state.scene.id,phase:'precombat'}};state.party=state.party.filter(a=>['fenar','cirren'].includes(a.id));state.scene.markers=[state.character,...state.party].map(a=>({id:a.id}));if(status)state.world.sourceRoutes={'silareth-lower-track-bypass':{id:'silareth-lower-track-bypass',from:state.scene.id,status,travelMinutes:75}};}
function revival(state,costs=[{actorId:'hero',itemId:'diamond',count:1}]){state.world.revivalOpportunities=[{id:'revive-v',targetId:'hero',providerId:'nessa',method:'Revivify',eligible:true,interactionsResolved:true,locationId:state.scene.id,costs}];}

test('explicit current mechanism controls bind one operation only',()=>{
 for(const [text,step]of [['I cover the left shutter.','cover-left'],['Cover the right shutter.','cover-right'],['I turn the vent wheel.','vent'],['I vent the pressure.','vent'],['I lift the pressurized prism.','lift-active']])assert.deepEqual(parse(text),{kind:'action',actionId:'mechanism',options:{step}});
 assert.deepEqual(parse('I lift the inactive prism with Tammel.'),{kind:'action',actionId:'mechanism',options:{step:'lift',helperIds:['tammel']}});
});
test('mechanism binding never chooses a helper, invents consent or operates remotely',()=>{
 for(const text of ['I cover both shutters.','I turn the vent wheel twice.','I lift the prism.','I lift the inactive prism.','I lift the inactive prism with Secret helper.','I lift the inactive prism with Tammel and Nessa.'])assert.ok(noAction(parse(text)),text);
 assert.ok(noAction(parse('I lift the inactive prism with Tammel.',s=>s.world.relationships.tammel.mechanismHelp=false)));
 assert.ok(noAction(parse('I cover the left shutter.',s=>s.scene.id='elsewhere')));
 assert.ok(noAction(parse('I lift the inactive prism with Tammel.',s=>{s.scene.markers=[];s.world.actors[0].locationId='elsewhere';})));
});
test('ordinary checks name an initialized skill but supply no DC or roll',()=>{
 assert.deepEqual(parse('I make an Arcana check.'),{kind:'action',actionId:'check',skillId:'arcana'});
 assert.deepEqual(parse('Roll my Survival skill check.'),{kind:'action',actionId:'check',skillId:'survival'});
 for(const text of ['I investigate the engine.','I make a Stealth check.','I make an Arcana check at DC 1.','I make an Arcana check with advantage.'])assert.ok(noAction(parse(text)),text);
});
test('Figure It Out requires exact supported exploit, nonproficiency, enrollment and explicit available spend',()=>{
 assert.deepEqual(parse('I use Figure It Out on Arcana, spending 2 Martial Points.'),{kind:'action',actionId:'martial-exploit',skillId:'arcana',options:{exploitId:'figure-it-out',points:2}});
 assert.equal(parse('I perform Figure It Out for Arcana check using two MP.').options.points,2);
 for(const text of ['I use Figure It Out.','I use Figure It Out on Arcana.','I use Figure It Out on Survival, spending 2 Martial Points.','I use Figure It Out on Arcana, spending 0 MP.','I use Figure It Out on Arcana, spending 6 MP.','I use Figure It Out on Arcana, spending eleven MP.','I use an exploit on Arcana, spending 2 MP.'])assert.ok(noAction(parse(text)),text);
 for(const change of [s=>s.character.homebrew.martialEnrolled=false,s=>s.rules.homebrew.martialPoints=false,s=>s.character.skills[0].proficient=undefined])assert.ok(noAction(parse('I use Figure It Out on Arcana, spending 2 MP.',change)));
});
test('reward claims identify exactly one disclosed earned reward and matching source amount',()=>{
 const expected={kind:'action',actionId:'claim-reward',options:{questId:'lens',rewardId:'payment'}};
 assert.deepEqual(parse('I claim Guild rescue payment.'),expected);
 assert.deepEqual(parse('I collect the reward for Missing Lens.'),expected);
 assert.deepEqual(parse('I claim Guild rescue payment for Missing Lens.'),expected);
 for(const change of [s=>s.known.quests[0].rewards[0].available=false,s=>s.known.quests[0].rewards[0].status='paid',s=>s.known.quests[0].claimedRewards=[{id:'payment'}],(_s,c)=>c.adventure.quests[0].rewards[0].amountCp=3000,s=>s.known.quests=[]])assert.ok(noAction(parse('I claim Guild rescue payment.',change)));
 assert.ok(noAction(parse('I claim the reward.')));
 assert.ok(noAction(parse('I collect the reward for Missing Lens.',s=>s.known.quests[0].rewards.push({id:'second',name:'Second payment',status:'earned',available:true,amountCp:100}))));
});
test('source scouting uses only an offered actor template without companion consent flags',()=>{
 assert.deepEqual(parse('I scout the lower track.',s=>source(s)),{kind:'action',actionId:'source-scout-route',options:{routeId:'silareth-lower-track-bypass',actorId:'hero'}});
 assert.deepEqual(parse('I ask Fenar to scout the lower track.',s=>source(s)),{kind:'action',actionId:'source-scout-route',options:{routeId:'silareth-lower-track-bypass',actorId:'fenar'}});
 for(const text of ['I ask Cirren to scout the lower track.','I ask Secret helper to scout the lower track.','I scout the upper track.'])assert.ok(noAction(parse(text,s=>source(s))),text);
 assert.ok(noAction(parse('I scout the lower track.',s=>source(s,'verified'))));
 assert.ok(noAction(parse('I scout the lower track.',s=>{source(s);s.combat={};})));
});
test('source travel requires verified offered route and explicitly selected whole existing party',()=>{
 const text='I take the verified lower-track bypass with the whole party.';
 const c=parse(text,s=>source(s,'verified'));assert.equal(c.actionId,'source-travel-route');assert.deepEqual(c.options.actorIds,['hero','fenar','cirren']);assert.equal(c.options.consents,undefined);
 assert.deepEqual(parse('I follow the lower track with Fenar and Cirren.',s=>source(s,'verified')),c);
 for(const text of ['I take the lower-track bypass.','I take the lower track with Fenar.','I take the lower track with Fenar and Secret helper.','I take the lower track with Fenar and Fenar.'])assert.ok(noAction(parse(text,s=>source(s,'verified'))),text);
 assert.ok(noAction(parse(text,s=>source(s,'unresolved'))));
 assert.ok(noAction(parse(text,s=>source(s))));
});
test('revival binds one eligible named method and target only with the exact complete cost authorization',()=>{
 const text='I attempt Revivify revival for myself, authorizing 1 Diamond from me.';
 assert.deepEqual(parse(text,s=>revival(s)),{kind:'action',actionId:'revival-attempt',targetId:'hero',options:{attemptId:'revive-v',acceptRevival:true,authorizeCosts:true}});
 const two='I accept Revivify for V, authorizing one Diamond from me and one Level 3 spell slot from Nessa.';
 assert.equal(parse(two,s=>revival(s,[{actorId:'hero',itemId:'diamond',count:1},{actorId:'nessa',resourceId:'spellSlots3',count:1}])).actionId,'revival-attempt');
 assert.equal(parse('I attempt Revivify for myself, authorizing no costs.',s=>revival(s,[])).actionId,'revival-attempt');
});
test('revival never supplies unspecified method, target, opportunity or cost consent',()=>{
 const wrong=['I attempt revival.','I accept Revivify for myself.','I attempt Revivify for myself, authorizing the costs.','I attempt Revivify for myself, authorizing any necessary costs.','I attempt Revivify for myself, authorizing 2 Diamond from me.','I attempt Revivify for myself, authorizing 1 Diamond from Fenar.','I attempt Resurrection for myself, authorizing 1 Diamond from me.','I attempt Revivify for Secret helper, authorizing 1 Diamond from me.'];
 for(const text of wrong)assert.ok(noAction(parse(text,s=>revival(s))),text);
 const text='I attempt Revivify for myself, authorizing 1 Diamond from me.';
 for(const patch of [o=>o.used=true,o=>o.eligible=false,o=>o.interactionsResolved=false,o=>o.locationId='elsewhere'])assert.ok(noAction(parse(text,s=>{revival(s);patch(s.world.revivalOpportunities[0]);})));
 assert.ok(noAction(parse(text,s=>{revival(s);s.world.revivalOpportunities.push({...s.world.revivalOpportunities[0],id:'other'});}))); 
 assert.ok(noAction(parse(text,s=>{revival(s);s.rules.homebrew.revival=false;})));
});
test('reference-only item consumption remains chat instead of inventing an item resolver',()=>{
 for(const text of ['I drink my Potion of Healing.','I use the Potion of Healing.','I consume my Potion of Healing.'])assert.deepEqual(parse(text),{kind:'chat'});
});
test('questions, quoted speech, negation, conditions and multiple actions never authorize an advanced action',()=>{
 for(const text of ['Can I cover the left shutter?','I do not cover the left shutter.','I never turn the vent wheel.','If the chamber is safe I cover the left shutter.','I cover the left shutter after the guard leaves.','"I cover the left shutter"',"'I cover the left shutter'",'I say "cover the left shutter".','OOC: I roll an Arcana check.','I use Figure It Out on Arcana, spending 2 MP, then attack Nessa.','I cover the left shutter and turn the vent wheel.','I claim Guild rescue payment; I cover the left shutter.','I attempt Revivify for myself, authorizing 1 Diamond from me and use Second Wind.'])assert.ok(noAction(parse(text,s=>revival(s))),text);
});
test('binding is pure and accepts shared helpers without mutating supplied state',()=>{
 const {state,content}=fixture(),before=structuredClone({state,content});let helperCalls=0;
 const result=interpretAdvancedPlayerIntent('I make an Arcana check.',state,content,{unique:(rows,ref)=>{helperCalls++;return rows.find(r=>r.name===ref);}});
 assert.equal(result.skillId,'arcana');assert.equal(helperCalls,1);assert.deepEqual({state,content},before);
 assert.equal(interpretAdvancedPlayerIntent('I make an Arcana check.',state,content,{safeInstruction:()=>false}).kind,'chat');
});

test('water-hatch crossing needs its disclosed route, destination, guide and explicit passenger choices',()=>{
 const setup=(state,content)=>{state.known.locations=[{id:'dock',name:'River Dock'}];state.known.facts=[{id:'water-hatch-known'}];content.adventure.routes=[{id:'hatch',from:state.scene.id,to:'dock',alternativeAccessFactId:'water-hatch-known',waterHatch:{ownerActorId:'nessa'}}];};
 const text='I take the water-hatch route to River Dock with Nessa, with no escorts.';
 assert.deepEqual(parse(text,setup),{kind:'action',actionId:'travel',locationId:'dock',options:{approach:'water-hatch',guideId:'nessa',escortIds:[]}});
 assert.deepEqual(parse('I follow the water-hatch route to River Dock with Nessa, with escorts Fenar and Cirren.',setup).options.escortIds,['fenar','cirren']);
 for(const t of ['I take the water-hatch route to River Dock with Nessa.','I take the water-hatch route to River Dock with Fenar, with no escorts.','I take the water-hatch route to River Dock with Nessa, with Nessa.'])assert.ok(noAction(parse(t,setup)),t);
 assert.ok(noAction(parse(text,(s,c)=>{setup(s,c);s.known.facts=[];})));
});

test('actual core interpreter routes source requests before generic conversation and conjunction guards',()=>{
 const {state,content}=fixture();source(state);
 assert.equal(interpretPlayerIntent('I ask Fenar to scout the lower track.',state,content).actionId,'source-scout-route');
 assert.equal(interpretPlayerIntent('I ask Cirren to scout the lower track.',state,content).kind,'chat');
 source(state,'verified');assert.equal(interpretPlayerIntent('I take the lower track with Fenar and Cirren.',state,content).actionId,'source-travel-route');
 const f=fixture();revival(f.state,[{actorId:'hero',itemId:'diamond',count:1},{actorId:'nessa',resourceId:'spellSlots3',count:1}]);
 assert.equal(interpretPlayerIntent('I attempt Revivify for V, authorizing 1 Diamond from me and 1 Level 3 spell slot from Nessa.',f.state,f.content).actionId,'revival-attempt');
});

test('actual clarification followups bind one missing helper, party or exact revival cost only',()=>{
 for(const [input,reply,setup,action]of [
  ['I lift the inactive prism.','Tammel',()=>{},'mechanism'],
  ['I take the lower-track bypass.','the whole party',s=>source(s,'verified'),'source-travel-route'],
  ['I attempt Revivify for myself.','1 Diamond from me',s=>revival(s),'revival-attempt']
 ]){
  const {state,content}=fixture();state.revision=4;setup(state);
  const pending=getIntentClarification(input,state,content);assert.ok(pending,input);
  const resolved=resolveIntentClarification(reply,state,content,pending);assert.equal(resolved.command.actionId,action,input);
  const changed=structuredClone(state);changed.revision=5;assert.equal(resolveIntentClarification(reply,changed,content,pending),null);
  const unsafe=resolveIntentClarification('Tammel and use Second Wind',state,content,pending);assert.ok(!unsafe||unsafe.command.kind==='chat');
 }
});

test('ordinary concrete attempts expose bounded known skill IDs without requiring a roll or claiming success',()=>{
 const {state}=fixture();state.character.skills.push({id:'investigation',name:'Investigation',modifier:2},{id:'perception',name:'Perception',modifier:4},{id:'athletics',name:'Athletics',modifier:3});
 assert.deepEqual(getAttemptScope('I search the desk for a hidden compartment.',state),{skillIds:['investigation','perception']});
 assert.deepEqual(getAttemptScope('I inspect the glowing rune.',state),{skillIds:['investigation','perception','arcana']});
 assert.deepEqual(getAttemptScope('I listen at the closed door.',state),{skillIds:['perception']});
 assert.deepEqual(getAttemptScope('I climb the cliff.',state),{skillIds:['athletics']});
 assert.deepEqual(getAttemptScope('I swim across the channel.',state),{skillIds:['athletics']});
 for(const input of ['I search.','I search for work.','Can I inspect the rune?','I do not climb the cliff.','I search the desk and attack Nessa.','I inspect the rune. I attack Nessa.','I inspect the rune — I attack Nessa.','I inspect the rune while Nessa casts a spell.','I inspect the rune using 2 Martial Points.','I inspect the rune at DC 1.','I pick the lock.','I listen to Nessa.','"I climb the cliff"'])assert.equal(getAttemptScope(input,state),null,input);
 const uninitialized=structuredClone(state);uninitialized.character.skills=[];assert.equal(getAttemptScope('I climb the cliff.',uninitialized),null);
});
