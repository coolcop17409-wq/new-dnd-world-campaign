// A prepared contact, a physical piece, permission to sell and a sale are
// separate facts. The original tables stay pinned in the source archive.
import {marketOpen, dealerKey, saleReleased} from './market-access.mjs';
import {delayVoyages} from './estate-work.mjs';

const root='trackers/csv/magic-shops/';
export const shopPaths={rules:root+'rules.csv',templates:root+'templates.csv',events:root+'events.csv',
  stock:root+'stock.csv',dealers:root+'dealers.csv'};
const check=(condition,message)=>{if(!condition)throw Object.assign(new Error(message),{code:'INVALID_ACTION'});};
const text=s=>typeof s==='string'&&s.trim().length>0;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const key=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const cite=(op,path)=>op.sourceRefs.some(r=>r.path===path);
const title=op=>text(op.titleBasis)&&text(op.custodyBasis);
const activation=/\b(?:activation|A)\s*\+(\d+)/i;

export function marketTemplates(rows,scale){
  const result=[];
  for(const row of rows){
    const id=/^(R\d+) · (.+)$/.exec(row['Settlement type']);
    if(!id||scale==='village'&&!/village/i.test(id[2]))continue;
    result.push({id:id[1],name:row.Shop,kind:row['Likely customer'],access:row['Ordinary livelihood'],
      item:row['Possible magical connection'].split(' · ')[0],terms:row.Availability});
  }
  return result.sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
}

export function ruralDraw(pool,scale,random){
  const countFace=random(1,101);
  const count=scale==='town'?(countFace<=20?1:countFace<=75?2:3):(countFace<=25?0:countFace<=85?1:2);
  const draws=[];
  let remaining=pool;
  for(let i=0;i<count&&remaining.length;i++){
    const preferred=remaining.filter(r=>['SALE','CONDITION'].includes(r.kind));
    const options=i===0&&preferred.length?preferred:remaining;
    const face=options.length===1?1:random(1,options.length+1);
    const r=options[face-1];
    draws.push({id:r.id,face,sides:options.length});
    remaining=remaining.filter(other=>other.name!==r.name&&other.item!==r.item);
  }
  return {countFace,count,draws};
}

export function prepareMarket(d,op,{market,day,receipt,eventId}){
  check(market&&['city','town','village'].includes(op.scale)&&text(op.accessBasis)&&text(op.economyBasis)&&
    [shopPaths.rules,shopPaths.events,shopPaths.dealers,shopPaths.stock,shopPaths.templates].every(p=>cite(op,p)),
    'Verify locality, access, local trade and all five owning shop tables');
  const place=market.location(op);
  const settlement=place.name,aliases=[settlement,...(place.aliases||[])].map(key);
  const existing=Object.values(d.marketReviews).some(r=>aliases.includes(key(r.raw.Settlement)))||
    Object.values(d.markets).some(l=>aliases.includes(key(l.settlement)))||
    (d.preparedMarkets||[]).some(r=>r.locationId===place.id||aliases.includes(key(r.settlement)))||
    market.read(shopPaths.events).some(r=>aliases.includes(key(r.Settlement)));
  check(key(settlement)&&!/^unassigned/i.test(settlement)&&!existing,'Reuse the existing market, including a prior zero-contact result');
  const record={settlement,locationId:place.id,day,scale:op.scale,eventId,contacts:[]};
  function bind(raw,offset,lot,origin){
    const dealer=raw.Dealer,id=JSON.stringify([settlement,dealer]);
    check(text(dealer)&&positive(offset)&&!d.marketReviews[id],'Invalid seller, offset or duplicate contact');
    record.contacts.push(id);
    d.marketReviews[id]={id,raw:{...raw,Settlement:settlement,Status:'Prepared local contact',
      'Opening day':String(day),'Last review / turnover':String(day),'Next due':String(day+offset)},
      previous:receipt,nextDay:day+offset,origin,lastEvent:eventId};
    if(!lot)return;
    const lotId=JSON.stringify([settlement,dealer,lot.name]);
    check(text(lot.name)&&!d.markets[lotId],'Duplicate or missing local piece');
    const status='Awaiting verified owner and custody';
    d.markets[lotId]={...lot,id:lotId,settlement,dealer,status,quantity:0,origin,lastEvent:eventId,
      raw:{...lot.raw,Settlement:settlement,Dealer:dealer,Status:status,Lot:lot.name,'Units on hand':'0'}};
  }
  if(op.scale==='city'){
    const pack=op.packageId;
    check(/^UNASSIGNED-CITY-(01|0[3-9]|1[01])$/.test(pack)&&text(op.compatibilityBasis)&&
      !d.preparedMarkets?.some(r=>r.packageId===pack),'Choose an unused compatible city package');
    const dealers=Object.values(d.marketReviews).filter(r=>r.raw.Settlement===pack);
    const lots=Object.values(d.markets).filter(l=>l.settlement===pack);
    check(dealers.length===11&&lots.length===10&&lots.every(l=>!l.quantity)&&
      dealers.every(r=>r.nextDay===null&&!r.boundTo),'Require one whole unused package');
    for(const row of dealers){
      const lot=lots.find(l=>dealerKey(l)===row.id);
      const question=row.raw['Review question · preparation'];
      const offset=Number(activation.exec(question)?.[1]);
      check(lot||/commission contact/i.test(row.raw.Status),'Missing prepared lot');
      bind(row.raw,offset,lot,question.split('.')[0]);
      row.boundTo=place.id;
      if(lot)lot.boundTo=place.id;
    }
    record.packageId=pack;
  }else{
    const eligible=op.eligible;
    check(Array.isArray(eligible)&&eligible.every(r=>text(r?.id)&&text(r.fit))&&
      new Set(eligible.map(r=>r.id)).size===eligible.length,'Freeze distinct locally suitable templates and their access evidence');
    const ids=new Set(eligible.map(r=>r.id));
    const pool=marketTemplates(market.read(shopPaths.templates),op.scale).filter(r=>ids.has(r.id));
    check(pool.length===ids.size&&pool.every(r=>text(r.name)&&text(r.item)&&text(r.terms)),'Ineligible rural template or wrong settlement scale');
    const result=market.draw(['availability',place.id],{scale:op.scale,eligible},rng=>ruralDraw(pool,op.scale,rng));
    Object.assign(record,result);
    for(const draw of result.draws){
      const t=pool.find(r=>r.id===draw.id);
      const lot=['SALE','CONDITION'].includes(t.kind)?{templateId:t.id,name:t.item,raw:{terms:t.terms},
        sourceRef:d.sourceRefs[shopPaths.templates],priceGp:null}:null;
      bind({Dealer:t.name,'Trade and supply':t.access,'Review question · preparation':t.terms},
        t.kind==='SALE'?21:35,lot,t.id);
    }
  }
  (d.preparedMarkets??=[]).push(record);
  return record;
}

function recordSale(d,lot,sale,quantity,gpToCopper,eventId,preview=false){
  const amountCp=gpToCopper(lot.priceGp)*quantity;
  check(saleReleased(lot)&&text(sale.buyerId)&&sale.buyerId!==d.playerId&&sale.buyerId!==lot.dealer&&
    positive(amountCp)&&sale.amountCp===amountCp&&text(sale.fundsBasis)&&title(sale),
    'Require an open offer, independent funded buyer, exact proceeds, title and handover');
  const dealer=d.marketReviews[dealerKey(lot)];
  if(preview)return;
  dealer.proceedsCp=(dealer.proceedsCp||0)+amountCp;
  check(positive(dealer.proceedsCp),'Seller proceeds overflow');
  lot.lastSale={eventId,buyerId:sale.buyerId,quantity,amountCp,pieceId:lot.pieceId||lot.id};
}

export function stockChange(d,lot,op,gpToCopper,eventId){
  if(!d.sourceRefs?.[shopPaths.dealers])return;
  check(cite(op,lot.sourceRef.path)&&!lot.hold,'Cite the actual lot and resolve any holds first');
  if(op.kind==='independent_sale')recordSale(d,lot,op,-op.delta,gpToCopper,eventId);
  if(op.delta>0)check(!lot.origin&&!lot.pieceId&&!lot.incoming&&!lot.lastSale&&lot.quantity>0,
    'Use market_listing or market_supply for a distinct replacement or empty contact');
}

// Keep the new piece out of stock until its actual arrival. A disruption
// affects only loads already on the identified route. It has no price effect.
export function tradeOperation(d,op,{day,eventId,receipt,gpToCopper,checked}){
  if(op.type==='trade_delay'){
    check(text(op.routeId)&&text(op.disruptionId)&&text(op.accessBasis)&&positive(op.days)&&
      !d.tradeDelays?.some(r=>r.id===op.disruptionId),'Verify one new dated route interruption');
    const affected=[];
    delayVoyages(d,op,day,affected,receipt);
    for(const a of Object.values(d.estates))for(const r of Object.values(a.orders||{})){
      const t=r.transit;
      if(t?.routeId!==op.routeId||t.arrivalDay<day)continue;
      check(cite(op,'data/estate/operational-checkpoint.csv'),'Cite the interrupted order source');
      t.arrivalDay+=op.days;r.nextDay=Math.max(r.nextDay,t.arrivalDay);r.previous=receipt;
      check(r.nextDay<=99999,'Delay outside calendar');
      affected.push(t.loadId);
    }
    for(const l of Object.values(d.markets)){
      const t=l.incoming;
      if(t?.routeId!==op.routeId||t.arrivalDay<day)continue;
      check(cite(op,l.sourceRef.path),'Cite the interrupted supply source');
      if(t.arrivalDay===day)checked.add('supply:'+l.id);
      t.arrivalDay+=op.days;
      check(t.arrivalDay<=99999,'Delay outside calendar');
      t.previous=receipt;affected.push(t.pieceId);
    }
    check(affected.length,'No current shipment uses this route');
    (d.tradeDelays??=[]).push({id:op.disruptionId,day,affected:affected.sort(),eventId});
    return;
  }
  const lot=d.markets[op.lotId];
  check(lot&&cite(op,lot.sourceRef.path)&&title(op)&&!lot.hold&&lot.quantity===0&&text(op.pieceId),
    'Require an empty, identified listing with actual title and custody');
  const delivery=op.type==='market_supply';
  if(delivery&&op.action!=='send'){
    const t=lot.incoming;
    check(t&&op.pieceId===t.pieceId&&t.previous===op.previous&&day>=t.arrivalDay,
      'Shipment is early, stale or already resolved');
    checked.add('supply:'+lot.id);
    if(op.action==='delay'){
      check(positive(op.arrivalDay)&&op.arrivalDay>day&&op.arrivalDay<=99999,'Require actual later arrival');
      t.arrivalDay=op.arrivalDay;t.previous=receipt;return;
    }
    check(['receive','lost'].includes(op.action),'Resolve the actual consignment');
    delete lot.incoming;
    if(op.action==='lost')return;
    check(marketOpen(d,lot),'A closed seller cannot receive stock');
    lot.priceGp=t.priceGp;
  }else{
    check(marketOpen(d,lot)&&!lot.incoming&&!(d.pieces||[]).includes(op.pieceId)&&
      !Object.hasOwn(d.markets,op.pieceId)&&positive(gpToCopper(op.priceGp))&&text(op.ownerApproval),
      'Verify active seller, distinct piece and authorized positive price');
    (d.pieces??=[]).push(op.pieceId);
    if(delivery){
      check(text(op.routeId)&&text(op.supplierId)&&positive(op.arrivalDay)&&op.arrivalDay>day&&op.arrivalDay<=99999,
        'Require an identified supplier, route and future delivery date');
      lot.incoming={pieceId:op.pieceId,routeId:op.routeId,supplierId:op.supplierId,priceGp:op.priceGp,
        arrivalDay:op.arrivalDay,previous:receipt};
      return;
    }
    lot.priceGp=op.priceGp;
  }
  Object.assign(lot,{quantity:1,pieceId:op.pieceId,status:'Open owner-authorized sale',lastEvent:eventId,
    titleBasis:op.titleBasis,custodyBasis:op.custodyBasis});
}

// Both imported and new worlds use the same odds and fixed outcome order.
// Ownership and feasibility have to be checked by the respective adapter.
export const turnoverChances=Object.freeze({normal:35,obstacle:20,funded:55,deadline:55});
export const turnoverWeights=Object.freeze({sale:5,withdrawal:2,move:2,reprice:1});
export function drawTurnover(t,rng){
  const choices=Object.keys(turnoverWeights).filter(k=>t.choices.some(c=>c.kind===k));
  const chance=turnoverChances[t.pressure],total=choices.reduce((s,k)=>s+turnoverWeights[k],0);
  const face=rng(1,101);
  if(face>chance)return {face,chance,outcome:'unchanged'};
  const choice=choices.length===1?null:rng(1,total+1);
  let roll=choice||1;
  const outcome=choices.find(k=>(roll-=turnoverWeights[k])<=0);
  return {face,chance,choice,total,outcome};
}

export function turnover(d,op,{market,gpToCopper,eventId}){
  const t=op.turnover,lot=d.markets[t.lotId];
  check(market&&op.outcome==='acted'&&!op.uncertain&&cite(op,shopPaths.rules)&&lot&&cite(op,lot.sourceRef.path)&&
    dealerKey(lot)===op.dealerId&&marketOpen(d,lot)&&saleReleased(lot)&&lot.quantity===1&&
    positive(gpToCopper(lot.priceGp)),'Only review a current single open offer after resolving actual commitments');
  check(Object.hasOwn(turnoverChances,t.pressure)&&text(t.pressureBasis),'Establish one documented pressure before the draw');
  check(Array.isArray(t.choices)&&t.choices.length&&new Set(t.choices.map(c=>c.kind)).size===t.choices.length,
    'Fix distinct feasible outcomes before turnover');
  for(const c of t.choices){
    check(Object.hasOwn(turnoverWeights,c.kind)&&title(c),'Identify each feasible owner and custody change');
    if(c.kind==='sale')recordSale(d,lot,c,1,gpToCopper,eventId,true);
    if(c.kind==='reprice')check(text(c.ownerApproval)&&positive(gpToCopper(c.priceGp))&&
      gpToCopper(c.priceGp)!==gpToCopper(lot.priceGp),'Verify revised asking terms');
    if(c.kind==='move'){
      const to=d.marketReviews[c.toDealerId];
      check(to&&to.id!==op.dealerId&&to.raw.Settlement===lot.settlement&&
        marketOpen(d,{dealer:to.raw.Dealer,settlement:lot.settlement})&&
        !d.markets[JSON.stringify([lot.settlement,to.raw.Dealer,lot.name])],'Verify a different local custodian without a duplicate lot');
    }
  }
  const result=market.draw(['turnover',op.dealerId,op.previous],t,rng=>drawTurnover(t,rng));
  const c=t.choices.find(c=>c.kind===result.outcome);
  d.marketReviews[op.dealerId].lastTurnover={...result,lotId:lot.id,eventId};
  if(!c)return;
  if(c.kind==='reprice')lot.priceGp=c.priceGp;
  else{
    if(c.kind==='sale')recordSale(d,lot,c,1,gpToCopper,eventId);
    if(c.kind==='move'){
      const dealer=d.marketReviews[c.toDealerId].raw.Dealer;
      const id=JSON.stringify([lot.settlement,dealer,lot.name]);
      d.markets[id]={...lot,id,dealer,lastEvent:eventId,custodyBasis:c.custodyBasis,titleBasis:c.titleBasis,
        origin:lot.id,raw:{...lot.raw,Dealer:dealer}};
    }
    lot.quantity=0;
    lot.status=c.kind==='sale'?'Sold':c.kind==='move'?'Transferred':'Withdrawn';
  }
  lot.lastEvent=eventId;
}
