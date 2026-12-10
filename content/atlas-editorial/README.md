# Player-facing atlas descriptions

**Editorial standard v2 · December 10, 2026.** The owner rejected the previous edition's prose despite its high recorded scores. Those scores are historical assessments, not evidence that the writing is useful. This revision requires a separate reading of every changed entry, grounded in its exact words and sources.

The atlas should help a player picture a place and decide what it offers, what it means, or how to approach it. A description succeeds when the reader can explain what is actually there after one reading. A courtyard may be a place to wait, a workshop may repair one particular kind of equipment, and a ruined road may establish a useful route. None needs an invented mystery or a forced adventure hook.

## Write at the right scale

| Entry | What the player should learn |
| --- | --- |
| City | The physical setting, its inhabitants, the work and institutions shaping daily life, and the experiences that distinguish a visit. |
| District or zone | What occupies this part of the city, who uses it, its recognizable character, and how it relates to nearby places. |
| Point or building | What stands here, its actual use or known history, and the relevant service, contact, sight, approach or limitation. |
| State or community | Who lives and governs here, how the landscape supports them, a concrete custom or conflict, and what that means for a traveler. |
| Route or natural feature | The ground or water involved, useful landmarks and connections, travel mode, and established conditions or uncertainty. |

Lead with a literal identity or function. Add specific physical detail, activity or custom where the source supports it. State the practical consequence directly when it matters. A useful sentence might explain where to find a pilot, which stair reaches an archive, or why an abandoned tower remains unsafe. Avoid explaining that a baker makes food or that a bridge connects its banks.

Do not pad a short source to reach a word count. Ordinary points often need one to three sentences; districts one focused paragraph; cities and states a few connected paragraphs. Retain a necessary safety condition, history or route detail even when it takes more space. Keep cartographic provenance and editorial workflow out of the description unless uncertainty affects the player's decision.

## Sources and review

1. Read the current city or regional record, its neighbors, the map and the applicable political or played sources. Keep map provenance in metadata. Preserve identities, aliases, boundaries, pins, played dates and uncertainty about access, placement and discovery.
2. Identify the actual problem in the original: missing purpose, unclear cause, generic detail, repetition, unsupported claim, excessive qualification or abstract commentary. Record the source and what the reader needs. Where a necessary detail lacks support, use the established uncertainty or develop it through the proper world owner; do not improvise a fact merely to fill the paragraph.
3. Rewrite the entry at its own scale. Connect districts to local trades and institutions, ports to their hinterlands, routes to observed conditions and landmarks to their public significance. Preserve what a resident or the player could know.
4. Read neighboring entries together, then pass every finished entry to a reviewer who did not write it. The reviewer reads the original and replacement in full, checks material canon, and applies the tests below. Correct failures and review the corrected wording. A keyword scan, shorter word count or a hash match cannot replace that reading.
5. Store the independent verdict, reviewer, source references, concrete evidence from the prose, original-text hash and final UTF-8 prose hash under `reviews/`. Use `status: pass` only after the reading and corrections. Keep unresolved failures explicit. Run `python automation/check_atlas_descriptions.py` before publication to verify exact coverage, complete evidence and unchanged reviewed wording. This is a structural check of review records, not an automatic judge of prose.

### Mandatory clarity gates

- **Literal meaning:** The opening identifies a place, community, route or feature. Every sentence has an understandable subject and claim.
- **Useful specificity:** The entry adds a supported detail beyond the name and generic type. That detail informs a visit, an interpretation of the place, or a decision.
- **Coherent world:** Activities, geography, culture and any magic fit together. The wording does not invent a capability, access right, institution, schedule or consequence.
- **Economy of prose:** Remove repeated lessons, obvious explanations and conclusions such as “the distinction matters” when the preceding fact already makes the point. Keep cultural and fantastic detail that gives the place its identity.
- **Knowledge and history:** Preserve material dates, uncertainty, actual access limits and meaningful accepted events. Past hospitality or one completed voyage does not become a public service. DM-only preparation remains out of all public atlas content.

All five gates must pass. A numerical score cannot compensate for a failed gate.

### Eight diagnostic criteria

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

These weights remain available for comparing development priorities. If scoring is used, mark each from 0 to 5 and show the evidence for the judgment; 85 is the earlier publication target and 95 the aspiration for major entries. This edition does not award replacement numerical scores. Publication depends on the mandatory gates and an independent, text-specific review. A plain, useful short description can pass without being embellished to earn points in every category.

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

Read the entry aloud or paraphrase it without its wording. If a reader cannot say what the place is, why its detail matters, or what a pronoun refers to, revise it. Read a group of neighboring descriptions together to catch repeated endings and distinctions already explained elsewhere. Preserve wonder through concrete established things—griffons, inhabited cavern ledges, a captive Great Wyrm, a concealed forest path—rather than vague claims that a location embodies memory, power or possibility.

City prose lives in the [city overlays](../city-maps/). Regional register entries and journey introductions use [world.json](world.json). Political and geographic profiles use [polities.json](polities.json). Keys retain the atlas’s exact public names and journey IDs. The [review records](reviews/) cover the distinct descriptions at each map scale. A location can appear at more than one scale.
