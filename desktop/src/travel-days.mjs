import {randomInt} from 'node:crypto';
import {mechanicsFor} from './mechanics-v5.mjs';
import {sourceJSON} from './campaign-import.mjs';
import {storageIndex} from './storage.mjs';
import {monster2014} from './srd-2014.mjs';
import {applyRoad,validateRoad} from './road-conditions.mjs';
import {materializeRegional} from './regional-creatures.mjs';
import {applyFatiguePace} from './travel-exposure.mjs';
import {validateRegion,freezeRegion,generateSituation,generateRoster} from './regional-travel.mjs';

const copy=structuredClone;
const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const requireTrip=(ok,message,code='INVALID_ACTION')=>{if(!ok)throw Object.assign(Error(message),{code});};
const need=requireTrip;
const text=s=>typeof s==='string'&&s.trim().length>0&&s.length<=420;
const tiers=['patrolled','trade','frontier','remote','monster'];
// A standalone desktop campaign has no archive to read. Check this edition
// against the campaign's travel-encounters module in the regression suite.
const standard={die_sides:100,rates:{patrolled:[7,3],trade:[15,7],frontier:[30,20],remote:[40,30],monster:[50,40]},
  max_consecutive_days:2,leg_cap_numerator:7,leg_cap_denominator:10,single_day_exception:true,
  rolling_window_days:10,rolling_window_cap:7,one_per_day:true,skip_secured_night:true};

export function travelRules(state){
  if(!state.sourceImport)return copy(standard);
  const archive=state.sourceImport.archive;
  const profile=sourceJSON(archive,archive.source.profilePath);
  const selection=sourceJSON(archive,profile.ruleset_path);
  const path=selection.modules.find(p=>p.endsWith('/travel-encounters/module.json'));
  if(!path)return null;
  const t=sourceJSON(archive,path).settings?.travel;
  need(t?.die_sides===100&&tiers.every(k=>Array.isArray(t.rates?.[k])&&t.rates[k].length===2&&
    t.rates[k].every(n=>integer(n,0,100)))&&integer(t.max_consecutive_days,1,10)&&
    integer(t.leg_cap_denominator,1,100)&&integer(t.leg_cap_numerator,0,t.leg_cap_denominator)&&
    integer(t.rolling_window_days,2,100)&&integer(t.rolling_window_cap,1,t.rolling_window_days)&&
    [t.single_day_exception,t.one_per_day,t.skip_secured_night].every(x=>typeof x==='boolean'),
    'Verify the selected travel encounter settings in the imported rules.');
  return copy(t);
}

function mountSheet(a){
  if(!/^(riding horse|draft horse|warhorse|pony|mule|camel)\|MM$/i.test(a.regionalRef))return false;
  const cr=({0.125:'1/8',0.25:'1/4',0.5:'1/2'})[a.cr]??a.cr;
  const approved=monster2014(a.regionalRef,cr)?.reference;
  return approved&&a.sourceReferences?.some(ref=>ref?.key===approved.key&&ref.sha256===approved.sha256);
}

export function planTravel(state,options,minutes,ids){
  const fields=['mode','region','terrain','pace','risk','days','dayMinutes','mounts','exposure','conditions','weatherBasis','supplyBasis','arrivalCamp',
    'distanceMiles','grade','weather','ecology'];
  need(options&&typeof options==='object'&&Object.keys(options).every(k=>fields.includes(k))&&
    ['foot','mounted','cart'].includes(options.mode)&&['slow','normal','fast'].includes(options.pace)&&
    text(options.region)&&text(options.terrain)&&['ordinary','authored'].includes(options.exposure)&&
    (options.arrivalCamp===undefined||typeof options.arrivalCamp==='boolean')&&
    (options.exposure==='authored'&&options.risk==null||tiers.includes(options.risk))&&
    (options.supplyBasis==null||text(options.supplyBasis))&&
    (options.conditions==null?options.weatherBasis==null:text(options.conditions)&&text(options.weatherBasis)),
    'Fix the overland mode, pace, region, terrain, exposure and actual risk tier. Changed conditions need evidence.');
  const dayMinutes=options.dayMinutes??480,mounts=options.mounts??0;
  validateRoad(options,minutes);
  validateRegion(options);
  need(integer(dayMinutes,1,480)&&minutes>0&&(options.days===null||
    integer(options.days,1,525600)&&options.days===Math.ceil(minutes/dayMinutes)),
    'Declare a consistent planned leg and daily travel minutes (up to eight hours), or null days for a rolling window.');
  need(options.mode==='foot'?mounts===0:integer(mounts,1,100)&&text(options.supplyBasis),
    'Establish the actual riding or draft animals and their available supplies.');
  const source=state.liveState?.travel;
  if(state.sourceImport&&integer(source?.healthy_horses))need(mounts<=source.healthy_horses,
    'There are not enough verified healthy horses for this party.');
  const people=[state.character,...state.party,...state.world.actors].filter(a=>ids.includes(a.id));
  need(people.length===ids.length&&new Set(ids).size===ids.length,'Identify the actual travel party.');
  const mountIds=people.filter(a=>state.world.actors.includes(a)&&mountSheet(a)).map(a=>a.id);
  need(mountIds.length<=mounts,'Count all participating mounts in the feed requirement.');
  const eaters=people.filter(a=>!mountIds.includes(a.id)&&a.speciesId!=='reborn-vrgr'&&a.ancestry!=='Reborn'&&a.needsFood!==false).map(a=>a.id);
  return {...copy(options),dayMinutes,mounts,...(mountIds.length?{mountIds}:{}),eaters,rules:travelRules(state)};
}

export function updateTravelConditions(trip,change,basis){
  need(['overnight','blocked'].includes(trip.status)&&trip.plan&&change&&typeof change==='object'&&
    Object.keys(change).length&&Object.keys(change).every(k=>['region','terrain','risk','conditions','weatherBasis','grade','weather','ecology'].includes(k))&&
    Object.entries(change).every(([k,v])=>['weather','ecology'].includes(k)||text(v))&&(!change.risk||tiers.includes(change.risk))&&
    !!change.conditions===!!change.weatherBasis,
    'Only a new travel day can change region, terrain or risk. Changed weather needs its own evidence.');
  need(!change.region||!trip.plan.ecology||change.ecology,'Update the regional evidence before entering a different region.');
  if(change.weather){delete trip.plan.conditions;delete trip.plan.weatherBasis;}
  if(change.conditions)delete trip.plan.weather;
  Object.assign(trip.plan,copy(change));
  validateRoad(trip.plan,trip.minutes);
  validateRegion(trip.plan);
  trip.basis=basis;
}

function stockType(item){
  if(!integer(item.quantity)||!item.quantity||item.unlimited||item.equipped||
    item.custodyUncertain||item.custody&&item.custody!=='carried')return;
  if(item.definitionId==='rations'||/^(?:day of )?rations?(?: \(1 day\))?$/i.test(item.name))return 'ration_days';
  if(/^(?:day of )?feed(?: \(1 day\))?$/i.test(item.name))return 'feed_days';
}
function accessible(item,index){
  const seen=new Set();
  for(let current=item;current;){
    if(seen.has(current)||current.referenceOnly||current.custodyUncertain||
      current.custody&&current.custody!=='carried')return false;
    seen.add(current);
    current=index.bags.get(index.parent(current));
  }
  return true;
}
const supplyKeys=['ration_days','feed_days'];
const title={ration_days:'rations',feed_days:'feed'};
function sourceStack(state,k){
  return state.character.inventory.find(i=>i.id==='source-item-'+state.character.id+'-'+title[k]+'-1-day');
}

// Imported counters and their display stacks describe the same stock.
// Do not count historical acquisitions or a non-traveling companion's bag.
function debit(state,p,amounts,preview=false){
  const source=state.sourceImport&&state.liveState?.supplies;
  const stock={ration_days:0,feed_days:0},items={},shared={};
  const index=storageIndex(state.character);
  const before={};
  for(const key of supplyKeys){
    if(integer(source?.[key])){
      const n=state.supplies?.[key]??source[key],item=sourceStack(state,key);
      need(integer(n)&&(!item||item.quantity===n),'Reconcile the shared '+title[key]+' counter and inventory before traveling.');
      if(amounts[key])need(text(p.supplyBasis),'Confirm access to the imported party supplies for this trip.');
      shared[key]=n;
    }
    const mirror=shared[key]!=null?sourceStack(state,key):null;
    items[key]=index.goods.filter(i=>i!==mirror&&stockType(i)===key&&accessible(i,index));
    stock[key]=items[key].reduce((sum,i)=>sum+i.quantity,shared[key]||0);
    before[key]=stock[key];
    need(stock[key]>=amounts[key],'Insufficient '+title[key]+'. Need '+amounts[key]+', have '+stock[key]+'. Resolve the shortfall before continuing.','TRAVEL_SUPPLIES_REQUIRED');
  }
  const after=mechanicsFor().dailySupplies(stock,amounts);
  if(preview)return;
  const debits=[];
  for(const key of supplyKeys){
    let left=amounts[key];
    if(!left)continue;
    if(shared[key]){
      const taken=Math.min(shared[key],left);
      state.supplies??=copy(source);
      state.supplies[key]=shared[key]-taken;
      const item=sourceStack(state,key);
      if(item)item.quantity=state.supplies[key];
      debits.push({key,source:'shared',amount:taken});
      left-=taken;
    }
    if(left)for(const item of items[key]){
      const n=Math.min(left,item.quantity);
      item.quantity-=n;left-=n;
      debits.push({key,itemId:item.id,amount:n});
      if(!left)break;
    }
  }
  return {before,consumed:copy(amounts),after,debits};
}

// A player can decide to walk back after actually arriving. Only an
// unchanged, short reverse leg shares the outgoing day's check and supplies.
// A changed route, new party, weather roll or overnight still needs review.
export function sameDayReturn(state,trip){
  if(state.world.travelHistory?.lastDate!==state.clock.day||trip.originKind!=='chat'||trip.days?.length)return null;
  const prior=state.world.journeys?.at(-1),day=prior?.days?.at(-1),p=trip.plan;
  if(!p||prior?.originKind!=='chat'||prior.status!=='arrived'||!day?.closed||!day.day||
    prior.arrived?.day!==state.clock.day||day.started.day!==state.clock.day||day.camp||day.left!==0||
    prior.days.length!==1||prior.from!==trip.to||prior.to!==trip.from||prior.minutes!==trip.minutes||
    prior.routeId!==trip.routeId||prior.actorIds.length!==trip.actorIds.length||!prior.actorIds.every(id=>trip.actorIds.includes(id)))return null;
  const old=prior.plan;
  if(!old||p.mode!=='foot'||p.exposure!=='ordinary'||p.arrivalCamp||old.arrivalCamp||
    old.weather||p.weather||old.conditions||p.conditions||prior.road?.grade!=='normal'||prior.road?.difficult||prior.road.fatigue||
    (p.grade??p.terrain)==='blocked'||(p.grade??p.terrain)==='difficult'||
    !['mode','pace','exposure','risk','distanceMiles','region','terrain'].every(k=>old[k]===p[k])||
    old.eaters.length!==p.eaters.length||!old.eaters.every(id=>p.eaters.includes(id)))return null;
  const elapsed=(day.priorTravelMinutes??0)+day.minutes;
  if(elapsed+trip.minutes>Math.min(480,p.dayMinutes,old.dayMinutes)||state.clock.minute+trip.minutes>=1440)return null;
  return {journeyId:prior.id,elapsed};
}

export function startTravelDay(service,ctx,trip){
  const state=ctx.state;
  const p=trip.plan,source=state.travel||state.liveState?.travel;
  const rolling=state.world.travelHistory??{
    streak:source?.occurrence_streak??0,days:[],count:0
  };
  const inherited=rolling.count===0&&!!state.sourceImport&&!!(source?.skip_night_occurrence||source?.daily_debit_pending||source?.rest_pending);
  const back=ctx.reviewAttempt?.replay&&ctx.reviewAttempt.failureCode?null:sameDayReturn(state,trip);
  need(back||rolling.lastDate!==state.clock.day,'This travel day is already accounted for. Keep its itinerary together.');
  const initial=inherited&&source.skip_night_occurrence;
  if(inherited&&integer(source.occurrence_window,1)&&integer(source.occurrence_day_count)){
    trip.priorDays=source.occurrence_day_count;
    trip.capDays=source.occurrence_window;
  }
  const consume=!back&&(!inherited||source.daily_debit_pending!==false);
  const costs={ration_days:consume?p.eaters.length:0,feed_days:consume?p.mounts:0};
  debit(state,p,costs,true);
  const window={number:trip.days.length+1,basis:trip.basis};
  applyRoad(trip,drawFor(service,ctx,trip,window,'day'));
  if(trip.road.blocked)return null;
  const supplies=debit(state,p,costs);
  state.world.travelHistory=rolling;
  const minutes=Math.min(p.dayMinutes,trip.remaining);
  const day={number:trip.days.length+1,started:copy(state.clock),minutes,left:minutes,
    risk:p.risk??null,region:p.region,terrain:p.terrain,basis:trip.basis,supplies,streak:rolling.streak,
    ...(p.conditions?{conditions:p.conditions,weatherBasis:p.weatherBasis}:{}),
    prior:rolling.days.slice(),occurrenceCount:(trip.priorDays||0)+trip.days.filter(d=>d.occurred&&!d.inheritedOccurrence).length,
    ...(inherited?{inherited:true}:{}),...(initial?{inheritedOccurrence:true,occurred:true,day:{eligible:false,reason:'already_played'}}:{})};
  applyFatiguePace(state,trip,day);
  if(back){
    need(back.elapsed+trip.remaining<=Math.min(p.dayMinutes,480)&&state.clock.minute+trip.remaining<1440,
      'The return at the current pace exceeds the remaining travel day.');
    day.sharedWith=back.journeyId;
    day.priorTravelMinutes=back.elapsed;
    day.day={eligible:false,reason:'already_played'};
  }
  day.road=copy(trip.road);
  freezeRegion(state,trip,day);
  trip.days.push(day);
  if(inherited){
    state.travel??=copy(source);
    state.travel.daily_debit_pending=false;
  }
  return day;
}

// Show the die and the phase, never the private regional notes or actor data.
// World dice do not consume a player's delegated rolls.
function drawFor(service,ctx,trip,day,phase){
  return (kind,sides,details)=>travelDie(service,ctx,trip,day,phase,kind,details,sides);
}
function travelDie(service,ctx,trip,day,phase,kind,details,sides=100){
  need(integer(sides,1,2147483647),'Invalid regional draw range.');
  const id=['travel',trip.id,day.number,phase,kind].join(':');
  const spec={id,kind,phase,sides,from:trip.from,to:trip.to,actors:trip.actorIds,
    day:day.number,at:copy(ctx.state.clock),plan:trip.plan,basis:day.basis,details};
  const roll=service.store.receipt(ctx.id,ctx.request.requestId,'dice:'+id,spec,()=>{
    const face=randomInt(1,sides+1);
    return {id,actorId:'world',purpose:'travel-'+phase+'-'+kind,visibility:'public',sides,count:1,dc:null,
      faces:[face],total:face,modifier:0,source:'node_crypto_randomInt'};
  });
  if(ctx.reviewAttempt)ctx.reviewAttempt.drewDice=true;
  if(!ctx.evidence.rolls.some(r=>r.id===id))ctx.evidence.rolls.push(copy(roll));
  return roll.total;
}

export function checkWindow(service,ctx,trip,day,phase){
  need(!day[phase],'This travel window is already settled.');
  const p=trip.plan,travel=p.rules;
  if(!travel||p.exposure!=='ordinary'||day.inheritedOccurrence){
    day[phase]={eligible:false,reason:day.inheritedOccurrence?'already_played':!travel?'not_selected':'authored'};
    return;
  }
  const input={risk:day.risk,phase,leg_days:trip.capDays??p.days,days_with_occurrence:day.occurrenceCount,
    rolling_days:day.prior.slice(1-travel.rolling_window_days),streak:day.streak,
    secured:day.camp==='secure',day_occurred:!!day.occurred,day_face:day.day?.face??null};
  const {travelOccurrence}=mechanicsFor({travel});
  const eligibility=travelOccurrence(input);
  if(!eligibility.eligible){day[phase]=eligibility;return;}
  const face=travelDie(service,ctx,trip,day,phase,'occurrence',input);
  const result=day[phase]={...travelOccurrence({...input,face}),face};
  if(!result.occurred)return;
  const type=travelDie(service,ctx,trip,day,phase,'type',{face});
  result.typeFace=type;
  result.category=type<=42?'creature':type<=59?'dangerous group':type<=76?'hazard':type<=92?'social':'discovery';
  day.occurred=true;
  trip.incident={phase,category:result.category,at:copy(ctx.state.clock),
    eventIndex:ctx.state.world.events?.length||0};
  generateSituation(day,trip.incident,drawFor(service,ctx,trip,day,phase));
}

export function selectRoster(service,ctx,trip,day){
  generateRoster(day,trip.incident,drawFor(service,ctx,trip,day,trip.incident.phase));
  if(trip.incident.regional?.roster)materializeRegional(ctx.state,trip);
}

export function hostileWindow(service,ctx,trip,day,eventId){
  const incident=trip.incident;
  need(incident&&!incident.severity,'This incident already has its severity.');
  const n=travelDie(service,ctx,trip,day,incident.phase,'severity',{eventId,category:incident.category,
    grouping:incident.regional?.grouping??null});
  incident.severityFace=n;
  incident.severity=n<=30?'manageable':n<=75?'serious':n<=95?'deadly':'overwhelming';
  incident.hostilityEventId=eventId;
  incident.eventIndex=ctx.state.world.events.length;
  selectRoster(service,ctx,trip,day);
}

export function endTravelDay(state,trip,day){
  if(day.closed)return;
  day.closed=true;
  if(day.sharedWith)return;
  const history=state.world.travelHistory;
  history.count++;
  history.lastDate=day.started.day;
  if(trip.plan.exposure==='ordinary'&&trip.plan.rules){
    history.days.push(!!day.occurred);
    history.days=history.days.slice(-trip.plan.rules.rolling_window_days);
    if(!day.inheritedOccurrence)history.streak=day.occurred?history.streak+1:0;
  }
  if(state.sourceImport){
    state.travel??=copy(state.liveState.travel||{});
    Object.assign(state.travel,{occurrence_streak:history.streak,skip_night_occurrence:!!day.occurred,
      occurrence_day_count:day.occurrenceCount+(day.occurred&&!day.inheritedOccurrence?1:0)});
  }
}
