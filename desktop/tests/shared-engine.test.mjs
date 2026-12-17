import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import * as portable from '../src/mechanics-v5.mjs';
import {informationNetworkBlob} from '../src/compiled/information-network.mjs';

const read=module=>readFileSync(new URL('../../engine/'+module+'.js',import.meta.url),'utf8').replaceAll('\r\n','\n');
const plain=value=>JSON.parse(JSON.stringify(value));
test('hosted factory, generated modules and release pins agree without evaluating downloaded scripts',()=>{
  for(const [name,id] of [['mechanics',portable.mechanicsBlob],['information-network',informationNetworkBlob]]){
    const source=read(name),git=createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0').update(source).digest('hex');
    assert.equal(git,id);
    const bundled=readFileSync(new URL('../src/compiled/'+name+'.mjs',import.meta.url),'utf8');
    assert.ok(bundled.endsWith('export default '+source+';\n'));
  }
});
test('same recorded inputs in the hosted and desktop adapters for damage, budgets, initiative, rolls, resource limits and turns',()=>{
  // Evaluate the local tracked owner in an isolated context for comparison only.
  const owner=runInNewContext(read('mechanics'),{})({edition:'2014',parameters:{},characters:{}});
  const cases={
    initiative:[[{id:'b',faces:[5,8],mode:'advantage',modifier:-1},{id:'a',faces:[7],modifier:1}],['a','b']],
    nextTurn:[{order:[{id:'a'},{id:'b'}],index:1,round:6}],
    turnBudget:[35],spendBudget:[{movement:30},'movement',20],
    actionSurge:[{action:0,surge_used:false},true],
    damageRoll:[{groups:[{count:1,sides:6,double_on_crit:true,faces:[3,5]}],flat:2,critical:true}],
    adjustDamage:[{amount:21,type:'cold',resistant:true,save:'half'}],
    resourceDelta:[{current:4,max:5},-3]
  };
  for(const [operation,args] of Object.entries(cases)){
    const initial=structuredClone(args);
    assert.deepEqual(portable[operation](...args),plain(owner[operation](...args)));
    assert.deepEqual(args,initial);
  }
  for(const mode of ['normal','advantage','disadvantage']){
    const faces=mode==='normal'?[11]:[12,18];
    assert.equal(portable.rollTotal(faces,20,mode,-2),owner.d20(faces,mode)-2);
  }
  for(const api of [owner,portable]){
    assert.throws(()=>api.resourceDelta({current:1,max:3},-2));
    assert.throws(()=>api.spendBudget({action:0},'action'));
    assert.throws(()=>api.d20([0]));
  }
});
