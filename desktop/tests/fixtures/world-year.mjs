// Synthetic inputs only. Day 1 uses the same introductory path as the opening
// regression tests. All five review calls use the caller's real provider.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {GameService} from '../../src/game.mjs';
import {campaignOpening} from '../../src/first-adventures.mjs';
import {travelRoute} from '../../src/local-interaction.mjs';
import {executeDMAdjudication} from '../../src/dm-adjudication.mjs';
import {planWorld} from '../../src/world-planning.mjs';
import {refreshWork} from '../../src/world-jobs.mjs';
import {purseCopper} from '../../src/purse.mjs';

const day=1440;
const minute=s=>s.clock.day*day+s.clock.minute;
const call=(name,args)=>({id:randomUUID(),namespace:'game',name,arguments:args});
const batch=(...toolCalls)=>({id:randomUUID(),text:'',toolCalls,output:toolCalls.map(c=>({
  type:'function_call',namespace:'game',name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)
}))});
const hero='hero';

async function opening(service,id){
  const {store,content,characterCatalog,worldRepository}=service;
  assert.equal(store.load(id).revision,0);
  const queue=[];
  const game=new GameService({store,content,characterCatalog,worldRepository,model:'fixture',conversationMode:'open',
    provider:{async respond(req){
      if(req.tools.length===1&&req.tools[0].name==='review_player_authority'){
        const message=JSON.parse(req.input[0].content).currentPlayerMessage;
        return batch(call('review_player_authority',{decision:'authorized',playerQuote:message,previousQuestionQuote:null,
          finding:'Scripted test choice.',clarification:null}));
      }
      assert.ok(queue.length,'Unexpected introductory action');
      return queue.shift();
    }}});
  const turn=async(input,...events)=>{
    const revision=store.load(id).revision;
    queue.push(batch(...events.map((e,i)=>e.namespace?e:call('record_fiction',{operationId:'record'+i,eventJson:JSON.stringify(e),
      basis:'Disposable test opening.',sourceRefs:[]})),call('finish_turn',{changed:true,pendingDecision:'Where do you go now?',milestone:null})),
      {...batch(),text:input,output:[{type:'message',role:'assistant',content:[{type:'output_text',text:input}]}]});
    await game.submit({campaignId:id,input,requestId:randomUUID(),expectedRevision:revision});
    assert.equal(store.load(id).revision,revision+1);
  };
  const action=(description,effects)=>turn(description,{kind:'attempt',actorId:hero,description,outcome:'succeeded',
    opening:{episode:'orath',effects,claim:false}});
  const level=targetLevel=>turn(targetLevel===2?'Stay with Fighter.':'Continue as Fighter and choose Champion.',
    call('apply_level_up',{operationId:'gain',targetLevel,classId:'fighter',learnSpells:[],
      optionsJson:targetLevel===2?null:JSON.stringify({subclassId:'fighter-champion-phb'}),basis:'Confirmed test selection.'}));
  const go=async key=>{
    const state=store.load(id),story=campaignOpening(state),toId=story.sites[key];
    const {minutes}=travelRoute(state,game.contentFor(state),toId);
    await turn('I follow the guide to '+key+'.',{kind:'discovery',subject:'location',id:toId,text:'The guide identifies the route.'},
      {kind:'travel',fromId:state.scene.id,toId,minutes,actorIds:[hero],description:'Follow the guide to '+key+'.'});
  };
  await action('I get the captain safely out of sight.',['shelter']);
  await go('row');await go('dock');
  await action('I get a warning to the crew.',['warn']);
  await level(2);
  await action('I get the crew and the survivors away quietly.',['safe','quiet']);
  await level(3);
  await go('market');
  assert.equal(store.load(id).character.level,3);
}

export async function startYear(service,id){
  const s=service.store.load(id);
  assert.ok(s.name==='Isolated world review'&&!s.sourceImport&&s.revision===0);
  await opening(service,id);
  return {start:minute(service.store.load(id)),days:0,checks:0,turnovers:0,shipments:0,politicalChecks:0,
    received:0,disclosed:0,sales:0,paidCp:0,localDays:[]};
}

export async function advanceMonth(service,id,stats){
  const store=service.store,base=store.load(id),start=stats.start;
  assert.equal(base.name,'Isolated world review');
  assert.equal(minute(base),start+stats.days*day);
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:base.revision,input:'Synthetic month '+(stats.days/30+1),command:{kind:'chat'}});
  const source='synthetic/year.md',s=structuredClone(base),story=campaignOpening(s);
  const ctx={id,base,request,state:s,modern:true,openDM:true,content:service.contentFor(s),
    evidence:{synthetic:true,operations:[],outcomes:[],rolls:[],sources:[{path:source}]}};
  const game=Object.create(service);
  game.authorizeDMOperation=async(_,op)=>{
    assert.ok(['quest-choice','travel'].includes(op.kind)||op.kind==='player-attempt'&&
      op.changes.description==='Inspect the river steps from the landing.','Unexpected authority '+op.kind);
  };
  const run=(event,basis='Controlled simulation fixture.')=>executeDMAdjudication(game,ctx,'record_fiction',{
    operationId:randomUUID(),eventJson:JSON.stringify(event),sourceRefs:[source],basis});
  const actor=key=>s.world.actors.find(a=>a.id===key);
  const owner=key=>s.world.living?.owners.find(o=>o.id===key);
  const book=()=>owner('pit').business;
  const market=()=>s.world.localMarkets[0];
  const settle=(...entries)=>run({kind:'settle',id:'pit',expectedRevision:book().operations?.revision||0,entries});
  const quest=(id,expectedStatus,status)=>run({kind:'quest',id,expectedStatus,status});
  const offer=(id,title,terms)=>run({kind:'quest',id,status:'offered',offererId:'manager',title,description:title,terms});
  const {market:place,row,dock}=story.sites;
  if(!stats.days){
    for(const [id,name,locationId] of [['manager','Roy',place],['dealer','Asha',place],['buyer','Linn',place],['scribe','Faye',dock]]){
      await run({kind:'actor',id,name,locationId,description:'Independent '+id,visible:locationId===place,localFiction:true});
    }
    // Fixed synthetic opening capital, no changes to the hero's purse.
    for(const key of ['manager','dealer','buyer'])actor(key).currency={gp:key==='buyer'?500:0,sp:0,cp:0};
    await run({kind:'market_survey',locationId:place,scale:'city',candidates:[{sellerId:'dealer',trade:'Chandler',item:'Lantern of Revealing'}]});
    for(const [id,name,priceCp,delay,interval] of [['lamp','Lantern of Revealing',32000,0,15],['rope','Rope of Climbing',25000,60,21],
      ['rod','Immovable Rod',30000,180,24],['boots','Boots of Elvenkind',27000,300,28]]){
      await run({kind:'item',id,name,ownerId:'dealer',quantity:1,locationId:delay?dock:place,localFiction:true,description:'Single sourced piece.'});
      await run({kind:'market_list',id:market().id,expectedRevision:market().revision,objectId:id,priceCp,
        effect:'Use the verified 2014 entry for '+name+'.',titleBasis:'Distinct seller-owned stock.',reviewDays:interval,
        ...(delay?{arrival:start+delay*day,route:'Sealed consignment via quay road on the agreed delivery day.'}:{})});
    }
    await run({kind:'undertaking',id:'pit',actorId:'manager',name:'Clay pit',scope:'city',sector:'estate',
      goal:'Supply local potters',constraint:'Inspection and storage',steps:400,effort:400,nextDue:start+day,
      business:{product:'Clay',unitCp:20,wagesCp:10,upkeepCp:5,outputPerDay:3,capacity:60,taxBps:1000,payees:{upkeep:'dealer',tax:'dealer'}}});
    await settle({action:'open',id:'rates',periodDays:90,payEveryDays:30,cycleDays:6,workDays:[1,2,3,4,5],payOnRestDays:false,
      staff:[{actorId:'manager',role:'manager',dailyCp:10}],grades:[{id:'raw',unit:'sack',material:null,perUnit:0}],gates:['inspection']});
    await run({kind:'undertaking',id:'council',actorId:'dealer',name:'Dock repairs committee',scope:'city',sector:'political',
      goal:'Secure votes for pier repairs',constraint:'Requires a quorum',steps:19,effort:20,nextDue:start+18*day,check:{dc:13,modifier:1}});
    await offer('toll','Collect a disputed toll','Demand a levy from ferrymen.');
    await quest('toll','offered','declined');
    await offer('survey','Inspect the dock','Return with the condition of the river steps.');
    await quest('survey','offered','accepted');await quest('survey','accepted','active');
  }
  const travel=async(toId)=>{
    const {minutes}=travelRoute(s,ctx.content,toId);
    await run({kind:'travel',fromId:s.scene.id,toId,minutes,actorIds:[hero],description:'Walk the verified local route.'});
    assert.equal(s.scene.id,toId);
  };
  let prior=store.campaignWork(id).body.plan;
  const end=stats.days+30;
  for(let n=stats.days+1;n<=end;n++){
    if(n%90===44){
      await travel(row);await travel(dock);
      if(n===44){
        await run({kind:'discovery',subject:'actor',id:'scribe',text:'Faye, the pier scribe, introduces herself.'});
        await run({kind:'briefing',id:'vote',speakerId:'scribe'});
        stats.disclosed++;
        await run({kind:'attempt',actorId:hero,description:'Inspect the river steps from the landing.',outcome:'succeeded'});
      }
    }
    if(n%90===49){
      await travel(place);
      if(n===49){
        await run({kind:'dialogue',speakerId:'manager',audienceIds:[hero],statement:'I have received your survey of the river steps.'});
        await quest('survey','active','completed');
        await offer('kiln','Find a replacement kiln site','Identify a site above the flood line before rebuilding.');
      }
    }
    if(n===150){await quest('kiln','offered','accepted');await quest('kiln','accepted','active');}
    if(n===270){
      await quest('kiln','active','failed');
      await offer('pier','Protect the next shipment','Investigate damage to ropes at the wharf.');
    }
    const at=start+n*day;
    game.elapse(s,at-minute(s),ctx);
    let processed=0;
    while(game.dueSchemes(s).length){
      assert.ok(++processed<12,'Review must consume a deadline');
      const due=game.dueSchemes(s)[0];
      assert.equal(due.nextDue,at);
      if(due.id===market().id){
        const m=market(),lot=m.lots.find(l=>l.due===at&&['available','incoming'].includes(l.status));
        const op={kind:'market_review',id:m.id,expectedRevision:m.revision,lotId:lot.id,expectedNextDue:at};
        if(lot.status==='incoming'){
          await run({...op,action:'arrive'},'Quay shipment and title verified.');stats.shipments++;
        }else{
          const choices=[{kind:'reprice',priceCp:lot.priceCp%1000?lot.priceCp-500:lot.priceCp+500}];
          if(lot.id!=='lamp')choices.push({kind:'withdrawal'});
          const result=await run({...op,action:'turnover',pressure:'normal',choices},'Reassess finite consignment at its agreed date.');
          assert.ok(result.roll.face>=1&&result.roll.face<=100);stats.turnovers++;
        }
      }else{
        const event=await run({kind:'review',id:due.id,action:'attempt',expectedNextDue:at,
          nextDue:due.id==='post'?null:at+(due.id==='pit'?1:18)*day},'Scheduled '+due.id+' review.');
        if(due.id==='post'){assert.equal(event.status,'delivered');stats.received++;}
        if(due.id==='council'){
          stats.politicalChecks++;
          if(n===18){
            await run({kind:'news',id:'vote',speakerId:'dealer',locationId:place,sourceEventId:event.eventId,
              channel:'dispatch',statement:'The committee convened to discuss pier repairs.'});
            await run({kind:'dispatch',id:'post',newsId:'vote',recipientId:'scribe',mode:'road',minutes:day});
          }
        }
      }
    }
    if(n===2){
      await run({kind:'attempt',actorId:'manager',description:'Inspection completed.',outcome:'succeeded'});
      await settle({action:'commission',id:'clear',gateId:'inspection',proofId:s.world.events.at(-1).id});
    }
    if(n%30===0){
      const quantity=45,amountCp=quantity*20;
      assert.equal(book().stock,60);
      for(const [fromId,toId,agreement] of [['manager','buyer',{kind:'trade',quantity,itemId:'pit-raw',amountCp}],['buyer','manager',{kind:'exchange',amountCp}]]){
        await run({kind:'relationship',fromId,toId,public:true,disposition:'Agreed clay sale.',agreement});
      }
      await settle({action:'sale',id:'sale-'+n,actorId:'buyer',gradeId:'raw',quantity,amountCp,beforeCp:purseCopper(actor('buyer'))});
      stats.sales++;
      const bills=book().operations.bills.filter(r=>r.dueCp>0&&r.dueDay<=n);
      const balances=new Map();
      const payments=bills.slice(0,-2).map((b,i)=>{
        const who=b.creditorId,beforeCp=balances.get(who)??purseCopper(actor(who));
        balances.set(who,beforeCp+b.dueCp);stats.paidCp+=b.dueCp;
        return {id:'pay-'+n+'-'+i,action:'pay',billId:b.id,beforeCp,amountCp:b.dueCp};
      });
      while(payments.length)await settle(...payments.splice(0,30));
    }
    const plan=planWorld(s,prior,{revision:s.revision},store);
    assert.equal(plan.estates.books[0].balanced,true);
    assert.equal(plan.estates.books[0].operations.closedShifts,n);
    assert.equal(plan.maintenance.brief.due.length,0);
    assert.equal(plan.quests.roster.find(q=>q.id==='toll').status,'declined');
    assert.equal(plan.atlas.brief.here,s.scene.id);
    assert.equal(plan.shops.dealers.length,1);
    assert.equal(purseCopper(s.character),1000);
    assert.equal(s.known.facts.some(f=>f.text?.includes('committee convened')),n>=44);
    stats.days++;stats.checks+=5;
    prior=plan;
  }
  s.pendingDecision='What will you do next at the market?';
  s.revision++;
  store.commit(id,{requestId:request.requestId,expectedRevision:base.revision,state:s,evidence:ctx.evidence,assistant:'Simulated through day '+s.clock.day+'.'});
  const actual=refreshWork(store,id,{now:Date.UTC(2026,0,1+stats.days)});
  assert.equal(actual.body.plan.estates.books[0].account.cashCp,stats.sales*900-stats.paidCp);
  stats.localDays.push(s.clock.day);
  return actual.body.plan;
}
