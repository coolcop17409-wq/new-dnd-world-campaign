# DM only · private actor records

The repository is public. These records govern in-game revelation. Do not narrate their contents until the viewpoint character has a supported way to learn them. A private *actual* action can affect people who were elsewhere without giving them knowledge of its cause.

Use the same stable IDs and CSV schemas as `data/npcs/`. The private registry identifies people whose identity or significance would itself give away a discovery. For someone with a disclosed profile, use the identical ID for a private supplement. Read only rows for actors relevant to the current interaction or eligible elapsed-time check.

## Finding someone V has never met

Use `registry.csv` for undisclosed actors, `contact.csv` for V’s personal encounter history across **both** registries, and `schemes.csv` for their eligible plans. Filter by the relevant region, office, private source or actor ID. Consult the local roster when the party changes region and the relevant scheme when elapsed time, an actual report or a change in resources makes a move feasible. A person elsewhere can achieve a local objective without being placed in V’s path.

| Starting point | People to look up privately |
| --- | --- |
| Caereth, western Orath and international diplomacy | The existing local court, the western commissioner, the Surgeon and the separate senior peers. For a report traveling to the Veyran government, use Vask, Veyt or Korr according to the office it actually reaches. |
| Orsaven and the Ossent frontier | The Warden and dealer, Voski at the relief landing inquiry, Creel at the arsenal, Rou after the silk-market arrests, Marrat on the bell project, and the Wychstone claimant. |
| Companion interests | The Concord factor, convenor and two witnesses, Vey at the Orsaven reading, Flintmeasure and Vath at Harrowdelve, and Tor at the upper byre. |
| Other regional routes | The eastern Veyran touring company and patron, the northern founder and rival claimant, and Stormhold’s junior custodian and concession negotiator. Use the specific regional packet and its actual entry conditions. |
| Distant state business | The Dominion emperor and Gruumsh have distinct decisions. Lolth has her own houses and channels in Vhalzareth. A reference to a distant power supplies no personal intelligence or invitation. |

In `contact.csv`, **met** requires an accepted personal encounter. **indirect_only** means there is evidence of a title, name, letter, report or office reaching V and no established personal encounter. **unmet** means the person is explicitly unintroduced or the reviewed campaign sources establish no personal encounter. It makes no claim about ordinary cultural knowledge or pre-awakening memories. Use **uncertain** if the record cannot distinguish a meeting from another interaction. A companion meeting an NPC and an official receiving a letter do not establish that V personally met its ultimate subject.

After an actual introduction, update the contact row with its original evidence. When a name or role becomes player-known, reuse the same ID for its disclosed registry entry and profile, and keep unrevealed aims, schemes and incident details here. For a title learned before a meeting, disclose only the title and what the source actually conveyed. An alias, public office, disguised encounter or later revelation of allegiance never creates a second person. The field outline owns site layout, opposition and fixed premises. An unplayed setup is neither a new event nor a running clock.

| Actor | Narrow source for unrevealed material |
| --- | --- |
| Caul | `caul.md` and the opening disposition in `prep/dm-only/ashen-regency-field-operations-dm-only.md` |
| Ophira | Her actual brief, individual complicity and limited contacts in `prep/dm-only/long-arc-two-antagonists-dm-only.md`. The public meeting and note revealed only their actual contents. |
| Western command and Deathless peers | Individual profiles here for intent, knowledge and endings. `prep/dm-only/veyr-western-program-field-operations-dm-only.md` and the long-arc field owners retain exact deployments and losses. |
| Mara, Huw and Halewood | Opening disposition, report gates and independent testimony in `prep/dm-only/dm-helm-teleportation.md`. Huw’s D401 findings have an actual private event. Mara’s own question about how a particular stretch of land stayed joined in the Convergence belongs to the separate archive investigation in `prep/dm-only/dm-covenant-aftercare.md`. Wayfarer measurements cannot settle that investigation on their own. |
| Liora and Tobin | This index, “Family life in Orsaven” below, for prospective ordinary interests. |
| Hessa, Voss, Tamsin and Meret | Local results and delivery gates in the private event index. The single seat-restoration scheme follows Hessa’s crew. |
| Cirren, Tobin and Sabine | `prep/dm-only/dm-cirren-family-mentor.md`, first meeting complete and separate professional case. |
| Fenar and Hedra | `prep/dm-only/dm-standing-story-directions.md`, “The people who answer”. The West Common hunt has concluded. An unsent family letter and unvisited refuge have separate triggers. |
| Elara and Severin | `prep/dm-only/dm-elara-estate.md` and `prep/dm-only/dm-nightglass-route.md`. Later marriage, ratification and correspondence govern over earlier offers. |

For a significant antagonist, record the basis of opposition, their independent victory, feasible concession or truce, non-negotiable demands, preferred strategy and finite resources. Track exactly which accomplishments or vulnerabilities of V they have learned and how. Record losses, adaptation, credible mistakes, encounters and enduring consequences. Give an enemy a real path to win offscreen if the prerequisites hold, and a fair route to permanent defeat. Two antagonists can compete for resources or pursue irreconcilable ends without knowing each other’s secrets. A negotiated truce, defeated cell or released captive remains effective to the extent actually achieved.

For a new secret or scheme, identify the owner, private belief or fact, last actual milestone, possible next attempts, earliest eligible game time, information route, resource costs, competing priorities, discovery or interruption opportunities, and outcomes on a setback. Keep per-actor actual knowledge and mistaken beliefs explicit. Record a corrective disclosure only when the information travels. Mark illustrative scenarios and design alternatives as unplayed. Never insert them into historical events.


## Family life in Orsaven

These are choices to play when locally feasible. Neither has been resolved or disclosed. Liora would like to keep family recipes in the handwriting of the people who taught them. She can start with her own recollection or invite a willing relative to contribute one page, without giving out a family address. Tobin would like to try making a glazed cup he could actually use. He can ask a local potter about a lesson or save his time and money for something else. He has no established trade as a potter. Neither interest depends on Cirren writing, a payment by V or another family reunion.

## Organization and regional event development — OOC-D462-INTEGRATED-CAMPAIGN-SYSTEMS-20261208-001

The recurring NPC owners also drive the faction system; an institution is not an omniscient additional NPC or independent duplicate roll. Tie each group objective to the actual decision-makers, finite resources, authority, rivals, information and active scheme IDs. The quest lane can prepare interactions between those schemes and credible outcomes with explicit prerequisites; unresolved troop strengths, money and dates stay unknown. For Veyr, see the source-linked organization pressure network in dm-orath-regional-arcs.md; separate theaters remain separate. Actual elapsed-time checks select global public/private actor schemes and any newly evidenced signals in causal order. A group-level consequence is recorded under the original event ID and appropriate existing owner, not a second event merely because a new system consumes it. A faction may prosper or fail without V. An announcement, conflict, market shift or gathering becomes observable only through a real local event or delivery channel. No scheduled editorial pass advances schemes, no arbitrary global event rate or calendar, no duplicated registry.

## Choosing and recognizing names

The [city cast](city-cast.csv) covers named people created for the city adventures, including those who appear in an optional scene. The [established-name guide](table-names.md) gives familiar spoken forms for contacts with easily confused names. Match the role and place before treating two mentions as the same person.

When introducing a new named character, check the proposed full and spoken names against the city cast, both NPC registries, the contact register and the relevant settlement or quest. Say the candidates aloud. Look for the same stressed syllable, a one-letter substitution and a short name buried inside another name in the same scene. Where they compete, change the unintroduced character. A shared family name should have a documented reason. Give incidental people a single, readable name when that is enough. Update the city cast, its owning scene and any delivery or faction records together.

### Matching a name to a person and a place

Start with the individual’s family, upbringing, migration, association and chosen form of address wherever the adventure establishes them. Then check the city map and the political record for people the character would actually know. The city cast’s *name context* column records particular ties that are easy to lose in play. A blank leaves the adventure’s role and location as the available evidence. Common is widespread in ports and markets. People also use the languages of their households. These examples leave room for different families in the same city to sound different.

| Locality | How to use the cast |
|---|---|
| Orsaven and Caereth | Families on either side of the succession frontier share older traditions. Agatha Loddon at the quays and Cecily Firth at the hospice can sound at home on either bank of that cultural divide. |
| Veyrhold, Caer Veylan and Dunwall | Rudek Vorst teaches in Veyr’s service institutions, where Primordial is the official language. Caer Veylan’s performers meet travelers from Crownsunder. Imogen Sayer’s family works a ferry in occupied Dunwall. Keep her name when the official taking her testimony changes. |
| Sarazir, Hearthmeet and Southwatch | The Serevan links lower Zafira with independent Oathmark’s upland tributaries. Rehema Holbeck belongs in the headwater shelter story. At the coast the Returning Banks tradition reaches sailors such as Cosmas Vico of Lastlight. |
| Dunrath and Allhaven | Drusk’s valley delegates recognize residence and obligations. The road downstream brings people of several communities to Allhaven. Magda Dumont’s displacement matters even though her former home is unnamed. |
| Talaris, Merovar, Veyport, Selwick and Dawnrest | Talassar and the Charter Coast share maritime history across two continents, while Lastlight grew around a refuge. Lusca Nacre is a Namarra rigger at an Arden dockyard. Keep an envoy’s or sailor’s own name when the crew changes port. |
| Ilarath, Thalanor and Vhalzareth | The three states share an older Elvish language with regional varieties. Ilarath distinguishes personal adulthood and formal standing. Thalanor’s village and seasonal households have rights of their own. Vhalzareth’s ledges include free and enslaved families of several ancestries. Reserve its noble-house names for documented ties. |
| Harrowdelve, Embercrown and Kithring | Shield-dwarf Kheldorn and gold-dwarf Aundar share Dwarvish and generations of trade. People from both founded Talveren. Torhild Ninefathom fits a chasm city that honors survey and rescue work. Frida Koppel’s displacement matters more than the name of any founding hold. |
| Ashcrown, Stormhold, Blackweir, Frostbound, Thornveil and Vathrune | Draconic connects the cities. Keep personal names distinct from the much smaller set of ruling or custodial houses. Arkhos Kedroth has a documented connection to Rhazek. Ahmika Sagal is a visitor in Vathrune, where the resident council and the Compact have different authority. |
| Gorvath | Orc serves the Dominion’s army and administration. The baker, quartermaster, barge crew and subject households have different ties to those institutions. A public-facing name establishes neither ancestry nor enlistment. |
| Hearthwick, Sevenarches, Bellhaven and Waymeet | The Honeymeads and Crooked Bridges preserve older halfling communities. The Bellwether Coast and Unbarred March arose later. A household name such as Prudence Nettleshaw’s, a river nickname such as Old Cormorant, and an ordinary harbor name such as August Cope can all travel across Accord borders. |
| Prismhollow and Stillglade | The Glass Warrens and Wandering Wood share gnomish ancestry and distinct ways of receiving a stranger. Tibbet Pendrell can introduce herself at a public demonstration. A guest at Stillglade can learn the potter Otkin’s name without learning the route to a private clearing. |

[Regional languages](../../../world/politics/languages-magic-trade.md) · [Human states](../../../world/politics/human-states.md) · [Elven states and the Underdark](../../../world/politics/elves-underdark.md) · [Dwarven states and the Accord](../../../world/politics/dwarves-accord.md) · [Dragonborn states and Vathrune](../../../world/politics/dragonborn-vathrune.md) · [Iron Dominion](../../../world/politics/iron-dominion.md)
