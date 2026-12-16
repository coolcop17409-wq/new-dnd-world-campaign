// Read-only reconciliation for the verified Blackthorn journal. No forecast,
// new bill, payment, title change or newly inferred opening gross margin.
const scale=10n**16n;
const cpPerUnit=scale/100n;
const requireValue=(ok,why)=>{if(!ok)throw Error(why);};
const amount=value=>{
  if(value==='')return 0n;
  const m=String(value??0).trim().replace(/^(-?)\./,'$10.').match(/^(-?)(\d+)(?:\.(\d{1,16}))?$/);
  requireValue(m,'Unknown amount or unsupported register precision.');
  return BigInt(m[1]+m[2]+(m[3]||'').padEnd(16,'0'));
};
const copper=n=>{
  const cp=Number(n<0n?-((-n+cpPerUnit/2n)/cpPerUnit):(n+cpPerUnit/2n)/cpPerUnit);
  requireValue(Number.isSafeInteger(cp),'Account total out of range.');
  return cp;
};
const sum=(rows,key)=>rows.reduce((a,x)=>a+amount(x[key]),0n);
const carrowId='OPEN-BLACKTHORN-carrow-unpaid-gp-D230';
export const closeConfig='data/estate/blackthorn-tax-config.json';
const ownerPins={agreement:'ea78b0384826967901f244cfbd8e2787b0d50b6c',taxRule:'893b18ca220ab4a9696a48ef59288964c5000c76'};

function overhead(rows,first,last){
  let total=0n;
  const days=new Set();
  for(const row of rows){
    const from=Math.max(first,Number(row.from_day)),to=Math.min(last,Number(row.through_day||last));
    requireValue(row.estate==='Blackthorn'&&row.unit==='day'&&Number.isSafeInteger(from)&&Number.isSafeInteger(to),'Verify effective dates and rate units.');
    if(to<from)continue;
    total+=BigInt(to-from+1)*amount(row.rate_gp);
    for(let d=from;d<=to;d++)days.add(d);
  }
  requireValue(days.size===last-first+1,'Missing operating rates.');
  return copper(total);
}

export function reconcileBlackthorn(account,legs,rates,opening,config){
  const through=account.coverage?.calendar_through;
  requireValue(account.id==='Blackthorn'&&account.enabled&&Number.isSafeInteger(through)&&through>=230&&through<=99999&&
    config?.source_period_id==='TAX-59'&&config.source_checkpoint_day===230&&config.source_opening_day===182&&
    config.source_liability_id==='OPEN-BLACKTHORN-rolling-tax-unpaid-gp-D230'&&
    config.source_taxable_base_gp==='723.70'&&config.tax_rate==='0.10','Verify the operator, period and opening checkpoint.');
  const rows=legs.filter(r=>r.estate==='Blackthorn'&&r.status?.trim().toLowerCase()==='posted');
  requireValue(rows.every(r=>Number.isSafeInteger(Number(r.effective_day))&&r.event_id)&&
    new Set(rows.map(r=>r.event_id)).size===rows.length,'Verify unique dated Blackthorn postings.');
  const actual=rows.filter(r=>Number(r.effective_day)>230&&Number(r.effective_day)<=through);
  const periods=[];
  for(let start=59;start<=through;start=start===59?272:start+90){
    const due=start===59?272:start+90,first=Math.max(start,231),last=Math.min(through,due-1);
    const id='TAX-'+start,billId=start===59?config.source_liability_id:'BT-'+id;
    const lines=actual.filter(r=>+r.effective_day>=first&&+r.effective_day<=last&&
      !['routine_accrual','tax_adjustment','tax_assessment','tax_payment'].includes(r.event_type.toLowerCase()));
    const managementCp=overhead(rates.filter(r=>r.type==='Payroll'&&r.cost_family==='Management'),first,last);
    const upkeepCp=overhead(rates.filter(r=>r.type==='Upkeep'),first,last);
    const income=sum(lines,'income_delta_gp'),expenses=sum(lines,'expense_delta_gp');
    const baseCp=copper(income-expenses+(start===59?amount(config.source_taxable_base_gp):0n)-BigInt(managementCp+upkeepCp)*cpPerUnit);
    const assessmentCp=Number((BigInt(Math.max(0,baseCp))+5n)/10n);
    const payments=actual.filter(r=>r.liability_id===billId&&['tax_payment','liability_payment'].includes(r.event_type));
    const paidCp=-copper(sum(payments,'liability_delta_gp'))||0;
    const bookedCp=account.obligations[billId]?.balanceCp??null;
    periods.push({id,billId,due,through:last,closed:last===due-1,incomeCp:copper(income),expensesCp:copper(expenses),
      managementCp,upkeepCp,baseCp,assessmentCp,paidCp,bookedCp,matched:bookedCp!=null&&assessmentCp-paidCp===bookedCp});
  }
  const openingRow=opening.find(r=>r.liability_id===carrowId&&r.estate==='Blackthorn');
  requireValue(openingRow&&account.obligations[carrowId],'Missing Carrow checkpoint.');
  const postings=actual.filter(r=>r.liability_id===carrowId);
  const payments=postings.filter(r=>['liability_payment','carrow_payment'].includes(r.event_type));
  requireValue(payments.every(r=>amount(r.cash_delta_gp)===amount(r.liability_delta_gp)&&amount(r.cash_delta_gp)<0n),
    'Check the actual remittance and matching reduction.');
  const paidCp=-copper(sum(payments,'liability_delta_gp'))||0;
  const unpaidCp=copper(amount(openingRow.opening_amount_gp)+sum(postings,'liability_delta_gp'));
  const carrow={shareBps:300,throughDay:5533,capCp:290000,excludedDepositCp:10000,openingUnpaidCp:copper(amount(openingRow.opening_amount_gp)),
    paidSinceCheckpointCp:paidCp,unpaidCp,matched:unpaidCp===account.obligations[carrowId].balanceCp,
    grossCarry:null,reason:'Preserve posted adjustments. A rounded payable does not establish the exact historical production margin or remaining lifetime cap.'};
  return {through,periods,carrow,ownerPins,matched:carrow.matched&&periods.every(p=>p.matched),readOnly:true};
}
