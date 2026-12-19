// These hints affect transport and presentation. The adjudicator remains
// responsible for presence, hearing, disclosure, authority and every change.
export function directCompanion(state,input) {
  input=input.replace(/\?\s*["”’']?\s*(?:we stay where we are|we stay put|without moving|we do not move)\.?$/i,'?');
  if(!state.sourceImport || state.combat || state.world?.journey || input.length>240 ||
    state.progression?.awards?.some(a=>a.announcedBy&&!a.appliedBy) ||
    !/\?\s*["”’']?\s*$/.test(input) ||
    /\b(?:roll|check|persuade|cast|scout|search|inspect|investigate|pay|offer|spend|order|give|take|lend|buy|sell|use|wait|attack|send|travel|rest|leave|move|follow|go|help|fight|join|deal|promise|trade|convince|then|forward|minutes?|hours?)\b/i.test(input))return null;
  const parts=input.toLowerCase().match(/[\p{L}’-]+/gu)||[];
  const matched=(state.party||[]).filter(actor=>{
    const name=actor.name?.toLowerCase().split(/\s+/)[0];
    return name?.length>=3 && parts.includes(name) && !actor.defeated && actor.hp?.current!==0;
  });
  return matched.length===1?matched[0].id:null;
}

export function simpleSpeech(args,speakerId,playerId) {
  return args.events.every(record=>{
    try {
      const e=JSON.parse(record.eventJson);
      return e.kind==='dialogue'&&e.speakerId===speakerId&&e.audienceIds.includes(playerId)&&
        !e.companion&&!e.developmentId&&!e.threadId&&!e.askPlayer;
    }catch{return false;}
  });
}

// A batch is just ordered calls. Re-evaluate against the actual state after
// each success, including on receipt replay. A skipped call never owns dice.
export function stopSequence(state,result,previousRound,targetId) {
  const c=state.combat;
  if(!c || c.round!==previousRound || c.pendingReaction || result?.pendingReaction ||
    result?.ok===false || result?.askPlayer || result?.stopForDecision || result?.stop ||
    result?.completed===false || result?.defeated || result?.killed || state.character.hp?.current<=0)return true;
  const next=c.order[c.index]?.id;
  if(!next||next===state.character.id||result?.nextActorId!==next)return true;
  return [state.character,...(state.party||[]),...(state.world?.actors||[])].some(actor=>
    actor.id===(result?.targetId??targetId)&&(actor.hp?.current<=0||actor.defeated));
}

export const combatDirection=[
  'For independent adjacent NPC turns, submit successive npc_turn calls together in initiative order in one response. Only use known actors and their own tactics. Use distinct operation IDs.',
  'Never plan through a reaction, a player turn, a new round, a hazard, an unknown ruling or a decision that depends on another result. Reassess after any interruption. Use the calculators once per action.',
  'Lead with what the blow or maneuver changed. Make the next threat, remaining opportunity and immediate decision clear. Keep exact public mechanics together after the scene, with no private rolls.'
].join(' ');

export function soloDirection(state,input){
  const base='Use one vivid detail the character can perceive. Keep a routine answer to a few sentences unless the player asks for more. Put the consequence or a character’s actual answer first. Match the length to the stakes. End at the next real choice, without a compulsory menu or a repeated recap. Put a price, irreversible risk or reaction in plain sight before commitment. Let good plans remove obstacles and resolved problems stay resolved.';
  if(state.combat||/\b(?:attack|initiative|start combat|quick toss)\b/i.test(input))return base+' '+combatDirection+
    ' Batch independent reads for the next actors together. If apply_effects fully resolves an NPC action, put its required npc_turn wait in the same response after the effects when no uncertainty or reaction intervenes. Combine a final known finish_turn with all independent illustration searches for missing subjects. Retain genuine decisions and public dice.';
  const social=' At a natural opening let one companion take a small initiative grounded in a known desire, private knowledge boundaries and their own voice. Let them disagree, misread, joke or stay quiet. Never decide for the player. Use a remembered detail only when verified. Vary intensity and allow a quiet ending.';
  const leisure=/\b(downtime|festival|games?|tavern|relax|fish(?:ing)?|decorate|hobby|craft|shopping|sightseeing|competition|day off|for fun)\b/i.test(input);
  const side=state.world?.journey?null:sideStories.find(s=>input.trim().startsWith(s.prompt));
  const preparation=side?' Optional local preparation only. Check existing sources, location, offers and prior refusals first. Never override an established fact, insert a conflict into a protected scene or repeat a resolved story. If unsuitable, explain what is actually here. Reveal through ordinary evidence. No agreement, spending, time, reward or skill outcome is implied. '+side.prep:'';
  return base+social+preparation+(leisure?
    ' Follow the chosen pleasure for its own sake. Ground an available pastime in the actual place. Give it a texture and a small choice of style or company. No mandatory hook, interruption, time jump, charge or item gain. Check actual clocks and permissions before advancing anything.':'');
}

// Only the public invitations are in the renderer. These private possibilities
// never enter a campaign unless a fitting event passes normal adjudication.
const sideStories=[
  {prompt:'I look for a friendly game at a tavern.',prep:'If a suitable game is happening, a retired ferryman offers to teach the local dice game. He plays for stories. He wants to hear about a real place outside his valley. The quiet player at the table taught him the game and knows he always forgets one rule. Let the player watch, play for free, trade a tale or simply listen. Establish rules before any actual rolls. A good evening or a new acquaintance is enough.'},
  {prompt:'I look for a craftsperson who might welcome help.',prep:'At a working boatyard or riverside workshop, a carved prow is due to be repainted. Its maker wants to keep the old name. The new owner wants a clean start. The old lettering on the underside is still sound. Let the player ask why, offer a design, try a sample with permission or walk away. If they help, remember the actual design on a later visit. No free ownership, compulsory dispute or assumed payment.'},
  {prompt:'I look for a local trail worth exploring.',prep:'At a suitable highland trail, a shepherd can point out a wind harp that has fallen silent. A slipped peg and a nest in the frame give two different reasons to pause. From below the player can hear one low note when the wind changes. Inspecting the frame, seeking the maker, listening from below and leaving the nest undisturbed are all meaningful. Establish real route hazards and timing before travel. Let the outcome stand without adding an ambush.'}
];
