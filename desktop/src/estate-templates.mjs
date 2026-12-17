// A template describes how capacity is consumed. Each undertaking supplies
// its own title, staff, prices, operating dates and inspected physical asset.
export const estateTemplates={
  'goods-producer':{mode:'goods',role:'worker',unit:'finished goods'},
  farm:{mode:'harvest',role:'worker',unit:'harvested units'},
  storage:{mode:'service',role:'worker',unit:'occupied storage units'},
  inn:{mode:'service',role:'worker',unit:'occupied rooms'},
  'landlord-security':{mode:'service',role:'guard',unit:'tenancies or staffed posts'},
  'ferry-taxi':{mode:'service',role:'worker',unit:'passenger seats',exclusive:true}
};

export function applyTemplate(row,owner,state,h){
  const {need,text,integer,safeId}=h;
  if(row.template===undefined){
    need(row.assetId===undefined&&row.harvestDays===undefined,'Select a template for asset or harvest scheduling.');
    return {};
  }
  need(typeof row.template==='string'&&Object.hasOwn(estateTemplates,row.template),'Choose an established estate template.');
  const spec=estateTemplates[row.template];
  need(safeId(row.assetId)&&row.gates.length>0&&row.staff.some(s=>s.role===spec.role)&&
    !state.world.living.owners.some(r=>r.id!==owner.id&&r.business?.operations?.assetId===row.assetId),
    'Give this site its own asset, required staff and an inspection gate.');
  if(spec.mode==='service')need(row.grades.every(r=>r.material===null&&r.perUnit===0&&text(r.unit,60)),
    'Service slots do not manufacture goods.');
  if(spec.mode==='harvest'){
    need(Array.isArray(row.harvestDays)&&row.harvestDays.length>0&&row.harvestDays.length<=360&&
      row.harvestDays.every(n=>integer(n,1,99999))&&new Set(row.harvestDays).size===row.harvestDays.length,
      'Supply distinct verified crop dates measured from the first operating day.');
  }else need(row.harvestDays===undefined,'Only a farm uses harvest dates.');
  return {template:row.template,assetId:row.assetId,...(row.harvestDays?{harvestDays:[...row.harvestDays]}:{})};
}

export const isService=o=>estateTemplates[o.template]?.mode==='service';
export function reserveService(b,row,h){
  const o=b.operations,{firstDay,lastDay,quantity}=row;
  h.need(h.integer(firstDay,o.days+1,99999)&&h.integer(lastDay,firstDay,Math.min(99999,firstDay+359))&&
    h.text(row.serviceBasis,500)&&!o.broken&&o.gates.every(g=>g.proofId),
    'Verify service, custody or route terms, actual readiness and bounded future operating days.');
  for(let day=firstDay;day<=lastDay;day++){
    const occupied=o.orders.filter(r=>r.status==='confirmed'&&r.firstDay<=day&&day<=r.lastDay)
      .reduce((sum,r)=>sum+r.quantity,0);
    h.need((!o.workDays||o.workDays.includes((day-1)%o.cycleDays+1))&&
      occupied+quantity<=Math.min(b.capacity,b.outputPerDay)&&(!estateTemplates[o.template].exclusive||!occupied),
      'The site or craft is closed or already committed for that date.');
  }
  return {firstDay,lastDay,serviceBasis:row.serviceBasis,workedDays:0};
}

// An unsuccessful day ties up booked capacity until the original end date.
// Acceptance and any refund require the customer's own decision.
export function performServices(o,day,available,result){
  for(const order of o.orders){
    if(order.status!=='confirmed'||day<order.firstDay||day>order.lastDay)continue;
    if(available){
      order.workedDays++;
      result.serviceUnits=(result.serviceUnits||0)+order.quantity;
    }else (order.missedDays??=[]).push(day);
    if(day===order.lastDay)order.status=order.missedDays?.length?'interrupted':'performed';
  }
}
