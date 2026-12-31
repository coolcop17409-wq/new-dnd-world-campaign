import {moutherTerrain} from './mouther-turn.mjs';
import {prepareHide,resolveHide,dismount,checkHideSequence} from './combat-hide.mjs';
import {rage,clearRage} from './rage.mjs';
import {spider} from './routine-combat.mjs';
import {introduce,castIdentity} from './companions.mjs';
import {dispatchConflict} from './delivery-times.mjs';
import {beginJourney,continueJourney,JOURNEY_GUIDE} from './journey.mjs';
import {currentStop,validateJourneyOutcome} from './journey-evidence.mjs';
import {accountOutdoorWait,tiredRoll} from './travel-exposure.mjs';
import {planTravel,sameDayReturn} from './travel-days.mjs';
import {resolveMarketPurchase,quoteVersion} from './market-purchase.mjs';
import {marketEvent,marketQuote,resolveLocalMarket} from './local-markets.mjs';
import {spellRules,checkSpellBudget,checkSpellSource,checkSpellCost,checkSpellEffects} from './spell-integrity.mjs';
import {aware,canHear,canSpeak} from './knowledge-boundaries.mjs';
import {applyOpening,recordReturn,arriveOpening,discloseThread} from './opening-play.mjs';
import {actorIsPresent as present,moveTravelers,travelRoute,sceneLocationId as currentLocation} from './local-interaction.mjs';
import { replayingLegacy, assertDomainDecision, assertClockAdvance, observeDomainEvent } from './domain-activity.mjs';
import {legacyCombatReplay,incapacitated,requireBudget,consumeBudget,recoverFromZero,turnExpiry} from './combat-integrity.mjs';
import { copperPurse, purseCopper as money } from './purse.mjs';
import {closeHelperShutter} from './mechanism.mjs';
import {rollTotal,resourceDelta} from './mechanics-v5.mjs';
import {validatePropertyOffer,offeredTitles,missingTitle} from './estate-title.mjs';
import {LIVING_GUIDE,resolveLiving,questOwner,isLivingEvent} from './living-world.mjs';
import {rememberClosure,deferNews,protectedScene} from './closure-news.mjs';
import {companionDialogue,discloseDevelopment,checkOffer,deferStory} from './story-initiative.mjs';
import {sourceDomainsDue} from './source-domain-tools.mjs';
import {storageIndex,clearStorage,limitOf} from "./storage.mjs";
import { createHash, randomInt } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {activeResource} from './homebrew-rules.mjs';

const copy = value => structuredClone(value);
const text = (value, max = 4000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const fail = (message, code = 'INVALID_ADJUDICATION') => { throw Object.assign(new Error(message), { code }); };
const need = (value, message, code) => { if (!value) fail(message, code); };
const safeId = value => text(value, 160) && /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(value);
const list = value => Array.isArray(value) ? value : [];
const actors = state => [state.character, ...list(state.party), ...list(state.world.actors)];
const actorById = (state, id) => actors(state).find(actor => actor.id === id);
const clockValue = clock => clock.day * 1440 + clock.minute;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const keys = (value, allowed, required = []) => {
  need(value && typeof value === 'object' && !Array.isArray(value), 'Expected a typed record.');
  need(Object.keys(value).every(key => allowed.includes(key)), 'Unknown record field. Arbitrary state patches are not supported.');
  need(required.every(key => own(value, key)), `Missing required fields: ${required.filter(key => !own(value, key)).join(', ')}.`);
};
const jsonData = value => {
  need(text(value, 50000), 'A bounded JSON record is required.');
  let parsed;
  try { parsed = JSON.parse(value); } catch { fail('The record is not valid JSON.'); }
  const inspect = (node, depth = 0) => {
    need(depth <= 16, 'The record is too deeply nested.');
    if (node && typeof node === 'object') for (const [key, child] of Object.entries(node)) {
      need(!['__proto__', 'prototype', 'constructor'].includes(key), 'Unsafe record field.');
      inspect(child, depth + 1);
    }
  };
  inspect(parsed);
  return parsed;
};
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const field = (type, description, extra = {}) => ({ type, description, ...extra });
const sourceField = field('array', 'Exact verified source IDs/paths returned by retrieval, or intrinsic actor:<actorId>:spell|feature|resource:<id>. New local fiction may use an empty list, explicitly labeled localFiction.', { items: { type: 'string' }, maxItems: 12 });

export const DM_ADJUDICATION_GUIDE = `Open-ended local adjudication records what actually happens; it is not a menu of allowable player actions. Use the player's original wording and resolve reasonable creative approaches with the selected 2014 rules. Do not invent old campaign history, player speech/choices/spending, die faces, knowledge, or source facts. A candidate preparation is not a played event. New ordinary people, places and objects may be established as local fiction where canon is silent; preserve that provenance. Read relevant world/rule/history sources when material, rather than requiring an authored route or encounter for every action.
${LIVING_GUIDE}
record_fiction eventJson kinds:
Both local and imported saves support local news {kind,id,sourceEventId,speakerId,statement,channel:'witness'|'dispatch'|'public-notice',locationId,arcQuestId?}. Only cite a genuine known quest for a report about that arc. Use dispatch and its review for transit. Use briefing {kind,id:newsId,speakerId} only for actual disclosure. For delayed closure news use defer_news {kind,questId,reason,nextTrigger} privately. Preserve quiet scenes, give the ending room and wait for a natural opening.
location {kind,id,name,description,parentId?,mapId?,localFiction:true}; creates a local place, never moves anyone.
actor {kind,id,name,description,locationId,motive?,knowledge?:string[],visible:boolean,localFiction:true}; establishes a new NPC with unknown HP/stats. Existing actors cannot be overwritten.
actor_stats {kind,actorId,hp?:{max,current,temp},ac?,speed?,abilities?,skills?,saves?,attacks?,spells?,features?,resources?,currency?}; establishes previously unknown NPC mechanics from retrieved sources, never overwrites known values or changes player/companion sheets.
item {kind,id,name,description,locationId,quantity,ownerId?,privateDescription?,localFiction:true}; establishes a physical object outside player inventory. Existing identities cannot be reused.
discovery {kind,subject:'location'|'actor'|'item'|'fact',id,text?,certainty?:'observed'|'reported'|'inferred'}; record actual accessible perception; remote truth requires its actual reported source.
attempt {kind,actorId,description,outcome:'succeeded'|'failed'|'uncertain',rollIds?:string[],subjectId?:string,combatPurpose?:'withdrawal',encounterId?:string}; actual action outcome, including failed checks, without inventing discoveries or success. Cited DC roll outcomes must agree.
dialogue {kind,speakerId,statement,audienceIds:string[],companion?:'join'|'leave',developmentId?,askPlayer?:true}; actual present NPC speech, reported certainty. Include only witnesses who actually heard it and can hear. Silence, deafness and unconsciousness block spoken reports. Never assigns the player's speech or feelings.
quest {kind,id,title?,description?,offererId?,status:'offered'|'accepted'|'declined'|'active'|'completed'|'failed',terms?,expectedStatus?:string|null,revisit?:boolean}. Only use revisit:true on an improvised offer if the player explicitly requests reopening the declined terms. For a deferred imported quest, require the player to request revisiting it. Reopen only as offered with revisit:true, expectedStatus:deferred and verified current terms. A linked opportunity needs its own reopen step. Acceptance, refusal and changed accepted terms require player authority. Completion requires evidence.
relationship {kind,fromId,toId,disposition,agreement?:{scope?:'shutters',kind:'travel'|'help'|'trade'|'exchange'|'ceasefire'|'surrender'|'withdrawal',encounterId?:string,destinationId?:string,itemId?:string,quantity?:number,amountCp?:number},public:boolean}; NPC's directed attitude/agreement after actual interaction, never player's feelings. Combat agreement kinds record the NPC's actual disclosed decision for the exact current encounter, not proposed terms or a keyword inferred from dialogue.
travel {kind,fromId,toId,minutes,actorIds:string[],description,journey?} requires actual authority and consenting present travelers. Use a known, accessible destination and resolve hazards.
${JOURNEY_GUIDE}
time {kind,minutes,description}; actual authorized waiting or independent scene activity, no wall-clock catch-up.
scheme {kind,id,actorId?,description?,nextDue:number|null,status:'waiting'|'resolved',expectedNextDue?:number|null}; local independent plans only, advance through real fictional time; never replace imported or prepared source schemes.
apply_effects effectsJson {actorId,sourceId?:string,castingClassId?:string,castMode?:'standard'|'ritual',elapsedMinutes?:number,budget:'action'|'bonus'|'reaction'|'none',effects:[...]}. A spell/feature source may be actor:<id>:spell|feature:<id>. An owned reference-only spell is eligible for grounded general adjudication; select its actual casting profile. Innate resource grants spend their actual pool, at-will grants need no slot, and eligible rituals explicitly add their actual casting minutes; no silent free casting. Each effect has kind and actorId or holder IDs. Resource {kind:'resource',actorId,resourceId,before,delta}; HP {kind:'hp',actorId,before,mode:'damage'|'healing'|'temporary',amount,damageType?,rollIds?:string[],multiplier?:0|0.5|1|2,add?:number}; condition {kind:'condition',actorId,name,add:boolean,durationMinutes?,concentration?:boolean}; concentration:true links that condition to this acting caster and cast, so loss/replacement of concentration removes only its own cause; on removal it removes this caster’s linked cause only. Independent preexisting conditions remain. ongoing effect {kind:'effect',actorId,id,name,description,durationMinutes?,concentration:boolean,remove?:boolean}; position {kind:'position',actorId,before:{x,y},after:{x,y},mode?:'walk'|'forced'|'teleport'}; inventory transfer {kind:'transfer',fromId,toId,itemId,quantity,before,attemptId?:string}; physical pickup {kind:'pickup',objectId,toId,quantity,before,attemptId?:string}; currency transfer {kind:'currency',fromId,toId,amountCp,beforeCp,attemptId?:string}; storage {kind:'storage',actorId,itemId,before:string|null,containerId:string|null} moves one entire unequipped stack between the same actor's accessible physical bags or loose possessions. Match before to the current container ID (starter 'pack' means 'backpack'); null means loose. Check fit and access. Only on explicit instruction for the player. Do not infer packing from a question. equipment {kind:'equipment',actorId,itemId,equipped:boolean,before:boolean}; knowledge {kind:'knowledge',actorId,text,certainty:'observed'|'reported'|'inferred'}. Outgoing NPC property requires an exact relationship exchange agreement (consumed once) or an actual succeeded opposed attempt naming that holder/object and its real roll IDs, passed as attemptId. No effect changes maximum HP/resources, arbitrary fields, immutable imports, or past evidence. Resource recovery uses the rest resolver; generic effects may spend or apply a sourced recovery feature, never fabricate an unearned rest. Dice-derived amounts must cite actual current roll IDs and bounded arithmetic. Fixed effects need an actual rule/source. Use resolve_action for supported casts including Magic Missile. General spell effects require the owned spell sourceId and exact cost. For rolled spells cite current roll_dice receipts by the caster with the spell name in the purpose or its sourceId in the roll references. Magic Missile needs one 1d4 + 1 per dart. Combat condition/effect durations may use until:'start-of-next-turn'|'end-of-turn'|'end-of-next-turn' with turnActorId (defaults to recipient) instead of minutes. When unable to act, use npc_turn wait or the player's end-turn after any required death save.
roll_dice fixes actor, purpose, sides, count, modifier and DC before drawing genuine durable dice. Use mode advantage/disadvantage only for 2d20, normal otherwise. Player-owned rolls pause for actual chat faces unless delegated. A roll does not itself invent an outcome, spending or a second attempted action. Do not change a roll identity to reroll the same question. Finish the turn with the next meaningful player decision and keep private tool results out of the visible reply.`;

export const DM_ADJUDICATION_TOOLS = [
  { type: 'function', name: 'record_fiction', description: 'Record an actual local scene, NPC, dialogue, discovery, negotiated opportunity, journey or independent plan. Typed eventJson schemas are in the DM instructions. New local fiction is allowed where canon is silent; this cannot rewrite shared canon, imported history or player choices.', strict: true, parameters: object({ operationId: field('string', 'Stable unique semantic operation identity'), eventJson: field('string', 'One typed event JSON object from the documented schemas'), basis: field('string', 'Actual fictional circumstances, source grounding, and why this event happens now'), sourceRefs: sourceField }) },
  { type: 'function', name: 'apply_effects', description: 'Apply a complete sourced mechanical resolution as typed effects, including effects of spells/features without a dedicated calculator. Validate exact before-values, resource totals, genuine rolls, player authority and action economy. No arbitrary patches or fabricated outcomes.', strict: true, parameters: object({ operationId: field('string', 'Stable unique semantic operation identity'), effectsJson: field('string', 'Typed resolution JSON: actorId, optional sourceId, budget, effects array'), basis: field('string', 'Rule adjudication, actual targets/range/components, costs and outcome evidence'), sourceRefs: sourceField }) },
  { type: 'function', name: 'roll_dice', description: 'Execute genuine persistent dice for the current actual attempt or independent NPC action, fixing the specification first. No faces supplied by the model. Player dice remain player-owned unless delegated. Roll does not itself change resources or determine unrecorded fictional outcomes.', strict: true, parameters: object({ operationId: field('string', 'Stable semantic roll identity'), actorId: field('string', 'Existing actor rolling'), purpose: field('string', 'Actual bounded question resolved by this roll'), sides: field('integer', 'Sides from 2 to 1000'), count: field('integer', 'Dice from 1 to 20'), modifier: field('integer', 'Grounded modifier fixed before rolling'), dc: field(['integer', 'null'], 'Grounded DC fixed before rolling, or null for damage/random selection'), mode: field('string', 'normal, advantage or disadvantage'), visibility: field('string', 'public or dm; player-owned rolls are public'), basis: field('string', 'Actual attempt, applicable ability/skill/save and grounded stakes'), sourceRefs: sourceField }) }
];

// Identity and messenger can change. Compare the work the player actually
// refused, without treating a shared price or "No reward" as the same job.
function repeatsRefusal(quests, event, current) {
  const normalize = value => typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() : '';
  const terms = normalize(event.terms ?? current?.terms);
  const description = normalize(current?.description ?? event.description);
  const specific = terms.split(' ').filter(word => /\p{L}/u.test(word) &&
    !/^(?:a|an|the|and|or|of|for|no|cp|sp|gp|pp|ep|gold|silver|copper|pieces?|coins?|pay|payment|paid|reward|promised|offered|deadline|upon|on|completion|advance|in|return)$/.test(word)).length >= 2;
  return quests.some(q => q.id !== event.id && q.status === 'declined' &&
    terms && terms === normalize(q.terms ?? q.offeredTerms) &&
    (specific || (description && description === normalize(q.description ?? q.summary))));
}

function intrinsicSource(state, ref) {
  const match = /^actor:(.+):(spell|feature|resource):([^:]+)$/.exec(ref);
  if (!match) return null;
  const actor = actorById(state, match[1]);
  return actor?.[`${match[2]}s`]?.find(row => row.id === match[3]) || null;
}
function referenceNames(source) {
  if (typeof source === 'string') return [source];
  if (!source || typeof source !== 'object') return [];
  const names = ['id', 'path', 'sourceId', 'ref', 'url'].map(key => source[key]).filter(value => typeof value === 'string');
  if (source.path && source.startLine && source.endLine) names.push(`${source.path}#L${source.startLine}-L${source.endLine}`);
  if (source.path && source.commit) names.push(`${source.commit}:${source.path}`);
  if (source.source) names.push(...referenceNames(source.source));
  return names;
}
function validateReferences(ctx, refs) {
  need(Array.isArray(refs) && refs.length <= 12 && refs.every(ref => text(ref, 1200)), 'Use bounded verified source references.');
  const saved = [...list(ctx.evidence.sources), ...list(ctx.state.world.events).flatMap(row => list(row.provenance?.sourceReferences)), ...list(ctx.state.known.facts).flatMap(row => list(row.sourceReferences)), ...list(ctx.verifiedSources), ...list(ctx.state.world.sourceReferences), ...actors(ctx.state).flatMap(a => list(a.sourceReferences))];
  for (const collection of [ctx.state.world.locations, ctx.state.world.objects, ctx.state.world.localQuests]) for (const row of list(collection)) saved.push(...list(row.sourceReferences));
  const names = new Set(saved.flatMap(referenceNames));
  for (const ref of refs) need(names.has(ref) || intrinsicSource(ctx.state, ref), `Read the actual source before citing ${ref}.`, 'SOURCE_REQUIRED');
  return [...new Set(refs)];
}
// Operation names can recur in different requests. Only expose the event identity,
// never the adjudicator's private basis, in player-facing facts.
function factKey(ctx,args,slot){
  const event=ctx.request.requestId+':'+args.operationId;
  const unique=createHash('sha256').update(JSON.stringify([ctx.request.requestId,args.operationId,slot])).digest('hex');
  return {id:'fact-'+unique,sourceEventId:event};
}
function provenance(ctx, args, localFiction = false) { return { requestId: ctx.request.requestId, operationId: args.operationId, at: copy(ctx.state.clock), basis: args.basis, sourceReferences: copy(args.sourceRefs), localFiction }; }
function existingLocation(ctx, id) { return [...list(ctx.state.world.locations), ...list(ctx.state.known.locations), ...list(ctx.content?.atlas?.locations), ...list(ctx.content?.adventure?.sites)].find(location => location.id === id); }
function awake(actor) { return actor.dead !== true && actor.hp?.current !== 0 && actor.canSpeak !== false && !list(actor.conditions).some(condition => ['dead', 'unconscious', 'paralyzed', 'petrified'].includes(typeof condition === 'string' ? condition : condition.id || condition.name)); }
async function authorize(service, ctx, args, kind, summary, changes, actorId = ctx.state.character.id) {
  need(typeof service.authorizeDMOperation === 'function', 'Player authority review is unavailable.', 'AUTHORITY_REVIEW_REQUIRED');
  await service.authorizeDMOperation(ctx, { operationId: args.operationId, kind, summary, actorId, changes: copy(changes), sourceRefs: copy(args.sourceRefs) });
}
// Prepared actors start with private prose. Local actors can already have a
// list. Convert only on the first write so older pending checkpoints replay.
function remember(actor, fact) {
  const prior = actor.knowledge;
  if (prior == null) actor.knowledge = [];
  else if (typeof prior === 'string') actor.knowledge = [prior];
  else need(Array.isArray(prior), 'This actor’s existing knowledge has an unsupported format.');
  actor.knowledge.push(fact);
}
function addKnownActor(state, actor, description) {
  const known = state.known.actors.find(row => row.id === actor.id);
  if (known) return;
  state.known.actors.push({ id: actor.id, name: actor.name, description: description || actor.publicDescription || actor.description || '', observedLocationId: actor.locationId || currentLocation(state), observedFromLocationId: currentLocation(state) });
}
function advanceTime(service, ctx, minutes) {
  const state=ctx.state;
  need(integer(minutes, 0, 525600), 'Fictional time must be a bounded nonnegative number of minutes.');
  if (typeof service.elapse === 'function') service.elapse(state, minutes,ctx);
  else { assertClockAdvance(state,minutes,ctx); const n = clockValue(state.clock) + minutes; state.clock = { day: Math.floor(n / 1440), minute: n % 1440 }; }
}
function record(ctx, args, result, kind, { changed = true, privateToDM = false, preparationOnly = false } = {}) {
  const row = { id: args.operationId, kind, basis: args.basis, sourceReferences: copy(args.sourceRefs), result: copy(result), privateToDM, preparationOnly };
  if(!replayingLegacy(ctx)){
    row.at=copy(ctx.state.clock);
    // Remote schemes and messages do not take place at the player's feet.
    row.locationId=result.locationId||(['news','scheme','review','dispatch','undertaking'].includes(kind)?null:currentLocation(ctx.state)??null);
  }
  ctx.evidence.operations.push(row);
  ctx.evidence.outcomes.push({ ...copy(result), preparationOnly, ...(privateToDM ? { privateToDM: true } : {}) });
  if (changed) { ctx.changed = true; if (!preparationOnly) ctx.performed = true; ctx.state.world.events ||= []; ctx.state.world.events.push({ id: `${ctx.request.requestId}:${args.operationId}`, kind, at: copy(ctx.state.clock), provenance: provenance(ctx, args, result.localFiction === true), privateToDM, preparationOnly, summary: result.summary || result.description || result.statement || kind });
    const event=ctx.state.world.events.at(-1);
    if(result.journeyOutcome){
      event.journeyOutcome=copy(result.journeyOutcome);
      event.locationId=row.locationId;
      if(kind==='discovery')Object.assign(event,{subject:result.subject,factId:result.id});
    }
    if((ctx.state.world.journey?.incident||ctx.state.world.journey?.blockedAt)&&['attempt','discovery'].includes(kind)){
      event.locationId=row.locationId;
      if(kind==='discovery')event.certainty=result.certainty;
      if(kind==='attempt')Object.assign(event,{actorId:result.actorId,outcome:result.outcome,...(result.subjectId?{subjectId:result.subjectId}:{})});
    }
    if(ctx.modern&&kind==='dialogue'&&protectedScene(ctx.state))event.protectedScene=true;
    if(ctx.modern&&!replayingLegacy(ctx)&&kind==='quest')rememberClosure(ctx,result,event);
    if(!replayingLegacy(ctx)&&kind==='dialogue')Object.assign(event,{speakerId:result.speakerId,audienceIds:copy(result.audienceIds),locationId:row.locationId});
    observeDomainEvent(ctx,result,event);
  }
  return { ok: true, ...(ctx.modern?{requestId:ctx.request.requestId,operationId:args.operationId}:{}), ...result, preparationOnly, ...(privateToDM ? { privateToDM: true } : {}) };
}

// Reject explicit message tariffs before requesting authority or touching the clock.
// The DM still judges the duration of actual activities, including conversations.
function checkSceneDuration(ctx,args,description) {
  if(!ctx.modern || ctx.state.combat) return;
  const basis=[args.basis,description].join(' ');
  const automatic=/\b(per|each|every)\s+(?:chat |player |dm |gameplay )?(?:message|reply|input|response|exchange|combat round|six[- ]second round|round of dialogue)\b|\b(?:\d+|one|two|three|several)\s+(?:combat |six[- ]second )?rounds?\s*(?:of\s+(?:talking|conversation|dialogue|exploration|movement)|pass(?:es|ed)?|elapse[ds]?|=|at six seconds)\b/i;
  need(!automatic.test(basis),'Outside combat, use only time spent on actual activity. A brief exchange can leave the clock unchanged. Do not bill messages or rounds.');
}
async function fiction(service, ctx, args) {
  const event = jsonData(args.eventJson), state = ctx.state;
  need(text(event.kind, 80), 'A typed event kind is required.');
  if(ctx.modern&&['travel','journey'].includes(event.kind)){
    const refs=(event.kind==='travel'?event.journey:event.change)?.ecology?.worldRefs;
    if(Array.isArray(refs)){
      const known=new Set([...state.known.locations,...state.known.facts].map(r=>r.id));
      validateReferences(ctx,refs.filter(ref=>!known.has(ref)));
    }
  }
  if(ctx.modern&&event.kind==='defer_news')return deferNews(ctx,args,event,{keys,text,need,record});
  if(ctx.modern&&event.kind==='journey')return continueJourney(service,ctx,args,event,{keys,authorize,record});
  if(ctx.modern&&event.kind==='defer_story')return deferStory(ctx,args,event,{keys,text,need,integer,record});
  if(event.kind==='market_purchase')return resolveMarketPurchase(service,ctx,args,event,{keys,need,integer,actorById,awake,present,authorize,record});
  if(marketEvent(event.kind))return resolveLocalMarket(service,ctx,args,event,{keys,need,text,integer,safeId,actorById,awake,present,record,authorize,money,setMoney});
  if(isLivingEvent(event.kind)) {
    return resolveLiving(service,ctx,args,event,{need,keys,text,safeId,integer,actorById,awake,remember,record,provenance,authorize,money,setMoney,knownLocation:id=>id===currentLocation(state)||!!existingLocation(ctx,id)});
  }
  const common = ['kind'];
  if(ctx.modern&&['attempt','dialogue','discovery'].includes(event.kind)){
    common.push('journeyOutcome');
    validateJourneyOutcome(state,event);
  }
  if (event.kind === 'shutter') {
    keys(event, ['kind','actorId','side'], ['actorId','side']);
    need(safeId(event.actorId), 'Identify the actual helper.');
    const result=closeHelperShutter(ctx,args,service.mechanismHelpers(ctx),event);
    return record(ctx, args, result, 'shutter');
  }
  if (event.kind === 'location') {
    keys(event, [...common, 'id', 'name', 'description', 'parentId', 'mapId', 'localFiction'], ['id', 'name', 'description', 'localFiction']);
    need(safeId(event.id) && text(event.name, 200) && text(event.description, 6000) && event.localFiction === true, 'Describe a new local location.');
    need(!existingLocation(ctx, event.id), 'This location already exists; do not overwrite established canon.');
    if (event.parentId) need(existingLocation(ctx, event.parentId), 'The parent place must be established.');
    if (event.mapId) need(ctx.content.atlas?.maps?.some(map => map.id === event.mapId), 'Do not invent an approved map asset.');
    const location = { id: event.id, name: event.name, description: event.description, publicDescription: event.description, ...(event.parentId ? { parentId: event.parentId } : {}), mapId: event.mapId || null, localFiction: true, sourceReferences: copy(args.sourceRefs), provenance: provenance(ctx, args, true) };
    (state.world.locations ||= []).push(location);
    return record(ctx, args, { kind: 'location', id: location.id, description: location.description, localFiction: true, established: true, discovered: false }, 'location', { privateToDM: true, preparationOnly: true });
  }
  if(ctx.roster&&event.kind==='meet_companion')
    return introduce(ctx,event,service.characterCatalog,{keys,need,record,addKnownActor,provenance,args});
  if (event.kind === 'actor') {
    if(ctx.roster)need(!castIdentity(event.id,event.name),'Use meet_companion for a regional recruit at an eligible location.');
    keys(event, [...common, 'id', 'name', 'description', 'locationId', 'motive', 'knowledge', 'visible', 'localFiction'], ['id', 'name', 'description', 'locationId', 'visible', 'localFiction']);
    need(safeId(event.id) && !actorById(state, event.id) && text(event.name, 200) && text(event.description, 6000) && event.localFiction === true && typeof event.visible === 'boolean', 'Establish a new uniquely identified local NPC.');
    need(existingLocation(ctx, event.locationId) || event.locationId === currentLocation(state), 'The NPC needs an established location.');
    need(!event.visible || event.locationId === currentLocation(state), 'A new remote NPC cannot be disclosed as present.');
    need(!event.knowledge || Array.isArray(event.knowledge) && event.knowledge.length <= 30 && event.knowledge.every(fact => text(fact, 4000)), 'NPC knowledge must be bounded and holder-specific.');
    if (event.motive != null) need(text(event.motive, 4000), 'Invalid NPC motive.');
    const actor = { id: event.id, name: event.name, description: event.description, publicDescription: event.description, locationId: event.locationId, motive: event.motive || null, knowledge: copy(event.knowledge || []), visible: event.visible, hp: null, ac: null, speed: null, abilities: {}, resources: [], inventory: [], skills: [], saves: [], attacks: [], spells: [], features: [], conditions: [], effects: [], concentration: null, deathSaves: { successes: 0, failures: 0 }, currency: null, statsComplete: false, localFiction: true, sourceReferences: copy(args.sourceRefs), provenance: provenance(ctx, args, true) };
    state.world.actors.push(actor);
    if (event.visible) addKnownActor(state, actor);
    return record(ctx, args, { kind: 'actor', id: actor.id, name: actor.name, description: actor.publicDescription, localFiction: true, statsComplete: false, disclosed: event.visible }, 'actor', { privateToDM: !event.visible, preparationOnly: !event.visible });
  }
  if (event.kind === 'actor_stats') {
    const fields = ['hp', 'ac', 'speed', 'abilities', 'skills', 'saves', 'attacks', 'spells', 'features', 'resources', 'currency'];
    keys(event, [...common, 'actorId', ...fields], ['actorId']);
    const actor = state.world.actors.find(row => row.id === event.actorId);
    need(actor && actor.localFiction === true && actor.statsComplete === false && !state.combat?.order?.some(row => row.id === actor.id), 'Only an uninitialized local NPC can establish new statistics; current sheets cannot be rewritten.');
    need(args.sourceRefs.length > 0, 'Read a rule/statblock source before establishing NPC mechanics.', 'SOURCE_REQUIRED');
    if (event.hp != null) { keys(event.hp, ['current', 'max', 'temp'], ['current', 'max']); need(actor.hp === null && integer(event.hp.max, 1, 1000) && integer(event.hp.current, 0, event.hp.max) && integer(event.hp.temp || 0, 0, 1000), 'Cannot overwrite known HP or invent invalid HP.'); }
    for (const field of ['ac', 'speed']) if (event[field] != null) need(actor[field] === null && integer(event[field], 0, field === 'ac' ? 50 : 1000), `Cannot overwrite known ${field}.`);
    if (event.abilities) { keys(event.abilities, ['str', 'dex', 'con', 'int', 'wis', 'cha']); need(Object.keys(actor.abilities).length === 0 && Object.values(event.abilities).every(value => integer(value, 1, 30)), 'Abilities must be sourced and cannot overwrite known values.'); }
    for (const field of ['skills', 'saves', 'attacks', 'spells', 'features', 'resources']) if (event[field] != null) need(actor[field].length === 0 && Array.isArray(event[field]) && event[field].length <= 100 && event[field].every(row => row && safeId(row.id)), `Invalid or previously established ${field}.`);
    if (event.resources) need(event.resources.every(row => activeResource(row) && integer(row.max, 0, 1000) && integer(row.current, 0, row.max)) && new Set(event.resources.map(row => row.id)).size === event.resources.length, 'Invalid resource pools.');
    if (event.currency != null) { keys(event.currency, ['gp', 'sp', 'cp'], ['gp', 'sp', 'cp']); need(actor.currency === null && Object.values(event.currency).every(value => integer(value, 0, 10000000)), 'Known money cannot be replaced or replenished.'); }
    for (const field of fields) if (event[field] != null) actor[field] = copy(event[field]);
    if (actor.hp) actor.hp.temp ??= 0;
    actor.statsComplete = actor.hp !== null && Number.isInteger(actor.ac) && ['str', 'dex', 'con', 'int', 'wis', 'cha'].every(id => Number.isInteger(actor.abilities[id]));
    actor.sourceReferences = [...new Set([...actor.sourceReferences, ...args.sourceRefs])];
    return record(ctx, args, { kind: 'actor_stats', actorId: actor.id, statsComplete: actor.statsComplete, summary: 'Previously unknown local NPC mechanics established from verified sources.' }, 'actor_stats', { privateToDM: true, preparationOnly: true });
  }
  if (event.kind === 'item') {
    need(!state.world.localMarkets?.some(m=>m.lots.some(l=>l.id===event.id)),'This piece already has market custody or a prior title record.');
    keys(event, [...common, 'id', 'name', 'description', 'locationId', 'quantity', 'ownerId', 'privateDescription', 'localFiction'], ['id', 'name', 'description', 'locationId', 'quantity', 'localFiction']);
    need(safeId(event.id) && text(event.name, 200) && text(event.description, 5000) && integer(event.quantity, 1, 10000) && event.localFiction === true, 'Invalid local object.');
    need(!list(state.world.objects).some(row => row.id === event.id) && !actors(state).some(actor => list(actor.inventory).some(item => item.id === event.id)), 'Object identity already exists.');
    need(existingLocation(ctx, event.locationId) || event.locationId === currentLocation(state), 'The object needs an established location.');
    if (event.ownerId) need(actorById(state, event.ownerId), 'Unknown object owner.');
    if (event.privateDescription != null) need(text(event.privateDescription, 5000), 'Invalid private object description.');
    const item = { ...copy(event), sourceReferences: copy(args.sourceRefs), provenance: provenance(ctx, args, true), discovered: false };
    (state.world.objects ||= []).push(item);
    return record(ctx, args, { kind: 'item', id: item.id, localFiction: true, discovered: false, summary: 'A local object is established outside player inventory.' }, 'item', { privateToDM: true, preparationOnly: true });
  }
  if (event.kind === 'discovery') {
    if(event.subject==='fact'&&event.certainty==='observed'&&typeof event.text==='string'){
      const unsupported=missingTitle(ctx,event.text);
      need(!unsupported,unsupported);
    }
    keys(event, [...common, 'subject', 'id', 'text', 'certainty'], ['subject', 'id']);
    need(['location', 'actor', 'item', 'fact'].includes(event.subject) && safeId(event.id), 'Invalid disclosure kind or identity.');
    if (event.subject === 'actor') { const actor = actorById(state, event.id); need(actor && present(state, actor), 'This NPC is not actually perceptible in the current scene.'); actor.visible = true; addKnownActor(state, actor); }
    if (event.subject === 'location') { const location = existingLocation(ctx, event.id); need(location, 'Unknown location.'); need(event.text && text(event.text, 5000) || location.id === currentLocation(state) || location.parentId === currentLocation(state), 'Explain the actual perceptible/reporting source for a remote place.'); if (!state.known.locations.some(row => row.id === location.id)) state.known.locations.push({ id: location.id, name: location.name, description: location.publicDescription || location.description || '', parentId: location.parentId || null, mapId: location.mapId || null }); }
    if (event.subject === 'item') { const item = list(state.world.objects).find(row => row.id === event.id); need(item && item.locationId === currentLocation(state), 'The object is not in the current scene.'); item.discovered = true; }
    if (event.subject === 'fact') { need(text(event.text, 6000) && ['observed', 'reported', 'inferred'].includes(event.certainty), 'Record the actual disclosure and its epistemic status.'); need(!state.known.facts.some(row => row.id === event.id), 'This fact is already recorded.'); state.known.facts.push({ id: event.id, text: event.text, certainty: event.certainty, ...(state.world.journey&&event.certainty==='observed'?{observedLocationId:currentLocation(state)}:{}), sourceReferences: copy(args.sourceRefs), provenance: provenance(ctx, args) }); }
    return record(ctx, args, { kind: 'discovery', ...(event.journeyOutcome?{journeyOutcome:event.journeyOutcome}:{}), subject: event.subject, id: event.id, ...(event.text ? { description: event.text } : {}), certainty: event.certainty || 'observed' }, 'discovery');
  }
  if (event.kind === 'attempt') {
    keys(event, [...common, 'actorId', 'description', 'outcome', 'rollIds', 'subjectId', 'combatPurpose', 'encounterId', 'opening', 'tellThread'], ['actorId', 'description', 'outcome']);
    const actor = actorById(state, event.actorId);
    need(actor && present(state, actor) && text(event.description, 6000) && ['succeeded', 'failed', 'uncertain'].includes(event.outcome), 'Record an actual present actor’s attempted action and observed outcome.');
    need(event.rollIds == null || Array.isArray(event.rollIds) && event.rollIds.length <= 20 && new Set(event.rollIds).size === event.rollIds.length, 'Use unique actual roll references.');
    if(event.combatPurpose!=null||event.encounterId!=null)need(event.combatPurpose==='withdrawal'&&state.combat?.encounterId===event.encounterId&&state.combat.order.some(row=>row.id===actor.id),'Combat withdrawal evidence must name the current encounter and an actual participant.');
    const rolls = (event.rollIds || []).map(id => knownRoll(ctx, id));
    need(rolls.every(Boolean), 'An attempt cannot cite fabricated dice.', 'DICE_EVIDENCE_REQUIRED');
    const checks = rolls.filter(row => typeof row.success === 'boolean');
    if (checks.length) { if (event.outcome === 'succeeded') need(checks.every(row => row.success), 'A failed actual check cannot be rewritten as success.'); if (event.outcome === 'failed') need(checks.some(row => !row.success), 'The actual successful checks do not support a failed outcome.'); }
    if (actor.id === state.character.id) await authorize(service, ctx, args, 'player-attempt', 'Record the outcome of the player’s actual chosen attempt, without inventing a second action or limited-resource spend.', event);
    if (event.subjectId != null) need(actorById(state, event.subjectId) || event.journeyOutcome&&currentStop(state)?.id===event.subjectId || state.world.journey?.incident?.hazard?.id===event.subjectId || list(state.world.objects).some(row => row.id === event.subjectId), 'An attempt’s opposed subject must actually exist.');
    const result = { kind: 'attempt', ...(event.journeyOutcome?{journeyOutcome:event.journeyOutcome}:{}), actorId: actor.id, description: event.description, outcome: event.outcome, rollIds: copy(event.rollIds || []), ...(event.subjectId ? { subjectId: event.subjectId } : {}), ...(event.combatPurpose ? {combatPurpose:event.combatPurpose,encounterId:event.encounterId} : {}) };
    if(event.tellThread!==undefined)result.tellThread=discloseThread(ctx,args,event,service.store,need);
    if(event.opening!==undefined)result.opening=applyOpening(ctx,args,event,need);
    (state.world.attempts ||= []).push({ ...copy(result), id: args.operationId, provenance: provenance(ctx, args) });
    return record(ctx, args, result, 'attempt', { privateToDM: actor.id !== state.character.id && !state.known.actors.some(row => row.id === actor.id) });
  }
  if (event.kind === 'dialogue') {
    keys(event, [...common, 'speakerId', 'statement', 'audienceIds','companion','developmentId','askPlayer','threadId'], ['speakerId', 'statement', 'audienceIds']);
    const speaker = actorById(state, event.speakerId);
    need(speaker && speaker.id !== state.character.id && present(state,speaker) && (replayingLegacy(ctx)?awake(speaker):canSpeak(speaker)), 'An actually present speaking NPC is required; never write player speech.');
    need(text(event.statement, 8000) && Array.isArray(event.audienceIds) && event.audienceIds.length > 0 && event.audienceIds.length <= 30 && new Set(event.audienceIds).size === event.audienceIds.length, 'Record bounded actual speech and listeners.');
    for (const id of event.audienceIds) {
      const listener=actorById(state,id);
      need(present(state,listener),'An absent actor cannot hear this conversation.');
      need(replayingLegacy(ctx)||canHear(listener),'Only a conscious listener who can hear this speech may be included.');
    }
    const timingError=dispatchConflict(ctx,event.statement,speaker.id);
    need(!timingError,timingError);
    const heardByPlayer = event.audienceIds.includes(state.character.id);
    if(event.askPlayer!=null){
      need(event.askPlayer===true&&event.developmentId&&state.party.includes(speaker)&&heardByPlayer,
        'Only a present companion making an actual request about their own development can pause for an answer.');
      need(!service.dueSchemes(state).length&&!sourceDomainsDue(state).length,
        'Resolve the due private reviews before stopping for a companion request.','SCHEME_REVIEW_REQUIRED');
    }
    if(event.companion!=null)await companionDialogue(service,ctx,args,event,speaker,{need,authorize});
    if(event.developmentId!=null){
      need(ctx.modern&&heardByPlayer,'A private conversation cannot disclose a development to the player.');
      discloseDevelopment(state,event.developmentId,speaker,ctx.request.requestId+':'+args.operationId,need);
    }
    if(event.threadId!==undefined)recordReturn(ctx,args,event,service.store,need);
    if (heardByPlayer) { addKnownActor(state, speaker); state.known.facts.push({ ...factKey(ctx,args,'dialogue'), text: event.statement, certainty: 'reported', speakerId: speaker.id, speakerName: speaker.name, sourceReferences: copy(args.sourceRefs) }); }
    for (const id of event.audienceIds) {
      if (id !== state.character.id) remember(actorById(state, id), {
        ...factKey(ctx,args,'dialogue'), text: event.statement, certainty: 'reported',
        speakerId: speaker.id, provenance: provenance(ctx, args)
      });
    }
    return record(ctx,args,{kind:'dialogue',...(event.journeyOutcome?{journeyOutcome:event.journeyOutcome}:{}),speakerId:speaker.id,speakerName:speaker.name,statement:event.statement,
      certainty:'reported',audienceIds:copy(event.audienceIds),...(event.companion?{companion:event.companion}:{}),
      ...(event.askPlayer?{stopForDecision:true}:{})},'dialogue',{privateToDM:!heardByPlayer});
  }
  if (event.kind === 'quest') {
    keys(event, [...common, 'id', 'title', 'description', 'offererId', 'status', 'terms', 'expectedStatus', 'undertakingId','revisit'], ['id', 'status']);
    need(safeId(event.id) && ['offered', 'accepted', 'declined', 'active', 'completed', 'failed'].includes(event.status), 'Invalid local opportunity status.');
    let quest = state.known.quests.find(row => row.id === event.id);
    checkOffer(state,quest,need);
    if (event.status==='offered' && !quest?.sourceQuest) {
      const speaker=actorById(state,quest?.offererId||event.offererId);
      need(speaker && speaker!==state.character && present(state,speaker) && canSpeak(speaker) && canHear(state.character),
        'The offerer must actually be present and able to speak to a listening player.');
      if (quest?.status==='declined' && !replayingLegacy(ctx) &&
          !state.world.living?.owners?.some(o=>o.questId===quest.id && o.opening)) {
        need(quest.localFiction && event.revisit===true && event.expectedStatus==='declined',
          'Keep this refusal until the player explicitly asks to revisit these terms.');
        await authorize(service,ctx,args,'quest-choice','Revisit this declined offer at the player’s explicit request without accepting it.',
          {questId:quest.id,terms:quest.terms,declined:quest.lastEvidence});
      }
      need(!quest || !event.offererId || event.offererId===quest.offererId,'An established offerer cannot be replaced to bypass a refusal.');
      if (!replayingLegacy(ctx)) need(!repeatsRefusal(state.known.quests,event,quest),
        'Keep the prior refusal. Revisit the original quest only at the player’s explicit request.');
    }
    if (quest) { need(event.expectedStatus === quest.status, 'Quest disposition changed; reload the current terms.', 'STALE_STATE'); if (event.title != null) need(event.title === quest.title, 'An established quest identity cannot be renamed.'); }
    else need(event.status === 'offered' && text(event.title, 300) && text(event.description, 6000) && text(event.terms, 8000), 'A new opportunity must be an actual disclosed offer with concrete terms.');
    if (event.terms != null) need(text(event.terms, 8000), 'Invalid negotiated terms.');
    if(quest?.sourceQuest){
      const transitions={deferred:['offered'],offered:['accepted','declined'],accepted:['active','completed','failed'],active:['active','completed','failed']};
      if(quest.status==='deferred'){
        need(event.status==='offered'&&event.revisit===true&&text(event.terms||quest.terms,8000),
          'Verify current terms to revisit a deferred quest. Acceptance is separate.');
        await authorize(service,ctx,args,'quest-choice','The player explicitly requests revisiting this deferred quest. Verify its current terms without accepting it.',
          {questId:quest.id,title:quest.title,status:'offered',revisit:true,terms:event.terms||quest.terms});
      }
      need(transitions[quest.status]?.includes(event.status),'Preserve the recorded source disposition. A historical, refused or closed quest cannot become an active offer.');
    }
    if(ctx.modern&&quest?.localFiction){
      const allowed={offered:['offered','accepted','declined'],accepted:['accepted','active','completed','failed'],active:['active','completed','failed'],declined:['offered'],completed:[],failed:[]};
      need(allowed[quest.status]?.includes(event.status),'An established quest cannot be silently reopened, unaccepted or rewarded twice.');
    }
    if (['accepted', 'declined'].includes(event.status) || quest && ['accepted', 'active'].includes(quest.status) && event.terms && event.terms !== quest.terms) await authorize(service, ctx, args, 'quest-choice', 'Agree to or decline the actual disclosed quest terms.', event);
    if (['active', 'completed', 'failed'].includes(event.status)) need(quest && ['accepted', 'active'].includes(quest.status), 'An unaccepted offer cannot be progressed or completed.');
    questOwner(state,event,need,ctx.request.requestId);
    if (!quest) { addKnownActor(state,actorById(state,event.offererId)); quest = { id: event.id, title: event.title, description: event.description, offererId: event.offererId, status: 'offered', terms: event.terms, localFiction: true, sourceReferences: copy(args.sourceRefs) }; state.known.quests.push(quest); }
    quest.status = event.status; if (event.terms != null) quest.terms = event.terms; quest.lastEvidence = provenance(ctx, args, quest.localFiction === true);
    return record(ctx, args, { kind: 'quest', questId: quest.id, title: quest.title, status: quest.status, terms: quest.terms, summary: 'Actual quest disposition or negotiated terms recorded; no money or reward transferred.' }, 'quest');
  }
  if (event.kind === 'relationship') {
    keys(event, [...common, 'fromId', 'toId', 'disposition', 'agreement', 'public'], ['fromId', 'toId', 'disposition', 'public']);
    const from = actorById(state, event.fromId), to = actorById(state, event.toId);
    need(from && to && from.id !== state.character.id && text(event.disposition, 1200) && typeof event.public === 'boolean', 'Only an NPC’s own directed attitude can be recorded.');
    if (event.public || event.agreement) need(present(state, from) && present(state, to) && awake(from), 'Public consent needs an actual present interaction.');
    if (event.agreement && Object.hasOwn(event.agreement,'scope')) {
      need(event.agreement.kind==='help' && event.agreement.scope==='shutters','Only use this scope for an agreement to work the shutters.');
    }
    if (event.agreement) { keys(event.agreement, ['kind', 'scope', 'destinationId', 'itemId', 'quantity', 'amountCp', 'encounterId','property'], ['kind']); need(['travel', 'help', 'trade', 'exchange', 'ceasefire', 'surrender', 'withdrawal'].includes(event.agreement.kind), 'Unknown agreement kind.'); if (event.agreement.kind === 'exchange') need(event.agreement.itemId && safeId(event.agreement.itemId) && integer(event.agreement.quantity, 1, 10000) && event.agreement.amountCp == null || !event.agreement.itemId && integer(event.agreement.amountCp, 1, 100000000), 'An exchange agreement names the exact outgoing item quantity or currency amount.'); if (event.agreement.destinationId) need(existingLocation(ctx, event.agreement.destinationId), 'Agreement names an unknown destination.'); }
    if(event.agreement&&own(event.agreement,'property'))validatePropertyOffer(ctx,event,{
      need,keys,text,safeId,integer,knownLocation:id=>id===currentLocation(state)||!!existingLocation(ctx,id)
    });
    if(event.agreement&&['ceasefire','surrender','withdrawal'].includes(event.agreement.kind))need(event.public===true&&state.combat?.encounterId===event.agreement.encounterId&&state.combat.order.some(row=>row.id===from.id)&&state.combat.order.some(row=>row.id===to.id),'A combat agreement is the NPC’s actual disclosed decision toward a present participant in this exact active encounter.');
    else if(event.agreement)need(event.agreement.encounterId==null,'Only combat agreements may name an encounter.');
    const key = `${from.id}->${to.id}`; (state.world.directedRelationships ||= {})[key] = { ...copy(event), provenance: provenance(ctx, args) };
    if (event.agreement) (state.world.localAgreements ||= {})[`${from.id}:${event.agreement.kind}`] = { ...copy(event.agreement), withId: to.id, at: copy(state.clock), sourceLocationId: currentLocation(state), provenance: provenance(ctx, args) };
    const version=quoteVersion(state.campaignDomains,event.agreement);
    if (version) state.world.localAgreements[from.id+':trade'].version=version;
    const localRevision=marketQuote(state,from.id,event.agreement);
    if(localRevision!==undefined)state.world.localAgreements[from.id+':trade'].marketRevision=localRevision;
    return record(ctx, args, { kind: 'relationship', fromId: from.id, toId: to.id, disposition: event.disposition, ...(event.agreement ? { agreement: copy(event.agreement) } : {}) }, 'relationship', { privateToDM: !event.public });
  }
  if (event.kind === 'travel') {
    keys(event, [...common, 'fromId', 'toId', 'minutes', 'actorIds', 'description','journey'], ['fromId', 'toId', 'minutes', 'actorIds', 'description']);
    need(!state.world.journey,'Use the existing journey to continue.');
    need(!state.combat, 'Use actual tactical movement during combat; travel cannot skip the encounter.');
    need(event.fromId === currentLocation(state), 'Travel must begin at the current accepted location.', 'STALE_STATE');
    const destination = existingLocation(ctx, event.toId);
    need(destination && state.known.locations.some(row => row.id === event.toId), 'Establish and disclose the actual destination before travel.');
    need(integer(event.minutes, event.fromId === event.toId ? 0 : 1, 525600) && text(event.description, 6000), 'Describe the actual route/time and resolved access or interruption points.');
    need(Array.isArray(event.actorIds) && event.actorIds.includes(state.character.id) && event.actorIds.length <= 30 && new Set(event.actorIds).size === event.actorIds.length, 'Choose actual travelers without duplicates.');
    const travelers = event.actorIds.map(id => actorById(state, id));
    const route=!replayingLegacy(ctx)&&travelRoute(state,ctx.content,event.toId,{freeform:true,minutes:event.minutes});
    for(const actor of travelers){
      need(actor&&present(state,actor),'An absent actor cannot accompany this journey.');
      if(actor===state.character)continue;
      const agreement=state.world.localAgreements?.[actor.id+':travel'];
      if(actor.joinedLocally){
        need(awake(actor)&&!actor.defeated&&agreement?.withId===state.character.id&&
          agreement.sourceLocationId===event.fromId&&agreement.destinationId===event.toId,
          'The companion must be able and willing to travel this leg.');
      }else if(!state.party.includes(actor)){
        const legacy=state.world.relationships?.[actor.id];
        need(agreement?.withId===state.character.id&&(!agreement.destinationId||agreement.destinationId===event.toId)||
          legacy?.disposition==='escort-ready'||legacy?.status==='escort-ready','The NPC has not actually agreed to travel.');
      }
    }
    if(event.minutes)checkSceneDuration(ctx,args,event.description);
    const linked=ctx.modern&&!replayingLegacy(ctx)&&event.fromId!==event.toId;
    if(!linked)assertClockAdvance(state,event.minutes,ctx);
    need(linked||!event.journey,'An overland journey must travel to another destination.');
    need(!linked||event.journey||route||event.minutes<=30,'Supply the actual overland journey plan for this route.');
    const options=route?.journey||event.journey;
    const plan=options?planTravel(state,options,event.minutes,event.actorIds):null;
    if(replayingLegacy(ctx)&&ctx.modern&&event.minutes){
      const stop=state.world.schemes.filter(s=>['living-world','local-market'].includes(s.resolver)&&s.status!=='resolved'&&integer(s.nextDue)&&s.nextDue<clockValue(state.clock)+event.minutes).sort((a,b)=>a.nextDue-b.nextDue)[0];
      if(stop)fail('An independent review is due in '+Math.max(0,stop.nextDue-clockValue(state.clock))+' minutes. Advance to its cursor, review, then use only the remaining journey time.','SCHEME_REVIEW_REQUIRED');
    }
    const returning=plan&&!(ctx.reviewAttempt?.replay&&ctx.reviewAttempt.failureCode)&&sameDayReturn(state,{from:event.fromId,to:event.toId,
      minutes:event.minutes,actorIds:event.actorIds,plan,originKind:'chat',routeId:route?.id});
    await authorize(service, ctx, args, 'travel', 'Move the selected travelers along the described route for the actual elapsed time.',
      plan?{...event,journey:plan,dailyCosts:{ration_days:returning?0:plan.eaters.length,feed_days:plan.mounts}}:event);
    for(const actor of travelers)if(actor.joinedLocally)delete state.world.localAgreements[actor.id+':travel'];
    if(linked){
      const arrival={id:destination.id,locationId:destination.id,name:destination.name,
        description:destination.publicDescription||destination.description||event.description,
        mapId:destination.mapId||null,markers:[],approximate:true,...(destination.restContext?{restContext:destination.restContext}:{})};
      const result=beginJourney(service,ctx,args,{from:event.fromId,to:event.toId,minutes:event.minutes,actorIds:event.actorIds,
        arrival,description:event.description,plan,originKind:'chat',...(route?.id?{routeId:route.id}:{})});
      arriveOpening(state,ctx.content);
      return record(ctx,args,{kind:'travel',...result},'travel');
    }
    if(event.minutes) advanceTime(service, ctx, event.minutes);
    if (replayingLegacy(ctx)) for (const actor of travelers) { actor.locationId = event.toId; delete actor.position; }
    else moveTravelers(state,event.actorIds,event.toId,{locatePlayer:true});
    state.scene = { id: destination.id, locationId: destination.id, name: destination.name, description: destination.publicDescription || destination.description || event.description, mapId: destination.mapId || null, markers: [], approximate: true, ...(destination.restContext ? { restContext: destination.restContext } : {}) };
    return record(ctx, args, { kind: 'travel', action: 'travel', fromId: event.fromId, destination: destination.name, locationId: destination.id, minutes: event.minutes, actorIds: copy(event.actorIds), description: event.description }, 'travel');
  }
  if (event.kind === 'time') {
    keys(event, [...common, 'minutes', 'description','shelterFactId'], ['minutes', 'description']);
    need(integer(event.minutes, 1, 525600) && text(event.description, 6000) && !state.combat, 'Record actual noncombat elapsed time with its basis.');
    checkSceneDuration(ctx,args,event.description);
    assertClockAdvance(state,event.minutes,ctx);
    await authorize(service, ctx, args, 'time', 'Advance actual fictional time through the described activity.', event);
    if(replayingLegacy(ctx)&&ctx.modern){
      const stop=state.world.schemes.filter(s=>['open-dm','living-world','local-market'].includes(s.resolver)&&s.status!=='resolved'&&integer(s.nextDue)&&s.nextDue>=clockValue(state.clock)&&s.nextDue<clockValue(state.clock)+event.minutes).sort((a,b)=>a.nextDue-b.nextDue)[0];
      if(stop)fail('A local plan falls due in '+(stop.nextDue-clockValue(state.clock))+' minutes. Advance only to that point, resolve it, then stop if a choice is reachable.','SCHEME_REVIEW_REQUIRED');
    }
    const stop=ctx.modern&&state.world.journey?accountOutdoorWait(state,event.minutes,event.shelterFactId):null;
    advanceTime(service, ctx, event.minutes);
    return record(ctx, args, { kind: 'time', minutes: event.minutes, description: event.description,...stop?.() }, 'time');
  }
  if (event.kind === 'news') {
    keys(event,['kind','id','sourceEventId','speakerId','statement','channel','factionId','locationId','arcQuestId'],['id','sourceEventId','speakerId','statement','channel','locationId']);
    const actor=actorById(state,event.speakerId),origin=state.world.events.find(e=>e.id===event.sourceEventId);
    need(safeId(event.id)&&actor&&actor.id!==state.character.id&&awake(actor)&&actor.locationId===event.locationId,'News requires an actual independent local speaker at its origin.');
    need(origin&&!origin.preparationOnly&&origin.kind!=='news'&&origin.at&&clockValue(origin.at)<=clockValue(state.clock),'News must derive from an actual past event. Never circulate a proposal, future plan or a chain of rumors.');
    if(event.arcQuestId!=null){
      const arc=state.known.quests.find(q=>q.id===event.arcQuestId);
      const ledger=state.world.living?.ledger?.find(row=>row.eventId===origin.id);
      const owner=ledger&&state.world.living.owners.find(o=>o.id===ledger.id);
      need(ctx.modern&&arc&&arc.status!=='declined'&&(!owner?.questId||owner.questId===arc.id)&&(!owner?.storyId||owner.storyId===arc.id)&&
        !['briefing','dispatch','quest'].includes(origin.kind)&&owner?.type!=='dispatch'&&
        !list(origin.audienceIds).includes(state.character.id)&&
        list(state.world.news).every(n=>n.sourceEventId!==origin.id||!n.arcQuestId||n.arcQuestId===arc.id),
        'Link fresh news to an established storyline. A repeated disclosure, refusal or delivery is not a new source.');
    }
    need(!list(state.world.news).some(r=>r.id===event.id||r.sourceEventId===event.sourceEventId&&r.speakerId===event.speakerId),'This report is already recorded.');
    need(text(event.statement,2000)&&['witness','dispatch','public-notice'].includes(event.channel),'Specify the report and how it reached the speaker.');
    const learned=actor.knowledge;
    const knows=list(learned).some(f=>f?.provenance?.requestId===origin.provenance?.requestId&&f?.provenance?.operationId===origin.provenance?.operationId);
    const owns=state.world.schemes.some(s=>s.actorId===actor.id&&s.provenance?.requestId===origin.provenance?.requestId&&s.provenance?.operationId===origin.provenance?.operationId);
    const witness=origin.kind==='dialogue'&&(origin.speakerId===actor.id||list(origin.audienceIds).includes(actor.id));
    need(replayingLegacy(ctx)?knows||owns:witness||(knows||owns)&&origin.provenance?.requestId&&origin.provenance?.operationId,
      'This speaker needs personal evidence of the originating event.');
    if(event.factionId!=null)need(safeId(event.factionId)&&actor.factionId===event.factionId,'A faction report needs established membership.');
    const news={...copy(event),at:copy(state.clock),certainty:'reported',provenance:provenance(ctx,args)};
    (state.world.news||=[]).push(news);
    return record(ctx,args,news,'news',{privateToDM:true});
  }
  if (event.kind === 'scheme') {
    keys(event, [...common, 'id', 'actorId', 'description', 'nextDue', 'status', 'expectedNextDue'], ['id', 'nextDue', 'status']);
    need(safeId(event.id) && ['waiting', 'resolved'].includes(event.status) && (event.nextDue === null || integer(event.nextDue)), 'Invalid independent plan cursor.');
    const scheme = state.world.schemes.find(row => row.id === event.id);
    if (scheme) { need(scheme.localFiction === true && scheme.resolver === 'open-dm', 'A source-owned plan must use its owning resolver.'); need(event.expectedNextDue === scheme.nextDue, 'The plan cursor changed.', 'STALE_STATE'); need(scheme.nextDue !== null && scheme.nextDue <= clockValue(state.clock), 'Cannot resolve a future independent event before fictional time reaches it.'); }
    else need(event.status === 'waiting' && actorById(state, event.actorId) && text(event.description, 6000), 'A new plan needs an actual independent actor and intention.');
    need(event.status !== 'waiting' || event.nextDue !== null && event.nextDue > clockValue(state.clock), 'The next independent review must follow current fictional time.');
    if(ctx.modern){
      need(scheme?(!event.actorId||event.actorId===scheme.actorId):event.actorId!==state.character.id,'The player cannot be assigned an independent scheme.');
      if(scheme){
        need(service.dueSchemes(state)[0]?.id===scheme.id,'Review the earliest due event first.','SCHEME_REVIEW_REQUIRED');
        need(text(event.description,6000),'Record what actually changed or why the independent plan was held.');
        need(event.status!=='resolved'||event.nextDue===null,'A resolved plan has no next review.');
      }
    }
    const recordData = { id: event.id, actorId: scheme?.actorId || event.actorId, description: event.description || scheme.description, status: event.status, nextDue: event.nextDue, localFiction: true, resolver: 'open-dm', provenance: provenance(ctx, args, true) };
    if (scheme&&ctx.modern)recordData.lastOutcome={at:copy(state.clock),due:scheme.nextDue,description:event.description,basis:args.basis};
    if (scheme) Object.assign(scheme, recordData); else state.world.schemes.push(recordData);
    return record(ctx, args, { kind: 'scheme', schemeId: event.id, status: event.status, nextDue: event.nextDue, summary: scheme ? 'A due independent plan was adjudicated at actual fictional time.' : 'An independent local intention was recorded, without preplaying its outcome.' }, 'scheme', { privateToDM: true, preparationOnly: !scheme });
  }
  fail('Unknown fiction record kind. Use the documented typed records.');
}

function setMoney(actor, value) { actor.currency = copperPurse(value); }
function knownRoll(ctx, id) { return ctx.evidence.rolls.find(roll => roll.id === id); }
function amountFromRolls(ctx, effect) {
  need(integer(effect.amount, 0, 10000), 'Invalid effect amount.');
  if (effect.rollIds != null) need(Array.isArray(effect.rollIds) && effect.rollIds.length <= 20 && new Set(effect.rollIds).size === effect.rollIds.length, 'Invalid or duplicate roll references.');
  if (effect.rollIds?.length) {
    const rolls = effect.rollIds.map(id => knownRoll(ctx, id)); need(rolls.every(Boolean), 'An effect cites an unexecuted die result.', 'DICE_EVIDENCE_REQUIRED');
    need([0, 0.5, 1, 2].includes(effect.multiplier ?? 1) && integer(effect.add ?? 0, -100, 100), 'Use bounded explicit roll arithmetic.');
    const amount = Math.max(0, Math.floor(rolls.reduce((sum, roll) => sum + roll.total, 0) * (effect.multiplier ?? 1)) + (effect.add ?? 0));
    need(effect.amount === amount, 'Effect amount differs from its genuine dice and declared arithmetic.');
  } else need(effect.multiplier == null && effect.add == null, 'Dice arithmetic requires actual roll receipts.');
  return effect.amount;
}
function publicItem(item) {
  // Custody preserves mechanics; private preparation remains in its owning record.
  const excluded = /^(private|secret|hidden|dmOnly|unrevealed|motive|knowledge|provenance)/i;
  const project = value => Array.isArray(value) ? value.map(project) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !excluded.test(key)).map(([key, child]) => [key, project(child)])) : value;
  const result = clearStorage(project(item));
  delete result.locationId; delete result.ownerId; delete result.discovered;
  return result;
}
function custodyAuthority(ctx, args, from, to, { itemId, quantity, amountCp, attemptId, objectId }) {
  if (!from || from.id === ctx.state.character.id) return;
  const agreement = ctx.state.world.localAgreements?.[`${from.id}:exchange`];
  if (agreement?.withId === to.id && agreement.sourceLocationId === currentLocation(ctx.state) && (itemId ? agreement.itemId === itemId && agreement.quantity === quantity : agreement.amountCp === amountCp)) {
    delete ctx.state.world.localAgreements[`${from.id}:exchange`]; return;
  }
  const attempt = list(ctx.state.world.attempts).find(row => row.id === attemptId && row.provenance?.requestId === ctx.request.requestId);
  need(attempt && attempt.actorId === to.id && [from.id, objectId].includes(attempt.subjectId) && attempt.outcome === 'succeeded' && attempt.rollIds.length > 0 && attempt.rollIds.every(id => knownRoll(ctx, id)), 'NPC property needs its exact actual exchange consent or a succeeded opposed attempt with real dice.');
}

function hasConcentrationTargets(state, owner) {
  const id = owner.concentration?.id || owner.concentration;
  return actors(state).some(target => list(target.effects).some(effect => effect.concentrationOwner === owner.id || !effect.concentrationOwner && id && effect.id === id) || list(target.conditions).some(condition => typeof condition !== 'string' && (condition.concentrationOwner === owner.id || !condition.concentrationOwner && id && condition.sourceEffectId === id)));
}
function finishConcentrationIfEmpty(state, owner) {
  if (owner?.concentration && !hasConcentrationTargets(state, owner)) owner.concentration = null;
}

async function effects(service, ctx, args) {
  const resolution = jsonData(args.effectsJson), state = ctx.state;
  keys(resolution, ['actorId', 'sourceId', 'castingClassId', 'castMode', 'elapsedMinutes', 'budget', 'effects'], ['actorId', 'budget', 'effects']);
  const cause = actorById(state, resolution.actorId);
  if(cause&&state.combat?.order[state.combat.index]?.id===cause.id)
    need(!state.combat.budgets[cause.id]?.moutherStart,'Use resolve_action turn-start before acting.');
  need(cause && present(state, cause), 'An actual present actor must cause this mechanical resolution.');
  need(Array.isArray(resolution.effects) && resolution.effects.length > 0 && resolution.effects.length <= 40, 'Supply the complete bounded effects of one resolution.');
  need(args.sourceRefs.length > 0, 'Read the applicable rule/feature before applying mechanical effects.', 'SOURCE_REQUIRED');
  let source = null;
  if (resolution.sourceId) { source = intrinsicSource(state, resolution.sourceId); need(source && resolution.sourceId.startsWith(`actor:${cause.id}:`), 'The actor does not possess that spell or feature.'); }
  need(resolution.elapsedMinutes == null || integer(resolution.elapsedMinutes, 1, 1440) && !state.combat, 'Casting time must be actual noncombat fictional minutes.');
  if(resolution.elapsedMinutes)assertClockAdvance(state,resolution.elapsedMinutes,ctx);
  need(resolution.castMode == null || ['standard', 'ritual'].includes(resolution.castMode), 'Invalid casting mode.');
  const legacy = legacyCombatReplay(ctx);
  need(['action', 'bonus', 'reaction', 'none'].includes(resolution.budget), 'Choose the actual action economy cost.');
  requireBudget(state, cause.id, resolution.budget, {legacy});
  if (resolution.budget !== 'none') need(legacy ? awake(cause) && !cause.conditions.some(row => ['incapacitated', 'stunned'].includes(typeof row === 'string' ? row : row.id || row.name)) : !incapacitated(cause), 'The actor is unable to perform an action or reaction.');
  const special=resolution.effects.filter(e=>e.kind==='hide'||e.kind==='dismount');
  let plan;
  if(special.length){
    need(ctx.tacticalVersion>=9&&special.length===1&&Object.keys(resolution).length===3&&cause===state.character&&state.combat,
      'Use a separate player combat resolution with a verified screen or mount.');
    const step=special[0];
    if(step.kind==='hide'){
      keys(step,['kind','actorId','targetId','screen'],['kind','actorId','targetId','screen']);
      need(resolution.effects.length===1,'Resolve Hide separately before the attack.');
      plan=prepareHide(service,ctx,cause.id,resolution.budget,step);
    }else{
      keys(step,['kind','actorId'],['kind','actorId']);
      need(resolution.budget==='none'&&step===resolution.effects[0]&&resolution.effects.slice(1).every(e=>e.kind==='position'&&e.actorId===cause.id&&(!e.mode||e.mode==='walk')),
       'Dismount first. Only the player’s own walk may follow it.');
    }
  }
  if(ctx.tacticalVersion>=9&&state.combat&&cause===state.character){
    for(const e of resolution.effects)if(e.kind==='effect'&&!e.remove&&e.actorId===cause.id){
      need(!/^(?:hidden\b|cunning action.{0,5}hide\b|hide$|dismounted\b)/i.test(e.name?.trim()||''),
        'Use the typed hide or dismount effect. Never simulate its cost or advantage with a descriptive effect.');
    }
  }
  const playerChoice = cause.id === state.character.id || resolution.effects.some(effect => effect.fromId === state.character.id || effect.actorId === state.character.id && (effect.kind === 'equipment' || effect.kind === 'storage' || effect.kind === 'position' && (effect.mode || 'walk') === 'walk' || effect.kind === 'resource' && effect.delta < 0));
  if (playerChoice) await authorize(service, ctx, args, 'mechanical-resolution', 'Resolve the player’s explicitly chosen action or spending and its complete costs/effects using these rules. Independent NPC outcomes are not additional player choices.'+
    (plan?' Check permission to attempt Hide using the stated action budget. The engine decides success. '+(plan.prior?
      'A verified prior Stealth roll of '+plan.prior.die.total+' against '+plan.dc+' is already recorded. Resume only the authorized attempt without rerolling.':'The check is rolled after permission.'):''),
    resolution, state.character.id);
  if(!legacy)checkSpellSource(resolution,args.sourceRefs);
  const owner=source && /^actor:(.+):(spell|feature|resource):([^:]+)$/.exec(resolution.sourceId);
  if(source&&!legacy)need(owner && owner[1]===cause.id,'Use the actual actor’s spell or feature.');
  const isSpell = legacy ? Boolean(source && resolution.sourceId.includes(':spell:')) : owner?.[2]==='spell';
  if (isSpell) {
    need(!rage(cause),'Cannot cast spells during Rage.');
    need(cause.castingBlockedByArmor !== true && source.known !== false, 'This actor cannot currently cast the owned spell.');
    if(!legacy && !source.castingProfiles?.length && resolution.castingClassId)need(resolution.castingClassId===source.classId,'That class does not grant this spell.');
    if (source.castingProfiles?.length) {
      const profiles = source.castingProfiles.filter(profile => !resolution.castingClassId || profile.classId === resolution.castingClassId);
      need(profiles.length > 0, 'That class does not grant this spell.');
      const eligible = profiles.filter(profile => profile.prepared !== false || resolution.castMode === 'ritual' && profile.classId === 'wizard');
      need(eligible.length > 0, 'This casting profile has not prepared or learned the spell.');
      need(eligible.length === 1 || eligible.every(profile => profile.resourceId === eligible[0].resourceId && Boolean(profile.atWill) === Boolean(eligible[0].atWill) && Boolean(profile.ritualOnly) === Boolean(eligible[0].ritualOnly)), 'Select the actual casting class; these grants use different costs.');
      source = { ...source, ...eligible[0] };
    }
    if(!legacy){
      source=spellRules(source);
      service.checkComponents(state,cause,source);
    }
    const ritual = resolution.castMode === 'ritual';
    if (ritual) {
      const eligible = source.ritualOnly || source.ritualAllowed || source.ritual && ['wizard', 'cleric', 'druid', 'bard', 'artificer'].includes(source.classId || cause.class?.toLowerCase());
      const baseDuration = /^(\d+)\s+(minute|hour)/i.exec(String(source.castingTime || '')); const ritualMinutes = 10 + (baseDuration ? Number(baseDuration[1]) * (baseDuration[2].toLowerCase() === 'hour' ? 60 : 1) : 0);
      need(eligible && !state.combat && resolution.elapsedMinutes >= ritualMinutes && resolution.budget === 'none', 'An eligible ritual needs its actual extra casting time and cannot skip combat.');
    } else {
      need(source.ritualOnly !== true && (source.level === 0 || source.prepared !== false), 'This grant is ritual-only or unprepared.');
      const resourceId = source.resourceId || source.featureResource;
      if (legacy && resourceId) {
        const cost = source.resourceCost || source.featureUses || 1;
        need(integer(cost, 1, 1000) && resolution.effects.some(effect => effect.kind === 'resource' && effect.actorId === cause.id && effect.resourceId === resourceId && effect.delta === -cost), 'This spell grant needs its actual innate/feature resource cost.');
      } else if (legacy && source.level > 0 && !source.atWill) {
        const spend = resolution.effects.find(effect => effect.kind === 'resource' && effect.actorId === cause.id && effect.delta === -1 && (/^spellSlots[1-9]$/.test(effect.resourceId) || effect.resourceId === 'pactMagic'));
        need(spend, 'A leveled spell needs its actual casting resource cost.');
        const pool = cause.resources.find(row => row.id === spend.resourceId), level = pool?.slotLevel || pool?.level || Number(spend.resourceId.slice(-1));
        need(pool && level >= source.level, 'The selected slot cannot cast this spell.');
      }
    }
    const components = String(source.components || '');
    if (legacy && /\bV\b/.test(components)) need(cause.canSpeak !== false && !cause.conditions.some(row => ['silenced', 'silence'].includes(typeof row === 'string' ? row : row.id || row.name)), 'The spell needs an available verbal component.');
    if (!ritual && source.castingTime) {
      const casting = String(source.castingTime).toLowerCase();
      if (/bonus action/.test(casting)) need(resolution.budget === 'bonus', 'This source uses a bonus action.');
      else if (/reaction/.test(casting)) need(resolution.budget === 'reaction', 'This source uses a reaction.');
      else if (/\baction\b/.test(casting)) need(resolution.budget === 'action', 'This source uses an action.');
      const duration = /^(\d+)\s+(minute|hour)/.exec(casting);
      if (duration && (!legacy || duration[2]==='minute')) need(resolution.elapsedMinutes >= Number(duration[1])*(duration[2]==='hour'?60:1) && !state.combat, 'The spell needs its actual casting minutes.');
    }
    if (!legacy) {
      checkSpellBudget(state,cause.id,resolution.budget,source.level);
      const level=checkSpellCost(cause,source,resolution);
      // Validate the whole cast before changing the clock, HP or any pool.
      for(const effect of resolution.effects)if(effect.kind==='hp')amountFromRolls(ctx,effect);
      checkSpellEffects(service,ctx,cause,source,level,resolution.effects);
      if(cause.id===state.character.id && ['fire-bolt','shield'].includes(source.id) && !source.referenceOnly && source.supported!==false) {
        fail('Use resolve_action so the actual attack roll or pending Shield reaction is resolved.');
      }
      for(const effect of resolution.effects) {
        if(!['hp','condition','effect','position'].includes(effect.kind))continue;
        const target=actorById(state,effect.actorId);
        need(target && present(state,target),'An absent or unknown actor cannot be a spell target.');
        service.checkSpellTarget(state,cause,target,source);
        if(source.id==='magic-missile')need(!target.effects?.some(e=>e.id==='shield'),'Shield stops Magic Missile. Use resolve_action for a shielded target.');
        if(source.id==='misty-step'){
          need(target.id===cause.id && effect.kind==='position' && effect.mode==='teleport','Misty Step teleports only its caster.');
          service.checkMistyStep(state,cause,effect.after);
        }
        if(effect.kind==='hp')need(target.hp && target.hp.current===effect.before,'Known current HP is required before spell effects.','STALE_RESOURCE');
      }
    } else if (state.combat) {
      const budget = state.combat.budgets[cause.id];
      need(state.combat.order[state.combat.index]?.id !== cause.id || !budget.bonusSpell || source.level === 0 && resolution.budget === 'action', 'A bonus-action spell permits only an action cantrip on the same turn.');
      if (resolution.budget === 'bonus') need(!(budget.actionSpellLevel > 0) && !budget.reactionSpell, 'A leveled action/reaction spell already prevents a bonus-action spell on this turn.');
    }
  }
  if (resolution.elapsedMinutes) {
    checkSceneDuration(ctx,args,'');
    advanceTime(service, ctx, resolution.elapsedMinutes);
  }
  const results = [];
  let concentrationStarted = false;
  const startConcentration = id => {
    if (concentrationStarted) { need(cause.concentration?.operationId === args.operationId, 'Concentration ended during this resolution; do not restore it by adding another target.'); return; }
    if (cause.concentration) {
      need(typeof service.endConcentration === 'function', 'Concentration cleanup is unavailable.');
      service.endConcentration(state, cause);
    }
    cause.concentration = { id, sourceId: resolution.sourceId || null, operationId: args.operationId };
    concentrationStarted = true;
  };
  for (const effect of resolution.effects) {
    need(effect && text(effect.kind, 80), 'Every effect needs its typed kind.');
    const actor = effect.actorId ? actorById(state, effect.actorId) : null;
    if (effect.actorId) need(actor && present(state, actor), 'An absent or unknown actor cannot receive this local effect.');
    if (effect.kind === 'hide') {
      results.push(resolveHide(service,ctx,args,effect,plan));
    } else if (effect.kind === 'dismount') {
      results.push(dismount(state,actor,cause,ctx.tacticalVersion<10&&!!ctx.reviewAttempt?.replay));
    } else if (effect.kind === 'resource') {
      keys(effect, ['kind', 'actorId', 'resourceId', 'before', 'delta'], ['actorId', 'resourceId', 'before', 'delta']);
      const pool = actor.resources.find(row => row.id === effect.resourceId);
      need(pool && integer(effect.before, 0, pool.max) && pool.current === effect.before && integer(effect.delta, -1000, 1000) && effect.delta !== 0 && integer(pool.current + effect.delta, 0, pool.max), 'Resource before-value, amount or capacity is invalid.', 'STALE_RESOURCE');
      need(effect.resourceId !== 'hitDice' && !/^hitDice:/.test(effect.resourceId), 'Use the verified rest/Hit Die resolver to preserve class pools.');
      need(activeResource(pool),'This archived resource is unavailable for play.');
      if (effect.delta < 0 && typeof service.spend === 'function') service.spend(actor, pool.id, -effect.delta, state); else pool.current=resourceDelta(pool,effect.delta).current;
      results.push({ kind: 'resource', actorId: actor.id, resourceId: pool.id, before: effect.before, after: pool.current });
    } else if (effect.kind === 'hp') {
      keys(effect, ['kind', 'actorId', 'before', 'mode', 'amount', 'damageType', 'rollIds', 'multiplier', 'add'], ['actorId', 'before', 'mode', 'amount']);
      need(actor.hp && actor.hp.current === effect.before, 'Current known HP is required; never invent unknown HP.', 'STALE_RESOURCE');
      need(['damage', 'healing', 'temporary'].includes(effect.mode), 'Invalid HP effect mode.');
      if(effect.mode==='healing')need(actor.dead!==true&&(actor.deathSaves?.failures||0)<3,'Ordinary healing cannot revive a dead actor. Use an eligible revival method and the selected revival rules.');
      const amount = amountFromRolls(ctx, effect);
      if (effect.mode === 'damage') { need(text(effect.damageType, 60), 'Damage needs its actual type.'); need(typeof service.damage === 'function', 'Damage/concentration mechanics are unavailable.'); const previousOperation = ctx.openDMOperationId; ctx.openDMOperationId = `${args.operationId}-effect-${results.length}`; try { results.push({ kind: 'hp', actorId: actor.id, before: effect.before, ...service.damage(ctx, ctx.openDMOperationId, actor, amount, effect.damageType) }); } finally { ctx.openDMOperationId = previousOperation; } }
      else {
        if(effect.mode==='temporary')actor.hp.temp=Math.max(actor.hp.temp||0,amount);
        else {
          actor.hp.current=Math.min(actor.hp.max,actor.hp.current+amount);
          if(effect.before===0 && actor.hp.current>0){
            if(!legacy)recoverFromZero(actor);
            else {
              actor.conditions=actor.conditions.filter(condition=>(typeof condition==='string'?condition:condition.id||condition.name)!=='unconscious');
              actor.deathSaves={successes:0,failures:0};
            }
          }
        }
        results.push({kind:'hp',actorId:actor.id,before:effect.before,after:actor.hp.current,temporary:actor.hp.temp||0,mode:effect.mode});
      }
      if(!legacy&&effect.rollIds?.length)results.at(-1).rollIds=copy(effect.rollIds);
    } else if (effect.kind === 'condition') {
      if((!ctx.reviewAttempt?.replay || ctx.reviewAttempt.failureCode) && effect.add && /^dodg(?:e|ing)$/i.test(String(effect.name).trim()))
        need(false,'Use resolve_action with actionId "dodge" for a player or npc_turn dodge for an NPC. A condition label does not implement Dodge.');
      const expiry=turnExpiry(state,effect);
      keys(effect, ['kind', 'actorId', 'name', 'add', 'durationMinutes', 'concentration', 'until', 'turnActorId'], ['actorId', 'name', 'add']);
      need(text(effect.name, 100) && typeof effect.add === 'boolean' && (effect.durationMinutes == null || integer(effect.durationMinutes, 0, 525600)) && (effect.concentration == null || typeof effect.concentration === 'boolean'), 'Invalid condition.');
      need(effect.name.toLowerCase()!=='exhaustion','Use the leveled exhaustion and recovery rules.');
      const matches = condition => (typeof condition === 'string' ? condition : condition.id || condition.name) === effect.name;
      const allowed = !list(actor.conditionImmunities).includes(effect.name);
      if (effect.add && allowed) {
        if (effect.concentration) startConcentration(`condition-${args.operationId}`);
        // Identical conditions from separate causes do not stack mechanically,
        // but their lifetimes remain independent when one caster stops.
        const has = actor.conditions.some(condition => matches(condition) && (!effect.concentration || typeof condition !== 'string' && condition.concentrationOwner === cause.id && condition.sourceOperation === args.operationId));
        if (!has) actor.conditions.push(effect.durationMinutes == null && !effect.concentration && !effect.until ? effect.name : { id: effect.name, name: effect.name, ...expiry, ...(effect.durationMinutes == null ? {} : { expiresAt: clockValue(state.clock) + effect.durationMinutes }), sourceOperation: args.operationId, ...(effect.concentration ? { concentrationOwner: cause.id, sourceEffectId: cause.concentration.id } : {}) });
      }
      if (!effect.add) {
        const removed = actor.conditions.filter(condition => matches(condition) && (!effect.concentration || typeof condition !== 'string' && condition.concentrationOwner === cause.id));
        actor.conditions = actor.conditions.filter(condition => !removed.includes(condition));
        for (const ownerId of new Set(removed.map(condition => typeof condition === 'string' ? null : condition.concentrationOwner).filter(Boolean))) finishConcentrationIfEmpty(state, actorById(state, ownerId));
      }
      if(effect.add&&effect.name==='unconscious'&&actor.conditions.some(x=>(x.kind||x.id||x.name||x)==='unconscious'))clearRage(actor);
      results.push({ kind: 'condition', actorId: actor.id, name: effect.name, applied: effect.add && !list(actor.conditionImmunities).includes(effect.name) });
    } else if (effect.kind === 'effect') {
      if((!ctx.reviewAttempt?.replay || ctx.reviewAttempt.failureCode) && !effect.remove && [effect.id,effect.name].some(v=>/^dodg(?:e|ing)$/i.test(String(v).trim())))
        need(false,'Use resolve_action with actionId "dodge" for a player or npc_turn dodge for an NPC. Dodge costs an action and expires on the next turn.');
      need(!(effect.concentration&&rage(cause)),'Cannot concentrate during Rage.');
      const expiry=turnExpiry(state,effect);
      keys(effect, ['kind', 'actorId', 'id', 'name', 'description', 'durationMinutes', 'concentration', 'remove', 'until', 'turnActorId'], ['actorId', 'id', 'concentration']);
      need(safeId(effect.id) && typeof effect.concentration === 'boolean' && (effect.durationMinutes == null || integer(effect.durationMinutes, 0, 525600)), 'Invalid ongoing effect.');
      if (effect.remove) { const removed = actor.effects.find(row => row.id === effect.id); need(removed, 'The ongoing effect does not exist.'); actor.effects = actor.effects.filter(row => row.id !== effect.id); const owner = removed.concentrationOwner ? actorById(state, removed.concentrationOwner) : actor; if (removed.concentrationOwner || owner?.concentration?.id === effect.id || owner?.concentration === effect.id) finishConcentrationIfEmpty(state, owner); }
      else { need(text(effect.name, 200) && text(effect.description, 5000), 'Describe the actual ongoing effect.'); if (effect.concentration) startConcentration(effect.id); need(!actor.effects.some(row => row.id === effect.id), 'Describe a new nonduplicate ongoing effect.'); actor.effects.push({ id: effect.id, name: effect.name, description: effect.description, ...expiry, ...(effect.durationMinutes == null ? {} : { expiresAt: clockValue(state.clock) + effect.durationMinutes }), ...(effect.concentration ? { concentrationOwner: cause.id } : {}), sourceReferences: copy(args.sourceRefs), sourceOperation: args.operationId }); }
      results.push({ kind: 'effect', actorId: actor.id, id: effect.id, removed: Boolean(effect.remove) });
    } else if (effect.kind === 'position') {
      keys(effect, ['kind', 'actorId', 'before', 'after', 'mode'], ['actorId', 'before', 'after']);
      const marker = state.scene.markers.find(row => row.id === actor.id), current = actor.position || marker;
      // The grid uses map units horizontally. Marker elevation is already in feet.
      const climb = ctx.spiderClimb && state.combat && marker && actor===cause &&
        (effect.mode||'walk')==='walk' && spider(state,actor) && actor.features?.some(f=>f.name==='Spider Climb');
      const vertical = climb && (Object.hasOwn(effect.before||{},'z') || Object.hasOwn(effect.after||{},'z'));
      const fields = vertical ? ['x','y','z'] : ['x','y'];
      for (const point of [effect.before, effect.after]) {
        keys(point, fields, fields);
        need(fields.every(k=>Number.isFinite(point[k])&&Math.abs(point[k])<=100000),'Invalid tactical position.');
      }
      if(climb){
        need(!incapacitated(actor)&&marker.x===current.x&&marker.y===current.y&&
          (current.z==null||marker.z==null||current.z===marker.z),'Verify the current spider position and movement.');
        const height=marker.z??current.z??0;
        if(vertical)need(effect.before.z===height&&effect.after.z>=0,'Verify the current height and climbing surface.','STALE_STATE');
        else if(marker.z!=null||current.z!=null)effect.after.z=height;
      }
      need(current && current.x === effect.before.x && current.y === effect.before.y, 'Actual known tactical before-position is required.', 'STALE_STATE');
      const mode = effect.mode || 'walk', scale = state.scene.coordinateScale || state.scene.feetPerCell;
      need(['walk', 'forced', 'teleport'].includes(mode) && state.scene.approximate === false && Number.isFinite(scale) && scale > 0, 'Exact tactical movement needs verified map scale and coordinates.');
      const horizontal = Math.max(Math.abs(effect.after.x - effect.before.x), Math.abs(effect.after.y - effect.before.y)) * scale;
      const distance = vertical ? Math.max(horizontal,Math.abs(effect.after.z-effect.before.z)) : horizontal;
      need(distance > 0, 'Position must actually change.');
      if (mode !== 'walk') need(source, 'Forced or teleport movement needs the actor’s actual sourced spell/feature.');
      if (mode === 'walk') {
        need(!actor.conditions.some(row => ['grappled', 'restrained', 'paralyzed', 'unconscious', 'petrified', 'stunned'].includes(typeof row === 'string' ? row : row.id || row.name)), 'The actor cannot currently walk.');
        const step = state.scene.gridSize || 1, steps = Math.ceil(Math.max(Math.abs(effect.after.x - effect.before.x), Math.abs(effect.after.y - effect.before.y)) / step);
        const ground=moutherTerrain(ctx,state);
        let difficultSteps = 0;
        for (let n = 1; n <= steps; n++) { const x = effect.before.x + (effect.after.x - effect.before.x) * n / steps, y = effect.before.y + (effect.after.y - effect.before.y) * n / steps; need(!list(state.scene.blockedCells).some(cell => cell.x === x && cell.y === y) && !list(state.scene.solidAreas).some(area => x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height), 'Walking cannot pass through blocked space.'); if(ground({x,y,z:effect.after.z??effect.before.z})||list(state.scene.difficultCells).some(cell => cell.x === x && cell.y === y))difficultSteps++; }
        if ((ctx.tacticalVersion>=11||ctx.tacticalVersion===10&&!ctx.reviewAttempt?.replay) && state.combat && actor.id===state.character.id) {
          let prev=effect.before;
          for(let n=1;n<=steps;n++){
            const point={x:effect.before.x+(effect.after.x-effect.before.x)*n/steps,y:effect.before.y+(effect.after.y-effect.before.y)*n/steps,z:(effect.before.z||0)+((effect.after.z||0)-(effect.before.z||0))*n/steps};
            service.checkPlayerExit(ctx,prev,point);prev=point;
          }
        }
        const extra=ctx.moutherTurns?difficultSteps/steps:Number(difficultSteps>0);
        const cost = distance * (1 + extra + Number(actor.conditions.some(row => (typeof row === 'string' ? row : row.id || row.name) === 'prone')));
        if (state.combat) { const budget = state.combat.budgets?.[actor.id]; need(state.combat.order[state.combat.index]?.id === actor.id && budget?.movement >= cost, 'The actual turn movement budget is insufficient.'); budget.movement -= cost; }
      }
      actor.position = copy(effect.after); if (marker) Object.assign(marker, effect.after);
      results.push({ kind: 'position', actorId: actor.id, position: copy(effect.after) });
    } else if (effect.kind === 'transfer') {
      keys(effect, ['kind', 'fromId', 'toId', 'itemId', 'quantity', 'before', 'attemptId'], ['fromId', 'toId', 'itemId', 'quantity', 'before']);
      const from = actorById(state, effect.fromId), to = actorById(state, effect.toId);
      need(from && to && from.id !== to.id && present(state, from) && present(state, to), 'Transfer requires actual present holders.');
      const item = list(from.inventory).find(row => row.id === effect.itemId);
      need(item && item.quantity === effect.before && integer(effect.quantity, 1, item.quantity) && item.custodyUncertain !== true && item.available !== false, 'Actual owned item quantity is unavailable.', 'STALE_RESOURCE');
      need(!storageIndex(from).children.get(item.id)?.length,'Unpack the contents before transferring a container.');
      custodyAuthority(ctx, args, from, to, effect);
      item.quantity -= effect.quantity;
      const destination=storageIndex(to);
      let received = list(to.inventory).find(row => !destination.parent(row) && (row.definitionId || row.id) === (item.definitionId || item.id) && row.name === item.name && !row.equipped);
      if (received) received.quantity += effect.quantity; else { received = { ...publicItem(item), id: `${item.id}-received-${createHash('sha256').update(args.operationId).digest('hex').slice(0, 8)}`, definitionId: item.definitionId || item.id, name: item.name, description: item.publicDescription || item.description || '', quantity: effect.quantity, equipped: false, custody: 'carried', holder: to.name, sourceReferences: copy(item.sourceReferences || args.sourceRefs) }; (to.inventory ||= []).push(received); }
      results.push({ kind: 'transfer', fromId: from.id, toId: to.id, itemId: received.id, quantity: effect.quantity });
    } else if (effect.kind === 'pickup') {
      keys(effect, ['kind', 'objectId', 'toId', 'quantity', 'before', 'attemptId'], ['objectId', 'toId', 'quantity', 'before']);
      const object = list(state.world.objects).find(row => row.id === effect.objectId), to = actorById(state, effect.toId);
      need(object && object.discovered === true && object.locationId === currentLocation(state) && to && present(state, to) && object.quantity === effect.before && integer(effect.quantity, 1, object.quantity), 'An actually discovered available object and holder are required.', 'STALE_RESOURCE');
      if (object.ownerId && object.ownerId !== to.id) custodyAuthority(ctx, args, actorById(state, object.ownerId), to, { ...effect, itemId: object.id });
      object.quantity -= effect.quantity;
      const receiving=storageIndex(to);
      let item = list(to.inventory).find(row => !row.equipped && !receiving.parent(row) && row.definitionId === object.id); if (item) item.quantity += effect.quantity; else { item = { ...publicItem(object), id: `${object.id}-carried`, definitionId: object.id, name: object.name, description: object.description, quantity: effect.quantity, equipped: false, custody: 'carried', holder: to.name, sourceReferences: copy(object.sourceReferences) }; (to.inventory ||= []).push(item); }
      results.push({ kind: 'pickup', objectId: object.id, itemId: item.id, quantity: effect.quantity, toId: to.id });
    } else if (effect.kind === 'currency') {
      keys(effect, ['kind', 'fromId', 'toId', 'amountCp', 'beforeCp', 'attemptId'], ['fromId', 'toId', 'amountCp', 'beforeCp']);
      const from = actorById(state, effect.fromId), to = actorById(state, effect.toId); need(from && to && from.id !== to.id && present(state, from) && present(state, to), 'Payment requires actual present holders.');
      if(!state.sourceImport&&from===state.character)need(!offeredTitles(state).some(t=>t.sellerId===to.id&&t.priceCp===effect.amountCp),
        'A title offer must use record_fiction deed. It handles both purses and registration together.');
      const available = money(from), received = money(to); need(available === effect.beforeCp && integer(effect.amountCp, 1, available), 'Payment must use the exact finite current purse.', 'STALE_RESOURCE');
      custodyAuthority(ctx, args, from, to, effect);
      const debit = copperPurse(available - effect.amountCp), credit = copperPurse(received + effect.amountCp);
      from.currency = debit; to.currency = credit;
      results.push({ kind: 'currency', fromId: from.id, toId: to.id, amountCp: effect.amountCp });
    } else if (effect.kind === 'storage') {
      const fields=['kind','actorId','itemId','before','containerId'];
      keys(effect,fields,fields);
      need(actor===cause && awake(actor) && !state.combat,'Organize your own storage while able and outside combat.');
      const {goods,parent,children,bags,weight}=storageIndex(actor);
      const item=goods.find(i=>i.id===effect.itemId);
      const accessible=i=>i&&i.quantity>0&&i.available!==false&&!i.custodyUncertain&&!i.referenceOnly;
      need(accessible(item)&&!item.equipped&&parent(item)===effect.before,'Verify current storage, custody and equipment before packing.');
      need(effect.containerId!==effect.before,'The stack is already there.');
      const ancestry=id=>{
        const seen=new Set([item.id]),path=[];
        while(id!==null){
          const bag=bags.get(id);
          need(!seen.has(id)&&accessible(bag)&&bag.quantity===1,'Choose a single accessible owned container without a storage cycle.');
          seen.add(id);path.push(bag);id=parent(bag);
        }
        return path;
      };
      const old=ancestry(effect.before);
      for(const bag of ancestry(effect.containerId)){
        const limit=limitOf(bag);
        if(limit===null||old.includes(bag))continue;
        const load=weight([...(children.get(bag.id)||[]),item]);
        need(load!==null&&load<=limit,'Storage capacity would be exceeded or cannot be verified.');
      }
      clearStorage(item);
      item.container=effect.containerId;
      results.push(copy(effect));
    } else if (effect.kind === 'equipment') {
      keys(effect, ['kind', 'actorId', 'itemId', 'equipped', 'before'], ['actorId', 'itemId', 'equipped', 'before']);
      const item = list(actor.inventory).find(row => row.id === effect.itemId); need(item && item.quantity > 0 && Boolean(item.equipped) === effect.before && typeof effect.equipped === 'boolean', 'The actual equipment state changed.', 'STALE_STATE');
      need(!['armor', 'shield'].includes(item.kind) && !['armor', 'shield'].includes(item.category), 'Armor/shield donning needs its actual time and defense calculation through the equipment resolver.');
      if(effect.equipped)clearStorage(item);
      item.equipped = effect.equipped; results.push({ kind: 'equipment', actorId: actor.id, itemId: item.id, equipped: item.equipped });
    } else if (effect.kind === 'knowledge') {
      keys(effect, ['kind', 'actorId', 'text', 'certainty'], ['actorId', 'text', 'certainty']); need(text(effect.text, 6000) && ['observed', 'reported', 'inferred'].includes(effect.certainty), 'Record actual scoped knowledge, not omniscience.');
      need(present(state,actor), 'Choose an actual present recipient for this knowledge.');
      need(replayingLegacy(ctx)||(effect.certainty==='reported'?canHear(actor):aware(actor)),
        'A recipient needs an actual means to learn this fact. Record only what they could perceive.');
      if(actor.id===state.character.id&&effect.certainty==='observed'){
        const unsupported=missingTitle(ctx,effect.text);
        need(!unsupported,unsupported);
      }
      if (actor.id === state.character.id) state.known.facts.push({ ...factKey(ctx,args,results.length), text: effect.text, certainty: effect.certainty, sourceReferences: copy(args.sourceRefs) });
      else remember(actor, { text: effect.text, certainty: effect.certainty, provenance: provenance(ctx, args) });
      results.push({ kind: 'knowledge', actorId: actor.id, certainty: effect.certainty, ...(actor.id === state.character.id ? { description: effect.text } : { privateToDM: true }) });
    } else fail('Unknown mechanical effect kind. Use typed sourced effects, never an arbitrary patch.');
  }
  for (const actor of actors(state)) if (actor.concentration && (actor.hp?.current === 0 || list(actor.conditions).some(condition => ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(typeof condition === 'string' ? condition : condition.id || condition.name)))) {
    need(typeof service.endConcentration === 'function', 'Concentration cleanup is unavailable.');
    service.endConcentration(state, actor);
  }
  if (state.combat && resolution.budget !== 'none') { const budget = state.combat.budgets[cause.id]; consumeBudget(state,cause.id,resolution.budget,{legacy}); if (isSpell) { if (resolution.budget === 'bonus') budget.bonusSpell = true; if (resolution.budget === 'action') budget.actionSpellLevel = Math.max(budget.actionSpellLevel || 0, source.level || 0); if (resolution.budget === 'reaction' && state.combat.order[state.combat.index]?.id === cause.id) budget.reactionSpell = true; } }
  if(!legacy && results.some(row => row.kind==='hp'))service.maybeEndCombat?.(state,ctx);
  return record(ctx, args, { kind: 'mechanical-resolution', actorId: cause.id, sourceId: resolution.sourceId || null, budget: resolution.budget, effects: results, summary: 'The actual sourced mechanical effects and costs were applied.' }, 'mechanical-resolution', { privateToDM: results.every(row => row.privateToDM) });
}

async function roll(service, ctx, args) {
  if(args.actorId===ctx.state.character.id&&args.sides===20)checkHideSequence(ctx,args.purpose);
  const actor = actorById(ctx.state, args.actorId);
  if(args.sides===20&&tiredRoll(actor,args.purpose==='attack'?'attack roll':args.purpose,null)&&args.mode!=='disadvantage'){
    const cancel=args.mode==='advantage';
    args={...args,mode:cancel?'normal':'disadvantage',count:cancel?1:2};
  }
  need(actor && text(args.purpose, 140) && integer(args.sides, 2, 1000) && integer(args.count, 1, 20) && integer(args.modifier, -100, 200) && (args.dc === null || integer(args.dc, 0, 200)), 'Invalid actual dice specification.');
  need(['normal', 'advantage', 'disadvantage'].includes(args.mode) && ['public', 'dm'].includes(args.visibility), 'Invalid dice mode/visibility.');
  need(args.mode === 'normal' || args.sides === 20 && args.count === 2, 'Advantage/disadvantage requires exactly two d20 faces.');
  if (actor.id === ctx.state.character.id) { need(args.visibility === 'public', 'Player dice must be visible.'); await authorize(service, ctx, args, 'player-attempt', 'Roll for the actual attempted action, with the stated check and stakes; this authorizes no extra action or spending.', { purpose: args.purpose, sides: args.sides, count: args.count, modifier: args.modifier, dc: args.dc, mode: args.mode }, actor.id); }
  const operationId = `dm-roll-${createHash('sha256').update(args.operationId).digest('hex').slice(0, 32)}`, purpose = `purpose-${createHash('sha256').update(args.purpose).digest('hex').slice(0, 32)}`;
  const spec = { actorId: actor.id, purpose, originalPurpose: args.purpose, sides: args.sides, count: args.count, modifier: args.modifier, dc: args.dc, mode: args.mode, visibility: args.visibility, basis: args.basis, sourceRefs: copy(args.sourceRefs) };
  const semantic = createHash('sha256').update(JSON.stringify({ actorId: actor.id, purpose: args.purpose.toLowerCase().trim() })).digest('hex');
  const semanticId = `dm-roll-purpose:${semantic}`;
  const previous = service.store.receipts(ctx.id, ctx.request.requestId).find(row => row.operationId === semanticId)?.result;
  if (previous) need(previous.operationId === operationId && isDeepStrictEqual(previous.spec, spec), 'This question already has a fixed roll identity and specification. Do not reroll it.', 'ROLL_IDENTITY_CHANGED');
  else service.store.receipt(ctx.id, ctx.request.requestId, semanticId, { actorId: actor.id, purpose }, () => ({ operationId, spec: copy(spec) }));
  let supplied = null;
  if (actor.id === ctx.state.character.id && !ctx.state.authority.delegateDice) {
    supplied = service.store.receipts(ctx.id, ctx.request.requestId).find(row => row.operationId === `player-input:${operationId}:${purpose}`)?.result.faces;
    if (!supplied) throw Object.assign(new Error(`Player roll required: ${args.purpose}, ${args.count}d${args.sides}${args.modifier >= 0 ? '+' : ''}${args.modifier}${args.dc === null ? '' : `, DC ${args.dc}`}${args.mode === 'normal' ? '' : ` with ${args.mode}`}. Reply with your actual die faces in chat.`), { code: 'PLAYER_ROLL_REQUIRED', details: { operationId, purpose, originalPurpose: args.purpose, sides: args.sides, count: args.count, modifier: args.modifier, dc: args.dc, ...(args.mode === 'normal' ? {} : { mode: args.mode }) } });
    need(supplied.length === args.count && supplied.every(face => integer(face, 1, args.sides)), 'Player dice do not match the actual pending roll.');
  }
  const result = service.store.receipt(ctx.id, ctx.request.requestId, `dice:${operationId}:${purpose}`, spec, () => { const faces = supplied ? copy(supplied) : Array.from({ length: args.count }, () => randomInt(1, args.sides + 1)); const total=rollTotal(faces,args.sides,args.mode,args.modifier); return { id: `${operationId}:${purpose}`, ...spec, faces, total, source: supplied ? 'player_reported' : 'node_crypto_randomInt', ...(args.dc === null ? {} : { success: total >= args.dc }) }; });
  if (!ctx.evidence.rolls.some(row => row.id === result.id)) ctx.evidence.rolls.push(copy(result));
  return { ok: true, ...copy(result), privateToDM: args.visibility === 'dm' };
}

export async function executeDMAdjudication(service, ctx, name, args) {
  assertDomainDecision(ctx,name);
  need(DM_ADJUDICATION_TOOLS.some(tool => tool.name === name), 'Unknown adjudication tool.');
  need(!ctx.ooc, 'Reference/OOC discussion cannot create gameplay events.');
  need(safeId(args.operationId) && text(args.basis, 8000), 'An actual bounded basis and stable operation identity are required.');
  const refs = validateReferences(ctx, args.sourceRefs);
  const normalized = { ...args, sourceRefs: refs };
  ctx.evidence.operations ||= []; ctx.evidence.outcomes ||= []; ctx.evidence.rolls ||= []; ctx.evidence.sources ||= [];
  const before = { state: copy(ctx.state), evidence: copy(ctx.evidence), changed: ctx.changed, performed: ctx.performed };
  try {
    if (name === 'record_fiction') return await fiction(service, ctx, normalized);
    if (name === 'apply_effects') return await effects(service, ctx, normalized);
    return await roll(service, ctx, normalized);
  } catch (error) { ctx.state = before.state; ctx.evidence = before.evidence; ctx.changed = before.changed; ctx.performed = before.performed; throw error; }
}
