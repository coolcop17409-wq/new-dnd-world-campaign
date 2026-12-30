import {cityPlan} from './city-adventures.mjs';
import {adventureGuide,adventureNames,recentActivities,FIELD_GUIDE_RULE} from './adventure-fieldbook.mjs';
import {cityLife,patternFor,questDirection,decisionGuidance} from './adventure-pacing.mjs';
import {selectPreview,decisionSections,readDecision} from './adventure-excerpts.mjs';
// DM-only, read-only context. Never create a campaign event while evaluating a lead.
import {canHear,canSpeak} from './knowledge-boundaries.mjs';
import {actorIsPresent} from './local-interaction.mjs';
import {importedFollowups} from './source-continuity.mjs';
import {closureContext,protectedScene} from './closure-news.mjs';
import {storyContext} from './story-initiative.mjs';
import {adventureCatalogue as catalogue,templateStatuses,withinLevels} from './scene-index.mjs';
import {sceneLeads} from './local-research.mjs';
const rows=value=>Array.isArray(value)?value:[];
const at=state=>state.scene?.locationId||state.scene?.id;
const now=state=>(state.clock?.day||0)*1440+(state.clock?.minute||0);
const clip=(s,n)=>typeof s==='string'?s.slice(0,n):undefined;
const closed=new Set(['declined','completed','failed']);
const interfaces='content/adventure-templates/continental-v1/city-interfaces.json';
const ownerPins=new WeakMap();
const norm=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const able=a=>!!a&&!a.dead&&!a.defeated&&a.canSpeak!==false&&a.hp?.current!==0&&!rows(a.conditions).some(c=>['dead','petrified','paralyzed','unconscious','incapacitated'].includes(typeof c==='string'?c:c.id||c.name||c.kind));
const canReach=(state,actor,legacy=false)=>able(actor)&&(legacy||canSpeak(actor)&&canHear(state.character))&&actorIsPresent(state,actor)&&
  (rows(state.party).some(a=>a.id===actor.id)||rows(state.known?.actors).some(a=>a.id===actor.id));

export const DELIVERY_GUIDE=`DM only. Select at most one natural opening after verifying prerequisites and freedom to ignore. Treat candidate and eligibility as private preparation. For a grounded undertaking use record_fiction opportunity {kind,id:undertakingId,stage:"eligible",firstStep,access,knowledge,opposition,alternatives,funding,levelMin,levelMax}. State exact means or no reward. Then stage "introduced" with eventId of a later actual dialogue to the player from the lead, or "missed" with eventId and nextTrigger for a genuine skipped opening. For actual disclosed terms use quest with undertakingId. Refusal stands. Use stage "reopen" only for an explicit new request from the player to revisit the declined terms. After closure use stage "consequence" with eventId of actual subsequent event. Never substitute plan progress for player success.`;

// Extract a brief exact passage, including the line and projection identities. An
// index match without readable evidence must not authorize a local adaptation.
async function preview(snapshot,registry,t) {
  if(!ownerPins.has(registry.entries))ownerPins.set(registry.entries,new Map());
  const previews=ownerPins.get(registry.entries);
  if(previews.has(t.id))return previews.get(t.id);
  const path=t.source.path,entry=registry.entries.get(path);
  if(!path.endsWith('.md')||!entry)return;
  const doc=await snapshot.document(entry,true);
  const lines=doc.text.split('\n');
  const selection=selectPreview(t,lines);
  if(!selection)return;
  const {start,excerpt}=selection;
  if(!excerpt.trim())return;
  const startChar=start?lines.slice(0,start).join('\n').length+1:0;
  const source=snapshot.source(entry,doc.sha256,start+1,start+excerpt.split('\n').length,{startChar,endChar:startChar+excerpt.length,charEncoding:'utf16-code-units',...(doc.projection?{projection:doc.projection,offsetBasis:'scoped edition'}:{})});
  const decision=t.scope==='city'&&await readDecision(snapshot,path,decisionSections(path,lines).find(s=>s.principal));
  const result={source,excerpt,...(decision?{decision}:{})};
  previews.set(t.id,result);
  return result;
}

export async function checkTemplate(snapshot,id,path,scope,need){
  const registry=await catalogue(snapshot);
  const t=registry?.templates.find(r=>r.id===id&&r.source.path===path);
  const expected=t?.track_id?.startsWith('GL-')?'global':t?.track_id?'continental':t?.scope;
  need(t&&(scope===expected||scope==='multi-state'&&expected==='continental'),'The template ID, owner, scope and pinned shared source must match.');
  const pkg=await registry.packageFor(t);
  need(pkg?.verified&&pkg.source?.gitBlob,'The pinned root and its referenced shared dependencies must pass review before local adaptation.');
  return {id,title:adventureNames(t)[0],review:t.review||t.status,packagePath:pkg.packagePath,packageBlob:pkg.source.gitBlob,
    rootBlob:t.source.blob,...(t.level_range?{levelRange:t.level_range}:{})};
}

function sameQuest(template,quest){
  return quest.templateId===template.id||quest.definitionId===template.id||
    (norm(template.title).length>=6&&norm(quest.title)===norm(template.title));
}

function watch(state,actors,owners,quests) {
  const result=[];
  const here=at(state),level=state.character?.level;
  // Find actual recent player-facing contact once, not once per live plan.
  // This is a review prompt only. A chat is not by itself a missed opening.
  const events=rows(state.world.events);
  const lastStop=events.findLastIndex(e=>e.kind==='travel');
  const publicSpeech=new Map();
  if(owners.some(o=>o.opening?.stage==='eligible'&&!o.questId)){
    const speaker=new Map(rows(state.known.facts).slice(-64).filter(f=>f.speakerId).map(f=>[f.sourceEventId,f.speakerId]));
    for(let i=Math.max(lastStop+1,events.length-128);i<events.length;i++){
      const event=events[i];
      if(event.kind==='dialogue'&&!event.privateToDM&&!event.protectedScene&&speaker.has(event.id))publicSpeech.set(speaker.get(event.id),i);
    }
  }
  for(const owner of owners){
    if(!owner.opening&&!owner.questId)continue;
    const quest=quests.get(owner.questId);
    const lead=actors.get(owner.actorId),op=owner.opening;
    const status=quest?.status||op?.stage;
    const possible=op&&op.locationId===here&&canReach(state,lead)&&owner.status==='waiting'&&
      owner.nextDue>now(state)&&!protectedScene(state)&&level>=op.levelMin&&level<=op.levelMax;
    const ready=possible&&!quest&&status==='eligible';
    const after=['completed','failed'].includes(status)&&!op?.consequence;
    if(!ready&&!after&&!(status==='introduced'&&possible)&&!['active','accepted','offered'].includes(status))continue;
    const contact=ready?publicSpeech.get(owner.actorId):undefined;
    const unreviewed=contact!=null&&events.slice(contact+1).every(e=>e.id!==op.sourceEventId);
    result.push({id:owner.id,actorId:owner.actorId,questId:owner.questId,status,canReach:!!possible,
      ...(unreviewed?{reviewContact:events[contact].id,check:'Was this a compatible opening, actual introduction or neither? Preserve refusals and quiet moments.'}:{}),
      ...(ready?{firstStep:clip(op.firstStep,164),missed:op.missed||0,nextTrigger:clip(op.nextTrigger,120)}:{}),
      ...(after?{aftermath:'Check real effects and credible news channels. No compulsory sequel.'}:{})});
  }
  return result.sort((a,b)=>(b.missed||0)-(a.missed||0)).slice(0,4);
}

export async function adventureContext({state,snapshot,localScene,input=''}){
  if(!state?.world)return;
  const owners=rows(state.world.living?.owners);
  const actors=new Map([...rows(state.world.actors),...rows(state.party)].map(a=>[a.id,a]));
  const quests=new Map(rows(state.known?.quests).map(q=>[q.id,q]));
  const news=rows(state.world.news);
  const hearable=[];
  for(const n of news){
    const couriers=owners.filter(o=>o.type==='dispatch'&&o.status==='delivered'&&o.newsId===n.id).map(o=>o.recipientId);
    const speakers=[n.speakerId,...couriers].filter(id=>canReach(state,actors.get(id)));
    if(speakers.length&&!n.disclosure)hearable.push({newsId:n.id,speakers:speakers.slice(0,3),certainty:'reported'});
  }
  const closureNews=closureContext(state,hearable);
  const stories=storyContext(state);
  const local=watch(state,actors,owners,quests);
  // Ordinary local play is independent of whether an adventure is available.
  // The atlas supplies the current city. A destination mentioned in conversation
  // or an ambiguous name cannot seed a different city's scene.
  const city=rows(localScene?.candidates).find(c=>c.scope==='city'&&!c.differentRegion);
  const color=city?.rootAndDirectBlobsVerified&&localScene.atCurrentPlace===true&&
    !localScene.ambiguous&&!state.combat&&!state.scene?.protected&&!['rest','combat','protected'].includes(state.scene?.phase)&&
    cityLife(city.id);
  const ordinaryLife=color?{city:city.id,optional:color,
    use:'Only when supported by actual local details, access and player interest. An idea for ordinary life creates no NPC, fact, event, quest or obligation.'}:null;
  if(state.sourceImport){
    const result=importedFollowups(state,input);
    // An imported world keeps its own cast and quest register. Never send a
    // shared adventure here, even if a template matches an imported title.
    if(result&&ordinaryLife&&localScene.atlasAsset==='atlas:city:'+city.id.slice(5,-3))
      result.ordinaryLife=ordinaryLife;
    if(!closureNews&&!hearable.length&&!local.length&&!Object.keys(stories).length)return result;
    return {...result,...stories,privateToDM:true,newsChannels:hearable.slice(-3),
      ...(local.length?{localOpenings:local}:{}),...(closureNews?{closureNews}:{})};
  }
  const plans=owners.filter(o=>o.status==='waiting'&&o.plan).sort((a,b)=>a.nextDue-b.nextDue).slice(0,3)
    .map(o=>({id:o.id,lead:o.actorId,goal:clip(o.goal,120),constraint:clip(o.constraint,120),nextDue:o.nextDue,wakeOn:o.plan.wakeOn}));
  const result={privateToDM:true,...stories,local,plans,newsChannels:hearable.slice(-3),sourceReferences:[],
    instruction:'DM only. Prioritize a missed opening at the next compatible trigger. Check current access and knowledge again. Prefer a different leading action and stakes from recent quests. Keep requests and established events first. Unintroduced leads and untransmitted reports stay private.'};
  if(closureNews)result.closureNews=closureNews;
  const closures=[...quests.values()].filter(q=>['completed','failed'].includes(q.status)&&
    !owners.some(o=>o.questId===q.id&&o.opening?.consequence));
  if(closures.length)result.reviewConsequences=closures.map(q=>({id:q.id,status:q.status}));
  const request=norm(input);
  const mentioned=q=>norm(q.title).length>=5&&request.includes(norm(q.title));
  const relevant=[...quests.values()].filter(q=>mentioned(q)||['active','accepted','offered','deferred'].includes(q.status))
    .sort((a,b)=>Number(mentioned(b))-Number(mentioned(a))).slice(0,3);
  if(relevant.length)result.questFocus=relevant.map(q=>{
    const owner=owners.find(o=>o.questId===q.id);
    const ongoing=owner&&['accepted','active'].includes(q.status)&&!closed.has(owner.status);
    const scale=ongoing&&['regional','continental','multi-state','global'].includes(owner.scope);
    return {id:q.id,status:q.status,pacing:questDirection(q),
      ...(scale?{designOnly:decisionGuidance(owner)}:{})};
  });
  const refused=[...quests.values()].filter(q=>q.status==='declined')
    .sort((a,b)=>Number(mentioned(a))-Number(mentioned(b))).slice(-4);
  if(refused.length)result.doNotRepeat=refused.map(q=>({id:q.id,title:clip(q.title,80)}));
  if(state.combat||localScene?.ambiguous||localScene?.atCurrentPlace===false||!localScene?.candidates?.length)return result;
  const registry=await catalogue(snapshot);
  if(!registry)return result;
  const level=state.character?.level;
  const candidates=[];
  const statuses=templateStatuses(state,registry.templates);
  const links=city&&registry.cityLink(city.id);
  const here=city&&localScene.atCurrentPlace===true&&city.rootAndDirectBlobsVerified&&!city.differentRegion&&
    registry.templates.find(t=>t.id===city.id&&t.scope==='city'&&t.source.path===city.owner);
  const verified=here&&(await registry.packageFor(here)).verified;
  if(verified&&ordinaryLife)result.ordinaryLife=ordinaryLife;
  if(protectedScene(state))return result;
  // Already-adapted templates are excluded from pitches, but their DM notes
  // must still be reachable during an actual local decision.
  const current=verified&&owners.find(o=>o.templateId===here.id&&o.template===here.source.path&&
    (!o.definition?.rootBlob||o.definition.rootBlob===here.source.blob)&&
    !closed.has(quests.get(o.questId)?.status)&&!['completed','failed','declined','closed'].includes(o.status));
  if(current){
    const p=await preview(snapshot,registry,here);
    if(p?.decision){
      const {source,...notes}=p.decision;
      result.currentDecision={ownerId:current.id,principalOnly:true,...notes};
      result.sourceReferences.push(source);
    }else result.currentDecision={ownerId:current.id,designOnly:decisionGuidance(here)};
  }
  // Keep rewrites separate from source excerpts. An existing adventure can
  // use the choices and consequences without ever replaying the opening.
  if(current && current.definition?.rootBlob===here.source.blob){
    const guide=adventureGuide(here);
    const plan=cityPlan(here);
    if(guide)result.currentDecision.privateDraft={choice:guide.choice,consequence:guide.consequence,
      ...(plan?{intervention:plan.intervention,shortcut:plan.shortcut,limits:plan.limits}:{})};
  }
  // Even verified publication metadata is still conditional DM preparation.
  for(const c of localScene.candidates){
    const t=registry.templates.find(t=>t.id===c.id&&t.source.path===c.owner);
    if(!t||c.differentRegion||!c.rootAndDirectBlobsVerified||statuses.get(t.id)||!withinLevels(state,t))continue;
    if(!(await registry.packageFor(t)).verified)continue;
    const range=t.level_range;
    const challenge=Array.isArray(range)&&range.length===2&&Number.isInteger(level)?
      'within authored levels':'verify against this party';
    const linked=t.track_id&&rows(links?.track_ids).includes(t.track_id);
    const direct=adventureNames(t).some(name=>norm(name).length>5&&norm(input).includes(norm(name)));
    const score=(direct?20:0)+(c.scope==='city'?8:c.scope==='regional'?6:linked?3:0);
    candidates.push({t,c,challenge,linked,score});
  }
  const recent=recentActivities([...quests.values()],registry.templates);
  const repeat=c=>Number(recent.has(adventureGuide(c.t)?.activity));
  const selected=candidates.sort((a,b)=>b.score-a.score||repeat(a)-repeat(b)).slice(0,3);
  // The third slot normally has just the index summary. A replacement needs
  // its own verified heading even there, since the summary is the retired plot.
  const excerpts=await Promise.all(selected.map(({t},i)=>i>1&&!adventureGuide(t)?.replacement?null:preview(snapshot,registry,t).catch(error=>{
    if(['WORLD_OFFLINE','WORLD_NETWORK','WORLD_SOURCE_UNAVAILABLE','WORLD_NOT_FOUND','WORLD_SOURCE_MISSING'].includes(error.code))return null;
    throw error;
  })));
  result.preparation=selected.map(({t,c,challenge,linked},i)=>{
    const p=excerpts[i];
    if(p)result.sourceReferences.push(p.source);
    if(p?.decision)result.sourceReferences.push(p.decision.source);
    const pattern=patternFor(t.id);
    const draft=adventureGuide(t);
    const guide=p && draft;
    const plan=guide&&verified&&t.id===here.id&&cityPlan(t);
    return {id:t.id,scope:c.scope,...(guide?{privateDraft:guide}:{}),...(guide?.replacement?{headingOnly:true}:{}),owner:c.owner,status:'candidate only',challenge,
      ...(plan?{optionalVisit:plan.welcome}:{}),
      readiness:c.rootAndDirectBlobsVerified?t.review||t.status:'verify dependencies before use',
      ...(p?.decision?{decisionNotes:{title:p.decision.title,startLine:p.decision.startLine,excerpt:p.decision.excerpt}}:
        i===0&&!pattern?{designOnly:decisionGuidance(t)}:{}),
      ...(pattern?{purpose:pattern[1]}:{}),
      ...(t.track_id?{localResult:'Preserve local gains through the wider conflict. Escalate only from independent, resourced action.'}:{}),
      ...(linked?{conditionalTrack:t.track_id}:{}),...(p?{startLine:p.source.startLine,excerpt:p.excerpt}:draft?.replacement?{entry:'Verify the revised chapter before offering this story.'}:{entry:clip(t.entry,170)})};
  });
  if(result.currentDecision?.privateDraft||result.preparation.some(p=>p.privateDraft))
    result.draftRule=FIELD_GUIDE_RULE;
  if(result.currentDecision||result.preparation.some(r=>r.decisionNotes||r.privateDraft))
    result.notesRule='Apply notes only to the named adventure after verifying actual facts. Use world_read at line 1 of the principal city book for private routes, opposition, absence and aftermath. Skip openings in ongoing play. Read local scenes or other chapters at their own headings. Check its decisionIndex when present. Never substitute another ending.';
  if(links)result.conditionalLink={source:interfaces,city:city.id,condition:clip(links.city_to_track,260),
    hasSelectedTrack:selected.some(row=>row.linked)};
  if(result.preparation.length)result.check='G1 verify era, cause, actors and stakes. G2 verify knowledge, access, funding, calibrated opposition, objective, alternatives and exit. G3 before resolution verify 2014 mechanics, positions, hazards, consequences, custody and payer. No automatic adoption.';
  return result;
}

// The only public state for an opening is its actual dialogue, followed by
// the existing quest owner on a real offer. Track review history privately.
export async function openingEvent(service,ctx,args,e,h,owner,save) {
  const {need,keys,text,integer,actorById}=h;
  const replay=ctx.trustVersion===0&&ctx.reviewAttempt?.replay===true;
  const state=ctx.state,lead=actorById(state,owner?.actorId);
  const identity=ctx.request.requestId+':'+args.operationId;
  const base=['kind','id','stage'];
  const op=owner?.opening;
  need(owner?.type==='undertaking'&&!owner.storyId,'Choose a distinct undertaking. A tracked storyline already has its own quest.');
  need(e.stage==='consequence'||!protectedScene(state),'Preserve a quiet or protected scene. Do not count it as a missed opening.');
  const events=rows(state.world.events);
  const eventIndex=events.findIndex(row=>row.id===e.eventId&&!row.preparationOnly);
  const after=id=>{
    const index=events.findIndex(row=>row.id===id);
    return index>=0&&eventIndex>index;
  };
  if(e.stage==='consequence'){
    keys(e,[...base,'eventId'],[...base,'eventId']);
    const q=state.known.quests.find(q=>q.id===owner.questId);
    const last=q?.lastEvidence;
    need(last&&['completed','failed'].includes(q.status)&&after(last.requestId+':'+last.operationId)&&
      !op?.consequence&&!['time','opportunity','quest'].includes(events[eventIndex].kind),
      'A closed quest needs an actual later consequential event before follow-up, once only.');
    owner.opening||={};
    owner.opening.consequence=e.eventId;
    return save(owner,{stage:e.stage,questId:q.id,sourceEventId:e.eventId},true);
  }
  if(e.stage==='reopen'){
    keys(e,base,base);
    const q=state.known.quests.find(q=>q.id===owner.questId);
    need(q?.status==='declined'&&op?.stage==='introduced'&&canReach(state,lead,replay)&&!state.combat&&
      owner.status==='waiting'&&owner.nextDue>now(state)&&op.locationId===at(state),
      'Only a current reachable opportunity may be revisited at the player’s request.');
    await h.authorize(service,ctx,args,'quest-choice','Revisit the declined offer without accepting it.',{questId:q.id,terms:q.terms});
    op.revisit={requestId:ctx.request.requestId,declined:q.lastEvidence.requestId+':'+q.lastEvidence.operationId};
    return save(owner,{stage:e.stage,questId:q.id},true);
  }
  need(!owner.questId&&owner.status==='waiting'&&owner.nextDue>now(state)&&!state.combat&&canReach(state,lead,replay),
    'This opening needs its actual known lead available here, a current plan and a natural break.');
  const level=state.character.level;
  if(e.stage==='eligible'){
    const detail=['firstStep','access','knowledge','opposition','alternatives','funding'];
    const fields=[...base,...detail,'levelMin','levelMax'];
    keys(e,fields,fields);
    need(!op&&detail.every(k=>text(e[k],460))&&integer(e.levelMin,1,20)&&integer(e.levelMax,e.levelMin,20)&&
      integer(level,e.levelMin,e.levelMax),'Establish earlier access, opposition, alternatives, credible means and a fit for the current party.');
    need(!rows(state.known.quests).some(q=>sameQuest({id:owner.templateId||owner.id,title:owner.name},q)),
      'Do not recycle an existing local quest through another offerer.');
    if(owner.scope==='city'&&owner.definition){
      const place=await sceneLeads(ctx.worldSnapshot,state,null,'city','');
      need(!place.ambiguous&&place.candidates?.some(c=>c.id===owner.templateId&&c.rootAndDirectBlobsVerified)&&
        ctx.worldSnapshot.index.entries.some(r=>r.path===owner.template&&r.gitBlob===owner.definition.rootBlob),
        'The city opening needs a verified match to the actual current location.');
    }
    if(owner.definition?.levelRange){
      const [min,max]=owner.definition.levelRange;
      need(level>=min&&level<=max,'The party is outside the reviewed challenge range. Keep this as a candidate.');
    }
    owner.opening={...structuredClone(e),locationId:at(state),sourceEventId:identity,missed:0};
    return save(owner,{stage:e.stage},true);
  }
  const keysForStage=[...base,'eventId',...(e.stage==='missed'?['nextTrigger']:[])];
  keys(e,keysForStage,keysForStage);
  need(['missed','introduced'].includes(e.stage)&&op?.stage==='eligible'&&op.locationId===at(state)&&
    integer(level,op.levelMin,op.levelMax),'Only a current eligible opening can be introduced or passed over.');
  const fact=state.known.facts.find(f=>f.sourceEventId===e.eventId&&f.speakerId===lead.id);
  need(fact&&after(op.sourceEventId)&&events[eventIndex].kind==='dialogue'&&!events[eventIndex].privateToDM&&!events[eventIndex].protectedScene&&
    !events.slice(eventIndex+1).some(r=>r.kind==='travel')&&
    !state.world.living.ledger.some(r=>['missed','introduced'].includes(r.stage)&&r.sourceEventId===e.eventId),
    'Use a later actual local conversation heard by the player from this lead, once only.');
  if(e.stage==='missed'){
    need(text(e.nextTrigger,320),'Describe the next compatible opportunity.');
    op.missed++;
    op.missReason=args.basis;
    op.nextTrigger=e.nextTrigger;
  }else{
    op.stage='introduced';op.dialogueId=e.eventId;
  }
  op.sourceEventId=identity;
  return save(owner,{stage:e.stage,sourceEventId:e.eventId,...(e.stage==='missed'?{reason:op.missReason,nextTrigger:e.nextTrigger}:{})},true);
}

export function verifyOpeningOffer(state,owner,need){
  if(!owner.opening&&!owner.plan&&!owner.templateId)return; // Retain original untracked quest behavior.
  const op=owner.opening,level=state.character.level;
  need(op?.stage==='introduced'&&op.locationId===at(state)&&owner.nextDue>now(state)&&
    level>=op.levelMin&&level<=op.levelMax&&!protectedScene(state),
    'The player must first hear the actual introduction from the eligible lead.');
}
