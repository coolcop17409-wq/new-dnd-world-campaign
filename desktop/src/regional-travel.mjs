// Private planning only. A generated situation is not a discovered actor,
// tactical position, reaction, decision, or license to play out a fight.
import {createHash} from 'node:crypto';
import {regionalEngine,ecologyIds} from './ecology-tables.mjs';
const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const text=s=>typeof s==='string'&&s.trim().length&&s.length<=420;
const list=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(text);
const fields=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k));
const categories={creature:'monster','dangerous group':'humanoid',hazard:'environment',social:'social',discovery:'discovery'};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

export function validateRegion(p){
  const e=p.ecology;
  if(e===undefined)return;
  need(fields(e,['country','continent','habitats','water','climate','facts','worldRefs','admissions','population','unlistedPolityEvidence'])&&
    text(e.country)&&text(e.continent)&&list(e.habitats,11)&&list(e.facts,40)&&list(e.worldRefs,8)&&
    (!e.unlistedPolityEvidence||text(e.unlistedPolityEvidence))&&
    ['admissions','population'].every(k=>e[k]===undefined||Array.isArray(e[k])&&e[k].length<=20),
    'Provide the actual country, continent, habitats, climate, water, local facts and regional sources.');
  try{regionalEngine().engine.plan([],{...e,region:p.region,light:'day'},'monster');}
  catch(err){need(false,err.message);}
}

function recent(state,trip){
  const rows=[];
  for(const t of [trip,...(state.world.journeys||[]).slice().reverse()]){
    for(const d of t.days.slice().reverse()){
      if(d.incident?.regional?.situation)rows.push(d.incident.regional);
      if(rows.length===6)return rows;
    }
  }
  return rows;
}

export function freezeRegion(state,t,day){
  const e=t.plan.ecology;
  if(!e)return;
  const previous=recent(state,t),facts=new Set(e.facts);
  const kind=t.road.weather.kind;
  if(['rain','heavy rain','storm'].includes(kind))facts.add('rain_or_high_water');
  if(kind==='strong wind')facts.add('strong_wind');
  if(t.road.exposureReview)facts.add('dangerous_weather');
  day.regional={engine:ecologyIds.selection,context:{...structuredClone(e),region:t.plan.region,facts:[...facts],
    recentFamilies:previous.map(r=>r.family),recentSituations:previous.map(r=>r.situation),
    recentThemes:previous.map(r=>r.theme).filter(Boolean)}};
}

function tablePlan(day,incident){
  const {engine,profiles}=regionalEngine(),{context,engine:pin}=day.regional;
  need(pin===ecologyIds.selection,'The saved regional rules are unavailable. Keep the original encounter.');
  return engine.plan(profiles,{...context,light:incident.phase},categories[incident.category]);
}

function choose(receipt,draw,kind,table){
  const digest=hash(table.rows.map(r=>[r.id,r.from,r.to]));
  const sides=table.sides;
  const singleton=table.rows.length===1;
  const face=singleton?1:draw(kind,sides,{digest,family:receipt.family||null,situation:receipt.situation||null});
  const row=regionalEngine().engine.pick(table,face);
  receipt.draws[kind]={digest,sides,face:singleton?null:face,selected:row.id,...(singleton?{reason:'only eligible choice'}:{})};
  return row;
}

export function generateSituation(day,incident,draw){
  if(!day.regional)return;
  const plan=tablePlan(day,incident);
  const receipt=incident.regional={engine:day.regional.engine,draws:{},profilesReviewed:plan.profileCount};
  if(!plan.sides){
    receipt.blocked='No eligible regional situation. Keep the original category and obtain a grounded ruling.';
    return;
  }
  const family=choose(receipt,draw,'family',plan);
  receipt.family=family.id;
  const s=choose(receipt,draw,'situation',family.situations);
  Object.assign(receipt,{situation:s.label||s.id,theme:s.theme||null,hostility:s.hostility||null,
    requiresRoster:!!family.variants?.length,eligibleProfiles:family.variants?.length||0});
}

export function freezeGrouping(state,t,grouping){
  const r=t.incident.regional;
  if(!r?.requiresRoster){
    need(!grouping,'This situation has no regional creature roster.');
    return;
  }
  need(!r.grouping&&fields(grouping,['basis','minIndividuals','maxIndividuals','sameFamilyMix','pairings'])&&
    text(grouping.basis)&&typeof grouping.sameFamilyMix==='boolean'&&Number.isInteger(grouping.maxIndividuals)&&
    grouping.maxIndividuals>0&&grouping.maxIndividuals<=20&&Number.isInteger(grouping.minIndividuals??1)&&
    (grouping.minIndividuals??1)>=1&&(grouping.minIndividuals??1)<=grouping.maxIndividuals&&
    (grouping.pairings===undefined||Array.isArray(grouping.pairings)&&grouping.pairings.length<=8&&
      grouping.pairings.every(x=>fields(x,['anchorRef','anchorGroup','supportRef','basis','maxCount'])&&
        (text(x.anchorRef)||text(x.anchorGroup))&&text(x.supportRef)&&text(x.basis)&&Number.isInteger(x.maxCount)&&x.maxCount>0&&x.maxCount<=20)),
    'Freeze one evidence-based group size and mixing policy before selecting severity or a roster.');
  const participants=[state.character,...state.party].filter(a=>t.actorIds.includes(a.id));
  need(Number.isInteger(state.character.level)&&state.character.level>=1&&state.character.level<=20,
    'The participating character level is required.');
  r.grouping=structuredClone(grouping);
  r.party={vLevel:state.character.level,participants:participants.length,
    members:participants.map(a=>({id:a.id,level:a.level??null}))};
}

export function generateRoster(day,incident,draw){
  const r=incident.regional;
  if(!r?.requiresRoster)return;
  const {engine}=regionalEngine(),plan=tablePlan(day,incident);
  const face=key=>r.draws[key].face??1;
  const selection=engine.selectionPlan(plan,face('family'),face('situation'),{
    grouping:r.grouping,party:r.party,hostile:!!incident.severity,severity:incident.severity??null});
  if(selection.blocked){r.blocked=selection.blocked;return;}
  const group=choose(r,draw,'group',selection.table);
  const source=choose(r,draw,'source',group.sources);
  const topology=choose(r,draw,'topology',source.profile.composition);
  const form=choose(r,draw,'composition',topology.forms);
  choose(r,draw,'version',form.versions);
  const choices=Object.fromEntries(['group','source','topology','composition','version'].map(k=>[k,face(k)]));
  r.roster=JSON.parse(JSON.stringify(engine.selectRoster(selection,choices)));
}
