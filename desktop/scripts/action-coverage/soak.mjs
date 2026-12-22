// Real elapsed endurance run. Every database is newly created and private to this process.
import {CampaignStore} from '../../src/store.mjs';
import {mkdtempSync,writeFileSync,rmSync,statSync,readFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const dir=mkdtempSync(join(tmpdir(),'sdnd-soak-')),dbDir=join(dir,'store');
const full=process.argv.includes('--eight-hours'),duration=full?8*3600*1000:0;
// Resume only this harness's synthetic database on a new copy, excluding downtime.
const from=process.env.SDND_SOAK_RESUME;
if(from)assert.ok(full&&/^sdnd-soak-[A-Za-z0-9]{6}$/.test(from)&&from!==dir);
const prior=from?join(tmpdir(),from):null;
const saved=prior?JSON.parse(readFileSync(join(prior,'metrics.json'),'utf8')):null;
if(prior){
 assert.ok(saved.layer==='synthetic storage'&&!saved.done&&saved.duration===duration&&saved.revision>=10000&&saved.elapsedMs<duration);
 mkdirSync(dbDir);
 for(const name of ['campaigns.sqlite','campaigns.sqlite-wal']){
  const src=join(prior,'store',name);
  if(existsSync(src))copyFileSync(src,join(dbDir,name));
 }
}
const segmentStart=Date.now(),offset=saved?.elapsedMs||0,started=segmentStart-offset;
const samples=saved?.samples||[],checks=saved?.checks||[],resumes=saved?.resumes||[];
if(prior)resumes.push({resumeTime:segmentStart,afterMs:offset,revision:saved.revision});
let store=new CampaignStore(dbDir),revision=saved?.revision||0;
const id=prior?store.list()[0].id:randomUUID();
const report=(done=false)=>{
 const data={layer:'synthetic storage',started:saved?.started||segmentStart,resumes,elapsedMs:Date.now()-started,duration,revision,done,samples,checks};
 writeFileSync(join(dir,'metrics.json'),JSON.stringify(data,null,2));
};
console.log('Evidence',dir);
try{
 if(prior){
   assert.equal(store.list().length,1);
   const state=store.load(id);
   assert.equal(state.name,'Synthetic storage isolation');
   assert.equal(state.revision,revision);
   assert.equal(state.pendingDecision,'Checkpoint '+(revision-1));
   assert.equal(store.pending(id).length,0);
 }else store.create({schemaVersion:1,id,name:'Synthetic storage isolation',revision:0,content:{id:'fixture',version:'1',sha256:'0'.repeat(64)},rules:{edition:'2014'},clock:{day:1,minute:480},pendingDecision:'Inspect or leave?',character:{id:'hero',name:'Synthetic',hp:30},scene:{mapId:'river',markers:[]},known:{facts:[]},world:{private:'secret.7',jobs:[]},combat:null});
 const tick=()=>{
   const start=performance.now(),requestId=randomUUID(),expectedRevision=revision;
   const prev=store.load(id);
   assert.equal(prev.revision,expectedRevision);
   const command={requestId,expectedRevision,input:'Synthetic watch '+revision};
   store.beginRequest(id,command);
   const once=cb=>store.receipt(id,requestId,'clock',{revision},cb);
   const next=once(()=>prev.clock.minute+1);
   assert.equal(once(()=>assert.fail('Repeated action')),next);
   const state={...prev,revision:revision+1,clock:{day:prev.clock.day+Number(next===1440),minute:next%1440},pendingDecision:'Checkpoint '+revision};
   const args={requestId,expectedRevision,state,evidence:{synthetic:true},assistant:'Observation '+revision};
   store.commit(id,args);
   if(revision%100===0)store.commit(id,args);
   revision++;
   if([10,100,1000,10000].includes(revision)||revision%2000===0){
     const lap=performance.now();
     store.close();store=new CampaignStore(dbDir);
     assert.deepEqual(store.load(id),state);
     assert.equal(store.pending(id).length,0);
     checks.push({revision,reopenMs:performance.now()-lap,cycleMs:performance.now()-start,bytes:statSync(join(dbDir,'campaigns.sqlite')).size});
     report();
   }
 };
 if(!prior){
 for(let n=0;n<10000;n++)tick();
 const archive=join(dir,'roundtrip.sdndsave'),dest=new CampaignStore(join(dir,'import'));
 try{
  store.exportCampaign(id,archive);
  const imported=dest.importCampaign(archive).id;
  assert.notEqual(imported,id);assert.equal(dest.load(imported).revision,10000);
  assert.deepEqual(dest.load(imported).clock,store.load(id).clock);
 }finally{dest.close()}
 }
 do{
  const t=performance.now();
  for(let i=0;i<3;i++)tick();
  assert.match(store.history(id,4).at(-1).content||store.history(id,4).at(-1).text||'',/Observation/);
  samples.push({revision,ms:performance.now()-t,rss:process.memoryUsage().rss,elapsed:Date.now()-started});
  report();
  if(!full)break;
  await wait(Math.min(30000,Math.max(0,started+duration-Date.now())));
 }while(Date.now()<started+duration);
 store.close();store=new CampaignStore(dbDir);
 assert.equal(store.load(id).revision,revision);
 assert.equal(store.pending(id).length,0);
 report(true);
 console.log('PASS',revision,'elapsed',Date.now()-started,'ms');
}finally{store.close();for(const item of ['store','import','roundtrip.sdndsave'])rmSync(join(dir,item),{recursive:true,force:true})}
