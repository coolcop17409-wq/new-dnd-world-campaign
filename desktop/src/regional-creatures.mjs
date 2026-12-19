import {monster2014} from './srd-2014.mjs';
import {sceneLocationId} from './local-interaction.mjs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
const abilities=['strength','dexterity','constitution','intelligence','wisdom','charisma'];
const slug=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const mod=n=>Math.floor((n-10)/2);

// Match entire effect clauses. A rider with a further consequence must
// never be shortened to a generic hit or a simpler saving throw.
function attack(row,a){
  const reach=a.desc.match(/^Melee Weapon Attack: [+-]\d+ to hit, reach (\d+) ft\., one (?:target|creature)\./i);
  const range=a.desc.match(/^Ranged Weapon Attack: [+-]\d+ to hit, range (\d+)\/(\d+) ft\., one (?:target|creature)\./i);
  const damage=a.damage?.[0];
  if(!(reach||range)||!Number.isInteger(a.attack_bonus)||a.damage?.length!==1||!damage.damage_type?.index||
    !/^\d+d\d+(?:[+-]\d+)?$/.test(damage.damage_dice))return [];
  const prone=a.desc.match(/\. Hit: \d+ \([^)]+\) \w+ damage\. If the target is a creature, it must succeed on a DC (\d+) Strength saving throw or be knocked prone\.$/i);
  const poison=a.desc.match(/\. Hit: \d+ \([^)]+\) \w+ damage, and the target must make a DC (\d+) Constitution saving throw, taking \d+ \((\d+)d(\d+)\) poison damage on a failed save, or half as much damage on a successful one\.$/i);
  if(!prone&&!poison&&!/\. Hit: \d+ \([^)]+\) \w+ damage\.$/.test(a.desc))return [];
  return [{id:slug(a.name),name:a.name,attackBonus:a.attack_bonus,ranged:!!range,
    range:Number((reach||range)[1]),...(range?{longRange:Number(range[2])}:{}),
    damage:{dice:damage.damage_dice,type:damage.damage_type.index},
    ...(prone?{onHit:{kind:'prone',ability:'str',dc:Number(prone[1])}}:{}),
    ...(poison?{onHit:{kind:'poison',ability:'con',dc:Number(poison[1]),count:Number(poison[2]),sides:Number(poison[3])}}:{})}];
}

function fixedSequence(multi,attacks){
  if(multi?.multiattack_type!=='actions'||!Array.isArray(multi.actions)||
    !/^The [\w -]+ makes (two|three) [^.!?]+\.$/i.test(multi.desc)||/\b(or|may|can|if|instead|different)\b/i.test(multi.desc))return;
  const order=[];
  for(const part of multi.actions){
    const matches=attacks.filter(a=>a.name===part.action_name&&!a.ranged);
    if(matches.length!==1||![1,2,3].includes(part.count))return;
    for(let n=0;n<part.count;n++)order.push(matches[0].id);
  }
  if(order.length===(/makes two /i.test(multi.desc)?2:3))return order;
}

export function creatureInstance(sheet,ref,id,locationId,number){
  const {row:r,reference}=sheet;
  const scores=Object.fromEntries(abilities.map(k=>[k.slice(0,3),r[k]]));
  const trained=r.proficiencies.map(p=>({id:p.proficiency.index,modifier:p.value}));
  const saves=Object.entries(scores).map(([id,n])=>({id,modifier:trained.find(p=>p.id==='saving-throw-'+id)?.modifier??mod(n)}));
  const skills=trained.filter(p=>p.id.startsWith('skill-')).map(p=>({...p,id:p.id.slice(6)}));
  const traits=r.special_abilities||[];
  const actions=r.actions||[];
  const features=[...traits,...actions,...(r.reactions||[]),...(r.legendary_actions||[])].map((a,i)=>
    ({id:'srd-'+i+'-'+slug(a.name),name:a.name,description:a.desc}));
  const attacks=actions.flatMap(a=>attack(r,a));
  const multi=actions.find(a=>a.name==='Multiattack');
  const conditional=traits.some(a=>/charge|sneak attack|pounce|surprise attack|brute|ambusher/i.test(a.name));
  const sequence=!conditional&&fixedSequence(multi,attacks);
  return {id,name:r.name+(number?' '+number:''),regionalRef:ref,locationId,description:r.name,
    publicDescription:r.size+' '+r.type,visible:false,localFiction:true,statsComplete:true,
    sourceReferences:[structuredClone(reference)],size:r.size,type:r.type,cr:r.challenge_rating,
    ac:sheet.ac??r.armor_class[0].value,hp:{max:r.hit_points,current:r.hit_points,temp:0},
    ...(r.index==='ankheg'?{proneAC:r.armor_class.find(a=>a.condition?.index==='prone').value}:{}),
    speed:parseInt(r.speed.walk??'0',10),speeds:structuredClone(r.speed),senses:structuredClone(r.senses),
    abilities:scores,initiative:mod(scores.dex),saves,skills,attacks,features,
    specialTurn:conditional||!!multi&&!sequence,
    ...(sequence?{multiattack:sequence}:{}),
    packTactics:traits.some(a=>a.name==='Pack Tactics'),
    immunities:[...r.damage_immunities],resistances:[...r.damage_resistances],vulnerabilities:[...r.damage_vulnerabilities],
    conditionImmunities:r.condition_immunities.map(c=>c.index),
    resources:r.index==='giant-spider'&&actions.some(a=>a.name==='Web'&&a.usage?.dice==='1d6'&&a.usage.min_value===5)
      ?[{id:'web',name:'Web (Recharge 5–6)',current:1,max:1,recovery:'special'}]:[],
    spells:[],inventory:[],conditions:[],effects:[],knowledge:[],deathSaves:{successes:0,failures:0},
    currency:null,concentration:null};
}

const fingerprint=rows=>createHash('sha256').update(JSON.stringify(rows.map(r=>[r.ref,r.cr,r.count,r.group,r.role]))).digest('hex');
const missingSource=message=>{throw Object.assign(Error(message),{code:'SOURCE_REQUIRED'});};

// Model input never supplies statistics. Read the pinned catalogue again,
// verify a fresh lookup and resolve only a supported, established AC branch.
function retrySheet(a,selection,evidence){
  const sheet=monster2014(a.ref,a.cr,{conditional:true});
  const entry=selection.find(x=>x?.ref===a.ref);
  if(!sheet||!entry||entry.key!==sheet.reference.key||
    !Object.keys(entry).every(k=>['ref','key','armor'].includes(k))||
    !evidence.some(r=>isDeepStrictEqual(r,sheet.reference)))
    missingSource('Read the exact approved creature sheet for '+a.ref+' at CR '+a.cr+'. The original group remains pending.');
  const ac=sheet.row.armor_class;
  if(ac.length===1){
    need(entry.armor==null,'This source has only one defense.');
    return sheet;
  }
  const defense=ac.find(c=>entry.armor==='base'?['natural','dex'].includes(c.type):
    entry.armor==='shield'&&c.type==='armor'&&c.armor?.some(x=>x.index==='shield'));
  if(!defense)missingSource('Establish the actual base defense or equipped shield. Active spells need separate evidence and resolution.');
  return {...sheet,ac:defense.value};
}

export function materializeRegional(state,t,retry=null){
  const r=t.incident?.regional;
  const pending=r?.binding?.status==='source-required'&&r.binding.actorIds?.length===0;
  need(r?.roster?.mechanicsPending&&(!r.binding||pending&&retry)&&!r.blocked,'Use a pending regional roster once, without replacing any individual.');
  const rows=r.roster.roster;
  need(Array.isArray(rows)&&rows.length&&rows.every(a=>typeof a.ref==='string'&&Number.isInteger(a.count)&&a.count>0)&&
    rows.reduce((n,a)=>n+a.count,0)<=20,'Invalid regional roster.');
  const digest=fingerprint(rows);
  if(pending){
    const requested=retry.sources,refs=[...new Set(r.binding.missing)];
    need(!r.binding.rosterDigest||r.binding.rosterDigest===digest,'The pending roster changed.');
    if(!Array.isArray(requested)||requested.length!==refs.length||!refs.every(ref=>requested.some(x=>x?.ref===ref)&&rows.some(r=>r.ref===ref)))
      missingSource('Supply one verified reference per missing profile. Keep the complete roster pending.');
  }
  const sources=rows.map(a=>pending&&r.binding.missing.includes(a.ref)?retrySheet(a,retry.sources,retry.evidence):monster2014(a.ref,a.cr));
  const missing=rows.filter((_,i)=>!sources[i]).map(a=>a.ref);
  if(missing.length){
    if(pending)missingSource('The full group still requires a matching source.');
    r.binding={status:'source-required',missing,actorIds:[],rosterDigest:digest,
      required:rows.filter((_,i)=>!sources[i]).map(a=>{
        const sheet=monster2014(a.ref,a.cr,{conditional:true});
        return {ref:a.ref,cr:a.cr,count:a.count,key:sheet?.reference.key??null,
          reason:sheet?'Establish current armor from this sheet.':'No approved exact source and CR in this edition.'};
      })};
    return;
  }
  const actors=[];
  const locationId=sceneLocationId(state);
  for(const [i,a] of rows.entries()){
    for(let n=1;n<=a.count;n++){
      const id='road-'+t.id+'-'+t.days.length+'-'+(actors.length+1);
      need(![state.character,...state.party,...state.world.actors].some(actor=>actor.id===id),'Regional identity already in use.');
      actors.push(creatureInstance(sources[i],a.ref,id,locationId,a.count>1?n:0));
    }
  }
  r.binding={status:'ready',actorIds:actors.map(a=>a.id),rosterDigest:digest,
    ...(pending?{recovered:{sources:structuredClone(retry.sources),basis:retry.basis,requestId:retry.requestId}}:{}),
    sources:sources.map((s,i)=>({ref:rows[i].ref,key:s.reference.key}))};
  r.roster.mechanicsPending=false;
  state.world.actors.push(...actors);
}
