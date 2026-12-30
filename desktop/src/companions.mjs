import {cast} from './companion-cast.mjs';
import {personalStory,pairScene} from './companion-stories.mjs';
import {adventureCatalogue,withinLevels} from './scene-index.mjs';
import {adventureGuide} from './adventure-fieldbook.mjs';
import {protectedScene} from './closure-news.mjs';
import {aware,canSpeak,canHear} from './knowledge-boundaries.mjs';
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

// Private direction. The local quest is the only record of what happened.
// Keep an older title/ID when a player has already met this person.
const clean=text=>String(text||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const has=(input,word)=>!!clean(word)&&(' '+clean(input)+' ').includes(' '+clean(word)+' ');
const names=(input,p)=>has(input,p.name.split(' ')[0])||has(input,p.role);
const localVoices=(s,a)=>canSpeak(a)&&canHear(a)&&canHear(s.character)&&canSpeak(s.character);

function personalContext(s,actor,p,story,focus,repair){
  const id='personal-'+p.id;
  const offered=s.known.quests?.filter(q=>q.offererId===actor.id)||[];
  const own=offered.find(q=>q.id===id)||offered.find(q=>clean(q.title)===clean(story.title));
  const terms=own&&{questId:own.id,status:own.status};
  if(own&&!['active','accepted'].includes(own.status)){
    // Do not reconstruct a potential outcome from a closed or declined lead.
    if(own.status==='completed'&&focus)return {...terms,onlyIfEarned:story.aftermath};
    return {...terms,rule:'Keep its disposition. No unsolicited follow-up or replacement hook.'};
  }
  if(own)return focus?{...terms,decision:p.turn,site:story.scene,opposition:story.pressure,
    alternatives:story.bypass,playerChoice:story.choice,privateConversation:story.heart,ifApart:story.without,onlyIfEarned:story.aftermath}:terms;
  const commitment=s.world.living?.owners?.find(o=>o.actorId===actor.id&&o.scope==='companion'&&o.status==='waiting');
  if(commitment)return {planId:commitment.id,rule:'Check the current plan before suggesting a different one.'};
  if(offered.length||s.known.quests?.some(q=>q.id===id||clean(q.title)===clean(story.title)))
    return {rule:'Check the existing offers, terms and decisions. Do not duplicate a prior story.'};
  if(!focus||repair)return;
  return {proposedId:id,title:story.title,onlyAfterEvidence:story.spark,possibleRequest:story.ask,
    decision:p.turn,ifDeclinedOrDelayed:story.without};
}

// These are optional questions about the player's own account, never
// presumed involvement in an introductory scene or evidence of its outcome.
function openingQuestion(s,p,input){
  const pin=s.initialization?.firstAdventure;
  if(pin?.edition!==3||pin.id!==p.region)return;
  const subject={
    orath:/\b(?:wanted alive|dunwall|market stone|marr|kest|covered stalls)\b/i,
    arden:/\b(?:brackenfold|winter herd|sheep pen|stolen sheep|sheepdog)\b/i,
    namarra:/\b(?:selwick|road below|wagon shelf|collapsed road|broken road|tallowdeep)\b/i
  };
  if(subject[pin.id]?.test(input))return personalStory(p.id).opening;
}

export function companionGuide(ctx,input=''){
  const s=ctx.state;
  if(s.sourceImport||ctx.ooc)return '';
  const contacts=guests(s).filter(a=>roster(a)&&actorIsPresent(s,a)&&!a.defeated&&aware(a));
  const joined=contacts.filter(a=>s.party.includes(a));
  const protectedNow=protectedScene(s);
  const personal=/\b(?:owe|angry|hurt|reconcile|apolog\w*|forgiv\w*|argument|trust|betray\w*)\b/i.test(input);
  const social=/\b(?:chat|camp|talk|tavern|tell|joke|laugh|tease|games?|eat|supper|evening|breakfast|banter|relax|friends?|each other|free time)\b/i.test(input);
  const addressed=contacts.find(a=>names(input,roster(a)));
  const travel=/\b(?:come with|come along|stay|join|part ways|leave|travel|invite|road|together)\b/i.test(input);
  const seeking=/\b(?:company|recruit|companion|anyone else|someone to travel)\b/i.test(input);
  const available=protectedNow||addressed||!canHear(s.character)||!canSpeak(s.character)?[]:candidates(s,ctx.content);
  const named=available.find(p=>names(input,p));
  const next=named||(available.length?available[(s.clock.day-1)%available.length]:null);
  const common='Only eligible regional companions can newly join. Level 2+, no class overlap at introduction, at most two in the party. Preserve existing bonds after multiclassing. Sheets are managed locally. Ordinary help never recruits someone.';
  if(!contacts.length&&!next)return common;
  const eligible=joined.filter(a=>localVoices(s,a));
  const focused=addressed||eligible.find(a=>s.known.quests?.some(q=>q.offererId===a.id&&
    ['active','accepted'].includes(q.status)&&has(input,q.title)))||
    eligible[(s.clock.day-1)%Math.max(1,eligible.length)];
  const pair=!addressed&&!protectedNow&&social&&!personal&&eligible.length===2&&
    pairScene(eligible[0].recruitId,eligible[1].recruitId);
  const active=contacts.map(a=>{
    const p=roster(a),joined=s.party.includes(a),story=personalStory(p.id);
    const guide={id:a.id,name:p.name,joined,voice:p.voice,values:p.friction};
    if(s.combat)return {...guide,underPressure:p.battle};
    const canTalk=localVoices(s,a);
    const focus=focused===a&&canTalk;
    const lastWords=(s.known.facts||[]).filter(f=>f.speakerId===a.id).slice(-2).map(f=>f.text?.slice(0,210));
    if(protectedNow||!canTalk)return {...guide,quiet:p.quiet,lastWords};
    const relationship=personal&&focus?{possibleBreach:story.rift,possibleRepair:story.repair}:null;
    const bridge=focus&&joined&&openingQuestion(s,p,input);
    const hopes=focus&&/\b(?:dream\w*|ambition|hope|someday|after this|future|retire\w*)\b/i.test(input);
    if(!joined)return {...guide,privateHistory:p.past,...(travel||seeking?{possibleTerms:p.offer,trust:p.trust}:{}),quiet:p.quiet,
      ...relationship,lastWords};
    const context=personalContext(s,a,p,story,focus&&!pair&&!seeking&&!bridge&&!hopes&&(!social||!!addressed)&&!travel,personal);
    const closed=context?.status&&['declined','failed','completed'].includes(context.status);
    return {...guide,privateHistory:p.past,...(!closed?{goal:p.wants}:{}),quiet:p.quiet,
      ...(hopes?{possibleAmbition:story.dream}:{}),
      ...(bridge?{askOnlyFromWhatTheyHear:bridge}:{}),
      ...(focus&&!social&&!closed&&/\b(?:object|against|disagree|concern|wrong|think of my plan)\b/i.test(input)?{toneOnly:story.objection}:{}),
      ...(travel&&focus?{reasonToStayOrLeave:story.stay}:{}),...relationship,personalStory:context,lastWords};
  });
  const hooks=next?{recruitId:next.id,actorId:idFor(next),name:next.name,role:next.role,
    firstLook:next.description,voiceExample:next.line,possibleTerms:next.offer,whatTheyNotice:next.trust}:null;
  return [
    common,'DM only. Never show a roster. Everything here except saved facts is conditional. Protect secrets. Existing history, agreements and individual knowledge control. Examples are not dialogue already spoken. Answer the player first.',
    hooks?'One possible first meeting at a compatible public stop. Do not interrupt a danger, objective or intimate scene. Adapt the activity to available people and materials. Use record_fiction with eventJson {kind:"meet_companion",recruitId} before dialogue and wait for the real actor. No substitute. '+JSON.stringify(hooks):'',
    active.length?'Present companions '+JSON.stringify(active):'',
    pair?'If both have time and interest, adapt one shared interest. Check prior exchanges. Do not repeat a bit or require the player to referee. '+pair:'',
    'Record actual dialogue with speakerId, statement and audienceIds. Check what was heard. An invitation needs mutual willingness and explicit player acceptance before companion:"join" in the NPC reply. No automatic travel, payment, promise or romance. For agreed departure use companion:"leave". Respect refusals. Meet again only at the actual location.',
    protectedNow?'Preserve the current scene. No new pitch or unrelated interruption.':
    'Choose at most one natural initiative. Adapt to real access, witnesses, threats and resources. Lead with a concrete offer of help. Check what they owe at home before departing. Reveal a private reason only when earned. Honor postponement and refusal. No fresh job at every stop.',
    !protectedNow&&joined.length?'For personal work use witnessed evidence and the existing companion undertaking. A proposed ID is only for a genuinely disclosed quest with agreed scope. Keep earlier IDs and outcomes. Never infer acceptance, trust, time or success. Verify positions, ways out and rules before danger. Keep an early victory. A friendship can be the whole scene.':''
  ].filter(Boolean).join(' ');
}

// Only an accepted local adaptation can bring its specific complication
// into a companion's private brief. It gives them no first-hand knowledge.
export async function companionDirection(ctx,input,localScene){
  const basic=companionGuide(ctx,input);
  const s=ctx.state;
  if(!basic||protectedScene(s)||localScene?.atCurrentPlace!==true||localScene.ambiguous)return basic;
  const members=s.party.filter(a=>roster(a)&&actorIsPresent(s,a)&&!a.defeated&&localVoices(s,a));
  if(!members.length)return basic;
  const owners=(s.world.living?.owners||[]).filter(o=>o.type==='undertaking'&&
    ['waiting','active'].includes(o.status)&&o.templateId&&o.definition?.id===o.templateId&&
    s.known.quests?.some(q=>q.id===o.questId&&['accepted','active'].includes(q.status)&&
      (!q.undertakingId||q.undertakingId===o.id)&&(!q.templateId||q.templateId===o.templateId))&&
    localScene.candidates?.some(c=>c.id===o.templateId&&c.owner===o.template&&
      !c.differentRegion&&c.rootAndDirectBlobsVerified));
  if(!owners.length)return basic;
  const connections=[];
  let registry;
  for(const actor of members){
    const story=personalStory(actor.recruitId);
    const region=localScene.hierarchy?.find(n=>n.kind==='continent');
    const local=owners.find(o=>o.templateId===story.city);
    // A title lookup can surface a book from another continent. Require
    // the current atlas region and, in a mapped city, its actual track.
    const track=region?.id==='world.continent.'+roster(actor).region&&
      owners.find(o=>o.templateId===story.track);
    const named=track&&s.known.quests.some(q=>q.id===track.questId&&has(input,q.title));
    const owner=named?track:local||track;
    if(!owner)continue;
    try{
      registry??=await adventureCatalogue(ctx.worldSnapshot);
      const t=registry?.templates.find(t=>t.id===owner.templateId&&t.source.path===owner.template&&
        t.source.blob===owner.definition.rootBlob);
      if(!t||!adventureGuide(t)||!withinLevels(s,t))continue;
      const pkg=await registry.packageFor(t);
      if(!pkg?.verified||pkg.packagePath!==owner.definition.packagePath||
         pkg.source?.gitBlob!==owner.definition.packageBlob)continue;
      const city=t.id===story.city;
      if(city){
        const link=registry.cityLink(story.city);
        const connected=registry.templates.find(template=>template.id===story.track);
        if(!connected||!link?.track_ids?.includes(connected.track_id))continue;
      }else if(localScene.atlasAsset?.startsWith('atlas:city:')&&
        !localScene.trackIds?.includes(t.track_id))continue;
      connections.push({actorId:actor.id,questId:owner.questId,owner:t.source.path,
        possibleContribution:city?story.local:story.wider});
    }catch(error){
      if(!['WORLD_OFFLINE','WORLD_NETWORK','WORLD_SOURCE_UNAVAILABLE','WORLD_NOT_FOUND','WORLD_SOURCE_MISSING'].includes(error.code))throw error;
    }
  }
  if(!connections.length)return basic;
  return basic+' Private options for the matching quest only. Check the book, actual scene and what each person learned. Never infer a meeting, motive, ability, affiliation or link between villains. No new offer or replacement for a resolved event. '+JSON.stringify(connections);
}
