// Controlled inputs for the diagnostic and the regression suite. Only use
// with an unopened synthetic campaign in its own throwaway store.
import {randomUUID} from 'node:crypto';
import {executeDMAdjudication} from '../../src/dm-adjudication.mjs';
import {localContent,campaignOpening} from '../../src/first-adventures.mjs';

export async function seedReviewScenario(service,id){
  const store=service.store,base=store.load(id);
  if(base.revision!==0||base.name!=='Isolated world review'||base.sourceImport)throw Error('Expected a fresh review fixture.');
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'Synthetic setup. Allow one test day to elapse.',command:{kind:'chat'}});
  const path='synthetic/workshop-and-stall.md';
  const ctx={id,base,request,modern:true,openDM:true,state:structuredClone(base),
    content:localContent(base.contentSnapshot,campaignOpening(base)),
    evidence:{synthetic:true,operations:[],outcomes:[],rolls:[],sources:[{path}]}};
  const run=event=>executeDMAdjudication(service,ctx,'record_fiction',{
    operationId:randomUUID(),eventJson:JSON.stringify(event),sourceRefs:[path],basis:'Synthetic workshop and stall terms in an isolated review test.'});
  const locationId=base.scene.locationId||base.scene.id,now=base.clock.day*1440+base.clock.minute;
  for(const [actorId,name,description] of [['dealer','Asha','An independent chandler.'],['manager','Roy','An independent clay pit manager.']])
    await run({kind:'actor',id:actorId,name,description,locationId,localFiction:true,visible:true});
  const survey=await run({kind:'market_survey',locationId,scale:'city',candidates:[{sellerId:'dealer',trade:'Chandler',item:'Lantern of Revealing'}]});
  await run({kind:'item',id:'lamp',name:'Lantern of Revealing',description:'A single brass lantern.',ownerId:'dealer',locationId,quantity:1,localFiction:true});
  await run({kind:'market_list',id:survey.contacts[0].id,expectedRevision:0,objectId:'lamp',priceCp:32000,
    titleBasis:'Owned by the chandler',effect:'While lit, invisible creatures and objects are visible in its bright light.',reviewDays:15});
  await run({kind:'undertaking',id:'pit',actorId:'manager',name:'Clay pit operations',scope:'city',sector:'estate',
    goal:'Supply the potters',constraint:'Inspection required',steps:20,effort:20,nextDue:now+1440,
    business:{product:'Clay',unitCp:50,wagesCp:10,upkeepCp:5,outputPerDay:3,capacity:9,taxBps:1000,payees:{upkeep:'dealer'}}});
  await run({kind:'settle',id:'pit',expectedRevision:0,entries:[{action:'open',id:'rates',periodDays:7,payEveryDays:2,
    staff:[{actorId:'manager',role:'manager',dailyCp:10}],grades:[{id:'raw',unit:'sack',material:null,perUnit:0}],gates:['inspection']}]});
  service.elapse(ctx.state,1440,ctx);
  await run({kind:'review',id:'pit',action:'attempt',expectedNextDue:now+1440,nextDue:now+2880});
  ctx.state.revision++;
  store.commit(id,{requestId:request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Synthetic operating day.'});
}
