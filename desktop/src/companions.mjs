import {cast} from './companion-cast.mjs';
import {companionChoices} from './companion-loadouts.mjs';
import {compileCharacter} from './character-creator.mjs';
import {mergeLevel} from './level-merge.mjs';
import {actorIsPresent,sceneLocationId} from './local-interaction.mjs';

const idFor=person=>'companion-'+person.id;
export const castIdentity=(id,name)=>cast.some(p=>id===idFor(p)||name?.toLowerCase?.()===p.name.toLowerCase());
const roster=actor=>cast.find(p=>actor?.recruitId===p.id&&actor.id===idFor(p));
const guests=s=>[...s.party,...s.world.actors];
export const partyLimit=2;
export function companionRegion(s,content){
  const places=new Map([...(s.world?.locations||[]),...(s.known?.locations||[]),...(content?.atlas?.locations||[])].map(l=>[l.id,l]));
  let site=sceneLocationId(s);
  const seen=new Set();
  while(site&&!seen.has(site)){
    seen.add(site);
    const region=/^world\.continent\.(orath|arden|namarra)$/.exec(site);
    if(region)return region[1];
    site=places.get(site)?.parentId;
  }
  return null;
}
// Compiled sheets include every class, including one-level dips. Older local
// sheets can have just the class rows or a slash-separated display name.
function playerClasses(hero){
  const roles=new Set();
  const add=id=>{if(typeof id==='string'&&id.trim())roles.add(id.trim().toLowerCase());};
  for(const [id,level] of Object.entries(hero.classLevels||{}))if(level>0)add(id);
  for(const row of hero.classes||[])if(row.level>0)add(row.id||row.classId||row.name);
  if(!roles.size)for(const label of (hero.class||'').split('/'))add(label);
  return roles;
}
export function candidates(s,content){
  if(s.sourceImport||s.combat||s.world?.journey||s.party.length>=partyLimit||
    !Number.isInteger(s.character.level)||s.character.level<2||s.character.level>20)return [];
  const region=companionRegion(s,content);
  const classes=playerClasses(s.character);
  if(!classes.size)return [];
  const existing=[s.character,...guests(s),...s.known.actors];
  return cast.filter(p=>p.region===region&&!classes.has(p.role)&&!existing.some(a=>a.id===idFor(p)||
    a.name?.toLowerCase()===p.name.toLowerCase()));
}
export function companionBuild(person,level,catalog){
  const choices=companionChoices(person.role,level,person.name);
  const {character}=compileCharacter(choices,catalog);
  return {...character,id:idFor(person)};
}
export function introduce(ctx,event,catalog,helpers){
  const {keys,need,record,addKnownActor,provenance,args}=helpers;
  const s=ctx.state;
  keys(event,['kind','recruitId'],['recruitId']);
  const p=candidates(s,ctx.content).find(r=>r.id===event.recruitId);
  need(p&&catalog,'No eligible first meeting here. Check player level, class overlap, party space, current region and prior introductions.');
  need(!ctx.evidence.operations.some(o=>o.kind==='meet_companion'),'Introduce one person at a time.');
  const actor={...companionBuild(p,s.character.level-1,catalog),recruitId:p.id,statsComplete:true,
    localFiction:true,visible:true,locationId:sceneLocationId(s),description:p.description,publicDescription:p.description,
    provenance:provenance(ctx,args,true),sourceReferences:[...args.sourceRefs],knowledge:[]};
  s.world.actors.push(actor);
  addKnownActor(s,actor);
  return record(ctx,args,{kind:'actor',id:actor.id,name:actor.name,description:p.description,locationId:actor.locationId,
    disclosed:true,level:actor.level,localFiction:true,statsComplete:true},'meet_companion');
}

// Use the same differential merge as the hero. Never reset a departed
// character's money, wounds, spent abilities, equipment or relationships.
export function advancedCompanions(state,newHeroLevel,catalog){
  const updates=[];
  for(const actor of guests(state)){
    const p=roster(actor);
    if(!p)continue;
    const target=newHeroLevel-1;
    if(!catalog||target!==actor.level+1)
      throw Object.assign(new Error('Check the companion level and original 2014 character catalogue before advancing.'),{code:'LEVEL_DRIFT'});
    const previous=companionBuild(p,actor.level,catalog);
    const compiled=companionBuild(p,target,catalog);
    const next=mergeLevel({character:actor,rules:state.rules},{previous,compiled});
    updates.push({actor,next});
  }
  return updates;
}
export function checkRoster(state,need){
  if(state.sourceImport)return;
  const members=guests(state).filter(actor=>actor.recruitId);
  if(!members.length)return;
  need(state.party.length<=partyLimit,'The party has too many recruited companions.');
  for(const actor of members)need(roster(actor)&&actor.level>=1&&actor.level===state.character.level-1,
    'This companion no longer matches the saved roster or expected level.');
}

export function companionGuide(ctx,input){
  const s=ctx.state;
  if(s.sourceImport)return '';
  const contacts=guests(s).filter(a=>roster(a)&&actorIsPresent(s,a));
  const pool=candidates(s,ctx.content);
  const available=pool.filter(p=>!s.known.actors.some(a=>a.name===p.name));
  const common='Only the nine regional companions can newly join. Never introduce a companion who shares any of the hero’s classes, even by name or on request. Use only an eligible first meeting provided here. Keep established relationships if the hero later multiclasses. From player level 2 onward, at most two companions may travel in the party. Levels and sheets are managed locally. Ordinary assistance never recruits an NPC.';
  if(!contacts.length&&!available.length)return common;
  const active=contacts.map(a=>{
    const p=roster(a),joined=s.party.includes(a);
    return {id:a.id,name:p.name,joined,voice:p.quiet,values:p.friction,...(!s.combat?{
      privateHistory:p.past,goal:p.wants,possibleDilemma:p.turn,
      lastWords:s.known.facts.filter(f=>f.speakerId===a.id).slice(-2).map(f=>f.text?.slice(0,210))}:{} )};
  });
  const named=available.find(p=>input.toLowerCase().includes(p.name.split(' ')[0].toLowerCase())||input.toLowerCase().includes(p.role));
  const next=named||(available.length?available[(s.clock.day-1)%available.length]:null);
  const hooks=next?{recruitId:next.id,actorId:idFor(next),name:next.name,role:next.role,firstLook:next.description,
    voiceExample:next.line,personalReason:next.wants}:null;
  return [
    common,'Private preparation only. Never show a roster or expose secrets. Do not treat a possible scene as played.',
    hooks?'At the next suitable public stop, introduce one person doing something of their own. Prioritize a player looking for company. Never interrupt danger, an active objective or an intimate scene. Adapt the meeting to verified surroundings. Use record_fiction with eventJson {kind:"meet_companion",recruitId} before dialogue. It creates the known actor with real stats. Do not create a substitute actor. Wait for the result before speaking. One opening only. '+JSON.stringify(hooks):'',
    active.length?'Present companions '+JSON.stringify(active):'',
    'For actual speech use dialogue with speakerId, statement and audienceIds. An invitation requires willingness on both sides, then companion:"join" in the NPC reply to explicit player acceptance. Do not invite yourself. Respect refusal. Use companion:"leave" for an agreed departure. They stay where they leave. Do not teleport them or treat departure as a reset.',
    'Give a companion an opinion grounded in what they personally witnessed. Let them initiate an undertaking or speak to each other when it fits. Reveal one detail at a time. When trust warrants it, let a personal dilemma grow out of a real event. Record an established change as relationship, undertaking or quest and remember the actual outcome. Leave room to disagree and to part friends. No compulsory recruitment, quest, romance or player speech.'
  ].filter(Boolean).join(' ');
}
