import {createHash} from 'node:crypto';
import {ruralDraw,turnoverWeights,turnoverChances,drawTurnover} from './market-life.mjs';
import {currentOffer} from './market-access.mjs';
import {canSpeak,canHear} from './knowledge-boundaries.mjs';

const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0,32);
const day=1440;
const available=lot=>lot.status==='available'||lot.status==='incoming';
const npcHere=(actor,location)=>actor?.locationId===location&&!actor.absent&&actor.present!==false&&!actor.dead&&!actor.defeated&&actor.hp?.current!==0;
export const marketEvent=kind=>['market_survey','market_list','market_review','market_buy'].includes(kind);
export function marketQuote(state,seller,agreement){
  if(agreement?.kind!=='trade')return;
  return state.world.localMarkets?.find(m=>m.sellerId===seller&&m.lots.some(l=>l.id===agreement.itemId&&l.status==='available'))?.revision;
}

export const MARKET_GUIDE=`Fresh campaign markets only. Read campaign_record_read world/localMarkets and world/marketSurveys. For magic inquiries first reuse existing terms including empty results. Inspect real local sources, trade, access, title and 2014 item effects. Never buy from an inquiry. No inherited properties, balances, inventory, or automatic enchantments. Use record_fiction:
market_survey {kind,locationId,scale:city|town|village,candidates:[{sellerId,trade,item}]}. Once at a visited location with verified sourceRefs. Establish plausible independent local NPCs first, private if unknown. Use 1-8 distinct candidates. Host draws town/village contacts. City contacts need real access. Selection grants no stock.
market_list {kind,id,expectedRevision,objectId,effect,priceCp,titleBasis,reviewDays,arrival?,route?}. id is selected market id. A unique existing sourced object with quantity 1 and seller title moves into the market. Cite its actual source. For an incoming piece supply future absolute arrival minute and actual route from its present remote site. Open sale reviews every 14-28 campaign days. A private listing is not disclosure. Give 2–5 options if supported.
market_review {kind,id,expectedRevision,lotId,expectedNextDue,action:turnover|hold|arrive|withdraw}. At earliest actual due only. For turnover add pressure:normal|obstacle|funded|deadline and feasible choices array of {kind:sale,buyerId}, {kind:withdrawal}, {kind:move,toId}, {kind:reprice,priceCp}. Document evidence in basis. An outside sale needs an independent present funded buyer. Move requires another selected local seller and actual title transfer. For hold add retryAt and document the obstacle. Never reroll. Arrive only after verified transit, otherwise hold.
market_buy {kind,id,expectedRevision,lotId,amountCp,beforeCp}. Require seller's prior public relationship trade agreement to player with itemId=lotId, quantity=1, exact amountCp. Seller present and buyer explicitly authorized. Preserve effect and source, verify activation separately.`;

export async function resolveLocalMarket(service,ctx,args,e,h){
  const {keys,need,text,safeId,integer,actorById,awake,present,record,authorize,money,setMoney}=h;
  const s=ctx.state,w=s.world,now=s.clock.day*day+s.clock.minute,here=s.scene.locationId||s.scene.id;
  const eventId=ctx.request.requestId+':'+args.operationId;
  const npc=id=>{const a=actorById(s,id);need(a&&a!==s.character&&!s.party.some(p=>p.id===id),'Use an independent local dealer or customer.');return a;};
  const local=(w.localMarkets??=[]),history=(w.marketHistory??=[]);
  need(ctx.modern&&!s.sourceImport&&!ctx.ooc&&!history.some(r=>r.eventId===eventId),'Use the owning market and a fresh local event.');
  const write=(result,privateToDM=true,preparationOnly=false)=>{
    history.push({eventId,at:now,basis:args.basis,sources:[...args.sourceRefs],...result});
    return record(ctx,args,{kind:e.kind,...result},e.kind,{privateToDM,preparationOnly});
  };
  // Bind eligibility and all potential consequences before the first die.
  // Changing the tool call ID cannot change the roll for a given predecessor.
  function random(subject,choices,actorId){
    const key='shop-'+hash(subject);
    service.store.receipt(ctx.id,ctx.request.requestId,key,{subject,choices},()=>({frozen:true}));
    let n=0;
    return (start,end)=>{
      const name=key+'-'+(++n);
      return service.draw({...ctx,openDMOperationId:name},name,name,{actorId,sides:end-start,visibility:'dm'}).faces[0]+start-1;
    };
  }
  function schedule(m){
    const scheme=w.schemes.find(r=>r.id===m.id);
    const next=m.lots.filter(available).map(l=>l.due);
    m.nextDue=next.length?Math.min(...next):null;
    const update={id:m.id,resolver:'local-market',actorId:m.sellerId,objective:'Review seller stock, terms and custody',
      nextDue:m.nextDue,status:m.nextDue===null?'resolved':'waiting'};
    if(scheme){need(scheme.resolver==='local-market','Market identity conflict.');Object.assign(scheme,update);}
    else w.schemes.push(update);
    m.revision++;
  }
  if(e.kind==='market_survey'){
    const fields=['kind','locationId','scale','candidates'];keys(e,fields,fields);
    const surveys=(w.marketSurveys??=[]);
    need(here===e.locationId&&safeId(here)&&args.sourceRefs.length&&['city','town','village'].includes(e.scale)&&
      !surveys.some(r=>r.locationId===here),'Use actual local access, verified sources and the existing survey, including a prior empty result.');
    need(Array.isArray(e.candidates)&&integer(e.candidates.length,1,8),'Identify 1–8 credible sellers.');
    const pool=e.candidates.map(c=>{
      keys(c,['sellerId','trade','item'],['sellerId','trade','item']);
      const a=npc(c.sellerId);
      need(npcHere(a,here)&&text(c.trade,240)&&text(c.item,160)&&!local.some(m=>m.sellerId===a.id),'Check actual local seller and trade.');
      const id='market-'+hash([here,a.id]);
      need(!w.schemes.some(r=>r.id===id),'Existing scheme conflicts with the seller.');
      return {id:a.id,name:a.name,item:c.item,trade:c.trade,marketId:id};
    }).sort((a,b)=>a.id.localeCompare(b.id));
    need(new Set(pool.map(c=>c.id)).size===pool.length,'Use each candidate once.');
    const draw=e.scale==='city'?{draws:pool.map(c=>({id:c.id}))}:ruralDraw(pool,e.scale,random(['survey',here],{scale:e.scale,pool},pool[0].id));
    const contacts=draw.draws.map(r=>{
      const c=pool.find(v=>v.id===r.id);
      local.push({id:c.marketId,sellerId:c.id,locationId:here,trade:c.trade,status:'open',lots:[],nextDue:null,revision:0,tillCp:0});
      return {id:c.marketId,sellerId:c.id};
    });
    surveys.push({locationId:here,scale:e.scale,pool,draw,contacts,eventId,at:now});
    return write({locationId:here,contacts,draw},true,true);
  }
  const m=local.find(x=>x.id===e.id),seller=npc(m?.sellerId);
  need(m?.status==='open'&&m.revision===e.expectedRevision,'Verify current dealer and stock revision.','STALE_RESOURCE');
  const base=['kind','id','expectedRevision'];
  if(e.kind==='market_list'){
    const required=[...base,'objectId','effect','priceCp','titleBasis','reviewDays'];
    keys(e,[...required,'arrival','route'],required);
    const item=w.objects?.find(x=>x.id===e.objectId),incoming=e.arrival!==undefined;
    need(npcHere(seller,m.locationId)&&item?.quantity===1&&item.ownerId===seller.id&&item.sourceReferences?.some(r=>args.sourceRefs.includes(r))&&
      !local.some(shop=>shop.lots.some(l=>l.id===item.id))&&text(e.effect,1000)&&text(e.titleBasis,500)&&integer(e.priceCp,1,100000000)&&
      integer(e.reviewDays,14,28),'Require verified seller title, a distinct sourced piece, terms and review interval.');
    need(incoming?integer(e.arrival,now+1,now+365*day)&&text(e.route,500)&&item.locationId!==m.locationId:
      item.locationId===m.locationId&&e.route===undefined,'Verify the actual route, destination and earliest delivery.');
    const lot={id:item.id,name:item.name,effect:e.effect,item,titleBasis:e.titleBasis,priceCp:e.priceCp,reviewDays:e.reviewDays,
      status:incoming?'incoming':'available',due:incoming?e.arrival:now+day*e.reviewDays,eventId,...(incoming?{arrival:e.arrival,route:e.route}:{})};
    w.objects.splice(w.objects.indexOf(item),1);m.lots.push(lot);schedule(m);
    return write({id:m.id,lotId:lot.id,status:lot.status,due:lot.due},true,!incoming);
  }
  const lot=m.lots.find(l=>l.id===e.lotId&&available(l));
  need(lot,'Select a current piece.');
  const transfer=(buyer)=>{
    need(Array.isArray(buyer.inventory)&&!buyer.inventory.some(x=>x.id===lot.id)&&integer(m.tillCp+lot.priceCp),'Check inventory, custody and proceeds.');
    const balance=money(buyer);
    need(balance>=lot.priceCp,'Actual funds are required.');
    setMoney(buyer,balance-lot.priceCp);
    m.tillCp+=lot.priceCp;
    buyer.inventory.push({id:lot.id,name:lot.name,kind:'goods',quantity:1,equipped:false,description:lot.effect,ownerId:buyer.id,
      custody:'carried',titleEventId:eventId,source:'Local dealer',sourceReferences:structuredClone(lot.item.sourceReferences)});
    lot.status='sold';lot.buyerId=buyer.id;
  };
  if(e.kind==='market_buy'){
    const fields=[...base,'lotId','amountCp','beforeCp'];keys(e,fields,fields);
    const player=s.character,quote=w.localAgreements?.[seller.id+':trade'],live=w.directedRelationships?.[seller.id+'->'+player.id];
    need(!s.combat&&here===m.locationId&&npcHere(seller,here)&&present(s,seller)&&canSpeak(seller)&&canHear(player)&&awake(player)&&
      lot.status==='available'&&m.nextDue>now&&money(player)===e.beforeCp&&e.beforeCp>=lot.priceCp&&e.amountCp===lot.priceCp&&
      currentOffer(quote)&&quote.marketRevision===m.revision&&quote.withId===player.id&&quote.itemId===lot.id&&
      quote.quantity===1&&quote.amountCp===lot.priceCp&&quote.sourceLocationId===here&&live?.public&&currentOffer(live)&&currentOffer(live.agreement)&&
      live.provenance.requestId===quote.provenance.requestId&&live.provenance.operationId===quote.provenance.operationId,
      'Require current public seller terms, exact balances and both parties at the counter.');
    await authorize(service,ctx,args,'mechanical-resolution','Buy '+lot.name+' for '+lot.priceCp+' cp from '+seller.name+'. An inquiry is not authority.',
      {...e,buyerId:player.id,sellerId:seller.id,quote:quote.provenance});
    transfer(player);schedule(m);delete w.localAgreements[seller.id+':trade'];
    return write({id:m.id,lotId:lot.id,buyerId:player.id,amountCp:e.amountCp,itemName:lot.name},false);
  }
  const required=[...base,'lotId','expectedNextDue','action'];
  keys(e,[...required,'choices','pressure','retryAt'],required);
  need(seller&&lot.due===m.nextDue&&e.expectedNextDue===m.nextDue&&m.nextDue<=now&&service.dueSchemes(s)[0]?.id===m.id,
    'Resolve only the earliest due dealer review.','SCHEME_REVIEW_REQUIRED');
  const due=m.nextDue;
  let outcome=e.action,roll=null;
  if(e.action==='hold'){
    need(integer(e.retryAt,now+1,now+56*day)&&!e.choices&&!e.pressure,'Document a real obstacle and a future retry.');
    lot.due=e.retryAt;
  }else{
    need(npcHere(seller,m.locationId)&&awake(seller),'The dealer is unavailable. Document the hold.');
    if(e.action==='arrive'){
      need(lot.status==='incoming'&&now>=lot.arrival&&args.sourceRefs.length,'Verify actual transit and receipt.');
      lot.status='available';lot.item.locationId=m.locationId;lot.due=now+day*lot.reviewDays;
    }else{
      need(lot.status==='available'&&['turnover','withdraw'].includes(e.action),'Resolve commitments before turnover.');
      let selected;
      if(e.action==='turnover'){
        need(Object.hasOwn(turnoverChances,e.pressure)&&Array.isArray(e.choices)&&e.choices.length&&new Set(e.choices.map(c=>c.kind)).size===e.choices.length,
          'Fix pressure and distinct feasible outcomes before the draw.');
        for(const c of e.choices){
          need(Object.hasOwn(turnoverWeights,c.kind),'Unsupported outcome.');
          const fields=['kind',...({sale:['buyerId'],move:['toId'],reprice:['priceCp'],withdrawal:[]})[c.kind]];keys(c,fields,fields);
          if(c.kind==='sale'){
            const buyer=npc(c.buyerId);
            need(buyer!==seller&&npcHere(buyer,m.locationId)&&awake(buyer)&&Array.isArray(buyer.inventory)&&!buyer.inventory.some(i=>i.id===lot.id)&&
              money(buyer)>=lot.priceCp&&integer(m.tillCp+lot.priceCp),'An independent buyer needs funds and access.');
          }
          if(c.kind==='reprice')need(integer(c.priceCp,1,100000000)&&c.priceCp!==lot.priceCp,'Verify the changed asking price.');
          if(c.kind==='move'){
            const target=local.find(x=>x.id===c.toId);
            need(target&&target!==m&&target.status==='open'&&target.locationId===m.locationId&&npcHere(npc(target.sellerId),m.locationId),
              'Verify the receiving dealer and custody transfer.');
          }
        }
        const rng=random(['turnover',m.id,lot.id,due],{pressure:e.pressure,choices:e.choices},seller.id);
        roll={...drawTurnover(e,rng),choices:e.choices};
        outcome=roll.outcome;
        selected=e.choices.find(c=>c.kind===outcome);
      }
      lot.due=now+day*lot.reviewDays;
      if(outcome==='sale')transfer(npc(selected.buyerId));
      if(outcome==='withdrawal'||outcome==='withdraw'){
        lot.status='withdrawn';(w.objects??=[]).push(lot.item);
      }
      if(outcome==='reprice')lot.priceCp=selected.priceCp;
      if(outcome==='move'){
        const target=local.find(x=>x.id===selected.toId);
        lot.status='moved';
        target.lots.push({...structuredClone(lot),item:{...lot.item,ownerId:target.sellerId},eventId,titleBasis:args.basis,status:'available'});
        schedule(target);
      }
    }
  }
  schedule(m);
  return write({id:m.id,lotId:lot.id,due,outcome,roll,nextDue:m.nextDue,status:lot.status,priceCp:lot.priceCp});
}
