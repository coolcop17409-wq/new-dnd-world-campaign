// Use freshly generated, reproducible data only. Exercise real 2014 sheets,
// large request histories, cross-request reuse of operation IDs and reopen.
import {CampaignStore} from '../../src/store.mjs';
import {hero,report} from './arena.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const run=report('save-scale');
for(const value of [100,1000])await run.test('reopen.'+value,()=>{
 const dir=mkdtempSync(join(tmpdir(),'sdnd-save-perf-'));
 let store=new CampaignStore(dir);
 try{
  const id='sample';
  const base={schemaVersion:1,id,name:'Isolated wizard',revision:0,character:hero('wizard',8),content:{id:'fixture',version:'1',sha256:'0'.repeat(64)},rules:{edition:'2014'},clock:{day:1,minute:480},pendingDecision:'What do you do?',scene:{markers:[]},known:{facts:[]},world:{actors:[]},combat:null};
  store.create(base);
  const tick=performance.now();
  for(let i=0;i<value;i++){
   const requestId='turn-'+i,command={requestId,expectedRevision:i,input:'Watch '+i};
   store.beginRequest(id,command);
   for(let j=0;j<8;j++)store.receipt(id,requestId,'observe-'+j,{i,j},()=>({n:8*i+j}));
   store.commit(id,{...command,state:{...base,revision:i+1},evidence:{step:i},assistant:'Observation '+i});
  }
  const populateMs=performance.now()-tick;
  const reopenMs=[];
  for(let i=0;i<2;i++){
   store.close();const t=performance.now();store=new CampaignStore(dir);
   const saved=store.load(id);reopenMs.push(performance.now()-t);
   assert.equal(saved.revision,value);assert.deepEqual(saved.character,base.character);
   assert.equal(store.receipts(id,'turn-'+(value-1)).at(-1).result.n,value*8-1);
   assert.equal(store.pending(id).length,0);
  }
  console.log(value,{populateMs,reopenMs});return {value,populateMs,reopenMs};
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
run.finish();
