import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { measureRequest, roundMetrics } from './turn-diagnostics.mjs';
import { json } from './store.mjs';

export const OPEN_DM_VERSION = 1;
const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(json(value)).digest('hex');
const fail = (code, message, details) => { throw Object.assign(new Error(message), { code, ...(details ? { details } : {}) }); };
const need = (condition, code, message) => { if (!condition) fail(code, message); };
const text = (value, max = 20000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const EVIDENCE_ARRAYS = ['operations', 'rolls', 'sources', 'outcomes', 'proposals'];
const FLAGS = ['changed', 'performed', 'finished', 'replyDecision'];
const RECOVERABLE = new Set([
  'INVALID_ACTION', 'UNSUPPORTED_ACTION', 'ACTION_AUTHORITY_REQUIRED',
  'ADJUDICATION_INVALID', 'INVALID_ADJUDICATION', 'AUTHORITY_REQUIRED',
  'RULE_SOURCE_REQUIRED', 'SOURCE_REFERENCE_REQUIRED', 'SOURCE_NOT_FOUND',
  'SOURCE_REQUIRED', 'DICE_EVIDENCE_REQUIRED', 'STALE_RESOURCE', 'STALE_STATE', 'ROLL_IDENTITY_CHANGED',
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

/** One direct DM conversation. The caller supplies campaign-specific tools and
 * reducers; this module owns durable replay, staged state and the single save.
 * It never parses the player's words into a fixed action or calls a narrator. */
export async function runOpenDM({
  service, campaignId, request, onDelta = () => {}, tools,
  buildContext, executeTool, prepare = () => {}, finalize = () => {}, beforeReply = () => {}, readOnlyTools = [], reviewLevel = null,
  failureGuidance = () => '', situation, changedTopics, refreshScene,
  isRecoverableToolError = error => RECOVERABLE.has(error?.code),
  maxNewRounds = 24, maxTotalRounds = 96, maxToolCalls = 512,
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
  const store = service.store, base = store.load(campaignId);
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
    replyDecision: null, actionErrors: [], ooc: /^\s*(?:ooc\b|out of character\b|reference:)/i.test(request.input) };
  // Rehydrate pinned retrieval capabilities on every attempt. The capability
  // object stays in memory; only its plain provenance pin enters receipts.
  await prepare(ctx);
  assertRunning();
  const toolSchemaHash = hash(tools);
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
  const stream = (value, meta = {}) => onDelta(value, { requestId: request.requestId, phase: 'responding', ...meta });
  const recoverableFinalFeedback = [];
  try {
    for (let round = 0; round < maxTotalRounds; round++) {
      assertRunning();
      const operationId = `provider:open-dm:round:${round}`;
      let response = receipts.get(operationId)?.result;
      stream('', { reset: true });
      if (!response) {
        need(newRounds++ < maxNewRounds, 'TURN_TOOL_LIMIT', 'The DM reached this attempt’s processing limit. Your accepted save is unchanged; Retry continues the same request and its existing rolls.');
        let draft = '';
        // Preserve exact receipts on disk. Only evict old read outputs, leaving
        // the call and a refetch handle. Never trim the authoritative packet.
        const measure=()=>measureRequest({input,instructions:context.instructions,tools});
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
          input, instructions: context.instructions, tools, signal, onDelta: chunk => { if (typeof chunk === 'string') { draft += chunk; if(!ctx.modern||ctx.finished||ctx.ooc)stream(chunk); } } });
        need(received && typeof received.text === 'string' && Array.isArray(received.output) && Array.isArray(received.toolCalls), 'INCOMPLETE_RESPONSE', 'The DM response did not complete. Your accepted save is unchanged.');
        response = receipt(operationId, { kind: 'open-dm-provider-round', round, ...configuration }, () => ({ id: received.id ?? null, metrics:roundMetrics(size,started,received), text: received.text, output: clone(received.output), toolCalls: clone(received.toolCalls) }));
        assertRunning();
        if ((response.text !== draft || ctx.modern&&!ctx.finished&&!ctx.ooc) && !response.toolCalls.length) stream(response.text, { reset: true });
      } else {
        // Recheck the durable specification rather than silently accepting a
        // response generated with another model or effort configuration.
        response = receipt(operationId, { kind: 'open-dm-provider-round', round, ...configuration }, () => response);
        if(!response.toolCalls.length)stream(response.text || '', { reset: true });
      }
      need(response.toolCalls.length <= 40 && (callCount += response.toolCalls.length) <= maxToolCalls, 'TURN_TOOL_LIMIT', 'The DM requested too many local operations. The original pending request and receipts are preserved.');
      if (!response.toolCalls.length) {
        need(text(response.text, 250000), 'INCOMPLETE_RESPONSE', 'No complete player-facing response was received.');
        if (ctx.changed && !ctx.finished) {
          input = [...input, ...response.output, { role: 'developer', content: 'The staged campaign changes are not saved yet. Call finish_turn with the exact next player decision before your final reply. Do not repeat completed operations, invent player choices, or reroll any recorded dice.' }];
          recoverableFinalFeedback.push({ round, reason: 'finish_turn_required' });
          continue;
        }
        const levelReview = reviewLevel?.(ctx,response.text);
        if (levelReview && recoverableFinalFeedback.filter(f=>f.reason==='level_review').length<2) {
          input = [...input,...response.output,{role:'developer',content:levelReview.correction}];
          recoverableFinalFeedback.push({round,reason:'level_review'});
          continue;
        }
        const draftText = levelReview?.fallback ?? response.text;
        // Drafts already followed by another round must replay the historical
        // coverage gate. Only a new final draft may request narrative review.
        const historical=!context.coverage?.intelligence&&receipts.has(`provider:open-dm:round:${round+1}`);
        const attempts=historical?-1:
          recoverableFinalFeedback.filter(f=>f.reason==='VISUAL_REVIEW_REQUIRED').length;
        try { await beforeReply(ctx,historical?'':draftText,attempts); }
        catch (error) {
          if (!isRecoverableToolError(error)) throw error;
          const feedback = safeError(error);
          input = [...input, ...response.output, { role: 'developer', content: `The reply needs a presentation correction before saving: ${JSON.stringify(feedback)}. Use the available visual tools, then return the final narration. Do not repeat played operations, choose player actions or reroll dice.` }];
          recoverableFinalFeedback.push({ round, reason: feedback.code });
          continue;
        }
        finalText = draftText;
        break;
      }
      const track=context.coverage?.intelligence?.version===1 && !!refreshScene;
      const beforeScene=track?situation(ctx.state):null;
      input = [...input, ...response.output];
      for (const call of response.toolCalls) {
        assertRunning();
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
          if (semanticId && rolledFailures.has(semanticId)) {
            need(rolledFailures.get(semanticId) === semanticKey, 'OPERATION_COLLISION',
              'This step has fixed dice. Keep its exact original choices and result. Do not change or repeat the roll.');
          }
          const prior = semanticId && semanticOperations.get(semanticId);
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
              result = await executeTool(ctx, call.name, args);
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
        input.push({ type: 'function_call_output', call_id: call.id, output: JSON.stringify(delivered) });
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
    }
    need(finalText !== null, 'TURN_TOOL_LIMIT', 'The DM reached the maximum operation history for one request. Your last accepted campaign remains unchanged.');
    need(!ctx.ooc || !ctx.changed, 'OOC_MUTATION', 'An out-of-character exchange cannot advance the campaign.');
    need(ctx.changed || sameState(ctx.state, base), 'UNRECORDED_MUTATION', 'A local operation changed campaign state without recording an accepted event.');
    if (!ctx.changed) need(isDeepStrictEqual(ctx.evidence.rolls, initialEvidence.rolls) || ctx.performed, 'UNRECORDED_ROLL', 'A completed roll must retain its actual adjudication evidence.');
    assertRunning();
    await finalize(ctx);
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
    const saved = store.commit(campaignId, { requestId: request.requestId, expectedRevision: base.revision,
      state: ctx.changed ? ctx.state : base, evidence: ctx.evidence, assistant: finalText, changed: ctx.changed });
    need(saved?.saved === true, 'SAVE_UNVERIFIED', 'The campaign save has not been independently verified. Retry the same request; do not repeat the action.');
    stream(finalText, { reset: true, phase: 'saved' });
    return saved;
  } catch (error) {
    stream('', { reset: true, phase: 'interrupted' });
    throw error;
  }
}
