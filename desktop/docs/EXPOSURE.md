# Travel checks and creatures

Desktop 0.7.0-alpha.11 · Windows testing build

### Can the DM build a fight during play?

Yes. The game draws a situation from the established region. Once actual hostility is established it uses the lead character’s current level, the number of participating player-character builds, the rolled severity and the kinds of group that make sense there. In a mixed-level party, the planning rule counts every participant at the lead character’s level. An absent party member does not count. Each participant uses their own sheet when rolling.

In a controlled forest test the generator chose the following packs for one traveler. The same wolf family, situation, grouping limits and serious severity applied each time. These are examples of eligible outcomes. A particular journey can be quiet, dangerous or impossible to balance within its original constraints.

| Traveler level | Wolves selected | AC per wolf | HP per wolf |
| --- | ---: | ---: | ---: |
| 1 | 1 | 13 | 11 |
| 3 | 2 | 13 | 11 |
| 5 | 4 | 13 | 11 |

The game keeps the original result if nothing fits. A creature that has already been selected keeps its identity, wounds and abilities. A discovery requires an actual observation. Initiative requires a real trigger, disclosed participants and established positions. A regional battle can include up to 20 selected opponents and up to 28 total participants. An ordinary local battle still has a nine-participant limit. The journey waits for the actual combat outcome. The existing rules for surrender, withdrawal and ceasefire still apply.

### What happens in extreme weather?

The game pauses at each completed hour of travel in established extreme heat or cold. Time spent waiting outside along the route counts too. For example, 45 minutes of movement and 15 minutes of outdoor conversation can trigger one check. Sheltered waits keep the party in place. The header shows the pending hour and remaining journey time. A check at the destination precedes arrival and survives export and restore.

Each traveler’s protection is assessed separately. The DM needs evidence for drinking water, suitable clothing, adaptation or shelter during that hour. Pack ownership alone does not establish use. The game uses the actual Constitution save, applicable defenses and heat penalties for armor or heavy clothing. The player still owns their dice unless delegated. A failed exposure save adds a level of exhaustion.

This implementation follows the 2014 [Dungeon Master's Guide, chapter 5](https://www.dndbeyond.com/sources/dnd/dmg-2014) guidance on [extreme cold](https://rpg.stackexchange.com/questions/154728/the-dmg-has-rules-for-extreme-cold-but-what-about-less-extreme-cold-effects) and [extreme heat](https://rpg.stackexchange.com/questions/132566/how-much-water-do-characters-require-during-periods-of-extreme-heat). The game uses a cold DC of 10 and a heat DC starting at 5, increasing by one per additional exposed hour of the travel day. A blizzard alone does not establish the temperature.

Exhaustion affects ability checks, travel perception, walking speed, attacks, saving throws and maximum HP as levels accumulate. The group on foot slows at level two. Difficult ground still applies separately. At level five speed reaches zero and travel stops. Level six is fatal. A completed long rest with evidence of food and drink removes one level. An incomplete weighted rest earns only its normal progress. The game preserves base speed and maximum HP through reductions and level gains.

### What can I do at a hazard?

A washed-out crossing may leave enough room to turn back, try a detour or protect the group. The DM establishes who is exposed, the actual stakes and the relevant rule before resolving attempts. A successful avoidance attempt prevents the hazard from affecting that traveler. A failed attempt triggers the established consequence. A hazard save and a separate attempt to avoid the hazard must represent distinct actions.

Supported consequences include falls with damage based on height and landing prone, and sourced hazards with a saving throw for half or no damage. The engine uses actual damage dice, defenses, temporary HP and concentration. It retains the incident, evidence and results with the day. The journey resumes from the same place. The game never debits another day of supplies for that stop.

### Current scope

- New and imported campaigns use the same mechanics. Imports retain their selected encounter rules. An import without random travel checks does not acquire them from this update. Previous journeys retain their accepted events. The game does not reconstruct missed hours from historical prose.
- The 3,809 regional profiles describe eligibility. The bundled, integrity-checked 2014 SRD supplies 307 matching profiles with an exact Monster Manual name, matching challenge rating and one unambiguous armor class. A mixed roster is created only if all members can be verified. For an ambiguous sheet, the DM can use a fresh approved reference and supported current defense to retry the exact group. Other profiles remain pending. The engine never picks an easier-to-source replacement.
- Of the 307 matches, 119 have an automated attack. These include 42 fixed melee Multiattacks. Each strike uses its own roll against one target. The engine supports Pack Tactics, listed Strength saves against knockdown and simple Constitution saves for half poison damage. Optional attack sequences, extra conditions, complex traits, conditional defenses, spells and alternative movement may still require the full reference and separate adjudication. Missing values stay unknown.
- Weather protection and hazard facts come from play. The game can debit a stated amount from a carried stack of Water (pint) or Water (gallon). A container alone supplies no volume. Listed animals with supported regional sheets make individual checks. A mount count alone establishes no personal statistics. The hourly clock covers overland movement and recorded outdoor waits. Fine-grained combat time and unrelated downtime outside a journey still need DM review. Grounded shelter is needed for rest in extreme conditions.
- The offline tests use disposable campaigns, including a fixture based on V’s imported sheet. They do not establish the quality of a signed-in DM session. Keep original exports before trying an unsigned build.

### DM reference

Use the current journey ID and version for each continuation. The normal player interface accepts ordinary conversation.

- At an exposure stop, use `exposure` with a `travelers` entry for every traveler. Supply `actorId`, `protection` and the observed `factId` or verified source. Use `none` when unprotected. For a sheltered wait or rest use `shelterFactId` from that location. For long-rest recovery, map each nourished actor ID to a recent observed meal and drink fact in `options.nourishment`.
- Freeze an actual hazard with `hazard` and its `plan`. Record each response with the hazard ID as the attempt’s `subjectId` and the current stop’s `journeyOutcome` of `hazard-response`. Apply the consequences with `face` and those `eventIds`. Never roll twice for the same uncertainty.
- For an older pending roster with no binding, use `creatures` once. Read the returned keys with `reference_2014`. For a pending source, supply `sources` with the exact `ref`, `key` and any supported `armor` branch for each missing profile. Keep undiscovered actors private. After the encounter, use `resolve` with the matching combat-end event or observed noncombat resolution.

Creature statistics and the exhaustion and falling rules use the bundled [Systems Reference Document 5.1](https://www.dndbeyond.com/resources/1781-systems-reference-document-srd) by Wizards of the Coast LLC, available under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), via 5e-bits. The desktop converts fields into local character sheets and supported actions.
