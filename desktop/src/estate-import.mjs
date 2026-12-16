// Applies only to the selected local import. Routine source amounts are not
// defaults for any other property. Mirrors automation/routine_accruals.py.
export const RATE_SOURCE='data/estate/blackthorn-rates.csv';
const check=(condition,message)=>{if(!condition)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const scale=10n**16n; // both verified repeating gp/day rates have 16 decimal places
const round=raw=>Number((raw*100n+scale/2n)/scale);
export function routineAccrual(rates,day){
  check(Number.isSafeInteger(day)&&day>0,'Use an actual whole day.');
  let management=0n,production=0n,upkeep=0n,today=0n;
  const seen=new Set();
  for(const r of rates){
    if(!['Payroll','Upkeep'].includes(r.type)||r.unit?.toLowerCase()!=='day')continue;
    const start=Number(r.from_day),stop=r.through_day?Number(r.through_day):day;
    check(r.estate==='Blackthorn'&&r.rate_id&&!seen.has(r.rate_id)&&/^\d+(\.\d{1,16})?$/.test(r.rate_gp)&&
      Number.isSafeInteger(start)&&start>=1&&Number.isSafeInteger(stop)&&(!r.through_day||stop>=start),'Unsupported register precision, identity or date.');
    seen.add(r.rate_id);
    const [whole,fraction='']=String(r.rate_gp).split('.');
    const amount=BigInt(whole)*scale+BigInt(fraction.padEnd(16,'0'));
    const active=start<=day&&day<=stop;
    if(r.type==='Upkeep'){
      upkeep+=amount*BigInt(Math.max(0,Math.min(stop,day)-start+1));
      if(active)today+=amount;
    }else if(active){
      if(r.cost_family==='Management')management+=amount;
      else production+=amount;
    }
  }
  const totals={managementCp:round(management),productionCp:round(production),upkeepCp:round(upkeep)-round(upkeep-today)};
  check(management>0n&&production>0n&&today>0n&&Object.values(totals).every(Number.isSafeInteger),'No complete active Blackthorn rate set for this day.');
  return totals;
}

const ids={managementCp:'BT-PAYROLL-MANAGEMENT',productionCp:'BT-PAYROLL-PRODUCTION',upkeepCp:'BT-UPKEEP'};
export const routineLiability=id=>Object.values(ids).includes(id);

// Material consumption, product mix and the tax / Carrow bridge must never be
// inferred from a salaried day. Hold unallocated production wages separately.
export function postRoutine(account,op,eventId,priorTransactions,currentOps,readRates){
  check(account.id==='Blackthorn'&&account.enabled&&op.outcome==='closed'&&
    op.sourceRefs.some(r=>r.path===RATE_SOURCE)&&op.routine==='from-register'&&typeof readRates==='function',
    'Use a reconciled Blackthorn close and cite the verified rate register.');
  const day=op.closedThroughDay;
  const routineCp=routineAccrual(readRates(),day);
  const duplicate=x=>x.type==='estate_post'&&x.kind==='incur_expense'&&x.accountId===account.id&&routineLiability(x.referenceId);
  check(!currentOps.some(duplicate)&&!Object.values(priorTransactions).some(row=>
    row.original.operations.some(x=>duplicate(x)&&Number(/^D(\d+)/.exec(x.at||row.at)?.[1])>=day)),
    'This payroll or upkeep may already be posted. Reconcile before the next close.');
  check(!Object.hasOwn(account.routine||{},day),'Duplicate routine closure.');
  for(const [key,id] of Object.entries(ids)){
    const cp=routineCp[key];
    check(Number.isSafeInteger(cp)&&cp>=0,'Require computed whole-copper rates.');
    const bill=account.obligations[id]||={accountId:account.id,balanceCp:0,sourceIds:[]};
    check(bill.accountId===account.id&&Array.isArray(bill.sourceIds),'Unreconciled routine creditor.');
    bill.balanceCp+=cp;bill.sourceIds.push(eventId);account.liabilitiesCp+=cp;
    if(key!=='productionCp')account.expenseCp+=cp;
    check([bill.balanceCp,account.liabilitiesCp,account.expenseCp].every(Number.isSafeInteger),'Imported estate balance overflow.');
  }
  (account.routine||={})[day]={...routineCp,eventId,allocation:'production labor pending separate inventory or idle allocation'};
}

export const SHIFT_SOURCES=['reports/blackthorn-operations.json','reports/estate-ledger.json',
  'data/estate/events.csv','data/estate/operational-checkpoint.csv'];
export const importedBoundaries={
  enabled:'Exact existing obligations, proven expenses, settlement, accepted receivables and advances, shared-mandate transfers. A verified Blackthorn workday may use estate_review routine from-register. Add repeatShiftDay only for actual identical six-grade production or maintenance with an unchanged prior-week roster.',
  held:'Use estate_order for indexed finite contracts, estate_labor and estate_fleet for verified workers and voyages, and civic_tax for district filings. Corporate profit tax, Carrow and historical reservations stay separate. No automatic certification, consent or payment.'
};

function fixed4(value){
  const m=/^(-?)(\d+)(?:\.(\d{0,4})0*)?$/.exec(String(value));
  check(m,'Unverified stock precision. Keep this source-owned posting unresolved.');
  const n=Number(m[2])*10000+Number((m[3]||'').padEnd(4,'0'));
  check(Number.isSafeInteger(n),'Unsupported stock quantity.');
  return m[1]?-n:n;
}
const cpOf=ticks=>Math.floor((ticks+50)/100);
const sum=(rows,key)=>rows.reduce((s,r)=>s+fixed4(r[key]),0);

// Read the original, unrounded valuation and the separate vendor register.
// Never use the report’s rounded copper stock amount as a fresh cost basis.
export function importShiftSources(read){
  const [ops,ledger,events,roster]=SHIFT_SOURCES.map(read);
  check(ops?.status==='PASS'&&ledger?.status==='PASS'&&ledger.event_ids_unique===true,
    'Require both reconciled opening reports.');
  const coverage=ledger.accounting_coverage?.Blackthorn?.calendar_through;
  const invoices=events.filter(r=>r.estate==='Blackthorn'&&r.liability_id==='BT-NONLABOR');
  check(invoices.every(r=>r.status==='posted'&&Number(r.effective_day)<=coverage),
    'Nonlabor carry includes a non-posted or open-day event.');
  const supplier=sum(invoices,'liability_delta_gp');
  return {ops,ledger,invoices,roster,coverage,supplier};
}

// Share the opening valuation with postShift even when a pickup precedes the
// first local production day. Prior allocations stay outside the free pool.
export function tradeGrade(account,inventoryId,grade,source){
  const {ops,ledger,supplier}=source;
  const original=ops.on_site[grade],actual=ledger.estates.Blackthorn.inventory_items[inventoryId];
  check(account.id==='Blackthorn'&&original&&actual?.verification_status==='verified'&&
    ledger.accounting_coverage.Blackthorn.cutoff===account.coverage.cutoff&&
    fixed4(original.quantity_t)===fixed4(actual.book_quantity)&&
    cpOf(fixed4(original.cost_gp))===cpOf(fixed4(actual.on_site_cost_basis_gp))&&
    fixed4(actual.eligible_to_ship_quantity)===fixed4(actual.book_quantity)-fixed4(actual.reserved_quantity)&&
    fixed4(actual.in_transit_quantity)===0,'Unreconciled grade, reservation, or prior shipment.');
  const goods=account.production||={supplierTicks:supplier,grades:{}};
  const item=goods.grades[inventoryId]||={grade,quantityTicks:fixed4(original.quantity_t),costTicks:fixed4(original.cost_gp),
    units:'0.0001 tonnes and 0.0001 gp'};
  item.openingReservedTicks??=fixed4(actual.reserved_quantity);
  item.reservedTicks??=0;
  item.status='Opening reservations protected. Local releases require separate buyer quality clearance.';
  return item;
}

// Reuse only an explicitly verified identical shift, including the previous
// shift's per-grade labor rounding. Never copy sales, decisions, tax or cash.
export function postShift(account,op,source,eventId){
  const {ops,ledger,invoices,roster,coverage,supplier}=source;
  const ref=op.repeatShiftDay,day=op.closedThroughDay;
  const sameWeekday=Number.isSafeInteger(ref)&&day>coverage&&ref<=coverage&&ref>coverage-7&&(day-ref)%7===0;
  check(sameWeekday&&account.coverage.calendar_through===coverage&&account.coverage.cutoff===ledger.accounting_coverage.Blackthorn.cutoff&&
    SHIFT_SOURCES.every(path=>op.sourceRefs.some(r=>r.path===path)),
    'Only repeat the verified equivalent day of the last complete seven-day source window. Cite both reports, estate events and operational checkpoint.');
  const sourceDay=roster.find(r=>r.record_type==='Work outcome'&&r.status==='Performed'&&Number(r.day)===ref&&
    op.prerequisiteRefs.some(x=>x.path===SHIFT_SOURCES[3]&&x.eventId===r.record_id));
  check(sourceDay&&op.authority.kind==='rules_consequence'&&!op.uncertain,
    'Use a verified roster prerequisite and confirmed matching capacity. Changed or uncertain shifts require custom reconciliation.');
  const posting=account.routine[day],rows=ops.events.filter(r=>r.day===ref);
  const lots=rows.filter(r=>r.operation_type==='Produce'),idle=rows.filter(r=>r.operation_type==='Idle labor');
  check(sum([...lots,...idle],'production_labor_gp')===posting.productionCp*100,
    'The actual grade labor costs no longer match the staff register.');
  if(idle.length===1&&!lots.length){
    check(fixed4(idle[0].loss_idle_gp)===posting.productionCp*100,'Unsupported idle labor allocation.');
    account.expenseCp+=posting.productionCp;
    check(Number.isSafeInteger(account.expenseCp),'Idle period overflow.');
    Object.assign(posting,{allocation:'maintenance',repeatShiftDay:ref,sourceIds:[idle[0].event_id]});
    return;
  }
  const originals=invoices.filter(r=>Number(r.effective_day)===ref&&r.event_type==='work_accrual');
  check(lots.length===6&&new Set(lots.map(r=>r.product_grade)).size===6&&!idle.length&&originals.length===1&&
    originals[0].reference_id===sourceDay.record_id,'Missing verified six-grade production and supplier accrual. Never infer a shift.');
  const supplierCost=fixed4(originals[0].liability_delta_gp);
  const payable=account.obligations['BT-NONLABOR'];
  // Sub-copper remainder stays distinct from copper received or paid. Reuse
  // it only while the outstanding balance still reconciles exactly.
  const goods=account.production||={supplierTicks:supplier,grades:{}};
  check(payable?.accountId===account.id&&payable.balanceCp===cpOf(goods.supplierTicks)&&supplierCost>0,
    'Nonlabor supplier balance changed. Reconcile fractional carry before further grade posting.');
  for(const lot of lots){
    const grade=lot.product_grade;
    const original=ops.on_site[grade];
    const input=ops.ledger_events.find(r=>r.event_id==='BT-OPS-'+lot.event_id);
    const actual=ledger.estates.Blackthorn.inventory_items[input?.inventory_id];
    const quantity=fixed4(lot.on_site_delta_t),cost=fixed4(lot.on_site_delta_gp);
    check(original&&actual&&Object.hasOwn(ops.on_site,grade)&&input?.event_type==='blackthorn_production'&&
      quantity>0&&cost>0&&quantity===fixed4(input.quantity_delta)&&cost===fixed4(input.inventory_cost_delta_gp)&&
      cost===fixed4(lot.production_labor_gp)+fixed4(lot.nonlabor_cost_gp)&&
      fixed4(original.quantity_t)===fixed4(actual.book_quantity)&&cpOf(fixed4(original.cost_gp))===cpOf(fixed4(actual.on_site_cost_basis_gp)),
      'The pinned grade, opening stock or cost bridge does not reconcile.');
    const item=goods.grades[input.inventory_id]||={grade,quantityTicks:fixed4(original.quantity_t),costTicks:fixed4(original.cost_gp),
      units:'0.0001 tonnes and 0.0001 gp',status:'book stock only, no additional certification or release of reservations'};
    item.quantityTicks+=quantity;item.costTicks+=cost;
    check(Number.isSafeInteger(item.quantityTicks)&&Number.isSafeInteger(item.costTicks),'Unsupported stock balance.');
  }
  goods.supplierTicks+=supplierCost;
  const change=cpOf(goods.supplierTicks)-payable.balanceCp;
  payable.balanceCp+=change;account.liabilitiesCp+=change;payable.sourceIds.push(eventId);
  check([goods.supplierTicks,payable.balanceCp,account.liabilitiesCp].every(Number.isSafeInteger),'Supplier balance overflow.');
  Object.assign(posting,{allocation:'capitalized',repeatShiftDay:ref,sourceIds:lots.map(r=>r.event_id),
    stockCostTicks:sum(lots,'on_site_delta_gp'),supplierCostTicks:supplierCost,supplierDeltaCp:change});
}
