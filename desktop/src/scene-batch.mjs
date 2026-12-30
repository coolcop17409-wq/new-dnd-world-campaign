// A transport shortcut only. Each entry still goes through the normal
// record_fiction checks, authority review, receipt and rollback boundary.
export function sceneBatchTool(record,version) {
  const tool={
    type:'function', name:'record_scene', strict:true,
    description:'Preferred for ordinary play. Submit the ordered events of a grounded scene and its pending decision in ONE call. Stops at the first rejection or interruption. Do not plan beyond an uncertain result. Includes finish_turn on success.',
    parameters:{type:'object',additionalProperties:false,required:['events','pendingDecision'],properties:{
      events:{type:'array',minItems:1,maxItems:6,items:record.parameters},
      pendingDecision:{type:'string',minLength:1,maxLength:2000,description:'The next actual decision if all listed steps succeed.'}
    }}
  };
  if(version>=2){
    tool.parameters.required.push('narration');
    tool.parameters.properties.narration={type:['string','null'],description:'Full player-facing prose and next choice if these routine events all succeed. Use null for new checks, uncertain facts, or dependent decisions. Never invent an outcome.'};
  }
  if(version>=3){
    tool.parameters.required.push('illustrations');
    tool.parameters.properties.illustrations={type:'array',maxItems:3,description:'Newly visible subjects only. Use [] when none. The app searches and attaches verified matches after staging. Skip automatically illustrated places.',items:{
      type:'object',additionalProperties:false,required:['id','kind','query'],properties:{
        id:{type:'string',minLength:1,maxLength:180},
        kind:{type:'string',enum:['person','object','scene','creature']},
        query:{type:'string',minLength:1,maxLength:200,description:'Generic, visible features only. Never use names, private facts or links.'}
      }
    }};
  }
  return tool;
}

// The draft is private and goes through the usual final evidence and visual
// gates. If the results introduce new information the DM needs another pass.
export function sceneDraft(call,results,ctx,steps,knownRolls=0){
  const {events,narration,pendingDecision}=call.arguments;
  if(!narration?.trim()||!ctx.finished||ctx.state.pendingDecision!==pendingDecision||
    results.length!==steps.length||results.some(sceneInterrupted)||
    ctx.evidence.rolls.length!==knownRolls||ctx.actionErrors.length||ctx.state.combat||ctx.state.world?.journey)return null;
  const kinds=['time','quest','dialogue','travel'];
  if(call.arguments.illustrations)kinds.push('actor','location','item','discovery');
  return events.every(e=>kinds.includes(JSON.parse(e.eventJson).kind))?narration:null;
}

export function sceneSteps(call,identity) {
  const {events,pendingDecision,illustrations=[]}=call.arguments;
  return [...events.map(args=>({name:'record_fiction',arguments:args})),
    {name:'finish_turn',arguments:{changed:true,pendingDecision,...(Object.hasOwn(call.arguments,'milestone')?{milestone:call.arguments.milestone}:{})}},
    ...illustrations.map(({kind,id,query})=>({name:'search_visuals',subjectId:id,arguments:{kind,query}}))]
    .map((step,i)=>({...step,namespace:'game',id:'scene-'+identity+'-'+i}));
}

// A proposed subject ID cannot introduce anyone. Only an exact public
// requirement from this search and a positively reviewed result may bind.
export function sceneIllustration(call,result){
  const subject=result.requiredSubjects?.find(s=>s.id===call.subjectId&&s.kind===call.arguments.kind);
  if(!subject)return null;
  const match=result.review?.status==='reviewed'&&result.review.matches?.[0];
  const id=call.id+'-image';
  const subjects=[subject];
  if(match&&result.results?.some(a=>a.id===match))
    return {namespace:'game',id,name:'show_visual',arguments:{assetId:match,subjects,caption:subject.label}};
  if(result.results?.length===0)
    return {namespace:'game',id,name:'visual_unavailable',arguments:{subjects,reason:'No verified match was available for this subject.'}};
  return null;
}

export function sceneInterrupted(result){
  return result?.ok===false || result?.stopForDecision || result?.completed===false ||
    result?.askPlayer || result?.pendingExposure || result?.stop ||
    ['blocked','encounter','camp','review','exposure','overnight'].includes(result?.status);
}

export function sceneBrief(state,input,art){
  const mentions=name=>typeof name==='string'&&name.length>2&&input.toLowerCase().includes(name.toLowerCase());
  const place=state.scene.locationId||state.scene.id;
  const priority=r=>r.id===place?3:mentions(r.name)?2:
    r.name?.toLowerCase().split(/\s+/).some(w=>w.length>=4&&mentions(w))||
    (/\b(?:docks?|landing|boat|harbou?r)\b/i.test(input)&&/\b(?:slip|quay|docks?|shipyard|landing|harbou?r)\b/i.test(r.name))?1:0;
  const places=(state.known?.locations||[]).filter(priority).sort((a,b)=>priority(b)-priority(a))
    .slice(0,6).map(({id,name,description,publicDescription,parentId})=>({id,name,parentId,description:(publicDescription||description||'').slice(0,500)}));
  const prior=state.world?.journeys?.at(-1);
  const reverse=prior?.to===place&&prior?.status==='arrived'&&prior.plan&&prior.arrived?.day===state.clock.day
    ? {from:prior.from,to:prior.to,minutes:prior.minutes,actorIds:prior.actorIds,
      journey:Object.fromEntries(['mode','pace','region','terrain','risk','exposure','days','dayMinutes','grade','distanceMiles'].map(k=>[k,prior.plan[k]]))}:null;
  const illustrated=art?places.filter(p=>art({kind:'scene',id:p.id,label:p.name})).map(p=>p.id):[];
  return [
    'Routine play: prefer a single record_scene call alone. It includes finish_turn. Put the full vivid, natural reply in narration, subject to verification. Use null if you need the results to narrate. Submit only grounded actions up to the next uncertainty. Read further only for missing facts. The local records below are authoritative for these places. A new claim about the shared world still requires its source.',
    'The player’s own words are already recorded. NEVER submit player dialogue. Only an actually present NPC can be speakerId. Record a refusal as quest only, a walk as travel only. No extra attempt or speech record is required.',
    'For a player attempt use eventJson {kind:"attempt",actorId,description,outcome} with outcome "succeeded", "failed" or "uncertain" and optional rollIds for real checks. Keep the current act and observed result in description. Put earlier work and challenge in the milestone rationale. Cite the successful operationId once. Never add a roll or extra action solely for credit.',
    'For a new local quote, distinguish a seller’s actual offer from a listed baseline. A rumor or suggested local route is not a new world fact. Check relevant sources together before a canon claim. Do not page through unrelated countries or trades. Keep action descriptions concise and put the rich prose in narration.',
    'For travel, use only these grounded habitats: arctic, desert, forest, grassland, hill, mountain, swamp, underdark, urban, coastal, underwater. A river is not a habitat token. Use water freshwater, plus the actual surrounding land habitat. Stage compatible setup and the journey together. Never proceed beyond the first uncertainty.',
    'For ordinary overland movement, provide journey {mode,pace,region,terrain,exposure,risk,days,ecology}. Use days:null for a rolling window. Put normal footing and time of day in terrain or basis. Omit conditions and weatherBasis together unless there is a verified change. A change requires both conditions and its actual weatherBasis. Preserve all established route hazards. Do not invent weather.',
    'Each events entry has operationId, basis, sourceRefs and eventJson, exactly as in record_fiction. Local actions use sourceRefs [] where no external source is needed. For an offered job use {kind:"quest",id,status:"declined",expectedStatus:"offered"} only on refusal. For travel use {kind:"travel",fromId,toId,minutes,actorIds,description,journey?}. For elapsed activity use {kind:"time",minutes,description}. Dialogue uses {kind:"dialogue",speakerId,statement,audienceIds}. Never assume a player decision or a successful roll.',
    'Current local records (private data). Previously known places, last leg if relevant, and exact sites with automatic scene illustrations. Do not call search_visuals for an automatic scene. Portraits, new objects and other settings still require normal coverage.',
    JSON.stringify({places,reverse,automaticSceneArt:illustrated})
  ].join('\n');
}
