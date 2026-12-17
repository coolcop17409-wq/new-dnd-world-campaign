import { normalizeHomebrew } from './homebrew-rules.mjs';
import { sourceSceneActions } from './source-scene-tools.mjs';

// Binding only: no rolls, DCs, consent, state mutation, resource debit or new
// mechanics. The runtime independently validates every resulting command.
const list=value=>Array.isArray(value)?value:[];
const norm=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().replace(/^(?:the|that|this|my|a|an)\s+/,'');
const clean=value=>String(value||'').trim().replace(/[.!]+$/,'').trim();
const start=value=>clean(value).replace(/^please\s+/i,'').replace(/^(?:i\s+(?:will\s+|want\s+to\s+|would\s+like\s+to\s+)?|i['’]ll\s+)/i,'');
const words={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const amount=value=>Object.hasOwn(words,String(value).toLowerCase())?words[String(value).toLowerCase()]:/^\d+$/.test(String(value))?Number(value):null;
const knownRows=state=>[state.character,...list(state.party),...list(state.known?.actors)].filter(Boolean);
function unique(rows,reference,{title=false}={}){
 const wanted=norm(reference),matches=list(rows).filter(row=>[row.name,row.publicReference,...list(row.aliases),...(title?[row.title]:[])].filter(Boolean).some(name=>norm(name)===wanted));
 return matches.length===1?matches[0]:null;
}
function actorReference(state,reference){
 if(/^(?:me|myself|self|my character)$/i.test(clean(reference)))return state.character?.id||null;
 const rows=[...new Map(knownRows(state).map(row=>[row.id,row])).values()];return unique(rows,reference)?.id||null;
}
function singleClause(input){
 if(typeof input!=='string'||!input.trim()||input.length>20000)return false;
 if(/[?;\n`“”"]/.test(input)||/[.!]/.test(clean(input))||/^\s*'|\s'[^']*'(?:\s|[.!]|$)/.test(input))return false;
 if(/^\s*(?:ooc\b|out of character\b|reference\s*:|hypothetical\b|hypothetically\b|imagine\b|suppose\b|what if\b|can\b|could\b|may\b|might\b|would\b|should\b|shall\b|will\b|do\b|does\b|did\b|is\b|are\b|what\b|why\b|how\b|where\b|who\b)/i.test(input))return false;
 if(/\b(?:not|never|don't|dont|cannot|cant|can't|won't|wont|wouldn't|wouldnt|shouldn't|shouldnt|avoid|refrain|pretend|consider|considering|might|perhaps|maybe|if|unless|until|after|before|then|otherwise|when|once|while)\b/i.test(input))return false;
 return !/\b(?:and|also)\s+(?:i\s+)?(?:will\s+)?(?:attack|cast|equip|give|pay|travel|move|take|claim|collect|cover|turn|lift|use|spend|authorize|attempt|accept|roll|make|scout|ask)\b/i.test(input);
}
function enabled(state,key){try{return normalizeHomebrew(state.rules?.homebrew||{})[key]===true;}catch{return false;}}
const present=(state,id)=>id===state.character?.id||list(state.scene?.markers).some(m=>m.id===id)||list(state.party).some(a=>a.id===id&&a.locationId===state.scene?.id)||list(state.world?.actors).some(a=>a.id===id&&a.locationId===state.scene?.id);

/** Return null for unrelated prose, chat for an incomplete recognized action,
 * or one fully bound existing command. Core supplies its shared lexical helpers.
 */
export function interpretAdvancedPlayerIntent(input,state,content={},helpers={}){
 const chat=helpers.chat||(()=>({kind:'chat'})),command=helpers.command||((actionId,fields={})=>({kind:'action',actionId,...fields}));
 const plainStart=helpers.plainStart||start,normalize=helpers.normalize||norm,resolveKnownActor=helpers.actorReference||actorReference,find=helpers.unique||unique,quantity=helpers.quantity||amount;
 if(!singleClause(input)||helpers.safeInstruction&&!helpers.safeInstruction(input))return chat();
 const s=plainStart(input),hero=state.character;
 if(!hero)return null;
 const resolveActor=(context,reference)=>{
  if(/^(?:me|myself|self|my character)$/i.test(clean(reference)))return hero.id;
  if(normalize(reference)===normalize(hero.name))return knownRows(state).some(a=>a.id!==hero.id&&normalize(a.name)===normalize(reference))?null:hero.id;
  return resolveKnownActor(context,reference);
 };
 let match;

 // A source route is bindable only while its own existing public action card
 // is offered. Selecting a companion asks; it does not assert their agreement.
 const sourceActions=sourceSceneActions(state);
 match=s.match(/^(?:scout|survey)\s+(?:the\s+)?(lower[- ]track(?:\s+bypass)?|lower\s+track)$/i);
 if(match){const row=sourceActions.find(a=>a.command.actionId==='source-scout-route'&&a.command.options.actorId===hero.id);return row?structuredClone(row.command):chat();}
 match=s.match(/^ask\s+(.+?)\s+to\s+(?:scout|survey)\s+(?:the\s+)?(lower[- ]track(?:\s+bypass)?|lower\s+track)$/i);
 if(match){const id=resolveActor(state,match[1]),row=sourceActions.find(a=>a.command.actionId==='source-scout-route'&&a.command.options.actorId===id);return row&&id!==hero.id?structuredClone(row.command):chat();}
 match=s.match(/^(?:take|follow|travel\s+(?:along|via))\s+(?:the\s+)?(?:verified\s+)?lower[- ]track(?:\s+bypass)?(?:\s+with\s+(.+))?$/i);
 if(match){
  const row=sourceActions.find(a=>a.command.actionId==='source-travel-route');if(!row||!match[1])return chat();
  const expected=list(row.command.options.actorIds),refs=match[1];let ids;
  if(/^(?:the\s+|my\s+)?(?:whole\s+|entire\s+)?party$/i.test(refs))ids=[hero.id,...list(state.party).map(a=>a.id)];
  else{const pieces=refs.split(/\s*(?:,|\band\b)\s*/i);if(pieces.some(p=>!p))return chat();ids=[hero.id,...pieces.map(ref=>resolveActor(state,ref))];}
  if(ids.some(id=>!id)||new Set(ids).size!==ids.length||ids.length!==expected.length||!ids.every(id=>expected.includes(id)&&present(state,id)))return chat();
  return command('source-travel-route',{options:{routeId:row.command.options.routeId,actorIds:ids}});
 }

 match=s.match(/^(?:take|follow)\s+(?:the\s+)?water[- ]hatch\s+route\s+to\s+(.+?)\s+with\s+(.+?),\s*with\s+(.+)$/i);
 if(match){
  const destination=find(state.known?.locations,match[1]),guideId=resolveActor(state,match[2]);
  if(!destination||!guideId||guideId===hero.id)return chat();
  const routes=list(content.adventure?.routes).filter(r=>r.waterHatch?.ownerActorId===guideId&&list(state.known?.facts).some(f=>f.id===r.alternativeAccessFactId)&&((r.from===state.scene.id&&r.to===destination.id)||(r.bidirectional!==false&&r.to===state.scene.id&&r.from===destination.id)));
  if(routes.length!==1||!present(state,guideId))return chat();
  const escortIds=/^no escorts$/i.test(match[3])?[]:match[3].replace(/^escorts?\s+/i,'').split(/\s*(?:,|\band\b)\s*/i).map(ref=>resolveActor(state,ref));
  if(escortIds.some(id=>!id||id===hero.id||id===guideId||!present(state,id))||new Set(escortIds).size!==escortIds.length)return chat();
  return command('travel',{locationId:destination.id,options:{approach:'water-hatch',guideId,escortIds}});
 }

 match=s.match(/^(?:use|perform)\s+(?:my\s+)?Figure\s+It\s+Out\s+(?:on|for|with)\s+(.+?)(?:\s+(?:skill\s+)?check)?\s*,?\s+(?:spending|using|with)\s+(\w+)\s+(?:Martial\s+Points?|MP)$/i);
 if(match){
  const skill=find(hero.skills,match[1]),points=quantity(match[2]),pool=list(hero.resources).find(r=>r.id==='martialPoints');
  if(!enabled(state,'martialPoints')||hero.homebrew?.martialEnrolled!==true||!skill||skill.proficient!==false||!Number.isSafeInteger(skill.modifier)||!Number.isInteger(points)||points<1||points>10||!(pool?.current>=points))return chat();
  return command('martial-exploit',{skillId:skill.id,options:{exploitId:'figure-it-out',points}});
 }
 if(/^(?:use|perform)\s+(?:my\s+)?Figure\s+It\s+Out\b/i.test(s))return chat();

 match=s.match(/^(?:make|roll|attempt|perform)\s+(?:a\s+|an\s+|my\s+)?(.+?)\s+(?:skill\s+)?check$/i);
 if(match){const skill=find(hero.skills,match[1]);return skill&&Number.isSafeInteger(skill.modifier)?command('check',{skillId:skill.id}):chat();}

 match=s.match(/^(?:claim|collect)\s+(?:the\s+|my\s+)?(.+?)(?:\s+reward)?(?:\s+for\s+(.+))?$/i);
 if(match){
  const quests=match[2]?[find(state.known?.quests,match[2],{title:true})].filter(Boolean):list(state.known?.quests);
  let rewards=quests.flatMap(q=>list(q.rewards).map(r=>({...r,quest:q}))).filter(r=>r.available===true&&r.status==='earned'&&!list(r.quest.claimedRewards).some(p=>p.id===r.id));
  if(!/^reward$/i.test(match[1])||!match[2])rewards=rewards.filter(r=>find([r],match[1]));
  if(rewards.length!==1)return chat();
  const reward=rewards[0],definition=list(content.adventure?.quests).find(q=>q.id===reward.quest.id),source=list(definition?.rewards).find(r=>r.id===reward.id);
  if(!source||!Number.isSafeInteger(reward.amountCp)||reward.amountCp<=0||source.amountCp!==reward.amountCp)return chat();
  return command('claim-reward',{options:{questId:reward.quest.id,rewardId:reward.id}});
 }

 const mechanism=content.adventure?.mechanism,onMechanism=content.adventure?.id==='glass-below-the-water'&&mechanism?.id==='glass-pressure-engine'&&state.scene?.id===mechanism.locationId;
 match=s.match(/^cover\s+(?:the\s+)?(left|right)\s+shutter$/i);
 if(match)return onMechanism?command('mechanism',{options:{step:`cover-${match[1].toLowerCase()}`}}):chat();
 if(/^(?:turn|operate)\s+(?:the\s+)?vent\s+wheel$|^vent\s+(?:the\s+)?(?:pressure|mechanism)$/i.test(s))return onMechanism?command('mechanism',{options:{step:'vent'}}):chat();
 match=s.match(/^(?:lift|extract|remove)\s+(?:the\s+)?(?:inactive|depressurized|inert)\s+prism\s+with\s+(?:help\s+from\s+)?(.+)$/i);
 if(match){
  const helperId=resolveActor(state,match[1]);
  if(!onMechanism||!helperId||helperId===hero.id||!present(state,helperId)||state.world?.relationships?.[helperId]?.mechanismHelp!==true)return chat();
  return command('mechanism',{options:{step:'lift',helperIds:[helperId]}});
 }
 if(/^(?:lift|extract|remove)\s+(?:the\s+)?(?:active|pressurized)\s+prism$/i.test(s))return onMechanism?command('mechanism',{options:{step:'lift-active'}}):chat();
 if(/^(?:lift|extract|remove)\s+(?:the\s+)?(?:(?:inactive|active|pressurized|depressurized|inert)\s+)?prism\b/i.test(s))return chat();

 // Every material/resource quantity must be stated and must match the exact
 // offered opportunity. Neither actor consent nor a successful result is set.
 match=s.match(/^(?:attempt|accept)\s+(?:the\s+)?(.+?)\s+(?:revival(?:\s+attempt)?\s+)?for\s+(.+?)\s*,\s*authorizing\s+(.+)$/i);
 if(match){
  if(!enabled(state,'revival')||state.combat)return chat();
  const targetId=resolveActor(state,match[2]),method=normalize(match[1]);if(!targetId)return chat();
  const candidates=list(state.world?.revivalOpportunities).filter(o=>o.targetId===targetId&&o.eligible===true&&!o.used&&o.interactionsResolved===true&&o.locationId===state.scene?.id&&normalize(o.method)===method&&Array.isArray(o.costs));
  if(candidates.length!==1)return chat();const opportunity=candidates[0];
  if(!knownRows(state).some(a=>a.id===opportunity.providerId)||!present(state,opportunity.providerId))return chat();
  const costText=match[3],matched=[];
  if(!opportunity.costs.length){if(!/^(?:no\s+costs|zero\s+costs|zero\s+expenditure)$/i.test(costText))return chat();}
  else{
   const parts=costText.split(/\s*(?:,|\band\b|\bplus\b)\s*/i);if(parts.length!==opportunity.costs.length)return chat();
   for(const part of parts){
    const parsed=part.match(/^(\w+)\s+(.+?)\s+from\s+(.+)$/i);if(!parsed)return chat();
    const count=quantity(parsed[1]),ownerId=resolveActor(state,parsed[3]);if(!Number.isInteger(count)||count<1||!ownerId)return chat();
    const owner=[hero,...list(state.party)].find(a=>a.id===ownerId);
    const matches=opportunity.costs.filter(cost=>{
     const itemId=cost.itemId||cost.resourceId;if(cost.actorId!==ownerId||cost.count!==count||Boolean(cost.itemId)===Boolean(cost.resourceId))return false;
     const owned=cost.itemId?list(owner?.inventory).find(i=>i.id===itemId):list(owner?.resources).find(r=>r.id===itemId);
     return [cost.name,cost.label,owned?.name,itemId].filter(Boolean).some(name=>normalize(name)===normalize(parsed[2]));
    });
    if(matches.length!==1||matched.includes(matches[0]))return chat();matched.push(matches[0]);
   }
  }
  return command('revival-attempt',{targetId,options:{attemptId:opportunity.id,acceptRevival:true,authorizeCosts:true}});
 }
 if(/^(?:attempt|accept)\s+.*\b(?:revival|revivify|resurrection|raise\s+dead)\b/i.test(s))return chat();

 // use-item is listed in the old validator but has no runtime resolver. Keep
 // it in chat for honest adjudication; do not claim that consuming it works.
 if(/^(?:drink|consume|apply|use)\s+(?:my\s+|the\s+|a\s+|an\s+)?(.+)$/i.test(s)){
  const item=s.replace(/^(?:drink|consume|apply|use)\s+(?:my\s+|the\s+|a\s+|an\s+)?/i,'');if(find(hero.inventory,item))return chat();
 }
 return null;
}

/** A question records missing choices only. Core must reconstruct this
 * descriptor against the current state before joining a reply and re-binding.
 * Remove terminal punctuation from {input} when filling replyTemplate.
 */
export function getAdvancedIntentClarification(input,state,content={},helpers={}){
 if(!singleClause(input)||helpers.safeInstruction&&!helpers.safeInstruction(input))return null;
 const plainStart=helpers.plainStart||start,normalize=helpers.normalize||norm,resolveActor=helpers.actorReference||actorReference,s=plainStart(input);
 const describe=(actionId,missingFields,question,replyTemplate)=>({actionId,missingFields,question,originalInput:input,replyTemplate});
 const mechanism=content.adventure?.mechanism;
 if(/^(?:lift|extract|remove)\s+(?:the\s+)?(?:inactive|depressurized|inert)\s+prism$/i.test(s)&&content.adventure?.id==='glass-below-the-water'&&mechanism?.id==='glass-pressure-engine'&&state.scene?.id===mechanism.locationId)return describe('mechanism',['helperIds'],'Who has agreed to help you lift the inactive prism? Name the helper.','{input} with {reply}');
 if(/^(?:take|follow|travel\s+(?:along|via))\s+(?:the\s+)?(?:verified\s+)?lower[- ]track(?:\s+bypass)?$/i.test(s)&&sourceSceneActions(state).some(a=>a.command.actionId==='source-travel-route'))return describe('source-travel-route',['actorIds'],'Who should travel with you? Name every companion or say “the whole party”. Their agreement remains independent.','{input} with {reply}');
 const match=s.match(/^(?:attempt|accept)\s+(?:the\s+)?(.+?)\s+(?:revival(?:\s+attempt)?\s+)?for\s+(.+)$/i);
 if(match&&enabled(state,'revival')&&!state.combat){
  const targetId=/^(?:me|myself|self|my character)$/i.test(match[2])||normalize(match[2])===normalize(state.character?.name)?state.character?.id:resolveActor(state,match[2]);
  const candidates=list(state.world?.revivalOpportunities).filter(o=>o.eligible===true&&!o.used&&o.interactionsResolved===true&&o.locationId===state.scene?.id&&o.targetId===targetId&&normalize(o.method)===normalize(match[1])&&Array.isArray(o.costs));
  if(candidates.length===1)return describe('revival-attempt',['costs'],'State every exact cost you authorize, including its quantity and owner—for example, “1 Diamond from me”. If the established attempt has no costs, say “no costs”.','{input}, authorizing {reply}');
 }
 return null;
}

/** An attempt permits the DM to adjudicate one of these initialized skills if
 * the actual situation needs a check. It does not mandate a roll or supply a
 * DC, modifier, target, advantage, resource spend, time or successful outcome.
 */
export function getAttemptScope(input,state,helpers={}){
 if(!singleClause(input)||helpers.safeInstruction&&!helpers.safeInstruction(input))return null;
 const plainStart=helpers.plainStart||start,s=plainStart(input);let ids=[],detail='';
 let match=s.match(/^(?:search|inspect|examine|investigate|study)\s+(.+)$/i);
 if(match){detail=match[1];ids=['investigation','perception'];}
 else if((match=s.match(/^listen\s+(?:carefully\s+|closely\s+)?(?:at|for)\s+(.+)$/i))){detail=match[1];ids=['perception'];}
 else if((match=s.match(/^(?:climb|scale|swim|jump|leap)\s+(.+)$/i))){detail=match[1];ids=['athletics'];}
 else if((match=s.match(/^(?:balance|tumble)\s+(.+)$/i))){detail=match[1];ids=['acrobatics'];}
 else if((match=s.match(/^(?:sneak|hide)\s+(.+)$/i))){detail=match[1];ids=['stealth'];}
 else if((match=s.match(/^(?:track|follow\s+(?:the\s+)?tracks\s+of)\s+(.+)$/i))){detail=match[1];ids=['survival'];}
 if(!detail||detail.length<3||/^(?:for\s+)?(?:some\s+)?(?:work|jobs?|quests?|adventures?|rumou?rs?|someone|something|anything)$/i.test(detail)||/\b(?:and|also|or|i|we|he|she|they|you)\b|[,:]/i.test(detail)||/\b(?:check|dc|advantage|disadvantage|spend|spending|using|roll|rolling|automatically|successfully)\b/i.test(detail))return null;
 if(ids.includes('investigation')&&/\b(?:magic|magical|arcane|runes?|spells?|glyphs?)\b/i.test(detail))ids.push('arcana');
 const skillIds=ids.filter(id=>list(state.character?.skills).some(skill=>skill.id===id&&Number.isSafeInteger(skill.modifier)&&skill.modifier>=-20&&skill.modifier<=30));
 return skillIds.length?{skillIds}:null;
}
