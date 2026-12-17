// Private, prospective Western Customs Tower register. Only the pinned
// district can use these rates. Money remains integer copper throughout.
import {orderPath,economyPolicy} from './estate-orders.mjs';

export const tower='Western Customs Tower',crossing='Silverward Crossing';
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const text=v=>typeof v==='string'&&v.trim().length>0;
const whole=v=>Number.isSafeInteger(v)&&v>=0;
const cp=v=>whole(v)&&v<=1_000_000_000_000;
const round=(n,d)=>Number((n+d/2n)/d);
const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0);
const year=day=>Math.ceil(day/360);
const quarterId=day=>'quarter-'+day;
const evidence=(op,path)=>op.sourceRefs.some(ref=>ref.path===path);
const incomeBands=[[0,0],[5000,500],[15000,1000],[40000,1500],[100000,2000]];
const scale=1_000_000n; // hundredths of copper times basis points
const landBills=new Map([[600,5],[1000,25],[3000,175],[6000,475]]);

export function variancePercent(face){
  check(Number.isInteger(face)&&face>=1&&face<=100,'Require one actual d100 result.');
  return face===1?null:face<=10?95:face<=79?100:face<=95?105:110;
}

function grossTax(amount){
  let tax=0n;
  for(let i=1;i<incomeBands.length;i++){
    const [lower,rate]=incomeBands[i],upper=incomeBands[i+1]?.[0];
    const end=upper&&amount>BigInt(upper)*100n?BigInt(upper)*100n:amount;
    if(end>BigInt(lower)*100n)tax+=(end-BigInt(lower)*100n)*BigInt(rate);
  }
  return tax;
}

// Round the register total once and allocate residual coppers by greatest
// remainder, breaking ties in stable register order (D451-WT-RECEIPTS).
export function assessIncome(rows,face,annual=false){
  const factor=variancePercent(face),den=scale*(annual?1n:4n);
  const parts=rows.map(r=>{
    check(cp(r.annualCp)&&(!r.variable||r.business&&factor!==null),'Only unresolved business profit may vary. Resolve actual losses first.');
    const amount=BigInt(r.annualCp)*BigInt(r.variable?factor:100);
    const gross=grossTax(amount),levy=r.business?amount*500n:0n;
    const credit=gross<levy?gross:levy;
    const total=gross+levy-credit;
    return {id:r.id,billCp:Number(total/den),grossCp:round(gross,den),levyCp:round(levy,den),
      creditCp:round(credit,den),rem:total%den};
  });
  const extra=round(parts.reduce((s,p)=>s+p.rem,0n),den);
  for(const p of [...parts].sort((a,b)=>Number(b.rem-a.rem)).slice(0,extra))p.billCp++;
  return parts.map(({rem,...p})=>p);
}

export function parcelTax(p){
  const bill=landBills.get(p.rentalCp);
  check(bill!==undefined&&text(p.id)&&text(p.payerId)&&typeof p.agricultural==='boolean'&&
    (p.agricultural?p.rentalCp!==600:p.rentalCp===600),'Use a registered taxable parcel and verified rental class.');
  if(!p.agricultural)return bill;
  check(cp(p.yield)&&cp(p.benchmark)&&p.benchmark>0&&text(p.harvestBasis),'Supply actual harvest evidence and local five-year benchmark.');
  if(p.yield*2>=p.benchmark)return bill;
  check(['weather','pest','flood','other'].includes(p.cause),'Document the actual cause of a poor harvest.');
  return p.cause==='other'?bill:round(BigInt(bill)*BigInt(p.yield),BigInt(p.benchmark));
}

export function openDistricts(d,records,policy,gpToCopper){
  const a=d.estates[tower],sw=d.estates[crossing];
  if(sw?.enabled&&records.has('D356-SW-PROFIT-TIMELINE-001'))
    sw.district={census:null,staff:['Hessa'],levy:null,receiptsCp:0};
  if(!a?.enabled||!a.civicSchedule)return;
  try{
    const model=records.get('D356-WT-G2G-TAX-LEDGER-003');
    const prior=records.get('D451-WT-RECEIPTS')?.quarters;
    check(policy.includes('D368-WT-COLLECTION-VARIANCE-001')&&policy.includes('D368-WT-RECONSTRUCTED-TAX-REGISTER-001')&&
      model?.calendar?.days_per_year===360&&model.census?.households===152&&model.no_actual_postings&&
      prior?.length===148&&new Set(prior.map(p=>p.account)).size===148&&records.get('D450-WT-QUARTER')?.conditions_face===81,
      'Verify historical tax register, valuation, census and variance policy.');
    const register=prior.map(r=>{
      const farm=/^farm-\d+$/.test(r.account),trade=/^trade-\d+$/.test(r.account);
      return {id:r.account,annualCp:farm?15000:trade?40000:gpToCopper(r.annual_basis),
        business:farm||trade,variable:farm||trade,priorCp:r.bill_cp};
    });
    const replay=assessIncome(register,81);
    check(sum(replay,'billCp')===68990&&replay.every((p,i)=>p.billCp===prior[i].bill_cp),
      'The previous district filing does not reconcile. Keep the original balances.');
    check(a.review.closedThroughDay>=450&&a.review.closedThroughDay<540&&
      !Object.values(d.receipts).some(r=>r.original.operations.some(o=>o.accountId===tower&&/^WT-TAX-/.test(o.referenceId))),
      'Reconcile existing local tax activity before adopting the register.');
    a.district={census:structuredClone(model.census),staff:register.slice(136,144).map(r=>r.id),receiptsCp:0,designatedCp:0,
      levy:{register,filings:{},nextQuarter:540,importedPeriod:450}};
  }catch(error){d.gaps.push({domain:'civic-tax',reason:error.message});}
}

// The local campaign ruling applies the exemption once to the complete
// succession. Divide only after aggregating verified district valuations.
export const inheritancePolicy={exemptionCp:100000,ratePercent:5};
export function inheritanceTax(valueCp){
  check(cp(valueCp),'Verify the full in-district inheritance value in copper.');
  return round(BigInt(Math.max(0,valueCp-inheritancePolicy.exemptionCp))*BigInt(inheritancePolicy.ratePercent),100n);
}

function succession(d,t,op,day){
  const {successionId,decedentId,payerId,transferDay,assets}=op;
  const valid=v=>text(v)&&v===v.trim()&&v.length<=150&&!Object.hasOwn(Object.prototype,v);
  check([successionId,decedentId,payerId].every(valid)&&op.filingId==='inheritance-'+successionId&&
    decedentId!==payerId&&![payerId,decedentId].some(k=>k.toLowerCase()===d.playerId.toLowerCase())&&
    whole(transferDay)&&transferDay>=356&&transferDay<=day&&op.complete===true&&
    text(op.transferBasis)&&text(op.jurisdictionBasis)&&text(op.valuationBasis),
    'Verify an actual completed succession, district authority, full valuation and liable representative.');
  check(!Object.values(t.filings).some(f=>f.successionId&&
    (f.successionId.toLowerCase()===successionId.toLowerCase()||f.decedentId.toLowerCase()===decedentId.toLowerCase())),
    'An inheritance cannot be assessed or exempted twice for the same estate.');
  check(Array.isArray(assets)&&assets.length&&assets.every(r=>valid(r?.id)&&cp(r.valueCp))&&
    new Set(assets.map(r=>r.id.toLowerCase())).size===assets.length,
    'Use each verified taxable asset once in this succession.');
  const valueCp=sum(assets,'valueCp'),billCp=inheritanceTax(valueCp);
  return {id:op.filingId,successionId,decedentId,transferDay,periodDay:day,valueCp,...inheritancePolicy,
    assets:assets.map(({id,valueCp})=>({id,valueCp})),taxableCp:Math.max(0,valueCp-inheritancePolicy.exemptionCp),
    bills:[{id:payerId,billCp,dueCp:billCp}],dueCp:billCp,nextDay:billCp?op.nextDay:null,
    status:billCp?'assessed':valueCp<=inheritancePolicy.exemptionCp?'exempt':'settled'};
}

export const unrestrictedCash=a=>a.cashCp-(a.district?.inheritanceReserveCp??0);
export function recordDistrictReceipt(a,amount,ref){
  if(!a.district)return;
  const b=a.district;
  if(a.id===tower&&ref.startsWith('WT-LOCAL-inheritance-')){
    b.inheritanceReceiptsCp=(b.inheritanceReceiptsCp||0)+amount;
    b.inheritanceReserveCp=(b.inheritanceReserveCp||0)+amount;
    check(whole(b.inheritanceReceiptsCp)&&unrestrictedCash(a)>=0,'Verify inheritance reserve and actual cash.');
    return;
  }
  b.receiptsCp+=amount;
  check(whole(b.receiptsCp),'District collection overflow.');
  if(a.id===tower)b.designatedCp=round(BigInt(b.receiptsCp),20n);
}

export function civicDue(a,day){
  const t=a.district?.levy;
  if(!t)return [];
  const due=Object.values(t.filings).filter(f=>f.nextDay!==null&&f.nextDay<=day)
    .map(({id,status,nextDay,previous})=>({id,status,nextDay,previous}));
  if((t.retryDay??t.nextQuarter)<=day)due.push({id:quarterId(t.nextQuarter),status:'filing_due',nextDay:t.retryDay??t.nextQuarter});
  return due;
}

function quarterly(t,op){
  const retail=op.retail;
  check(text(op.registerBasis)&&Array.isArray(op.declarations)&&
    new Set(op.declarations.map(r=>r.id)).size===op.declarations.length&&
    ['ordinaryCp','luxuryCp','exemptCp','wholesaleCp'].every(k=>cp(retail?.[k])),
    'Confirm the applicable register, actual annualized earnings and current final retail sales.');
  const declarations=new Map(op.declarations.map(r=>[r.id,r]));
  const rows=t.register.map(p=>{
    const r=declarations.get(p.id);
    if(!r){
      check(op.confirmRegister===true&&op.periodDay%360!==0,'Confirm each missing basis. Annual reconciliation requires actual full-year declarations.');
      return {id:p.id,annualCp:p.annualCp,business:p.business,variable:p.variable};
    }
    check(cp(r.annualCp)&&typeof r.variable==='boolean'&&(!r.variable||p.business&&op.periodDay%360!==0),
      'Only unresolved commercial profit can vary. Report actual year-end figures.');
    declarations.delete(p.id);
    return {id:p.id,annualCp:r.annualCp,business:p.business,variable:r.variable};
  });
  check(!declarations.size,'Unregistered payer. Reconcile changes to the district first.');
  return {rows,retail:structuredClone(retail)};
}

function harvest(t,op){
  check(text(op.harvestId)&&Array.isArray(op.parcels)&&op.parcels.length>0&&op.parcels.length<=136&&
    !Object.values(t.filings).some(f=>f.harvestId===op.harvestId),'One distinct actual harvest or property assessment required.');
  const occupied=new Set(Object.values(t.filings).filter(f=>year(f.periodDay)===year(op.periodDay)).flatMap(f=>f.parcels?.map(p=>p.id)||[]));
  const parcels=op.parcels.map(p=>{
    check(!occupied.has(p.id)&&t.register.some(r=>r.id===p.payerId),'Duplicate annual parcel or unknown landholder.');
    occupied.add(p.id);
    return {id:p.id,payerId:p.payerId,billCp:parcelTax(p)};
  });
  return {harvestId:op.harvestId,parcels};
}

function assessment(t,f){
  if(f.parcels)return f.parcels.map(p=>({id:p.id,payerId:p.payerId,billCp:p.billCp}));
  const annual=f.periodDay%360===0;
  const bills=assessIncome(f.rows,f.face,annual);
  if(annual){
    const prior=Object.values(t.filings).filter(r=>r.rows&&r.periodDay<f.periodDay&&year(r.periodDay)===year(f.periodDay));
    const imported=year(t.importedPeriod)===year(f.periodDay);
    check(prior.length+Number(imported)===3&&prior.every(r=>r.bills),'Reconcile every earlier installment first.');
    for(const [i,p] of bills.entries()){
      p.priorCp=prior.reduce((n,r)=>n+r.bills[i].billCp,imported?t.register[i].priorCp:0);
      p.overassessmentCp=Math.max(0,p.priorCp-p.billCp);
      p.billCp=Math.max(0,p.billCp-p.priorCp);
    }
  }
  const s=f.retail;
  bills.push({id:'retail-register',billCp:round(BigInt(s.ordinaryCp)+3n*BigInt(s.luxuryCp),100n)});
  return bills;
}

// A noncash leg extinguishes only the named outstanding invoice. It never
// creates coin, duplicate wages or a second receipt-based designation.
function reduceBill(a,f,bill,amount,eventId){
  const ref=a.receivables['WT-LOCAL-'+f.id];
  check(ref&&ref.balanceCp===f.dueCp&&amount>0&&amount<=bill.dueCp&&a.receivablesCp>=amount,
    'Reconcile individual and aggregate receivables before reducing a bill.');
  ref.balanceCp-=amount;ref.sourceIds.push(eventId);
  a.receivablesCp-=amount;bill.dueCp-=amount;f.dueCp-=amount;
  if(!f.dueCp){f.status='settled';f.nextDay=null;}
}

function offsetArrears(a,t,f,eventId){
  if(!f.rows||f.periodDay%360!==0)return;
  const earlier=Object.values(t.filings).filter(p=>p.rows&&p.periodDay<f.periodDay&&year(p.periodDay)===year(f.periodDay))
    .sort((x,y)=>x.periodDay-y.periodDay);
  for(const assessed of f.bills){
    if(!assessed.overassessmentCp)continue;
    let remaining=assessed.overassessmentCp;
    for(const p of earlier){
      const bill=p.bills.find(b=>b.id===assessed.id);
      const offset=Math.min(bill.dueCp,remaining);
      if(!offset)continue;
      reduceBill(a,p,bill,offset,eventId);
      bill.adjustedCp=(bill.adjustedCp||0)+offset;
      a.incomeCp-=offset;
      check(whole(a.incomeCp),'Earlier income cannot support this adjustment.');
      remaining-=offset;
    }
    // Already paid excess stays visible for a separate authorized ruling.
    // A credit on one resident cannot reduce another resident's assessment.
    assessed.pendingCreditCp=remaining;
  }
}

function creditWork(d,a,f,op,context){
  const {day,at,eventId,receipt}=context;
  const bill=f.bills?.find(p=>p.id===op.billId);
  const worker=bill?.payerId||bill?.id;
  check(f.status==='assessed'&&bill&&worker!=='retail-register'&&op.workerId===worker&&
    !a.district.staff.includes(worker)&&worker!==d.playerId&&at===(day+1)*1440&&
    text(op.consentBasis)&&text(op.workBasis)&&text(op.rateBasis)&&text(op.tenderId)&&
    !d.tenders?.includes(op.tenderId)&&cp(op.rateCp)&&op.rateCp>0&&op.rateCp<=bill.dueCp,
    'Require completed voluntary work by the billed resident, distinct tender, posted rate and actual consent.');
  for(const site of Object.values(d.estates)){
    check(!site.labor?.shifts[day]?.some(s=>s.worked.includes(worker))&&
      !Object.values(site.fleet?.trips||{}).some(j=>j.crew.some(w=>w.toLowerCase()===worker.toLowerCase())&&
        (j.work.some(s=>s.day===day)||j.status==='underway'||j.status==='booked'&&j.nextDay===day)),
      'This workday is already assigned.');
  }
  reduceBill(a,f,bill,op.rateCp,eventId);
  a.expenseCp+=op.rateCp;
  check(whole(a.expenseCp),'Service expense overflow.');
  (a.labor.shifts[day]??=[]).push({worked:[worker],wages:[],taxCreditCp:op.rateCp,receipt});
  (d.tenders??=[]).push(op.tenderId);
}

export function postCivic(d,op,{day,at,receipt,eventId,post,draw}){
  const a=d.estates[op.accountId],t=a?.district?.levy;
  if(op.action==='census'){
    const c=a?.district;
    check(c&&[tower,crossing].includes(a.id)&&text(op.censusId)&&text(op.countBasis)&&
      whole(op.households)&&whole(op.civilians)&&op.households<=op.civilians&&
      (c.census?.civilians??null)===op.beforeCivilians&&
      (c.census?.households??null)===op.beforeHouseholds&&!c.counts?.includes(op.censusId),
      'Require a new verified local count and the prior site census.');
    (c.counts??=[]).push(op.censusId);
    c.census={day,households:op.households,civilians:op.civilians,censusId:op.censusId};
    return {status:'counted',censusId:op.censusId};
  }
  check(a?.enabled&&a.id===tower&&t&&evidence(op,economyPolicy)&&evidence(op,orderPath)&&
    a.cashCp===op.beforeCashCp&&!Object.hasOwn(op,'face')&&!Object.hasOwn(op,'roll'),
    'Require the verified district, both policy and register pins, current cash and host-only dice.');
  const after=()=>check(Number.isSafeInteger(op.nextDay)&&op.nextDay>day&&op.nextDay<=99999,'Set a real future staffed date.');
  if(op.action==='repair_bill'||op.action==='repair_payment'){
    const b=a.district,ref='WT-MAJOR-REPAIR-'+op.repairId,bill=a.obligations[ref];
    check(text(op.repairId)&&text(op.inspectionBasis)&&text(op.invoiceBasis)&&cp(op.amountCp)&&op.amountCp>0,
      'Identify the inspected major repair and verified contractor invoice.');
    const paying=op.action==='repair_payment';
    if(paying){
      check(bill?.balanceCp>=op.amountCp&&op.beforeReserveCp===b.inheritanceReserveCp&&
        b.inheritanceReserveCp>=op.amountCp&&text(op.tenderId)&&!d.tenders?.includes(op.tenderId),
        'Pay only an outstanding repair invoice from actual inheritance funds.');
      b.inheritanceReserveCp-=op.amountCp;
      (d.tenders??=[]).push(op.tenderId);
    }else check(!bill,'Repair invoice already entered.');
    post(d,{...op,kind:paying?'pay_liability':'incur_expense',referenceId:ref},eventId);
    return {repairId:op.repairId,dueCp:a.obligations[ref].balanceCp,reserveCp:b.inheritanceReserveCp??0};
  }
  const id=op.filingId;
  check(text(id)&&!Object.hasOwn(Object.prototype,id),'Use the actual filing ID.');
  const leg=(kind,amountCp)=>post(d,{...op,kind,amountCp,referenceId:'WT-LOCAL-'+id},eventId);
  let f=t.filings[id];
  if(op.action==='inheritance'){
    check(!f,'Inheritance already filed.');
    f=t.filings[id]=succession(d,t,op,day);
    if(f.dueCp){after();leg('earn_receivable',f.dueCp);}
  }else if(op.action==='defer_filing'){
    check(day>=(t.retryDay??t.nextQuarter)&&id===quarterId(t.nextQuarter)&&text(op.obstruction),
      'Only the due quarterly filing may be held for actual missing evidence.');
    after();t.retryDay=op.nextDay;
    return {filingId:id,status:'awaiting_evidence',nextDay:t.retryDay};
  }else if(op.action==='file'||op.action==='land'){
    const land=op.action==='land';
    check(!f&&(land?op.periodDay===day&&id==='land-'+op.harvestId&&text(op.harvestId):
      op.periodDay===t.nextQuarter&&id===quarterId(t.nextQuarter)&&day>=(t.retryDay??t.nextQuarter)&&
      at>=(t.nextQuarter+1)*1440),'Use one actual harvest or the next completed quarter at its midnight close.');
    after();
    const data=land?harvest(t,op):quarterly(t,op);
    if(!land){t.nextQuarter+=90;delete t.retryDay;}
    f=t.filings[id]={id,periodDay:op.periodDay,status:'filed',nextDay:op.nextDay,...data};
  }else{
    check(f&&f.previous===op.previous&&f.nextDay!==null&&day>=f.nextDay,'Missing, early, stale or settled civic filing.');
    if(op.action==='defer'){
      after();check(text(op.obstruction),'Record the actual collection obstacle.');
      f.nextDay=op.nextDay;f.obstruction=op.obstruction;
    }else if(op.action==='round'||op.action==='resolve_loss'){
      if(op.action==='round'){
        check(f.status==='filed'&&text(op.staffBasis)&&text(op.conditionsBasis)&&typeof draw==='function','Require first staffed round and documented conditions.');
        const shared=op.sharedWith&&t.filings[op.sharedWith];
        if(op.sharedWith)check(shared?.face&&shared.roundDay===day&&!!shared.parcels!==!!f.parcels,
          'Shared conditions must belong to the companion harvest or quarterly round on this date.');
        f.face=shared?.face??draw(id,f,op);
        f.roundDay=day;
        f.status=variancePercent(f.face)===null?'loss_review':'ready';
        f.nextDay=Math.max(day,Math.floor(at/1440));
      }else{
        check(f.status==='loss_review'&&text(op.lossBasis)&&Array.isArray(op.losses),'Require actual disaster findings.');
        const pending=new Map((f.rows||[]).filter(r=>r.variable).map(r=>[r.id,r]));
        for(const loss of op.losses){
          const row=pending.get(loss.id);
          check(row&&cp(loss.annualCp)&&loss.annualCp<=row.annualCp,'Verify affected profit against its frozen basis.');
          Object.assign(row,{annualCp:loss.annualCp,variable:false});pending.delete(loss.id);
        }
        check(!pending.size,'Resolve every variable holding without rerolling.');
        f.status='ready';
      }
      if(f.status==='ready'){
        f.bills=assessment(t,f).map(b=>({...b,dueCp:b.billCp}));
        offsetArrears(a,t,f,eventId);
        f.dueCp=sum(f.bills,'billCp');
        check(whole(f.dueCp),'Invalid aggregate tax amount.');
        if(f.dueCp)leg('earn_receivable',f.dueCp);
        f.status=f.dueCp?'assessed':'settled';f.nextDay=f.dueCp?Math.max(day,Math.floor(at/1440)):null;
      }
    }else if(op.action==='work_credit'){
      check(!f.successionId,'Inheritance proceeds are restricted to reserve or major repairs.');
      creditWork(d,a,f,op,{day,at,eventId,receipt});
      if(f.dueCp){after();f.nextDay=op.nextDay;}
    }else{
      check(op.action==='collect'&&f.status==='assessed'&&text(op.tenderId)&&
        !(d.tenders||[]).includes(op.tenderId)&&Array.isArray(op.payments)&&op.payments.length&&
        new Set(op.payments.map(p=>p.id)).size===op.payments.length,'Require a distinct coin receipt and itemized tenders.');
      for(const p of op.payments){
        const bill=f.bills.find(b=>b.id===p.id);
        check(bill&&cp(p.amountCp)&&p.amountCp>0&&p.amountCp<=bill.dueCp,'Payment exceeds this payer’s outstanding assessment.');
        bill.dueCp-=p.amountCp;
      }
      const amount=sum(op.payments,'amountCp');
      leg('collect_receivable',amount);
      (d.tenders??=[]).push(op.tenderId);
      f.dueCp-=amount;
      if(f.dueCp){after();f.nextDay=op.nextDay;}
      else{f.status='settled';f.nextDay=null;}
    }
  }
  f.previous=receipt;
  return {filingId:id,status:f.status,face:f.face??null,dueCp:f.dueCp??0,nextDay:f.nextDay};
}
