// Only the host can pair an imported stock posting with two actual purses,
// an authoritative quote and the inventory/title transfer in the same turn.
import {createHash} from 'node:crypto';
import {applyDomainTransaction,campaignStamp,gpToCopper} from './campaign-domains.mjs';
import {copperPurse,purseCopper} from './purse.mjs';
import {marketOpen,currentOffer,dealerKey,saleReleased} from './market-access.mjs';
import {canHear,canSpeak} from './knowledge-boundaries.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,24);
const normalize=value=>String(value||'').trim().toLowerCase();
const stockPath='trackers/csv/magic-shops/stock.csv';

export function saleTerms(lot,domains={}){
  const tradeItemId='lot-'+digest(lot.id);
  let unitCp=null;
  try{unitCp=gpToCopper(lot.priceGp);}catch{/* Missing terms must not make inspection fail. */}
  return {tradeItemId,unitCp,eligibleForQuote:saleReleased(lot)&&lot.quantity>0&&unitCp>0&&marketOpen(domains,lot)};
}

export function quoteVersion(domains,agreement) {
  if (!domains || agreement?.kind!=='trade') return;
  const lot=Object.values(domains.markets).find(row=>'lot-'+digest(row.id)===agreement.itemId);
  if (!lot) return;
  const dealer=domains.marketReviews[dealerKey(lot)];
  return digest(JSON.stringify([lot.id,lot.priceGp,lot.quantity,lot.status,lot.lastEvent,dealer?.previous,dealer?.lastEvent]));
}

export async function resolveMarketPurchase(service,ctx,args,event,h) {
  const {keys,need,integer,actorById,awake,present,authorize,record}=h;
  const fields=['kind','lotId','sellerId','quantity','amountCp','beforeStock','beforeCp','sellerBeforeCp'];
  keys(event,fields,fields);
  const state=ctx.state,d=state.campaignDomains,player=state.character;
  const lot=d?.markets?.[event.lotId],seller=actorById(state,event.sellerId);
  need(state.sourceImport&&d?.playerId===player.id&&lot?.id===event.lotId&&!state.combat,
    'Inspect an existing imported market lot outside combat.');
  const path=lot.templateId?'trackers/csv/magic-shops/templates.csv':stockPath;
  const source=d.sourceRefs[path];
  need(source?.gitBlob&&args.sourceRefs.includes(path)&&source.gitBlob===lot.sourceRef?.gitBlob&&
    lot.sourceRef.path===path,'Cite the pinned market stock record.','SOURCE_REQUIRED');
  const terms=saleTerms(lot,d);
  need(terms.eligibleForQuote&&integer(event.quantity,1,lot.quantity)&&event.beforeStock===lot.quantity&&
    integer(event.amountCp,1)&&event.amountCp===event.quantity*terms.unitCp,
    'Verify sale permission, exact units on hand and the listed total price.','STALE_RESOURCE');
  const here=state.scene.locationId||state.scene.id;
  const known=state.known.locations||[];
  const location=known.find(row=>row.id===here)||state.scene;
  const parent=known.find(row=>row.id===location.parentId);
  const inTown=[state.scene.name,location.name,location.settlement,parent?.name].some(name=>normalize(name)===normalize(lot.settlement));
  const sellerNamed=normalize(seller?.name)===normalize(lot.dealer);
  const sellerOnFile=seller?.marketDealerId===JSON.stringify([lot.settlement,lot.dealer]);
  need(inTown&&(sellerNamed||sellerOnFile)&&seller&&seller!==player&&present(state,seller)&&awake(seller)&&awake(player)&&
    canSpeak(seller)&&canHear(player)&&!seller.defeated&&!player.defeated,'Verify the actual dealer, settlement, capacity and presence of both participants.');
  const quote=state.world.localAgreements?.[seller.id+':trade'];
  const live=state.world.directedRelationships?.[seller.id+'->'+player.id];
  need(currentOffer(quote)&&currentOffer(live)&&currentOffer(live.agreement)&&
    quote.kind==='trade'&&quote.version===quoteVersion(d,quote)&&quote.withId===player.id&&quote.sourceLocationId===here&&quote.itemId===terms.tradeItemId&&
    live.agreement.itemId===quote.itemId&&live.agreement.amountCp===quote.amountCp&&live.agreement.quantity===quote.quantity&&
    quote.amountCp===event.amountCp&&quote.quantity===event.quantity&&live?.public===true&&live.agreement?.kind==='trade'&&
    quote.provenance?.requestId&&quote.provenance?.operationId&&
    live.provenance?.requestId===quote.provenance.requestId&&live.provenance?.operationId===quote.provenance.operationId,
    'An actual disclosed dealer offer for this lot, buyer, price and quantity is required.');
  const buyerBefore=purseCopper(player),sellerBefore=purseCopper(seller);
  need(event.beforeCp===buyerBefore&&event.sellerBeforeCp===sellerBefore&&buyerBefore>=event.amountCp,
    'Inspect both current purses before charging a purchase.','STALE_RESOURCE');
  const payment={buyerId:player.id,sellerId:seller.id,amountCp:event.amountCp,buyerBefore,sellerBefore,
    buyerAfter:buyerBefore-event.amountCp,sellerAfter:sellerBefore+event.amountCp};
  const debit=copperPurse(payment.buyerAfter),credit=copperPurse(payment.sellerAfter);
  const id=ctx.request.requestId+'/'+args.operationId,at=campaignStamp(state.clock);
  const itemId='purchase-'+digest(id);
  const duplicate=Object.values(d.receipts).some(entry=>entry.original?.id?.startsWith(ctx.request.requestId+'/')&&
    entry.original.operations.some(op=>op.kind==='player_purchase'&&op.lotId===lot.id&&op.delta===-event.quantity&&
      op.payment?.amountCp===event.amountCp&&op.payment.sellerId===seller.id));
  need(!duplicate,'This exact purchase has already been applied to this request. Do not charge it again.');
  need(Array.isArray(player.inventory)&&!player.inventory.some(item=>item.id===itemId)&&!d.receipts[id],
    'This transfer is already recorded or the receiving inventory is unavailable.');
  const receipt=quote.provenance.requestId+':'+quote.provenance.operationId;
  const op={type:'market_stock',kind:'player_purchase',lotId:lot.id,before:lot.quantity,delta:-event.quantity,
    payment,itemId,basis:args.basis,sourceRefs:[source],playerSpend:true,
    authority:{kind:'player',evidence:ctx.request.requestId},titleBasis:receipt,custodyBasis:id};
  const transaction={id,expectedRevision:d.revision,at,signals:[],operations:[op],
    acceptedEvent:{id,accepted:true,at,evidence:args.basis}};
  const next=applyDomainTransaction(d,transaction,{pairedPurchase:op});
  const item={id:itemId,definitionId:terms.tradeItemId,name:lot.name,quantity:event.quantity,kind:'goods',equipped:false,
    ownerId:player.id,custody:'carried',titleEventId:id,source:'Market purchase',sourceReferences:[structuredClone(source)]};
  await authorize(service,ctx,args,'mechanical-resolution','Buy '+event.quantity+' '+lot.name+' from '+seller.name+
    ' for exactly '+event.amountCp+' cp. An inquiry or offer does not authorize payment.',
    {...event,itemName:lot.name,buyerId:player.id,sellerName:seller.name,offerEventId:receipt});
  state.campaignDomains=next;
  seller.currency=credit;
  player.currency=debit;
  player.inventory.push(item);
  delete state.world.localAgreements[seller.id+':trade'];
  return record(ctx,args,{kind:event.kind,itemId,itemName:lot.name,quantity:event.quantity,amountCp:event.amountCp,
    fromId:seller.id,toId:player.id,ownership:'carried'},event.kind);
}
