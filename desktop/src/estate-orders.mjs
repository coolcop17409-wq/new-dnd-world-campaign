// Prospective continuation of indexed, signed finite orders. Never parse an
// instruction in a narrative note into an automatic action or payment.
import {tradeGrade, SHIFT_SOURCES} from './estate-import.mjs';

export const orderPath=SHIFT_SOURCES[3];
export const economyPolicy='campaign/continuity/rules-estate-economy.md';

// Independent calendar checks. Existing wage obligations retain their own
// dates even if they straddle this six-day operating cycle.
export function attachCivicCalendar(domains,policy){
  const tower=domains.estates['Western Customs Tower'];
  if(tower&&policy?.includes('D356-WT-OPERATING-SCHEDULE-001')&&policy.includes('60 cycles/year')&&
     policy.includes('Days90,180,270,360'))tower.civicSchedule={cycle:6,quarter:90,year:360,source:economyPolicy};
}
export function civicAgenda(account,day){
  const s=account.civicSchedule;
  if(!s||!Number.isSafeInteger(day)||day<=0||day%s.cycle!==0)return;
  return {day,cycle:1+Math.floor(((day-1)%s.year)/s.cycle),quarterClose:day%s.quarter===0,yearClose:day%s.year===0,
    source:s.source,checks:['Actual staff work and unpaid wages','Public maintenance, direct costs, service use and collections',
      ...(day%s.quarter?[]:['Account-specific business credits, resident income and final retail filings']),
      ...(day%s.year?[]:['Annual reconciliation and actual harvest assessments only'])]};
}
const check=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{code:'INVALID_ACTION'});};
const text=v=>typeof v==='string'&&v.trim().length>0;
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>whole(n)&&n>0;
const shares=(n,k,total)=>Number((BigInt(n)*BigInt(k)+BigInt(total)/2n)/BigInt(total));
const lines={
  Miregate:['storage','mill','market','berth'],
  Reedbed:['bay','bench','full','dock','handling-match'],
  'Old Distributary Fort':['OF-RETURN'],
  'Western Customs Tower':['WT-STORAGE','WT-STALL','WT-WAGON','WT-MANIFEST','broker'],
  'Silverward Crossing':['hall','tether'],
  Blackthorn:['rough','dressed']
};
const stone={rough:['BT-STOCK-ROUGH-STONE','Rough stone'],dressed:['BT-STOCK-DRESSED-STONE','Dressed stone']};

function opening(account,id,records,gpToCopper) {
  const c=account.coverage,recordId=id+'-'+c.partial_day;
  const row=records.get(recordId);
  check(account.enabled&&row?.estate===account.id&&row.record_type==='Customer order disposition'&&
    row.status.startsWith('Signed;')&&positive(Number(row.day))&&Number(row.day)<=c.partial_day,'Missing or ambiguous signed disposition');
  const v=JSON.parse(row.source_and_limits);
  check(v.id===id&&v.estate===account.id&&lines[account.id]?.includes(v.line)&&
    text(v.owner)&&text(v.terms)&&Array.isArray(v.days)&&v.days.length&&
    v.days.every((d,i)=>positive(d)&&(!i||d===v.days[i-1]+1))&&
    [v.days.at(-1),v.days.at(-1)+1].includes(v.end)&&v.end>=c.partial_day&&
    c.partial_day===c.calendar_through+1,'Invalid identity, schedule or owner');
  const feeCp=gpToCopper(v.fee);
  check(positive(feeCp)&&Number(v.fee)===feeCp/100,'Unverified fee');
  const shipment=account.id==='Blackthorn';
  if(shipment) check(v.terms==='.5t '+v.line+', pickup'&&v.days.length===1,'Unverified pickup terms');
  const nightly=['storage','bay'].includes(v.line);
  const referenceId=id+(nightly?'-STORAGE':'-TRADE');
  const performed=v.days.filter(day=>day<=c.calendar_through).length;
  const earnedCp=nightly?shares(feeCp,performed,v.days.length):0;
  const bill=account.receivables[referenceId];
  check((!nightly||v.days.length===7)&&(earnedCp?bill?.balanceCp===earnedCp&&!bill.classification:!bill),
    'Opening service charges do not match the ledger');
  const retentionId=c.intake_retention_already_resolved?.[id]||null;
  if(retentionId)check(records.get(retentionId)?.estate===account.id,'Missing intake decision');
  return {id,recordId,previous:recordId,line:v.line,owner:v.owner,terms:v.terms,days:v.days,end:v.end,
    retentionId,referenceId,feeCp,earnedCp,openingEarnedCp:earnedCp,collectedCp:0,performed,nightly,
    status:shipment?'booked':performed?'in_service':'booked',nextDay:v.days[performed]??v.end,
    ...(shipment?{quantityTicks:5000,acceptedTicks:0,reservedTicks:0,clearedTicks:0,loads:[]}:{}),
    openingCustody:performed||retentionId?'Check existing customer custody. Do not repeat intake.':'Verify actual intake.'};
}

export function indexOrders(domains,roster,gpToCopper){
  const accounts=Object.values(domains.estates).filter(a=>a.coverage?.open_order_ids?.length);
  if(!accounts.length)return;
  const records=new Map(),counts=new Map();
  for(const a of accounts)for(const id of a.coverage.open_order_ids)counts.set(id,(counts.get(id)||0)+1);
  for(const r of roster||[])records.set(r.record_id,records.has(r.record_id)?null:r);
  const coverage=domains.orderCoverage={indexed:0,held:0};
  for(const a of accounts){
    a.orders={};
    const changed=Object.values(domains.receipts).some(r=>r.original.operations.some(op=>
      op.accountId===a.id&&op.type==='estate_post'&&['earn_receivable','collect_receivable','customer_advance','earn_advance'].includes(op.kind)));
    for(const id of a.coverage.open_order_ids){
      try{
        check(text(id)&&!Object.hasOwn(Object.prototype,id)&&counts.get(id)===1,'Duplicate order identity');
        check(!changed&&a.review?.closedThroughDay===a.coverage.calendar_through,
          'Reconcile earlier local business activity before adopting this order');
        const order=opening(a,id,records,gpToCopper);
        a.orders[id]=order;
        coverage.indexed++;
      }catch(error){
        coverage.held++;
        domains.gaps.push({domain:'order:'+id,reason:error.message});
      }
    }
  }
  if(coverage.indexed)domains.capabilities.push('finite-order-continuation');
}

export function scheduledOrders(account,day){
  return Object.values(account.orders||{}).filter(r=>r.nextDay!==null&&r.nextDay<=day)
    .sort((a,b)=>a.nextDay-b.nextDay||a.id.localeCompare(b.id))
    .map(({id,nextDay,status,previous,owner,line,retentionId})=>({id,nextDay,status,previous,owner,line,retentionId}));
}

export function ownsReference(domains,ref){
  return Object.values(domains.estates).some(a=>Object.values(a.orders||{}).some(r=>r.referenceId===ref||r.id===ref));
}

// All legs use the same account and invoice as the imported opening. Money
// is recognized separately from tender. Failed or duplicate steps roll back
// with the parent domain transaction.
export function postOrder(domains,op,{receipt,eventId,at,post,readShift,allocateService}){
  const a=domains.estates[op.accountId],r=a?.orders?.[op.orderId],action=op.action;
  check(a?.enabled&&r&&r.id===op.orderId&&r.previous===op.previous&&r.nextDay!==null,
    'Unknown, finished or stale order');
  check((a.site?[orderPath,economyPolicy].every(path=>op.sourceRefs.some(s=>s.path===path)):
    op.sourceRefs.some(s=>s.path===orderPath&&s.eventId===r.recordId))&&
    op.prerequisiteRefs?.length&&text(op.custodyBasis),'Cite the exact order disposition, prerequisites and current custody');
  const today=Math.floor(at/1440),day=op.day;
  check(positive(day)&&day>a.review.closedThroughDay&&day<=today&&day>=(r.lastDay||0)&&
    (day===today||day+1===today&&at%1440===0),'Use the actual open day or its midnight close');
  check(whole(op.beforeCashCp)&&op.beforeCashCp===a.cashCp&&
    (a.receivables[r.referenceId]?.balanceCp??0)===r.earnedCp-r.collectedCp,'Stale cash or order receivable');
  const leg=(kind,amountCp)=>post(domains,{...op,kind,amountCp,referenceId:r.referenceId},eventId);
  const earn=to=>{
    check(whole(to)&&to>=r.earnedCp&&to<=r.feeCp,'Earnings exceed signed terms');
    if(to>r.earnedCp)leg('earn_receivable',to-r.earnedCp);
    r.earnedCp=to;
  };
  if(action==='defer'){
    check(day>=r.nextDay&&positive(op.nextDay)&&op.nextDay>day&&op.nextDay<=99999&&text(op.obstruction),
      'A missed appointment requires an actual obstruction and a dated retry');
    r.nextDay=op.nextDay;
    r.obstruction=op.obstruction;
  }else if(action==='collect'){
    check(r.status==='accepted'&&positive(op.amountCp)&&op.amountCp<=r.earnedCp-r.collectedCp&&text(op.tenderId)&&
      !(domains.tenders||[]).includes(op.tenderId),'Require distinct actual tender against an accepted invoice');
    leg('collect_receivable',op.amountCp);
    (domains.tenders??=[]).push(op.tenderId);
    r.collectedCp+=op.amountCp;
    if(r.collectedCp===r.feeCp){r.status='paid';r.nextDay=null;}
    else r.nextDay=day+1;
  }else if(action==='lost'){
    check(!r.earnedCp&&!r.performed&&!r.reservedTicks&&!r.transit&&!r.retentionId&&text(op.releaseBasis),
      'Reconcile accrued work, custody and reservations before closing a lost order');
    if(a.site&&['goods-producer','farm'].includes(a.site.template))a.site.reserved-=r.units;
    r.status='lost';r.nextDay=null;
  }else if(r.quantityTicks){
    check(SHIFT_SOURCES.every(path=>op.sourceRefs.some(s=>s.path===path))&&typeof readShift==='function',
      'Cite the stock, valuation, event and order sources');
    const item=tradeGrade(a,...stone[r.line],readShift());
    const q=op.quantityTicks;
    check(positive(q)&&q<=r.quantityTicks-r.acceptedTicks,'Invalid load in 0.0001 tonnes');
    if(action==='reserve'){
      check(q<=item.quantityTicks-item.openingReservedTicks-item.reservedTicks&&
        q+r.reservedTicks+(r.transit?.quantityTicks||0)<=r.quantityTicks-r.acceptedTicks,
        'Insufficient unallocated stock or remaining order');
      item.reservedTicks+=q;r.reservedTicks+=q;
    }else if(action==='clear'){
      check(q<=r.reservedTicks-r.clearedTicks&&text(op.inspectionId)&&
        !(a.inspections||[]).includes(op.inspectionId),'Require a new buyer-grade inspection of reserved stock');
      (a.inspections??=[]).push(op.inspectionId);
      r.clearedTicks+=q;
    }else if(action==='dispatch'){
      check(!r.transit&&day>=r.nextDay&&q<=r.clearedTicks&&text(op.loadId)&&text(op.routeId)&&
        positive(op.arrivalDay)&&op.arrivalDay>=day&&op.arrivalDay<=99999&&
        (op.arrivalDay===day||text(op.amendedTerms))&&
        !Object.values(a.orders).some(o=>o.loads?.includes(op.loadId)),
        'Verify pickup date, quality clearance, unique load and any amended delivery terms');
      const costTicks=shares(item.costTicks,q,item.quantityTicks);
      item.quantityTicks-=q;item.costTicks-=costTicks;item.reservedTicks-=q;
      r.reservedTicks-=q;r.clearedTicks-=q;r.loads.push(op.loadId);
      r.transit={loadId:op.loadId,quantityTicks:q,costTicks,routeId:op.routeId,arrivalDay:op.arrivalDay};
      r.status='in_transit';r.nextDay=op.arrivalDay;
    }else if(action==='release'){
      check(q<=r.reservedTicks&&text(op.releaseBasis),'Release only an authorized on-site reservation');
      item.reservedTicks-=q;r.reservedTicks-=q;r.clearedTicks=Math.min(r.clearedTicks,r.reservedTicks);
    }else{
      const t=r.transit;
      check(['accept','return'].includes(action)&&t&&t.loadId===op.loadId&&q===t.quantityTicks&&
        day>=r.nextDay&&text(op.releaseBasis),'Require actual arrival and disposition of this exact shipment');
      if(action==='return'){
        item.quantityTicks+=q;item.costTicks+=t.costTicks;
      }else{
        r.acceptedTicks+=q;
        earn(shares(r.feeCp,r.acceptedTicks,r.quantityTicks));
        const before=a.soldCostTicks||0;
        a.soldCostTicks=before+t.costTicks;
        check(whole(a.soldCostTicks),'Cost overflow');
        a.expenseCp+=shares(a.soldCostTicks,1,100)-shares(before,1,100);
        check(whole(a.expenseCp),'Expense overflow');
        r.soldCostTicks=(r.soldCostTicks||0)+t.costTicks;
      }
      delete r.transit;
      r.status=r.acceptedTicks===r.quantityTicks?'accepted':'booked';
      r.nextDay=r.status==='accepted'?day+1:day;
    }
    if(!r.transit&&r.status!=='accepted')r.status=r.clearedTicks?'cleared':r.reservedTicks?'reserved':'booked';
    check([r.reservedTicks-r.clearedTicks,item.quantityTicks-item.reservedTicks-item.openingReservedTicks,item.costTicks].every(whole),
      'Stock or reservation mismatch');
  }else if(action==='perform'){
    check(day>=r.nextDay&&r.performed<r.days.length&&text(op.capacityBasis)&&text(op.slotId)&&
      !(a.workSlots?.[day]||[]).includes(op.slotId),'Verify the next shift, entrusted goods, staff and unused capacity slot');
    if(a.site||r.end>r.days.at(-1))check(day<today,'An overnight service must actually finish before posting.');
    if(day!==r.days[r.performed])check(text(op.amendedTerms),'Delayed work needs a revised customer agreement');
    allocateService(a,r,op);
    a.workSlots??={};(a.workSlots[day]??=[]).push(op.slotId);
    r.performed++;
    if(r.nightly)earn(shares(r.feeCp,r.performed,r.days.length));
    r.status=r.performed===r.days.length?'awaiting_release':'in_service';
    r.nextDay=a.site||r.days[r.performed]!==undefined?day+1:day+r.end-r.days.at(-1);
  }else{
    check(action==='accept'&&r.status==='awaiting_release'&&day>=r.nextDay&&text(op.releaseBasis),
      'Finish all actual shifts and confirm buyer acceptance at release');
    if(a.site&&['goods-producer','farm'].includes(a.site.template)){
      check(a.site.stock>=r.units&&a.site.reserved>=r.units,'Reconcile goods before handover.');
      a.site.stock-=r.units;a.site.reserved-=r.units;
    }
    earn(r.feeCp);
    r.status='accepted';r.nextDay=day+1;
  }
  r.previous=receipt;r.lastDay=day;r.custodyBasis=op.custodyBasis;
  if(action!=='defer')delete r.obstruction;
}
