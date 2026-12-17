// A booking reserves capacity. Only confirmed work accrues wages and only
// customer acceptance creates a receivable. No simulation runs on startup.
import {orderPath,economyPolicy} from './estate-orders.mjs';
import {openDistricts,tower,crossing,unrestrictedCash} from './civic-tax.mjs';
import {estateTemplates} from './estate-templates.mjs';

export const assetPath='data/estate/fixed-assets.csv';
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const text=v=>typeof v==='string'&&v.trim().length>0;
const id=v=>text(v)&&v.length<=160&&!Object.hasOwn(Object.prototype,v);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const distinct=arr=>Array.isArray(arr)&&arr.every(id)&&new Set(arr).size===arr.length;
const same=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase();
const cite=(op,path)=>op.sourceRefs.some(r=>r.path===path);
const active=j=>['booked','underway'].includes(j.status);
const dayOf=d=>201+7*(Math.floor((d-201)/7)+1);
const registerIds=['D356-WT-G2G-TAX-LEDGER-003','D451-WT-RECEIPTS','D450-WT-QUARTER','D356-SW-PROFIT-TIMELINE-001',
  'D462-BOAT-LOCATIONS','D462-RIVER-TRANSPORT-ACTUALS'];
const crewPay={master:200,deckhand:100,boatman:100};
export const hiringRates={
  Miregate:{boatman:100,millhand:60,miller:200,porter:60,guard:100},
  Reedbed:{master:200,deckhand:100,boatwright:200,'yard-hand':60,'yard-foreman':200,guard:100},
  [tower]:{guard:100,clerk:100,'yard-hand':60,foreman:200},
  [crossing]:{porter:60,clerk:100,guard:100}
};
const replacement={Isbet:'miller','millhand-1':'millhand','millhand-2':'millhand','millhand-3':'millhand',
  'yard-hand-1':'yard-hand','yard-hand-2':'yard-hand',boatwright:'boatwright','yard-foreman':'yard-foreman'};
export const managedPay=ref=>/^(?:SITE-PAY-|MG-PAYROLL|RB-PAYROLL|WT-(?:STAFF|VOSS)-PAY-|SW-(?:STAFF|HESSA)-PAY-)/.test(ref);
const roles={
  Miregate:{Meret:500,Isbet:200,'millhand-1':60,'millhand-2':60,'millhand-3':60,'watch-1':100,'watch-2':100},
  Reedbed:{'yard-foreman':200,boatwright:200,'yard-hand-1':60,'yard-hand-2':60,'yard-watch':100},
  [tower]:{factor:200,foreman:200,'scale-clerk':100,'yard-hand':60,sergeant:200,'guard-1':100,'guard-2':100,Voss:500},
  [crossing]:{Hessa:500}
};
const requirements={
  mill:['Isbet','millhand-1','millhand-2','millhand-3'],bench:['boatwright'],
  yard:['yard-foreman','yard-hand-1','yard-hand-2']
};
const uses={mill:['mill',2000],market:['mill',2500],storage:['dry',2000],bay:['bay',1000],
  bench:['bench',1],full:['bench',2],dock:['yard',2000],'handling-match':['yard',4000]};
const caps={mill:2500,dry:8000,bay:3000,bench:2,yard:16000};
const hulls={
  'MG-SKIFF-01':{home:'Miregate',localSeats:2},
  'MG-PUNT-01':{home:'Miregate',localSeats:2},
  'RB-BARGE-01':{home:'Reedbed',localKg:12000,qualifiedKg:8000},
  'RB-BARGE-02':{home:'Reedbed',localKg:10000}
};

export function openOperations(d,roster,assets,policy,gpToCopper){
  if(d.operatingVersion||!Object.keys(d.estates).some(a=>roles[a]))return;
  d.operatingVersion=1;
  const records=new Map();
  for(const r of roster||[]){
    if(!registerIds.includes(r.record_id))continue;
    try{records.set(r.record_id,records.has(r.record_id)?null:JSON.parse(r.source_and_limits));}
    catch{records.set(r.record_id,null);}
  }
  openDistricts(d,records,policy,gpToCopper);
  const river=records.get('D462-BOAT-LOCATIONS'),actual=records.get('D462-RIVER-TRANSPORT-ACTUALS');
  const pins=policy?.includes('D236-RIVER-FREIGHT-PASSENGER-PLAN-001')&&policy.includes('TWO passengers')&&
    river?.reedbed?.includes('10t local-only')&&river.reedbed.includes('16t/day')&&actual?.cargo?.includes('8t qualified');
  const matches=(owner,assetId,term)=>assets?.filter(r=>r.asset_id===assetId&&r.estate===owner&&r.specification_or_capacity.includes(term)).length===1;
  for(const [site,pay] of Object.entries(roles)){
    const a=d.estates[site];
    if(!a?.enabled)continue;
    if(site===tower||site===crossing){
      if(!a.district||!policy)continue;
    }else{
      const yard=site==='Reedbed';
      const verified=pins&&(yard?
        matches(site,'RB-YARD-COMPLEX','16 t/day')&&matches(site,'RB-BARGE-01','12 t')&&matches(site,'RB-BARGE-02','10 t')&&matches(site,'D334-RB-DRY-BAY03','three separate'):
        matches(site,'MG-SKIFF-01','two oars')&&matches(site,'MG-PUNT-01','two passengers')&&
        matches(site,'MG-MILL-LINE-01','2.5 t')&&matches(site,'MG-DRY-STORAGE-01','8 t'));
      if(!verified||a.review?.closedThroughDay!==461||a.coverage?.partial_day!==462){
        d.gaps.push({domain:'fleet:'+site,reason:'Reconcile hull positions, plant capacity and crew before scheduling from this cutoff.'});continue;
      }
      a.fleet={hulls:Object.fromEntries(Object.entries(hulls).filter(([,v])=>v.home===site)
        .map(([k,v])=>[k,{...v,id:k,location:site,condition:'ready',tripId:null}])),trips:{},usage:{},
        capacity:yard?{yard:16000,bay:3000,bench:2}:{mill:2500,dry:8000}};
    }
    a.labor={ratesCp:{...pay},plans:{},shifts:{},importedThrough:a.review.closedThroughDay};
  }
}

function onDuty(plan,day){
  return day>=plan.firstDay&&day<=plan.lastDay&&plan.workDays.includes((day-plan.firstDay)%plan.cycleDays+1);
}
function nextShift(plan,from){
  for(let day=from;day<=plan.lastDay;day++)if(onDuty(plan,day))return day;
  return null;
}
export function workDue(a,day){
  const plans=Object.values(a.labor?.plans||{}).filter(p=>p.nextDay!==null&&p.nextDay<=day);
  const trips=Object.values(a.fleet?.trips||{}).filter(j=>j.nextDay!==null&&j.nextDay<=day);
  return [...plans,...trips].map(({id,nextDay,previous,status})=>({id,nextDay,previous,status})).sort((a,b)=>a.id.localeCompare(b.id));
}

export function allocateService(a,r,op){
  if(a.site){
    const s=a.site,day=op.day;
    check(staffed(a,day)&&text(op.inspectionBasis),'Verify actual assigned staff, site and equipment before delivery.');
    if(estateTemplates[s.template].mode==='service'){
      if(s.template==='ferry-taxi')check(text(op.routeBasis),'Verify actual route and craft readiness.');
      const used=s.usage[day]||0;
      check(used+r.units<=s.capacity&&(!estateTemplates[s.template].exclusive||!used),'Site capacity already occupied.');
      s.usage[day]=used+r.units;
    }
    return;
  }
  const usage=uses[r.line];
  if(!usage||!a.fleet)return;
  const [resource,units]=usage,day=op.day;
  const required=requirements[resource];
  if(required){
    for(const worker of required){
      const plans=Object.values(a.labor.plans).filter(p=>p.workerIds.includes(worker)&&day>=p.firstDay&&day<=p.lastDay);
      if(plans.length)check(a.labor.shifts[day]?.some(shift=>shift.worked.includes(worker)||shift.cover?.[worker]),
        'The scheduled operator or hands have not actually worked this shift.');
    }
  }
  const used=a.fleet.usage[day]??={};
  const after=(used[resource]||0)+units;
  check(resource in a.fleet.capacity&&after<=caps[resource],'Daily mill, yard, bench or storage capacity exceeded.');
  if(resource==='yard'){
    const outstanding=Object.values(a.fleet.trips).filter(j=>j.status==='booked'&&j.nextDay===day)
      .reduce((n,j)=>n+j.quantity,0);
    check(after+outstanding<=caps.yard,'Protect the booked loading slot for actual yard work.');
  }
  used[resource]=after;
}

function accrue(a,day,worker,amount,post){
  const site=a.id,payday=dayOf(day);
  const ref=a.site?'SITE-PAY-'+payday:site===tower?'WT-'+(worker==='Voss'?'VOSS':'STAFF')+'-PAY-'+payday:
    site===crossing?'SW-'+(worker==='Hessa'?'HESSA':'STAFF')+'-PAY-'+payday:site==='Reedbed'?'RB-PAYROLL':'MG-PAYROLL';
  post('incur_expense',ref,amount);
  return {worker,amountCp:amount,referenceId:ref,payday};
}

function nonCandidates(d){
  return [d.playerId,...Object.values(roles).flatMap(o=>Object.keys(o)),...Object.keys(d.companions||{}),
    ...Object.values(d.estates).flatMap(a=>Object.keys(a.site?.roles||{})),
    ...Object.values(d.companions||{}).map(r=>r.sheet?.name).filter(text)];
}
const poolEntries=d=>Object.values(d.estates).flatMap(a=>Object.values(a.labor?.pool||{}));
const reservedCrew=(d,worker)=>Object.values(d.estates).some(a=>Object.values(a.fleet?.trips||{})
  .some(j=>active(j)&&j.crew.some(w=>same(w,worker))));

// Candidate terms establish availability only. Rostered and voyage work
// are mutually exclusive. Projected pay never enters the actual ledger.
function poolAction(d,a,op,{at,receipt}){
  const {workerId,role,firstDay,lastDay}=op,book=a.labor,today=Math.floor(at/1440);
  check(id(workerId)&&workerId===workerId.trim()&&!nonCandidates(d).some(w=>same(workerId,w)),
    'Use an independent worker outside the party and established roster.');
  const pool=book.pool??={},current=pool[workerId];
  if(op.action==='candidate'){
    check(!poolEntries(d).some(r=>same(r.workerId,workerId)&&r.status!=='released'&&r.lastDay>=today)&&
      !reservedCrew(d,workerId)&&(!current||current.previous===op.previous)&&
      Object.hasOwn(a.site?.rates??hiringRates[a.id],role)&&op.dailyCp===(a.site?.rates??hiringRates[a.id])[role]&&
      positive(firstDay)&&firstDay>=today&&positive(lastDay)&&lastDay>=firstDay&&lastDay-firstDay<360&&lastDay<=99999&&
      text(op.contactBasis)&&text(op.skillBasis)&&text(op.availabilityBasis),
      'Verify a distinct available local candidate, qualification, posted rate and bounded term.');
    pool[workerId]={workerId,role,firstDay,lastDay,dailyCp:op.dailyCp,status:'available',previous:receipt};
  }else{
    check(current&&current.previous===op.previous&&current.status!=='released','Stale or missing worker terms.');
    if(op.action==='hire'){
      check(current.status==='available'&&current.lastDay>=today&&text(op.consentBasis)&&text(op.needBasis)&&
        text(op.fundingBasis)&&unrestrictedCash(a)-a.liabilitiesCp>=current.dailyCp,
        'Confirm a willing worker, actual need, available funds and current terms.');
      current.status='hired';current.firstDay=Math.max(today,current.firstDay);
    }else{
      check(op.action==='release'&&text(op.releaseBasis)&&!reservedCrew(d,workerId)&&
        !Object.values(book.plans).some(p=>p.nextDay!==null&&p.workerIds.includes(workerId)),
        'Complete or cancel outstanding assignments before releasing a worker.');
      current.status='released';
    }
    current.previous=receipt;
  }
  return {workerId,status:pool[workerId].status,role:pool[workerId].role};
}

function commitments(a){
  let cp=0;
  for(const p of Object.values(a.labor.plans)){
    if(p.nextDay===null)continue;
    for(let day=p.nextDay;day<=p.lastDay;day++)if(onDuty(p,day))
      for(const w of p.workerIds)cp+=a.labor.ratesCp[w]??a.labor.pool[w].dailyCp;
  }
  for(const j of Object.values(a.fleet?.trips||{}))if(active(j))
    cp+=j.remaining*(j.cargo?400:100)+(j.nonlaborCp||0);
  return cp;
}

function staffed(a,day){
  const worked=(a.labor.shifts[day]||[]).flatMap(s=>s.worked);
  const role=estateTemplates[a.site.template].role;
  return worked.some(w=>a.site.roles[w]==='manager')&&
    worked.some(w=>(a.site.roles[w]||a.labor.pool?.[w]?.role)===role);
}

export function openSite(d,op,receipt,at){
  const {accountId,assetId:asset,template,capacity,staff,day}=op;
  check(id(accountId)&&!Object.keys(d.estates).some(k=>same(k,accountId))&&!Object.hasOwn(roles,accountId)&&
    id(asset)&&!Object.keys(hulls).some(k=>same(k,asset))&&!Object.values(d.estates).some(a=>a.site&&same(a.site.assetId,asset))&&
    id(template)&&Object.hasOwn(estateTemplates,template)&&positive(capacity)&&capacity<=100000&&
    positive(day)&&day===Math.floor(at/1440)&&op.beforeCashCp===0&&op.emptyBooks===true&&
    text(op.titleBasis)&&text(op.inspectionBasis)&&text(op.unit)&&text(op.locationId)&&
    op.authority.kind==='standing_delegation'&&op.mandateRefs?.length&&op.prerequisiteRefs?.length&&
    [assetPath,economyPolicy,orderPath].every(p=>cite(op,p)),
    'Require a distinct authorized site, title, inspected capacity and empty opening books.');
  const spec=estateTemplates[template],roster={},ratesCp={},rates={};
  check(Array.isArray(staff)&&staff.length&&staff.length<=100&&text(op.staffBasis),'Establish actual staff and agreed local rates.');
  for(const {workerId,role,dailyCp} of staff){
    check(id(workerId)&&['manager',spec.role].includes(role)&&positive(dailyCp)&&dailyCp<=10000000&&
      ![...nonCandidates(d),...Object.keys(roster),...poolEntries(d).map(r=>r.workerId)].some(w=>same(workerId,w))&&
      !reservedCrew(d,workerId),'Use distinct employed staff and site-specific wages.');
    roster[workerId]=role;ratesCp[workerId]=dailyCp;
    if(role===spec.role)rates[role]=dailyCp;
  }
  check(Object.values(roster).includes('manager')&&Object.values(roster).includes(spec.role),'Identify the manager and working role.');
  d.estates[accountId]={id:accountId,enabled:true,cashCp:0,liabilitiesCp:0,receivablesCp:0,incomeCp:0,expenseCp:0,
    obligations:{},receivables:{},orders:{},sourceRef:op.sourceRefs.find(r=>r.path===economyPolicy),
    site:{assetId:asset,template,capacity,locationId:op.locationId,unit:op.unit,roles:roster,rates,stock:0,reserved:0,usage:{},lots:[]},
    labor:{ratesCp,plans:{},shifts:{},importedThrough:day-1},
    review:{previous:receipt,closedThroughDay:day-1,nextCheck:'D'+(day+1)+'T00:00'}};
  return {status:'opened',template,assetId:asset};
}

export function siteAction(d,a,op,{at,day,receipt}){
  const s=a.site,spec=estateTemplates[s?.template],units=op.units;
  check(s&&op.assetId===s.assetId&&positive(units)&&units<=s.capacity&&text(op.custodyBasis),
    'Use the actual site, asset, custody and positive bounded units.');
  if(op.action==='produce'){
    check(spec.mode!=='service'&&at===(day+1)*1440&&staffed(a,day)&&id(op.lotId)&&!s.lots.includes(op.lotId)&&
      s.stock+units<=s.capacity&&text(op.inputBasis)&&text(op.inspectionBasis)&&
      (spec.mode!=='harvest'||text(op.harvestBasis)),'Require actual inputs, staffed output, safe space and verified harvest where applicable.');
    s.lots.push(op.lotId);s.stock+=units;
    return {status:'produced',lotId:op.lotId,units};
  }
  const {orderId,firstDay,lastDay,customerId,feeCp}=op;
  check(op.action==='book'&&id(orderId)&&id(customerId)&&!same(customerId,d.playerId)&&positive(feeCp)&&
    !Object.values(d.estates).some(site=>Object.hasOwn(site.orders||{},orderId)||Object.values(site.fleet?.trips||{}).some(j=>j.bookingId===orderId))&&
    positive(firstDay)&&firstDay>=Math.floor(at/1440)&&positive(lastDay)&&lastDay>=firstDay&&lastDay-firstDay<360&&
    lastDay<=99999&&text(op.bookingBasis),'Use actual independent customer terms, uncommitted dates and a unique booking.');
  const days=Array.from({length:lastDay-firstDay+1},(_,i)=>firstDay+i);
  if(spec.mode==='service'){
    for(const n of days){
      const occupied=Object.values(a.orders).filter(r=>r.status!=='lost'&&r.days.includes(n)).reduce((sum,r)=>sum+r.units,0);
      check(occupied+units<=s.capacity&&(!spec.exclusive||!occupied),'Site or craft already booked for that day.');
    }
  }else{
    check(days.length===1&&s.stock-s.reserved>=units,'Reserve only on-hand output for a dated pickup.');
    s.reserved+=units;
  }
  a.orders[orderId]={id:orderId,customerId,owner:a.id,line:s.template,units,days,end:lastDay,feeCp,performed:0,
    status:'booked',nextDay:firstDay,previous:receipt,referenceId:'SITE-ORDER-'+orderId,earnedCp:0,collectedCp:0};
  return {orderId,status:'booked',nextDay:firstDay};
}

export function laborAction(d,a,op,context){
  const {day,at,post,receipt}=context;
  const book=a.labor;
  if(book&&['candidate','hire','release'].includes(op.action))return poolAction(d,a,op,context);
  check(book&&id(op.planId),'Verify an established roster and stable plan ID.');
  const p=book.plans[op.planId];
  if(op.action==='plan'){
    const {firstDay,lastDay,cycleDays,workDays,workerIds}=op;
    check(!p&&positive(firstDay)&&firstDay>=Math.floor(at/1440)&&positive(lastDay)&&lastDay>=firstDay&&
      lastDay-firstDay<360&&lastDay<=99999&&[6,7].includes(cycleDays)&&Array.isArray(workDays)&&workDays.length&&
      workDays.every(n=>positive(n)&&n<=cycleDays)&&new Set(workDays).size===workDays.length&&text(op.assignment)&&
      distinct(workerIds)&&workerIds.length&&workerIds.every(k=>{
        const r=book.pool?.[k];
        return Object.hasOwn(book.ratesCp,k)||r?.status==='hired'&&!Object.hasOwn(crewPay,r.role)&&
          r.firstDay<=firstDay&&r.lastDay>=lastDay;
      }),'Use verified staff, distinct days and at most one year of agreed shifts.');
    const plan={id:op.planId,firstDay,lastDay,cycleDays,workDays:[...workDays],workerIds:[...workerIds],assignment:op.assignment,previous:receipt,status:'planned'};
    for(const other of Object.values(book.plans)){
      if(!other.workerIds.some(w=>workerIds.includes(w)))continue;
      for(let n=firstDay;n<=lastDay;n++)check(!onDuty(plan,n)||!onDuty(other,n),'The same worker already has this shift.');
    }
    plan.nextDay=nextShift(plan,firstDay);
    check(plan.nextDay!==null,'There is no actual shift in this interval.');
    book.plans[plan.id]=plan;
    if(workerIds.some(w=>book.pool?.[w]))check(unrestrictedCash(a)-a.liabilitiesCp>=commitments(a),
      'Insufficient unrestricted funds for planned payroll and committed work.');
    return {planId:plan.id,nextDay:plan.nextDay};
  }
  check(p&&p.previous===op.previous&&p.nextDay!==null,'Stale or concluded assignment.');
  if(op.action==='cancel'){
    check(text(op.reason)&&p.nextDay>=Math.floor(at/1440),'Only future unworked shifts can be cancelled.');
    p.status='cancelled';p.lastDay=p.nextDay-1;p.nextDay=null;p.previous=receipt;
    return {planId:p.id,status:p.status};
  }
  check(op.action==='shift'&&day===p.nextDay&&at===(day+1)*1440&&distinct(op.worked)&&
    op.worked.every(w=>p.workerIds.includes(w))&&(op.worked.length===p.workerIds.length||text(op.absenceBasis)),
    'Confirm the actual completed shift, absent staff and earned wages at the day close.');
  const shifts=book.shifts[day]??=[];
  check(!Object.values(d.estates).some(site=>site.labor?.shifts[day]?.some(s=>
    s.worked.some(w=>op.worked.some(worker=>same(w,worker))))),'A workday cannot be paid twice.');
  const cover=op.cover??{};
  check(typeof cover==='object'&&!Array.isArray(cover)&&distinct(Object.values(cover))&&
    Object.entries(cover).every(([slot,w])=>Object.hasOwn(book.ratesCp,slot)&&op.worked.includes(w)&&
      replacement[slot]&&book.pool?.[w]?.role===replacement[slot]&&
      !shifts.some(s=>s.cover?.[slot]||s.worked.includes(slot))&&
      !op.worked.includes(slot))&&!op.worked.some(w=>shifts.some(s=>s.cover?.[w])),
    'Assign each available qualified substitute to one vacant position.');
  const wages=op.worked.map(w=>accrue(a,day,w,book.ratesCp[w]??book.pool[w].dailyCp,post));
  shifts.push({planId:p.id,worked:[...op.worked],wages,receipt,...(op.cover?{cover:{...cover}}:{})});
  p.nextDay=nextShift(p,day+1);p.previous=receipt;
  if(!p.nextDay)p.status='complete';
  return {planId:p.id,wagesCp:wages.reduce((n,w)=>n+w.amountCp,0),nextDay:p.nextDay};
}

function checkAvailability(d,trip,start,end){
  for(const site of Object.values(d.estates))for(const other of Object.values(site.fleet?.trips||{})){
    if(other===trip||!active(other)||(other.status==='booked'&&other.nextDay>end)||other.nextDay+other.remaining-1<start)continue;
    check(other.hullId!==trip.hullId,'Hull is already booked.');
    check(!other.crew.some(w=>trip.crew.some(c=>same(w,c))),'A crew member is already committed on this date.');
    if(other.cargo&&trip.cargo)check(!!other.secondCrew!==!!trip.secondCrew,
      'A second freight crew requires independent hires, demand and funding.');
  }
}

function bookVoyage(d,a,h,op,at,receipt){
  const cargo=!!h.localKg,limit=op.reach==='local'?(h.localKg||h.localSeats):op.reach==='qualified'?h.qualifiedKg:0;
  const {jobId,routeId,customerId,crew,quantity,days,firstDay,feeCp,bookingId}=op;
  check(h.condition==='ready'&&positive(limit)&&positive(quantity)&&quantity<=limit&&text(op.routeBasis)&&id(routeId)&&
    positive(firstDay)&&firstDay>=Math.floor(at/1440)&&positive(days)&&days>=(cargo?4:3)&&days<=360&&firstDay+days<=99999,
    'Verify the specific hull, reach, load cap and full outbound and return time.');
  check(id(customerId)&&(op.houseService===undefined||typeof op.houseService==='boolean'),'Identify the passenger or cargo customer.');
  const house=op.houseService===true;
  const demand=house?feeCp===0&&text(op.mandateBasis)&&['player','standing_delegation'].includes(op.authority.kind)&&
    (customerId===d.playerId||Object.hasOwn(d.estates,customerId)):
    positive(feeCp)&&!same(customerId,d.playerId)&&!Object.hasOwn(d.estates,customerId);
  check(demand&&id(bookingId)&&text(op.bookingBasis)&&
    !Object.values(d.estates).some(s=>Object.values(s.fleet?.trips||{}).some(j=>j.bookingId===bookingId||
      j.id===jobId)||Object.hasOwn(s.orders||{},bookingId)),'Verify a distinct paying customer or authorized, unbilled House service.');
  const required=cargo?['master','deckhand','deckhand']:['boatman'];
  const unavailable=[customerId,...nonCandidates(d)];
  check(text(op.crewBasis)&&distinct(crew)&&crew.length===required.length&&
    crew.every((w,i)=>!unavailable.some(v=>same(v,w))&&!crew.slice(0,i).some(v=>same(w,v))),
    'Book distinct qualified boat crew. Do not divert the estate roster, customers or party.');
  const j={id:jobId,bookingId,hullId:h.id,reach:op.reach,routeId,crew:[...crew],roles:required,cargo,customerId,
    houseService:house,feeCp,quantity,firstDay,remaining:days,nextDay:firstDay,status:'booked',previous:receipt,work:[],wagesCp:0};
  const second=op.secondCrew===true;
  const hires=poolEntries(d);
  for(const [i,w] of crew.entries()){
    const hire=a.labor.pool?.[w];
    if(second||hires.some(r=>same(r.workerId,w)))check(hire?.status==='hired'&&hire.role===required[i]&&
      hire.firstDay<=firstDay&&hire.lastDay>=firstDay+days-1,
      'Use a hired master and hands or boatman with the right role and full voyage availability.');
  }
  if(second){
    const nonlabor=op.nonlaborCp;
    check(cargo&&!house&&text(op.demandBasis)&&text(op.costBasis)&&Number.isSafeInteger(nonlabor)&&nonlabor>=0&&
      feeCp>400*days+nonlabor&&unrestrictedCash(a)-a.liabilitiesCp>=commitments(a)+400*days+nonlabor,
      'A second freight crew needs paying demand, positive contribution and funding for both commitments.');
    Object.assign(j,{secondCrew:true,nonlaborCp:nonlabor});
  }
  checkAvailability(d,j,firstDay,firstDay+days-1);
  if(cargo){
    const reserved=Object.values(a.fleet.trips).filter(r=>r.status==='booked'&&r.nextDay===firstDay)
      .reduce((n,r)=>n+r.quantity,0);
    check((a.fleet.usage[firstDay]?.yard||0)+reserved+quantity<=caps.yard,'No remaining yard throughput for that departure.');
  }
  a.fleet.trips[jobId]=j;
  return j;
}

export function fleetAction(d,a,op,{day,at,post,receipt}){
  const fleet=a.fleet,h=fleet?.hulls[op.hullId];
  check(h&&h.home===a.id&&cite(op,assetPath)&&text(op.custodyBasis),'Verify this estate’s hull, asset source and custody.');
  if(['damage','repair'].includes(op.action)){
    check(!h.tripId&&h.location===a.id&&h.condition===(op.action==='repair'?'damaged':'ready')&&
      text(op.inspectionBasis),'Inspect this specific hull in port before changing condition.');
    h.condition=op.action==='repair'?'ready':'damaged';
    return {hullId:h.id,condition:h.condition};
  }
  check(id(op.jobId),'Use a stable voyage ID.');
  let j=fleet.trips[op.jobId];
  if(op.action==='book'){
    check(!j,'Already booked.');
    j=bookVoyage(d,a,h,op,at,receipt);
  }else{
    check(j&&j.hullId===h.id&&j.previous===op.previous&&j.nextDay!==null,'Stale, settled or mismatched voyage.');
    const ref='VOYAGE-'+j.id;
    if(op.action==='cancel'){
      check(j.status==='booked'&&text(op.releaseBasis),'Only an undeparted charter can be cancelled.');
      j.status='cancelled';j.nextDay=null;
    }else if(op.action==='hold'){
      check(day>=j.nextDay&&text(op.obstruction)&&positive(op.nextDay)&&op.nextDay>day&&op.nextDay<=99999,
        'A missed service needs a dated obstruction and actual next check.');
      j.obstruction=op.obstruction;j.nextDay=op.nextDay;
    }else if(op.action==='sail'){
      check(active(j)&&j.nextDay===day&&at===(day+1)*1440&&day>=(j.blockedUntil||0)&&h.condition==='ready'&&
        (j.status==='booked'?!h.tripId&&h.location===a.id:h.tripId===j.id)&&text(op.crewBasis)&&
        distinct(op.worked)&&op.worked.length===j.crew.length&&j.crew.every(w=>op.worked.includes(w))&&
        op.returned===(j.remaining===1),'Require actual crew, clear route, working hull and correct return leg at daily close.');
      if(j.status==='booked'){
        checkAvailability(d,j,day,day+j.remaining-1);
        for(const worker of j.crew){
          const hire=a.labor.pool?.[worker];
          if(hire)check(hire.status==='hired'&&hire.lastDay>=day+j.remaining-1,
            'Reconfirm crew availability after a delayed departure.');
        }
        if(j.secondCrew)check(unrestrictedCash(a)-a.liabilitiesCp>=commitments(a),
          'Reconfirm funding for the additional crew before departure.');
        if(j.cargo){
          const used=fleet.usage[day]??={};
          check((used.yard||0)+j.quantity<=caps.yard,'Loading exceeds daily yard throughput.');
          used.yard=(used.yard||0)+j.quantity;
        }
      }
      for(const worker of j.crew){
        const hired=a.labor.pool?.[worker];
        if(hired&&hired.lastDay<day){
          check(j.status==='underway'&&text(op.extensionBasis),'Reconfirm actual consent for extended voyage work.');
          hired.lastDay=day;
        }
      }
      check(!Object.values(d.estates).some(site=>site.labor?.shifts[day]?.some(s=>
        s.worked.some(worker=>j.crew.some(w=>same(w,worker))))),'A crew workday cannot be paid twice.');
      const wages=j.crew.map((worker,i)=>accrue(a,day,worker,crewPay[j.roles[i]],post));
      j.wagesCp+=wages.reduce((n,w)=>n+w.amountCp,0);
      j.work.push({day,wages,receipt});
      j.remaining--;j.nextDay=day+1;
      j.status=j.remaining?'underway':'returned';
      h.tripId=j.remaining?j.id:null;h.location=j.remaining?j.routeId:a.id;
      delete j.obstruction;
    }else if(op.action==='accept'){
      check(j.status==='returned'&&day>=j.work.at(-1).day&&text(op.releaseBasis)&&!a.receivables[ref],
        'Require completed return and actual customer handover before invoicing.');
      if(j.houseService){
        j.status='complete';j.nextDay=null;
      }else{
        post('earn_receivable',ref,j.feeCp);j.status='accepted';j.dueCp=j.feeCp;j.nextDay=day+1;
      }
    }else{
      check(op.action==='collect'&&j.status==='accepted'&&positive(op.amountCp)&&op.amountCp<=j.dueCp&&
        id(op.tenderId)&&!d.tenders?.includes(op.tenderId),'Verify a new actual payment against an accepted voyage.');
      post('collect_receivable',ref,op.amountCp);(d.tenders??=[]).push(op.tenderId);
      j.dueCp-=op.amountCp;
      if(!j.dueCp){j.status='paid';j.nextDay=null;}else j.nextDay=day+1;
    }
    j.previous=receipt;
  }
  return {jobId:j.id,status:j.status,wagesCp:j.wagesCp,dueCp:j.dueCp??0,nextDay:j.nextDay};
}

export function delayVoyages(d,op,day,affected,receipt){
  for(const a of Object.values(d.estates))for(const j of Object.values(a.fleet?.trips||{})){
    if(j.routeId!==op.routeId||j.status!=='underway')continue;
    check(cite(op,assetPath)&&cite(op,orderPath),'Cite the actual operating fleet and hull sources.');
    j.blockedUntil=Math.max(day,j.blockedUntil||day)+op.days;
    check(j.blockedUntil+j.remaining<=99999,'Delay outside calendar.');
    j.nextDay=Math.max(j.blockedUntil,j.nextDay);j.previous=receipt;
    affected.push(j.id);
  }
}
