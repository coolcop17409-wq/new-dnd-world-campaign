// One mile is 960 units. All three paces and half-speed movement have
// integral rates per minute, so stopping repeatedly never loses distance.
const rates={slow:36,normal:48,fast:60};
const surfaces=['normal','difficult','blocked'];
const kinds=['clear','rain','heavy rain','fog','snow','blizzard','strong wind','storm','extreme heat','extreme cold'];
const text=s=>typeof s==='string'&&s.trim()&&s.length<=420;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const condition=x=>kinds.includes(x.kind)&&surfaces.includes(x.ground);
const grade=p=>p.grade??(surfaces.includes(p.terrain)?p.terrain:'normal');

export function validateRoad(p,minutes){
  need(surfaces.includes(grade(p)),'Choose normal, difficult or blocked ground for this segment.');
  if(p.distanceMiles!==undefined){
    const miles=p.distanceMiles;
    need(Number.isFinite(miles)&&miles>0&&miles<=30000&&Number.isSafeInteger(miles*960)&&
      Math.ceil(miles*960/rates[p.pace])===minutes,
      'Use the established mileage and easy-ground time at the selected pace. Do not apply terrain twice.');
  }
  const w=p.weather;
  if(w===undefined)return;
  need(text(w?.basis)&&p.conditions==null,'Use a single grounded weather observation or predeclared regional table.');
  if(w.table!==undefined){
    need(fields(w,['season','basis','table'])&&text(w.season)&&Array.isArray(w.table)&&w.table.length>=2&&w.table.length<=12&&
      w.table.every(r=>fields(r,['kind','ground','weight'])&&condition(r)&&Number.isInteger(r.weight)&&r.weight>0)&&
      w.table.reduce((n,r)=>n+r.weight,0)===100,'A seasonal weather table needs supported conditions and positive weights totaling 100.');
  }else need(fields(w,['kind','ground','basis'])&&condition(w),'Give observed weather, its grounded effect on the road and the evidence.');
}

function forecast(p,draw){
  const w=p.weather;
  if(!w)return {kind:p.conditions||null,basis:p.weatherBasis||null,ground:'normal'};
  if(!w.table)return structuredClone(w);
  const face=draw('weather',100,{weather:w});
  let end=0;
  const row=w.table.find(r=>(end+=r.weight)>=face);
  return {kind:row.kind,ground:row.ground,season:w.season,basis:w.basis,face};
}

export function roadEffects(p,w){
  const ground=[grade(p),w.ground];
  const difficult=ground.includes('difficult');
  const blocked=ground.includes('blocked');
  const pace=rates[p.pace];
  return {weather:w,grade:grade(p),blocked,difficult,
    rate:blocked?0:difficult?pace/2:pace,
    passivePerceptionModifier:p.pace==='fast'?-5:0,stealthPace:p.pace==='slow',
    heavyObscurement:['fog','heavy rain','blizzard'].includes(w.kind),
    hearingDisadvantage:['strong wind','heavy rain','blizzard'].includes(w.kind),
    exposureReview:['extreme heat','extreme cold','blizzard'].includes(w.kind)};
}

export function applyRoad(trip,draw){
  const p=trip.plan;
  const effects=roadEffects(p,forecast(p,draw));
  const regular=rates[p.pace];
  const done=trip.totalMinutes-trip.remaining;
  trip.unitsLeft??=p.distanceMiles!=null?p.distanceMiles*960:trip.remaining*regular;
  trip.road=effects;
  if(effects.blocked)return;
  trip.remaining=Math.ceil(trip.unitsLeft/effects.rate);
  trip.totalMinutes=done+trip.remaining;
  // Keep an imported cap and any declared rolling journey. Only an actual
  // rate change can revise a fixed estimate for the untraveled part.
  if(p.days!==null&&trip.priorDays===undefined){
    trip.capDays=trip.days.length+Math.ceil(trip.remaining/p.dayMinutes);
  }
}

export function advanceRoad(trip,n){
  if(trip.road)trip.unitsLeft=Math.max(0,trip.unitsLeft-n*trip.road.rate);
}

export function roadView(t){
  if(!t.road)return {};
  const r=t.road;
  return {weather:r.weather.kind,ground:r.blocked?'blocked':r.difficult?'difficult':'normal',
    ...(t.plan.distanceMiles!=null?{milesLeft:Math.ceil(t.unitsLeft/96)/10}:{}),
    passivePerceptionModifier:r.passivePerceptionModifier,stealthPace:r.stealthPace,
    heavyObscurement:r.heavyObscurement,hearingDisadvantage:r.hearingDisadvantage,exposureReview:r.exposureReview};
}
