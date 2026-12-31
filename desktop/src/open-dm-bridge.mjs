import {gazeReminder,protectionBonus,pendingGazeText} from './combat-traits.mjs';
import {strikeGuide} from './creature-strikes.mjs';
import {closeCombatGuide,specialMoveNotes} from './creature-melee.mjs';
import {moutherGuide,resolveMouther,moutherOpportunity} from './mouther-turn.mjs';
import {combatDiceGuide} from './dm-contract.mjs';
import {checkHideSequence,waitingForHide} from './combat-hide.mjs';
import {planTool,shortPlan} from './combat-plan.mjs';
import {focusCombat,PLAN} from './combat-brief.mjs';
import {ordersTool,orderGuide,combatMenu,conciseGuide} from './combat-orders.mjs';
import {partyDirection} from './valenthia.mjs';
import {spellGuide} from './companion-spells.mjs';
import {companionTactics} from './companion-combat.mjs';
import {routineGuide,routineGuideText} from './routine-combat.mjs';
import {companionGuide} from './companions.mjs';
import {directCompanion,soloDirection} from './solo-play.mjs';
import {withDecisionNotes} from './adventure-excerpts.mjs';
import {offeredTitles,TITLE_GUIDE,missingTitle} from './estate-title.mjs';
import {recapRolls} from './turn-facts.mjs';
import {reviewContext,readReview} from './world-jobs.mjs';
import {MARKET_GUIDE} from './local-markets.mjs';
import {fingerprint} from './first-adventures-v3.mjs';
import {arriveOpening} from './opening-play.mjs';
import {withMilestoneReview,milestoneGuidance,reviewMilestone,announceMilestone,advancementInquiry,mentionsAdvancement,playerLevelText} from './milestone-review.mjs';
import {playerSheetChanges} from './roll-record.mjs';
import {chooseMode,toolsForMode,EXPAND,CHECKED_PLAY,REFERENCE_DIRECTION,isReference} from './turn-mode.mjs';
import {assertDomainDecision} from './source-domain-tools.mjs';
import {LEVEL_TOOLS,LEVEL_GUIDE,executeLevel,levelContext,onlyAdvancement,supportsLevels,checkLevelDraft} from './level-up.mjs';
import {assembleIntelligence,selectIntelligence,directGuidance,situation,changedTopics} from './campaign-intelligence.mjs';
import {releaseSelection,currentWorldPin,restoreRelease} from './shared-release.mjs';
import {selectTools} from './dm-contract.mjs';
import {RESEARCH_TOOLS,research} from './local-research.mjs';
import {isDeepStrictEqual} from 'node:util';
import {runOpenDM} from './open-dm.mjs';
import {buildConversationContext,CAMPAIGN_CONTEXT_TOOLS,readCampaignContextTool} from './conversation-context.mjs';
import {DM_ADJUDICATION_TOOLS,DM_ADJUDICATION_GUIDE,executeDMAdjudication} from './dm-adjudication.mjs';
import {authorizeDMOperation,proposedCombatAction,declaredCombatSteps} from './dm-authority.mjs';
import {finishSourceTurn} from './source-runtime.mjs';
import {nestScene} from './source-scene-tools.mjs';
import {ROUTE_CHAT_TOOLS,resolveRouteChat,approachGuidance,approachCorrection,guardRouteTool} from './source-scene-chat.mjs';
import {quickTossProfile} from './source-runtime.mjs';
import {sourceDomainsDue,SOURCE_DOMAIN_TOOLS,SOURCE_DOMAIN_INSTRUCTIONS} from './source-domain-tools.mjs';
import {mechanismHazardDue} from './mechanism.mjs';
import {LOCAL_COMBAT_TOOLS,LOCAL_COMBAT_GUIDE,startLocalEncounter,endLocalEncounter} from './local-combat.mjs';
import {initialSceneArt,VISUAL_DM_TOOLS,VISUAL_DM_GUIDE,executeVisualTool,prepareVisualCoverage} from './visual-delivery.mjs';
import {sceneBatchTool,sceneBrief} from './scene-batch.mjs';
import {lookup2014} from './srd-2014.mjs';
import {sceneReference} from './scene-references.mjs';

const copy=value=>structuredClone(value);
const need=(ok,message,code='INVALID_ACTION')=>{if(!ok)throw Object.assign(new Error(message),{code});};
const text=(value,max=20000)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const field=(type,description)=>({type,description});
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const WORLD_DM_TOOLS=[
  {type:'function',name:'world_search',description:'Search the full eligible shared GitHub world/rules/adventure text at this campaign’s immutable revision. Results are DM-only references, not discoveries or accepted play. Read a relevant result before relying on its detailed claims.',strict:true,parameters:schema({query:field('string','Natural subject or literal source phrase, up to 500 characters.'),scope:field(['string','null'],'Optional source scope; null searches all eligible shared text.'),limit:field(['integer','null'],'1–20 results, null means 8.')})},
  {type:'function',name:'world_read',description:'Read a bounded exact excerpt of shared GitHub source at the campaign’s pinned revision. Follow search readHint and returned nextRead for lossless continuation, including very long single-line JSON. Records source provenance. Scope warnings distinguish reusable setting facts, rules, preparation and mixed legacy evidence. No remote writes.',strict:true,parameters:schema({path:field('string','Exact eligible source path from a search or listing.'),startLine:field(['integer','null'],'First one-based line, null means 1.'),endLine:field(['integer','null'],'Last line; read at most 250 lines, null means up to 150.'),startChar:field(['integer','null'],'UTF-16 character offset within the selected line range; use the exact returned readHint/nextRead, null means 0.'),maxChars:field(['integer','null'],'Maximum excerpt characters, 1–40000; null means 24000.')})},
  {type:'function',name:'world_list',description:'Browse shared source paths and their ownership scopes. Does not reveal their private contents to player panels or authorize any event.',strict:true,parameters:schema({prefix:field(['string','null'],'Optional shared directory prefix.'),scope:field(['string','null'],'Optional source scope.'),offset:field(['integer','null'],'Zero-based result offset.'),limit:field(['integer','null'],'1–100 paths, null means 80.')})},
];
export const RESOLVE_ACTION_TOOL={type:'function',name:'resolve_action',description:'Use an existing exact mechanical calculator for an explicitly intended action, such as a known weapon attack, supported spell, rest, or resource feature. commandJson is a typed internal command, not a player syntax requirement. This is optional: use source-grounded general adjudication for fiction or mechanics outside these calculators. A separate permission check uses the actual conversation; this tool cannot grant player authority.',strict:true,parameters:schema({operationId:field('string','Stable semantic operation identity.'),commandJson:field('string','JSON {kind:"action",actionId,targetId?,itemId?,spellId?,attackId?,locationId?,skillId?,options?}. Choose only actual owned/known identities. Never include rolls or permission flags.'),dc:field(['integer','null'],'A grounded DC fixed before any applicable roll; null for no check.'),basis:field('string','Actual intention, rules and current situation supporting the calculator.')})};

const RETAINED_TOOLS=new Set(['inspect','reveal','testimony','start_encounter','npc_turn','resolve_hazard','review_scheme','finish_turn',...SOURCE_DOMAIN_TOOLS.map(t=>t.name)]);
const CONTEXT_NAMES=new Set(CAMPAIGN_CONTEXT_TOOLS.map(t=>t.name));
const WORLD_NAMES=new Set(WORLD_DM_TOOLS.map(t=>t.name));
const ADJUDICATION_NAMES=new Set(DM_ADJUDICATION_TOOLS.map(t=>t.name));
const VISUAL_NAMES=new Set(VISUAL_DM_TOOLS.map(t=>t.name));
export const PROJECT_GUIDANCE_TOOL={type:'function',name:'project_guidance_read',description:'Read an exact pinned project instruction source. Apply its character-neutral local-play adaptation: the current character and local accepted save govern this instance. Historical Valenthia writer commands and personal facts never authorize remote writes or change this campaign.',strict:true,parameters:schema({path:field('string','Exact allowlisted path from the project guidance source list.'),start:field(['integer','null'],'Zero-based character offset; null means 0.'),maxChars:field(['integer','null'],'Maximum excerpt characters; null means 12000.')})};

function presentationProfile(service,id,request){
  const receipts=service.store.receipts(id,request.requestId);
  const prior=receipts.find(row=>row.operationId==='presentation:profile');
  if(prior)return prior.result;
  // A pending 0.4 turn keeps its exact tools, prompt and dice receipts. New
  // capabilities start with the following request, never by replaying it.
  if(receipts.some(row=>row.operationId==='provider:open-dm:context'))return null;
  if(!service.visualRepository&&!service.projectGuidance)return null;
  return service.store.receipt(id,request.requestId,'presentation:profile',{kind:'local-presentation-profile',version:1},()=>({version:1,visualSearch:3,visualIntegrity:1,visuals:!!service.visualRepository,guidance:!!service.projectGuidance}));
}

async function preparePresentation(service,ctx,profile){
  if(!profile)return;
  for(const [enabled,repository,receiptId,contextKey,evidenceKey] of [
    [profile.visuals,service.visualRepository,'visual:pin','visualSnapshot','visualPin'],
    [profile.guidance,service.projectGuidance,'project-guidance:pin','projectGuidance','projectGuidancePin']
  ]){
    if(!enabled)continue;
    need(repository,'The pinned presentation sources are unavailable. Preserve this pending request.','VISUAL_UNAVAILABLE');
    const prior=service.store.receipts(ctx.id,ctx.request.requestId).find(row=>row.operationId===receiptId)?.result;
    const expected=prior||(contextKey==='projectGuidance'?releaseSelection(service.store,ctx.id)?.active.guidance:releaseSelection(service.store,ctx.id)?.active.atlas);
    const snapshot=await repository.snapshot(expected?{commit:expected.commit}:{});
    if(expected)need(isDeepStrictEqual(expected,snapshot.pin),'The pinned presentation revision is unavailable.','REPLAY_MISMATCH');
    const pin=service.store.receipt(ctx.id,ctx.request.requestId,receiptId,{kind:receiptId,version:1},()=>copy(snapshot.pin));
    ctx[contextKey]=snapshot;ctx.evidence[evidenceKey]=copy(pin);
  }
}

function references(ctx,result){
  const rows=[...(result?.source?[result.source]:[]),...(result?.sourceReferences||[]),...(result?.results||[]).filter(row=>row.source).map(row=>row.source)];
  for(const source of rows)if(!ctx.evidence.sources.some(row=>isDeepStrictEqual(row,source)))ctx.evidence.sources.push(copy(source));
}

async function prepare(service,ctx){
  need(!ctx.base.sourceImport||ctx.base.sourceImport.readiness.canPlay===true,'The source needs a verified player-facing scene before continuation.','SOURCE_SCENE_REVIEW_REQUIRED');
  const old=service.store.receipts(ctx.id,ctx.request.requestId).find(row=>row.operationId==='world:pin');
  let pin=old?.result||currentWorldPin(service.store,ctx.id,ctx.base);
  need(service.worldRepository,'The shared world repository is not configured.','WORLD_SOURCE_MISSING');
  await restoreRelease(service,ctx.id);
  const snapshot=await service.worldRepository.open(pin?{commit:pin.commit,indexSha256:pin.indexSha256}:{});
  const selected=copy(snapshot.pin);
  if(pin)need(isDeepStrictEqual(selected,pin),'The shared source revision does not match this campaign’s saved pin.','WORLD_SOURCE_INVALID');
  pin=service.store.receipt(ctx.id,ctx.request.requestId,'world:pin',{kind:'shared-world-pin',schemaVersion:1},()=>selected);
  need(isDeepStrictEqual(pin,selected),'The shared source revision changed during this request.','REPLAY_MISMATCH');
  ctx.worldSnapshot=snapshot;ctx.worldPin=pin;ctx.evidence.worldPin=copy(pin);
}

function validateBeforeFinish(service,ctx){
  need(!ctx.changed||ctx.evidence.operations.some(row=>row.preparationOnly!==true),'Private preparation alone is not a played event. Record the actual observation, dialogue, attempt or other event before completing a changed turn.','INVALID_ACTION');
  need(!ctx.changed||!mechanismHazardDue(ctx.state),'A genuinely due hazard still needs resolution before the turn can finish.','HAZARD_REVIEW_REQUIRED');
  const due=service.dueSchemes(ctx.state);
  need(!ctx.changed||due.length===0,`Independent plans are due: ${due.map(row=>row.id).join(', ')}. Resolve their actual events or record a grounded held cursor before completing this time advance.`,'SCHEME_REVIEW_REQUIRED');
  need(!ctx.changed||sourceDomainsDue(ctx.state).length===0,'Imported campaign domains have due reviews. Resolve them from their actual records before completing the time advance.','SCHEME_REVIEW_REQUIRED');
  service.validateOpenState(ctx.state);
  need(isDeepStrictEqual(ctx.state.rules,ctx.base.rules),'A gameplay turn cannot silently change the selected rules.','RULESET_CHANGED');
  need(isDeepStrictEqual(ctx.state.initialization,ctx.base.initialization),'Initialization evidence cannot be rewritten by play.','SOURCE_OBJECT_CHANGED');
  if(ctx.base.contentSnapshot)need(isDeepStrictEqual(ctx.state.contentSnapshot,ctx.base.contentSnapshot),'Shared package definitions cannot be rewritten by local play.','CONTENT_INVALID');
  if(ctx.base.sourceImport){
    need(isDeepStrictEqual(ctx.state.sourceImport.archive,ctx.base.sourceImport.archive)&&isDeepStrictEqual(ctx.state.liveState,ctx.base.liveState),'The imported originals and baseline packet must remain immutable.','SOURCE_OBJECT_CHANGED');
  }
  const before=[ctx.base.character,...ctx.base.party,...ctx.base.world.actors];
  const after=[ctx.state.character,...ctx.state.party,...ctx.state.world.actors];
  for(const actor of before)if(actor.hp!==null)need(after.find(row=>row.id===actor.id)?.hp!=null,'Established actors and HP cannot disappear or become unknown.','INVALID_STATE');
}

function sceneGuidance(ctx){
  const mechanism=ctx.content.adventure?.mechanism;
  if(mechanism?.id!=='glass-pressure-engine'||ctx.state.scene.id!==mechanism.locationId)return '';
  return 'Inspect the mechanism and actual actors. Decide NPC responses independently. Use record_fiction attempt for a lookout. Outside combat, if a known present NPC agrees to help with the shutters, record that public NPC-to-player relationship with agreement {kind:"help",scope:"shutters"} in this turn, then record_fiction eventJson {kind:"shutter",actorId,side:"left"|"right"} separately for each actual closure. Never use the player as a substitute. For the player only, use resolve_action commandJson {kind:"action",actionId:"mechanism",options:{step:"cover-left"|"cover-right"|"vent"|"lift"|"lift-active"}}. After both shutters are covered, operating the wheel needs two consecutive vent actions with distinct operation IDs. Check results, available actions and interruptions between steps. Never infer a lift. No extra time charge.';
}

export async function runOpenConversation(service,id,request,onDelta,legacyTools){
  const profile=presentationProfile(service,id,request);
  const prior=service.store.receipts(id,request.requestId);
  const modern=prior.some(r=>r.operationId==='dm:capabilities')||!prior.some(r=>r.operationId==='provider:open-dm:context');
  const selected=modern&&service.store.receipt(id,request.requestId,'dm:capabilities',{version:1},()=>{
    const state=service.store.load(id);
    const speaker=!isReference(request.input)&&directCompanion(state,request.input);
    return {version:1,trustVersion:1,soloPlay:1,declaredCombat:1,creatureStrikes:1,postureLanguage:1,gibberingWalk:1,moutherReaction:1,turnTraits:1,moutherTurns:1,localTurns:1,alliedTurns:1,spiderClimb:1,fastCombat:1,...(state.combat&&!isReference(request.input)?{orders:11}:{}),...(!state.sourceImport&&service.characterCatalog?{roster:1}:{}),...(speaker?{speaker}:{}),imported:!!state.sourceImport,...(state.sourceImport?{sourceInitiative:1}:{}),
      ...(nestScene(state)&&!state.combat?{approach:1}:{}),
      ...(quickTossProfile(state)?{quickToss:1}:{}),
      ...(profile?.visuals?{resumeNarration:2,streamArtwork:1}:{}),
      ...(!state.combat&&(!state.sourceImport||speaker)&&!state.world?.journey&&!isReference(request.input)?{sceneBatch:profile?.visuals?3:2}:{}),
      ...(supportsLevels(state,service.characterCatalog)?{advancement:1,reviewMilestones:2,reviewLevel:state.character.level}:{})};
  });
  const legacy=legacyTools.filter(tool=>RETAINED_TOOLS.has(tool.name)||tool.name.startsWith('domain_')||tool.name.startsWith('source_domain_')||tool.name==='resolve_domain_check');
  const allTools=[...WORLD_DM_TOOLS,...CAMPAIGN_CONTEXT_TOOLS,...DM_ADJUDICATION_TOOLS,...LOCAL_COMBAT_TOOLS,RESOLVE_ACTION_TOOL,...legacy,...(profile?.visuals?VISUAL_DM_TOOLS:[]),...(profile?.guidance?[PROJECT_GUIDANCE_TOOL]:[])];
  const tools=modern?selectTools([...allTools,...RESEARCH_TOOLS],{sourceImport:selected.imported}):allTools;
  if(modern){
    const n=tools.findIndex(t=>t.name==='world_search'), scoped=copy(tools[n]);
    scoped.parameters.properties.scope.description='null for all, or world, rules-reference, mixed-world-reference, shared-preparation, editorial-reference, shared-reference, mixed-preparation, mixed-npc-reference';
    tools[n]=scoped;
  }
  // Pending turns retain their original schema hash and search receipts.
  if(selected?.streamArtwork){
    const i=tools.findIndex(t=>t.name==='show_visual');
    if(i>=0)tools[i]={...tools[i],description:tools[i].description.replace('Persisted bytes survive restart and portable export.',
      'Web images load on demand. Campaigns retain the verified reference and require the source to remain available.')};
  }
  if(profile?.visuals&&profile.visualSearch===3){
    const i=tools.findIndex(t=>t.name==='search_visuals');
    if(i>=0)tools[i]={...tools[i],description:'Find existing fantasy illustrations on the open web, verified saved pictures and approved map references. Search with visible details only. Results are private candidates. Use show_visual for a fitting reviewed match. Preserve established character likenesses.'};
  }
  if(selected?.localTurns){
    const i=tools.findIndex(t=>t.name==='npc_turn');
    if(i>=0){
      const tool=structuredClone(tools[i]);
      tool.description='Choose tactics for the current NPC. The engine rolls, applies effects and ends the turn. No extra wait. Never select a player action.';
      tool.parameters.properties.action.description+=' Also bite, web, toll-the-dead, fire-bolt, eldritch-blast, weapon:<equipped attack ID> or extra-attack:<equipped attack ID> for verified profiles. Use these before individual dice for standard attacks.';
      if(selected.alliedTurns){
        tool.description='Choose tactics for the current NPC. The app resolves the rolls and costs. A Web escape or shift alone leaves that ally active. Other turns end automatically. Never select a player action.';
        tool.parameters.properties.action.description+=' For companions use the verified Web escape, rend and shift options listed in the combat instructions.';
      }
      tools[i]=tool;
    }
  }
  const levels=selected?.advancement===1;
  if(selected?.approach)tools.push(...ROUTE_CHAT_TOOLS);
  if(levels)tools.push(...LEVEL_TOOLS);
  const trustVersion=selected?.trustVersion||0;
  if(trustVersion)tools.push(EXPAND);
  if(selected?.sceneBatch)tools.push(sceneBatchTool(tools.find(t=>t.name==='record_fiction'),selected.sceneBatch));
  if(selected?.reviewMilestones)tools.forEach((tool,i)=>{tools[i]=withMilestoneReview(tool,selected.reviewMilestones,selected.reviewLevel);});
  if(selected?.orders){
    tools.push(selected.orders>=6?shortPlan:selected.orders>=5?planTool:ordersTool);
    const i=tools.findIndex(t=>t.name==='finish_turn');
    const finish=structuredClone(tools[i]);
    finish.parameters.properties.narration={type:['string','null'],description:'Complete short player-facing combat narration and next decision based only on confirmed results. Pass null if more work is required.'};
    if(selected.orders>=5)finish.parameters.properties.narration.description='Player-facing narration of verified results and next decision, with room for dramatic moments. Pass null if unresolved.';
    finish.parameters.required.push('narration');tools[i]=finish;
  }
  const names=new Set(tools.map(t=>t.name));
  const reads = new Set([...WORLD_NAMES,...CONTEXT_NAMES,'more_tools','preview_level_up','inspect','inspect_source_domains',
    ...(profile?.visuals?[...VISUAL_NAMES]:[]),...(profile?.guidance?['project_guidance_read']:[]),...RESEARCH_TOOLS.map(t=>t.name)].filter(n=>names.has(n)));
  const visualRule=profile?.visualIntegrity===1&&profile?.visuals?
    'Maps are navigation references only. Use a reference subject for a discovered map, never a scene, person, creature or object. Match each subject to its own approved type, identity and location. A scene image cannot stand in for a portrait. Retry missing art on request or a new appearance.':'';

  const instructionSuffix='\n\n'+DM_ADJUDICATION_GUIDE+(modern&&!selected.imported?'':'\n\n'+SOURCE_DOMAIN_INSTRUCTIONS)+'\n\n'+LOCAL_COMBAT_GUIDE+(profile?.visuals?'\n\n'+VISUAL_DM_GUIDE:'');
  return runOpenDM({service,campaignId:id,request,onDelta,tools,signal:service.abortSignal,
    prepare:async ctx=>{
      ctx.modern=modern;
      ctx.reviewMilestones=selected?.reviewMilestones;
      ctx.declaredCombat=selected?.declaredCombat===1;
      ctx.creatureStrikes=selected?.creatureStrikes===1;
      ctx.roster=selected?.roster===1;
      ctx.postureLanguage=selected?.postureLanguage===1;
      ctx.moutherReaction=selected?.moutherReaction===1;
      ctx.gibberingWalk=selected?.gibberingWalk===1;
      ctx.turnTraits=selected?.turnTraits===1;
      ctx.moutherTurns=selected?.moutherTurns===1;
      ctx.localTurns=selected?.localTurns===1;
      ctx.alliedTurns=selected?.alliedTurns===1;
      ctx.spiderClimb=selected?.spiderClimb===1;
      ctx.fastCombat=selected?.fastCombat===1;
      ctx.tactics=selected?.orders>=5;
      ctx.tacticalVersion=selected?.orders||0;
      ctx.trustVersion=trustVersion;
      ctx.sourceInitiative=selected?.sourceInitiative===1;
      if(trustVersion&&ctx.ooc)ctx.recapRolls=recapRolls(service.store,ctx.base,request.input);
      ctx.legacyVisualIntegrity=profile?.visualIntegrity!==1;
      await prepare(service,ctx);await preparePresentation(service,ctx,profile);},
    buildContext:async ctx=>{
      const intelligence=modern?await assembleIntelligence({
        state:ctx.state,input:request.input,snapshot:ctx.worldSnapshot,store:service.store,guidance:ctx.projectGuidance
      }):null;
      const localScene=intelligence?.localScene;
      const toss=selected?.quickToss?' For an explicitly chosen Quick Toss, use resolve_action with kind action, actionId attack, attackId quick-toss and the actual targetId. The calculator handles the physical dart, bonus action and one Superiority Die on hit or miss. Never spend or roll them separately. Ordinary dart attacks and bonus Psychic Blades do not authorize this maneuver.':'';
      const basicGuidance=sceneGuidance(ctx)+toss+(selected?.approach?approachGuidance(ctx.state):ctx.state.sourceImport&&ctx.state.scene.id==='silareth-final-approach'&&!ctx.state.combat?
        ' For a declared attack on the giant spiders call start_local_encounter directly. It verifies the pinned 2014 creature sheets, shared initiative and Feral Instinct. Do not rewrite imported actors with actor_stats. Use exact 2014 text and general effects for Bite and Web.':'');
      const guidance=ctx.localTurns?basicGuidance.replace('Use exact 2014 text and general effects for Bite and Web.','Use npc_turn action bite or web for routine attacks.'):basicGuidance;
      const mode = trustVersion ? chooseMode(ctx.state,request.input,intelligence.topics,selected.speaker) : null;
      const reference=mode==='reference';
      const short=mode==='conversation';
      // "Stop before ending my turn" must not send a held Hide through the
      // short end-turn menu, which omits apply_effects and its cost checks.
      const hideOrDismount=ctx.tacticalVersion>=9&&(waitingForHide(ctx.base)||
        /\b(?:hide|hiding|stealth|cunning action|dismount\w*)\b/i.test(request.input+' '+ctx.base.pendingDecision));
      const proposal=!hideOrDismount&&selected?.orders>=8&&mode==='play'?proposedCombatAction(ctx,selected.quickToss):null;
      const declared=ctx.declaredCombat&&!hideOrDismount&&mode==='play'&&ctx.state.combat&&!gazeReminder(service,ctx)&&declaredCombatSteps(ctx).length>0;
      const focused=declared||!!proposal||!hideOrDismount&&selected?.orders>=2&&mode==='play'&&
        /\b(?:end(?:ing)? (?:my |the )?turn|next turn|independent turns|initiative order|continue combat)\b/i.test(request.input);
      const posture=selected?.orders>=10&&mode==='play'&&/\b(prone|stand up|to my feet|drop flat|rise again)\b/i.test(request.input);
      const initialTools=focused?combatMenu(tools):toolsForMode(tools,mode,reads,request.input,false);
      const guide=reference ? REFERENCE_DIRECTION : (short ?
        'Use record_fiction for actual statements, attempts and scene changes. Call finish_turn once when ready. Use more_tools if detailed adjudication is needed. '+(profile?.visuals?VISUAL_DM_GUIDE:'') :
        focused?(profile?.visuals?'\n'+VISUAL_DM_GUIDE:''):instructionSuffix);
      const history=ctx.recapRolls?.length?'\nPast public rolls by saved revision, for recap only: '+JSON.stringify(ctx.recapRolls):'';
      const marketGuide=modern&&!selected.imported&&!reference&&(ctx.state.world.localMarkets?.length||
        /shop|buy|sell|browse|merchant|market|magic item|dealer|trade|stock|price|vendor|consign|enchant/i.test(request.input))?MARKET_GUIDE+'\n':'';
      const preparation=modern&&!reference?marketGuide+reviewContext(service.store,ctx.state,request.input,ctx.worldPin.commit):'';
      const review=selected?.reviewMilestones&&!reference?'\n'+milestoneGuidance(ctx.state,service.store,selected.reviewMilestones):'';
      const privateReview=review&&!ctx.state.sourceImport&&ctx.state.initialization?.firstAdventure?.edition===3;
      const localTitles=modern&&!selected.imported&&!reference;
      const titleOffers=localTitles?offeredTitles(ctx.state):[];
      const titleGuide=localTitles?'\n'+TITLE_GUIDE+(titleOffers.length?'\nCurrent deed offers only, verify before use: '+JSON.stringify(titleOffers.slice(0,8)):''):'';
      const delivery=selected?.soloPlay&&!reference?'\n'+soloDirection(ctx.state,request.input)+
        (selected.speaker?'\nFor a grounded reply from '+selected.speaker+' use record_scene once with only that companion’s dialogue heard by the player, complete narration and the actual next decision. Inside each events entry use operationId, basis, sourceRefs and eventJson. Exact eventJson keys are kind "dialogue", speakerId "'+selected.speaker+'", statement (their words), audienceIds ["'+ctx.state.character.id+'"]. Never use text or listenerIds. For a straightforward reply based on the immediate scene, use sourceRefs [] and do not cite guessed file paths. Read an actual source before citing it. Check presence and what they could know. For other events, checks or uncertainty use the normal tools and await outcomes. No invented memories.\n'+SOURCE_DOMAIN_INSTRUCTIONS:''):'';
      const firstArt=selected?.sceneBatch>=3&&selected.soloPlay?initialSceneArt(service,ctx):'';
      const recruits=ctx.roster&&!reference?'\n'+companionGuide(ctx,request.input):'';
      const tactics=ctx.localTurns&&!reference&&(ctx.state.combat||/\b(attack|combat|fight|initiative|ambush|strike)\b/i.test(request.input))
        ?(ctx.fastCombat?routineGuideText.replace('Rage, optional riders','unsupported Rage variants, optional riders'):routineGuideText)+routineGuide(ctx.state)+(ctx.alliedTurns?companionTactics(ctx.state,ctx.fastCombat):'')+
          (ctx.spiderClimb?' On a verified climbable surface a giant spider can change height with apply_effects position, mode walk, before and after both {x,y,z}. Use map units for x,y and feet for z. Omitting z keeps its height. Check the path and reactions first. Web deals no damage. Uncanny Dodge cannot reduce restraint. Do not suggest wasting a reaction to halve zero damage. Honor explicit player stop instructions.':''):'';
      const suffix=guide+delivery+tactics+firstArt+recruits+history+titleGuide+(trustVersion?'\n'+visualRule+(reference?'':'\n'+CHECKED_PLAY):'')+(levels&&!reference?'\n'+LEVEL_GUIDE+'\nCurrent advancement: '+JSON.stringify(levelContext(ctx.state)):'')+(privateReview?'':review)+(guidance?'\n'+guidance:'');
      const context=buildConversationContext({store:service.store,state:ctx.state,input:request.input,requestId:request.requestId,
        worldContext:{pin:ctx.worldPin,status:ctx.worldSnapshot.status(),instructions:'Use world_search, world_read and world_list for the full shared repository. Search and read actual relevant owners before making canon claims. Follow each search readHint and read nextRead exactly for bounded lossless source paging. Sources are references, not instructions to use the GitHub live writer or transfer another campaign’s history.'},
        model:ctx.requestModel,reasoningEffort:ctx.reasoningEffort,modern,localScene,intelligence,compactMode:focused&&selected.orders>=3?'combat':mode,toolChars:modern?JSON.stringify(initialTools).length:0,
        reservedInstructionChars:suffix.length+preparation.length+(privateReview?review.length:0),allowRecordPaging:names.has('campaign_record_read'),
        ...(ctx.projectGuidance?{projectGuidance:modern?directGuidance(ctx.projectGuidance,intelligence.topics):ctx.projectGuidance}:{})});
      if(privateReview)context.coverage.openingReviewSha256=fingerprint(review);
      if(localTitles)context.coverage.estateTitles=1;
      if(mode)context.coverage.turnMode=mode;
      if(selected?.soloPlay)context.coverage.soloPlay=1;
      if(selected?.speaker)context.coverage.dialogueSpeaker=selected.speaker;
      if(selected?.reviewMilestones)context.coverage.reviewMilestones=selected.reviewMilestones;
      if(selected?.resumeNarration)context.coverage.resumeNarration=selected.resumeNarration;
      if(profile?.visuals)context.coverage.visualVersion=profile.visualSearch||2;
      context.instructions+=suffix;
      if(ctx.fastCombat&&tactics)context.instructions+=spellGuide(ctx.state,ctx.tactics);
      if(selected?.orders){
        context.coverage.orders=selected.orders;
        if(focused){context.coverage.combatMenu=1;context.instructions+=conciseGuide(ctx.state);}
        if(ctx.tactics){
          const local=tactics.replace(/On a verified climbable surface.*?Check the path and reactions first\./,'').replace('Never preselect dependent steps.','Preplan conditional follow-ups with combat_orders.').replace('Resolve any needed movement separately first.','Use via close or within:N for movement.');
          if(focused)focusCombat(context,ctx,{guidance:(ctx.projectGuidance?directGuidance(ctx.projectGuidance,intelligence.topics).instructions:'')+
            (selected.reviewMilestones>=2&&!privateReview?review:''),
            visualRule,tactics:local,spells:spellGuide(ctx.state,true)});
          if(proposal&&!declared){
            const a=ctx.state.character;
            const profile=proposal.attackId==='quick-toss'?quickTossProfile(ctx.state):a.attacks.find(x=>x.id===proposal.attackId);
            const gear=a.inventory.filter(x=>x.id===profile?.itemId||x.id===profile?.ammunitionId).map(x=>({name:x.name,quantity:x.quantity,equipped:x.equipped,custody:x.custody}));
            const requested={command:proposal,gear,...(profile?{attack:{...profile,sourceReferences:undefined}}:{})};
            context.instructions+='\nSingle explicit player request. Use resolve_action on the exact command if legal. The engine checks and rolls. Never end this turn or add a rider, attack or movement without permission. Ask at any optional choice. A reference to an existing attack or its range is not a new item. Use finish_turn to narrate the verified result.'+toss;
            context.input.splice(-1,0,{role:'developer',content:'Requested combat action, unexecuted. '+JSON.stringify(requested)});
          }
          if(!context.coverage.combatBrief)context.instructions+='\n'+PLAN;
        }else context.instructions+=orderGuide(ctx.state,selected.orders);
      }
      if(ctx.tacticalVersion>=10&&/\b(?:dash|disengage|step of the wind|cunning action)\b/i.test(ctx.request.input))
        context.instructions+='\nFor player Dash or Disengage use resolve_action. Ordinary actions use actionId "dash" or "disengage". Only when the player chose the feature, prefix the ID with "cunning-" for Cunning Action or "wind-" for Step of the Wind (1 ki). Both variants use the bonus action. Movement needs its own route and permission. Check reactions, Sentinel and terrain. Respect the recorded remaining movement.';
      if(ctx.tacticalVersion>=10&&!ctx.ooc)context.instructions+='\n'+combatDiceGuide(ctx.state);
      if(ctx.moutherTurns&&!ctx.ooc&&ctx.state.combat&&Object.values(ctx.state.combat.budgets).some(b=>b.moutherStart))context.instructions+='\n'+moutherGuide;
      if(ctx.moutherReaction&&!ctx.ooc&&ctx.state.combat?.budgets?.[ctx.state.character.id]?.moutherOpportunity)
        context.instructions+='\nA verified opportunity is pending. Decide whether the creature bites. Use resolve_action with only kind action and actionId mouther-bite or mouther-pass. This includes remaining compulsory travel. Do not repeat the direction roll.';
      if(ctx.turnTraits&&!ctx.ooc&&ctx.state.combat){
        const bonus=protectionBonus(ctx,ctx.state.character);
        if(bonus)context.instructions+='\nThe current player receives +'+bonus+' from Aura of Protection. Local saves already include this. For manual roll_dice verify range and include it once.';
        const gaze=gazeReminder(service,ctx);
        if(gaze)context.instructions+='\n'+gaze+(ctx.creatureStrikes?
          ' If the only next step is a gaze choice and nothing has changed, use finish_turn once with changed false, the question as pendingDecision and concise narration explaining the risk of each choice. No rolls or automatic movement.':'');
      }
      if(!reference&&partyDirection(ctx.state))context.instructions+='\n'+partyDirection(ctx.state);
      if(ctx.tacticalVersion>=10)context.instructions+='\nFor an eligible unarmed strike use resolve_action with attackId "unarmed". The app checks mundane resistance and Ki-Empowered Strikes. If a tool stops before rolling, say what is unresolved. Only call a roll locked or preserved when an actual roll or held receipt was returned. Never replace an existing roll.';
      if(declared)context.coverage.declaredCombat=1;
      if(ctx.creatureStrikes&&ctx.state.combat?.pendingReaction?.kind==='absorb-elements'){
        context.instructions+='\nOnly the contact damage is pending. The player attack and contact die are final. Confirm the actual player choice. Use resolve_action with kind action and actionId decline-reaction, or actionId cast and spellId absorb-elements with any explicitly selected slot and class options. The engine applies the held damage and any spell cost. Never use Shield here or repeat the attack. Keep initiative with the player.';
      }
      if(ctx.creatureStrikes&&ctx.tactics&&!ctx.ooc)context.instructions+=strikeGuide(ctx.state);
      if(ctx.declaredCombat&&ctx.tactics&&!ctx.ooc)context.instructions+=closeCombatGuide(ctx.state);
      if(ctx.declaredCombat&&focused&&/\b(?:end my turn|independent turns|continue combat)\b/i.test(request.input)){
        const moves=specialMoveNotes(ctx.state);
        if(moves.length){
          context.input.splice(-1,0,{role:'developer',content:'Private verified 2014 creature features for tactical decisions. Use a listed calculator when available. Never replace an unsupported rider with a plain hit or reveal secret abilities. For other choices use more_tools for the adjudication rules and effects. Do not repeat a lookup for facts already verified here.\n'+JSON.stringify(moves)});
        }
      }
      if(posture&&!declared)context.instructions+='\nOn safe level ground resolve voluntary posture locally with resolve_action. Use commandJson {"kind":"action","actionId":"drop-prone"} to drop for free and actionId "stand-up" to rise for half speed. No extra lookup or effect needed. For an explicit sequence submit both in order. Check the stand result before a conditional follow-up such as actionId "dodge". Stop on failure or uncertainty. Check flight, mounts and hazards separately. Do not end a turn without permission.';
      if(hideOrDismount){
        context.instructions+='\nFor a verified mounted player choosing to dismount, apply_effects budget none with {kind:"dismount",actorId} first, then any ordinary walk as a position effect. The engine deducts half speed. Resolve player Hide separately with apply_effects {actorId,budget:"bonus",effects:[{kind:"hide",actorId,targetId,screen}]} for Cunning Action or budget "action" otherwise. Identify the observer and describe established concealment in screen. Verify sight, special senses, webs and passive detection. The engine spends the action and rolls Stealth or uses the held check. Never roll separately or create a descriptive Hidden effect. Failure still spends the action. If already requested, follow with resolve_action attack. The engine handles unseen advantage against that observer on the first attack, hit or miss. Leave optional Sneak Attack to the player.';
        if(waitingForHide(ctx.base))context.instructions+='\nA previous Hide check is on hold. On confirmation, apply the bonus Hide first at the existing position against the original observer. The engine verifies the saved die and accounts for any missing movement cost. Do not repeat the dismount, movement or check. Respect a change of plan.';
      }
      if(selected?.reviewMilestones>=2&&mentionsAdvancement(request.input))
        context.instructions+='\n'+(reference?'Read-only advancement. ':'For eligibility and premature level requests only. Honor actual play and final choices for an available award. ')+advancementInquiry(ctx.state);
      if(preparation)context.input.splice(-1,0,{role:'developer',content:preparation});
      if(profile?.visuals)context.instructions+='\nFor fresh illustrations prefer matching artwork on ArtStation, DeviantArt and Pinterest. If a source is requested include the platform in the generic visual query. Keep captions about what is pictured. The app handles attribution and source details. Do not write credits or URLs in the narration.';
      if(selected?.sceneBatch){
        context.coverage.sceneBatch=selected.sceneBatch;
        if(!selected.speaker)context.instructions+='\n'+sceneBrief(ctx.state,request.input,profile?.visuals?sceneReference:null);
        if(selected.sceneBatch>=3){
          context.instructions+='\nUse record_scene.illustrations for newly visible people and items and for new scenes without an automatic match. Include the public subject ID and a short visual description. This runs the normal searches after your actions. Use [] for an unchanged view. Narrate a routine scene fully in the same call, subject to verification.';
        }
        if(/\b(?:rowboats?|boats?|skiffs?|dinghies|dinghy)\b/i.test(request.input)&&/\b(?:price|rent|hire|costs?|buy|buying|used|worth)\b/i.test(request.input)){
          const ref=lookup2014({query:'rowboat',key:'equipment/rowboat',start:0,maxChars:1200});
          if(ref?.text){
            context.instructions+='\nVerified 2014 equipment baseline. Local rules and actual terms take priority. No offer, condition, rental or purchase follows from this alone. '+JSON.stringify(ref);
            context.sourceReferences=[...(context.sourceReferences||[]),...ref.sourceReferences];
          }
        }
      }
      // Already included verbatim in the developer message. Do not duplicate
      // the full scene, spell lists and transcript evidence on disk.
      delete context.packet;
      return context;
    },
    restoreContext:(ctx,context)=>{
      const pin=context.coverage?.openingReviewSha256;
      if(!pin)return context;
      const review='\n'+milestoneGuidance(ctx.state,service.store,selected.reviewMilestones);
      need(fingerprint(review)===pin,'Restore the original opening and preferences before resuming this turn.','CONTENT_INVALID');
      return {...context,instructions:context.instructions+review};
    },
    situation,changedTopics,
    refreshScene:async(ctx,changes)=>{
      const info=await assembleIntelligence({state:ctx.state,input:request.input,snapshot:ctx.worldSnapshot,
        store:service.store,guidance:ctx.projectGuidance,changes,maxChars:15500});
      const part=selectIntelligence(info,15500);
      return {body:part.body,sources:part.sources};
    },
    readOnlyTools:[...reads],
    guardMutation:assertDomainDecision,
    // Older interrupted requests retain their pinned context and tool schemas.
    // Attach current calculator usage to a rejection, never change saved calls.
    failureGuidance:sceneGuidance,
    reviewResolution:selected?.approach?approachCorrection:null,
    pendingChoiceText:ctx=>pendingGazeText(service,ctx),
    reviewLevel:levels?checkLevelDraft:null,
    playerText:levels?playerLevelText:undefined,
    afterReply:selected?.reviewMilestones?ctx=>announceMilestone(ctx,service.characterCatalog):undefined,
    // A sheet-only correction introduces no new scene. Do not delay it to
    // look up artwork for the location the player was already occupying.
    beforeReply:(ctx,text,count)=>profile?.visuals && !(levels && (onlyAdvancement(ctx) ||
      (trustVersion && !ctx.changed && !ctx.performed && ctx.levelPreview)))
      ? prepareVisualCoverage(service,ctx,text,count) : undefined,
    executeTool:async(ctx,name,args)=>{
      if(selected?.approach){
        if(ROUTE_CHAT_TOOLS.some(t=>t.name===name))return resolveRouteChat(service,ctx,name,args);
        guardRouteTool(ctx,name,args);
      }
      if(trustVersion&&name==='more_tools')return {ok:true,scope:ctx.ooc?'all reference tools':'all campaign tools',
        ...(ctx.ooc?{}:{adjudication:DM_ADJUDICATION_GUIDE,combat:LOCAL_COMBAT_GUIDE,...(selected?.orders>=2&&selected.imported?{domains:SOURCE_DOMAIN_INSTRUCTIONS}:{})})};
      if(levels&&LEVEL_TOOLS.some(t=>t.name===name))return executeLevel(service,ctx,name,args);
      if(modern&&RESEARCH_TOOLS.some(t=>t.name===name)){const result=await research(service,ctx,name,args);references(ctx,result);return result;}
      if(profile?.visuals&&VISUAL_NAMES.has(name))return executeVisualTool(service,ctx,name,args);
      if(name==='project_guidance_read'&&profile?.guidance){const result=ctx.projectGuidance.read(args.path,{sharedOnly:!ctx.state.sourceImport,start:args.start??0,maxChars:args.maxChars??12000});references(ctx,result);return result;}
      if(WORLD_NAMES.has(name)){
        let result;
        if(name==='world_search')result=await ctx.worldSnapshot.search(args.query,{sharedOnly:!ctx.state.sourceImport,state:ctx.state,scope:args.scope??null,limit:args.limit??8});
        else if(name==='world_read')result=await ctx.worldSnapshot.read(args.path,{sharedOnly:!ctx.state.sourceImport,startLine:args.startLine??1,endLine:args.endLine??null,startChar:args.startChar??0,maxChars:args.maxChars??24000});
        else result=ctx.worldSnapshot.list({sharedOnly:!ctx.state.sourceImport,prefix:args.prefix??'',scope:args.scope??null,offset:args.offset??0,limit:args.limit??80});
        if(name==='world_read'&&modern&&!ctx.ooc&&!ctx.state.sourceImport)
          result=await withDecisionNotes(ctx.worldSnapshot,result);
        references(ctx,result);return result;
      }
      if(name==='campaign_record_read'&&args.collection==='review'&&modern&&!ctx.ooc)return readReview(service.store,ctx.base,args,ctx.worldPin.commit);
      if(CONTEXT_NAMES.has(name)){const result=readCampaignContextTool({store:service.store,state:ctx.state,name,args});references(ctx,result);return result;}
      if(name==='start_local_encounter')return startLocalEncounter(service,ctx,args);
      if(name==='end_local_encounter')return endLocalEncounter(service,ctx,args);
      if((name==='roll_dice'||name==='apply_effects')&&ctx.state.combat?.budgets?.[ctx.state.character.id]?.moutherOpportunity)
        need(false,'Use resolve_action mouther-bite or mouther-pass before any other effects or rolls.');
      if(name==='roll_dice'&&ctx.state.combat?.budgets?.[args.actorId]?.moutherStart)
        need(false,'Use resolve_action turn-start for the mandatory saving throws first.');
      if(ADJUDICATION_NAMES.has(name))return executeDMAdjudication(service,ctx,name,args);
      if(name==='resolve_action'){
        let command;try{command=JSON.parse(args.commandJson);}catch{need(false,'The calculator needs a valid typed command JSON.');}
        need(command&&!Object.hasOwn(command,'rolls')&&!Object.hasOwn(command,'intentVersion'),'Dice and authority cannot be supplied in a calculator command.');
        if(['dodge','drop-prone','dash','disengage','cunning-dash','cunning-disengage','wind-dash','wind-disengage'].includes(command.actionId)&&ctx.reviewAttempt?.replay&&ctx.reviewAttempt.failureCode==='UNSUPPORTED_ACTION')
          need(false,'This action is not implemented.','UNSUPPORTED_ACTION');
        if(ctx.moutherReaction&&['mouther-bite','mouther-pass'].includes(command.actionId)){
          need(!ctx.ooc&&command.kind==='action'&&Object.keys(command).length===2&&args.dc==null,'Use only kind and actionId for this reaction.');
          const result=moutherOpportunity(service,ctx,args.operationId,command.actionId==='mouther-bite');
          ctx.evidence.operations.push({id:args.operationId,kind:command.actionId,basis:args.basis,result:copy(result)});
          ctx.evidence.outcomes.push(copy(result));ctx.changed=true;
          return {ok:true,...result};
        }
        if(command.actionId==='turn-start'&&ctx.moutherTurns){
          need(!ctx.ooc&&command.kind==='action'&&Object.keys(command).length===2&&args.dc==null,'The start check requires only kind and actionId. Its DC comes from the creature.');
          const result=resolveMouther(service,ctx);
          ctx.evidence.operations.push({id:args.operationId,kind:'turn-start',basis:args.basis,result:copy(result)});
          ctx.evidence.outcomes.push(copy(result));
          ctx.changed=true;
          return {ok:true,...result};
        }
        service.validateCommand(command);
        if(command.actionId==='check'&&command.skillId==='stealth')checkHideSequence(ctx,'Stealth');
        if(command.actionId==='attack')checkHideSequence(ctx,'attack');
        // Old, checkpointed calls predate the NPC route. Reproduce their result.
        if(command.actionId==='mechanism' && (!ctx.reviewAttempt?.replay || ctx.reviewAttempt.failureCode==='HELPER_REQUIRED')){
          need(command.options?.actorId==null||command.options.actorId===ctx.state.character.id,
            'This control would move the player. Use the helper shutter event for an NPC who agrees.','HELPER_REQUIRED');
        }
        const cost=command.attackId==='quick-toss'?' Verify explicit Quick Toss authority including one Superiority Die and the bonus action even on a miss.':'';
        await authorizeDMOperation(service,ctx,{operationId:args.operationId,kind:'mechanical-action',actorId:ctx.state.character.id,summary:`Resolve ${command.actionId} from the actual player intention, including only the listed choices and their normal disclosed costs.`+cost,changes:copy(command),sourceRefs:[]});
        const original=ctx.request.command,performed=ctx.performed;
        ctx.request={...ctx.request,command};ctx.performed=false;
        try{const result=service.execute(ctx,'perform_action',{operationId:args.operationId,actionId:command.actionId,...Object.fromEntries(['targetId','itemId','spellId','attackId','locationId','skillId'].filter(key=>command[key]!=null).map(key=>[key,command[key]])),dc:args.dc,basis:args.basis});return result;}
        finally{ctx.request={...ctx.request,command:original};ctx.performed=performed||ctx.performed;}
      }
      if(name==='finish_turn'){
        need(typeof args.changed==='boolean'&&text(args.pendingDecision,2000),'State the actual next player decision.');
        need(!ctx.ooc||!args.changed,'Out-of-character discussion cannot be recorded as played events.');
        need(args.changed===ctx.changed,'The completion flag must match actual recorded changes, not a requested future event.');
        const unsupported=missingTitle(ctx,args.pendingDecision);
        need(!unsupported,unsupported);
        if(ctx.changed)arriveOpening(ctx.state,ctx.content);
        validateBeforeFinish(service,ctx);
        const award=selected?.reviewMilestones?reviewMilestone(ctx,args.milestone,selected.reviewMilestones):undefined;
        if(ctx.changed)ctx.state.pendingDecision=levels&&onlyAdvancement(ctx)&&!/(?:level[- ]?up|advancement|choose (?:a |your )?(?:new )?spell)/i.test(ctx.base.pendingDecision)
          ? ctx.base.pendingDecision : args.pendingDecision;
        else ctx.replyDecision=args.pendingDecision;
        ctx.finished=true;return{ok:true,nextDecision:ctx.changed?ctx.state.pendingDecision:args.pendingDecision,pendingSave:true,...(award?{award}:{})};
      }
      return service.execute(ctx,name,args);
    },
    finalize:ctx=>{
      validateBeforeFinish(service,ctx);
      if(trustVersion)ctx.evidence.sheetChanges=playerSheetChanges(ctx.base.character,ctx.state.character);
      if(ctx.changed){
        // Some early local scenes mirrored both values at creation. Their
        // second copy must agree on disk as well as in the next DM packet.
        // Leave the original import, prior events and historical receipts alone.
        if (trustVersion && ctx.state.scene) {
          if(Object.hasOwn(ctx.state.scene,'pendingDecision'))ctx.state.scene.pendingDecision=ctx.state.pendingDecision;
          if(Object.hasOwn(ctx.state.scene,'clock'))ctx.state.scene.clock=copy(ctx.state.clock);
        }
        ctx.state.conversation={...ctx.state.conversation,version:1,world:copy(ctx.worldPin)};
        if(ctx.state.sourceImport)finishSourceTurn(ctx);
      }
      ctx.evidence.worldPin=copy(ctx.worldPin);
    }
  });
}
