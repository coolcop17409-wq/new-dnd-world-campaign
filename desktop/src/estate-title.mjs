import {isDeepStrictEqual} from 'node:util';
import {currentOffer} from './market-access.mjs';
import {replayingLegacy} from './domain-activity.mjs';

// Keep the title on the same living record as its books. A missing operating
// agreement is different from a zero-cost, fully commissioned enterprise.
export const TITLE_GUIDE='On every actual player acquisition of an estate or business, record the deed in the same turn without asking for bookkeeping. A fact, physical paper or currency effect cannot convey title. Verify the present owner and exact public relationship agreement {kind:"trade",itemId:"deed-<id>",quantity:1,amountCp}. For a going concern use its living id, establishing its verified undertaking.business and any detailed accounts first. Only for an unlisted holding without established operations include property:{name,category:"estate"|"business",locationId} in that trade. Then record_fiction {kind:"deed",id,priceCp,beforeCp,sellerBeforeCp} with sellerId for unlisted holdings. For an accepted grant use amountCp and priceCp 0 and omit both purses. Never infer consent or transfer on an offer. Later start a held property by undertaking with the same id, name, on-site operator and verified business terms. Never assume authority, staff, revenue or backdated shifts.';

const key=name=>name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export const sameSite=(living,id,name,site)=>living?.owners.some(o=>
  o.id!==id&&(o.title||o.business)&&o.locationId===site&&key(o.name)===key(name));

export function validatePropertyOffer(ctx,e,h){
  const {keys,need,safeId,integer,text,knownLocation}=h;
  const a=e.agreement,p=a.property;
  keys(p,['name','category','locationId'],['name','category','locationId']);
  const id=a.itemId?.startsWith?.('deed-')?a.itemId.slice(5):null;
  need(ctx.modern&&!ctx.state.sourceImport&&e.public&&e.toId===ctx.state.character.id&&
    a.kind==='trade'&&safeId(id)&&a.quantity===1&&integer(a.amountCp,0,100000000)&&
    text(p.name,120)&&['estate','business'].includes(p.category)&&safeId(p.locationId)&&knownLocation(p.locationId),
    'Require the present owner’s public, exact deed offer for a named property at an established location.');
  const living=ctx.state.world.living;
  need(!living?.owners.some(o=>o.id===id)&&!sameSite(living,id,p.name,p.locationId),
    'Use the existing property identity and accounts. Never recreate a holding.');
}

export function offeredTitles(state){
  const offers=[];
  for(const q of Object.values(state.world?.localAgreements||{})){
    if(q.kind!=='trade'||q.withId!==state.character.id||!q.itemId?.startsWith?.('deed-')||!currentOffer(q))continue;
    const id=q.itemId.slice(5);
    const owner=state.world.living?.owners.find(o=>o.id===id);
    const relation=Object.values(state.world.directedRelationships||{}).find(r=>
      r.toId===state.character.id&&r.agreement?.itemId===q.itemId&&r.provenance?.requestId===q.provenance?.requestId&&
      r.provenance?.operationId===q.provenance?.operationId&&currentOffer(r)&&currentOffer(r.agreement));
    if(!relation||!q.property&&!owner?.business)continue;
    offers.push({id,name:q.property?.name||owner.name,sellerId:relation.fromId,priceCp:q.amountCp,unlisted:!!q.property});
  }
  return offers;
}

// A prose check may ask the DM to fix an unsupported claim. It can never
// supply evidence, spend funds, or infer authority from what the player typed.
const asset=/\b(?:estate|business|enterprise|property|manor|holding|farm|sawmill|mill|mine|quarry|vineyard|plantation|bakery|brewery|inn|tavern|warehouse|workshop|forge|shop|storefront|orchard|ranch|fishery|shipyard|company|factory|deed)\b/i;
const conveyed=/\b(?:you(?:['’]ve| have)? (?:now |just )?(?:acquire[d]?|own|inherit(?:ed)?|purchase[d]?|buy|bought|take ownership of|took ownership of|(?:are|become|became) (?:now )?the (?:new )?owner of|(?:are|were) (?:given|granted))|(?:title|ownership)(?: [^.!?]{1,65})? (?:passes|passed|transfers|transferred|is transferred) to you)\b/i;
const yours=/\b(?:(?:is|are) (?:now |finally |officially |legally )*yours|belongs? to you|in your name|signed over to you)\b/i;
export function missingTitle(ctx,text){
  const state=ctx.state;
  if(!text||ctx.ooc||!ctx.modern||state.sourceImport||ctx.evidence?.context&&!ctx.evidence.context.coverage?.estateTitles)return;
  const owners=state.world?.living?.owners||[];
  const owned=owners.filter(o=>o.title?.ownerId===state.character.id||o.business?.ownerId===state.character.id);
  const targets=[...offeredTitles(state),...owners.filter(o=>o.business||o.title)];
  for(const part of text.replace(/[*_]/g,'').split(/[.!;\n]+/)){
    const line=key(part);
    if(!line||line.includes('?')||/\b(?:if|unless|would|could|might|once you|suppose|rumou?r|claims?|reportedly|not yet)\b/.test(line))continue;
    const match=conveyed.exec(line);
    if(!match&&!yours.test(line))continue;
    const subject=match&&!match[0].endsWith('to you')?line.slice(match.index+match[0].length).split(/\b(?:at|from|inside|in|near|outside|for|by|beside|to|with)\b/)[0]:line;
    const named=targets.filter(o=>o.name&&subject.includes(key(o.name)));
    const type=asset.exec(subject)?.[0];
    if(!named.length&&!type)continue;
    if(/\b(?:room|meal|bed|seat|drink|table|board|lodging|stall|job|shift|key|place) (?:at|in|inside|by|near)\b|\b(?:estate|shop|inn|tavern|farm|business|mine|warehouse) (?:key|room|horse|cart|tools?|supplies|license|permit|receipts?|records?|map|equipment)\b/.test(subject))continue;
    if(named.length?named.every(o=>owned.some(a=>a.id===o.id)):owned.some(o=>
      o.title?.eventId?.startsWith(ctx.request?.requestId+':')||key(o.name).includes(type)||o.title?.category===type))continue;
    return 'No verified title supports this acquisition. For an actually authorized transfer, complete record_fiction deed against the exact current owner agreement now, then finish_turn. Never substitute a fact or extra payment. Otherwise correct the claim and leave the choice open.';
  }
}

export async function conveyTitle(service,ctx,args,e,h,{owner,scheme,now,save,independent,eventId}){
  const {need,keys,integer,safeId,awake,authorize,money,setMoney,provenance}=h;
  const {world,character:player,scene}=ctx.state,site=scene.locationId||scene.id;
  const fields=['kind','id','priceCp'];
  if(!owner)fields.push('sellerId');
  if(e.priceCp!==0)fields.push('beforeCp','sellerBeforeCp');
  keys(e,fields,fields);
  const b=owner?.business;
  need(owner?b&&scheme?.resolver==='living-world'&&owner.status==='waiting'&&owner.nextDue===scheme.nextDue&&
    owner.nextDue>now&&owner.locationId===site:!scheme&&safeId(e.sellerId),
    'Use an active enterprise with settled reviews or a new unlisted title. Never replace existing title.');
  const actor=independent(owner?.actorId??e.sellerId);
  const quote=world.localAgreements?.[actor.id+':trade'];
  const relation=world.directedRelationships?.[actor.id+'->'+player.id];
  const property=quote?.property;
  need(awake(actor)&&!actor.absent&&actor.present!==false&&!actor.defeated&&actor.locationId===site&&awake(player)&&
    (owner?b.ownerId===actor.id&&!property:property&&relation?.public)&&
    (replayingLegacy(ctx)||currentOffer(quote)&&currentOffer(relation)&&currentOffer(relation.agreement)&&
      relation.agreement.kind==='trade'&&relation.agreement.itemId===quote.itemId&&relation.agreement.quantity===1&&
      relation.agreement.amountCp===quote.amountCp&&isDeepStrictEqual(property,relation.agreement.property)&&
      relation.provenance?.requestId===quote.provenance?.requestId&&relation.provenance?.operationId===quote.provenance?.operationId)&&
    quote?.itemId==='deed-'+e.id&&quote.quantity===1&&quote.withId===player.id&&quote.sourceLocationId===site&&quote.amountCp===e.priceCp,
    'A present current owner must agree to the exact title price and continued stewardship.');
  if(!owner){
    validatePropertyOffer(ctx,relation,h);
    owner={type:'property',id:e.id,name:property.name,locationId:property.locationId,sector:'estate',scope:'local',
      actorId:player.id,status:'held',nextDue:null,provenance:provenance(ctx,args,true)};
  }
  const paid=e.priceCp!==0;
  if(paid)need(integer(e.priceCp,1,100000000)&&money(player)===e.beforeCp&&e.beforeCp>=e.priceCp&&money(actor)===e.sellerBeforeCp&&
    e.sellerBeforeCp+e.priceCp<=10000000000,'Verify both purses and price before conveying title.');
  else need(relation.public===true,'A grant requires the actual owner’s public agreement.');
  const terms=b?'retaining the current steward, stock, cash and liabilities.':'without starting operations or authorizing expenses.';
  await authorize(service,ctx,args,'mechanical-resolution',
    (paid?'Purchase ':'Accept the grant of ')+owner.name+' for '+e.priceCp+' cp, '+terms,
    b?{...e,currentAccounts:structuredClone(b)}:{...e,property:structuredClone(property)});
  if(paid){
    setMoney(player,e.beforeCp-e.priceCp);
    setMoney(actor,e.sellerBeforeCp+e.priceCp);
  }
  delete world.localAgreements[actor.id+':trade'];
  if(b)b.ownerId=player.id;
  else world.living.owners.push(owner);
  owner.title={eventId,ownerId:player.id,fromId:actor.id,at:now,priceCp:e.priceCp,
    category:property?.category??(owner.sector==='estate'?'estate':'business')};
  const summary='Acquired '+owner.name+(paid?' for '+e.priceCp+' cp':' by grant')+
    (b?' with its current account and obligations.':'. No operations have been authorized.');
  ctx.state.known.facts.push({id:eventId,sourceEventId:eventId,text:summary,certainty:'observed'});
  return save(owner,{ownerId:player.id,priceCp:e.priceCp,summary},false,false);
}
