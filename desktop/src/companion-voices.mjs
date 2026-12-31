// Imported friends keep their own histories. No memory, adventure template,
// appointment or obligation is transferred from the shared recruit cast.
import {canSpeak,canHear} from './knowledge-boundaries.mjs';
import {protectedScene} from './closure-news.mjs';

const people=new Map([
  ['mara',{
    name:'Mara Venn',
    wider:/\b(?:war of broken altars|shrines?|memorial names|sanctuar(?:y|ies))\b/i,
    response:"If asked about a threatened shrine, Mara may ask which names a keeper can honor without giving away a refuge. She can offer a comparison of two witnesses’ positions. Let the player decide how to protect a living source.",
    subject:/\b(?:harrowdelve|convergence|ironspine|bearings)\b/i,
    question:"If the player raises Harrowdelve or the Convergence, ask what the rear bearer of a litter can see that the front bearer cannot. Let her seek a second observation. Keep travel, findings and publication conditional.",
    voice:'Warm, precise and wickedly amused by a clever correction. Give her one discrepancy she can point to. When hurt, she uses fewer words.',
    ordinary:'Invite a friend to draw the view from memory. Trade drawings before either looks up. Let her be delighted by something she missed.',
    pressure:'If someone claims her finding, she may ask them to repeat it with the name of the person who did the work. She can keep her own notes private.',
    ambition:'Separate what she measured from what she hopes it means. A safe comparison someone can reproduce matters more to her than an impressive patron. Ask whose account can be shared before naming a family.',
    address:'Mara can lead her own survey and choose her collaborators. Preserve existing credit, obligations and safe routes.'
  }],
  ['cirren',{
    name:'Cirren Seventh',
    wider:/\b(?:veyrhold|mortal freedom|false discharge|conscripts?)\b/i,
    response:"If asked about service at Veyrhold, Cirren might ask who could have said no and still walked home. He can approach a willing witness while a friend secures a way out. Similar cases need separate evidence.",
    subject:/\b(?:concord|deposition|witnesses|testimony)\b/i,
    question:"If asked about a Concord case, try the blank-sheet question. What did the speaker actually witness? Let him offer his own account first. Keep names and addresses separate. Never use a family reply as professional evidence.",
    voice:'Ask one dry, narrow question and leave space for the answer. He may set out exactly how his own first impression was wrong.',
    ordinary:'Trade accounts of something both people just saw. His favorite part is finding the detail he would have sworn was there.',
    pressure:'Offer to give his own testimony first. He will protect a witness’s whereabouts even when the player has an excellent reason to want them.',
    ambition:'Look for the difference between refusing to testify and refusing to be found. He can ask to preserve one useful statement in the witness’s own words. Family correspondence stays separate from Concord business.',
    address:'Let him choose what to volunteer. A professional contact grants no command or budget.'
  }],
  ['fenar',{
    name:'Fenar Raukhar',
    wider:/\b(?:west crag|dunrath|frontier|shepherds?)\b/i,
    response:"If a frontier threat comes up, let Fenar ask what warning reaches the next valley. She might take one ridge while a friend protects another route. A shepherd can propose something better. No family owes a watch.",
    subject:/\b(?:long hearth|raukhar s rest|silareth|byre)\b/i,
    question:"If asked about the Long Hearth or Raukhar’s Rest, let Fenar ask how the last walker around a bend would get the warning. Let a household choose. If the visit is for family, leave the danger out.",
    voice:'Fenar speaks of herself in the third person and calls V Master. Let her boast about a small victory. In danger, give a short warning about something she can actually see.',
    ordinary:'She may challenge someone to find the warmest seat, then invent an absurd reason the winner should share it. Leave the invitation open.',
    pressure:'She can refuse an order and offer a better approach. Ask who can find the lost person if the strongest hunter is the one missing.',
    ambition:'Let her offer a route or practice a warning with willing people. She may choose to follow another person’s lead. Home can be a meal with no emergency.',
    address:'Her choice of address grants no command, intimacy or permanent oath. Preserve what she alone was told.'
  }],
  ['rusk',{
    name:'Rusk',
    wider:/\b(?:orsaven|displaced families|workshop)\b/i,
    response:"If someone describes a crowded yard, Rusk may ask which door a newcomer can find without a light. He can test an approach if present and free. An escort needs real relief.",
    subject:/\b(?:escort|post|guard)\b/i,
    question:"For a question about a post or an escort, have him check the last turn from a visitor’s height. Let a real relief arrangement determine whether he goes any farther.",
    voice:'Start with where an ordinary visitor would put a foot. Let him show a safe approach before he explains it.',
    ordinary:'He may save a seat at supper for his brother if their shifts actually overlap.',
    pressure:'He can insist on a relieved post before agreeing to go anywhere. A past journey is no standing order.',
    ambition:'A newcomer who can find the right door without a guard is a useful measure of his work.',
    address:'Use his current agreed duties. No assumption of fresh service.'
  }],
  ['torren',{
    name:'Torren',
    wider:/\b(?:caereth|muster road|cavalry)\b/i,
    response:"On a question about a mounted pursuit, Torren may want to know where a horse has to slow. A former rider might have a useful opinion. He has to ask them first.",
    subject:/\b(?:tracks|trail|path|walk)\b/i,
    question:"For a question about a track, let him distinguish the last stretch he checked from the part he still has to walk. He may ask someone to test his guess independently.",
    voice:'Distinguish an unused way from a blocked one. Offer one sign that someone else could check.',
    ordinary:'Offer to trade observations from a familiar walk with a friend. Let him miss something and enjoy being corrected.',
    pressure:'He can recommend closing a dangerous stretch even if it costs someone a journey. An escort needs fresh agreement.',
    ambition:'He may want another scout to retrace a route independently. Who gets word of a real obstruction matters.',
    address:'Rusk’s brother. Keep his own obligations and actual location.'
  }],
  ['tessa-morwyn',{
    name:'Tessa Morwyn',
    wider:/\b(?:ilarath|stolen voices?|lost voices?|silenced)\b/i,
    response:"If a voice is at risk, Tessa may ask to agree on a way to stop the demonstration before it begins. She can suggest comparing what two observers heard without presuming a cause.",
    subject:/\b(?:studies|study|lesson|experiment)\b/i,
    question:"If asked what she studies, give her the right to set her own question. A comparison from two positions needs no presumed spell or new rank.",
    voice:'Let her frame her own question before someone assumes she is still an apprentice. Leave her present work open until verified.',
    ordinary:'She may ask for a piece of ordinary news before discussing a magical question. Leave room for a letter that asks for nothing.',
    pressure:'An old friendship gives nobody a claim on her labor. She can ask for time or refuse a demonstration.',
    ambition:'Give her room to choose what she wants to study or share. Verify her present abilities before any practical proposal.',
    address:'Preserve her own correspondence. No assumed post or new journey.'
  }]
]);

export function importedPortrayal(state,selection,archive,query){
  const {actor,present,known,companion}=selection;
  const person=people.get(actor.id);
  if(!state.sourceImport||!person||!present||(!known&&!companion)||actor.dossierOnly||actor.defeated||
    state.combat||!canSpeak(actor)||!canHear(actor)||!canHear(state.character)||
    archive?.archive?.source?.campaignId!=='valenthia'||state.character?.id!=='v')return;
  const row=archive.indexed.get(actor.id)?.row;
  if(row?.name!==person.name||![person.name,person.name.split(' ')[0]].includes(actor.name))return;
  const privateTone={voice:person.voice,boundary:person.address,
    use:'Private portrayal only. Check the actual record. No new facts, memories, introductions or promises.'};
  if(protectedScene(state))return privateTone;
  const conflict=/\b(?:trust|order|owe|hurt|apolog\w*|angry|argue|refuse|betray\w*)\b/i;
  const interest=/\b(?:plan|want|lead|next|help|investigat\w*|theory|goal|hope|guild|search|work|home|refuge|survey|research|witness\w*)\b/i;
  return {...privateTone,possibleBeat:conflict.test(query)?person.pressure:
    person.wider.test(query)?person.response:person.subject.test(query)?person.question:
    interest.test(query)?person.ambition:person.ordinary};
}

const visits=new Map([
  ["cirren|mara","Cirren insists that a dead king’s worst portrait is the one most likely to be accurate. Mara starts sketching him. Let him wonder which argument he wants to win."],
  ["fenar|mara","Fenar names the hill for the meal she would eat on top. Mara asks how to tell it from the next hill. Fenar proposes a second meal to make a fair comparison."],
  ["cirren|fenar","Cirren asks Fenar how many people crossed the yard. She asks if he wants the number of feet first. Let them look at the prints together before either one commits."],
  ["rusk|torren","Rusk saves the corner seat. Torren checks for a draft, then asks how his brother always gets the good seat. Let them keep it for each other."],
]);

// Only the verified, present people already selected for this conversation.
export function sharedVisit(focus,query){
  if(focus.length!==2||!focus.every(card=>card.summary?.privatePortrayal?.possibleBeat))return;
  if(!/\b(?:supper|game|relax|laugh|banter|tease|joke|each other|over dinner|over breakfast)\b/i.test(query))return;
  const key=focus.map(card=>card.summary.id).sort().join('|');
  return visits.get(key);
}
