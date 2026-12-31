// Private design guidance. No schedule, difficulty adjustment, new facts or authority.
export const PLAY_PACING = 'In plain words show who needs help and what the hero can change. Let companions take initiative. Allow quiet joys. Delegate routine steps. Show danger and exits. Preserve finite threats and costs. Never counter a bypass with new foes. Credit each earned effect once. Show whom it helped. Allow partial wins and closure.'

export const PREP_PACING = 'Compare the last few adventures and local alternatives. If different names leave the same threat, action and ending, rebuild the cause or offer a different opportunity. Honor player requests and ongoing stories first. Trace the ordinary route with all available help. If the player need only say yes twice, delegate or compress it. Rework only uncommitted future situations. Never introduce a hurdle after success. For every quest, test the first hearing. Who wants what, why now, and what could the hero try here? Rewrite unclear wording as a concrete observation or a short appeal from someone who knows. Give that person something useful to do. Provide a risky approach and a different way through. Explain who gains a real choice, what survives a partial win and how the change could be seen. Leave routine errands to staff. Give the scene a stopping point. In approaches specify what ingenuity can skip. In consequences consider withdrawal and what continues with actual time and resources. In closure preserve earned benefits and one observable change. Keep room for a quiet ending or a companion’s own interest. No forced lead, encounter quota, replacement foes or assumed outcome.';

// Distinguish the actual initial sites. Keep saved story definitions and their
// fingerprints unchanged. A cue never changes the effects available at a site.
const beginnings={
  arden:'Show the crush at the gate and where the sheep can turn. A signal to someone in reach can save animals while the hero follows another trail. Count the tags the families get back and what that leaves for winter. Check the captive separately. Leave pursuit to the player.',
  orath:'Let Marr explain why a public surrender matters. Show who can hear a shout through the stalls. A warning downstream may save a crew while the hero deals with the patrol. Distinguish the people who get clear from what the city is told.',
  namarra:'Distinguish the four above from the lower bell. Let a player piece together who rang, send a scout along the silk or guide a rescue from above. Show the workers a safe route if earned. They have their own reasons to fear surface trade. A rescue never hands the wagon owners their road or their trust.'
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
  [/^the missing glassworker$/, 'Ask the apprentice how to get out. Finding someone, getting word back and bringing them home by choice can change different lives. Honor the exact agreed terms.'],
  [/^briar lodge/, 'Let someone who used the lodge say what has become possible there. Keep cleared dangers gone and unresolved terms separate.'],
  [/^mara.s inquiry/, 'Let the scholar try a comparison in front of a friend. A pattern that rules out a favorite theory can be a real discovery. Respect private memories.'],
  [/^ferrymen.s share/, 'Give a worker a safe chance to speak. Preserve the referral. Held money and a final payment are separate. No second infiltration.'],
  [/^timber camp/, 'Show what the people at the camp can do safely today. Only credible news can settle a verdict or title.'],
  [/family visit|homecoming|reunion/, 'If they meet, let the companion choose introductions. A family habit, a joke or a question about the life they chose can be the reward. Never force a crisis or assume arrival.'],
  [/court introductions|peer receipt/, 'Check delivery before an audience. Give a willing peer one costly question about how ordinary people can rely on a ruler. Sending a letter earns no favor.'],
  [/transport research|attunement|attuned/, 'Let a working ability shorten a journey when the rules allow it. Keep repayment and permission separate.'],
  [/scholarship|fieldwork/, 'Let the scholar show a surprising result in the field notes and who could use it. Keep a distant decision, receipt or payment separate.'],
  [/maker orders|order collected/, 'Let earned equipment matter in use. Check the original payment before charging anything.'],
  [/provenance/, 'Let the researched question have an answer. Keep unrelated questions of identity or origin separate.'],
  [/inquiry|comparison/, 'Let a companion enjoy a discovery and explain a finding if willing. Preserve deferred travel and custody.'],
  [/family gift|keep writing|entrusted.*letter/, 'Leave private correspondence with its participants. Verify receipt separately and allow ordinary affection without obligation.'],
  [/commercial referral|skiff rescue/, 'Let a rescued person offer a useful introduction if they choose. A referral alone creates no job, booking or expense.'],
  [/customs transition|voluntary pilot/, 'Give a participant a say in what was worth the risk. One experiment earns no claim on the next volunteer.'],
  [/service.house|inspection reports/, 'Leave ordinary reports with staff. Bring back a decision only when lives, access or a genuine claim are at stake. An inspection confers no rights.'],
  [/excavation|assay/, 'Respect delegated assessment. Discovery alone grants no proven value or ownership.'],
  [/ancestral.seat|outer survey/, 'Peaceful exploration can be complete. Let a current resident explain what rebuilding would change for them, if present. Leave restoration a choice.'],
  [/claimant|durable safe access/, 'Who makes the crossing alone tomorrow? Show what they can use after the party leaves. Judge survey and lasting access separately. One clever solution can earn both. Honor agreed terms.'],
  [/independent openings|offered, unaccepted/, 'Check each offer independently. Leaving town alone neither accepts nor refuses it.'],
  [/invitation.*exploratory|exploratory reply/, 'Wait for a reply that can reach the party. Let its author name a real decision before any journey. Silence creates no work.'],
  [/invitations|introductions/, 'A visit may stand on its own. Further care, employment or hosting takes independent consent.'],
  [/political lead|alliance|three.house proposal/, 'Let a partner take the lead and disagree. Show what one household can now ask of another without granting wider authority.'],
  [/frontier intelligence|field evidence/, 'Separate payment for information from the wider outcome. Later news needs a source.'],
  [/formal referral|restitution/, 'Keep a referral distinct from judgment, held funds from payment and suspicion from liability. Avoid repeat infiltration.'],
  [/prisoners|adjudication/, 'Leave adjudication to the proper people. A later verdict can arrive as news.'],
  [/rescue . evidence|extracted/, 'Protect the rescue already won. Let survivors decide what to share. Separate an order from proof of who authorized it. No second raid or fee for the same evidence.'],
  [/defen[cs]e of|equipment.release/, 'Show a witnessed benefit of earned protection if possible. Keep political authority and fees bounded.'],
  [/livestock|ewes|flock/, 'A shepherd taking the next watch without fear can show success. Credit the tracker for the animals that came home. Avoid a replacement hunt.'],
  [/assistants|containment/, 'Let a rescue and containment stand. Give the player agency while the outcome is still open.'],
  [/road rescue|farmers/, 'A short rescue can end with people going home. Allow a simple kindness on a credible later meeting.'],
  [/milestones|escorted safely/, 'Preserve each completed milestone and settle fees only once. A survivor may simply get on with life.']
];
export function questDirection(q){
  if(q.status==='declined')return 'Respect refusal. Revisit only at the player’s explicit request.';
  if(['completed','failed'].includes(q.status))return 'Keep the ending. Show an earned effect only through a real witness or credible news. Preserve losses and any genuinely unsettled terms. Never issue the same job again.';
  if(q.lastEvidence)return 'Read the latest decision and its evidence before relying on any earlier terms.';
  const title=String(q.title||'').toLowerCase();
  const evidence=String(q.description||'').toLowerCase();
  const match=text=>subjects.find(([pattern])=>pattern.test(text))?.[1];
  return match(title)??match(evidence)??
    'Respect what was actually agreed. Let one solution satisfy several goals if earned. Keep any unsettled parts separate.';
}
