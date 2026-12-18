import {assertClockAdvance} from './domain-activity.mjs';
import {actorIsPresent as present} from './local-interaction.mjs';
import {beginJourney} from './journey.mjs';
import { isDeepStrictEqual } from 'node:util';
import { sourceText, sourceReference } from './campaign-import.mjs';

const copy=value=>structuredClone(value);
const need=(ok,message,code='INVALID_ACTION')=>{if(!ok)throw Object.assign(new Error(message),{code});};
const text=value=>typeof value==='string'&&value.trim().length>0;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const actor=(state,id)=>[state.character,...state.party].find(row=>row.id===id);
const condition=value=>typeof value==='string'?value:value.kind;
const ROUTE='silareth-lower-track-bypass';
const DESTINATION='silareth-beyond-spider-nest';
const field=(type,description)=>({type,description});
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});

export const SOURCE_SCENE_TOOLS=[
 {type:'function',name:'prepare_source_route',description:'Fix a source-grounded scouting question, stakes and time BEFORE its genuine check. Supports the already observed, unverified lower-track bypass at the Silareth spider pause. This does not clear the route or move anyone. Requires the matching explicit source-scout-route action. The NPC scout independently agrees; the player does not control their decision.',strict:true,parameters:schema({operationId:field('string','Stable operation identity'),routeId:field('string','silareth-lower-track-bypass'),scoutActorId:field('string','Actor actually selected in the pending action'),skillId:field('string','Known perception, survival, or investigation skill suited to this actual survey'),dc:field('integer','Grounded DC fixed before the roll, 1–30'),scoutingMinutes:field('integer','Actual return survey duration, 1–120 minutes'),travelMinutes:field('integer','Fixed additional bypass travel, 60–120 minutes within Fenar’s accepted estimate'),sourcePath:field('string','Exact current-packet or scene-cache source path'),sourceQuote:field('string','Exact source quotation establishing the unverified lower track'),basis:field('string','Actual survey approach, source-grounded difficulty and consequences; failure leaves clearance unresolved'),actorAgrees:field('boolean','True only for an actual independent scout agreement; the chosen V action already supplies V agreement'),actorAgreement:field(['string','null'],'Independent present companion’s actual agreement and reason; null for V')})},
 {type:'function',name:'configure_source_scene',description:'Stage actual source-supported rest suitability or independent companion route consent for the matching pending player action. It advances no time and grants no recovery. A roof alone cannot establish security. The unresolved spider approach cannot be marked safe for rest. Companion decisions belong to the DM; never assert V consent through this tool.',strict:true,parameters:schema({operationId:field('string','Stable operation identity'),kind:field('string','rest or route-party'),routeId:field(['string','null'],'Verified route ID for route-party; null for rest'),restContext:field(['string','null'],'wilderness or secure for rest; null for route-party'),safeShortRest:field('boolean','Actually suitable uninterrupted short-rest site'),safeLongRest:field('boolean','Actually suitable qualifying overnight site'),consentsJson:field('string','JSON array of {actorId,decision,basis}; each present companion independently chooses join or decline'),sourcePath:field('string','Exact imported owning source path supporting the setting and circumstances'),sourceQuote:field('string','Exact material quotation, not a proposed or unrelated plan'),basis:field('string','Current actual classification or companion decisions; no future successful rest is asserted')})},
];

export const SOURCE_SCENE_INSTRUCTIONS='The imported Silareth pause has a bounded lower-track survey. Discuss its available scouting choices in chat without choosing for V; the player states the scout and route in ordinary language. For an explicitly chosen scout, inspect the exact current source, call prepare_source_route to fix a genuine survey skill/DC and time, then perform_action. The actual roll determines only whether the lower route is verified passable; failure leaves it unverified, never creates a forced encounter. The scout returns to the waiting party. No party travel occurs until a separate source-travel-route action. Before that action configure_source_scene kind route-party records each joining companion’s independent agreement. Bypass travel ends beyond this nest with the rest of the homeward journey still pending. It never implies arrival, a daily supply debit, a rest, or household contact. Preparation cannot be committed as gameplay by itself. Use configure_source_scene kind rest only with actual source-supported suitability; uncleared threats, unknown site security and unverified revival interactions remain unresolved.';

export function validateSourceSceneCompletion(ctx){
 const staged=ctx.evidence.operations.some(row=>row.preparationOnly===true&&['prepare_source_route','configure_source_scene'].includes(row.kind));
 need(!staged||ctx.performed===true,'Source scene preparation cannot become a played event without resolving the exact authorized action.');
}

export function nestScene(state){return !!state.sourceImport&&state.scene.id==='silareth-final-approach'&&state.liveState?.scene?.id==='silareth-final-approach'&&state.liveState.scene.phase==='precombat';}
function proof(ctx,args){
 const archive=ctx.state.sourceImport?.archive;need(archive,'This action requires an imported source campaign.');
 need(text(args.sourcePath)&&text(args.sourceQuote)&&args.sourceQuote.length>=12&&args.sourceQuote.length<=6000&&text(args.basis)&&args.basis.length<=4000,'Exact material source evidence and current basis are required.');
 need(archive.files.some(row=>row.path===args.sourcePath),'The cited source is absent from this verified import.');
 const body=sourceText(archive,args.sourcePath);need(body.includes(args.sourceQuote),'The quotation does not match the pinned source.');
 const source=sourceReference(archive,args.sourcePath);
 ctx.evidence.sources.push({kind:'source-scene',...source,quote:args.sourceQuote});
 return source;
}
function start(ctx,args){
 need(!ctx.ooc,'OOC work cannot establish a played scene or companion decision.');
 need(!ctx.state.combat,'Resolve the active combat before a source scene action.');
 need(text(args.operationId)&&args.operationId.length<=150&&!ctx.evidence.operations.some(row=>row.id===args.operationId),'Use one stable operation identity.');
}
export function consentRows(ctx,args,participants){
 let rows;try{rows=JSON.parse(args.consentsJson);}catch{need(false,'Companion decisions must be valid JSON.');}
 need(Array.isArray(rows)&&rows.length<=8&&new Set(rows.map(row=>row.actorId)).size===rows.length,'Choose distinct actual companions.');
 for(const row of rows){
  const who=actor(ctx.state,row.actorId);
  need(who&&who!==ctx.state.character&&participants.includes(row.actorId)&&present(ctx.state,who),'A companion must actually be present for this decision.');
  need(['join','decline'].includes(row.decision)&&text(row.basis)&&row.basis.length<=1500,'Record the companion’s actual independent decision and reason.');
 }
 need(participants.filter(id=>id!==ctx.state.character.id).every(id=>rows.some(row=>row.actorId===id)),'Every selected companion needs an independent decision.');
 return rows;
}

export function executeSourceSceneTool(service,ctx,name,args){
 start(ctx,args);
 const state=ctx.state,command=ctx.request.command;
 if(name==='prepare_source_route'){
  need(command.kind==='action'&&command.actionId==='source-scout-route'&&command.options?.routeId===args.routeId&&command.options?.actorId===args.scoutActorId,'The player must select this actual scout before a survey is prepared.','ACTION_AUTHORITY_REQUIRED');
  need(args.routeId===ROUTE&&nestScene(state),'This route has no supported source scene resolver.','UNSUPPORTED_ACTION');
  need([state.sourceImport.archive.source.headPath,'runtime/SCENE_CACHE.md'].includes(args.sourcePath)&&/lower/i.test(args.sourceQuote),'Use the exact current source for the observed lower track.');
  const source=proof(ctx,args),scout=actor(state,args.scoutActorId);
  need(present(state,scout)&&state.scene.markers.some(marker=>marker.id===scout.id),'The selected scout is not present.');
  need(args.actorAgrees===true&&(scout===state.character?args.actorAgreement===null:text(args.actorAgreement)&&args.actorAgreement.length<=2000),'A companion must independently agree to this actual survey.');
  const skill=scout.skills.find(row=>row.id===args.skillId);
  need(['perception','survival','investigation'].includes(args.skillId)&&skill&&integer(skill.modifier,-20,30),'Choose an initialized skill appropriate to the survey.');
  need(integer(args.dc,1,30)&&integer(args.scoutingMinutes,1,120)&&integer(args.travelMinutes,60,120),'Fix a bounded source-grounded DC and actual survey/bypass times.');
  const prepared={id:ROUTE,from:state.scene.id,to:DESTINATION,name:'Lower-track bypass',status:'prepared',scoutActorId:scout.id,skillId:skill.id,modifier:skill.modifier,ability:skill.ability||(['perception','survival'].includes(skill.id)?'wis':'int'),dc:args.dc,scoutingMinutes:args.scoutingMinutes,travelMinutes:args.travelMinutes,source,sourceQuote:args.sourceQuote,basis:args.basis,actorAgreement:args.actorAgreement,preparedRequest:ctx.request.requestId};
  state.world.sourceRoutes||={};
  const previous=state.world.sourceRoutes[ROUTE];
 if(args.extent==='approach')prepared.extent='approach';
 if(previous?.status==='partial'&&previous.survey.requestId!==ctx.request.requestId&&args.extent!=='approach'){
  prepared.priorSurvey=copy(previous.survey);
 }else need(!previous||isDeepStrictEqual(previous,prepared),'This survey has already been fixed or resolved; changing its stakes cannot create another roll.');
  state.world.sourceRoutes[ROUTE]=prepared;
  ctx.evidence.operations.push({id:args.operationId,kind:name,preparationOnly:true,source});
  return {ok:true,privateToDM:true,prepared:true,routeId:ROUTE,check:{skillId:skill.id,modifier:skill.modifier,dc:args.dc},minutes:args.scoutingMinutes,changed:false};
 }
 need(name==='configure_source_scene','Unknown source scene tool.');
 const source=proof(ctx,args);
 if(args.kind==='rest'){
  need(command.kind==='action'&&['short-rest','long-rest','overnight-rest'].includes(command.actionId),'Rest suitability can only be staged for the selected actual rest.','ACTION_AUTHORITY_REQUIRED');
  need(!nestScene(state),'The unresolved nest approach has no established safe rest site. Resolve the actual approach first.','UNSUPPORTED_ACTION');
  need(args.routeId===null&&['wilderness','secure'].includes(args.restContext)&&typeof args.safeShortRest==='boolean'&&typeof args.safeLongRest==='boolean','Classify the actual rest site.');
  if(args.restContext==='secure')need(/\b(?:secure|protected|staffed|guarded)\b|\bsafe[- ]town\b/i.test(args.sourceQuote),'A secure classification requires actual protection evidence; a roof alone is insufficient.');
  const participants=command.options?.actorIds||[state.character.id],rows=consentRows(ctx,args,participants);
  state.scene.restContext=args.restContext;state.scene.safeShortRest=args.safeShortRest;state.scene.safeLongRest=args.safeLongRest;
  state.scene.restEvidence={source,basis:args.basis,quote:args.sourceQuote};
  for(const row of rows){const who=actor(state,row.actorId);who.homebrew||={};who.homebrew.restConsent={sceneId:state.scene.id,granted:row.decision==='join',basis:row.basis,source};}
 }else{
  need(args.kind==='route-party'&&command.kind==='action'&&command.actionId==='source-travel-route'&&command.options?.routeId===args.routeId,'Select the actual verified route before recording participation.','ACTION_AUTHORITY_REQUIRED');
  const route=state.world.sourceRoutes?.[args.routeId];need(route?.status==='verified'&&route.from===state.scene.id,'Only a genuinely verified current route may be taken.');
  need(args.restContext===null&&args.safeShortRest===false&&args.safeLongRest===false,'Route agreement cannot establish rest suitability.');
  const participants=command.options?.actorIds||[state.character.id],rows=consentRows(ctx,args,participants);
  route.travelConsent={requestId:ctx.request.requestId,rows,source,basis:args.basis};
 }
 ctx.evidence.operations.push({id:args.operationId,kind:name,preparationOnly:true,source});
 return {ok:true,privateToDM:true,staged:true,changed:false};
}

export function sourceSceneActions(state){
 if(!nestScene(state)||state.combat)return [];
 const route=state.world.sourceRoutes?.[ROUTE];
 const action=(id,name,cost,command,reason)=>({id,name,actionType:'Exploration',cost,command,status:'Conditional',reason});
 if(!route||['prepared','partial'].includes(route.status))return [state.character,...state.party.filter(row=>row.id==='fenar')].map(who=>action(`source-scout-${who.id}`,who===state.character?'Scout the lower track':'Ask Fenar to scout the lower track','A genuine survey; time and stakes fixed before rolling',{kind:'action',actionId:'source-scout-route',options:{routeId:ROUTE,actorId:who.id}},'Only verifies whether the already observed bypass is passable. Companions choose independently. The party stays at the current pause until a separate travel choice.'));
 if(route.status==='verified')return [action('source-take-bypass','Take the verified lower-track bypass',`${route.travelMinutes} additional minutes; the remaining homeward journey stays pending`,{kind:'action',actionId:'source-travel-route',options:{routeId:ROUTE,actorIds:[state.character.id,...state.party.map(row=>row.id)]}},'Requires each selected companion’s independent agreement. No nest attack, household arrival, rest or supply debit is implied.')];
 return [];
}

export function performSourceSceneAction(service,ctx,args,command){
 const state=ctx.state,route=state.world.sourceRoutes?.[command.options?.routeId];
 need(!state.combat&&route&&route.id===ROUTE&&route.from===state.scene.id&&nestScene(state),'This source route is not available from the current scene.','UNSUPPORTED_ACTION');
 if(command.actionId==='source-scout-route'){
  need(route.status==='prepared'&&route.preparedRequest===ctx.request.requestId&&route.scoutActorId===command.options.actorId,'The exact scouting question and stakes must be prepared before its single check.');
  const scout=actor(state,route.scoutActorId);need(present(state,scout)&&scout?.hp&&scout.hp.current>0&&!scout.defeated,'The selected scout must be able to undertake the actual survey.');
  need(!(scout.conditions||[]).some(value=>['blinded','frightened','poisoned','incapacitated','paralyzed','petrified','stunned','unconscious','grappled','restrained'].includes(condition(value))),'This scout’s current condition requires additional mechanics before this survey.','UNSUPPORTED_ACTION');
  const skill=scout.skills.find(row=>row.id===route.skillId);need(skill?.modifier===route.modifier,'The scout’s modifier changed after preparation.');
  assertClockAdvance(state,route.scoutingMinutes,ctx);
  const roll=service.draw(ctx,args.operationId,`source-scout-${ROUTE}`,{actorId:scout.id,sides:20,modifier:route.modifier,dc:route.dc,ability:route.ability});
  route.status=roll.success?'verified':'unresolved';route.survey={requestId:ctx.request.requestId,roll:copy(roll),startedAt:copy(state.clock)};
  service.elapse(state,route.scoutingMinutes,ctx);route.survey.completedAt=copy(state.clock);
  if(route.extent==='approach'){
   route.status='partial';
   route.survey.extent='approach';
   const description=roll.success?
    `${scout.name} checked the approach only. The ground there is passable, but the rest of the lower track is unverified.`:
    `${scout.name} returned without establishing safe footing on the approach. The bypass remains unverified.`;
   state.known.facts.push({id:'survey-approach-'+ROUTE,text:description,certainty:'observed',speakerId:scout.id,speakerName:scout.name});
   return {action:command.actionId,actorId:scout.id,routeId:route.id,minutes:route.scoutingMinutes,completed:true,confirmed:false,extent:route.extent,description,roll};
  }
  const description=roll.success?`${scout.name} returns after surveying the lower track. The bypass is verified passable for the mounted party; taking it remains a separate choice.`:`${scout.name} returns without establishing that the lower track is passable for the horses. Clearance remains unresolved; the party has not moved or entered the spiders’ territory.`;
  const fact={id:`survey-${ROUTE}`,text:description,certainty:'observed',speakerId:scout.id,speakerName:scout.name};
  state.known.facts.push(fact);
  if(roll.success&&!state.known.locations.some(row=>row.id===DESTINATION))state.known.locations.push({id:DESTINATION,name:'Silareth Ridges, beyond the spider nest',description:'The direct homeward trail beyond this nest. Raukhar’s Rest has not been reached.'});
  return {action:command.actionId,actorId:scout.id,routeId:route.id,minutes:route.scoutingMinutes,completed:true,confirmed:roll.success,description,roll};
 }
 need(command.actionId==='source-travel-route'&&route.status==='verified','A failed or unperformed survey cannot establish route clearance.');
 const ids=command.options.actorIds||[state.character.id];
 need(Array.isArray(ids)&&ids.includes(state.character.id)&&ids.length<=8&&new Set(ids).size===ids.length,'Choose distinct actual travelers including V.');
 const party=[state.character,...state.party];
 need(ids.length===party.length&&party.every(who=>ids.includes(who.id)),'This bounded mounted bypass keeps the established party together; a split needs separate supported adjudication.','UNSUPPORTED_ACTION');
 need(route.travelConsent?.requestId===ctx.request.requestId,'Record the companions’ actual decisions for this journey.');
 need(party.every(who=>present(state,who)),'Every traveler must actually be present.');
 for(const id of ids){const who=actor(state,id);need(who&&state.scene.markers.some(marker=>marker.id===id)&&!who.defeated&&(!who.hp||who.hp.current>0)&&!(who.conditions||[]).some(value=>['incapacitated','paralyzed','petrified','stunned','unconscious','grappled','restrained'].includes(condition(value))),'Every traveler must actually be present and able to travel.');if(who!==state.character)need(route.travelConsent.rows.some(row=>row.actorId===id&&row.decision==='join'),'A companion independently declined this journey.');}
 // No invented tactical geometry at the new location. A later combat needs actual positions.
 const arrival={id:DESTINATION,name:'Silareth Ridges, beyond the spider nest',description:'The mounted party has followed the verified lower track and rejoined the direct homeward trail beyond the defended nest. The remaining journey to Raukhar’s Rest is still pending.',markers:[],mapId:null,approximate:true,safeShortRest:false,safeLongRest:false,phase:'exploration'};
 return beginJourney(service,ctx,args,{from:route.from,to:DESTINATION,minutes:route.travelMinutes,
   actorIds:ids,arrival,originKind:'source',mode:'mounted',routeId:route.id});
}
