// Read-only CPU benchmark on disposable in-memory business records.
// Run with node scripts/estate-benchmark.mjs after npm run prepare.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {resolveLiving} from '../src/living-world.mjs';

const actor={id:'operator',locationId:'mill'};
const staff=[{actorId:'operator',role:'manager',dailyCp:40}];
const business={product:'Timber',wagesCp:40,upkeepCp:10,outputPerDay:4,unitCp:100,capacity:500,
  ownerId:'operator',taxBps:1000,cashCp:0,throughMinute:1440,stock:0,salesCp:0,payrollDueCp:0,upkeepDueCp:0,taxDueCp:0};
const op={action:'open',id:'register',staff,periodDays:30,payEveryDays:7,
  grades:[{id:'normal',unit:'board',material:null,perUnit:0}],gates:[]};
const h={need:(ok,message)=>{if(!ok)throw Error(message);},keys:()=>{},text:v=>!!v,safeId:v=>!!v,
  integer:(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max,
  actorById:()=>actor,awake:()=>true,provenance:()=>({}),record:(_ctx,_args,r)=>r};
const service={dueSchemes:s=>s.world.schemes};
async function measure(days,detailed){
  const times=[];
  const owner={id:'mill',actorId:actor.id,type:'undertaking',status:'waiting',locationId:actor.locationId,
    effort:5,steps:5,progress:0,nextDue:1440*(days+1),business};
  const base={request:{requestId:'fixture'},modern:true,state:{character:{id:'pc'},clock:{day:1,minute:0},
    world:{actors:[actor],schemes:[{id:'mill',resolver:'living-world',nextDue:owner.nextDue}],living:{owners:[owner],ledger:[]}}}};
  if(detailed)await resolveLiving(service,base,{operationId:'config',sourceRefs:['fixture']},
    {kind:'settle',id:'mill',expectedRevision:0,entries:[op]},h);
  base.state.clock.day+=days;
  const event={kind:'review',action:'attempt',id:'mill',expectedNextDue:owner.nextDue,nextDue:owner.nextDue+1440};
  for(let i=0;i<1010;i++){
    const ctx=structuredClone(base),start=performance.now();
    const result=await resolveLiving(service,ctx,{operationId:'review',basis:'fixture'},event,h);
    if(i>=10)times.push(performance.now()-start);
    assert.equal(result.period.output,4*days);
    assert.equal(result.period.payrollCp,40*days);
    assert.equal(result.period.upkeepCp,10*days);
  }
  times.sort((a,b)=>a-b);
  return {medianMs:+times[500].toFixed(4),p95Ms:+times[950].toFixed(4)};
}
for(const days of [1,30]){
  console.log(JSON.stringify({days,existing:await measure(days,false),detailed:await measure(days,true)}));
}
