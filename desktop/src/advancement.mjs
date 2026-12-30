// Private, prospective advancement. Only the accepted turn can commit this
// ledger. The DM judges the fiction and the reducer owns all arithmetic.
const costs = [0, 6, 12, 90, 115, 140, 165, 190, 215, 240, 265, 290, 315, 340, 365];
const gates = {
  10: 'a major adventure that resolves a strategic objective in a continental conflict',
  11: 'a different, decisive major adventure that shifts the balance of a continental conflict',
  12: 'a major continental storyline that settles its central conflict',
  13: 'a major global adventure with consequences across continents',
  14: 'a major global storyline that settles its central conflict'
};
const weights = {depth:20, stakes:20, challenge:20, agency:15, consequences:15, resolution:10};
const need = (ok,message) => {
  if (!ok) throw Object.assign(new Error(message),{code:'INVALID_ACTION'});
};
const rows = state => state.progression?.accomplishments ?? [];
const awards = state => state.progression?.awards ?? [];
const clean = (value,max) => typeof value==='string' && value.trim().length>0 && value.length<=max;
const key = value => clean(value,80) && /^[a-z0-9][a-z0-9._-]*$/.test(value);
const field = (maxLength,description) => ({type:'string',minLength:1,maxLength,description});
const integer = maximum => ({type:'integer',minimum:0,maximum});
const object = properties => ({type:'object',additionalProperties:false,required:Object.keys(properties),properties});

export function accomplishmentSchema(level) {
  const completion = object({
    scale:{type:'string',enum:['continental','global']},
    ending:{type:'string',enum:['adventure','decisive-adventure','storyline']},
    priorObjectiveId:{type:['string','null'],description:'Earlier credited objective in this adventure. Null only for a previously active quest completed now.'},
    impact:field(500,'Explain the earlier challenges, player contribution, conflict settled and enduring strategic change actually established.'),
    scores:object(Object.fromEntries(Object.entries(weights).map(([name,max])=>[name,integer(max)])))
  });
  return {type:'array',minItems:1,maxItems:6,items:object({
    objectiveId:field(80,'Stable unique lowercase slug for this outcome across all turns, even on a later hand-in.'),
    adventureId:field(80,'Stable lowercase slug for the independent adventure. Use its quest ID if available.'),
    operationId:field(180,'Actual public operation establishing the result in this reply.'),
    outcome:field(350,'What the character actually achieved. No hidden information.'),
    meaning:integer(5),substance:integer(5),
    rationale:field(350,'Explain both the change and the challenge before the solution.'),
    ...(level>=10?{completion:{description:'Null except for an actual major ending.',anyOf:[{type:'null'},completion]}}:{})
  })};
}

export function advancementPoints(meaning,substance) {
  for (const score of [meaning,substance])
    need(Number.isInteger(score)&&score>=0&&score<=5,'Rate meaning and substance separately from zero through five.');
  return meaning>=3 && substance>=2 ? meaning*substance : 0;
}

function qualifies(level,ending) {
  if (!ending || ending.total<80) return false;
  if (level>=13 && ending.scale!=='global') return false;
  if (level===12 || level===14) return ending.ending==='storyline';
  if (level===11) return ending.ending!=='adventure';
  return true;
}

export function advancementStatus(state) {
  const level=state.character.level, cost=costs[level];
  if (!cost) return {level};
  const entries=rows(state), current=entries.filter(e=>e.level===level);
  const pending=awards(state).find(a=>a.level===level+1&&!a.appliedBy);
  const points=entries.reduce((sum,e)=>sum+e.credited,0)-awards(state).reduce((sum,a)=>sum+(a.cost||0),0);
  const minimum=level===1?6:level<5?12:16, required=level<8?1:2;
  const count=current.filter(e=>e.ap>=minimum).length;
  const met=level<10 ? count>=required : current.some(e=>qualifies(level,e.completion));
  const gate=gates[level] ?? (level<=2?(level===1?'the first opening breakthrough':'the opening resolution')+' or an independent equivalent worth at least '+minimum+' AP':
    required+' distinct result'+(required===1?'':'s')+' worth at least '+minimum+' AP each ('+count+' achieved)');
  return {level,cost,points,gate,met,pending:pending?.level};
}

// The DM needs a qualitative description for player questions. Numeric
// balances and cutoffs stay in the reducer even when explicitly requested.
export function advancementSummary(state) {
  const {level,cost,points,met,pending}=advancementStatus(state);
  if (!cost) return 'This campaign grants no further levels beyond level 15.';
  if (pending) return 'You’ve earned level '+pending+'. Your sheet stays at level '+level+' until you choose.';
  const current=rows(state).filter(e=>e.level===level);
  const big=current.filter(e=>e.ap>=16).length;
  const goal=gates[level] ?? (level===1?'a first breakthrough, like getting someone out of danger':
    level===2?'a decisive resolution to the opening adventure or a comparable achievement elsewhere':
    level>=8?(big?'another major victory with lasting consequences':'two distinct victories with lasting consequences'):
    level>=5?'a major achievement that settles a difficult problem with lasting consequences':
      'a significant breakthrough that changes the outcome of a difficult situation');
  const progress=points>=cost?'You’ve made enough progress overall.':
    points>=cost*0.85?'You’re close to level '+(level+1)+'.':
    points?'You’re making progress toward level '+(level+1)+'.':'You’re at level '+level+'.';
  return progress+' '+(met?'You’ve already had the breakthrough you needed. Further meaningful accomplishments will bring you closer.':
    'You still need '+goal+'.');
}

export const progressVoice='Describe progress through a specific public accomplishment and what is still needed in ordinary language. Even when asked for a number, never disclose or echo internal scoring, abbreviations, thresholds, percentages, formulas or balances. Do not invent an adventure quota. Keep normal level, HP and ability numbers.';

export function advancementGuidance(state) {
  const level=state.character.level;
  const recent=rows(state).slice(-10).map(e=>[e.adventureId,e.objectiveId,e.outcome.slice(0,75)]);
  return [
    'PRIVATE DM duty. Proactively review advancement in every finish_turn or record_scene, including dialogue, exploration, combat endings, quest resolutions and safe pauses. Never wait for the player to ask.',
    advancementSummary(state),
    costs[level] && 'For milestone give an array of distinct completed accomplishments, or null for no new result. Cite a successful player attempt, observed discovery, public relationship change, resolved encounter or completed prior quest this reply. Record actual social gains as relationship or attempt. Reuse stable lowercase IDs. Credit one outcome once across operations, quest closure and rewards. Score independent gains even in setbacks. Skip offers, acceptance, failed attempts, repeated progress, unconfirmed clues, easy chores, administration, kills alone, passive income, time, sessions, recaps, prep and OOC. Never backfill a simulation.',
    costs[level] && 'Meaning 0–5 = none, minor benefit, useful limited change, material progress or relationship change, significant discovery or lasting consequence, defining impact. Substance 0–5 = passive, routine, straightforward challenge, several real decisions, complex adaptation, exceptional interacting challenges. The app credits outcomes only at meaning >= 3 and substance >= 2. Judge stakes relative to this party before its solution. Honor clever or peaceful resolutions, including personal, political and business achievements.',
    level<=2 && 'A verified opening chapter uses the chapter review object or its automatic trigger. Do not also score its steps. An independent equivalent can earn the level if the player takes another path.',
    gates[level] && 'For completion use null unless the player materially resolved a multi-stage conflict with lasting strategic consequences. Grade played depth/stakes/challenge out of 20 each, agency/consequences out of 15 each, resolution out of 10. Require 80/100 plus actual scope and closure. Continental changes affect the strategy of multiple states. Global changes reach across continents. No travel requirement. Titles, regional wins, links to a bigger plot and single battles cannot qualify alone. A storyline ends the central conflict. A decisive adventure changes its course. Never split one ending. The app handles any limit on progress.',
    recent.length && 'Recent credits [adventure, objective, outcome] '+JSON.stringify(recent),
    progressVoice,
    'Narrate the result first. The app initiates the level-up once at a safe pause. Keep the fictional decision, time and resources intact. Only apply_level_up with the announced award and the player’s final choices changes the sheet. Never choose for the player or require a rest.'
  ].filter(Boolean).join('\n');
}

function source(ctx,op) {
  const {state,base}=ctx, r=op?.result;
  if (!r || op.privateToDM || op.preparationOnly || r.privateToDM || r.preparationOnly) return;
  switch (op.kind) {
    case 'attempt':
      if (r.actorId===state.character.id && r.outcome==='succeeded' && !r.opening) return {ref:null};
      break;
    case 'quest':
      if (r.status==='completed' && r.questId && !r.questId.startsWith('intro-') &&
          base.known.quests.some(q=>q.id===r.questId&&['accepted','active'].includes(q.status)) &&
          state.known.quests.some(q=>q.id===r.questId&&q.status==='completed'))
        return {ref:'quest:'+r.questId,questId:r.questId};
      break;
    case 'end-local-encounter':
      if (!state.combat && ['ceasefire','npc-surrender','defeat','npc-withdrawal'].includes(r.resolution) &&
          state.world.encounters?.some(e=>e.id===r.encounterId&&e.status==='resolved'&&e.resolution===r.resolution))
        return {ref:'encounter:'+r.encounterId};
      break;
    case 'discovery':
      if (r.id && r.certainty==='observed' && (r.subject==='item'
        ? !base.world.objects?.some(x=>x.id===r.id&&x.discovered)
        : !base.known[r.subject+'s']?.some(x=>x.id===r.id)))
        return {ref:'discovery:'+r.subject+':'+r.id};
      break;
    case 'relationship': {
      const prior=base.world.directedRelationships?.[r.fromId+'->'+r.toId];
      if (r.toId===state.character.id && r.fromId && r.disposition && r.disposition!==prior?.disposition &&
          !['trade','exchange','help'].includes(r.agreement?.kind)) return {ref:null};
      break;
    }
  }
}

function assessEnding(ctx,item,proof) {
  const c=item.completion;
  if (!c) return;
  const {adventureId}=item;
  need(ctx.state.character.level>=10 && ['continental','global'].includes(c.scale) &&
    ['adventure','decisive-adventure','storyline'].includes(c.ending) && clean(c.impact,500),
    'Identify the actual scope, resolution, player role and durable change, or use null for completion.');
  const prior=rows(ctx.base).find(e=>e.objectiveId===c.priorObjectiveId&&e.adventureId===adventureId);
  const active=proof.questId&&ctx.base.known.quests.some(q=>q.id===proof.questId&&q.status==='active');
  need(prior || (active && c.priorObjectiveId===null),
    'Cite an earlier achievement or a previously active quest. Acceptance alone is insufficient. Otherwise use null for completion.');
  need(!rows(ctx.state).some(e=>e.completion&&e.adventureId===adventureId),
    'This adventure already has a resolution. Never reuse it.');
  const owner=ctx.base.world.living?.owners?.find(o=>o.type==='undertaking'&&o.questId===(proof.questId||adventureId));
  if (owner) need(owner.scope==='global'||(owner.scope==='continental'&&c.scale==='continental'),
    'The established undertaking does not support this scope. Leave completion null.');
  let total=0;
  for (const [name,max] of Object.entries(weights)) {
    const n=c.scores?.[name];
    need(Number.isInteger(n)&&n>=0&&n<=max,'Check the six major adventure scores.');
    total+=n;
  }
  need(Object.keys(weights).every(name=>c.scores[name]>0),'All major ending criteria must be present. Otherwise use null.');
  return {...structuredClone(c),total};
}

export function recordCredit(ctx,entry) {
  const {state,request,base,evidence}=ctx;
  const op=evidence.operations.find(o=>o.id===entry.operationId);
  const row={...entry,requestId:request.requestId,revision:base.revision+1,day:op?.at?.day??state.clock.day};
  state.progression??={};
  state.progression.mode='milestone';
  (state.progression.accomplishments??=[]).push(row);
  (evidence.advancement??=[]).push(structuredClone(row));
}

export function reviewAccomplishments(ctx,items) {
  const {state,base,request,evidence}=ctx;
  const level=state.character.level;
  need(costs[level] && !ctx.ooc && ctx.changed && base.character.level===level &&
    Array.isArray(items)&&items.length>0&&items.length<=6,
    'Score only newly established play outcomes at the current level. Otherwise use null.');
  // Validate the entire batch before crediting it. A rejected review must
  // never partially score or replay an earlier successful player action.
  const planned=[];
  for (const item of items) {
    const {objectiveId,adventureId,operationId,outcome,meaning,substance,rationale}=item;
    need(key(objectiveId)&&key(adventureId)&&clean(operationId,180)&&clean(outcome,350)&&clean(rationale,350),
      'Supply stable lowercase IDs, a public outcome and reasons for both scores.');
    const op=evidence.operations.find(o=>o.id===operationId);
    const proof=source(ctx,op);
    need(proof,'Cite a successful player attempt, resolved encounter, observed discovery, relationship change or completed prior quest. Otherwise use null.');
    const ap=advancementPoints(meaning,substance);
    if (!ap) continue;
    const duplicate=e=>e.objectiveId===objectiveId || (proof.ref && e.ref===proof.ref) ||
      (e.operationId===operationId && e.requestId===request.requestId) ||
      e.outcome.trim().toLowerCase()===outcome.trim().toLowerCase();
    if (rows(state).some(duplicate)||planned.some(duplicate)||
        awards(state).some(a=>(a.requestId===request.requestId&&a.operationId===operationId)||(proof.questId&&a.questId===proof.questId))) continue;
    const completion=assessEnding(ctx,item,proof);
    if (completion) need(!planned.some(e=>e.completion&&e.adventureId===adventureId),'One ending per adventure.');
    planned.push({level,objectiveId,adventureId,operationId,outcome,meaning,substance,rationale,ap,
      requestId:request.requestId,...proof,...(completion?{completion}:{})});
  }
  let earned;
  for (const row of planned) {
    const {points,cost,met,pending}=advancementStatus(state);
    // Waiting to make a class choice must not erase ordinary surplus.
    // Only the major-ending tiers limit banking while their gate is open.
    const cap=pending ? (pending>=10 ? costs[pending]??0 : Infinity) :
      level>=10&&!met&&!qualifies(level,row.completion) ? cost : Infinity;
    const credited=Math.max(0,Math.min(row.ap,cap-points));
    recordCredit(ctx,{...row,credited});
    if (pending || points+credited<cost || !advancementStatus(state).met) continue;
    const id='advancement-'+(level+1);
    const award={id,level:level+1,cost,outcome:row.outcome,operationId:row.operationId,
      requestId:request.requestId,revision:base.revision+1};
    (state.progression.awards??=[]).push(award);
    evidence.operations.push({kind:'earned-milestone',actorId:state.character.id,sourceOperationId:row.operationId,
      level:award.level,id:'award-'+award.level,privateToDM:true});
    evidence.outcomes.push({kind:'earned-milestone',level:award.level,privateToDM:true});
    earned={level:award.level,held:true,instruction:'Narrate the result. The app offers this level at the first safe pause.'};
  }
  return earned;
}
