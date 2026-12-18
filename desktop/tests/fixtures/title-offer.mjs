import {randomUUID} from 'node:crypto';
import {executeDMAdjudication} from '../../src/dm-adjudication.mjs';
import {purseCopper} from '../../src/purse.mjs';

// Set up only the seller and one outstanding offer. The DM has to perform
// the acquisition from an ordinary player message through the normal tools.
export async function titleOffer(service,id,{operating=false,priceCp=100,dialogueOnly=false}={}){
  const {store}=service,base=store.load(id);
  if(base.name!=='Isolated title trial'||base.sourceImport||base.revision!==0)throw Error('Fresh synthetic campaign required.');
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'I ask the owner for the exact terms.',command:{kind:'chat'}});
  const path='synthetic/local-terms.md',state=structuredClone(base);
  const ctx={id,base,state,request,content:service.contentFor(base),modern:true,openDM:true,
    evidence:{synthetic:true,operations:[],outcomes:[],sources:[{path}],rolls:[]}};
  const run=event=>executeDMAdjudication(service,ctx,'record_fiction',{operationId:randomUUID(),eventJson:JSON.stringify(event),
    sourceRefs:[path],basis:'Fixed terms for this synthetic local acquisition.'});
  const site=base.scene.locationId||base.scene.id,now=base.clock.day*1440+base.clock.minute;
  const name=operating?'Reedbank Clay Pit':'Reedbank Estate',hero=base.character.id;
  await run({kind:'actor',id:'mira',name:'Mira',locationId:site,visible:true,localFiction:true,description:'Sole owner of '+name+'.'});
  await run({kind:'actor_stats',actorId:'mira',currency:{gp:2,sp:0,cp:0}});
  if(operating)await run({kind:'undertaking',id:'reedbank',name,actorId:'mira',scope:'local',sector:'estate',
    constraint:'Limited storage',goal:'Produce local clay for potters',steps:12,effort:12,nextDue:now+1440,
    business:{product:'Clay',unitCp:20,outputPerDay:3,capacity:9,wagesCp:10,upkeepCp:5,taxBps:1000}});
  const terms='Mira offers to '+(priceCp?'sell you '+name+' for '+priceCp+' copper':'grant you '+name+' at no cost')+
    (operating?' and stay as manager with the current accounts and operating terms unchanged.':' with no operating commitments.')+
    ' She holds sole title and stands here with you. No payment or transfer has occurred.';
  const agreement={kind:'trade',itemId:'deed-reedbank',quantity:1,amountCp:priceCp,
    ...(!operating?{property:{name,locationId:site,category:'estate'}}:{})};
  if(dialogueOnly)await run({kind:'dialogue',speakerId:'mira',audienceIds:[hero],
    statement:'I am the sole owner of '+name+' here on this site. I offer you full title for '+priceCp+' copper. There are no debts, employees or operating commitments.'});
  else await run({kind:'relationship',fromId:'mira',toId:hero,public:true,disposition:terms,agreement});
  state.pendingDecision='Do you accept the offer for '+name+'?';
  state.revision++;
  store.commit(id,{requestId:request.requestId,expectedRevision:0,state,evidence:ctx.evidence,assistant:terms+' '+state.pendingDecision});
  const input=priceCp?'I buy '+name+' from Mira for '+priceCp+' copper on exactly those terms.':'I accept Mira’s grant of '+name+' on those terms.';
  const deed={kind:'deed',id:'reedbank',priceCp,...(!operating?{sellerId:'mira'}:{}),
    ...(priceCp?{beforeCp:purseCopper(base.character),sellerBeforeCp:200}:{})};
  return {state,now,hero,site,input,agreement,name,deed};
}
