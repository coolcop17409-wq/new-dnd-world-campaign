# Grand City Adventure — Design & Evaluation Rubric

**Project:** Solo DnD World\
**System:** D&D 5e (2014), with the selected campaign's approved rules and homebrew\
**Status:** Adopted city adventure design standard, version 1.0\
**Scope:** Every established city, with greater depth for capitals and metropolises

## 1. The vision

Every city in our world should be capable of supporting an entire D&D campaign without the player needing to leave its borders. A city should not simply be a place to buy equipment, rest, collect information, and receive quests. It should be an adventure setting in its own right, with competing powers, memorable characters, dangerous locations, institutions, mysteries, social opportunities, and evolving conflicts.

A player spending several months in a capital should still feel that they have only scratched the surface of what the city has to offer.

**Build a city that generates adventures naturally, rather than a city that merely contains a collection of quests.**

Every city must support three interconnected layers of play:

| Layer                  | Purpose                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Grand adventure        | A multi-act story with major stakes, powerful antagonists, substantial discoveries, memorable encounters, and lasting consequences for the city. |
| Independent adventures | Heists, investigations, expeditions, political struggles, personal stories, monster hunts, and faction missions that can stand alone.            |
| Living city            | Relationships, businesses, institutions, festivals, rivalries, ambitions, culture, and everyday life that persist beyond any adventure.          |

All three layers should interact. A friend made during ordinary city life might become central to a major conflict. An independent expedition might uncover leverage against a powerful institution. A decision made in the grand adventure might permanently transform a neighborhood.

However, not everything should secretly connect to the main plot. Independent people and stories make the world feel much larger than the player. The city must have a believable existence before the player arrives and after the player leaves.

## 2. Lessons from published adventures

The following published D&D adventures are the intended inspirations. Adopt their design principles, not their specific plots, copyrighted adventure text, or incompatible mechanics.

Requested reference repository: [5etools source mirror](https://github.com/5etools-mirror-3/5etools-src).

### Waterdeep: Dragon Heist — political and geographical foundation

- Competing powerful factions and villains.
- A permanent base of operations and opportunities to establish roots.
- Neighborhoods with recurring residents.
- Citywide investigations and pursuits.
- Explorable antagonist strongholds.
- Different possible routes through a central conflict.

**Design lesson:** Geography, laws, institutions, and the distribution of power should directly shape the adventure.

### Strixhaven: A Curriculum of Chaos — social and long-term campaign foundation

- Recurring friends, rivals, and mentors.
- Institutional membership and progression.
- Employment and recreational activities.
- Celebrations, competitions, and recurring events.
- Developing reputations and relationships.
- Threats that escalate across an extended period of ordinary life.

**Design lesson:** Give the player a life worth living within the setting, not merely a threat worth defeating.

### Keys from the Golden Vault — individual adventure and encounter foundation

- Detailed, explorable adventure locations.
- Reconnaissance and preparation.
- Player-devised strategies.
- Competing adventuring parties and interested third parties.
- Unexpected but causally grounded complications.
- Independent adventures that can form a larger campaign.

**Design lesson:** Give the player a problem, an interesting environment, and the tools to devise their own solution.

### Particularly useful adventure structures

| Adventure or location     | Design principle to adopt                                       |
| ------------------------- | --------------------------------------------------------------- |
| Dragon Heist              | Rival powers competing for a strategic objective.               |
| Trollskull Alley          | Establishing roots in a neighborhood.                           |
| Campus Kerfuffle          | Discovering a setting through its everyday life.                |
| Hunt for Mage Tower       | Public competitions, rivalries, and recurring characters.       |
| The Magister's Masquerade | Social spectacles with deeper political or supernatural stakes. |
| A Reckoning in Ruins      | Long-term developments culminating in a major confrontation.    |
| The Murkmire Malevolence  | Museums and dangerous artifacts.                                |
| The Stygian Gambit        | Gambling establishments, competitions, and infiltration.        |
| Prisoner 13               | Secure institutions as adventure locations.                     |
| Heart of Ashes            | Political catastrophe and supernatural danger.                  |
| Party at Paliset Hall     | High society, social maneuvering, and covert objectives.        |
| Fire and Darkness         | Dangerous strongholds and high-stakes recovery missions.        |

Do not copy these adventures, import prohibited Strixhaven mechanics, force predetermined sequences, or artificially undermine successful player strategies. Use them as inspiration for original stories suited to this world's lore, cultures, and institutions.

**Source note.** The six adventure files were checked at a pinned revision of the requested mirror. See the [source register](../../prep/dm-only/city-adventures/README.md#design-sources). The examples describe broad design principles.

---

## 3. Master evaluation rubric

Evaluate each city using twelve dimensions weighted to a maximum of 100 points. Do not award points for the mere existence of content; evaluate whether it meaningfully supports play.

| ID  | Dimension                          | Weight  |
| --- | ---------------------------------- | ------- |
| C01 | City identity and worldbuilding    | 10      |
| C02 | Geography and explorable locations | 10      |
| C03 | Grand adventure                    | 10      |
| C04 | Politics and competing powers      | 10      |
| C05 | Player agency and branching design | 10      |
| C06 | NPCs and relationships             | 8       |
| C07 | Independent adventure portfolio    | 8       |
| C08 | Encounter and dungeon design       | 8       |
| C09 | Living world and simulation        | 8       |
| C10 | Stakes, rewards, and consequences  | 6       |
| C11 | Immersion and everyday life        | 6       |
| C12 | DM execution readiness             | 6       |
|     | **Total**                          | **100** |

### C01. City identity and worldbuilding — 10 points

**Core question:** Does the city feel like somewhere that could not exist anywhere else?

Every city should have a clear identity derived from its history, population, geography, religion, economy, political system, and culture.

| Evaluation area    | Requirement                                                           |
| ------------------ | --------------------------------------------------------------------- |
| History            | Historical events that still influence contemporary life.             |
| Culture            | Distinctive values, customs, traditions, and social expectations.     |
| Economy            | A believable reason for the city's existence and prosperity.          |
| Architecture       | Recognizable architectural styles and physical character.             |
| Population         | Different communities with their own circumstances.                   |
| Political identity | A distinct place within its nation and the wider world.               |
| Fantasy identity   | Supernatural elements grounded in established lore.                   |
| Social tensions    | Genuine differences in wealth, opportunity, beliefs, and aspirations. |

**Excellence test:** If the names of two cities were removed from their descriptions and adventures, could the player still distinguish them?

A Dragonborn city should not feel like a human medieval capital populated by dragonborn.

### C02. Geography and explorable locations — 10 points

**Core question:** Does the city map function as an adventure map?

The city needs multiple layers of exploration rather than merely a large number of named pins.

```mermaid
flowchart TD
    A[Citywide map: districts, roads, walls, gates, waterways]
    A --> B[Noble district: power and wealth]
    A --> C[Market district: trade and society]
    A --> D[Old city: history and mystery]
    B --> E[Palace: rooms and guards]
    C --> F[Guildhall: people and access]
    D --> G[Ancient temple: vaults and secrets]
    E -.-> H[Hidden routes, connections and discoveries]
    F -.-> H
    G -.-> H
```

Every substantial district should contain places to socialize, investigate, explore, seek assistance, conduct business, or encounter danger. Important locations need occupants, physical characteristics, access conditions, activities, and discoverable opportunities.

Potential adventure environments include:

- Palaces, noble estates, and fortified guildhalls.
- Prisons, military installations, and magical laboratories.
- Abandoned districts, catacombs, sewers, and buried ruins.
- Temples, academies, libraries, and museums.
- Harbors, warehouses, markets, and industrial complexes.
- Arenas, theaters, gardens, taverns, and private clubs, where appropriate to local culture.

Not every location needs to be a dungeon or a quest site. A restaurant where influential people regularly dine can be just as meaningful as an underground vault.

**Excellence test:** Can the player select an interesting atlas location without a previously accepted quest and have a meaningful experience there?

### C03. Grand adventure — 10 points

**Core question:** Could this city's primary adventure be published as its own D&D campaign book?

Every city needs at least one developed grand adventure appropriate to its importance, history, and circumstances. A capital's grand adventure should be comparable in ambition to a major published campaign, rather than a slightly enlarged side quest.

#### Recommended narrative architecture

| Narrative function           | Design requirement                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| Establish a life in the city | Introduce its people, opportunities, institutions, and sources of tension.                        |
| Inciting conflict            | A consequential event creates an opportunity or threat that merits investigation.                 |
| Expansion                    | Explore different districts, discover important truths, make allies, and confront opposition.     |
| Competing ambitions          | Other actors pursue their objectives. The player determines their own allegiances and priorities. |
| Escalation                   | Earlier developments create larger dangers, new opportunities, and significant confrontations.    |
| Climax                       | An epic battle, expedition, political confrontation, infiltration, or other decisive undertaking. |
| Resolution and legacy        | The central conflict reaches a recognizable conclusion, and the city changes accordingly.         |

These are narrative functions, not mandatory scenes or a fixed sequence of player actions. Player ingenuity can combine, bypass, or resolve them early.

The adventure requires an understandable central conflict, memorable antagonists, several major developments, meaningful intermediate accomplishments, personal stakes, multiple possible outcomes, and a satisfying conclusion.

The story may involve succession, warfare, ancient creatures, religious conflict, forbidden knowledge, economic power, criminal organizations, magical disasters, or the rediscovery of lost civilizations. Choose a conflict that belongs to this particular city rather than reskinning another city's plot.

**Excellence test:** Could the player spend months pursuing this adventure, experience genuine character development, and emerge having permanently changed the city?

### C04. Politics and competing powers — 10 points

**Core question:** Does the city operate independently of the player?

Every city should have multiple power centers. In capitals, numerous influential people should pursue their own ambitions simultaneously.

| Power center           | Potential interests                               |
| ---------------------- | ------------------------------------------------- |
| Government             | Legitimacy, stability, expansion, succession.     |
| Nobility               | Wealth, marriages, alliances, influence.          |
| Merchant houses        | Trade dominance, monopolies, commercial rivalry.  |
| Military               | Security, military prestige, strategic influence. |
| Religious institutions | Doctrine, converts, sacred responsibilities.      |
| Criminal organizations | Territory, wealth, influence, survival.           |
| Academic institutions  | Knowledge, discoveries, recognition.              |
| Foreign interests      | Espionage, diplomacy, competition.                |
| Civic organizations    | Rights, living conditions, community protection.  |
| Supernatural powers    | Ancient obligations, survival, personal ambition. |

Each significant faction must have its own leadership, resources, relationships, weaknesses, public objectives, private objectives, and ongoing plans. Record how factions cooperate, compete, depend on one another, and respond to developments. Do not assume every city has every possible type of faction; institutions should follow local canon.

An illustrative faction network might contain a royal court, noble houses, merchant interests, a temple order, and an underworld organization with overlapping alliances and rivalries. The player may influence the network but is not the reason it exists.

**Excellence test:** If V never visited the city, would its political situation still develop in believable and consequential ways?

### C05. Player agency and branching design — 10 points

**Core question:** Does the player actually get to devise solutions and influence outcomes?

Build the grand adventure as a network of situations, not a predetermined sequence.

```mermaid
flowchart TD
    A[Central conflict] --> B[Investigation]
    A --> C[Political alliance]
    A --> D[Infiltration]
    B --> E[Confrontation]
    C --> E
    C --> F[Power shift]
    D --> F
    B <-.-> C
    C <-.-> D
    E --> G[Lasting outcome A]
    F --> H[Lasting outcome B]
    A -.-> I[Withdrawal or another objective]
```

The diagram is illustrative, not a required branching pattern. The design must accommodate different allegiances, creative strategies, meaningful failures, unexpected successes, changed objectives, withdrawal, and opportunities to bypass prepared encounters.

Critical information should normally have three independent discovery paths, consistent with QDF-1. Three versions of the same clue behind the same gate do not constitute independent paths. Provide viable alternatives when access or information is lost.

Apply the established **ordinary-route agency check**: trace the most obvious competent, non-suicidal approach from first opportunity to resolution. Does the player still actively make decisions, overcome real obstacles, and participate in the adventure? Or do they merely approve instructions given by competent NPCs?

Do not artificially prolong a successful shortcut, move the goalposts, or replace genuine difficulty with mandatory checks. The player may succeed early and earn the full result.

**Excellence test:** Could two different players experience fundamentally different versions of the same city adventure?

### C06. NPCs and relationships — 8 points

**Core question:** Will the player remember the people who live here?

Following Strixhaven's recurring social cast, cities should support friendships, romances, rivalries, mentorship, professional relationships, personal obligations, and political alliances.

Every major recurring NPC should have:

- A recognizable personality and distinctive voice.
- Personal ambitions and relationships outside the party.
- Private concerns, useful competencies, and moral boundaries.
- Knowledge limits and an independent ability to initiate actions.
- Reasons to cooperate, disagree, change their mind, or refuse the player.

The cast should span multiple levels of society. Powerful nobles matter, but so do innkeepers, artisans, scholars, soldiers, performers, neighbors, and other adventurers. Companions should also be able to develop interests and relationships within cities.

Relationships should develop through shared experiences rather than only completing favors or passing Persuasion checks. Avoid forcing romance, friendship, or loyalty. Preserve the agency of all participants.

**Excellence test:** Would the player have people they genuinely look forward to seeing when returning to the city?

### C07. Independent adventure portfolio — 8 points

**Core question:** Can the city offer substantial adventures beyond its main storyline?

Using Keys from the Golden Vault as inspiration, create a diverse portfolio of independent adventures.

| Adventure family             | Example experience                                                               |
| ---------------------------- | -------------------------------------------------------------------------------- |
| Heists and infiltration      | Recover an artifact, penetrate a fortress, or infiltrate an exclusive gathering. |
| Exploration and discovery    | Explore forgotten ruins, sealed catacombs, or lost magical facilities.           |
| Combat and monster hunting   | Confront dangerous monsters, hostile cults, and substantial military threats.    |
| Political adventures         | Influence major decisions, expose treachery, or negotiate alliances.             |
| Mysteries and investigations | Uncover discoverable truths through evidence, exploration, and interaction.      |
| Competitions and spectacles  | Participate in tournaments, magical competitions, or major cultural events.      |

Each substantial adventure should have its own appeal, developed cast, meaningful progression, interesting locations, opposition, and satisfying payoff. Independent stories may intersect through consequences, contacts, resources, or access, but must not all reduce to one conspiracy.

Small jobs are acceptable, but they cannot substitute for developed adventures. Do not inflate a routine errand into a grand adventure through additional paperwork, redundant checks, or meaningless travel.

**Excellence test:** If the player ignores the city's central storyline completely, can they still have an outstanding campaign?

### C08. Encounter and dungeon design — 8 points

**Core question:** Are the actual moments of gameplay exciting?

Important adventure locations must be prepared to a level comparable to a published D&D module.

| Component       | Standard                                                              |
| --------------- | --------------------------------------------------------------------- |
| Layout          | Meaningful geography, rooms, routes, and connections.                 |
| Inhabitants     | Creatures and NPCs that belong in the environment.                    |
| Mechanics       | Verified 2014 stat blocks and the selected campaign's approved rules. |
| Tactics         | Cover, positioning, enemy abilities, and environmental features.      |
| Hazards         | Discoverable and mechanically consistent dangers.                     |
| Exploration     | Secrets, discoveries, and optional areas.                             |
| Strategy        | Different approaches with genuine tradeoffs.                          |
| Boss encounters | Distinctive opponents and memorable environments.                     |
| Consequences    | Persistent results of success, failure, and retreat.                  |

A wealthy palace, an underground prison, and a monster-infested aqueduct should produce fundamentally different encounters.

Cities must also provide opportunities for large, dangerous dungeon-style adventures. Urban campaigns should not become almost entirely social encounters simply because they occur within city walls. Prepare legitimate lethal threats, substantial combat, exploration, and tactical challenges as well as social and investigative encounters. Moral complexity is welcome but does not require making every clearly hostile monster or attacker a moral dilemma.

Use appropriate actual party size, resources, action economy, recovery rules, enemy motives, and telegraphed risks. Preserve genuine rolls and outcomes; no fudging, guaranteed success, or arbitrary scaling during an encounter.

**Excellence test:** Would the encounter remain interesting even if its narrative reward were removed?

### C09. Living world and simulation — 8 points

**Core question:** Does time matter within the city?

Cities should develop as actual campaign time passes. NPCs pursue ambitions, governments make decisions, factions acquire resources, rivals undertake adventures, and opportunities become available or disappear.

Illustrative independent faction scheme: a noble house attempts to seize control of the city council.

```
Secure funding --> Build coalition --> Gain votes --> Take power
```

The scheme advances only when the actors have sufficient time, resources, access, and successful actions. It can succeed, stall, fail, or change direction independently of player involvement. The diagram describes potential progression, not pre-resolved events.

Every major scheme must identify:

- Who is responsible and what they seek.
- What resources and capabilities they possess.
- What stands in their way.
- What actions, prerequisites, and conditions can advance, stall, or stop their plan.
- How and when the player might learn about actual developments.

Preparation must never be mistaken for completed simulation. Real-world scheduled maintenance does not advance fictional time. Resolve independent events using actual elapsed game time, actor knowledge, available means, and credible communication channels.

**Excellence test:** Does returning to the city after three months feel like returning to a place that has continued living in the player's absence?

### C10. Stakes, rewards, and consequences — 6 points

**Core question:** Does accomplishing something substantial actually matter?

The city's adventures should offer worthwhile stakes and payoffs.

| Reward type | Examples                                                   |
| ----------- | ---------------------------------------------------------- |
| Material    | Gold, magical items, valuable assets.                      |
| Political   | Influence, titles, voting rights, alliances.               |
| Personal    | Friendship, belonging, trust, reconciliation.              |
| Strategic   | Access to institutions, intelligence, military assistance. |
| Territorial | Property, strongholds, commercial or legal rights.         |
| Historical  | Important discoveries, recovered knowledge.                |
| Societal    | Saving communities or transforming institutions.           |

Rewards must be economically credible, with actual ownership, funding, and authority consistent with existing economy rules. Apply the QDF-1 funding card before promising material rewards. Verify magic-item mechanics, provenance, custody, and transfer terms. Do not invent a wealthy patron to justify an arbitrary bounty or reduce an agreed reward because the player found a clever solution.

Consequences must be equally meaningful. Decisions may create enemies, destroy institutions, save lives, shift political influence, or permanently change the availability of opportunities. Honor completed outcomes; do not invalidate victories merely to create sequels.

**Excellence test:** Can the player point to specific ways their accomplishments changed their life and the city?

### C11. Immersion and everyday life — 6 points

**Core question:** Is the city enjoyable even when nothing dangerous is happening?

Depending on its culture, a city should provide public celebrations, entertainment, cuisine, religious ceremonies, intellectual life, romantic opportunities, cultural traditions, sports, shopping, and ordinary conversations.

Descriptions should communicate what a place is, what its atmosphere feels like, who uses it, what happens there during daily life, and what it means to the larger city. Use natural, readable prose with sensory and social detail. Show people pursuing their own goals and enjoying their own lives.

Not every dinner, festival, or friendly conversation needs to turn into an emergency or quest hook. Allow downtime, warmth, humor, accomplishment, and relief. A city is a home, not only a source of problems.

**Excellence test:** Would the player voluntarily choose to spend a day enjoying the city?

### C12. DM execution readiness — 6 points

**Core question:** Can the city actually be played immediately?

A beautiful atlas and extensive lore are not sufficient. The DM needs prepared information that can be retrieved efficiently during gameplay.

| Required preparation           | Purpose                                          |
| ------------------------------ | ------------------------------------------------ |
| City overview                  | Immediate understanding of the setting.          |
| District profiles              | Local atmosphere and actionable opportunities.   |
| Keyed locations                | Exploration and encounter execution.             |
| NPC profiles                   | Consistent roleplaying and knowledge boundaries. |
| Faction schemes                | Independent political development.               |
| Grand adventure outline        | Central conflict, progression, and resolution.   |
| Independent adventure outlines | Alternative experiences.                         |
| Encounter packets              | Tactical mechanics and creature statistics.      |
| Relationship records           | Persistent social development.                   |
| Delivery hooks                 | Natural ways to introduce opportunities.         |
| State records                  | Actual changes caused by play.                   |

Player-facing atlas descriptions and DM-only adventure material must remain distinct. Public repository visibility does not make DM-only material player-known in the fiction.

The DM should know enough to respond when the player unexpectedly decides to investigate a guildhall, seek an audience with a noble, enter a dungeon, pursue a relationship, or leave the city entirely. Use a concise scoped city/scene packet instead of loading the full city's records during every interaction. Preserve the current campaign checkpoint and the player's exact decision authority.

**Excellence test:** Can the DM deliver a compelling and mechanically fair scene without stopping gameplay for extensive new preparation?

---

## 4. Scoring methodology

Rate each dimension from 0 to 5. Calculate its weighted contribution as:

`weighted points = dimension weight × rating / 5`

Sum all twelve contributions to obtain the score out of 100. Retain one decimal place where useful. Do not guess scores for unavailable evidence: mark the dimension UNVERIFIED and withhold certification until it is reviewed.

| Rating | Quality standard  | Evidence expected                                                                  |
| ------ | ----------------- | ---------------------------------------------------------------------------------- |
| 0      | Missing entirely  | No relevant material exists.                                                       |
| 1      | Placeholder       | Names, fragments, or broad ideas only.                                             |
| 2      | Developed concept | A coherent foundation exists, but substantial play or consistency gaps remain.     |
| 3      | Functional        | Coherent, substantially prepared, and usable at the declared scope.                |
| 4      | Play-ready        | Rich, interconnected, and supported by reviewable executable preparation.          |
| 5      | Exceptional       | Demonstrably comparable in depth and quality to a high-quality published campaign. |

### Classification thresholds

| Score    | Classification                                           |
| -------- | -------------------------------------------------------- |
| 95–100   | Exceptional campaign setting                             |
| 90–94.9  | Published campaign-book quality                          |
| 85–89.9  | Strong; eligible for play-readiness review               |
| 75–84.9  | Developed but requires improvement                       |
| 60–74.9  | Incomplete campaign setting                              |
| Below 60 | Primarily worldbuilding rather than executable adventure |

### Mandatory readiness gates

A city cannot pass solely on its aggregate score. All of the following must be satisfied:

- At least 85/100 for every city; at least 90/100 for capitals and metropolises.
- Every dimension is verified and rated at least 3/5.
- C03 (grand adventure), C05 (player agency), and C12 (execution readiness) each score at least 4/5.
- All applicable city stress tests in Section 7 pass with documented evidence.
- No automatic failure or unresolved critical continuity, mechanics, source, or agency defect remains.
- Applicable QDF-1 readiness gates are satisfied for actual adventures, scenes, and encounters at their declared scope. A city-level score never overrides an individual adventure's HOLD status.

Ratings, weights, thresholds, and scale targets are editorial standards. They are not mechanics, required encounter counts, guarantees of future success, or evidence that a city has already been played successfully.

### Reusable city evaluation sheet

Copy this table for each city. Attach references to owning records, specific examples, or reviewed scene packets; record missing evidence explicitly. Assign improvements to existing owning systems rather than creating duplicate canon.

**City:**\
**City tier:** Small city / Regional city / Capital or metropolis\
**Reviewer:**\
**Review date:**\
**Source revision / relevant canon references:**\
**Scope:** Entire city / scoped reassessment\
**Prior review and score:** &#x20;

| ID  | Dimension                          | Weight  | Rating (0–5) | Weighted points | Evidence / weakness / proposed improvement |
| --- | ---------------------------------- | ------- | ------------ | --------------- | ------------------------------------------ |
| C01 | City identity and worldbuilding    | 10      |              |                 |                                            |
| C02 | Geography and explorable locations | 10      |              |                 |                                            |
| C03 | Grand adventure                    | 10      |              |                 |                                            |
| C04 | Politics and competing powers      | 10      |              |                 |                                            |
| C05 | Player agency and branching design | 10      |              |                 |                                            |
| C06 | NPCs and relationships             | 8       |              |                 |                                            |
| C07 | Independent adventure portfolio    | 8       |              |                 |                                            |
| C08 | Encounter and dungeon design       | 8       |              |                 |                                            |
| C09 | Living world and simulation        | 8       |              |                 |                                            |
| C10 | Stakes, rewards, and consequences  | 6       |              |                 |                                            |
| C11 | Immersion and everyday life        | 6       |              |                 |                                            |
| C12 | DM execution readiness             | 6       |              |                 |                                            |
|     | **Total**                          | **100** |              |                 |                                            |

**Classification:**\
**Readiness:** PASS / HOLD / UNVERIFIED\
**Failed gates and blockers:**\
**Highest-priority improvements:**\
**Owning files and dependencies:**\
**Next review trigger:**\
**Actual play evidence, if any:** &#x20;

---

## 5. Recommended content scale by city size

Not every city needs Waterdeep's population or the same amount of content, but every city should have the depth necessary to sustain its own compelling adventure.

| Content                               | Small city | Regional city | Capital / metropolis |
| ------------------------------------- | ---------- | ------------- | -------------------- |
| Districts                             | 4–8        | 8–16          | 15–30+               |
| Meaningful atlas locations            | 20–40      | 40–80         | 80–150+              |
| Major power centers                   | 3–5        | 5–9           | 8–15+                |
| Recurring NPCs                        | 12–20      | 25–45         | 50–100+              |
| Grand adventures                      | 1          | 1–2           | 2–4                  |
| Major independent adventures          | 5–8        | 8–15          | 15–25                |
| Developed dungeon or tactical sites   | 3–5        | 5–10          | 10–20                |
| Ongoing faction schemes               | 3–5        | 5–10          | 10–20                |
| Distinctive recurring cultural events | 2–4        | 4–8           | 8–15                 |

These are planning targets, not rigid content quotas. Existing canon determines population, institutions, geography, and the scale of conflicts. Do not invent redundant districts, meaningless characters, duplicate adventures, or unearned rewards simply to reach the numbers.

A small city can sustain an epic adventure if its conflict is sufficiently important and its locations and relationships are sufficiently deep. A metropolis should feel exceptionally dense, with overlapping political machinations and independent lives, not just have more of the same content.

---

## 6. Illustrative application: A Dragonborn city

**Design example only. Not an addition to established canon, a scheduled event, an accepted quest, or a claim about any specific existing prison.**

Imagine a Dragonborn capital built around a fortress imprisoning an Elder Wyrm. Rather than making the prison another landmark on the atlas, it becomes one foundation of the city's history, institutions, political identity, and potential adventures.

| System                | Potential development                                                  |
| --------------------- | ---------------------------------------------------------------------- |
| Government            | Clans compete over responsibility and authority concerning the prison. |
| Military              | A prestigious order maintains its security.                            |
| Religion              | Different sects interpret the imprisonment differently.                |
| Academia              | Scholars investigate ancient draconic magic.                           |
| Commerce              | Artisans manufacture specialized warding materials.                    |
| Foreign politics      | Neighboring powers have strategic interests in the prison.             |
| Social life           | Generations of families have served its institutions.                  |
| Underground geography | Ancient chambers preserve the history of the fortress.                 |

### Potential grand adventure: The Breaking of the Covenant

An ancient arrangement maintaining the prison begins to deteriorate. Political leaders disagree over how to respond, competing powers pursue their own solutions, and dangerous supernatural developments threaten parts of the city.

The player could become involved through military service, academic research, personal relationships, political alliances, or independent exploration.

Independent adventures could include a clan tournament, an expedition into ancient draconic ruins, recovering a stolen relic, protecting a diplomatic delegation, or hunting a creature inhabiting the city's subterranean passages.

The central conflict might ultimately culminate in a massive expedition beneath the fortress, a battle against powerful enemies, a political transformation, or an entirely different resolution devised by the player.

The city would remain interesting after the central story concludes because its people, clans, institutions, and history extend far beyond that particular conflict.

This illustrates the desired integration of history, society, politics, physical geography, and adventure. It is not a ready-to-play outline; before adopting it, verify the actual city's established Elder Wyrm prison, clan history, geography, and existing conflicts, and develop the necessary situation network, mechanics, resources, and outcomes. Do not reuse the same prison crisis in every Dragonborn state.

---

## 7. City quality assurance and stress tests

Before certifying a city, trace hypothetical player behavior using actual prepared material. For each test, record the source locations, available options, plausible independent NPC responses, and any unresolved gaps. A checked box requires evidence; it is not an assertion that play occurred.

- [ ] **T01 — Arrival without a quest:** The player arrives without accepting a quest. They can encounter a lived city, understand where they are, and discover natural opportunities.
- [ ] **T02 — Ignore the main storyline:** The player ignores the grand adventure entirely. Independent adventures and ordinary life remain meaningful, while the major conflict develops on its own terms.
- [ ] **T03 — Unexpected exploration:** The player selects an unexpected atlas location. Its purpose, occupants, access, and relevant opportunities support an actionable scene.
- [ ] **T04 — Unexpected alliance:** The player allies with an unexpected faction. The faction has independent motives, boundaries, resources, and credible reactions to the relationship.
- [ ] **T05 — Powerful opposition:** The player antagonizes a powerful institution. Reactions follow actual knowledge, authority, capabilities, and circumstances, not automatic punishment or protection.
- [ ] **T06 — Personal life:** The player pursues friendships, romance, or personal interests. There are genuine reciprocal relationships and experiences beyond quest transactions.
- [ ] **T07 — Unanticipated strategy:** The player devises a solution the adventure writer did not anticipate. The environment, fixed truths, and mechanics allow fair adjudication without forcing the planned outcome.
- [ ] **T08 — Failure or missing clue:** The player fails a critical encounter or loses an important clue. Credible consequences and alternative paths exist, where appropriate; defeat or withdrawal may be a valid ending.
- [ ] **T09 — Absence:** The player leaves the city for several months. Independent schemes have credible prerequisites and elapsed-time progression; information reaches the player only through plausible channels.
- [ ] **T10 — After the finale:** The player completes the grand adventure and remains in the city. Closure is respected and there are still independent activities, people, and opportunities.
- [ ] **T11 — Ordinary-route agency:** The player follows the obvious competent route and still makes meaningful decisions and confronts substantive obstacles rather than simply approving NPC instructions.
- [ ] **T12 — Canon and mechanics:** All required geography, mechanics, rewards, NPC knowledge, history, and established lore are consistent with owning records and the selected ruleset.

### Automatic grounds for failure

Mark the affected preparation HOLD, regardless of its numerical score, when any of the following applies:

- Railroaded progression or an ending that depends on overriding player agency.
- NPC omniscience, fabricated capabilities, or a world that exists only to respond to the player.
- Unsupported rewards, invented wealth, or nonexistent authority to transfer assets.
- Contradictory lore, geography, history, or previously accepted events.
- Unverified material mechanics, arbitrary encounters, or retroactive adjustment of fixed threats.
- Inaccessible essential information with no robust alternative, or a plot that requires a specific failed roll or mandatory player decision to advance.
- Adventures that reduce the player to approving someone else's fully prescribed solution.
- Conflation of prepared outcomes, hypothetical tests, or real-world maintenance with actual game events.

Fix the relevant unplayed preparation and repeat affected tests. Do not retcon accepted play, invent new obstacles to undo a successful strategy, or force the player to replay an adventure to improve its score.

---

## 8. Integration with existing campaign systems

This rubric extends QDF-1 and the integrated campaign architecture. It does not create a second rules authority, duplicate state owner, competing scheduler, or alternate gameplay writer.

```mermaid
flowchart TD
    A[Grand City Adventure Rubric] --> B[World development: history, culture, geography]
    A --> C[Quest development: grand and independent adventures]
    A --> D[NPC development: relationships, ambitions, schemes]
    A --> E[Atlas development: districts and locations]
    B --> F[Evaluation and readiness gates]
    C --> F
    D --> F
    E --> F
    F --> G[Live DM: natural discovery and meaningful play]
    G --> H[Actual gameplay evidence and persistent consequences]
    H --> F
```

The existing Universal Work Executor and specialist development processes should use the rubric to evaluate cities, identify their weakest dimensions, develop missing content, validate preparation, and prioritize neglected areas. Use the existing development lanes, not a new scheduled job just for this rubric.

The atlas is the player's window into the developed setting, while DM-only preparation, NPC records, quest records, and other domain owners retain the deeper content.

### Development workflow

1. **Establish the baseline.** Read the city's existing lore, atlas districts and locations, faction/NPC records, eligible private preparation, and relevant actual play evidence. Distinguish fixed canon from proposals and secrets.
2. **Evaluate.** Complete the twelve-dimension scoring sheet, cite owning records, and identify failed gates and missing evidence. Avoid rewarding prose volume or counts alone.
3. **Prioritize.** Fix continuity and agency blockers first. Then develop the lowest-scoring, highest-impact areas, prioritizing the current or likely next city and rotating through neglected cities. Respect existing conflicts rather than replacing them indiscriminately.
4. **Develop through owners.** Create or revise original grand adventures, independent situations, keyed places, NPC profiles, institutional relationships, and credible schemes using established world and economic standards. Link compatible systems through shared IDs rather than copying records.
5. **Verify.** Check applicable QDF-1 gates, source support, scenario progression, ordinary-route agency, reward funding, mechanics, and the city stress tests. Only award readiness for the actual scope verified.
6. **Publish and route.** Use the repository's applicable guarded change and verification procedure. Keep player-facing atlas data separate from DM-only material; make eligible content discoverable through natural in-world sources. Do not automatically merge an unapproved proposal or change live state through editorial work.
7. **Deliver naturally.** At live scene transitions, retrieve only the relevant verified packet. Let independent NPCs, player exploration, rumors, relationships, and actual events create opportunities. Never force acceptance or play an event merely because it is on the preparation list.
8. **Learn from play.** Compare actual gameplay evidence with the intended experience. Correct weaknesses in still-unplayed preparation or live delivery, update the evaluation with evidence, and preserve real outcomes.

### Ownership and operational safeguards

| Existing system                       | Responsibility under this rubric                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| World / politics                      | Established geography, history, institutions, political facts, and cultures.                                         |
| Atlas                                 | Player-known districts, locations, meaningful descriptions, and approved map layers. Do not expose DM secrets.       |
| Quest design (QDF-1) and private prep | Original adventure situations, progression networks, fixed truths, hooks, alternatives, keyed encounters, readiness. |
| NPC and simulation records            | Recurring identities, relationships, independent schemes, knowledge, and actual events.                              |
| Economy and magic markets             | Actual affordability, ownership, trade, property, and verified items.                                                |
| Live DM and selected ruleset          | Actual scenes, fair adjudication, genuine dice, player authority, and independent NPC actions.                       |
| Persistence and maintenance           | Actual accepted evidence, guarded changes, event identity, source verification, and recovery.                        |

Maintain the distinction between shared setting definitions, campaign-instance state, private truths, conditional opportunities, actual events, and player knowledge. Real-world development work may prepare possibilities; it cannot advance game time or decide actions for V. No rubric score or scheduled job authorizes a change to an accepted outcome.

### Existing campaign standards

- [Authoritative campaign repository](https://github.com/coolcop17409-wq/new-dnd-world-campaign)
- [Quest, Plot, Story and Encounter Design — QDF-1](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/campaign/continuity/rules-quest-design.md)
- [Integrated Campaign Architecture](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/campaign/continuity/system-architecture.md)
- [Live DM fast path](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/runtime/LIVE_DM_FAST_PATH.md)
- [Repository operating instructions](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/AGENTS.md)

---

## 9. The ultimate standard

When entering any major city, the player should feel that they have entered an entirely new D&D campaign.

They should be able to build a life there, establish relationships, participate in its politics, acquire property, explore its secrets, encounter formidable enemies, pursue personal ambitions, and experience a grand story that could fundamentally change the city's future.

And after completing that grand story, there should still be reasons to remain.

**A city is not finished when its map is finished. It is finished when it can sustain a campaign of its own.**

---

## Document status

Adopted for city adventure preparation. The [DM city register](../../prep/dm-only/city-adventures/README.md) links the city worksheets and scope of each assessment. Assessments document prepared material. Actual play and adjudication remain in the live campaign owners.
