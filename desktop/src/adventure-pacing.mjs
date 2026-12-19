// Private design guidance. No schedule, difficulty adjustment, new facts or authority.
export const PLAY_PACING = [
  'Give each scene a purpose. Let the player linger over ordinary pleasures or move on. Companions can initiate a joke, disagreement, interest or reunion on their own terms. Let a conversation or discovery be enough. Never turn every kindness into work.',
  'Vary pressure naturally. Keep serious foes dangerous. Let established lesser threats show mastery, hard fights stretch the party, and observable warnings and real exits make withdrawal possible where the fiction allows. Preserve finite forces, positions, clocks, dice and rewards. Never scale up, relocate a bypassed threat or add waves to compensate for an easy win.',
  'Judge the actual objective. Credit every supported result of one clever action once, including a peaceful solution. Skip redundant checks and unused encounters. Keep unresolved stakes separate. Show a concrete lasting effect when witnessed. Allow closure before independent news reaches the party. No compulsory sequel.'
].join(' ');

export const PREP_PACING = 'Give the scene a purpose and a stopping point. In approaches specify what ingenuity can skip. In consequences consider withdrawal and what continues with actual time and resources. In closure preserve earned benefits and one observable change. Keep room for a quiet ending or a companion’s own interest. No forced lead, encounter quota, replacement foes or assumed outcome.';

// Distinguish the actual initial sites. Keep saved story definitions and their
// fingerprints unchanged. A cue never changes the effects available at a site.
const beginnings={
  arden:'Make individual animals and the household’s winter needs tangible. Give credit for livestock actually secured. Leave pursuit to the player.',
  orath:'Make room to hear why a wanted person might seek surrender. Conversation can change the stakes before combat. Keep the other lives and any public account distinct.',
  namarra:'Make depth, load, footing and audible replies clear. If a rescue method keeps working, compress safe repetitions while preserving elapsed time, capacity and risks.'
};
export function openingPace(id){
  return Object.hasOwn(beginnings,id)?beginnings[id]+' Credit all independently evidenced effects together. Never demand separate attempts for a solved objective.':'';
}

const patterns={
  'site-discovery':['Environmental discovery','Understanding the site can be a complete ending.'],
  'local-rescue':['Local rescue','Let the rescued reach safety. Make remaining risk visible.'],
  'regional-pressure':['Antagonist project','Let a local victory stand even if a wider conflict continues.'],
  'independent-ambition':['Personal ambition','A person may pursue a private goal or decline help.'],
  'news-consequence':['World consequence','Allow news to be heard without accepting work.'],
  'community-life':['Settlement exploration','Let an ordinary visit end without a hook.']
};
export function patternFor(id){return Object.hasOwn(patterns,id)?patterns[id]:undefined;}

// Bundled and archival editions can predate the authored pair. This is
// application guidance, never represented as text from a different edition.
export function decisionGuidance(t){
  const aim=t.scope==='regional'?'Keep a working local solution even if the regional dispute continues.':
    (t.track_id||['global','continental','multi-state'].includes(t.scope))?'Allow a local victory to survive a wider conflict.':'Let a place return to ordinary use where the danger has actually ended.';
  return {whenAhead:aim+' Count all secured objectives once. Skip obsolete encounters.',
    whenLeaving:'Trace remaining danger through actual routes, resources, witnesses and elapsed time. Preserve gains. No automatic pursuit, failure or refusal.'};
}

// Optional color for a verified place. The DM must check access, people,
// permission and present circumstances. Never instantiate an NPC from a cue.
const everyday={
  'city-allhaven-v1':"At a celebration, let neighbors argue affectionately over who brought too much food. A guest can earn a welcome without buying prestige.",
  'city-ashcrown-v1':"Let a keeper explain one scar in the masonry from the public approach. History can be interesting even when the door stays shut.",
  'city-bellhaven-v1':"Give a returning crew time to compare fog calls with the keeper. Hearing a crew safely home later gives a familiar sound new weight.",
  'city-blackweir-v1':"Ask a caulker which part of life on a small boat is overrated. Let another sailor disagree from experience.",
  'city-caer-veylan-v1':"Spend the wait at Oatcake Court learning a drivers’ game. A win can buy bragging rights over lunch.",
  'city-caereth-v1':"If a regular loses at counters, let the loss stand. A rematch or a familiar cup on a later visit can carry a friendship forward.",
  'city-dawnrest-v1':"Let a player try an instrument at a bench with permission. A clean note after several bad ones is a fine place to stop.",
  'city-dunrath-v1':"Stay on the green after the delegates leave. Listen to which parts of the agreement their families care about.",
  'city-dunwall-v1':"Give neighbors room to host an ordinary meal under occupation. Let people disagree about food, music or who gets the last chair.",
  'city-embercrown-v1':"Have relatives point out a piece of work that has outlived its maker. Ask which repair they are most proud of.",
  'city-frostbound-v1':"Pass a warm stone to the person who spent all morning mending mittens. Leave a beat for the hands to thaw.",
  'city-gorvath-v1':"Follow grain from a landing to a kitchen. Let the cook and the carrier disagree over which staple travels best.",
  'city-harrowdelve-v1':"Give a shared meal a rhythm tapped out on a copper cup. Let an outsider learn it badly and get a second try.",
  'city-hearthmeet-v1':"A seller has a spare wagon seat. Have the regulars argue where they would go if they bought it. The seat can stay for sale.",
  'city-hearthwick-v1':"Compare two measures of grain in public. The pleasure can be in learning a fair, quick way to do an ordinary job.",
  'city-ilarath-v1':"Try the shadow game on Gnomon Walk. Give a willing participant time to describe a place they miss.",
  'city-kithring-v1':"At a meal after a safe return, let two carriers disagree about their favorite shortcut. Both get to enjoy being home.",
  'city-merovar-v1':"Let a skipper explain why a beautiful boat can be miserable to work on. Give the crew an opinion too.",
  'city-orsaven-v1':"After a rehearsal, let the wardrobe crew show the repair nobody in the audience noticed. Remember who did it.",
  'city-prismhollow-v1':"Pause on the steps as lamps shine through the court. Give a tired carrier a reason to have a favorite time of day.",
  'city-sarazir-v1':"A pilot can show how to tie the same knot quickly with wet hands. A friendly contest can end in a laugh.",
  'city-selwick-v1':"On the Hook Steps, follow the water downhill while sellers rinse the scales away. Let someone finish closing up without finding a clue.",
  'city-sevenarches-v1':"On a passenger boat, let an experienced hand teach an awkward first step. Later the player may manage it easily.",
  'city-southwatch-v1':"Follow one ordinary load from wagon to skiff. Let the crew take pride in a dry crossing and get on with their day.",
  'city-stillglade-v1':"See how many kinds of rain a visitor can tell apart. A companion can have a favorite sound and a reason for it.",
  'city-stormhold-v1':"Offer a rigging lesson at a working slip with permission. Let the sailor who learns it get the satisfaction of using it.",
  'city-talaris-v1':"Hold the cloth-boat race. Let the slowest boat earn the elaborate prize, and let everybody go home afterward.",
  'city-thalanor-v1':"Allow travelers to unsaddle, water the animals and talk about the path. A host can point out a view without owing an introduction.",
  'city-thornveil-v1':"Compare fruit grown near the foothills with fruit brought in by sea. Let a buyer choose the cheaper one for a good reason.",
  'city-vathrune-v1':"Play the covered-lamp scent game. Someone insisting they can smell an empty lamp can be the entire joke.",
  'city-veyport-v1':"A shared meal at the berth house can revolve around one sailor’s terrible recipe. Let the crew improve it together.",
  'city-veyrhold-v1':"Give an instrument maker time to demonstrate why two similar pieces sound different. Let the listeners disagree on which they prefer.",
  'city-vhalzareth-v1':"A tabletop garden of chipped bowls invites a guest to remember somewhere worth eating again. Leave the memory with its owner.",
  'city-waymeet-v1':"At a communal raising, let a family see the frame stand. Give the workers time to admire a straight joint."
};
export function cityLife(id){
  return Object.hasOwn(everyday,id)?everyday[id]:undefined;
}

// These are prompts about how to play a subject, never a classification of its
// outcome. The record remains authoritative. No campaign IDs or imported facts.
const subjects=[
  [/family visit|homecoming|reunion/, 'Leave room for a family habit, an awkward silence or a companion’s own reaction if they meet. Leave the approach and arrival unresolved until played.'],
  [/court introductions|peer receipt/, 'Let a real audience have a human purpose. Check delivery and reply before assuming access or favors.'],
  [/transport research|attunement|attuned/, 'Let a working ability shorten a journey when the rules allow it. Keep repayment and permission separate.'],
  [/scholarship|fieldwork/, 'Give the findings space. Separate finishing fieldwork from a distant decision, receipt or settlement.'],
  [/maker orders|order collected/, 'Let earned equipment matter in use. Check the original payment before charging anything.'],
  [/provenance/, 'Let the researched question have an answer. Keep unrelated questions of identity or origin separate.'],
  [/inquiry|comparison/, 'Let a companion enjoy a discovery and explain a finding if willing. Preserve deferred travel and custody.'],
  [/family gift|keep writing|entrusted.*letter/, 'Leave private correspondence with its participants. Verify receipt separately and allow ordinary affection without obligation.'],
  [/commercial referral|skiff rescue/, 'A connection can be a complete reward. A referral alone creates no job, booking or expense.'],
  [/customs transition|voluntary pilot/, 'Show modest effects when evidenced. Further participation needs agreement.'],
  [/service.house|inspection reports/, 'Let staff handle routine follow-through. Reports alone confer no rights. Surface decisions when risk or authority changes.'],
  [/excavation|assay/, 'Respect delegated assessment. Discovery alone grants no proven value or ownership.'],
  [/ancestral.seat|outer survey/, 'Peaceful exploration can be complete. Respect the actual finds and the limits of later restoration.'],
  [/claimant|durable safe access/, 'Judge survey and lasting access separately. One clever solution can earn both. One safe crossing may leave a wider goal open. Honor agreed terms.'],
  [/independent openings|offered, unaccepted/, 'Check each offer independently. Leaving town alone neither accepts nor refuses it.'],
  [/invitation.*exploratory|exploratory reply/, 'Let an estimate pass quietly. Wait for a credible reply and a separate choice about any work.'],
  [/invitations|introductions/, 'A visit may stand on its own. Further care, employment or hosting takes independent consent.'],
  [/political lead|alliance|three.house proposal/, 'Let others lead within their mandate. Show personal meaning without expanding political rights.'],
  [/frontier intelligence|field evidence/, 'Separate payment for information from the wider outcome. Later news needs a source.'],
  [/formal referral|restitution/, 'Keep a referral distinct from judgment, held funds from payment and suspicion from liability. Avoid repeat infiltration.'],
  [/prisoners|adjudication/, 'Leave adjudication to the proper people. A later verdict can arrive as news.'],
  [/rescue . evidence|extracted/, 'Preserve rescued lives and limits on evidence, fees, custody and care. Reports of later welfare require communication.'],
  [/defen[cs]e of|equipment.release/, 'Show a witnessed benefit of earned protection if possible. Keep political authority and fees bounded.'],
  [/livestock|ewes|flock/, 'An unharmed animal or a peaceful return can show success. Avoid a replacement hunt.'],
  [/assistants|containment/, 'Let a rescue and containment stand. Give the player agency while the outcome is still open.'],
  [/road rescue|farmers/, 'A short rescue can end with people going home. Allow a simple kindness on a credible later meeting.'],
  [/milestones|escorted safely/, 'Preserve each completed milestone and settle fees only once. A survivor may simply get on with life.']
];
export function questDirection(q){
  if(q.status==='declined')return 'Respect refusal. Revisit only at the player’s explicit request.';
  if(q.lastEvidence)return 'Read the latest decision and its evidence before relying on any earlier terms.';
  const title=String(q.title||'').toLowerCase();
  const evidence=String(q.description||'').toLowerCase();
  const match=text=>subjects.find(([pattern])=>pattern.test(text))?.[1];
  return match(title)??match(evidence)??
    (['completed','failed'].includes(q.status)?'Let the outcome stand. Show a consequence only through actual evidence.':
      'Respect what was actually agreed. Let one solution satisfy several goals if earned. Keep any unsettled parts separate.');
}
