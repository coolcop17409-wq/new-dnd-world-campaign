import {CampaignStore} from '../../src/store.mjs';
import {buildConversationContext,readCampaignContextTool} from '../../src/conversation-context.mjs';
import {GameService} from '../../src/game.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {Worker,isMainThread} from 'node:worker_threads';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'sdnd-scale-'));
const tick=(store,s,input,reply)=>{
 const requestId=randomUUID(),args={requestId,input,expectedRevision:s.revision};
 store.beginRequest(s.id,args);
 const state={...s,revision:s.revision+1};
 const commit={...args,state,assistant:reply,evidence:{synthetic:true}};
 store.commit(s.id,commit);store.commit(s.id,commit);
 return state;
};
if(!isMainThread){
 const id=randomUUID(),a=new CampaignStore(dir),b=new CampaignStore(dir);
 try{
  let state={schemaVersion:1,id,name:'Isolated '+id,revision:0,clock:{day:1,minute:480},character:{name:'Ada',id:'hero'},world:{},scene:{},rules:{edition:'2014'},content:{id:'test',version:'1',sha256:'0'.repeat(64)}};
  a.create(state);
  const requestId=randomUUID(),args={input:'Choice',requestId,expectedRevision:0};
  a.beginRequest(id,args);
  const race=()=>b.beginRequest(id,{...args,requestId:randomUUID()});
  assert.throws(race,{code:'PENDING_REQUEST'});
  a.commit(id,{...args,state:{...state,revision:1},assistant:'One result',evidence:{}});
  assert.throws(race,{code:'STALE_REVISION'});
  state=b.load(id);
  for(let i=1;i<20;i++)state=tick(i%2?a:b,state,'Step '+i,id);
  assert.equal(a.load(id).revision,20);assert.equal(b.history(id,50).length,40);assert.equal(b.history(id,1).at(-1).content,id);
 }finally{a.close();b.close();rmSync(dir,{recursive:true,force:true})}
}else{
 console.log(dir);
 const results=[],root=join(dir,'store'),store=new CampaignStore(root);
 try{
  const service=new GameService({store,content:loadBundledContent()});
  const id=service.createCampaign({name:'Duplicate names',starterId:'fighter',characterName:'Casey',delegateDice:true}).id;
  let s=store.load(id);store.stopCampaignWork(id,0);
  for(let i=1;i<=100;i++)s=tick(store,s,i===1?'What did Rowan say about Larkglass?':i===8?'Correct the Larkglass route.':'Inspect '+i,i===1?'Larkglass is north.':i===8?'Correction. Larkglass is east.':'Survey '+i);
  const search=readCampaignContextTool({store,state:s,name:'campaign_history_search',args:{query:'Larkglass',limit:5}});
  assert.ok(JSON.stringify(search.rows[0]).includes('east'));assert.ok(JSON.stringify(search.rows.at(-2)).includes('north'));
  for(const n of [10,100,1000]){
   const list=Array.from({length:n},(_,i)=>({id:'local-'+i,name:'Rowan',locationId:s.scene.id,description:'Sector '+i,knowledge:['PRIVATE-'+i]}));
   s.world.actors=list;s.known.actors=list.map(({id,name,description})=>({id,name,description}));
   s.known.quests=Array.from({length:n/2},(_,i)=>({id:'q-'+i,title:'Rescue '+i,status:i%2===0?'offered':'declined'}));
   const t=performance.now();
   const context=buildConversationContext({store,state:s,allowRecordPaging:true,input:'What did Rowan say about Larkglass?'});
   const contextMs=performance.now()-t,chars=JSON.stringify(context.input).length;
   assert.ok(chars<196000);assert.ok(!JSON.stringify(s.known).includes('PRIVATE-'));
   const start=performance.now();
   for(const [collection,id,tag] of [['known-actors','local-'+(n-1),'Sector '+(n-1)],['quest','q-'+(n/2-1),'Rescue '+(n/2-1)]]){
    const result=readCampaignContextTool({store,state:s,name:'campaign_record_read',args:{collection,id}});
    assert.ok(JSON.stringify(result).includes(tag));assert.ok(!JSON.stringify(result).includes('PRIVATE-'));
    assert.throws(()=>readCampaignContextTool({store,state:s,name:'campaign_record_read',args:{collection,id:'absent'}}),{code:'CONTEXT_RECORD_MISSING'});
   }
   results.push({pass:true,n,threads:n/2,contextMs,chars,lookupMs:performance.now()-start});
  }
 }finally{store.close();rmSync(root,{recursive:true,force:true})}
 for(const workers of [1,2,4,8]){
  const t=performance.now();
  await Promise.all(Array.from({length:workers},()=>new Promise((resolve,reject)=>{
   const w=new Worker(new URL(import.meta.url));w.on('error',reject);w.on('exit',code=>code?reject(Error('worker '+code)):resolve());
  })));
  results.push({pass:true,workers,commits:20*workers,ms:performance.now()-t});
 }
 writeFileSync(join(dir,'results.json'),JSON.stringify(results));console.log(results);
}
