// Explicit reference requests are read-only throughout the request, including
// follow-up model calls. Selection below changes preloading, never authorization.
const prefix = /^(?:[*_]{0,2}\s*)?(?:[([{/]\s*)?(?:(?:o\.?o\.?c\.?|out[ -]of[ -]character)(?=$|[\s:;,!?./)\]}\-–—*_])|reference\s*:)/i;
// Only a standalone eligibility inquiry is read-only. Leave actual class
// choices, play followed by a question and requests to apply a level alone.
const eligibility = /^(?:(?:can|could|may|should|do) (?:i|we) (?:level[ -]?up|advance to level \d+)|(?:am i|are we) (?:ready|eligible) (?:to level[ -]?up|for (?:a level[ -]?up|level \d+))|(?:did i|have i|have we|did we) (?:earn|earned|unlock|unlocked) (?:a level[ -]?up|level \d+|my next level))(?: (?:now|yet|right now|already))?[.!?]*$/i;
export const isReference = input => prefix.test(input.trimStart()) || eligibility.test(input.trim()) ||
  /(?:^|\s)[([]\s*(?:ooc|out[ -]of[ -]character)\s*[\])]\s*$/i.test(input);

export const EXPAND = {
  type:'function', name:'more_tools', strict:true,
  description:'Expose all remaining tools for this conversation, including detailed reads, history, adjudication and images. A reference question stays read-only.',
  parameters:{type:'object',properties:{},required:[],additionalProperties:false}
};

export function chooseMode(state,input,topics,speaker=null) {
  if (isReference(input)) return 'reference';
  if (state.combat || (state.sourceImport&&!speaker) || state.world?.journey || state.progression?.awards?.some(a=>a.announcedBy&&!a.appliedBy) || input.length > 650 ||
      /(?:\blevel\b|\bmilestone\w*\b|\badvance\w*\b|\bspell\w*\b|\b(?:sorc|sorcerer)\s*\d|\bmagic missile\b)/i.test(input)) return 'play';
  const procedural = ['combat','rest','hazard','travel','shop','economy','encounter','dispute','exploration','rules','closure','offer'];
  if (procedural.some(key=>topics.has(key))) return 'play';
  return 'conversation';
}

const common = new Set(['campaign_record_read','recall_memory','world_search','world_read','project_guidance_read',
  'local_research','reference_2014','calculate','more_tools']);
const play = new Set(['record_scene','record_fiction','resolve_action','finish_turn','roll_dice','apply_effects','apply_level_up']);
const visual = new Set(['show_visual','search_visuals','visual_unavailable']);
const asksVisual = /\b(map|atlas|art|image|portrait|picture|show|look[s]? like|illustration|visual)\w*\b/i;

export function toolsForMode(tools,mode,readNames,input,expanded) {
  if (!mode || mode==='play') return tools;
  return tools.filter(t=>{
    if (mode==='reference' && !readNames.has(t.name)) return false;
    return expanded || common.has(t.name) ||
      (mode==='conversation' && play.has(t.name)) ||
      (mode==='reference' && (t.name==='preview_level_up'||t.name==='inspect_source_domains'||t.name==='inspect')) ||
      (visual.has(t.name) && (mode==='conversation'||asksVisual.test(input)));
  });
}

export const CHECKED_PLAY = [
  'A short same-day walk back along the same ordinary route is supported. Submit travel with reversed endpoints and the original duration, travelers, risk, region, terrain, pace and journey details. Keep the earlier daily check and supplies. Stop for new obstacles or decisions.',
  'For a player taking Dodge use resolve_action with commandJson {"kind":"action","actionId":"dodge"}. The calculator applies disadvantage and expiry. To stand from prone use resolve_action with actionId "stand-up". If the player explicitly ordered a follow-up on successful standing, use the returned result before proceeding. Do not ask again after the condition is met. Do not use a condition label or roll supplemental attack dice.',
  'For a simple choice, use the supplied scene, commitments and recent dialogue first. Retrieve only missing facts needed for this action, grouping independent calls in one round. Once grounded, submit independent records together with finish_turn when no unknown result or decision intervenes. Never seek alternate versions of an established fact or re-offer declined work through a different messenger.',
  'The app will display verified outcomes. Keep the answer natural. Narrate only actions and outcomes supported by the completed tools. Never announce a roll, spend, discovery, resolved check, spell learned, time change or movement that you did not record.',
  'Give every nontrivial mechanical result its actual public evidence. Never publish private rolls. The application supplies the level-up confirmation from the resulting character. Preserve any scene prose separately.',
  'Answer a grounded question directly in one response. Batch independent reads in one call and use supplied material before searching. Keep the same operation identity for the same step. Never repeat successful changes or rolls. A refused proposal gives no authority.',
  'If an action, reward or ability needs a choice, say what remains open. Distinguish when news was sent, received and heard. Preserve the same facts in dialogue and its record. Stop at the first decision. No time elapses for administration.'
].join(' ');

export const REFERENCE_DIRECTION = [
  'Read-only reference question. Answer directly from verified current values and allowed history when sufficient. No fictional action, discovery, change of time, player decision, spending, roll or finish_turn. Keep secrets private.',
  'Answer in one response if possible. For missing information, batch independent reads. Use more_tools for additional reads. The user controls their player character. Examples must be explicitly hypothetical.'
].join(' ');
