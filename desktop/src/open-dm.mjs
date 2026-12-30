import {battlefield,aftermath} from './combat-brief.mjs';
import {declaredCombatSteps,exactCombatConsent} from './dm-authority.mjs';
import {selectOrder,planStopped,decodePlan} from './combat-plan.mjs';
import {orderSteps,combatMenu} from './combat-orders.mjs';
import {mechanismHazardDue} from './mechanism.mjs';
import {simpleSpeech,stopSequence} from './solo-play.mjs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {isReference,toolsForMode} from './turn-mode.mjs';
import {sceneSteps,sceneInterrupted,sceneDraft,sceneIllustration} from './scene-batch.mjs';
import {sealSourceSnapshot,projectImportedPlans} from './campaign-import.mjs';
import {trainingSummary} from './training-options.mjs';
import {checkTurnFacts,verifiedCombatText,unverifiedGain,withSheetConfirmation} from './turn-facts.mjs';
import { measureRequest, roundMetrics, timeTool } from './turn-diagnostics.mjs';
import { json } from './store.mjs';

export const OPEN_DM_VERSION = 1;
const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(json(value)).digest('hex');
// Old, interrupted requests pinned the entire tool menu. Recognize only the
// exact retired schema in its original position for that hash comparison.
// Never put it into definitions or send it to a provider.
function menuHash(tools, prior) {
  const current=hash(tools);
  const i=tools.findIndex(t=>t.name==='npc_turn');
  if(!prior||current===prior||i<0)return current;
  const properties=Object.fromEntries(Object.entries({
    operationId:'Stable operation identity',actorId:'Present independent actor identity',exploitId:'figure-it-out',
    skillId:'Initialized nonproficient skill',points:'Explicit NPC spend from 1 to 10',dc:'Fixed situational DC before rolling',
    basis:'Actual independent motive and fixed skill-check stakes'
  }).map(([key,description])=>[key,{type:['points','dc'].includes(key)?'integer':'string',description}]));
  const retired={type:'function',name:'npc_martial_exploit',
    description:'Resolve an enrolled, present independent NPC’s supported Figure It Out check using its own Martial Points and real dice. Never chooses an action or spends for the player.',
    strict:true,parameters:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}};
  return hash([...tools.slice(0,i+1),retired,...tools.slice(i+1)])===prior?prior:current;
}
const fail = (code, message, details) => { throw Object.assign(new Error(message), { code, ...(details ? { details } : {}) }); };
const need = (condition, code, message) => { if (!condition) fail(code, message); };
const text = (value, max = 20000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const EVIDENCE_ARRAYS = ['operations', 'rolls', 'sources', 'outcomes', 'proposals'];
const FLAGS = ['changed', 'performed', 'finished', 'replyDecision'];
const RECOVERABLE = new Set([
  'INVALID_ACTION', 'UNSUPPORTED_ACTION', 'ACTION_AUTHORITY_REQUIRED',
  'ADJUDICATION_INVALID', 'INVALID_ADJUDICATION', 'AUTHORITY_REQUIRED',
  'RULE_SOURCE_REQUIRED', 'SOURCE_REFERENCE_REQUIRED', 'SOURCE_NOT_FOUND',
  'SOURCE_REQUIRED', 'DICE_EVIDENCE_REQUIRED', 'JOURNEY_EVIDENCE_REQUIRED', 'STALE_RESOURCE', 'STALE_STATE', 'ROLL_IDENTITY_CHANGED',
  'KNOWN_TARGET_REQUIRED', 'UNSUPPORTED_MECHANICS', 'INVALID_TOOL_ARGUMENTS',
  'WORLD_NOT_FOUND', 'WORLD_SOURCE_NOT_FOUND', 'WORLD_SOURCE_MISSING', 'WORLD_SCOPE_DENIED',
  'WORLD_OFFLINE', 'WORLD_NETWORK', 'CONTEXT_NOT_FOUND', 'CONTEXT_QUERY_INVALID',
  'WORLD_SOURCE_UNAVAILABLE', 'WORLD_NETWORK_UNAVAILABLE', 'WORLD_RATE_LIMITED',
  'WORLD_SOURCE_INVALID',
  'INVALID_CONTEXT_REQUEST', 'CONTEXT_RECORD_MISSING',
  'HAZARD_REVIEW_REQUIRED', 'SCHEME_REVIEW_REQUIRED',
  'OPERATION_COLLISION', 'HELPER_REQUIRED',
  'VISUAL_REVIEW_REQUIRED', 'VISUAL_UNAVAILABLE', 'VISUAL_INVALID', 'VISUAL_SOURCE_DENIED',
  'VISUAL_SOURCE_UNAVAILABLE', 'VISUAL_SUBJECT_PRIVATE', 'VISUAL_CANONICAL_REQUIRED', 'VISUAL_SEARCH_REQUIRED',
  'VISUAL_NETWORK', 'VISUAL_NETWORK_UNAVAILABLE', 'VISUAL_RATE_LIMITED', 'VISUAL_ASSET_NOT_FOUND', 'VISUAL_SOURCE_INVALID',
  'MEDIA_TOO_LARGE',
  'PROJECT_GUIDANCE_SCOPE_DENIED', 'PROJECT_GUIDANCE_INVALID',
]);

export const isOpenDMRequest = request => request?.command?.conversationVersion === OPEN_DM_VERSION;

// Immutable imports can be large. Share their frozen objects between staged
// snapshots instead of copying megabytes of original evidence for every tool.
const IMMUTABLE = [['sourceImport', 'archive'], ['campaignDomains', 'sourceRecords']];
const immutableHashes = new WeakMap();
function freezeObject(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freezeObject(child);
  return Object.freeze(value);
}
function immutableValue(value) {
  if (!immutableHashes.has(value)) { freezeObject(value); immutableHashes.set(value, hash(value)); }
  return immutableHashes.get(value);
}
function stateShape(state) {
  const shell = { ...state }, immutable = [];
  for (const [parent, field] of IMMUTABLE) if (state[parent]?.[field]) {
    const { [field]: value, ...rest } = state[parent];
    shell[parent] = rest;
    immutable.push({ parent, field, digest: immutableValue(value) });
  }
  return { state: shell, immutable };
}
function copyState(state) {
  const result = clone(stateShape(state).state);
  for (const [parent, field] of IMMUTABLE) if (state[parent]?.[field]) {
    result[parent][field] = state[parent][field];
  }
  return result;
}
const sameState = (a, b) => isDeepStrictEqual(stateShape(a), stateShape(b));
const stateDigest = state => {
  const shape = stateShape(state), { id, ...portable } = shape.state;
  return hash(shape.immutable.length ? { state: portable, immutable: shape.immutable } : portable);
};
const safeError = error => ({
  code: /^[A-Z][A-Z0-9_]{0,99}$/.test(error?.code || '') ? error.code : 'TOOL_FAILED',
  message: String(error?.message || 'This operation could not be completed.').slice(0, 3000),
});

/** Validate the actual schema exposed to the DM, independently of provider-side
 * strict output. Reducers still validate domain meaning and player authority. */
export function validateOpenToolArguments(value, schema, path = 'arguments', depth = 0) {
  need(depth <= 40, 'INVALID_TOOL_ARGUMENTS', 'Tool arguments are too deeply nested.');
  if (!schema) return;
  if (schema.anyOf) {
    const valid = schema.anyOf.some(option => { try { validateOpenToolArguments(value, option, path, depth + 1); return true; } catch { return false; } });
    need(valid, 'INVALID_TOOL_ARGUMENTS', `${path} does not match an allowed value.`); return;
  }
  if (schema.enum) need(schema.enum.some(option => isDeepStrictEqual(value, option)), 'INVALID_TOOL_ARGUMENTS', `${path} has an unsupported value.`);
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (types.length) need(types.includes(type) || type === 'number' && Number.isSafeInteger(value) && types.includes('integer'), 'INVALID_TOOL_ARGUMENTS', `${path} has the wrong type.`);
  if (type === 'number') {
    need(Number.isFinite(value), 'INVALID_TOOL_ARGUMENTS', `${path} must be finite.`);
    if (types.includes('integer') && !types.includes('number')) need(Number.isSafeInteger(value), 'INVALID_TOOL_ARGUMENTS', `${path} must be an integer.`);
    if (schema.minimum != null) need(value >= schema.minimum, 'INVALID_TOOL_ARGUMENTS', `${path} is below its minimum.`);
    if (schema.maximum != null) need(value <= schema.maximum, 'INVALID_TOOL_ARGUMENTS', `${path} exceeds its maximum.`);
  }
  if (type === 'string') {
    if (schema.minLength != null) need(value.length >= schema.minLength, 'INVALID_TOOL_ARGUMENTS', `${path} is too short.`);
    if (schema.maxLength != null) need(value.length <= schema.maxLength, 'INVALID_TOOL_ARGUMENTS', `${path} is too long.`);
  }
  if (type === 'array') {
    if (schema.minItems != null) need(value.length >= schema.minItems, 'INVALID_TOOL_ARGUMENTS', `${path} has too few entries.`);
    if (schema.maxItems != null) need(value.length <= schema.maxItems, 'INVALID_TOOL_ARGUMENTS', `${path} has too many entries.`);
    if (schema.items) value.forEach((item, i) => validateOpenToolArguments(item, schema.items, `${path}[${i}]`, depth + 1));
  }
  if (type === 'object') {
    need(value && Object.getPrototypeOf(value) === Object.prototype, 'INVALID_TOOL_ARGUMENTS', `${path} must be a plain object.`);
    for (const name of schema.required || []) need(Object.hasOwn(value, name), 'INVALID_TOOL_ARGUMENTS', `${path}.${name} is required.`);
    for (const [name, item] of Object.entries(value)) {
      need(!['__proto__', 'constructor', 'prototype'].includes(name), 'INVALID_TOOL_ARGUMENTS', `${path} contains an unsafe field.`);
      if (schema.properties?.[name]) validateOpenToolArguments(item, schema.properties[name], `${path}.${name}`, depth + 1);
      else if (schema.additionalProperties === false) fail('INVALID_TOOL_ARGUMENTS', `${path}.${name} is not an exposed tool field.`);
      else if (typeof schema.additionalProperties === 'object') validateOpenToolArguments(item, schema.additionalProperties, `${path}.${name}`, depth + 1);
    }
  }
}

function readEvidenceDelta(before, after) {
  const delta = {};
  const other = value => Object.fromEntries(Object.entries(value).filter(([key]) => !EVIDENCE_ARRAYS.includes(key)));
  need(isDeepStrictEqual(other(before), other(after)), 'READ_TOOL_MUTATION', 'A retrieval tool changed campaign authority or configuration evidence.');
  for (const key of EVIDENCE_ARRAYS) {
    const original = before[key] || [], current = after[key] || [];
    need(current.length >= original.length && isDeepStrictEqual(current.slice(0, original.length), original), 'READ_TOOL_MUTATION', 'A retrieval tool changed existing evidence.');
    delta[key] = clone(current.slice(original.length));
  }
  return delta;
}

// Use a value snapshot because combat reducers edit budgets in place. Only
// changes to the encounter, turn or action economy renew the default allowance.
const combatProgress = combat => combat
  ? JSON.stringify([combat.encounterId, combat.round, combat.index, combat.budgets])
  : null;

/** One direct DM conversation. The caller supplies campaign-specific tools and
 * reducers; this module owns durable replay, staged state and the single save.
 * It never parses the player's words into a fixed action or calls a narrator. */
export async function runOpenDM({
  service, campaignId, request, onDelta = () => {}, tools,
  buildContext, restoreContext, executeTool, prepare = () => {}, finalize = () => {}, beforeReply = () => {}, afterReply, readOnlyTools = [], reviewLevel = null, playerText,
  failureGuidance = () => '', situation, changedTopics, refreshScene, guardMutation = null, reviewResolution = null, pendingChoiceText = null,
  isRecoverableToolError = error => RECOVERABLE.has(error?.code),
  maxNewRounds, maxTotalRounds = 96, maxToolCalls = 512,
  signal = service?.abortSignal,
}) {
  const assertRunning = () => need(!signal?.aborted, 'TURN_CANCELLED', 'Response stopped. Your accepted save is unchanged; Retry continues the same request and its recorded operations.');
  assertRunning();
  need(isOpenDMRequest(request), 'CONVERSATION_VERSION', 'This request does not use the open DM conversation version.');
  need(service?.store && service.provider?.respond, 'CONNECTION_REQUIRED', 'Connect your eligible ChatGPT account to continue this campaign.');
  need(Array.isArray(tools) && tools.length > 0 && typeof buildContext === 'function' && typeof executeTool === 'function', 'CONVERSATION_CONFIGURATION', 'The campaign conversation tools are not configured.');
  const definitions = new Map();
  for (const tool of tools) {
    need(tool.type === 'function' && text(tool.name, 100) && !definitions.has(tool.name), 'CONVERSATION_CONFIGURATION', 'Conversation tool identities must be unique local functions.');
    definitions.set(tool.name, tool);
  }
  const readNames = new Set(readOnlyTools);
  for (const name of readNames) need(definitions.has(name), 'CONVERSATION_CONFIGURATION', 'An unavailable retrieval tool was configured.');
  const store = service.store, savedBase = sealSourceSnapshot(store.load(campaignId));
  const base = request.command.planRefresh ? projectImportedPlans(savedBase,request.command.planRefresh>=2,request.command.planRefresh===3) : savedBase;
  need(base.revision === request.expectedRevision, 'STALE_REVISION', 'The campaign changed before this request could finish.');
  service.validateImport?.(base);
  const receipts = new Map(store.receipts(campaignId, request.requestId).map(row => [row.operationId, row]));
  const receipt = (operationId, spec, producer) => {
    const result = store.receipt(campaignId, request.requestId, operationId, spec, producer);
    receipts.set(operationId, { operationId, spec: clone(spec), result: clone(result) }); return result;
  };
  if (!receipts.has('provider:open-dm:configuration')) need(text(service.model, 200), 'MODEL_REQUIRED', 'Choose an available ChatGPT model.');
  const configuration = receipt('provider:open-dm:configuration', { kind: 'open-dm-configuration', version: OPEN_DM_VERSION }, () => ({ model: service.model, reasoningEffort: service.reasoningEffort ?? null }));
  const evidence = { schemaVersion: 1, conversationVersion: OPEN_DM_VERSION, requestId: request.requestId,
    content: clone(base.content || { id: 'source-import', version: '1' }),
    authority: { input: request.input, command: clone(request.command) },
    operations: [], rolls: [], sources: [], outcomes: [], proposals: [],
    providerConfiguration: clone(configuration) };
  const ctx = { id: campaignId, request, base, state: copyState(base), content: service.contentFor(base), evidence,
    requestModel: configuration.model, reasoningEffort: configuration.reasoningEffort,
    conversationVersion: OPEN_DM_VERSION, openDM: true, intentEnabled: true,
    authorityInput: request.input, changed: false, performed: false, finished: false,
    replyDecision: null, actionErrors: [], ooc: isReference(request.input) };
  // Rehydrate pinned retrieval capabilities on every attempt. The capability
  // object stays in memory; only its plain provenance pin enters receipts.
  onDelta('', {requestId:request.requestId,phase:'reading',reset:true});
  await prepare(ctx);
  assertRunning();
  const toolSchemaHash = menuHash(tools,receipts.get('provider:open-dm:context')?.spec?.toolSchemaHash);
  const contextSpec = { kind: 'open-dm-context', version: OPEN_DM_VERSION, revision: base.revision, toolSchemaHash };
  let context = receipts.get('provider:open-dm:context')?.result;
  if (!context) {
    const built = await buildContext(ctx);
    need(built && text(built.instructions, 500000) && Array.isArray(built.input), 'CONVERSATION_CONTEXT', 'The campaign context is incomplete.');
    need(built.input.at(-1)?.role === 'user' && built.input.at(-1)?.content === request.input, 'CONVERSATION_CONTEXT', 'The original player message must be passed unchanged to the DM.');
    need(!built.input.some(row => row.role === 'system'), 'CONVERSATION_CONTEXT', 'This connection requires developer instructions rather than system messages.');
    context = receipt('provider:open-dm:context', contextSpec, () => clone(built));
  } else context = receipt('provider:open-dm:context', contextSpec, () => context);
  assertRunning();
  // Reconstruct pinned private instructions in memory, including on retry.
  // Evidence covers the actual provider context, while the receipt stays portable.
  if(restoreContext)context=restoreContext(ctx,context);
  ctx.legacyVisualReview=![2,3].includes(context.coverage?.visualVersion);
  ctx.preserveVisualAliases=context.coverage?.visualVersion!==3;
  evidence.context = { hash: hash(context), coverage: clone(context.coverage || {}), worldPin: clone(ctx.worldPin ?? null) };
  for (const source of [...(context.sources || []), ...(context.sourceReferences || [])]) evidence.sources.push(clone(source));
  const initialEvidence = clone(evidence);
  const readCache = new Map();
  const semanticOperations = new Map(), callIds = new Set();
  // Rebuild this only from earlier, verified failed calls in this request.
  // A review on its own is not evidence that an action failed to apply.
  const rejectedReviews = new Map(), rolledFailures = new Map();
  let input = clone(context.input), finalText = null, newRounds = 0, callCount = 0;
  const allowCombatProgress = maxNewRounds === undefined && !ctx.ooc;
  let lastProgress = combatProgress(ctx.state.combat);
  const stream = (value, meta = {}) => onDelta(value, { requestId: request.requestId, phase: 'responding', ...meta });
  const recoverableFinalFeedback = [];
  const mode = context.coverage?.turnMode;
  let expanded=false,awaitingArt=null,awaitingFinish=null;
  const sheetOnly = () => ctx.changed && ctx.evidence.operations.every(o=>['adopt-milestones','level-up'].includes(o.kind));
  const noEffects = () => !ctx.changed && !ctx.performed && !ctx.evidence.rolls.length;
  const fallback = () => ctx.changed
    ? 'The recorded changes are saved. I couldn’t verify the description of the result. Check the current sheet and pending decision.'
    : 'I couldn’t verify that outcome. No change was made to your campaign.';
  const phase = name => stream('', {reset:true,phase:name});
  try {
    // An optional local batch uses the same command validation, permission,
    // rollback and durable receipts as a calculator call. It consumes no
    // provider rounds and supplies facts, never synthetic assistant messages.
    const opening=context.coverage?.declaredCombat===1&&!mechanismHazardDue(ctx.state)?declaredCombatSteps(ctx):[];
    for (let round = opening.length?-1:0; round < maxTotalRounds; round++) {
      assertRunning();
      const local=round===-1,localResults=[];
      const operationId = `provider:open-dm:round:${round}`;
      let response = receipts.get(operationId)?.result;
      stream('', { reset: true });
      if(local){
        response={text:'',output:[],toolCalls:opening.map((command,i)=>({
          id:'declared-'+i,name:'resolve_action',namespace:'game',
          arguments:{operationId:'declared-'+i,commandJson:JSON.stringify(command),dc:null,
            basis:'Explicit player instruction checked against the current turn and preceding results.'}
        }))};
      }else if (!response) {
        // A single request may resolve many participants before control returns
        // to the player. Count fresh responses between advances. Replaying saved
        // rounds costs nothing and never raises the total round or tool limits.
        if (allowCombatProgress && ctx.changed) {
          const progress = combatProgress(ctx.state.combat);
          if (progress !== lastProgress) newRounds = 0;
          lastProgress = progress;
        }
        need(newRounds++ < (maxNewRounds ?? 24), 'TURN_TOOL_LIMIT', 'The DM reached this attempt’s processing limit. Your accepted save is unchanged; Retry continues the same request and its existing rolls.');
        const available = context.coverage?.combatMenu&&!expanded?combatMenu(tools):toolsForMode(tools,mode,readNames,request.input,context.coverage?.sceneBatch?expanded:round>0);
        let composing = false;
        // Preserve exact receipts on disk. Only evict old read outputs, leaving
        // the call and a refetch handle. Never trim the authoritative packet.
        const measure=()=>measureRequest({input,instructions:context.instructions,tools:available});
        let size=measure();
        if(ctx.modern&&size.bytes>480000){
          const reads=new Set(input.filter(x=>x.type==='function_call'&&readNames.has(x.name)).map(x=>x.call_id));
          const latest=input.findLast(x=>x.type==='function_call_output');
          input=input.map(x=>x!==latest&&x.type==='function_call_output'&&reads.has(x.call_id)&&x.output.length>1000?
            {...x,output:JSON.stringify({paged:true,callId:x.call_id,instruction:'Older read result is still receipted. Repeat the same read or use a narrower range if needed.'})}:x);
          size=measure();
        }
        const started=performance.now();
        need(size.bytes<=720000,'CONTEXT_TOOL_LIMIT','This request reached the local context limit. The original pending request and dice are preserved.');
        const received = await service.provider.respond({ model: configuration.model, reasoningEffort: configuration.reasoningEffort,
          input, instructions: context.instructions, tools:available, signal, recoverIncomplete:true,
          onDelta:chunk=>{if(!composing&&typeof chunk==='string'&&chunk.trim()){composing=true; phase('composing');}} });
        need(received && typeof received.text === 'string' && Array.isArray(received.output) && Array.isArray(received.toolCalls), 'INCOMPLETE_RESPONSE', 'The DM response did not complete. Your accepted save is unchanged.');
        response = receipt(operationId, { kind: 'open-dm-provider-round', round, ...configuration }, () => ({ id: received.id ?? null, metrics:roundMetrics(size,started,received), text: received.text, ...(received.refusal?{refusal:true}:{}), output: clone(received.output), toolCalls: clone(received.toolCalls) }));
        assertRunning();
      } else {
        // Recheck the durable specification rather than silently accepting a
        // response generated with another model or effort configuration.
        response = receipt(operationId, { kind: 'open-dm-provider-round', round, ...configuration }, () => response);
      }
      // Includes already-receipted refusals from older builds. A completed
      // refusal must not hold the next message hostage or execute side calls.
      const refusal = response.output.flatMap(item=>item.type==='message' && item.role==='assistant'?item.content||[]:[])
        .find(part=>part?.type==='refusal')?.refusal;
      if (response.refusal || typeof refusal==='string' || (!response.toolCalls.length && !response.text.trim())) {
        const reason = refusal || (response.refusal?response.text:'');
        if (noEffects() || ctx.finished) {
          const answer = text(reason,10000) ? reason : 'No answer was returned. You can continue from the current pause.';
          finalText = ctx.changed ? withSheetConfirmation(ctx,fallback(),sheetOnly()) :
            (ctx.trustVersion && checkTurnFacts(ctx,answer) ? fallback() : answer);
          recoverableFinalFeedback.push({round,reason:reason?'refusal':'empty_response'});
          break;
        }
        // Staged effects or dice need to be settled against the ORIGINAL
        // request. Continue only the bookkeeping, never repeat a refused act.
        input=[...input,...response.output,{role:'developer',content:'Respect the refusal. Only conclude already executed operations using finish_turn, leaving the same decision open. Do not repeat any action or roll.'}];
        recoverableFinalFeedback.push({round,reason:'settle_prior_operations'});
        continue;
      }
      // Validate every call identity before applying any operation. A bad
      // identity must never pin Retry to the same partially applied batch.
      const ids=new Set(callIds);
      const malformed=response.toolCalls.length>40 || response.toolCalls.some(call=>{
        if(call?.namespace!=='game'||!definitions.has(call.name)||!text(call.id,180)||ids.has(call.id))return true;
        ids.add(call.id);
        return false;
      });
      if(malformed && ![...receipts.keys()].some(k=>k.startsWith('tool:open-dm:'+round+':'))) {
        if(noEffects() && recoverableFinalFeedback.some(f=>f.reason==='invalid_batch')) {
          finalText='I couldn’t process that request. The scene is unchanged. You can try again or continue from here.';
          break;
        }
        recoverableFinalFeedback.push({round,reason:'invalid_batch'});
        input=[...input,{role:'developer',content:'A batch of unavailable, duplicate or invalid calls was rejected in full. No operation from that batch ran. Use available game tools with unique call IDs. Do not repeat earlier completed actions.'}];
        continue;
      }
      need(response.toolCalls.length <= 40 && (callCount += response.toolCalls.length) <= maxToolCalls, 'TURN_TOOL_LIMIT', 'The DM requested too many local operations. The original pending request and receipts are preserved.');
      if(response.toolCalls.length){
        let draft=null;
        const finishOnly=response.toolCalls.length===1&&response.toolCalls[0].name==='finish_turn'&&!response.text.trim();
        if(!finishOnly)awaitingFinish=null;
        // Keep a checked draft only across presentation work. A changed
        // action, any other research or a replacement reply supersedes it.
        const artOnly=response.toolCalls.every(c=>['search_visuals','show_visual','visual_unavailable'].includes(c.name));
        if(!artOnly||response.text.trim())awaitingArt=null;
        let presented=false,artFailure=false;
        phase(response.toolCalls.some(call=>call.name==='search_visuals')?'searching':
          response.toolCalls.every(call=>readNames.has(call.name))?'reading':'resolving');
        const track=context.coverage?.intelligence?.version===1 && !!refreshScene;
        const beforeScene=track?situation(ctx.state):null;
        input = [...input, ...response.output];
        let interrupted=false;
        for (const parent of response.toolCalls) {
          if(local&&(localResults.at(-1)?.result?.ok===false||mechanismHazardDue(ctx.state)||
            !exactCombatConsent(ctx,{kind:'mechanical-action',actorId:ctx.state.character.id,changes:opening[localResults.length]})))break;
          if(interrupted&&!readNames.has(parent.name)&&parent.name!=='finish_turn'){
            callIds.add(parent.id);
            input.push({type:'function_call_output',call_id:parent.id,output:JSON.stringify({
              ok:false,applied:false,instruction:'Initiative paused. This step did not run. Check the new state and stop at the player’s decision. Do not repeat earlier turns.'
            })});
            continue;
          }
          const sequence=context.coverage?.soloPlay&&parent.name==='npc_turn';
          const priorRound=ctx.state.combat?.round;
          // Older offline providers omit nullable fields. Absence can only
          // mean no DM nomination, never an inferred choice or award.
          if(context.coverage?.reviewMilestones&&['finish_turn','record_scene'].includes(parent.name)&&
            parent.arguments&&typeof parent.arguments==='object'&&!Object.hasOwn(parent.arguments,'milestone'))
            parent.arguments={...parent.arguments,milestone:null};
          if(parent.name==='more_tools')expanded=true;
          const orders=parent.name==='combat_orders'&&context.coverage?.orders;
          if(context.coverage?.orders&&parent.name==='finish_turn'&&parent.arguments&&typeof parent.arguments==='object'&&!Object.hasOwn(parent.arguments,'narration'))
            parent.arguments={...parent.arguments,narration:null};
          const batch=parent.name==='record_scene'&&context.coverage?.sceneBatch;
          const knownRolls=context.coverage?.resumeNarration>=2?ctx.evidence.rolls.length:0;
          const results=[],outcomeStart=ctx.evidence.outcomes.length;
          let steps=[parent],plan=parent.arguments;
          if(orders){
            callIds.add(parent.id);
            try{
              validateOpenToolArguments(parent.arguments,definitions.get(parent.name).parameters);
              need(!ctx.ooc&&ctx.state.combat&&!ctx.state.combat.pendingReaction&&!mechanismHazardDue(ctx.state),
                'INVALID_TOOL_ARGUMENTS','Resolve pending combat decisions first.');
              if(orders>=6)plan=decodePlan(parent.arguments);
              steps=orderSteps({...parent,arguments:plan},hash(parent.id));
            }catch(error){
              if(!isRecoverableToolError(error))throw error;
              input.push({type:'function_call_output',call_id:parent.id,output:JSON.stringify({ok:false,applied:false,...safeError(error)})});
              continue;
            }
            need((callCount+=steps.length-1)<=maxToolCalls,'TURN_TOOL_LIMIT','The DM reached the local operation limit.');
          }
          const planned=orders>=5;
          ctx.guardShield=planned?parent.arguments.guardShield:null;
          if(planned){
            const offset=parent.arguments.endTurn?1:0;
            plan.orders.forEach((order,i)=>{steps[i+offset].plan=order;});
          }
          let skipped=0,pause=null;
          const completedActors=new Set();
          if(batch){
            callIds.add(parent.id);
            try{
              validateOpenToolArguments(parent.arguments,definitions.get(parent.name).parameters);
              need(!ctx.ooc&&!ctx.state.combat&&!ctx.state.world?.journey&&response.toolCalls.length===1,
                'INVALID_TOOL_ARGUMENTS','Use record_scene alone for an ordinary scene, outside combat and active journeys.');
              if(context.coverage.dialogueSpeaker)
                need(simpleSpeech(parent.arguments,context.coverage.dialogueSpeaker,ctx.state.character.id),
                  'INVALID_TOOL_ARGUMENTS','This scene shortcut accepts only the addressed companion speaking to the player. For other events use the individual tools.');
              steps=sceneSteps(parent,hash(parent.id));
            }catch(error){
              if(!isRecoverableToolError(error))throw error;
              input.push({type:'function_call_output',call_id:parent.id,output:JSON.stringify({ok:false,applied:false,...safeError(error)})});
              continue;
            }
            need((callCount+=steps.length-1)<=maxToolCalls,'TURN_TOOL_LIMIT','The DM reached the local operation limit.');
          }
          for(const call of steps){
            assertRunning();
            if(call.plan){
              // A choice that already ended this actor's turn makes the
              // remaining alternatives for the same actor ineligible. Check
              // that we never resume them on a different initiative pass.
              if(orders>=7&&completedActors.has(call.plan.actorId)&&call.plan.when!=='ready'){
                skipped++;continue;
              }
              const choice=selectOrder(ctx.state,call.arguments,call.plan);
              if(choice.skip){skipped++;continue;}
              if(choice.pause){pause=choice.pause;interrupted=true;break;}
              call.arguments=choice.args;
            }
            need(call.namespace === 'game' && definitions.has(call.name) && text(call.id, 180) && !callIds.has(call.id), 'UNSUPPORTED_TOOL', 'The DM returned an unavailable or duplicate local tool call.');
            callIds.add(call.id);
            const definition = definitions.get(call.name), args = call.arguments;
            const beforeState = copyState(ctx.state), beforeEvidence = clone(ctx.evidence), beforeFlags = Object.fromEntries(FLAGS.map(key => [key, clone(ctx[key])])), beforeErrors = clone(ctx.actionErrors);
            const toolReceiptId = `tool:open-dm:${round}:${hash(call.id)}`, spec = { name: call.name, callId: call.id, arguments: clone(args) };
            const recorded = receipts.get(toolReceiptId)?.result;
            const semanticId = typeof args?.operationId === 'string' ? args.operationId : null;
            const semanticKey = semanticId ? hash({ name: call.name, arguments: args }) : null;
            const attempt = { tool: call.name, replay: !!recorded, failureCode: recorded?.result?.code, rejected: rejectedReviews.get(semanticId) };
            ctx.reviewAttempt = attempt;
            let result, saved;
            try {
              validateOpenToolArguments(args, definition.parameters);
              if(ctx.modern&&ctx.ooc&&!readNames.has(call.name)&&call.name!=='finish_turn')fail('ACTION_AUTHORITY_REQUIRED','This reference question cannot change the scene or roll dice. Answer it without a played event.');
              if (!readNames.has(call.name)) guardMutation?.(ctx,call.name);
              if (semanticId && rolledFailures.has(semanticId)) {
                need(rolledFailures.get(semanticId) === semanticKey, 'OPERATION_COLLISION',
                  'This step has fixed dice. Keep its exact original choices and result. Do not change or repeat the roll.');
              }
              const prior = semanticId && semanticOperations.get(semanticId);
              if(!prior&&!ctx.changed&&call.name==='roll_dice'&&recoverableFinalFeedback.some(f=>f.reason==='roll_outcome_required'))
                fail('INVALID_ACTION','First record the attempted action and its existing roll. No fresh die is authorized to replace it.');
              if (prior) {
                need(prior.key === semanticKey, 'OPERATION_COLLISION', 'An already completed operation cannot be changed or repeated under the same identity.');
                result = clone(prior.result);
                saved = { result, duplicateOf: semanticId };
              } else if (readNames.has(call.name) && recorded) {
                need(recorded.readOnly === true && (recorded.readEvidence || recorded.failed === true), 'REPLAY_MISMATCH', 'The saved retrieval result has the wrong operation type.');
                result = clone(recorded.result);
                for (const key of EVIDENCE_ARRAYS) ctx.evidence[key].push(...clone(recorded.readEvidence?.[key] || []));
                saved = clone(recorded);
              } else {
                // Only immutable, pinned reads can share a result across staged changes.
                const cacheKey=['world_read','world_search','world_list','project_guidance_read','campaign_source_read','campaign_source_search'].includes(call.name) && hash([call.name,args]);
                const hit=cacheKey&&readCache.get(cacheKey);
                if(hit) result=clone(hit);
                else {
                  result = await timeTool(ctx,call.name,()=>executeTool(ctx, call.name, args),request);
                  if(cacheKey && result?.ok!==false && readCache.size<32) readCache.set(cacheKey,clone(result));
                }
                need(result !== undefined, 'INCOMPLETE_TOOL', 'The local operation returned no result.');
                if (readNames.has(call.name)) {
                  need(sameState(ctx.state, beforeState) && FLAGS.every(key => isDeepStrictEqual(ctx[key], beforeFlags[key])), 'READ_TOOL_MUTATION', 'A retrieval operation attempted to change the campaign.');
                  saved = { result: clone(result), readOnly: true, readEvidence: readEvidenceDelta(beforeEvidence, ctx.evidence) };
                } else {
                  if (call.name !== 'finish_turn' && !sameState(ctx.state, beforeState)) {
                    ctx.finished = false; ctx.replyDecision = null;
                  }
                  saved = { result: clone(result), readOnly: false };
                }
                if (result?.ok !== false && semanticId) semanticOperations.set(semanticId, { key: semanticKey, result: clone(result) });
              }
              if (result?.ok !== false && semanticId) ctx.actionErrors = ctx.actionErrors.filter(error => error.operationId !== semanticId);
            } catch (error) {
              ctx.state = beforeState; ctx.evidence = beforeEvidence; Object.assign(ctx, beforeFlags); ctx.actionErrors = beforeErrors;
              if (!isRecoverableToolError(error)) throw error;
              result = { ok: false, ...safeError(error) };
              saved = { result, readOnly: readNames.has(call.name), failed: true };
              if (!readNames.has(call.name)) ctx.actionErrors.push({ tool: call.name, operationId: semanticId, ...safeError(error) });
            }
            if (call.name==='preview_level_up' && !saved.failed) {
              ctx.levelPreview=true;
              ctx.levelTraining=trainingSummary(result);
            }
            delete ctx.reviewAttempt;
            if (!readNames.has(call.name)) saved.checkpoint = {
              state: stateDigest(ctx.state), evidence: hash(ctx.evidence),
              flags: Object.fromEntries(FLAGS.map(key => [key, clone(ctx[key])])), actionErrors: clone(ctx.actionErrors),
            };
            const durable = receipt(toolReceiptId, spec, () => clone(saved));
            need(isDeepStrictEqual(saved, durable), 'REPLAY_MISMATCH', 'A replayed campaign operation changed. Preserve the pending request and its original evidence.');
            if (semanticId && saved.failed && attempt.drewDice) rolledFailures.set(semanticId, semanticKey);
            if (semanticId && saved.failed && attempt.review) {
              rejectedReviews.set(semanticId, attempt.review);
            }
            assertRunning();
            const output=ctx.modern&&result?.ok===false?{...result,applied:false,instruction:[
              'This failed. Do not imply that the action occurred. Address the exact missing prerequisite, ask for clarification or explain the real limitation. Preserve prior successes and dice.',
              'Keep a distinct ID per actor and step. Correct only an unapplied error. Do not retry a refusal, change a roll or repeat a completed action.',
              failureGuidance(ctx,call,result)
            ].filter(Boolean).join(' ')}:result;
            const publicRolls=ctx.modern&&ctx.evidence.rolls.slice(beforeEvidence.rolls.length).filter(r=>r.visibility==='public'&&!r.purpose?.startsWith('scheme-'));
            const delivered=publicRolls?.length&&output?.ok!==false&&!Array.isArray(output)&&typeof output==='object'?{...output,publicRolls}:output;
            if(sequence&&(stopSequence(ctx.state,delivered,priorRound,parent.arguments?.targetId)||mechanismHazardDue(ctx.state)))interrupted=true;
            if(awaitingArt){
              if(delivered?.ok===false)artFailure=true;
              if(delivered?.ok&&(delivered.attached||delivered.notice))presented=true;
            }
            if(orders){
              results.push(delivered);
              if(call.plan&&delivered?.nextActorId!==call.plan.actorId)completedActors.add(call.plan.actorId);
              const c=ctx.state.combat;
              if(!c||(planned?planStopped(ctx.state,delivered):stopSequence(ctx.state,delivered,c.round,call.arguments.targetId))||mechanismHazardDue(ctx.state)){
                interrupted=true;break;
              }
            }else if(batch){
              results.push(delivered);
              if(sceneInterrupted(delivered)||ctx.state.combat||ctx.state.world?.journey)break;
              if(call.name==='search_visuals'){
                const attachment=sceneIllustration(call,delivered);
                if(attachment){
                  need(++callCount<=maxToolCalls,'TURN_TOOL_LIMIT','The DM reached the local operation limit.');
                  steps.push(attachment);
                }
              }
            }else{
              const needsFinish=context.coverage?.resumeNarration>=2&&call.name==='record_fiction'&&
                delivered?.ok!==false&&ctx.changed&&!ctx.finished;
              const message=needsFinish?{...delivered,completion:'This new change requires finish_turn with the actual next choice before you narrate. If another grounded observation is needed, record_scene includes completion.'}:delivered;
              if(local)localResults.push({command:opening[localResults.length],result:message});
              else input.push({type:'function_call_output',call_id:call.id,output:JSON.stringify(message)});
              if(awaitingFinish&&delivered?.ok&&ctx.finished&&!ctx.actionErrors.length)draft=awaitingFinish;
              if(context.coverage?.orders&&response.toolCalls.length===1&&call.name==='finish_turn'&&ctx.finished&&delivered?.ok&&
                !ctx.actionErrors.length&&text(args.narration,16000))draft=args.narration;
            }
          }
          if(orders)input.push({type:'function_call_output',call_id:parent.id,output:JSON.stringify({
            results,unapplied:steps.length-results.length,...(planned?{skipped,pause,field:battlefield(ctx.state),aftermath:aftermath(ctx),secondary:ctx.evidence.outcomes.slice(outcomeStart).filter(x=>['shield','tail-guard','spirit-guardians','hold-person-save'].includes(x.action)),decision:ctx.state.combat?.pendingReaction||null,budget:ctx.state.combat?.budgets[ctx.state.combat?.order[ctx.state.combat?.index]?.id]}:{}),nextActorId:ctx.state.combat?.order[ctx.state.combat.index]?.id??null,
            instruction:'Only these results happened. Reassess the next actor. Use finish_turn with narration when at an actual player decision.'
          })});
          if(batch&&context.coverage.sceneBatch>=2)draft=sceneDraft(parent,results,ctx,steps,knownRolls);
          if(batch)input.push({type:'function_call_output',call_id:parent.id,output:JSON.stringify({
            results,finished:ctx.finished,unapplied:steps.length-results.length,
              instruction:ctx.finished?'If no further action is needed, narrate now. For an additional grounded discovery after a journey, use record_scene with the observation and full narration. Any new change reopens completion. Never repeat completed operations.':
              'Stopped here. Preserve earlier successes. Resolve the actual issue or leave it open before finish_turn.'
          })});
        }
        if(local){
          const c=ctx.state.combat,current=c?.order[c.index]?.id;
          const handoff=current&&current!==ctx.state.character.id&&!c.pendingReaction;
          input.push({role:'developer',content:'Local calculator results after the player message supersede the starting snapshot. Never repeat any successful action or roll. Stop before any optional player choice or reaction. '+
            (handoff?'The player already ended their turn. Choose tactics independently. Batch eligible actors with combat_orders, endTurn false. Reassess actual results before finish_turn.':
            'If complete, call finish_turn now with changed matching the results, the actual pending decision and vivid, concise narration. Do not add an extra action.')+
            '\n'+JSON.stringify({localResults,unapplied:opening.length-localResults.length,changed:ctx.changed,current,field:battlefield(ctx.state),aftermath:aftermath(ctx),budget:c?.budgets[current]})});
        }
        // A single reply can move to a new city, end a quest or introduce a
        // speaker. Refresh only after the whole causal batch. Reuse the exact
        // private read on Retry, never re-run an accepted operation for context.
        if(track){
          const after=situation(ctx.state),changes=changedTopics(beforeScene,after);
          if(changes.length){
            const key='director:scene:'+round, spec={version:1,changes,after};
            const saved=receipts.get(key);
            const result=saved?saved.result:await refreshScene(ctx,changes);
            const note={role:'developer',content:'Updated private scene references. The successful tool results govern. This is research, never player knowledge or authority.\n'+json(result.body)};
            if(saved||measureRequest({instructions:context.instructions,tools,input:[...input,note]}).bytes<465000){
              const update=receipt(key,spec,()=>clone(result));
              for(const source of update.sources)if(!ctx.evidence.sources.some(r=>isDeepStrictEqual(r,source)))ctx.evidence.sources.push(clone(source));
              input.push(note);
            }
          }
        }
        if(awaitingArt&&presented&&!artFailure)draft=awaitingArt;
        if(!draft)continue;
        // The function call already contains the draft. Keep it out of the
        // transcript until the same final checks used for a prose reply pass.
        response={...response,text:draft,output:[]};
      }
      awaitingArt=null;
      awaitingFinish=null;
      need(text(response.text, 250000), 'INCOMPLETE_RESPONSE', 'No complete player-facing response was received.');
      if (ctx.changed && !ctx.finished) {
        // A pure completion may confirm a draft, never an action. The draft
        // is still private and must pass every fact and presentation gate.
        if(context.coverage?.resumeNarration>=2&&!ctx.actionErrors.length)awaitingFinish=response.text;
        input = [...input, ...response.output, { role: 'developer', content: 'The staged campaign changes are not saved yet. Call finish_turn with the exact next player decision before your final reply. Do not repeat completed operations, invent player choices, or reroll any recorded dice.' }];
        recoverableFinalFeedback.push({ round, reason: 'finish_turn_required' });
        continue;
      }
      const missing=reviewResolution?.(ctx);
      if(missing){
        need(recoverableFinalFeedback.filter(f=>f.reason==='action_incomplete').length<2,
          'ACTION_INCOMPLETE',missing+' This request is preserved for Retry.');
        input=[...input,...response.output,{role:'developer',content:missing+' Do not repeat any completed operation or reroll existing dice.'}];
        recoverableFinalFeedback.push({round,reason:'action_incomplete'});
        continue;
      }
      const hasGain = ctx.trustVersion && ctx.evidence.outcomes.some(o=>o.kind==='level-up');
      const levelReview = hasGain && sheetOnly() ? null : (reviewLevel?.(ctx,response.text) ??
        (ctx.trustVersion && unverifiedGain(ctx,response.text,service.characterCatalog) ? {
          correction:'The saved sheet has no such level or spell change. Use apply_level_up only for an actual earned milestone with the player’s confirmed choices. Otherwise state the actual current sheet and ask only for missing selections.',
          fallback:'Your sheet remains at level '+ctx.state.character.level+'. No new spell or level was saved.'
        } : null));
      if (levelReview && recoverableFinalFeedback.filter(f=>f.reason==='level_review').length<2) {
        input = [...input,...response.output,{role:'developer',content:levelReview.correction}];
        recoverableFinalFeedback.push({round,reason:'level_review'});
        continue;
      }
      let draftText = hasGain
        ? withSheetConfirmation(ctx,levelReview?.fallback??response.text,sheetOnly())
        : levelReview?.fallback ?? response.text;
      draftText=verifiedCombatText(ctx,draftText);
      const conflict = ctx.trustVersion && checkTurnFacts(ctx,draftText);
      if(conflict) {
        if(!recoverableFinalFeedback.some(f=>f.reason==='turn_evidence')) {
          input = [...input,...response.output,{role:'developer',content:conflict+' The player has not seen your draft. Return a complete replacement answer to the original request. Correct the mismatch and retain all other verified parts, including the pending decision. Previously applied actions and rolls are final. Never repeat an attempt or a spend.'}];
          recoverableFinalFeedback.push({round,reason:'turn_evidence'});
          continue;
        }
        const prompt=!ctx.changed&&pendingChoiceText?.(ctx);
        draftText=prompt&&!checkTurnFacts(ctx,prompt)?prompt:hasGain?withSheetConfirmation(ctx,fallback(),sheetOnly()):fallback();
      }
      // Drafts already followed by another round must replay the historical
      // coverage gate. Only a new final draft may request narrative review.
      const historical=!context.coverage?.intelligence&&receipts.has(`provider:open-dm:round:${round+1}`);
      const attempts=historical?-1:
        recoverableFinalFeedback.filter(f=>f.reason==='VISUAL_REVIEW_REQUIRED').length;
      try { await beforeReply(ctx,historical?'':draftText,attempts); }
      catch (error) {
        if (!isRecoverableToolError(error)) throw error;
        const feedback = safeError(error);
        if(context.coverage?.resumeNarration&&feedback.code==='VISUAL_REVIEW_REQUIRED')awaitingArt=draftText;
        const next=awaitingArt?'Complete the missing illustrations with the visual tools. The game will recheck your existing narration automatically.':'Use the available visual tools, then return the final narration.';
        input = [...input, ...response.output, { role: 'developer', content: `The reply needs a presentation correction before saving: ${JSON.stringify(feedback)}. ${next} Do not repeat played operations, choose player actions or reroll dice.` }];
        recoverableFinalFeedback.push({ round, reason: feedback.code });
        continue;
      }
      // A rejected time or movement proposal may leave a valid, completed
      // check without a recorded consequence. Ask for that outcome on the
      // original request before accepting a question or returning a draft.
      if(!ctx.ooc&&!ctx.changed&&!ctx.performed&&!isDeepStrictEqual(ctx.evidence.rolls,initialEvidence.rolls)&&
          recoverableFinalFeedback.filter(f=>f.reason==='roll_outcome_required').length<2){
        input=[...input,...response.output,{role:'developer',content:'A completed check still needs its outcome. Keep the existing die, DC, target and stakes. Use record_fiction to record the attempt and only what the already authorized action establishes from the current position. A denied movement or time proposal did not happen. Do not move, spend, reroll or invent success. Leave any further choices open. Then finish_turn with the actual result, changed flag and next decision.'}];
        recoverableFinalFeedback.push({round,reason:'roll_outcome_required'});
        continue;
      }
      finalText = draftText+(ctx.levelTraining&&ctx.state.character.level===base.character.level?ctx.levelTraining:'');
      break;
    }
    need(finalText !== null, 'TURN_TOOL_LIMIT', 'The DM reached the maximum operation history for one request. Your last accepted campaign remains unchanged.');
    need(!ctx.ooc || !ctx.changed, 'OOC_MUTATION', 'An out-of-character exchange cannot advance the campaign.');
    need(ctx.changed || sameState(ctx.state, base), 'UNRECORDED_MUTATION', 'A local operation changed campaign state without recording an accepted event.');
    if (!ctx.changed) need(isDeepStrictEqual(ctx.evidence.rolls, initialEvidence.rolls) || ctx.performed, 'UNRECORDED_ROLL', 'A completed roll must retain its actual adjudication evidence.');
    assertRunning();
    await finalize(ctx);
    if(playerText)finalText=playerText(ctx,finalText);
    const announcement=afterReply?.(ctx);
    if(announcement)finalText+='\n\n'+announcement;
    assertRunning();
    need(!ctx.ooc || !ctx.changed, 'OOC_MUTATION', 'An out-of-character exchange cannot advance the campaign.');
    ctx.state.revision = base.revision + (ctx.changed ? 1 : 0);
    if (!ctx.changed) need(sameState(ctx.state, base), 'UNRECORDED_MUTATION', 'A reference reply cannot change the accepted campaign state.');
    service.validateImport?.(ctx.state);
    ctx.evidence.providerRounds = [...receipts.keys()].filter(id => id.startsWith('provider:open-dm:round:')).length;
    ctx.evidence.completionFeedback = recoverableFinalFeedback;
    ctx.evidence.playerReplies = store.receipts(campaignId, request.requestId).filter(row => row.operationId.startsWith('player-input-chat:')).map(row => clone(row.result));
    const nextDecision = ctx.replyDecision ?? (ctx.changed ? ctx.state.pendingDecision : null);
    ctx.evidence.nextDecision = nextDecision;
    // Recoverable tool failures are private correction history. The accepted
    // reply's status describes the result the player actually received.
    const kind = ctx.ooc ? 'reference' : ctx.changed || ctx.performed ? 'resolved' : nextDecision ? 'awaiting-choice' : 'unchanged';
    ctx.evidence.turnStatus = { kind, changed: ctx.changed === true,
      conversationVersion: OPEN_DM_VERSION, decision: nextDecision };
    assertRunning();
    phase('saving');
    const saved = store.commit(campaignId, { requestId: request.requestId, expectedRevision: base.revision,
      state: ctx.changed ? ctx.state : savedBase, evidence: ctx.evidence, assistant: finalText, changed: ctx.changed });
    need(saved?.saved === true, 'SAVE_UNVERIFIED', 'The campaign save has not been independently verified. Retry the same request; do not repeat the action.');
    stream(finalText, { reset: true, phase: 'saved' });
    return saved;
  } catch (error) {
    stream('', { reset: true, phase: 'interrupted' });
    throw error;
  }
}
