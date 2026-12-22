// Scripted DM protocol endurance. Tests the real request/receipt/replay loop.
// One owned decision per request. Keep the current packet bounded, history in SQLite.
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {CampaignStore} from '../../src/store.mjs';
import {GameService} from '../../src/game.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {runOpenDM} from '../../src/open-dm.mjs';
import {catalog,classRow,fixture} from './fixtures.mjs';
const root=mkdtempSync(join(tmpdir(),'sdnd-endurance-')),results=[];
const content=loadBundledContent();
const tool=(name,properties)=>({type:'function',name,strict:true,parameters:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}});
const tools=[tool('observe',{operationId:{type:'string'},place:{type:'string'}}),tool('finish_turn',{pendingDecision:{type:'string'},changed:{type:'boolean'}})];
const call=(name,args)=>({name,id:randomUUID(),namespace:'game',arguments:args});
const limit=Number(process.argv[2]||1000);
assert.ok(Number.isSafeInteger(limit)&&limit>0&&limit<=1000);console.log(root);
const selected=process.argv.slice(3);
for(const cls of catalog.classes.filter(c=>!selected.length||selected.includes(c.id))){
 const path=join(root,cls.id);let store=new CampaignStore(path);
 const row={id:cls.id,steps:0,checkpoints:[]};results.push(row);
 let rounds=[],actors=[],id,service;
 const provider={respond:async()=>{const item=rounds.shift();assert.ok(item,'Extra provider round');return item}};
 const open=()=>new GameService({store,provider,content,characterCatalog:catalog,model:'synthetic'});
 service=open();
 const start=performance.now(),times=[];
 try{
 id=service.createCampaign({name:'Survey '+cls.id,characterChoices:fixture([classRow(cls.id,8)]).input,delegateDice:true}).id;
 const original=store.load(id);
 const milestones=[10,100,500,1000];
 for(let n=1;n<=limit;n++){
  const place=['bridge','gate','well','ferry','cliff'][n%5]+' '+n;
  const pendingDecision='Where do you look after the '+place+'?',text='The marker at the '+place+' is intact. '+pendingDecision;
  const calls=[call('observe',{operationId:'read-'+n,place}),call('finish_turn',{pendingDecision,changed:true})];
  rounds=[{id:randomUUID(),text:'',toolCalls:calls,output:calls.map(c=>({type:'function_call',name:c.name,namespace:c.namespace,call_id:c.id,arguments:JSON.stringify(c.arguments)}))},{id:randomUUID(),text,toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]}];
  const t=performance.now();
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:n-1,input:'I inspect the marker at the '+place+'.',command:{kind:'chat',conversationVersion:1}});
  await runOpenDM({service,campaignId:id,request,tools,
   prepare:ctx=>{ctx.worldPin=store.receipt(id,request.requestId,'world:pin',{kind:'world-pin'},()=>({commit:'a'.repeat(40)}))},
   buildContext:async ctx=>({instructions:'Public description of the marker only.',input:[{role:'user',content:request.input}],packet:{worldPin:ctx.worldPin},coverage:{savedMessages:store.history(id,4).length},sourceReferences:[]}),
   executeTool:async(ctx,name,args)=>{
    if(name==='observe'){
     assert.equal(args.place,place);assert.ok(!ctx.performed);assert.equal(ctx.state.revision,n-1);
     ctx.state.world.lastMarker=place;
     ctx.evidence.operations.push({id:args.operationId,kind:name,result:{place}});
     ctx.changed=true;ctx.performed=true;return {ok:true,place};
    }
    assert.equal(name,'finish_turn');assert.equal(ctx.changed,args.changed);
    ctx.state.pendingDecision=args.pendingDecision;ctx.finished=true;return {ok:true,nextDecision:args.pendingDecision};
   }});
  assert.equal(rounds.length,0);assert.equal(store.request(id,request.requestId).status,'committed');
  row.steps=n;times.push(performance.now()-t);
  if(milestones.includes(n)||n===limit){
   const tick=performance.now();store.close();store=new CampaignStore(path);service=open();
   const s=store.load(id);assert.equal(s.revision,n);assert.equal(s.world.lastMarker,place);assert.equal(s.pendingDecision,pendingDecision);
   assert.deepEqual(s.clock,original.clock);assert.deepEqual(s.character,original.character);assert.equal(store.pending(id).length,0);
   row.checkpoints.push({revision:n,ms:performance.now()-tick,bytes:statSync(join(path,'campaigns.sqlite')).size,rss:process.memoryUsage().rss});
  }
 }
 row.p95=times.sort((a,b)=>a-b)[Math.ceil(limit*.95)-1];row.ms=performance.now()-start;row.pass=true;
 }finally{store.close();writeFileSync(join(root,'results.json'),JSON.stringify(results));if(row.pass&&process.env.SDND_KEEP_ENDURANCE!=='1')rmSync(path,{recursive:true,force:true})}
 console.log(cls.id,row.steps,Math.round(row.ms),'ms');
}
