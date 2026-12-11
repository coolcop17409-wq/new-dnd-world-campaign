# Geographic retrieval hierarchy

`hierarchy-v1.json` joins existing atlas identities and exact city-map identities through sourced containment. It contains continents, states, city-states, territorial branches, cities, districts and sites. It contains no travel distances, route permissions, player discoveries or campaign outcomes.

Country retrieval can now discover relevant city content: `world.state.ilvaran` contains `atlas.ilarath.41384903` (Ilarath). Retrieval produces candidates. The DM must still check actual routes, travel time, party direction, available knowledge, source eligibility and independent NPC motives before presenting an opportunity.

Important boundaries:

- Talassar and the Charter Coast have separate Arden and Namarra territorial branches. Searching Arden must not pull the cities on their other continent merely because the state has holdings in both.
- City-state nodes include supporting territory. Frostbound's outlying mountain locator does not place Iskora's prison inside the urban settlement or establish its route or distance.
- Vhalzareth and neighboring communities sit in a Namarra Underdark region. This is geographic context, not surface sovereignty or a usable tunnel between every nearby place.
- Eighteen location or grouping relationships remain explicitly held: eleven regional/associated city-map entries, four unreviewed atlas region labels and three places whose location is open. They remain unparented in `holds`; the map carrying an entry does not prove that the place lies inside that city.
- All 150 adopted minor entities retain their previously published `geo.polity.*` IDs. Their continent or outer-coast grouping follows the explicit headings in `world/politics/minor-polities.md`; proximity, allegiance and named hosts are not silently converted into containing territory. Mobile entries describe operating regions, not fixed borders.
- All 1,522 IDs in the previously published geographic CLI resolve to identities or aliases in the canonical hierarchy. Merging repeated district/location identities reduces duplication without dropping lookup routes. Additional atlas-only locators remain available for current-world navigation but are marked `baseline_selection: held` until independent reuse is reviewed.
- Existing world atlas IDs are preserved where an exact `world_name` identifies the same place. Other local IDs are namespaced as `city.<city-id>.district.<local-id>` or `city.<city-id>.site.<local-id>`. A district repeated as an atlas location resolves through aliases to one identity. Local display names are qualified by city to avoid treating common names as globally unique.

Each node pins its defining source. Additional identity, city-map and edge sources preserve the reason for each mapping. Current mutable status and atlas descriptions are deliberately omitted. The table is a curated retrieval aid, not a new canon owner or an independent campaign's starting state.

Validate the hierarchy and linked v2 baseline with `python3 -m automation.validate_shared_world`. The validator rejects stale source pins, missing anchors, unknown parents, cycles, ambiguous normalized names/aliases, unexplained unparented sites and accidental played-state fields. The existing immutable v1 world baseline remains available.
