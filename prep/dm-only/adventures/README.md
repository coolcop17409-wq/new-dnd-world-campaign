# Adventure library — scope and navigation

**DM only.** Navigation inventory checked against main `cd428c9fbf7449040438d2be9ec04bd10b4398b9` (2026-12-10). This is not an owner of facts, readiness, offers, delivery, outcomes or a second quest registry. Follow current linked owners if they change.

This is the single browsing entry point for private adventure preparation. The current active campaign, owning prep, NPC records, political canon, quest progress, delivery/watchdog tables and live engine are unchanged. Do not use this index to infer where the party is or load every file in a live scene.

## Reusable starting adventures

[Shared adventure library](../../../content/adventure-templates/README.md) is the separate initial-creation edition for city, regional and companion stories, with versioned template selections and explicit held routes. Current-instance owners below remain authoritative for actual play. No selection transfers previous player history or starts an adventure.

## Continental and global shared draft preparation

[Continental development library](continental-development.md) routes the twelve shared initial-creation definitions, maps, historical mixed revisions, city interfaces and Valenthia compatibility overlay from the reconciled shared-only publication and the exact historical draft PR #80. This is the preferred editorial browse route, not live activation. The 100-point sixth-pass scores apply to older mixed preparation; the clean shared definitions need their own review. Existing city and regional prep remains in its current owners.

## Find the right story

| Narrative scope | Navigation |
|---|---|
| Global / cross-continental | [Campaign spines and development briefs](campaign-arcs.md) — Great Wyrms, divine change and other large-scale directions, separated from actual registered stories |
| Continental / multi-state | [Orath, Arden and Namarra campaign tracks](campaign-arcs.md) — existing source routes and explicit development boundaries |
| Regional / national | [Regional and national owners](regional.md) — existing registered regional stories and 28 Orath coverage units |
| City grand adventures | [Orath](cities/orath.md) (9) · [Arden](cities/arden.md) (11) · [Namarra](cities/namarra.md) (13) · [Broken Isles](cities/broken-isles.md) (1) |
| Independent local adventures / expeditions | Same geographic city portfolios and regional owner links; preserve their own cause, invitation, outcome, exit and optional nature |
| Ordinary local life | City principal and city-life/support owners; a social activity is not automatically a quest or a substantial adventure |
| Personal / companion | [Valenthia and companion spines](campaign-arcs.md) — autonomous personal stories across geography |

## Checked inventory

At the source snapshot: 34 principal city documents and 76 separately stored city supplements, plus 34 individual review records; 61 city delivery IDs and 16 other registered arc IDs (77 total). The city geographic indexes route every city content file and every registered city ID exactly once. They do not individually enumerate every unregistered scene or side adventure within a long owner. The original [city register](../city-adventures/README.md) remains useful for principal story premises. Current scores and hold states stay in the [master review register](../city-adventures/reviews/README.md) and individual reviews. See the adopted [city rubric](../../../campaign/continuity/city-adventure-rubric.md) and [quest design rules](../../../campaign/continuity/rules-quest-design.md); do not silently promote an editorial floor to certification.

## Ownership and organization

- Narrative scope is a navigation dimension, not the live delivery scale. Existing `major`, `regional`, and `local` codes are unchanged. Use [arcs.csv](../quest-delivery/arcs.csv) for stable IDs and owners, [hooks.csv](../quest-delivery/hooks.csv) for causal introductions, [connections.csv](../quest-delivery/connections.csv) for typed relationships and [quests.md](../../../campaign/continuity/quests.md) for actual progress. Do not add a second delivery register.
- City principal owners remain `city-adventures/<city>.md`. Put **new** dedicated city supplements under `city-adventures/<city>/` using descriptive names (e.g. independent-adventures, city-life, a distinct arc ID, or execution). Keep existing flat/support/field-guide paths and their source links intact; route them from the city portfolio. Reviews remain in `city-adventures/reviews/`. No mass renames: stable references are used by live runtime, CSVs, historical evidence and automation.
- Existing regional and personal owners stay at their current paths. New genuinely distinct continental/global works follow the shared-first, versioned layout in [campaign spines](campaign-arcs.md); keep source truth, local closures, delivery, schemes, maps and funding in their established owners. Geographic adjacency or shared cast alone is not causal evidence.
- When adding a city supplement or new registered storyline, update only its geographic navigation and the existing applicable owner/registry in one guarded batch. When revising a source, use current evidence, preserve accepted facts and exact stable IDs, keep old review results historical and reassess actual changes. For a physical move later, first inventory and migrate every source reference, script/manifest, historic pin and live consumer; use a verified compatibility route where necessary.

## Live use and development

At a real scene transition, start from the actual region and pending decision. Open the reachable local owner and actual applicable section, not every story at that scale. Use [live fast path](../../../runtime/LIVE_DM_FAST_PATH.md), [delivery rules](../quest-delivery/README.md), [world-development catalogue](../world-development/README.md) and [NPC routes](../npcs/README.md) for independent action, actual eligibility and evidence. Do not introduce distant threats simply because they are in the library. Use current rules, actor knowledge, travel and G1/G2/G3 before relevant offers or encounters. Prepared material is never accepted play; review score is never a tactical or funding pass.

Editorial priority: complete and independently review larger campaign networks and regional breadth where missing; strengthen city portfolios toward 90 while respecting the existing capital/other certification thresholds. Keep existing independent and everyday activities alive. No extra scheduler, gameplay clock, resource change, accepted action or synthetic history is introduced by this reorganization.
