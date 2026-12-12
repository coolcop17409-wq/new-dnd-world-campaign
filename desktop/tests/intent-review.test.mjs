import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewIntent} from '../src/renderer/intent-review.ts';
const view={character:{id:'hero',name:'Aster',currency:{gp:15,sp:0,cp:0},inventory:[{id:'rope-instance',name:'Hemp rope',quantity:2}]},party:[],known:{actors:[{id:'known-boatman',name:'Mira'}],quests:[{id:'quest-1',title:'The glasshouse rescue',status:'offered',offeredTermsId:'terms-1',offeredTerms:'Rescue the workers. The dock guild offers 25 gp on their safe return.'}],offers:[]}};
const command=(actionId,options)=>({kind:'action',actionId,options});
test('coin transfer confirmation names both known parties and exact money, independent of model prose',()=>{
 const result=reviewIntent(command('transfer',{fromId:'hero',toId:'known-boatman',itemId:'currency:cp',quantity:123}),view);
 assert.equal(result.valid,true);assert.deepEqual(result.fields,{From:'Aster',To:'Mira',Item:'Coin',Quantity:'1 gp, 2 sp, 3 cp (123 copper pieces in total)'});
 assert.match(result.summary,/123 copper pieces/);assert.match(result.summary,/from Aster to Mira/);assert.equal(JSON.stringify(result).includes('known-boatman'),false);
});
test('unknown recipients, hidden command options, and incomplete quantities cannot be confirmed',()=>{
 for(const options of [{fromId:'hero',toId:'secret-villain',itemId:'rope-instance',quantity:1},{fromId:'hero',toId:'known-boatman',itemId:'rope-instance',quantity:1,extraCharge:100},{fromId:'hero',toId:'known-boatman',itemId:'rope-instance',quantity:0}]){
  const result=reviewIntent(command('transfer',options),view);assert.equal(result.valid,false);assert.equal(JSON.stringify(result).includes('secret-villain'),false);
 }
});
test('owned item confirmation exposes item and quantity; NPC inventory requires an exact public offer',()=>{
 const out=reviewIntent(command('transfer',{fromId:'hero',toId:'known-boatman',itemId:'rope-instance',quantity:2}),view);assert.equal(out.fields.Item,'Hemp rope');assert.equal(out.fields.Quantity,'2');
 const incoming=command('transfer',{fromId:'known-boatman',toId:'hero',itemId:'npc-key',quantity:1});assert.equal(reviewIntent(incoming,view).valid,false);
 const offered=structuredClone(view);offered.known.offers.push({id:'offer-1',fromId:'known-boatman',toId:'hero',itemId:'npc-key',name:'Brass landing key',quantity:1,status:'offered'});
 assert.equal(reviewIntent(incoming,offered).fields.Item,'Brass landing key');incoming.options.quantity=2;assert.equal(reviewIntent(incoming,offered).valid,false);
});
test('quest acceptance requires disclosed exact terms and displays the actual decision',()=>{
 const choice=command('quest-choice',{questId:'quest-1',status:'accepted',termsId:'terms-1'});
 const result=reviewIntent(choice,view);assert.equal(result.valid,true);assert.equal(result.fields.Decision,'Accept');assert.equal(result.terms,view.known.quests[0].offeredTerms);assert.match(result.summary,/25 gp/);
 const missing=structuredClone(view);delete missing.known.quests[0].offeredTerms;assert.equal(reviewIntent(choice,missing).valid,false);
 choice.options.termsId='different-terms';assert.equal(reviewIntent(choice,view).valid,false);
});
test('reward claim shows exact disclosed amount and refuses unavailable or already paid rewards',()=>{
 const earned=structuredClone(view);const q=earned.known.quests[0];q.status='accepted';q.terms=q.offeredTerms;q.rewards=[{id:'reward-1',name:'Guild rescue payment',amountCp:2500,status:'earned',available:true}];
 const claim=command('claim-reward',{questId:'quest-1',rewardId:'reward-1'});const result=reviewIntent(claim,earned);assert.equal(result.valid,true);assert.equal(result.fields.Payment,'25 gp (2500 copper pieces in total)');assert.equal(result.fields.Reward,'Guild rescue payment');
 q.rewards[0].status='paid';q.rewards[0].available=false;assert.equal(reviewIntent(claim,earned).valid,false);
});

test('coin and item offers cannot authorize more than actual holdings or transfer equipped gear',()=>{
 assert.equal(reviewIntent(command('transfer',{fromId:'hero',toId:'known-boatman',itemId:'currency:cp',quantity:1501}),view).valid,false);
 const worn=structuredClone(view);worn.character.inventory[0].equipped=true;
 assert.equal(reviewIntent(command('transfer',{fromId:'hero',toId:'known-boatman',itemId:'rope-instance',quantity:1}),worn).valid,false);
});

test('reference-only and uncertain-custody source records cannot authorize an item transfer',()=>{
 for (const flags of [{transferable:false},{custodyUncertain:true}]) {
  const uncertain=structuredClone(view);Object.assign(uncertain.character.inventory[0],flags);
  const result=reviewIntent(command('transfer',{fromId:'hero',toId:'known-boatman',itemId:'rope-instance',quantity:1}),uncertain);
  assert.equal(result.valid,false);assert.match(result.error,/custody/);
 }
});
