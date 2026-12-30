// DM judgment decides the significance of an outcome. A structured reference
// to an actual successful operation, never a phrase in chat, earns the award.
import {eligibleChange,localGuidance,chapterSettled} from './opening-play.mjs';
import {campaignOpening} from './first-adventures.mjs';
import {motives} from './opening-choice.mjs';
import {protectedScene} from './closure-news.mjs';
import {planLevel} from './level-compiler.mjs';
import {accomplishmentSchema,advancementGuidance,advancementSummary,progressVoice,recordCredit,reviewAccomplishments} from './advancement.mjs';

const requireThat=(ok,message)=>{
  if(!ok)throw Object.assign(new Error(message),{code:'INVALID_ACTION'});
};
const awards=state=>state.progression?.awards||[];
export const dueAward=state=>awards(state).find(row=>row.level===state.character.level+1&&!row.appliedBy);
const ready=state=>!protectedScene(state)&&!state.world.journey?.incident&&!state.world.journey?.pendingExposure&&
  !state.world.journey?.blockedAt&&state.character.hp?.current>0&&!state.character.dead&&
  !state.character.conditions?.some(c=>['incapacitated','unconscious','petrified','paralyzed'].includes(c.id||c.name||c));

export function visibleAward(state){
  const earned=dueAward(state);
  return earned?.announcedBy&&ready(state)?{levelOffer:{level:earned.level}}:{};
}

export const mentionsAdvancement=input=>/\b(?:ap|levels?|levelling|leveling|advance(?:ment)?|progress|milestones?|fixed hp|hit die|(?:artificer|barbarian|bard|cleric|druid|fighter|monk|paladin|ranger|rogue|sorcerer|warlock|wizard)\s+\d{1,2})\b/i.test(input);

// Share the exact same readiness check between adjudication, the sheet and
// answers to the player. A banked award is never a second accomplishment.
export function advancementInquiry(state){
  const due=dueAward(state);
  const recent=state.progression?.accomplishments?.filter(r=>r.level===state.character.level).slice(-3).map(r=>r.outcome);
  return [
    'Answer the eligibility question directly from this save. '+advancementSummary(state),
    progressVoice,
    recent?.length?'Recent public results for this level '+JSON.stringify(recent):'',
    'A request, argument, prior estimate or time spent cannot earn a level. Do not advance the fiction. Never reveal unreached goals or private notes.',
    !visibleAward(state).levelOffer?'Even with exact class and HP instructions, no future choices can be queued. Never say early selections are saved, confirmed or will apply automatically. The player can choose once the app offers the level.':'',
    !due ? 'If they ask to advance, explain what is still missing in plain language. Recognize any requirement already met. No class choices, invented quest, exact number of scenes or promise of a reward.' :
      visibleAward(state).levelOffer ? 'Yes, the earned level is available now. Acknowledge it when asked. Name only outstanding player decisions. A question makes no selections.' :
      'The level is already earned and held for the next safe pause. Explain the delay when asked. No further points or rest needed. Do not start choices, repeat the offer or apply it yet.'
  ].join(' ');
}

// A final boundary for stale prompts, quoted requests and repeated drafts.
// Leave normal HP, damage, spell slots and ability scores intact.
export function playerLevelText(ctx,text){
  const inquiry=mentionsAdvancement(ctx.request.input);
  const internal=part=>{
    const s=part.replace(/[*_\x60]/g,'');
    if(/\b(?:AP|advancement[ -]points?|milestone points?|advancement score|meaning\s*[×x]\s*substance)\b/i.test(s))return true;
    if(!inquiry&&!/\b(?:level[- ]?up|milestone|advancement)\b/i.test(s))return false;
    const normal=s.replace(/\b(?:hp|hit points?|spell slots?|hit dice)\s*[:=]?\s*\d+\s*\/\s*\d+|\d+\s*\/\s*\d+\s*(?:hp|hit points?|spell slots?|hit dice)\b/gi,'');
    return /\b(?:\d+|one|two|three|a) (?:more |additional |milestone )?points?\b(?! (?:of |to )(?:damage|healing|strength|constitution|dexterity|charisma|intelligence|wisdom))|\b(?:progress|advancement|milestone|score|threshold)\b.{0,28}\d+\s*(?:\/|of\b|%)|\d+\s*%\s*(?:of the way|toward|to level)|\b[0-5]\s*[×x]\s*[0-5]\s*=|\b\d+\s*(?:\/|(?:out )?of )\s*\d+\b/i.test(normal);
  };
  if(!internal(text))return text;
  const due=dueAward(ctx.state);
  const progress=due&&!visibleAward(ctx.state).levelOffer ?
    'You’ve earned level '+due.level+'. You can choose at the next safe pause.' : advancementSummary(ctx.state);
  if(!ctx.changed&&inquiry)return progress;
  const keep=text.split(/(?<=\n)|(?<=[.!?])\s+/).filter(s=>!internal(s)).join(' ').trim();
  return keep||ctx.state.pendingDecision||progress;
}

function currentChapter(state,story){
  return story?.chapters.find((step,i)=>!chapterSettled(state,step,i));
}

// A decision is requested even on turns initiated by ordinary dialogue. The
// capability receipt keeps the schema of a pre-upgrade interrupted reply intact.
export function withMilestoneReview(tool,version=2,level=1){
  if(!['finish_turn','record_scene'].includes(tool.name))return tool;
  const next=structuredClone(tool);
  next.parameters.properties.milestone={
    description:'DM advancement review. Null for ordinary play. For a newly achieved major goal cite its actual operation this reply, never an intention, offer or failed check.',
    anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['id','operationId','outcome'],properties:{
      id:{type:'string',description:'Current chapter ID, or major for a separate substantial adventure conclusion.'},
      operationId:{type:'string',description:'The successful player attempt, decisive encounter resolution or completed quest in this reply.'},
      outcome:{type:'string',description:'One sentence about the actual public consequence. No secrets, future outcomes, or level claims.'}
    }}]
  };
  if(version>=2){
    const chapter=next.parameters.properties.milestone.anyOf[1];
    chapter.properties.id.description='The exact introductory chapter ID only.';
    next.parameters.properties.milestone=level>=15?{type:'null'}:{
      description:'Required private review. Use null for no accomplishment, an array of scored outcomes for new achievements, or the chapter object for a verified introductory goal.',
      anyOf:[{type:'null'},accomplishmentSchema(level),...(level<=2?[chapter]:[])]
    };
  }
  next.parameters.required.push('milestone');
  return next;
}

function atCity(state,locationId,cityId){
  const parents=new Map([...(state.contentSnapshot?.atlas?.locations||[]),...(state.known.locations||[]),...(state.world.locations||[])]
    .map(l=>[l.id,l.parentId]));
  const seen=new Set();
  while(locationId&&!seen.has(locationId)){
    if(locationId===cityId)return true;
    seen.add(locationId);
    locationId=parents.get(locationId);
  }
  return false;
}

function completedQuest(ctx,op){
  if(op?.kind!=='quest'||op.result?.status!=='completed'||op.privateToDM||op.preparationOnly)return false;
  const id=op.result.questId;
  return !awards(ctx.state).some(a=>a.questId===id)&&ctx.state.known.quests.some(q=>q.id===id&&q.status==='completed')&&
    ctx.base.known.quests.some(q=>q.id===id&&['accepted','active'].includes(q.status));
}

function resolvedEncounter(state,op){
  if(op?.kind!=='end-local-encounter'||state.combat||state.character.hp.current<=0||state.character.dead)return;
  const {encounterId,resolution}=op.result||{};
  if(!['ceasefire','npc-surrender','defeat','npc-withdrawal'].includes(resolution))return;
  const ended=state.world.encounters.find(e=>e.id===encounterId&&e.status==='resolved'&&e.resolution===resolution);
  const site=state.world.localEncounters?.find(e=>e.id===encounterId);
  if(ended&&site)return site.actualLocationId||site.locationId;
}

function completedAdventure(ctx,op){
  if(!completedQuest(ctx,op)||op.result.questId.startsWith('intro-'))return false;
  return ctx.base.world.living?.owners?.some(o=>o.type==='undertaking'&&o.questId===op.result.questId&&
    ['city','regional','multi-state','continental','global'].includes(o.scope)&&
    o.templateId&&o.definition?.id===o.templateId&&o.definition.packageBlob&&o.definition.rootBlob&&
    o.reference?.gitBlob===o.definition.rootBlob);
}

export function reviewMilestone(ctx,review,version=2){
  if(version===1||!Array.isArray(review))return reviewChapter(ctx,review,version);
  // A separate achievement in a batch must not hide an automatic
  // opening goal or credit the same rescue twice.
  const intro=ctx.state.initialization?.firstAdventure&&ctx.state.character.level<=2
    ?reviewChapter(ctx,null,version):undefined;
  if(!intro)return reviewAccomplishments(ctx,review);
  const items=review.filter(item=>!awards(ctx.state).some(a=>
    a.requestId===ctx.request.requestId&&a.operationId===item.operationId));
  if(items.length)reviewAccomplishments(ctx,items);
  return intro;
}

function reviewChapter(ctx,review,version){
  const {state,base,evidence,request}=ctx;
  const story=campaignOpening(state),chapter=currentChapter(state,story);
  const ops=evidence.operations;
  const level=Math.max(state.character.level,...awards(state).map(a=>a.level))+1;
  // Version 1 is reserved for a request interrupted with its original menu.
  // The two opening goals keep their deterministic evidence checks. All
  // later adventures require scored achievements, regardless of template.
  if(version>=2){
    requireThat(review==null||level<=3&&review.id!=='major',
      'Only an opening chapter takes a single object. Score actual accomplishments in an array or use null.');
    if(level>3||!chapter||level!==story.chapters.indexOf(chapter)+2||ctx.ooc||!ctx.changed||base.character.level!==state.character.level){
      requireThat(review==null,'A chapter requires a new accepted opening result.');
      return;
    }
  }
  if(awards(state).some(a=>a.requestId===request.requestId)||level>20)return;
  // Completing the chapter quest after an earlier, accepted commitment is
  // also a deterministic trigger, even if the DM omitted the review.
  const third=story?.edition===3;
  if(third&&chapter&&review==null){
    const action=ops.find(op=>eligibleChange(ctx,story,chapter,op));
    if(action)review={id:chapter.id,operationId:action.id,outcome:action.result.description.slice(0,500)};
  }
  if(!third&&review==null&&chapter){
    const completion=ops.find(op=>completedQuest(ctx,op)&&op.result.questId==='intro-'+chapter.id&&
      atCity(state,op.locationId,story.public.cityId));
    if(completion)review={id:chapter.id,operationId:completion.id,outcome:'Completed '+completion.result.title};
  }
  if(review==null){
    if(version>=2)return;
    const ending=ops.find(op=>completedAdventure(ctx,op));
    if(!ending)return;
    review={id:'major',operationId:ending.id,outcome:'Completed '+ending.result.title};
  }
  requireThat(!ctx.ooc&&ctx.changed&&base.character.level===state.character.level,
    'Only an actual new play outcome can earn a milestone. Keep other reviews null.');
  const {id,operationId,outcome}=review;
  requireThat(outcome.trim().length>0&&outcome.length<=500,'Give a short factual outcome for this milestone.');
  const op=ops.find(row=>row.id===operationId&&!row.privateToDM&&!row.preparationOnly);
  const success=op?.kind==='attempt'&&op.result?.actorId===state.character.id&&op.result.outcome==='succeeded';
  const closed=completedQuest(ctx,op);
  const encounterSite=resolvedEncounter(state,op);
  requireThat(success||closed||encounterSite,'Cite the successful hero attempt, decisive encounter ending or completed quest this turn. Otherwise use null. Never repeat a roll.');
  if(id==='major'){
    requireThat(closed&&!op.result.questId.startsWith('intro-'),
      'A separate major adventure needs the actual completed quest operation. Routine tasks do not qualify.');
  }else{
    requireThat(chapter&&chapter.id===id&&(third?eligibleChange(ctx,story,chapter,op):atCity(state,encounterSite||op.locationId,story.public.cityId)),
      'Only the next unresolved chapter at its actual site can qualify. Otherwise leave the review null.');
    requireThat(!closed||op.result.questId==='intro-'+chapter.id,'This quest belongs to a different objective.');
  }
  const row={id,level,outcome,requestId:request.requestId,operationId,revision:base.revision+1,
    ...(closed?{questId:op.result.questId}:{})};
  state.progression={...state.progression,awards:[...awards(state),row]};
  evidence.operations.push({kind:'earned-milestone',actorId:state.character.id,sourceOperationId:operationId,level,id:'award-'+level});
  evidence.outcomes.push({kind:'earned-milestone',level,privateToDM:true});
  // Both outcomes can be secured in one authorized rescue. Queue the second
  // award only when this very turn also establishes the remaining goal.
  if(third&&chapter===story.chapters[0]&&id===chapter.id&&level===2){
    const next=story.chapters[1],source=ops.find(op=>eligibleChange(ctx,story,next,op));
    if(source&&!awards(state).some(a=>a.id===next.id)){
      state.progression.awards.push({id:next.id,level:3,outcome:source.result.description.slice(0,500),
        requestId:request.requestId,operationId:source.id,revision:base.revision+1});
      evidence.operations.push({kind:'earned-milestone',actorId:state.character.id,sourceOperationId:source.id,level:3,id:'award-3'});
      evidence.outcomes.push({kind:'earned-milestone',level:3,privateToDM:true});
    }
  }
  if(version>=2){
    for(const a of awards(state).filter(a=>a.requestId===request.requestId)){
      const first=a.level===2;
      a.cost=first?6:12;
      recordCredit(ctx,{level:a.level-1,objectiveId:'intro-'+a.id,adventureId:'opening',operationId:a.operationId,
        outcome:a.outcome,meaning:first?3:4,substance:first?2:3,ap:a.cost,credited:a.cost,
        rationale:'Verified introductory goal. '+(first?'First material breakthrough.':'Resolved the opening adventure.')});
    }
  }
  return {level,held:true,instruction:'The game announces this award at the first safe pause. Keep narrating the result. No player choices or sheet changes yet.'};
}

// Called after the last mechanical and presentation checks, in the same commit.
// An interrupted, repeated or read-only turn cannot announce another award.
export function announceMilestone(ctx,catalog){
  const {state,request}=ctx;
  const row=dueAward(state);
  if(!ctx.changed||ctx.ooc||!row||row.announcedBy||!ready(state))return '';
  const plan=planLevel(state,catalog,{});
  const cls=plan.summary?.className;
  const questions=[];
  if(cls){
    const {subclasses,spells,asi,groups}=plan.requirements;
    if(subclasses?.length)questions.push('a subclass');
    if(asi?.length)questions.push('an ability increase or feat');
    for(const [key,name] of [['cantrips','cantrip'],['known','spell'],['spellbook','spell for your spellbook']]){
      const n=spells?.[key];
      if(n>0)questions.push(n+' '+(n===1?name:name.replace(/^[a-z]+/,v=>v+'s')));
    }
    for(const g of groups||[])if(!g.optional&&g.count>g.selected.length)questions.push(g.label);
  }
  const build=state.progression?.characterChoices??state.initialization?.characterChoices;
  const manual=(state.progression?.last?.hpMethod??build?.hpMethod)==='manual';
  row.announcedBy=request.requestId;
  ctx.evidence.milestoneOffer={level:row.level,earnedBy:row.requestId};
  const prompt=cls?'Continue as '+(/^[aeiou]/i.test(cls)?'an ':'a ')+cls+' or take a level in another eligible class?':'Which class would you like to advance?';
  return ['**You’ve earned level '+row.level+'.**',prompt,
    questions.length?'For '+cls+', choose '+questions.join(', ')+'.':'',
    manual?'Report your Hit Die roll or choose fixed HP.':'',
    'You can decide later. Your current sheet stays in play until you choose.'].filter(Boolean).join(' ');
}

export function milestoneGuidance(state,store,version=2){
  const story=campaignOpening(state),chapter=currentChapter(state,story),due=dueAward(state);
  const guide=version>=2?[advancementGuidance(state)]:[
    'DM duty: initiate advancement without waiting for a player request. Review milestone in finish_turn and record_scene. Use null for routine turns, offers, acceptance, mere clues, elapsed time, failed checks or repeated progress. Use major only for a different, substantial multi-scene adventure resolution evidenced by a previously accepted quest completed this reply, never a small errand. No kill quota.',
    'Keep pendingDecision in the fiction. The app announces awards and asks for choices at the first safe pause. Never claim a level change before apply_level_up. Do not prompt repeatedly or interrupt danger. Do not spend resources, change the clock or require a rest for advancement.',
    due?'Earned level '+due.level+' is waiting. When the player responds, preview only missing options and apply the player’s final selections immediately. No choices by default. If they continue the story, keep the award.':''
  ];
  if(version>=2&&due)guide.push(visibleAward(state).levelOffer ?
    'When the player chooses to advance, preview only missing options. If they continue the story, retain the award without prompting again.' :
    'Earned but held. Wait for the app to offer the level at a safe pause. No class or HP choices are being saved yet.');
  if(!story)return guide.join(' ');
  const eligible=version===1||story.chapters.indexOf(chapter)+2===Math.max(state.character.level,...awards(state).map(a=>a.level))+1;
  if(story.edition===3){
    const local=localGuidance(state,story,chapter,store);
    guide.push(local);
    if(version>=2&&chapter&&local)guide.push(eligible?
      'Use the scored array for independent accomplishments outside the opening.':
      'This earlier chapter cannot award another level. Keep its real effects and evaluate independent accomplishments normally.');
    return guide.join('\n');
  }
  const p=story.public;
  if(!atCity(state,state.scene.locationId||state.scene.id,p.cityId))return guide.join(' ');
  guide.push('PRIVATE introductory adventure. Starting situation only. Follow actual accepted events, knowledge, refusals and exits. No advance on refusal. Reveal a single piece of lived history at a time through something seen, a conversation or a place. Use verified world owners for further lore. This story need not be pursued. Never relocate it or attach it to the hero’s heritage.',
    'City '+p.city+' ('+p.cityId+'). '+p.local+' Sites are local to this city. Give new local places their actual parent. Use record_fiction for observable play, NPCs when encountered, actual agreements, paid transfers and discoveries. Source-lock 2014 profiles and verify roster, conditions, signs of danger, positions and routes out before combat. All suggested checks depend on actual risk and approach. Keep grounded bypasses, individual motives and genuine setbacks. Review deadlines only as accepted time advances. No mandatory fights, scripted wins or free rests.');
  const answers=state.initialization.firstAdventure.answers;
  if(chapter&&answers){
    const aim=motives.find(m=>m.id===answers.motive);
    guide.push('Use the public starting scene actually saved. Only its selected extra detail was observed. Respect the player’s own backstory and background. A home continent gives no specific contacts or allegiances. A motivation is an opportunity, never consent or a quest. No NPC knows these answers without evidence.',
      JSON.stringify({homeContinent:answers.home,playerInterest:aim?.label,openingDetail:aim&&p.leads[aim.id]}));
  }
  if(chapter&&!eligible)guide.push('The introductory award for this level was already earned elsewhere. Preserve the actual unfinished story. Score independent accomplishments normally.',JSON.stringify({current:chapter}));
  else if(chapter)guide.push(
    'Use the current chapter below. Its goal alone earns the next introductory milestone. On actual resolution use milestone {id:"'+chapter.id+'",operationId,outcome} citing a successful authorized player attempt recorded this turn. If work is actually offered for this full objective use quest ID intro-'+chapter.id+' with concrete terms and a present speaker. Its completion after earlier acceptance also earns the milestone. Do not require a quest, return to a patron or specific method. Do not turn a chapter into one check. Honor a clever shortcut.',
    'A decisive end_local_encounter operation may also be cited if it actually secured this goal. Never credit a fight alone. If the player declines the work, honor it. Do not solicit a second time.',
    JSON.stringify({title:p.title,cast:story.cast,localColor:story.localColor,current:chapter,following:story.chapters[story.chapters.indexOf(chapter)+1]?.goal})
  );
  else guide.push('The opening has ended. Honor the outcome. At a natural moment offer a reachable contact through actual dialogue, or let the player pursue another path. Keep closed or refused leads closed. These are private links, never automatic discoveries. Check source eligibility, prior offers and the party before introducing a larger adventure. Do not force a sequel.',
    JSON.stringify({outcomes:awards(state).filter(a=>version===1?a.id!=='major':story.chapters.some(c=>c.id===a.id)).map(a=>a.outcome),
      paths:story.bridges.map(([title,access,file])=>({title,access,path:'content/adventure-templates/city-v1/'+file}))}));
  return guide.join('\n');
}
