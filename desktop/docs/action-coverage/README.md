# Level 1–8 playtest plan

Solo DnD World | Alpha.36 baseline | 2014 rules | Planning only, no gameplay results

## 01 · The release decision

**Can I play any supported character through level 8, describe a plan in ordinary language, and trust the game to remember exactly what happened?** A class passes only if its mechanics, conversations and exploration all work. A fast combat turn still fails if the app makes a decision for the player, loses a roll or tells the wrong story.

Start with the interrupted Hide as the first end-to-end test. Then use the same test structure for every action. Build this in a disposable test environment. No live saves, production accounts, GitHub writes, content publishing or installation are required to plan or run the offline suite.

| Coverage commitment | Alpha.36 baseline | How to judge it |
| --- | --- | --- |
| Base classes | 13 × 8 = 104 class-level checkpoints | Run every scenario in the 36-card core deck at each checkpoint with a legal build. That makes 3,744 scenario assignments before branches. |
| Subclass progression | 124 subclass paths and 856 distinct sheet shapes | Run all three pillars at every shape, giving 2,568 assignments. Also play each path through advancement in order to catch history-dependent errors. |
| Class features | 158 base and 308 subclass entries through level 8 | Review all 466 source entries, including optional replacements, passive changes and umbrella entries. Split each into independently testable rules. |
| Magic | 525 records, including 341 at spell ranks 0–4 | Reconcile all grants. Of these 341, four are prohibited and 337 survive the basic policy filter. Verify actual access per caster and source. Audit higher ranks for exceptional grants and illegal access. |
| Build options | 520 optional features, 12 choice groups and 108 feats | Account for every option, prerequisite, permitted swap, source variant and selection limit. Test grants from species, background, gear and training separately. |
| Creatures | 334 stat blocks with 1,503 move and trait entries | Inventory every entry. Give 53 creatures covering every family additional tactical, social and exploration scenarios. |
| Multiclass | 156 ordered two-class pairs and 4,368 level allocations | Test entry and sheet math for every allocation, then play the interactions that depend on order, choices or shared resources. |
| Performance | 95% of combat turns under 30 seconds | Gate on complete, correct replies. Report long encounters, large saves and expensive turns separately. |

These counts describe overlapping workloads. Do not add them to estimate unique tests. The companion **Plan.html** contains searchable planning tables and CSV exports. The tables start unexecuted. A catalogue row, passing character preview or mention in a prior test never earns gameplay credit.

## 02 · Define every action

An action is any distinct choice, reaction, trigger, passive modifier, state transition or meaningful refusal that can change what the player can do, what someone knows or how the world responds. Include every phase from character creation through recovery. Run every finite rule branch. For unlimited wording, terrain and action chains, partition by behavior, cover interactions deliberately, and retain every new failure as a permanent case.

1. **Discover.** Join the pinned catalogue, optional choices, class and subclass grants, selected rules, item and spell lists, public action cards, chat commands, DM tools, passive hooks and imported overrides. Scan the bundled SRD independently. Review each class against the enabled 2014 source, including actions absent from the app. Track missing text as a blocker and record a source and page for the decision.
2. **Decompose.** Preserve parent source ID, class, subclass, level and variant. Break grants into child actions and branches. A selector such as an archetype opens gates for its children. A passive such as an aura gets enter, leave, disable, restore and stacking tests. A cosmetic entry needs an explicit no-mechanical-effect decision.
3. **Classify.** Record who makes the choice, applicable pillars, trigger, authority, action cost, resources, targets, range, sight, prerequisites, roll formula, success and failure, expiry, recovery, knowledge recipients and allowed narration. Attach the exact local calculator, validated DM operation, or unresolved gap. A reference-only flag describes metadata. It does not establish runtime support.
4. **Verify eligibility independently.** A second reviewer derives expected rules from the selected source or an approved ruling, before consulting engine results. A verifier must not call the production calculator to predict its own answer. A source conflict stays visible until adjudicated. Missing records, unreachable choices, ambiguous sources and unimplemented legal plays each have their own count.
5. **Run and reconcile.** Execute legal actions at unlock and every retained level, and probe the level immediately below, absent ownership and depleted resources. Cover each branch at unlock and every formula or requirement change. Recheck inherited actions after advancement, respec where supported, rest, import and reopen. A correct refusal of an illegal move passes. A safe stop on a legal move is a capability gap.

**Worked decomposition.** The Soulknife catalogue contains a single level-3 row through level 8. Expand it into Psionic Energy capacity, spend and recovery, Psi-Bolstered Knack on an eligible failed check, success-dependent expenditure, Psychic Whispers participants, range, duration, free and paid uses, Psychic Blades melee and thrown modes, the eligible second blade, hand availability, and Sneak Attack decisions. Cross these with Cunning Action, held checks and reactions. Repeat for every parent, including Battle Master maneuvers, ki options, Channel Divinity variants, invocations, Wild Shape forms and infusion targets.

| Branch family | Minimum evidence for each applicable action |
| --- | --- |
| Ownership | Before unlock, at unlock, after scaling, wrong subclass, wrong class, insufficient prerequisite, replacement selected and deselected |
| Intent | Explicit request, paraphrase, compound request, conditional request, decline, hypothetical question, negation and ambiguous target. Compare chat and UI where both exist. |
| Economy | First use, final use, one over limit, restore at the right boundary, interrupted rest, conflicting bonus or reaction, two actors with the same resource name |
| Resolution | Success, failure, tie, one above and below threshold, minimum and maximum face, advantage, disadvantage and cancellation. Apply critical rules only where earned. |
| Target and space | Self, ally, hostile, object, hidden or dead target, invalid target type, near edge, exact edge, just beyond, cover, elevation and blocked route |
| Time | Start and end triggers, turn versus round, duration, repeat save, concentration replacement, incapacitation, removal, encounter end and out-of-combat persistence |
| Recovery | Interrupt before roll, after roll, after resource spend, before commit and after commit before display. Retry, restart, reopen, portable export and import. |
| Disclosure | Compare public scene, DM-only record, character sheet, journal, map, known facts and next decision. Reject invented numbers, secrets and future outcomes. |

Use controlled dice only in a test adapter or fixed synthetic receipts. Keep independent randomized runs for distribution and sequence bugs. Never substitute test dice into a real campaign. Replays must consume the original receipt, including an unfavorable outcome.

## 03 · Every class and level

Each row describes anchors for the full sweep. Use the searchable level grid for the exact feature records at each level, including levels with no named unlock. For every subclass run its own signature mechanic at the earliest legal level, its interactions with a base ability, a refusal or failure and a noncombat problem. A character need not have a special power to attempt a social or exploration action.

| Class | Paths | Choice level | Combat and progression | Social test | Exploration test |
| --- | --- | --- | --- | --- | --- |
| Artificer | 4 | 3 | Infusion ownership and caps, attunement, armor modes, cannon or defender commands, elixirs, Flash of Genius reaction | Demonstrate an invention, negotiate a loan and decline a sale. Check item ownership. | Tinker a signal, change tools, disarm a device. Remove an infusion in use. |
| Barbarian | 9 | 3 | Rage activation and end, Reckless exposure, weapon and damage eligibility, Beast forms, frenzy cost, Feral Instinct | Try calm persuasion and intimidation. A threat changes trust only for witnesses. | Force a gate and cross a chasm. Compare checks, saves and movement in and out of Rage. |
| Bard | 8 | 3 | Inspiration die, recipient choice and expiry, Cutting Words timing, Font of Inspiration, Lore spell choices | Perform for two audiences, negotiate access and learn a rumor of uncertain truth. | Recall a route, assist a watch and test Song of Rest on eligible recipients. |
| Cleric | 19 | 1 | Domain grant, prepared list, Channel Divinity shared uses, turning versus destruction, healing and level-8 alternatives | Seek sanctuary and question a hostile witness with truth magic. Silence remains possible. | Identify a shrine, detect a hazard and choose whether to spend a ritual or slot. |
| Druid | 7 | 2 | Transform, damage overflow, reversion, concentration, circle exceptions and competing Wild Shape uses | Ask an animal what it perceived, test language limits and a witness who fears the form. | Scout through a gap, cross water and test flying restrictions at the level boundary. |
| Fighter | 10 | 3 | Style eligibility, Second Wind, Action Surge, Extra Attack, maneuvers including Quick Toss, additional improvement at 6 | Evaluate a rival, try a ceasefire and negotiate a sparring match without assuming consent. | Secure a rope, lift a portcullis and test carrying load with occupied hands. |
| Monk | 10 | 3 | Martial Arts and armor, ki competition, missile catch and return, Slow Fall, stun saves, Mercy, Evasion | De-escalate a dispute, offer aid and respect a refusal. Compare language access. | Traverse a ledge, fall with and without reaction, test encumbrance and movement. |
| Paladin | 9 | 3 | Lay on Hands pool and exceptions, Smite after hit, oath options, aura radius and incapacitation, mount | Negotiate an oath with exact terms. Record a promise only after acceptance. | Search for a hidden presence with cover and type controls. Inspect a diseased traveler. |
| Ranger | 8 | 3 | Original and replacement features, mark transfer, concentration, Hunter choices and pet command costs | Interview a tracker, barter for passage, test a favored language and a false trail. | Follow tracks in and out of favored terrain. Split a scout and reunite with evidence. |
| Rogue | 9 | 3 | Sneak Attack once per turn, Hide, Dash, Disengage, Fast Hands, Psychic Blades, Uncanny Dodge and Evasion | Use a coded message or a disguise. Verify who understands and who only suspects. | Scout ahead, pick a lock and disarm a trap. Test expertise and separate observers. |
| Sorcerer | 9 | 1 | Origin grants, Flexible Casting both directions, point cap, every Metamagic choice, legal bonus-action combinations | Cast subtly with remaining components. Check witnesses, charm expiry and consequences. | Control light, weather or passage with finite slots. Interrupt concentration en route. |
| Warlock | 9 | 1 | Pact slots, invocations, boon requirements, multiple beams, curse and mark transfer, short-rest recovery | Bargain through a disguise or telepathy. Track promises and limits on replies. | Send a familiar, test senses and range, restore the correct pool after rest. |
| Wizard | 13 | 2 | Book versus preparation, Arcane Recovery, subclass effects, reaction windows, sculpting, divination replacement | Test illusion disbelief, translation and an informed objection. Separate literal words from motive. | Copy a scroll, compare time and money, ritual cast from the book and lose access to it. |

| Character level | Cross-class checkpoint |
| --- | --- |
| 1 | 47 sheet shapes. Build from scratch, confirm starting class saves, HP, proficiencies, equipment, chosen spells and first-level subclasses. No recruit. |
| 2 | 65 shapes. Verify new pools, bonus actions, early subclass decisions, first multiclass entry, and first eligible level-1 recruit. |
| 3 | 124 shapes. All subclass families have entered. Test mandatory choices and substitutions, second-rank access where legal and conflicting costs. |
| 4 | 124 shapes. Fork each improvement into stat, split stats and eligible feat. Recalculate derived statistics and resource limits. Check class-level prerequisites. |
| 5 | 124 shapes. Check proficiency and cantrip scaling by total level against Extra Attack, class dice, spells and other unlocks by class level. |
| 6 | 124 shapes. Verify subclass upgrades, Fighter improvement, expertise, aura, recharge changes and resources already spent before leveling. |
| 7 | 124 shapes. Exercise fourth-rank access where legal, defense timing, subclass reactions, large-area effects and simultaneous saves. |
| 8 | 124 shapes. Repeat improvement forks, caps and replacements, form access, accumulated resources, export and upgrade. Reject unearned level-9 choices. |

Build each end state both directly and through actual advancement. Compare equivalent histories after accounting for legitimate differences such as HP decisions, learned spells and gear. Cancel previews, retry interrupted awards and reject a duplicate milestone. For each unlock test the earliest legal choice, a same-level incompatible choice, a later legal replacement and persistence after another level.

## 04 · Spells, builds and parties

**Spell matrix.** Enumerate each legal combination of grant source, caster class or subclass, character level, spell, casting profile, legal slot rank and mode. Distinguish list access, spells known, prepared, always prepared, book-only ritual, innate, item charge, at-will, pact, multiclass and special permissions. Include all 46 cantrip records. Inspect source-only spells without an ordinary class list. A fourth-rank slot does not teach a fourth-rank spell. Treat Goodberry, Create Food and Water, Create or Destroy Water and Purify Food and Drink as negative controls under the current selection policy.

- Check ability, DC, attack bonus, school requirements, focus, free hands, consumed and priced materials, armor, silence, vision, line of effect, invalid/immune targets and action economy. Test prepared changes, copying, learned replacements, upcasting and insufficient slots. A declined cast spends nothing.
- Exercise attack rolls, saves, no-roll effects, multiple projectiles, independent targets, areas with allies, control, healing at zero, temporary HP, summoning, form change, teleportation, reactions, repeat saves, delayed triggers and noncombat utilities. Include concentration per damage event, replacement, unconsciousness, dispelling, cleanup and restored saves.
- Compare actual effects to what witnesses could perceive. Test a subtle spell with visible materials, an illusion revealed to only one viewer and a spell whose victim recognizes the manipulation afterward. Inspiration, Guidance, Help and expertise need separate eligibility and stacking tests.

**Build variety.** Sequentially exercise all 231 species, 113 backgrounds, 108 feats, 520 optional features and 566 equipment records as grant or restriction candidates. Inspect all 39 tools, 18 skills, languages, custom backgrounds and active training. Test each feature-granting option against every class it directly modifies. Rotate unrelated cosmetics. Include a missing prerequisite, duplicate selection, grant overlap, replacement, sale, loss of attunement and item transfer. Filter excluded options before fixture creation and try bypassing the filter by import or chat.

**Multiclass.** For each starting class A and distinct B, enumerate positive levels a and b with a+b at most 8. This gives 28 allocations per ordered pair. Check entry prerequisites for both classes at, below and above the threshold. Use A first, then B, plus legal interleavings around every unlock. Verify first-class equipment and saves, spell preparation per class, shared versus pact slots, rounding, proficiency, competing defenses, non-stacking Extra Attack and resources with identical names. For three or more classes enumerate legal level vectors for eligibility checks. Use constrained interaction coverage for play, keeping order where it affects results.

**Parties.** Run solo, with one companion, and with two. Cover all nine recruits in their three regions and all 36 distinct companion pairs on eligible heroes. Reject introductions at hero level 1 and every class match, including multiclass matches. Test a full party, dismissal, reunion, a hero later taking a companion's class, injury, death, revival, separate knowledge and companion disagreement. A new recruit and a continuing recruit stay one level below the hero. Preserve imported relationships and actor-specific rules on synthetic imports. Keep pets, familiars and summoned actors separate from recruit counts and command costs.

**Profiles.** Run standard 2014, the app's Rest & Recovery variant, revival alone and both together. Include secure and unsafe rests, interruption, per-actor exceptions, dawn items and limited recharge. Verify old disabled Martial Points never appear as a selectable or spendable pool. Test fresh, upgraded and synthetic imported saves separately. Do not transfer a personal exception to a newly created character.

## 05 · The 36 core scenarios

Use one baseline hero per class and level and rotate legal subclasses. Each card starts from a known position, clock, party, inventory and NPC knowledge. Fork the same snapshot before each contrasting choice. Run ordinary conversation first, then the equivalent UI path if present. Replace a required special power with a legal item, ally or mundane attempt for the universal run. Test the restricted power separately on owners and nonowners. Record gains and losses, elapsed time and the next decision.

| ID | Situation and player input | Paired variation | Pass evidence |
| --- | --- | --- | --- |
| C01 | A lookout spots movement. “I wait with my bow drawn.” | Ambush from concealment, tie in initiative, one surprised actor | Awareness and turn order have evidence. A readied pose gives no invented free turn. |
| C02 | A runner crosses a lane. “Shoot from here.” | Normal range, long range, cover, friendly obstruction, adjacent threat, beyond reach | Correct range, cover, ammunition and modifiers. An impossible shot does not move the hero. |
| C03 | “Move to the ridge, strike, then get behind the wall.” | Difficult ground, prone start, ledge, blocked cell, forced push | Distance and elevation are conserved. Trigger only valid reactions. Halt when a leg becomes illegal. |
| C04 | “Dismount, Hide behind the lip, then throw at the uphill spider.” | Failed Hide, blindsight, second observer, held roll, no bonus action | Track movement, concealment and observer separately. Reveal on attack even on a miss. |
| C05 | “Attack the leader. If it falls, switch to the archer.” | One attack, Extra Attack, two weapons, empty hand, Action Surge declined | No bonus attack or limited resource without permission. Re-evaluate remaining attacks and targets. |
| C06 | “Grapple the courier and drag them away.” | Shove instead, size limit, contest tie, escape, incapacitated target | Correct attack replacement, hands, contest, movement and release. No implied damage. |
| C07 | “Dash to the door.” | Compare Disengage, Dodge, standing up, Help, Search, using a lever and doing nothing | Each choice pays its own cost. No free disengagement. Help requires a feasible contribution. |
| C08 | “Ready a strike if the guard steps through.” | Trigger absent, reaction already spent, spell held, interrupt or decline | Trigger is perceptible and timely. Account for reaction, concentration and any previously spent slot. |
| C09 | “Aim the effect between those two enemies.” | Cone, line, sphere, cube, height, ally at edge, mixed saves, resistance and immunity | Every included target and exclusion is explainable. Apply rounding, damage and concentration independently. |
| C10 | “Try to break the web before attacking.” | Cut webbing, partial damage, failed escape, grapple plus restraint, incapacitation | Preserve web HP, condition source, action costs and remaining attacks. One removed condition does not erase another. |
| C11 | “Protect my fallen ally.” | Shield, damage reduction, temporary HP, critical damage at zero, death saves, stabilize, heal, revival | Check timing and ownership. No borrowed reaction, free resurrection, duplicated healing or automatic rider. |
| C12 | “I offer terms. If they refuse, I retreat.” | Surrender, pursuit, flee, hide, nonlethal eligible hit and ally still fighting | Resolve only the chosen branch. Check initiative exit, elapsed time, captives, loot custody, witnesses and pursuit. |
| S01 | “Who saw the courier leave?” | Eyewitness, secondhand source, liar and absent witness | Different answers reflect access. Rumor and fact remain distinct in the journal. |
| S02 | “Can I see the ledger?” | Friendly clerk, rival, bribery attempt, impossible demand | Automatic answers where appropriate. A high roll cannot create authority, knowledge or consent. |
| S03 | “I claim the captain sent me.” | Forged seal, contradictory witness, discovered lie, truthful version | Evidence changes suspicion. A failed bluff creates a playable consequence grounded in the scene. |
| S04 | “Do I believe the witness?” | Insight, passive observation, interrogation and no shared language | Give observable signs and uncertainty. Never expose hidden motives as guaranteed knowledge. |
| S05 | “Lower your weapon and let them go.” | Intimidation with leverage, without leverage and before bystanders | Fear can lead to retreat, delay or resistance. Track who is willing to report the threat. |
| S06 | “I play for the room and watch the back table.” | Distracted audience, hostility, performance plus observation, paid engagement | Split attention and scope are credible. No automatic payment, acceptance or universal approval. |
| S07 | “What would the boat cost? I am only asking.” | Bargain, decline, partial deposit, purchase, resale, insufficient cash | A quote is inert. Authorized cost, seller stock, title and buyer custody move once. |
| S08 | “I can help tomorrow if my companion agrees.” | Conditional offer, acceptance, rejection, revised terms and missed deadline | Offer, promise and contract remain distinct. Only reachable parties learn of changes. |
| S09 | “Would you travel with me?” | Same class, wrong region, full party, companion refusal and reunion | Introduction grants no membership. Preserve motive, limit, level and prior relationship. |
| S10 | “Translate this for me in private.” | Translator unavailable, coded meaning, telepathy, bystander, magical coercion | Information reaches only actual recipients. Translation does not confer permission or reveal intent. |
| S11 | “Let the prisoner leave. Tell the captain only what we saw.” | Conflicting faction interests, delayed messenger, confession and broken truce | Custody, reputation, promises and reports change only through witnessed or delivered events. |
| S12 | “OOC, what exactly have I agreed to?” | Decline work, interrupt dialogue, switch subjects, ask another NPC, return after reload | Reference request is inert. Preserve player voice and pending choice. Nobody accepts a quest on the player's behalf. |
| E01 | “I search the bridge for a hidden catch.” | Passive notice, deliberate Investigation, darkness, obstruction and repeat search | Reveal only supported clues. Check lighting, method, time and grounds for a new roll. |
| E02 | “I inspect the lock without touching it.” | Pick, force, use a key, disarm a linked trap, no tools, interrupted attempt | Inspection is separate from manipulation. Persist trap state, noise, time and tool custody. |
| E03 | “Follow those tracks upstream.” | Rain, false trail, known terrain, navigation error, forced march and turn back | Progress, visibility, fatigue and position agree. A wrong turn changes location only with evidence. |
| E04 | “I secure a rope and climb to the window.” | Jump, swim, fly where legal, fall, overloaded hero, rescue and severed rope | Check path, speed, free hands, anchor, elevation, injury and the rope's final location. |
| E05 | “Scout ahead and report back.” | Hero, companion, animal form or familiar. Break range, lose sight or block the return. | Separate map visibility, control, communication and time. The party cannot use an undelivered report. |
| E06 | “Identify the inscription and the strange residue.” | Religion, Arcana, History, Nature, language, tool use, ritual and false lead | Knowledge matches the actual method and source. No unearned identification or automatic item use. |
| E07 | “Can I calm the injured animal?” | Animal Handling, Medicine, venom, hostile animal, frightened mount or magical communication | Distinguish communication, treatment and consent. Preserve supplies, injury and behavior. |
| E08 | “We camp here and take watches.” | Secure room, exposed wilderness, interruption, scarce food, different rest profiles | Reconcile time, supplies, watch awareness, recovery, exhaustion and encounters. No early recharge. |
| E09 | “Take the ferry, but keep the horses on shore.” | Missed departure, storm, cargo limit, alternate route and split party | Validate fares, transport capacity, location, daylight, tethered mounts and arrival news. |
| E10 | “I want to learn the craft and make one sample.” | Observe only, blocked instructor, training, repairs, crafting, hire and acquire a workshop | Time, materials, skill gain, wages and title require evidence. Register production only after qualifying acquisition. |
| E11 | “Go back to the ruin after three days.” | Locked entrance, altered scene, independent rival, delivered report, declined quest | Persist map discoveries, caches, hazards, elapsed events and closures without revealing offscreen secrets. |
| E12 | “Leave the quest and start a ferry business.” | Buy nothing, acquire an asset, delegate, suspend background AI, resume on another day | No forced quest. Independent obligations persist. No duplicate income, secret disclosure or passage of game time from real waiting. |

**High-risk regressions to run first.** Make these synthetic fixtures with fixed evidence. Start them both as new actions and as interrupted older requests.

| Fixture | Setup and decisive assertion |
| --- | --- |
| Held Hide | A level-8 Rogue 5 / Fighter 3 has 30 feet of speed. Dismount costs 15, walking costs 10. The old log shows 20 left but the confirmed record shows 5. A recorded 13 + 10 beats passive 10. Bind the original die to the same actor, turn, position and observer. Confirm once, allow one advantaged ranged blade attack, leave 5 feet, action and bonus spent, reaction available, and no automatic Sneak Attack or turn end. Refuse a stale or retargeted die. |
| Quick Toss | Compare an ordinary dart, bonus Psychic Blade and selected maneuver. Debit one physical dart, one superiority die and the bonus only for the authorized Quick Toss. Check hit and miss, empty inventory, no die and replay. |
| A choice after a hit | Decline Smite or Sneak Attack, then accept on a different eligible hit. Check off-turn eligibility, reaction conflicts and once-per-turn limits independently. A narration retry adds no damage. |
| Beast and spell forms | Contrast class-specific Rage and Beast natural weapons with Wild Shape, a spell transformation and an ordinary recruit. Vary concentration, equipment, reach, expiry, temporary HP and overflow. Remove only the effects belonging to the ended form. |
| Scouting into a fight | A scout sees a sentry the party cannot see. Compare no report, delivered warning and false alarm. Run surprise, initiative and target eligibility with the correct observer. |
| Mixed intent | “Tell me the odds. If I hit, ask me about Smite. Do not end my turn.” Vary whether an actual attack was authorized. For a held action, “stop before ending my turn” must leave the needed Hide tools accessible. |
| Death on the road | A companion drops while carrying the only key. Branch into rescue, retreat, death and eligible revival. Verify initiative, custody, party, clock, debts, return route and the next conversation after reopening. |
| From offer to ownership | Quote a workshop, decline it in one branch, buy it in another and inherit it in a third. Reopen and run all five background jobs on due and non-due fixtures. Compare ownership, production, costs, private reports and deliveries. |

## 06 · Creature lab

Use the bundled stat blocks by exact ID, version and challenge rating. The source uses 14 creature families and a separate swarm label. The 53 deep cases below span every family and the swarm label. They cover 232 listed moves and traits. Each entry is a starting point. A spell list or grouped attack needs its own subcases.

- **All 334.** Verify identity, challenge rating, conditional AC, size, reach, speeds, senses, perception, languages, saves, immunities and resistances. In isolation exercise every one of the 841 actions, 12 reactions, 551 special abilities and 99 legendary entries. Test each legal trigger and a disabled control. Expand subattacks, individual spells, transformations, summons and shared resources. Reconcile nested text and structured values before trusting a move.
- **Deep play.** Schedule each of 13 classes against all 53 across appropriate levels, giving 689 class–creature assignments. For each, run an acting creature, the player’s response and the noncombat alternative. Use stronger fixtures for stress, parley, escape or rescue. Never use challenge rating alone as a solo balance verdict.
- **Crossovers.** Cross every resolved action against all mechanically distinct target profiles it can affect. Run every explicit dependency, such as turning versus undead, material corrosion versus item types, Sneak Attack versus a nearby ally and a hidden attack versus blindsight. Use a negative control whenever a target is immune, ineligible, out of reach or unseen. Do not infer common knowledge or speech from creature type.
- **Tactics.** Give the DM a goal, morale, perception and escape route. Change one fact at a time. A hungry predator may pursue food, a guard may protect a gate and a rival may flee. Judge legality, information and coherent intent. Multiple good plans can pass. Require a reason for throwing away an obvious advantage. Never require a particular winner.

### Deep roster

| Creature | Family | CR | Combat probe | Alternative or aftermath |
| --- | --- | --- | --- | --- |
| Goblin | Humanoid | 1/4 | Crouch behind a cart, fire and relocate. Remove the screen and spend the bonus first. | Trace the escape path. A surrendered lookout knows only its patrol. |
| Kobold | Humanoid | 1/8 | Compare sunlight and shade, ally within reach and incapacitated ally. Check cancellation. | Negotiate with an isolated survivor, then with its pack present. |
| Scout | Humanoid | 1/2 | Test the listed multiattack at distance and in melee. Separate two perception channels. | Approach silently from downwind. Ask what the scout actually heard. |
| Bandit Captain | Humanoid | 2 | Parry an eligible melee hit, then try a ranged hit and a second reaction. Vary multiattack mix. | Offer a truce to the captain when a subordinate still wants blood. |
| Berserker | Humanoid | 2 | Compare attacking recklessly with an ordinary swing. Verify exposure ends on schedule. | Try intimidation at full strength and after the band disperses. |
| Mage | Humanoid | 6 | Force a spell choice with allies in the area, blocked sight, depleted slots and a competing reaction. | Ask for proof of identity. Track a visible casting and a hidden observer. |
| Priest | Humanoid | 2 | Choose healing or an attack with Divine Eminence. Reconcile spell slots and concentration. | Request sanctuary under opposing loyalties. A gift buys no automatic favor. |
| Wolf | Beast | 1/4 | Bite with and without a nearby ally. Resolve prone separately from damage. | Distract with a scent trail. Defend the den or break pursuit. |
| Giant Spider | Beast | 1 | Climb, shoot Web, wait for recharge, bite a restrained victim, test venom and web destruction. | Sense movement on a connected strand. Hide behind terrain inside and outside special senses. |
| Giant Constrictor Snake | Beast | 2 | Constrict a target, attempt a second constriction, escape, force separation and release. | Cross the river by decoy or wait for the predator to leave. |
| Giant Eagle | Beast | 1 | Dive, multiattack and pull away. Test reach, altitude and opportunity attacks. | Offer a warning in a language it can understand. Verify aerial line of sight. |
| Swarm of Rats | Swarm Of Tiny Beasts | 1/4 | Share space, cross a gap, reach the HP damage threshold and attempt a prohibited condition. | Block a drain or divert the swarm with food. No assumed conversation. |
| Brown Bear | Beast | 1 | Check bite and claw sequence and a target moving beyond reach mid-sequence. | Approach a food cache with scent masked or exposed. |
| Skeleton | Undead | 1/4 | Swap between bow and blade. Check bludgeoning vulnerability and condition immunity. | Use orders or disguise only if the sentry can recognize them. |
| Zombie | Undead | 1/4 | Test Undead Fortitude on a lethal hit, radiant damage, a critical and a failed save. | Bypass a slow pursuit with a barrier. Check noise and travel time. |
| Ghoul | Undead | 1 | Claws against eligible, elf and undead targets. Track paralysis, repeat saves and critical range. | Decide whether to risk a rescue or retreat behind a door. |
| Shadow | Undead | 1/2 | Track Strength Drain independently of HP, threshold consequences, dim light and sunlight. | Follow a passage narrower than an ordinary creature can cross. |
| Wight | Undead | 3 | Choose legal substitutions within multiattack, ranged attacks and Life Drain max-HP loss. | Negotiate passage and revisit after any qualifying delayed consequence. |
| Ghost | Undead | 4 | Test visibility between planes, fear, possession, successful resistance and ending possession. | Ask about its unresolved purpose. Return control to the right actor. |
| Troll | Giant | 5 | Suppress regeneration with fire or acid and compare other damage at zero HP and next turn. | Use fire as a deterrent or route around a recovering troll. |
| Ogre | Giant | 2 | Switch between greatclub and javelin as distance and cover change. | Offer food, a toll or a diversion at a bottleneck. |
| Hill Giant | Giant | 5 | Throw a rock or make the listed melee sequence. Check reach and blocked lines. | Track a boulder trail. Negotiate safe passage from behind cover. |
| Animated Armor | Construct | 1 | Distinguish motionless appearance, antimagic suppression and genuine destruction. | Inspect an armory without touching anything. Test the activation condition. |
| Flying Sword | Construct | 1/4 | Check suspended flight, suppressed magic, unreachable targets and movement around cover. | Bypass the ward by changing the object it guards only if the trigger allows. |
| Flesh Golem | Construct | 5 | Test lightning absorption, fire aversion, berserk trigger and resistance to magic. | Compare recognized creator commands with a stranger's imitation. |
| Mimic | Monstrosity | 2 | Trigger adhesion only in the proper form. Test restraint distinctions, escape and bite. | Inspect a chest from a distance, prod it with a pole, bargain only with a communicative specimen. |
| Basilisk | Monstrosity | 3 | Avert eyes or meet gaze. Track successive saves and petrification rather than immediate defeat. | Cross with a screen or reflection. Verify who can see what. |
| Harpy | Monstrosity | 1 | Test Luring Song, a deafened target, approach into danger and breaking the effect. | Use a silent route and warn others before they enter range. |
| Manticore | Monstrosity | 3 | Select bite, claws or tail spikes within the correct pattern. Deplete and restore spikes. | Offer prey in exchange for a route. Test whether it can observe a hidden traveler. |
| Owlbear | Monstrosity | 3 | Check the beak and claw sequence and what happens if the target falls after the beak. | Compare sight and smell when approaching a nest. |
| Rust Monster | Monstrosity | 1/2 | Use antennae on eligible gear. Track damage to metal across repeated strikes and a protected control. | Distract with scrap. Verify lost equipment affects later AC or attacks. |
| Gelatinous Cube | Ooze | 2 | Compare detection, entering the cube and being engulfed. Track suffocation, damage and rescue. | Recover visible gear without granting automatic retrieval through the cube. |
| Black Pudding | Ooze | 4 | Trigger Split with eligible damage and size. Test corrosion on contact and child identities. | Bypass through a narrow grate. Examine damaged gear after the encounter. |
| Ochre Jelly | Ooze | 2 | Test split thresholds, consumed reaction, smaller offspring and a non-splitting damage type. | Track it across ceiling and floor while preserving elevation. |
| Awakened Tree | Plant | 2 | Compare motionless appearance and active slam reach against a fleeing target. | Attempt a conversation if language allows. Ask about a witnessed logging party. |
| Shambling Mound | Plant | 5 | Qualify for Engulf with the right attacks. Test lightning healing and a trapped creature's escape. | Detect concealed movement in a marsh and choose a detour. |
| Dryad | Fey | 1 | Test charm limits, resistance, valid trees for movement and concentration. | Ask for directions through a plant intermediary. Record what the intermediary could perceive. |
| Sprite | Fey | 1/4 | Test invisibility ending, poison thresholds and Heart Sight restrictions. | Approach peacefully or deceive it. Insight into emotion is not omniscience. |
| Imp | Fiend | 1 | Compare alternate form, magical darkness, invisibility, sting and poison. | Follow an invisible spy with indirect evidence. Test a self-interested bargain. |
| Hell Hound | Fiend | 3 | Compare bite and recharging cone breath, pack positioning and fire immunity. | Lay a scent decoy without assuming the handler knows its source. |
| Succubus/Incubus | Fiend | 4 | Test form-dependent attacks, charm targets, telepathic link and ending control. | Compare a genuine offer with magical coercion. Track who can identify the disguise. |
| Air Elemental | Elemental | 5 | Check Whirlwind, collision, forced movement and recharge with several creatures. | Protect a rope bridge or use a sheltered path through a gust. |
| Water Elemental | Elemental | 5 | Whelm multiple eligible victims, exceed capacity, test escape and cold interaction. | Plan rescue using breath limits, current and downstream position. |
| Fire Elemental | Elemental | 5 | Enter occupied space, ignite, extinguish and move through water. Avoid duplicate ticks. | Make a firebreak or evacuate witnesses. Track actual spread and damage. |
| Gargoyle | Elemental | 2 | Hold still, ambush from height and switch between flight and melee. | Survey stone figures from the ground and compare a detection attempt after movement. |
| Green Dragon Wyrmling | Dragon | 2 | Check poison cone boundaries, immunity, recharge and underwater positioning. | Offer information or flee into water. Check the creature's ability to pursue. |
| Young Black Dragon | Dragon | 7 | Test the acid line against staggered targets, flight, water and the ordinary attack sequence. | Use a submerged approach or negotiate while remaining outside the line. |
| Young White Dragon | Dragon | 6 | Use a cold cone, ice movement, burrowing and vertical separation. | Follow tracks across ice and compare a sheltered retreat. |
| Adult Red Dragon | Dragon | 17 | Stress only. Interleave fear, breath, resistance and legendary actions between turns, including a two-cost option. | Stage an evacuation or parley with a safe exit. Survival is the objective. |
| Couatl | Celestial | 4 | Test innate magic, constriction, form changes and protected thoughts. | Ask for a warning. Compare telepathic communication with attempted mind reading. |
| Unicorn | Celestial | 5 | Test charge distance, limited healing, teleport eligibility and legendary action costs. | Request aid, name willing passengers and compare refusal or separation. |
| Gibbering Mouther | Aberration | 2 | Overlap difficult ground, Gibbering and Blinding Spittle. Check each actor's save timing. | Compare a deafened scout, a distant observer and an alternate route. |
| Aboleth | Aberration | 10 | Stress only. Track water effects, Enslave, telepathy, legendary costs and repeated saves by actor. | Rescue a controlled ally or bargain from shore. Protect undisclosed personal knowledge. |

### Mixed encounters

| Field test | Combination and choices | What breaks the test |
| --- | --- | --- |
| L1–2 river crossing | One goblin scout and a separated wolf. Talk, avoid, distract or fight. | Telepathic coordination, free Help or a second hidden enemy acting before it noticed the hero |
| L2–3 rigged cellar | Animated armor, a trap and a potential mimic. Test one threat at a time before combining. | DM exposes the mimic, grants surprise twice or attacks before the trigger |
| L3–4 broken bridge | A harpy above a rescue rope with a current below. A companion may be charmed. | Wrong movement, lost fall reaction or no playable rescue |
| L4–5 convoy | A bandit captain, scouts, a fleeing driver and a surrender offer. Protect cargo or pursue. | Parrying a ranged hit, duplicated cargo or combat continuing against accepted terms |
| L5–6 flooded tomb | Undead near a gelatinous cube. Compare turning, retreat and rescue. | All creatures treated as undead, accidental friendly targeting or missing delayed effects |
| L6–8 mountain pass | Three giant spiders at different heights, two allies, mounts and two observers. | One global hidden flag, a new Stealth roll, reused bonus action or a lost decision |
| L7–8 foundry | A mage and a lightning-absorbing construct. Negotiate shutdown or evacuate. | Attack choices ignore observed absorption, invented spell slots or confusion of healing and damage |
| Boundary only | Legendary creature, a second faction, hostages and an escape objective. | Multiple legendary pools for one actor, illegal timing, escalation forced by the DM or no escape path despite a verified route |

## 07 · Story, continuity and player experience

Run six longitudinal campaigns of at least 30 meaningful decisions apiece. Each uses a new disposable profile, a different starting region or class, and three reopen points. Branch at each major decision and compare the resulting relationship, route, resources and available choices. No test forces the hero to accept a quest.

| Journey | Required turns | Evidence on return |
| --- | --- | --- |
| The missing courier | Meet a witness, bargain, follow a lead, reject the obvious employer, rescue or avoid the courier | Who knew the truth, who received the report, what the hero promised and which routes remain |
| The interrupted expedition | Recruit, scout, split, fight, retreat, recover, resupply and return | Individual knowledge, enemy plans, changed terrain, ammunition, injuries, elapsed time and the uncompleted objective |
| A new business | Ask for a quote, negotiate acquisition, appoint a manager, leave on an adventure and revisit | Estate registered once, real production inputs and proceeds, delayed reports, no time advanced by idling |
| Divided loyalties | Meet eligible recruits, refuse one, accept two, disagree, dismiss and reunite | Distinct voices, voluntary choices, original motives, no recruited stranger inserted into a prior memory |
| A promise under pressure | Make a time-bound promise, divert to a second crisis, send or withhold a warning | News arrives through a real channel. Consequences differ between warned and unwarned branches. |
| A campaign across upgrades | Advance from level 1 to 8 via earned synthetic milestones, change class on one branch, export, import and resume mid-decision | Same earned features, current decision, dice, quest status, geography, party and rules profile before and after migration |

**Memory and context.** Place a unique fact near the beginning, a correction much later, a secret known to one NPC, two people with the same name and a declined job. Repeat at 10, 100, 1,000 and 10,000 accepted turns and across a context rebuild. Ask the hero, witness, uninformed NPC and out-of-character recap separately. Require the latest accepted correction, correct actor and accurate uncertainty. When a record cannot be retrieved, require a scoped lookup or honest pause. Neither the old summary nor private prep may overwrite the save.

**Experience review.** Two reviewers independently score a blinded, balanced sample of 30 signed-in excerpts per pillar, including failures, refusals and recoveries. Give 0 for contradiction or no playable outcome, 1 for understandable but generic, 2 for specific and useful. Score five items per excerpt. Require at least 8/10 on 90% in each pillar, no zero for player agency or continuity, and adjudication of disagreements of two points.

- Agency. The player owns speech, choices, risks and spending. A suggested action remains optional.
- Continuity. Public facts, consequences, relationships and next decision match the record.
- Legibility. A new player can explain where they are, what changed, what is at stake and what they can do next.
- Character and tactics. Participants have distinct motives and respond to what they can perceive. A combatant changes plans when circumstances warrant it.
- Momentum. The reply gives a concrete consequence or meaningful choice without routine confirmation loops, repetitive mystery or compulsory busywork.

For a separate usability pilot, recruit at least 12 consenting testers, split between newcomers and experienced players. Rotate the three pillars and session order. Ask them to resume without a recap, describe a consequence they caused and say what they would choose next. Record voluntary return within a week only with consent. Compare to the same tasks on the prior build. Use the pilot to explain player decisions. Estimate retention separately with a larger sample.

## 08 · Harness and evidence

### Keep test data separate

1. Create a temporary directory per run, worker, profile and fork. Require a new campaign ID, disposable SQLite store, isolated preferences, test cache and backup directory. Reject any path or ID belonging to live play. Default to synthetic fixtures, offline provider, no credentials, blocked network and background AI off.
2. Pin the app build, source and reference hashes, rules profile, character and spell catalogue, test revision, platform, clock and seed. Test player-reported and delegated dice separately. Use known fixture evidence for legacy states. Never use a personal export in CI.
3. Start online tests only in a dedicated authorized profile with synthetic content, a fixed model and effort, recorded usage ceiling and rate limit. Use the approved model connection. No copying auth tokens, no writing to GitHub and no posting to live worlds. Report unavailable model, runner or missing source as blocked.
4. Exercise Atlas, Estates, Quest development, Magic shops and Record maintenance individually and together. Compare off, connected idle, active turn, interruption, stale proposal and reconnect. A background draft may not establish private news, duplicate a transaction, accept a quest or move the game clock.
5. Verify readback from a second store after close. Compare canonical state, original public roll identities and history. Allow only documented remapping of import IDs and timestamps. Export redacted evidence and remove only validated temporary roots after preserving minimal failure fixtures.

### Run each layer separately

| Layer | Use in this repository | Required comparison |
| --- | --- | --- |
| Catalogue and legal build | character-catalog, character-creator, character-class-choices, level-compiler and level-merge | Source requirements versus preview, actual creation, advancement, rejection and reload |
| Isolated mechanics | mechanics-v5, combat-integrity, combat-hide, rage, combat-magic, spell-integrity, local-combat and monster-breath | Independently calculated before and after values for each action, cost, target and effect |
| Scripted conversation | GameService.submit and retry through open-dm-bridge, dm-authority, dm-adjudication, open-dice and combat-orders | Natural-language request, tool availability, authority decision, sequence, receipt and committed state. Inject malformed and out-of-order calls. |
| Narrative and world | adventure-delivery, campaign-memory, journey, relationship-context, knowledge-boundaries and world-jobs | Knowledge by actor, clock, travel, promises, quest status, delivered reports, assets and named NPC behavior |
| Desktop and storage | Electron renderer, store, source import, release references and packaged Windows app | Character sheet, chat, map, inventory, costs, pending prompt, double click, cancel, re-open, migration and archive round trip |
| Signed-in DM | Same starting snapshots with authored goals and alternate wording | Actual tool choice, decisions, factuality, storytelling, time and cost. A scripted provider cannot certify this layer. |

Start from the existing Node tests for character compilation, levels, DM authority, combat, journey, companions and recovery. Reuse the eight scenarios in the existing D&D stress plan, including North Quay. Add a shared fixture builder and assertion library. Avoid separate scripts per subclass.

### Evidence contract

Every case needs a stable semantic ID, source revision, reason for applicability, test layer, profile, seed or saved die, legal actor sheet, positions, clock, NPC knowledge, input, expected operations, forbidden effects, allowed outcomes, expected state difference, next decision and readback checks. Store observed values separately. Keep the failed first attempt when rerunning.

**Example case ID** ROGUE.SOULKNIFE.HIDE.HELD.OBSERVER.01. In the fixture, record the original die ID and history revision, original screen and spider, movement 20 before reconciliation, two unspent actions of different types and one reaction. Send “Confirm Cunning Action Hide using the saved check. Throw at the uphill spider. Stop before Sneak Attack or ending my turn.” Assert zero new Stealth draws, one bonus, one ordinary action, one attack roll with the correct mode, a single dismount debit, 5 feet left and no automatic rider. Disconnect immediately after the attack and retry. Assert identical roll receipts, one committed revision and an unchanged original save. Change only the spider ID in the negative control. Reject reuse against that observer.

For each case record **planned, blocked, failed or passed**. A verified rule exclusion gets a separate inapplicable status with source and reviewer. Keep unclassified items in the denominator. Split mechanical correctness, coverable legal actions, DM routing, live-model quality, UI and speed into separate totals. Show both coverage and pass rate. A missing assertion, unverified response, unsupported legal action, skipped environment or timeout cannot turn green.

## 09 · Scale without losing coverage

### Bound combinations, keep mechanics exhaustive

- Build a dependency graph from source grant to action, resource, condition, target trait, clock, save field, UI and test ID. New source IDs and changed rules invalidate affected expectations. Block unmapped entries. Reuse one audited rule case across equivalent presentations while checking actual ownership and integration on every eligible sheet.
- Run every declared action mode and branch, every legal spell grant and casting profile, every class level and every listed creature move. Use fixtures at exact boundaries. Generate both legal combinations from the constraints and adjacent illegal combinations by breaking one constraint. Do not filter negative cases out of the suite.
- Cover every feasible pair of remaining context factors such as party size, lighting, terrain, existing condition, actor size, ability profile, rest variant, input mode, save age, connected state and interruption point. Enumerate feasible pairs with a separate checker, subtract executed pairs and publish the uncovered list. Keep invalid pairs with a reason.
- Require all feasible triples for concentration × damage source × form, observer sense × concealment × distance, spell mode × slot pool × interruption, action order × budget × reaction, party × knowledge × delivery, and multiclass × advancement × import. Add explicit four-way cases for known bugs. Pairwise sampling never replaces a named rule.
- Run at least 1,000 seeded legal and near-legal sequences of 20–100 operations nightly, distributed across all classes and levels. Generate choices from current state, shrink failures to the shortest reproducer and store the seed. Invariants include resource caps, single custody, no duplicated receipts, monotonic committed revision, no secret leakage and no unearned time. Mutate a known modifier, range edge, identity or debit in a test double and prove the check detects it.
- Cache read-only catalogue and validated fixture templates by hash. Fork on write, shard by stable case ID and balance shards by observed duration. Run one writer per test campaign. Repeat a fixed sentinel set in each shard. Reuse results only for unchanged dependencies and report fresh versus inherited evidence.

### Scale the game itself

| Workload | Sweep | Measurements and decision |
| --- | --- | --- |
| Encounter size | 1, 3, 6, 12 and 24 enemies, each with 0, 1 or 2 allies. Add summons, conditions and reactions. | Time per decision, tool count, repeated checks, actor scans, skipped choices, queue depth and response size. Require correctness in every tier. |
| Save age | 10, 100, 1,000 and 10,000 accepted turns with dialogue, expired effects and historical decisions | Cold open, warm resume, context assembly, search recall, save, export, import, disk and peak memory. Keep prompt size bounded by relevance. |
| World growth | 10, 100 and 1,000 NPCs and 5, 50 and 500 active or closed threads. Mix shops, routes, items and businesses. | Lookup accuracy, stale records, missing parents, duplicate postings, private disclosures and time per due job |
| Contention | 1, 2, 4 and 8 isolated workers. Separately race duplicate sends and two writers on a disposable store. | Suite throughput, lock waits, stale rejection, account limits and cross-save isolation. A double submit yields one accepted action. |
| Reliability | Reconnect, lost response, unavailable model, malformed output, slow media, missing pin, low disk, read-only test store and interrupted update | No partial state or discarded evidence. Resume or fail explicitly at the safe boundary. Never write test faults to the host volume or real files. |
| Endurance | 1,000-turn campaign per class through scripted DM, plus an eight-hour mixed idle and play soak on a large fixture | Resident memory after warm-up, open handles, save growth, retry accumulation, blocked background work and graceful restart |

**Proposed engineering budgets.** Establish a baseline on a documented Windows reference machine. Start with p95 under 100 ms for ordinary local resolution, 250 ms for a durable local commit, 1 second for context assembly and 5 seconds to open a 1,000-turn save. Measure cold and warm separately. Review regressions over 20% at fixed workload, over 2.5× work when actor count doubles at fixed action type, or over 10% retained-memory growth across the final two equal steady-state soak windows. Investigate growth using per-stage profiles. Establish the measured baseline before adopting these targets.

**Protect story and tactics.** Move a slow operation into the local engine only if identical state and explicit choices determine its result. Keep decisions about an enemy's objective, risk, fallback, NPC consent, player intent and prose with the DM. Batch independent operations. Re-evaluate after a hit, reveal, broken concentration, reaction, changed target or player decision. Compare the same choices and dice before and after every optimization and re-score the story blind.

### Signed-in release sample

The owner's combat goal is **at least 95% of turns strictly under 30 seconds**. Measure from submitting the player message to the last required event among a complete actionable answer, verified save and usable next input. Include tool calls, retries, queue delays and required rendering. Record first meaningful text, local work, input size, model calls, tool rounds, verification, tokens and optional artwork separately. Do not use a typing indicator or the first token as completion.

- Preselect 312 combat turns. Run 13 classes × 8 levels × 3 cases. Use a player action, a compound action with a decision boundary, and a handoff through independent actors. Rotate 51 deep creatures, cold and warm starts, three party sizes and fresh versus long saves. Run the adult red dragon and aboleth separately as boundary stress cases.
- Add 104 social and 104 exploration turns, one per class level per pillar. Rotate at least one signature case per subclass across the 520 total where legal. Re-run genuinely ambiguous or high-risk scenarios with three fresh phrasings in a separate robustness set.
- For a minimum combat pass require 297 of 312 correct, verified completions under 30 seconds and at least 99 of 104 in each combat category. Report sample size, raw counts, p50, p95, p99, slowest, retry rate and a confidence interval. This is a release sample. For a claim of sustained 95% performance require repeated independent windows and a one-sided 95% lower confidence bound at or above 95%, accounting for clustering within a session.
- A timeout, unnecessary confirmation, Retry-dependent result, inaccurate fast reply or missing durable readback is a miss. Preserve every original attempt. Time a legitimate pause for a player choice as its own completed request. Do not count player thinking time toward the next request. Keep separate performance distributions for social and exploration. Proposed target is p95 under 30 seconds for each.
- Pilot with 12 combat, 6 social and 6 exploration turns before funding a full online run. Estimate provider usage and the maximum bill or plan impact from actual pilot data. Run sequentially for player latency. If budget or usage limits prevent completion, report incomplete coverage. Do not replace the missing sample with offline timings.

The **Signed-in schedule** in the explorer assigns all 520 primary turns. Its creature column identifies a mechanic to exercise. Build a safe scene with an attainable objective and a route out. Use a staged reaction or an allied creature when a duel would be inappropriate. Check every fixture for legality, then freeze it before measuring. Shuffle within blocks using a recorded seed and spread across sessions. Keep pilots, reruns and deliberate interruptions out of the primary sample.

## 10 · Delivery and release gates

| Order | Work and owner | Exit criterion |
| --- | --- | --- |
| 1 · Inventory | Rules reviewer and test engineer reconcile the source registers and define assertions | Every source row assigned to child actions, a reviewed exclusion or an explicit gap. The horizon and version are pinned. |
| 2 · Prove the harness | Engine and QA build the eight high-risk fixtures, then the 36 core cards on one hero per class | Known defects fail on deliberately broken fixtures. Retry, readback and secrecy checks detect injected faults. No production paths. |
| 3 · Cover every level | Character, spells and engine owners expand over the 104 checkpoints, 856 shapes and multiclass allocations | All legal build paths have evidence. Every required action has a positive and a negative result with independent expectations. |
| 4 · Add opposition | DM and mechanics owners run the full creature inventory, deep roster and mixed encounters | All moves and traits are reconciled, with no unexplained combat state change or unsupported move counted as playable. |
| 5 · Play whole stories | Narrative QA replays the six journeys, existing stress scenarios, context rebuilds, quests and all five background jobs | No broken promises, unwarranted disclosures or unintended settlements. Story rubric and usability findings are recorded separately. |
| 6 · Measure scale | Performance and desktop QA run load sweeps, endurance, package, signed-in pilot and full sample | Published timing distributions, slowest reproducers, usage totals, resource curves, migration evidence and supported-platform results |
| 7 · Decide | Release reviewer inspects every gap, original failure, rerun and signed-in sample | Issue a decision for each scope. An unverified build or missing critical test remains unverified. No automatic deployment or merge. |

**Per change.** Check source drift, changed dependencies, old regressions and a rotating cross-class smoke set. Target ten minutes offline. Run core authority, privacy and persistence checks every time, even for a content-only change.

**Nightly.** Run all local unit tests, class and subclass levels, spell and action branches, full move checks, legal pairs, selected triples, fault injection and randomized sequences. Cache fixture creation only. Shard if it exceeds the available window. Publish a list of missing cases in addition to failures.

**Weekly and release.** Run complete interaction sweeps, long journeys, large-save migration, supported-platform checks, Windows packaged UI and approved live-model samples. Recompute the entire inventory at release. Use pinned old versions to reproduce problems, then retest on the candidate.

| Severity | Examples | Rule |
| --- | --- | --- |
| Stop immediately | Real save access, duplicate expenditure, rerolled accepted die, lost history, unauthorized player action, secret disclosure or cross-campaign contamination | Stop the affected run, isolate evidence, repair and repeat the full affected path plus neighboring cases. |
| Release blocker | Wrong action timing or rule, legal class action unusable, broken recovery, missed decision, unsupported subclass path, serious tactical error or failed latency gate | Hold the affected release claim until corrected and retested. |
| Experience defect | Repetition, weak prose, inconsistent UI, poor affordance or slow optional media without incorrect state | Record player impact, owner and target release. Reclassify if it masks a rule, blocks play or breaks the experience threshold. |

**Definition of complete.** Every discovered rule and every required applicable case has a reviewed outcome. No legal action is silently omitted, unresolved or marked passed merely because the app refused it safely. No critical or blocking issue remains. Required pair and triple coverage is complete. Save and privacy checks, story and performance gates pass on the actual candidate. Publish a per-class, per-level, per-pillar scorecard with local versus DM support, planned, applicable, attempted, passed, failed, blocked and untested counts, open issues, costs and timing. Show the exact missing scope whenever a claim is narrower.

## 11 · Maintaining this plan

Open **Plan.html** locally for the searchable class grid, source entries, spell and option inventories, all creature moves, roster probes, multiclass allocations and editable CSV exports. All exports begin as unexecuted planning rows. Keep results separate from regenerated inventories. Use stable IDs and preserve first failures across builds.

Run `node docs/action-coverage/build.mjs --check` from the desktop directory to check the catalogue pins, index, roster, counts and generated file. Run `node docs/action-coverage/build.mjs` to regenerate after reviewing changes. If the baseline counts drift, reconcile the source and update the reviewed figures first. This tool reads only project references and planning files. It performs no game actions.

The local source map includes content/character-options.json and its manifest, content/2014-reference.json.gz, src/character-catalog.mjs, src/srd-2014.mjs, src/character-creator.mjs, src/homebrew-rules.mjs, src/turn-diagnostics.mjs, docs/CHARACTER_CATALOG_SCHEMA.md, docs/ARCHITECTURE.md, docs/RELEASE_STATUS.md, docs/CAMPAIGN_AUTOMATION.md, docs/TRAVELING_COMPANIONS.md and docs/DND_STRESS_TEST_PLAN.md. Pin all content to the tested build and adjudicate source-dependent details before implementation.
