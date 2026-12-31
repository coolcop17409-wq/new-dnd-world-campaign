import {advancedCompanions} from './companions.mjs';
import {isValenthia} from './valenthia.mjs';
import {advanceImportedParty} from './source-party-level.mjs';
import {planLevel} from './level-compiler.mjs';
import {mergeLevel} from './level-merge.mjs';
import {mergeSourceLevel,hasSourceLevels} from './source-level.mjs';
import {authorizeDMOperation} from './dm-authority.mjs';
import {advancementInquiry,dueAward,mentionsAdvancement,visibleAward} from './milestone-review.mjs';

const copy = structuredClone;
function need(ok, message) {
  if (!ok) throw Object.assign(new Error(message), {code:'INVALID_ACTION'});
}

export const supportsLevels = (state, catalog) =>
  !!(catalog && (state.sourceImport ? hasSourceLevels(state) : state.initialization?.characterChoices));

function tool(name, description, properties) {
  return {type:'function',name,description,strict:true,parameters:{
    type:'object',properties,required:Object.keys(properties),additionalProperties:false
  }};
}
const selection = {
  targetLevel:{type:'integer',description:'Absolute new total character level, exactly current + 1.'},
  classId:{type:'string',description:'Class gaining one level. Use the new class for an explicitly chosen multiclass entry.'},
  learnSpells:{type:'array',items:{type:'string'},description:'New spells and cantrips by name or catalogue ID. [] if none.'},
  optionsJson:{type:['string','null'],description:'Usually null. JSON with optional subclassId, hpGain (actual player-reported die face before modifiers), replaceSpells:[{from,to}], prepareSpells:[names], choices:{groupId:[optionIds],asi:{kind:"ability",increases:{cha:2}} or {kind:"feat",featId}}. Never send a character or computed stats.'}
};
const operationId = {type:'string',description:'Stable operation identity.'};
export const LEVEL_TOOLS = [
  tool('preview_level_up','Read next-level requirements or check a proposed selection. No effect. Only ask about missing choices.',selection),
  tool('apply_level_up','Apply an earned or previously confirmed milestone to this sheet now. Requires actual player choices. No rest, scene change or time cost.',{
    operationId,...selection,basis:{type:'string',description:'Actual earned milestone or accepted prior advancement and source of player choices.'}
  }),
  tool('adopt_milestones','Record an explicit choice of milestone leveling without granting a level.',{operationId})
];
export const LEVEL_GUIDE = [
  'The saved character is authoritative. Milestone advancement is supported here. Record an explicit switch with adopt_milestones or as part of apply_level_up.',
  'At an announced milestone, preview_level_up if needed. Carry choices across replies only after that offer. Ask only for decisions still missing. Follow the current HP method unless the player changes it. Never invent or reroll a die.',
  'For an explicit multiclass choice, preview the new class at total level + 1. Check the returned ability requirements for current and new classes before asking for features or spells. Class level starts at 1. Keep existing equipment and saves. If ineligible, explain the exact missing scores and leave the award available.',
  'When offering skills, tools, languages or expertise, use preview_level_up. The app appends marked proficiencies and selections to pending previews. Ask only for remaining picks and present available options. A proficient skill is eligible for expertise unless blocked.',
  'Once the player makes the last choice for an announced award, call apply_level_up immediately. A preview, request or retrospective estimate cannot create an award. No extra confirmation, download, refresh, rest or repeated adventure.',
  'Use finish_turn changed=true after success. Preserve the in-world pause on a sheet-only change. Report only the returned level and gains. A preview, proposal, or prose alone never grants a level. Do not choose player options.'
].join(' ');

export function levelContext(state) {
  const build = state.progression?.characterChoices ?? state.initialization?.characterChoices;
  return {
    mode:state.progression?.mode ?? 'unselected', level:state.character.level,
    ...(state.sourceImport?{imported:true,classLevels:state.character.classLevels,abilities:state.character.abilities}:{}),
    hpMethod:isValenthia(state)?'fixed':state.progression?.last?.hpMethod ?? build?.hpMethod ?? 'fixed',
    ...(state.progression?.last ? {last:state.progression.last} : {})
  };
}

function parseChanges(args) {
  let options = {};
  if (args.optionsJson !== null) {
    need(args.optionsJson.length <= 12000,'The level choices are too large.');
    try { options = JSON.parse(args.optionsJson); } catch { need(false,'Check the level choices JSON.'); }
    need(options && Object.getPrototypeOf(options) === Object.prototype &&
      !Object.hasOwn(options,'classId') && !Object.hasOwn(options,'learnSpells'),'Use the dedicated class and spell fields.');
  }
  return {...options,classId:args.classId,learnSpells:args.learnSpells};
}

function preview(plan) {
  const {groups,asi,subclasses,spells} = plan.requirements;
  // Bound the preview to the next decisions and keep it out of the character record.
  return {ready:plan.ready,summary:plan.summary,issues:plan.issues.slice(0,16),
    requirements:{spells,subclasses,asi,groups:groups.map(({id,label,count,selected,optional,exact,options,unavailable})=>({
      id,label,count,selected,optional,exact,remaining:Math.max(0,count-selected.length),
      options:[...options,...(unavailable||[])].filter((o,i)=>i<80||o.training?.labels.length)
        .map(({id,name,label,training})=>({id,name:name||label,training}))
    }))}};
}

export function advance(state, plan, requestId, changes, catalog) {
  let character;
  try { character = state.sourceImport ? mergeSourceLevel(state,plan) : mergeLevel(state,plan); }
  catch (error) {
    if (error.code !== 'LEVEL_DRIFT') throw error;
    need(false,error.message);
  }
  if(isValenthia(state))need(changes.hpGain==null&&plan.summary.hpMethod==='fixed','Use fixed class HP for this campaign.');
  const companions=state.sourceImport?advanceImportedParty(state,character.level,catalog):advancedCompanions(state,character.level,catalog);
  const last = {...plan.summary, requestId, ...(changes.hpGain != null ? {reportedHitDie:changes.hpGain} : {})};
  if(state.sourceImport&&companions.length)last.companions=companions.map(({next,gains})=>({id:next.id,level:next.level,...gains}));
  const previousResources=state.character.resources;
  const award=dueAward(state);
  if(award){
    award.appliedBy=requestId;
    last.earnedBy=award.requestId;
  }
  state.character = character;
  for(const {actor,next} of companions)Object.assign(actor,next);
  state.progression = {...state.progression,mode:'milestone',characterChoices:copy(plan.choices),...(plan.sourcePin?{sourcePin:copy(plan.sourcePin)}:{}),last};
  return {kind:'level-up',...last,hp:copy(character.hp),resources:character.resources
    .filter(pool=>previousResources.find(row=>row.id===pool.id)?.max !== pool.max)
    .map(({id,name,current,max})=>({id,name,current,max}))};
}

export async function executeLevel(service, ctx, name, args) {
  const {state,base,request,evidence} = ctx;
  need(supportsLevels(state,service.characterCatalog),'This campaign has no supported local character build.');
  const adopting = name === 'adopt_milestones';
  const review = name === 'preview_level_up';
  let changes, plan;
  if (adopting) {
    if (state.progression?.mode === 'milestone') return {ok:true,unchanged:true,mode:'milestone'};
  } else {
    need(args.targetLevel === state.character.level + 1 && args.targetLevel <= 20,
      'Current level is '+state.character.level+'. Only the next level can be applied. Do not repeat an award.');
    changes = parseChanges(args);
    plan = planLevel(state,service.characterCatalog,changes);
    if (review) return JSON.parse(JSON.stringify(preview(plan)));
    // A prose basis cannot bypass the ledger, even on a fresh import.
    // Explicit owner corrections and old confirmed exchanges use their
    // separate recovery path, never a DM-created award.
    const tracked=ctx.reviewMilestones>=2;
    if(dueAward(state))need(visibleAward(state).levelOffer,
      'Keep the earned milestone for the next safe pause. No level choices are queued.');
    else need(!state.initialization?.firstAdventure&&!tracked,
      'No confirmed award is waiting. No level choices are queued. Explain the unmet requirements.');
    need(state.character.level === base.character.level,'Only one level may be gained in one reply.');
    need(args.basis.trim() && args.basis.length <= 1500,'Identify the actual milestone and player choices.');
    need(plan.ready,plan.issues.slice(0,5).map(issue=>issue.message).join(' '));
    if (changes.hpGain != null) {
      const face = changes.hpGain;
      const last = service.store.history(ctx.id,1).at(-1);
      const prompt = last?.role==='assistant' && /\b(?:hit die|hit points?|hp)\b/i.test(last.content);
      const reported = new RegExp('\\b(?:rolled|roll(?:ed)? (?:a |an )?d\\d+|hit die|hp roll|hp die|hit point roll)\\s*(?:was|is|of|a|an|:|=)?\\s*'+face+'\\b','i');
      need(reported.test(request.input) || (prompt && request.input.trim()===String(face)),
        'Please report the actual Hit Die face for this level or choose fixed HP. The level number is not a roll.');
    } else if (levelContext(state).hpMethod==='manual') {
      need(/\b(?:fixed|average)\b/i.test(request.input),'Use the player’s reported Hit Die result or ask for their fixed HP choice.');
    }
  }
  const kind = adopting ? 'adopt-milestones' : 'level-up';
  await authorizeDMOperation(service,ctx,{
    operationId:args.operationId,kind,actorId:state.character.id,
    summary:adopting ? 'The player explicitly chooses to use milestone leveling. No award.' :
      'Apply this earned level now. Verify the class, exact spell and other choices against actual player messages, including any reported Hit Die. No inferred choices. Current HP method '+levelContext(state).hpMethod+'. Basis: '+args.basis,
    changes:adopting ? {mode:'milestone'} : {mode:'milestone',...changes,summary:plan.summary},sourceRefs:[]
  });
  if (adopting) state.progression = {...state.progression,mode:'milestone'};
  const outcome = adopting ? {kind,mode:'milestone'} : advance(state,plan,request.requestId,changes,service.characterCatalog);
  evidence.operations.push({operationId:args.operationId,kind,actorId:state.character.id,...(adopting?{}:{basis:args.basis,changes})});
  evidence.outcomes.push(outcome);
  ctx.changed = true;
  return {ok:true,...outcome};
}

export function onlyAdvancement(ctx) {
  return ctx.changed && ctx.evidence.operations.length > 0 &&
    ctx.evidence.operations.every(op=>op.kind==='level-up'||op.kind==='adopt-milestones');
}

// A narration draft cannot overrule the sheet. Give the DM a bounded chance
// to use the real tool or ask for outstanding choices before showing a result.
export function checkLevelDraft(ctx,text) {
  if (ctx.ooc && !(ctx.reviewMilestones>=2)) return null;
  const plain = text.replace(/[*_]/g,'').replace(/\s+/g,' ');
  const stale = /\b(?:sheet|application|app)\b.{0,80}\b(?:cannot|can't|can’t|unable|pending an update|doesn.t support)\b.{0,90}\b(?:level[- ]?up|leveling|advancement|upgrade)\b/i.test(plain);
  const award = /\b(?:your (?:advancement|level[- ]?up)(?: and spell choice)? (?:is|are|has been) (?:confirmed|applied|complete|recorded)|you(?:['’]ve| have)? leveled up)\b/i.test(plain);
  const hero = ctx.state.character, gained = hero.level !== ctx.base.character.level;
  const earned=plain.match(/\byou(?:['’]ve| have)? (?:(?:just|already) )?(?:earned|unlocked) (?:a |your )?(?:new |next )?level\b(?:[ -](\d{1,2})\b)?/i);
  const due=dueAward(ctx.state);
  const inquiry=mentionsAdvancement(ctx.request?.input||'');
  if(ctx.reviewMilestones>=2 && inquiry && !ctx.changed){
    const available=visibleAward(ctx.state).levelOffer;
    const immediate=/\byou (?:can|may|are (?:ready|eligible) to) (?:now )?(?:level[ -]?up|advance to level \d+)(?: (?:right )?now)?(?=[.!?,]|$)/i.test(plain);
    const wrongAward=earned&&(!due||earned[1]&&Number(earned[1])!==due.level);
    const denied=due&&/\byou (?:haven['’]t|have not) (?:yet )?earned (?:a |your )?(?:next )?level(?:[ -]?\d+)?(?: yet)?[.!]/i.test(plain);
    const queued=/\b(?:choices?|selections?|preferences?|level[- ]?up) (?:are |is |have been |has been )?(?:saved|confirmed|banked|queued|locked in|noted|recorded)|\b(?:i|we)(?:['’]ll| will) (?:automatically )?(?:apply|carry|remember|save|queue|use) (?:it|th(?:e|is|ese|ose)|your)|\b(?:apply|applied|advance|level up) automatically|\bwon['’]t (?:need|have) to (?:repeat|choose|confirm)/i.test(plain);
    if((!available&&(immediate||queued))||wrongAward||denied){
      return {correction:advancementInquiry(ctx.state),
        fallback:available ? 'Level '+due.level+' is available. Your current sheet stays in play until you choose.' :
          due ? 'You’ve earned level '+due.level+'. It’s saved for the next safe pause.' :
          'You’re still level '+hero.level+'. No new level has been earned yet.'};
    }
  }
  if(ctx.reviewMilestones>=2 && earned && !(inquiry && !ctx.changed && due && (!earned[1]||Number(earned[1])===due.level))){
    return {correction:'Keep the narration and the actual next decision. Leave award announcements to the app at the first safe pause. Do not claim or repeat a level offer.',
      fallback:ctx.state.pendingDecision};
  }
  const claims = [...plain.matchAll(/\byou(?: are now|['’]re now|(?:['’]ve| have)? (?:advanced|leveled up|levelled up|risen) to) (?:a )?(?:([a-z]+) )?(?:level[ -]?)(\d{1,2})\b/gi)];
  const matches = (name,level) => {
    const part = hero.classes?.find(row=>row.id===name?.toLowerCase());
    return Number(level)===(part?.level ?? hero.level);
  };
  const wrong = claims.some(([,name,level])=>!matches(name,level)) ||
    [...plain.matchAll(/\byou(?: are now|['’]re now|(?:['’]ve| have)? advanced to) (?:a )?([a-z]+) (\d{1,2})\b/gi)]
      .some(([,name,level])=>hero.classes?.some(row=>row.id===name.toLowerCase()) && !matches(name,level));
  if (!stale && !wrong && (!award || gained || claims.length)) return null;
  return {
    correction:'The actual sheet is level '+hero.level+'. '+(gained
      ? 'The change succeeded. Use its returned values and never apply it again.'
      : 'No level has been applied. Only if an earned award and the player’s actual choices support a gain now, use preview_level_up and apply_level_up. Otherwise report the current sheet. If any choice is missing, ask for it. Never claim success or a required software update.'),
    fallback:gained ? hero.class+' · Level '+hero.level+'. '+ctx.state.progression.last.learnedSpells.join(', ')
      : ctx.reviewMilestones>=2&&!visibleAward(ctx.state).levelOffer ? 'Your sheet remains at level '+hero.level+'. '+ctx.state.pendingDecision
      : 'Your sheet is still at level '+hero.level+'. I could not verify the advancement from that reply. Which class and level-up choices should I apply?'
  };
}
