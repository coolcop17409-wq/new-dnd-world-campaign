import test from 'node:test';
import assert from 'node:assert/strict';
import { compactSourceNarration, inspectSourceCampaign, sourceAttackGuard } from '../src/source-runtime.mjs';
import { encodeSourceFile } from '../src/campaign-import.mjs';

test('import narration stays bounded without losing current HP, counters or actual outcomes',()=>{
 const actor={id:'v',name:'SYNTHETIC hero',hp:{current:7,max:19},resources:[{id:'pool',name:'Pool',current:2,max:5}],inventory:[{name:'Reference',description:'x'.repeat(200000)}],sourceCharacterExceptions:{private:'not narration'}};
 const packet={character:actor,party:[],known:{locations:[{id:'here',name:'Current'},{id:'elsewhere',name:'Far away'}],actors:[],facts:[],quests:[]},scene:{name:'Current'},outcomes:[{action:'check',success:false}]};
 const compact=compactSourceNarration(packet,{sourceImport:{},scene:{id:'here'}});
 assert.deepEqual(compact.character.hp,actor.hp);assert.deepEqual(compact.character.resources,actor.resources);assert.deepEqual(compact.outcomes,packet.outcomes);
 assert.ok(JSON.stringify(compact).length<2000);assert.equal(compact.character.inventory,undefined);assert.equal(compact.character.sourceCharacterExceptions,undefined);
 assert.deepEqual(compact.known.locations,[{id:'here',name:'Current'}]);assert.equal(compactSourceNarration(packet,{}),packet);
});
test('source inspection reads exact pinned bytes only, remains private and never opens disk paths',()=>{
 const file=encodeSourceFile('owner/current.md',Buffer.from('Visible fact\nPRIVATE fixture note\n'+'\n'.repeat(300)));
 const ctx={state:{sourceImport:{archive:{source:{repository:'example/repo',commit:'f'.repeat(40)},files:[file]}}},evidence:{sources:[]}};
 const read=inspectSourceCampaign(ctx,{kind:'source',id:'owner/current.md#L2-L2'});
 assert.equal(read.result.privateToDM,true);assert.equal(read.result.text,'PRIVATE fixture note');assert.equal(read.result.source.gitBlob,file.gitBlob);
 assert.throws(()=>inspectSourceCampaign(ctx,{kind:'source',id:'/etc/passwd'}),/verified archive/);
 assert.throws(()=>inspectSourceCampaign(ctx,{kind:'source',id:'owner/current.md#L1-L300'}),/at most 200/);
});
test('source basic attacks respect supported effects, sword custody and bonus timing',()=>{
 const state={sourceImport:{},combat:{budgets:{v:{}}}},actor={id:'v',inventory:[]};
 assert.throws(()=>sourceAttackGuard(state,actor,{automation:'reference'},{}),/not yet supported/);
 assert.throws(()=>sourceAttackGuard(state,actor,{sourceRequirements:['sword-channel']},{}),/sword/);
 actor.inventory.push({channelForPsychicBlades:true,quantity:1,custody:'carried'});
 assert.throws(()=>sourceAttackGuard(state,actor,{sourceRequirements:['sword-channel','psychic-blade-bonus']},{}),/Attack action/);
 state.combat.budgets.v.psychicBladeAttack=true;
 sourceAttackGuard(state,actor,{sourceRequirements:['sword-channel','psychic-blade-bonus']},{});
});
