# Player-facing atlas descriptions

The atlas gives a traveler enough information to choose a destination, recognize who uses it, and understand its place in the world. Start with what the place is and what it does. Follow with specific people, work, terrain, customs, public history or practical choices. A workaday courtyard can earn full marks on the same terms as a royal palace.

## Sources and review

1. Read the current city or regional record, its neighbors, the map and the applicable political or played sources. Keep map provenance in metadata. Preserve identities, aliases, boundaries, pins, played dates and uncertainty about access, placement and discovery.
2. Score the original entry on each criterion. Record the source and what the reader needs. Where a necessary detail lacks support, present new worldbuilding separately for approval. An open question can itself inform travel or a decision.
3. Rewrite the entry at its own scale. Connect districts to local trades and institutions, ports to their hinterlands, routes to observed conditions and landmarks to their public significance. Preserve what a resident or the player could know.
4. Read neighboring entries together, then pass the finished entry to an independent reviewer. Every row must pass the ten tests below. Correct any failed test and review the changed wording again.
5. For a new or materially revised entry, store its original and independent final marks, source reference, failed-test list and SHA-256 of the exact UTF-8 prose under `reviews/`. Use zeros for a new entry with no previous prose. Run `python automation/check_atlas_descriptions.py` before publication. The check detects missing coverage, changed wording and inadmissible scores. The reviewer judges the writing and the supporting evidence.

### Eight editorial marks

| Criterion | Weight |
| --- | ---: |
| Purpose and function | 15 |
| Distinctive identity | 15 |
| Daily life and atmosphere | 15 |
| World integration | 15 |
| Player usefulness | 15 |
| Social and political depth | 10 |
| Writing quality | 10 |
| Canon and geographic accuracy | 5 |

Score each from 0 (absent) through 1 (inadequate), 2 (generic), 3 (competent), 4 (compelling) and 5 (exceptional for this kind of place). The total is the sum of each mark multiplied by its weight and divided by five. Publish at 85 or higher, with each substantive mark at least 3 and full marks for accuracy. Aim for 95 or higher for major capitals, iconic landmarks and important historical sites. A failed test always triggers revision.

### Ten editorial tests

| Test | Reviewer’s question |
| --- | --- |
| Name swap | Would the wording lose accuracy if another place’s name were substituted? |
| Removal | What worthwhile knowledge would disappear with this entry? |
| Living world | Who uses the place, or what happens here, independently of V? |
| Player choice | What decision, observation or interpretation does this inform? |
| Neighbors | Do its relationships hold alongside nearby entries? |
| Map | Do the directions, scale, placement certainty and access match the map? |
| Repetition | Does this contribute something beyond its parent and its neighbors? |
| Readability | Can a reader identify its purpose and follow it on the first reading? |
| Spoilers | Is every detail suitable for the player at the recorded state of discovery? |
| Canon | Can each factual claim be traced to evidence or approved worldbuilding? |

A continent typically needs 180–300 words, a major state 200–350, a minor polity 80–180, a capital 180–300, a regional city 120–220, a town 60–130, a district 75–150, an ordinary point 40–90, a major landmark 100–200, a natural feature 50–120, and a route 60–150. Use the space the evidence warrants. Describe the trade at a market, the worship at a temple, the conditions on a road, or what the public knows about a prison. Each has a different reason to matter.

City prose lives in the [city overlays](../city-maps/). Regional register entries and journey introductions use [world.json](world.json). Political and geographic profiles use [polities.json](polities.json). Keys retain the atlas’s exact public names and journey IDs. The [review records](reviews/) cover the distinct descriptions at each map scale. A location can appear at more than one scale.
