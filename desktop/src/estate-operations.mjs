// Extends the same undertaking, deed, review and private ledger. A sale is
// recorded only against an actual local buyer. No background clock or writer.
import {assessPositiveProfitCp} from './campaign-domains.mjs';
import {currentOffer} from './market-access.mjs';
import {applyTemplate,isService,reserveService,performServices} from './estate-templates.mjs';

export const ESTATE_GUIDE='Use the appropriate estate template for new local goods producers, storage, farms, inns, landlord/security or ferry/taxi businesses. For detailed local businesses use settle {kind,id,expectedRevision,entries} with verified sourceRefs. Inspect campaign_record_read living by id before acting. Never infer revenue or commissions from time. Imported estates use inspect_source_domains operations.';
export const ESTATE_DETAIL=`Detailed local operations (private). Use record_fiction settle {kind:"settle",id:enterpriseId,expectedRevision:business.operations?.revision or 0,entries:[{action,id,...}]} with cited sourceRefs and actual evidence, stable entry ids, integer units/copper. Re-read living by id. One batch per actual decision. Never infer consent, funds, work, shipments or acceptance. Only NPC-operated local undertaking with business. Before first review on empty accounts:
For new properties add template and unique assetId to open. Require manager, inspection gate and worker (guard for landlord-security). Use goods-producer or farm with explicit harvestDays from day 1 for crops. For storage, inn, landlord-security, ferry-taxi use nonmaterial grade, capacity and outputPerDay in service units. Contract includes firstDay, lastDay on the operating calendar and serviceBasis. Occupied slots need successful staffed reviews each day, one simultaneous party per craft. Use accept after performed, return on interrupted work and refund any actual advance. No service inventory or shipping.
open {staff:[{actorId,role:manager|guard|worker,dailyCp}],grades:[{id,unit,material,perUnit}],gates:[gateIds],periodDays,payEveryDays,cycleDays?:6|7,workDays?:[1..cycleDays],payOnRestDays?:boolean,bands?:[{aboveCp,bps}]}. Count workDays from the first shift. Keep seven days unless a six-day cycle is established. State explicitly whether staff are paid during days off. Upkeep continues daily. Without a schedule every day is a workday. Include manager operator. Staff total equals wagesCp. material null + perUnit 0 for extraction. Marginal tax bands start at zero, ordered, or use business taxBps. First grade is active. Prior deed handles actual title. commission {gateId,proofId} per actual world event. plan {gradeId}. Each due review attempt closes full days, accrues payroll/upkeep, produces only with gates, staff and inputs, accrues positive profit tax. No implicit sale.
hire {actorId,role:worker|guard,dailyCp} at shift boundary via trade itemId hire-<id> with operator, quantity 1 and daily pay. fund {amountCp,beforeCp} from owner. mandate {untilDay,payLimitCp,saleLimit} explicitly delegates payment of accrued bills and sales at/above list, zero to revoke. buy {actorId,itemId,material,quantity,amountCp} raw goods from present seller with exact trade to operator. lead {actorId,proofId,nextContact?} actual outreach. For an agreed future onsite appointment use an absolute minute at or after the next review. Never skip it. Supply review.followUps for every due contact [{leadId,outcome:lost|retry|quote,basis,nextContact?}] with new date unless lost. For quote also give gradeId,quantity,amountCp. Booking is separate. contract {actorId,gradeId,quantity,amountCp,leadId?} needs buyer trade to operator, itemId contract-<id>. reserve/ship {orderId}. accept/return {orderId} needs buyer trade itemId accept-<orderId> or return-<orderId>, original quantity and price. advance/collect/refund {orderId,amountCp,beforeCp} with actual settlement, incoming buyer exchange to operator. sale {actorId,gradeId,quantity,amountCp,beforeCp} direct market sale needs operator trade itemId <enterpriseId>-<gradeId> and nonplayer buyer exchange. damage {proofId}. expense/repair/improve {actorId,amountCp,proofId} creditor trade itemId bill-<id>, quantity 1. pay {billId,amountCp,beforeCp} verified recipient. proofId uses successful staff attempt or same estate's successful review event id. For real offscreen sales only, lead can include cashTerms:{gradeId,quantity,amountCp} after a successful review with established buyer at site and actual NPC terms. Add leadId on matching sale the same instant. No proposal is a sale. No outside-party balances or generic player authority. Resolve real uncertainty first. Imported owners stay separate.`;

const copy=structuredClone;
const absent=a=>a.absent||a.present===false||a.dead||a.defeated||a.hp?.current===0||
  Array.isArray(a.conditions)&&a.conditions.some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious','dead'].includes(typeof c==='string'?c:c?.kind||c?.id||c?.name));
const net=o=>o.revenueCp-o.expenseCp;
const total=(rows,field)=>rows.reduce((s,r)=>s+r[field],0);
const stock=o=>total(o.grades,'stock');
const balances=(b,o)=>({
  cashCp:b.cashCp,bookCp:total(o.inputs,'costCp')+total(o.grades,'costCp'),
  inTransitCp:total(o.orders.filter(r=>r.status==='shipped'),'costCp'),
  receivableCp:total(o.orders,'receivableCp'),advanceCp:total(o.orders,'advanceCp'),
  dueCp:total(o.bills,'dueCp'),profitCp:net(o),taxAccruedCp:o.taxAccruedCp,assessedCp:o.assessedCp,
  availableCp:b.cashCp-total(o.bills,'dueCp')-total(o.orders,'advanceCp'),
  closedDays:o.days,revision:o.revision
});

export function estateContext(state) {
  const owners=state.world?.living?.owners?.filter(a=>a.business?.operations)||[];
  if(!owners.length)return {};
  return {accounts:owners.slice(0,6).map(a=>{
    const b=a.business,o=b.operations;
    return {id:a.id,operator:a.actorId,ownerId:b.ownerId,...balances(b,o),
      ...(o.template?{template:o.template,assetId:o.assetId}:{}),
      contacts:o.leads.filter(l=>l.nextContact!=null).map(({id,actorId,nextContact,status})=>({id,actorId,nextContact,status})),
      outstanding:o.orders.filter(r=>r.status!=='paid'&&r.status!=='cancelled').length,
      blocked:o.gates.filter(g=>!g.proofId).map(g=>g.id),selectedGrade:o.activeGradeId};
  })};
}

// Marginal brackets are optional per-estate terms, never a universal rate.
export function progressiveTaxCp(cp,bands){
  if(!Number.isSafeInteger(cp)||!Array.isArray(bands)||!bands.length)throw Error('Invalid profit or brackets.');
  let numerator=0n;
  for(const [i,row] of bands.entries()){
    if(!Number.isSafeInteger(row.aboveCp)||(i?row.aboveCp<=bands[i-1].aboveCp:row.aboveCp!==0)||
        !Number.isSafeInteger(row.bps)||row.bps<0||row.bps>10000)throw Error('Invalid marginal tax table.');
    if(cp>row.aboveCp)numerator+=BigInt(Math.min(cp,bands[i+1]?.aboveCp??cp)-row.aboveCp)*BigInt(row.bps);
  }
  return Number((numerator+5000n)/10000n);
}

function tax(b,o,need){
  const base=net(o)-o.openingProfitCp+o.lossCarryCp;
  need(Number.isSafeInteger(base),'Taxable base exceeds precision.');
  o.taxAccruedCp=o.bands?progressiveTaxCp(base,o.bands):assessPositiveProfitCp(base,b.taxBps);
  return base;
}
function incur(o,id,type,creditorId,amount,day=o.days){
  if(amount)o.bills.push({id,type,creditorId,originalCp:amount,dueCp:amount,dueDay:day});
}
// Use exactly the posting invariant in a background audit, on a copy.
// The aggregate revision, assessed tax and stock of the original stay intact.
export function auditBusiness(business){
  const b=structuredClone(business),o=b.operations;
  if(!o)return {balanced:null};
  const before=[b.stock,b.payrollDueCp,b.upkeepDueCp,b.taxDueCp];
  reconcile(b,o,(valid,message)=>{if(!valid)throw Error(message);});
  const aggregates=[b.stock,b.payrollDueCp,b.upkeepDueCp,b.taxDueCp];
  return {balanced:aggregates.every((v,i)=>v===before[i]),amounts:balances(b,o)};
}

function reconcile(b,o,need){
  tax(b,o,need);
  for(const type of ['payroll','upkeep','tax'])b[type+'DueCp']=total(o.bills.filter(r=>r.type===type),'dueCp');
  b.stock=stock(o);
  const values=[b.cashCp,b.stock,b.payrollDueCp,b.upkeepDueCp,b.taxDueCp,o.expenseCp,o.revenueCp,o.assessedCp,o.assetsCp,
    ...o.grades.flatMap(g=>[g.costCp,g.stock-g.reserved,g.reserved]),...o.inputs.flatMap(i=>[i.stock,i.costCp]),
    ...o.orders.flatMap(r=>[r.advanceCp,r.receivableCp,r.costCp]),...o.bills.map(r=>r.dueCp)];
  need(values.every(x=>Number.isSafeInteger(x)&&x>=0)&&Object.values(balances(b,o)).every(Number.isSafeInteger),'Invalid or overflowing business book.');
  // Cash + assets + trade receivables less outstanding bills and advances
  // must equal invested capital plus net earnings after assessed tax.
  const t=balances(b,o);
  const sum=fields=>fields.reduce((s,n)=>s+BigInt(n),0n);
  need(sum([t.cashCp,t.bookCp,t.inTransitCp,t.receivableCp,o.assetsCp,-t.dueCp,-t.advanceCp])===
       sum([o.capitalCp,net(o),-o.assessedCp]),'Estate balances do not reconcile.');
  o.revision++;
}

// Transfer weighted average cost and keep every rounding remainder on the
// original lot. All units and posted money are finite integer quantities.
function release(lot,qty){
  const n=BigInt(lot.stock);
  const cp=Number((BigInt(lot.costCp)*BigInt(qty)+n/2n)/n);
  lot.stock-=qty;lot.costCp-=cp;
  return cp;
}

export function closeEstate(owner,state,at,producing,need){
  const b=owner.business,o=b.operations,days=Math.floor((at-b.throughMinute)/1440);
  need(days>=0&&days<=3660,'Review an actual bounded interval.');
  const grade=o.grades.find(g=>g.id===o.activeGradeId);
  const input=o.inputs.find(r=>r.material===grade.material);
  const available=o.staff.every(s=>{
    const a=state.world.actors.find(npc=>npc.id===s.actorId);
    return a&&a.locationId===owner.locationId&&!absent(a);
  });
  const blocked=!producing?'No successful work':o.gates.some(g=>!g.proofId)?'Awaiting commissioning':
    !available?'Missing staff':o.broken?'Repair required':null;
  const direct=total(o.staff.filter(s=>s.role==='worker'),'dailyCp');
  const result={days,gradeId:grade.id,output:0,consumed:0,inventoryAddedCp:0,retainedLaborCp:0,
    payrollCp:0,upkeepCp:days*b.upkeepCp,taxCp:0,blocked};
  let workDays=0;
  for(let i=0;i<days;i++){
    const day=++o.days;
    const scheduled=!o.workDays||o.workDays.includes((day-1)%(o.cycleDays??7)+1);
    const wages=scheduled||o.payOnRestDays?b.wagesCp:0;
    if(scheduled)workDays++;
    result.payrollCp+=wages;
    const remaining=b.capacity-stock(o);
    const material=grade.perUnit?Math.floor((input?.stock||0)/grade.perUnit):Infinity;
    const service=isService(o),harvest=!o.harvestDays||o.harvestDays.includes(day);
    if(service)performServices(o,day,!blocked&&scheduled,result);
    const qty=blocked||!scheduled||service||!harvest?0:Math.min(remaining,b.outputPerDay,material);
    if(!blocked&&scheduled&&!service&&harvest&&qty===0)result.blocked=!remaining?'Storage full':'Awaiting materials';
    // Productive labor is capitalized. Idle labor, supervision and
    // maintenance are period expenses. Paying the accrued bill is separate.
    const worked=Number((BigInt(direct)*BigInt(qty)+BigInt(Math.floor(b.outputPerDay/2)))/BigInt(b.outputPerDay));
    const consumed=qty*grade.perUnit;
    const costCp=worked+(consumed?release(input,consumed):0);
    grade.stock+=qty;grade.costCp+=costCp;
    result.output+=qty;result.consumed+=consumed;result.inventoryAddedCp+=costCp;result.retainedLaborCp+=worked;
    o.expenseCp+=wages-worked+b.upkeepCp;
    // Bill identity follows the day worked even if several days are reviewed together.
    const payday=Math.ceil(day/o.payEveryDays)*o.payEveryDays;
    if(wages)for(const s of o.staff)incur(o,'pay:'+day+':'+s.actorId,'payroll',s.actorId,s.dailyCp,payday);
    incur(o,'upkeep:'+day,'upkeep',b.payees?.upkeep||null,b.upkeepCp);
    if(day%o.periodDays===0){
      const base=tax(b,o,need);
      incur(o,'tax:'+day,'tax',b.payees?.tax||null,o.taxAccruedCp);
      result.taxCp+=o.taxAccruedCp;
      o.assessedCp+=o.taxAccruedCp;
      o.lossCarryCp=Math.min(0,base);
      o.openingProfitCp=net(o);
    }
  }
  if(o.workDays)result.scheduledWorkDays=workDays;
  b.throughMinute+=days*1440;
  reconcile(b,o,need);
  result.throughMinute=b.throughMinute;
  return {...result,...balances(b,o)};
}

function openBook(row,owner,state,h){
  const {need,keys,safeId,integer,text}=h,b=owner.business;
  need(!b.operations&&b.stock===0&&!b.cashCp&&!b.salesCp&&!b.payrollDueCp&&!b.upkeepDueCp&&!b.taxDueCp&&owner.effort>0,
    'Enable detailed accounts before opening transactions. Existing balances cannot be reset.');
  const required=['action','id','staff','grades','gates','periodDays','payEveryDays'];
  keys(row,[...required,'bands','workDays','payOnRestDays','cycleDays','template','assetId','harvestDays'],required);
  const cycle=row.cycleDays??7;
  if(Object.hasOwn(row,'workDays')||Object.hasOwn(row,'payOnRestDays')||Object.hasOwn(row,'cycleDays')){
    need([6,7].includes(cycle)&&Array.isArray(row.workDays)&&integer(row.workDays.length,1,cycle)&&row.workDays.every(n=>integer(n,1,cycle))&&
      new Set(row.workDays).size===row.workDays.length&&typeof row.payOnRestDays==='boolean',
      'Use distinct days of the six or seven day cycle and specify the agreed pay policy on days off.');
  }
  need(integer(row.periodDays,1,3660)&&integer(row.payEveryDays,1,366),'Use the actual tax and wage intervals in full days.');
  if(row.bands){
    need(Array.isArray(row.bands)&&integer(row.bands.length,1,20),'Use the exact established marginal tax bands.');
    for(const band of row.bands)keys(band,['aboveCp','bps'],['aboveCp','bps']);
    try{progressiveTaxCp(0,row.bands);}catch{need(false,'Invalid marginal brackets. Start at zero and increase thresholds.');}
  }
  const unique=ids=>ids.every(safeId)&&new Set(ids).size===ids.length;
  need(Array.isArray(row.staff)&&integer(row.staff.length,1,100)&&unique(row.staff.map(s=>s?.actorId)),'Identify each actual salaried worker once.');
  for(const s of row.staff){
    keys(s,['actorId','role','dailyCp'],['actorId','role','dailyCp']);
    const a=state.world.actors.find(npc=>npc.id===s.actorId);
    need(!state.world.living.owners.some(other=>other.id!==owner.id&&other.status==='waiting'&&
      other.business?.operations?.staff.some(worker=>worker.actorId===s.actorId)),'One worker cannot earn the same full shift twice.');
    need(a&&a.locationId===owner.locationId&&!absent(a)&&['manager','guard','worker'].includes(s.role)&&integer(s.dailyCp,0,10000000),
      'A real local worker, manager or guard and daily rate are required.');
  }
  need(row.staff.some(s=>s.actorId===owner.actorId&&s.role==='manager')&&total(row.staff,'dailyCp')===b.wagesCp,
    'Include the actual operator and reconcile wages to the established business.');
  need(Array.isArray(row.grades)&&integer(row.grades.length,1,24)&&unique(row.grades.map(g=>g?.id)),'Name each distinct physical grade.');
  for(const g of row.grades){
    keys(g,['id','unit','material','perUnit'],['id','unit','material','perUnit']);
    need(text(g.unit,60)&&(g.material===null&&g.perUnit===0||safeId(g.material)&&integer(g.perUnit,1,10000)),'Require real production units and inputs.');
  }
  need(Array.isArray(row.gates)&&row.gates.length<=30&&unique(row.gates),'List the actual distinct operational prerequisites.');
  b.operations={revision:0,days:0,staff:copy(row.staff),periodDays:row.periodDays,payEveryDays:row.payEveryDays,
    ...applyTemplate(row,owner,state,h),
    ...(row.workDays?{workDays:copy(row.workDays),cycleDays:cycle,payOnRestDays:row.payOnRestDays}:{}),
    bands:copy(row.bands||null),activeGradeId:row.grades[0].id,grades:row.grades.map(g=>({...g,stock:0,reserved:0,costCp:0})),
    gates:row.gates.map(id=>({id,proofId:null})),inputs:[],leads:[],orders:[],bills:[],posted:[],proofs:[],
    assetsCp:0,capitalCp:0,revenueCp:0,expenseCp:0,taxAccruedCp:0,assessedCp:0,openingProfitCp:0,lossCarryCp:0,broken:false};
}


// Buyer/seller and their purse and custody changes are staged together. A
// refusal or later invalid entry leaves even direct callers' accounts intact.
export async function resolveEstate(service,ctx,args,e,h,{owner,scheme,now,save,independent}){
  const {keys,need,safeId,integer,awake,money,setMoney,authorize}=h;
  const state=ctx.state,player=state.character;
  const required=['kind','id','entries','expectedRevision'];
  keys(e,required,required);
  need(owner?.business&&scheme?.resolver==='living-world'&&owner.nextDue===scheme.nextDue&&
    (owner.nextDue===null||owner.nextDue>now),'Resolve due work before posting against a verified local business.');
  const b=copy(owner.business),pcOwns=b.ownerId===player.id;
  need(args.sourceRefs.length&&integer(e.expectedRevision)&&e.expectedRevision===(b.operations?.revision??0)&&
    Array.isArray(e.entries)&&integer(e.entries.length,1,32),'Inspect the actual estate revision, cite its source and supply a bounded batch.');
  need(owner.status!=='waiting'||now-b.throughMinute<1440,'Close elapsed shifts at the next scheduled review first. Do not backdate new work or material receipts.');
  const manager=independent(owner.actorId);
  need(awake(manager)&&!absent(manager)&&manager.locationId===owner.locationId,'A capable manager must be on site.');
  const staged=new Map(),agreements=copy(state.world.localAgreements||{});
  function party(id){
    const a=id===player.id?player:independent(id);
    need(awake(a)&&!absent(a)&&(a===player?(state.scene.locationId||state.scene.id):a.locationId)===owner.locationId,
      'Actual parties must be present and capable.');
    if(!staged.has(id))staged.set(id,{actor:a,after:copy(a)});
    return staged.get(id).after;
  }
  const consent=(a,to,itemId,quantity,amountCp,kind='trade')=>{
    const key=a.id+':'+kind,terms=agreements[key];
    const live=state.world.directedRelationships?.[a.id+'->'+to];
    need(currentOffer(terms)&&currentOffer(live)&&currentOffer(live.agreement)&&
      live.agreement.amountCp===amountCp&&live.agreement.itemId===terms.itemId&&live.agreement.quantity===terms.quantity&&
      terms.withId===to&&terms.sourceLocationId===owner.locationId&&terms.amountCp===amountCp&&
      (kind==='exchange'||(terms.itemId===itemId&&terms.quantity===quantity))&&
      live?.provenance?.requestId===terms.provenance?.requestId&&live?.provenance?.operationId===terms.provenance?.operationId&&
      live?.agreement?.kind===kind,'The exact independently agreed current terms are missing, changed or consumed.');
    delete agreements[key];
  };
  const cash=(a,delta,before)=>{
    const initial=money(a);
    need((before===undefined||initial===before)&&integer(initial+delta,0,10000000000)&&integer(b.cashCp-delta),
      'Settlement exceeds actual funds, purse limit or stale balance.');
    setMoney(a,initial+delta);b.cashCp-=delta;
  };
  const goods=(buyer,grade,quantity,id)=>{
    const itemId='goods-'+owner.id+'-'+id;
    need(Array.isArray(buyer.inventory)&&!buyer.inventory.some(i=>i.id===itemId),'Verify receiving inventory and unique delivery.');
    buyer.inventory.push({id:itemId,name:b.product+' ('+grade.id+', '+grade.unit+')',quantity,kind:'goods',
      equipped:false,source:'Local delivery',sourceReferences:copy(args.sourceRefs)});
  };

  let review=false;
  if(e.entries[0]?.action==='open'){
    need(owner.status==='waiting'&&b.throughMinute===now,'Establish the detailed ledger at inception or a reconciled empty period boundary.');
    openBook(e.entries[0],{...owner,business:b},state,h);
    review=pcOwns;
  }
  const o=b.operations;
  need(o,'Open a reconciled detailed account first.');
  const gradeFor=id=>{
    const g=o.grades.find(row=>row.id===id);
    need(g,'Use the actual production grade.');
    return g;
  };
  const proof=(id,reason,partyId)=>{
    const r=state.world.events.find(x=>x.id===id);
    const witness=r?.kind==='attempt'&&state.world.attempts?.find(a=>
      a.provenance?.requestId===r.provenance.requestId&&a.provenance.operationId===r.provenance.operationId&&
      (o.staff.some(w=>w.actorId===a.actorId)||partyId===a.actorId));
    const review=r?.kind==='review'&&owner.lastOutcome?.eventId===id&&owner.lastOutcome.success===true;
    const damage=reason==='damage';
    const passed=review||witness&&(damage?witness.outcome!=='uncertain':witness.outcome==='succeeded');
    need(r&&!r.preparationOnly&&passed&&r.at.day*1440+r.at.minute<=now&&
      !o.proofs.includes(id)&&!state.world.living.owners.some(a=>a.business?.operations?.proofs.includes(id)),
      'Supply distinct verified local performance evidence from a successful staff attempt or this estate’s successful review.');

    o.proofs.push(id);
    return id;
  };
  const authorizeSale=(qty,amount)=>{
    if(!pcOwns)return;
    if(o.mandate?.untilDay>=state.clock.day&&o.mandate.managerId===manager.id&&o.mandate.saleLimit>=qty&&amount>=qty*b.unitCp)o.mandate.saleLimit-=qty;
    else review=true;
  };
  const active=()=>need(owner.status==='waiting','Closed enterprises can only finish existing obligations or dispose of stock.');
  for(const [index,row] of e.entries.entries()){
    need(safeId(row?.id)&&row.id.length<=80&&!o.posted.includes(row.id),'Each enterprise entry needs a unique, stable id.');
    const {id,action,amountCp,quantity}=row;
    o.posted.push(id);
    const fields=(...extra)=>{const k=['action','id',...extra];keys(row,k,k);};
    const amount=()=>need(integer(amountCp,1,100000000),'Use a positive whole copper amount.');
    const count=()=>need(integer(quantity,1,10000),'Use a positive quantity in the established units.');
    if(action==='open'){
      need(index===0,'Open only as the first entry in an empty account.');
    }else if(action==='mandate'){
      fields('untilDay','payLimitCp','saleLimit');
      need(pcOwns&&integer(row.untilDay,state.clock.day,state.clock.day+3660)&&integer(row.payLimitCp,0,100000000)&&integer(row.saleLimit,0,100000),
        'Only an owner can delegate limited payments and sales with an explicit expiry.');
      o.mandate={...copy(row),managerId:manager.id,requestId:ctx.request.requestId,operationId:args.operationId};
      review=true;
    }else if(action==='fund'){
      fields('amountCp','beforeCp');amount();
      cash(party(b.ownerId),-amountCp,row.beforeCp);
      o.capitalCp+=amountCp;
      if(pcOwns)review=true;
    }else if(action==='commission'){
      fields('gateId','proofId');active();
      const gate=o.gates.find(g=>g.id===row.gateId);
      need(gate&&!gate.proofId,'Require an outstanding actual prerequisite.');
      gate.proofId=proof(row.proofId);
    }else if(action==='plan'){
      fields('gradeId');active();
      need(b.throughMinute===now,'Select the output grade at the full-day boundary before the shift starts.');
      o.activeGradeId=gradeFor(row.gradeId).id;
    }else if(action==='hire'){
      fields('actorId','role','dailyCp');active();
      need(b.throughMinute===now&&o.staff.length<100&&integer(row.dailyCp,1,10000000-b.wagesCp)&&
        ['worker','guard'].includes(row.role)&&row.actorId!==player.id&&
        !state.world.living.owners.some(site=>site.status==='waiting'&&site.business?.operations?.staff.some(s=>s.actorId===row.actorId))&&
        state.world.actors.some(a=>a.id===row.actorId),'Use a distinct available local hire before a shift starts.');
      consent(party(row.actorId),manager.id,'hire-'+id,1,row.dailyCp);
      o.staff.push({actorId:row.actorId,role:row.role,dailyCp:row.dailyCp,fromDay:o.days+1});
      b.wagesCp+=row.dailyCp;
      if(pcOwns)review=true;
    }else if(action==='buy'){
      fields('actorId','itemId','material','quantity','amountCp');active();amount();count();
      const seller=party(row.actorId),item=seller.inventory?.find(i=>i.id===row.itemId);
      need(seller.id!==player.id&&seller.id!==manager.id&&o.grades.some(g=>g.material!==null&&g.material===row.material)&&
        item?.kind==='goods'&&[item.material,item.id,item.definitionId].includes(row.material)&&!item.equipped&&!item.attuned&&!item.containerId&&!item.container&&!item.isContainer&&!item.charges&&
        integer(item.quantity,quantity)&&!seller.inventory.some(i=>i.containerId===item.id||i.container===item.id),
        'Use an independent supplier and available ordinary goods matching the established material.');
      consent(seller,manager.id,item.id,quantity,amountCp);
      cash(seller,amountCp);
      item.quantity-=quantity;
      if(!item.quantity)seller.inventory.splice(seller.inventory.indexOf(item),1);
      let input=o.inputs.find(m=>m.material===row.material);
      if(!input){input={material:row.material,stock:0,costCp:0};o.inputs.push(input);}
      input.stock+=quantity;input.costCp+=amountCp;
      if(pcOwns)review=true;
    }else if(action==='lead'){
      keys(row,['action','id','actorId','proofId','cashTerms','nextContact'],['actorId','proofId']);active();
      const a=independent(row.actorId);
      need(a.id!==manager.id,'Use an independent prospect.');
      const lead={id,actorId:a.id,proofId:proof(row.proofId,action),at:now};
      if(Object.hasOwn(row,'nextContact')){
        need(!row.cashTerms&&integer(row.nextContact,owner.nextDue)&&!absent(a)&&awake(a)&&a.locationId===owner.locationId&&
          !o.leads.some(l=>l.actorId===a.id&&l.nextContact!=null),'Agree a future local follow-up with an available customer only once.');
        Object.assign(lead,{nextContact:row.nextContact,stewardId:manager.id,status:'contacted'});
      }
      if(row.cashTerms){
        const terms=row.cashTerms;
        keys(terms,['gradeId','quantity','amountCp'],['gradeId','quantity','amountCp']);
        gradeFor(terms.gradeId);
        need((state.scene.locationId||state.scene.id)!==owner.locationId&&owner.lastOutcome?.eventId===row.proofId&&
          owner.lastOutcome.at.day*1440+owner.lastOutcome.at.minute===now&&integer(terms.quantity,1,10000)&&
          integer(terms.amountCp,1,100000000)&&money(party(a.id))>=terms.amountCp,
          'Use fresh, actual offscreen buyer terms from an independent review with a qualified local payer.');
        lead.cashTerms=copy(terms);
      }
      o.leads.push(lead);
    }else if(action==='damage'){
      fields('proofId');active();
      need(!o.broken,'Already awaiting repair.');
      o.broken=proof(row.proofId,action);
    }else if(['expense','repair','improve'].includes(action)){
      fields('actorId','amountCp','proofId');amount();
      const contractor=party(row.actorId);
      need(contractor.id!==manager.id&&contractor.id!==player.id,'Use a distinct actual contractor.');
      if(action==='repair')need(o.broken,'Record actual damage before a repair.');
      if(action==='improve')active();
      proof(row.proofId,action,contractor.id);
      consent(contractor,manager.id,'bill-'+id,1,amountCp);
      if(action==='repair')o.broken=false;
      if(action==='improve')o.assetsCp+=amountCp;
      else o.expenseCp+=amountCp;
      incur(o,'bill:'+id,action,contractor.id,amountCp);
      if(pcOwns)review=true;
    }else if(action==='pay'){
      fields('billId','beforeCp','amountCp');amount();
      const bill=o.bills.find(r=>r.id===row.billId);
      need(bill?.creditorId&&bill.creditorId!==player.id&&bill.dueCp>=amountCp,'Require an actual unpaid obligation with a known NPC creditor.');
      const creditor=party(bill.creditorId);
      if(pcOwns){
        if(o.mandate?.untilDay>=state.clock.day&&o.mandate.managerId===manager.id&&o.mandate.payLimitCp>=amountCp&&bill.dueDay<=o.days)
          o.mandate.payLimitCp-=amountCp;
        else review=true;
      }
      cash(creditor,amountCp,row.beforeCp);bill.dueCp-=amountCp;
    }else if(action==='contract'||action==='sale'){
      const terms=['action','id','actorId','gradeId','quantity','amountCp'];
      if(isService(o)){
        need(action==='contract'&&now===b.throughMinute,'Book actual service at a shift boundary. Service slots cannot be sold as stock.');
        terms.push('firstDay','lastDay','serviceBasis');
      }
      if(action==='sale')terms.push('beforeCp');
      keys(row,[...terms,'leadId'],terms);amount();count();
      const buyer=party(row.actorId),g=gradeFor(row.gradeId);
      need(buyer.id!==manager.id&&buyer.id!==b.ownerId,'An actual independent buyer is required.');
      if(action==='contract'){
        active();
        need(buyer.id!==player.id,'Player purchases require direct terms and paired custody.');
        if(row.leadId){
          const lead=o.leads.find(l=>l.id===row.leadId);
          need(lead?.status==='quoted'&&lead.actorId===buyer.id&&lead.nextContact>now&&lead.quote.gradeId===g.id&&
            lead.quote.quantity===quantity&&lead.quote.amountCp===amountCp,'Require the current unexpired quote for this customer and grade.');
          Object.assign(lead,{status:'booked',nextContact:null,orderId:id});
        }
        consent(buyer,manager.id,'contract-'+id,quantity,amountCp);
        o.orders.push({id,actorId:buyer.id,gradeId:g.id,quantity,amountCp,status:'confirmed',
          ...(isService(o)?reserveService(b,row,h):{}),
          confirmedAt:now,advanceCp:0,receivableCp:0,costCp:0,
          repeatOf:o.orders.findLast(x=>x.actorId===buyer.id&&x.status==='paid')?.id||null});
      }else{
        need(quantity<=g.stock-g.reserved,'Insufficient unreserved stock.');
        if(row.leadId){
          const lead=o.leads.find(l=>l.id===row.leadId);
          need(buyer.id!==player.id&&lead?.actorId===buyer.id&&lead.at===now&&!lead.saleId&&
            lead.cashTerms?.amountCp===amountCp&&lead.cashTerms.quantity===quantity&&lead.cashTerms.gradeId===g.id,
            'Use only the exact unconsumed terms of this independent contact.');
          lead.saleId=id;
        }else{
          consent(manager,buyer.id,owner.id+'-'+g.id,quantity,amountCp);
          if(buyer.id===player.id)review=true;
          else consent(buyer,manager.id,null,null,amountCp,'exchange');
        }
        cash(buyer,-amountCp,row.beforeCp);
        const costCp=release(g,quantity);
        o.expenseCp+=costCp;o.revenueCp+=amountCp;
        goods(buyer,g,quantity,id);
        o.orders.push({id,actorId:buyer.id,gradeId:g.id,quantity,amountCp,status:'paid',acceptedAt:now,
          advanceCp:0,receivableCp:0,costCp:0,recognizedCostCp:costCp});
      }
      authorizeSale(quantity,amountCp);
    }else{
      const order=o.orders.find(r=>r.id===row.orderId);
      need(order,'Use an existing confirmed contract before payment or delivery.');
      const grade=gradeFor(order.gradeId);
      if(isService(o))need(['accept','return','advance','collect','refund'].includes(action),
        'Service capacity cannot be shipped or reserved a second time.');
      if(['advance','collect','refund'].includes(action)){
        fields('orderId','amountCp','beforeCp');amount();
        const buyer=party(order.actorId);
        need(buyer.id!==player.id,'Require actual independent settlement.');
        if(action==='refund'){
          need(order.status==='returned'&&order.advanceCp>=amountCp,'Refund only a real returned shipment advance.');
          order.advanceCp-=amountCp;
          if(!order.advanceCp)order.status='cancelled';
          cash(buyer,amountCp,row.beforeCp);
          if(pcOwns)review=true;
        }else{
          if(action==='advance'){
            need(['confirmed','reserved','shipped'].includes(order.status)&&order.advanceCp+amountCp<=order.amountCp,'Advance exceeds confirmed unpaid terms.');
            order.advanceCp+=amountCp;
          }else{
            need(order.status==='accepted'&&order.receivableCp>=amountCp,'Collection exceeds accepted receivable.');
            order.receivableCp-=amountCp;
            if(!order.receivableCp)order.status='paid';
          }
          consent(buyer,manager.id,null,null,amountCp,'exchange');
          cash(buyer,-amountCp,row.beforeCp);
        }
      }else{
        fields('orderId');
        if(action==='reserve'){
          need(order.status==='confirmed'&&grade.stock-grade.reserved>=order.quantity,'Require sufficient unreserved confirmed grade.');
          grade.reserved+=order.quantity;order.status='reserved';
        }else if(action==='ship'){
          need(order.status==='reserved'&&!o.broken&&o.gates.every(g=>g.proofId),'Resolve actual readiness, reservation and repair before dispatch.');
          order.costCp=release(grade,order.quantity);
          grade.reserved-=order.quantity;order.status='shipped';order.shippedAt=now;
        }else{
          const delivered=isService(o)?order.status==='performed'||action==='return'&&order.status==='interrupted':order.status==='shipped';
          need(['accept','return'].includes(action)&&delivered,'Only completed work or an actual shipment can be accepted. Interrupted service can be returned.');
          const buyer=party(order.actorId);
          consent(buyer,manager.id,action+'-'+order.id,order.quantity,order.amountCp);
          if(action==='return'){
            if(!isService(o)){
              need(stock(o)+order.quantity<=b.capacity,'Arrange physical storage for the returned lot.');
              grade.stock+=order.quantity;grade.costCp+=order.costCp;
            }
            order.costCp=0;order.status=order.advanceCp?'returned':'cancelled';
          }else{
            order.receivableCp=order.amountCp-order.advanceCp;order.advanceCp=0;
            order.recognizedCostCp=order.costCp;
            o.revenueCp+=order.amountCp;o.expenseCp+=order.costCp;order.costCp=0;
            order.status=order.receivableCp?'accepted':'paid';order.acceptedAt=now;
            if(!isService(o))goods(buyer,grade,order.quantity,order.id);
          }
        }
      }
    }
  }
  reconcile(b,o,need);
  if(review)await authorize(service,ctx,args,'mechanical-resolution',
    'Only the exact listed financial terms and custody changes for '+owner.name+'. Do not infer spending, delegation or purchases from an inquiry.',
    {...e,ownerId:b.ownerId,operatorId:manager.id,priorCashCp:owner.business.cashCp,product:b.product,
      payees:e.entries.filter(r=>r.action==='pay').map(r=>o.bills.find(x=>x.id===r.billId).creditorId)});
  owner.business=b;state.world.localAgreements=agreements;
  for(const {actor,after} of staged.values()){
    if(after.currency)actor.currency=after.currency;
    if(after.inventory)actor.inventory=after.inventory;
  }
  return save(owner,{entries:copy(e.entries),accounts:balances(b,o),summary:'Recorded '+e.entries.length+' actual '+owner.name+' ledger entries.'});
}
