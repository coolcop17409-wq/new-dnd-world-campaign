import {nestScene,sourceSceneActions,executeSourceSceneTool,consentRows} from './source-scene-tools.mjs';

// Expose a single transactional call per action in open conversation. The
// underlying calculator also serves the legacy, already-authorized action path.
const field=(type,description)=>({type,description});
function tool(name,description,fields){
  const properties={operationId:field('string','Stable operation identity, up to 140 characters.'),
    basis:field('string','Current approach and stakes grounded in the scene, at most 2000 characters.'),...fields};
  return {type:'function',name,description,strict:true,parameters:{type:'object',properties,
    required:Object.keys(properties),additionalProperties:false}};
}
export const ROUTE_CHAT_TOOLS=[
  tool('survey_lower_track','Resolve a real round-trip scouting excursion with a single persistent check and elapsed time. No party travel. For advice or a refusal use dialogue only.',{
    scoutActorId:field('string','The requested scout, v or fenar.'),
    actorAgreement:field(['string','null'],'Fenar’s independent agreement and reason if she accepts. Null for V.'),
    skillId:field('string','survival, perception or investigation as appropriate.'),
    dc:field('integer','Fixed difficulty before rolling, 1–30.'),
    extent:{type:'string',enum:['approach','bypass'],description:'Approach checks part only. Bypass surveys the entire detour for safe horse passage.'},
    scoutingMinutes:field('integer','Actual minutes away including return, 1–120.'),
    travelMinutes:field('integer','Estimated extra riding time if taken later, 60–120 minutes.')
  }),
  tool('take_lower_track','Travel a previously verified bypass only after a separate player choice. Never use as part of a scout request.',{
    consentsJson:field('string','JSON array of {actorId,decision,basis} for every companion. Each independently decides join or decline.')
  })
];

function requireAction(value,message,code='INVALID_ACTION'){
  if(!value)throw Object.assign(new Error(message),{code});
}
export async function resolveRouteChat(service,ctx,name,args){
  const {state,request}=ctx;
  const scouting=name==='survey_lower_track';
  requireAction(!ctx.ooc&&nestScene(state)&&!state.combat,'This survey or crossing requires the active approach.');
  requireAction(args.operationId.length<=140&&args.basis.trim()&&args.basis.length<=2000,'Provide a bounded operation ID and actual approach.');
  const actionId=scouting?'source-scout-route':'source-travel-route';
  const command=sourceSceneActions(state).map(a=>a.command).find(c=>c.actionId===actionId&&
    (!scouting||c.options.actorId===args.scoutActorId));
  requireAction(command,'No such survey or crossing is currently available. Do not repeat a completed check.');
  const prior=state.world.sourceRoutes?.[command.options.routeId];
  requireAction(!prior?.survey||prior.survey.requestId!==request.requestId,'Return the survey result first. Travel requires a separate player decision.');
  const sourcePath=state.sourceImport.archive.source.headPath;
  const sourceQuote=state.liveState.scene.description?.match(/[^.\n]*\blower[- ](?:track|route)\b[^.\n]*/i)?.[0]?.trim();
  requireAction(sourceQuote,'The current source does not identify this detour.','SOURCE_REQUIRED');
  // The independent reviewer sees the proposed operation, not the tool arguments.
  // Supply the actual NPC decision without treating it as a player instruction.
  const companionScout=scouting&&args.scoutActorId!==state.character.id;
  if(companionScout)requireAction(typeof args.actorAgreement==='string'&&args.actorAgreement.trim()&&args.actorAgreement.length<=2000,
    'A companion must independently agree to this actual survey.');
  const routeParticipation=companionScout?{
    scoutActorId:args.scoutActorId,actorAgreement:args.actorAgreement,roundTripMinutes:args.scoutingMinutes,
    partyMovement:false
  }:scouting?null:{decisions:consentRows(ctx,args,command.options.actorIds)};
  await service.authorizeDMOperation(ctx,{operationId:args.operationId,kind:'mechanical-action',actorId:state.character.id,
    ...(routeParticipation?{routeParticipation}:{}),
    summary:scouting?'The player chose this scout to check the lower route and return. No party movement or further choice.':
      'The player chose to lead the party along the already verified bypass.',
    changes:{...command,...(scouting?{extent:args.extent}:{})},sourceRefs:[sourcePath]});
  const staged={operationId:args.operationId+'-setup',basis:args.basis,routeId:command.options.routeId,sourcePath,sourceQuote};
  const performed=ctx.performed;
  ctx.request={...request,command};
  ctx.performed=false;
  try{
    if(scouting)executeSourceSceneTool(service,ctx,'prepare_source_route',{...args,...staged,actorAgrees:true});
    else executeSourceSceneTool(service,ctx,'configure_source_scene',{...staged,kind:'route-party',
      consentsJson:args.consentsJson,restContext:null,safeShortRest:false,safeLongRest:false});
    return service.execute(ctx,'perform_action',{operationId:args.operationId,actionId,basis:args.basis});
  }finally{ctx.request=request;ctx.performed=performed||ctx.performed;}
}

export function approachGuidance(state){
  const route=Object.values(state.world.sourceRoutes||{}).find(r=>r.from===state.scene.id);
  const progress=route?JSON.stringify({status:route.status,survey:route.survey,travelMinutes:route.travelMinutes}):'unscouted';
  return 'Local Valenthia rules retire Martial Points for everyone. Old counters and historical instructions are archival. Superiority Dice are separate.'+
    ' Lower track: '+progress+'. Sightline advice or a refusal is dialogue only. If a requested scout agrees, use survey_lower_track once, never roll_dice or record_fiction attempt for this survey. Report the actual minutes, roll and limited extent. Only a separate later choice can use take_lower_track.'+
    ' For a declared attack call start_local_encounter directly with actual positions converted from feet to 5-foot cells with a common positive offset. Include V, Cirren, Fenar and all three visible spiders. Keep Mara in place outside initiative while her numerical sheet is unknown. The engine supplies the pinned 2014 spider statistics, shared initiative and Feral Instinct. Never rewrite those actors or substitute creatures. Initiative does not grant a hit. Resolve independent turns in order and the declared attack via resolve_action on V’s turn if still legal. Stop at a real player choice or reaction. Use exact 2014 text and general effects for Bite and Web.';
}

export function guardRouteTool(ctx,name,args){
  if(ctx.state.combat||!['record_fiction','roll_dice'].includes(name))return;
  let detail=args;
  if(name==='record_fiction'){
    try{detail=JSON.parse(args.eventJson);}catch{return;}
    if(detail?.kind!=='attempt')return;
  }
  if(!['fenar',ctx.state.character.id].includes(detail.actorId))return;
  const description=[args.basis,detail.description,detail.purpose].join(' ');
  const route=/\b(?:lower[- ](?:track|route|path|trail)|bypass|detour)\b/i;
  const survey=/\b(?:scout(?:ing|ed)?|survey(?:ing|ed)?|footing|passab\w+|horse[- ]clearance)\b/i;
  if((route.test(ctx.request.input)||route.test(description))&&
      (survey.test(ctx.request.input)||survey.test(description)))
    requireAction(false,'Use survey_lower_track to bind the check to the actual scouting time and extent. Do not make an extra roll.');
}

// A check here can only reject an incomplete response. It never grants
// authority, selects a target, infers consent or performs an action.
export function approachCorrection(ctx){
  if(ctx.ooc||ctx.base.combat||!nestScene(ctx.base))return;
  const input=ctx.request.input.trim();
  const attack=/^(?:i\s+)?(?:attack|strike|shoot|throw|hurl)\b[^?!.]*\bspiders?\b/i.test(input)&&
    !/\?|\b(?:would|could|if|unless|might)\b/i.test(input);
  if(attack&&!ctx.evidence.operations.some(op=>op.kind==='start-local-encounter'))
    return 'The declared attack is still unresolved. Start the actual encounter before narration. Keep the original declaration and do not record a fictional attack.';
  if(!ctx.changed&&/\b(?:scout|survey)\b/i.test(input)&&/\b(?:lower|bypass|detour)\b/i.test(input)&&
      /^(?:i\s+)?(?:ask\s+fenar\s+to\s+|fenar[, ]+)?(?:scout|survey)\b/i.test(input))
    return 'Resolve the survey through survey_lower_track or record the actual companion refusal. Do not invent a result or move V.';
}
