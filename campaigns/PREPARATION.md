# Isolated campaign preparation

Preparation is a reviewed starting configuration, never accepted play. The only executable adoption gate is `engine/adventure-packages.js`, used by both the preparation CLI and `engine/instances.js`. A structurally valid draft report is not an adoption receipt. The current real library is held; synthetic tests supply their own small reviewed packages in memory.

## Package manifest, version 2

Every catalogue template has one `*.dependencies.json` manifest. Its root `{path, blob}` must equal the catalogue source. Paths point to exact shared files under `content/`, `world/` or `rulesets/`; campaign histories cannot be operational dependencies.

| Field | Contract |
|---|---|
| `schema_version`, `template_id`, `version` | `2`, existing stable template ID, explicit editorial version |
| `status` | `draft_dependency_review` or `adoption_ready` |
| `root` | Exact catalogue root source pin |
| `shared_dependencies` | Source pins with role `support`, `world`, `rules`, `geography`, `actors` or `factions` |
| `package_dependencies` | `{template_id, path, blob}` pins to explicitly required package manifests; cycles and conflicting revisions are rejected |
| `initial_definition` | Exact JSON source pin required for adoption; optional while held |
| `reference_reviews` | Exact `{from, target, kind, basis}` rows for nonoperational provenance or externally reviewed sources; kind is `provenance` or `external_reference` |
| `unresolved_operational_links`, `review_required` | Explicit holds; both must be empty for adoption |
| `review` | Adoption requires `status: approved`, substantive `basis`, `complete_dependency_review: true` and `initial_definition_review: true` |

Ready-package review follows every operational Markdown/HTML reference in the root and direct support documents through that package's own declared closure. A separately selected package cannot accidentally satisfy a missing dependency. Section anchors must exist. Reference-style links, HTML destinations and autolinks are checked; unsupported complex inline syntax blocks readiness until rewritten explicitly. Semantic review must also account for necessary actors, mechanics, funding and dependencies mentioned in prose rather than hyperlinks. A hash proves which text was reviewed, not that a story is good.

Only explicitly classified historical provenance may point into old campaign owners. Do not relabel an operational dependency as provenance to pass validation. External mechanical references require actual source review; a URL does not select a rules edition or import a rule.

## Initial definition, version 1

The pinned JSON has `schema_version: 1`, its `template_id` and all seven arrays below, including explicit empty arrays. Unsupported fields such as accepted status or historical events are rejected.

| Array | Row fields |
|---|---|
| `actors` | `id`, `name`, `description`, `motive`, `means`; optional `world_actor_id` must equal the canonical shared actor ID and the row's `id` |
| `factions` | `id`, `name`, `description`, `objective` |
| `sites` | `id`, `name`, `geography_id`, `description` |
| `arcs` | `id`, `title`, `scale` (`local`/`major`), `description`, `geography_ids`, `actor_ids` |
| `hooks` | `id`, `arc_id`, `actor_id`, `geography_id`, `trigger`, `opening` |
| `schemes` | `id`, `actor_id`, `objective`, `means_and_dependencies`, `in_game_trigger`, `possible_consequences`, `wake_on` (explicit signal tokens) |
| `relationships` | `id`, `from_actor`, `to_actor`, `disposition`, `knowledge`, `basis` |

IDs are stable definitions within the chosen package set. Identical repeated definitions deduplicate; conflicting versions fail. Each package's actor, arc, hook, scheme and relationship references must resolve within its own initial definition or explicitly declared transitive package dependencies. An unrelated selected sibling cannot supply a missing identity dependency. Geography references must resolve in the approved baseline. Actors cannot reuse the protagonist ID. Canonical world actors cannot acquire aliases that create a second copy. Initial relationships describe the NPCs' reviewed starting dispositions; they do not create contact with the player.

## Explicit seed and approval

Keep the existing initializer seed fields for campaign ID, mode, approval basis, setting baseline, rules modules, clock, protagonist, character overrides, scene, position, supplies, initial NPC/faction selections, discoveries, opportunities and experience preferences. Selection rows contain only `id` and `basis`. The optional `baseline_path` must be a curated file under `world/baselines/`; otherwise the setting ID selects the matching filename. V1 and V2 baselines remain separate versions.

Add `preparation_request` with:

- `schema_version: 1` and exact `baseline: {path, blob}`.
- `era: {id, basis}`; review actual compatibility rather than inheriting another campaign's era.
- `geography_ids`: explicitly allowed stable IDs, and `starting_location_id`: one of those IDs with kind `city`, `district`, `site` or `place`. The scene location must match that site's ID or name. A continent, state or region cannot serve as an exact starting site. Legacy V1 rows lack kinds, so the verifier resolves their unchanged IDs through the exact pinned geography hierarchy; it never guesses from the name. Selection grants neither access nor discovery.
- `packages`: `{template_id, path, blob}` manifest pins, exactly matching `starting_adventures`. Recursive supporting package definitions are included once.
- `approval: {kind, scope, basis}`. Scope is `staged_preparation`; kind is `owner`, or `synthetic_fixture` only for fixture mode. The basis records the actual approval, not an invented permission.

The preparation CLI verifies packages and produces a new seed containing a `preparation` receipt. The receipt binds the complete original seed hash, exact source commit, baseline/era/geography, selected package versions, full source pins and initial definitions. Reusing it after changing the protagonist, rules, site, clock, package, approval or source bytes fails. The initializer recomputes the receipt before creating any output directory.

## Exported behavior and limits

Exports contain private reviewed preparation and disjoint instance owners. Arcs and hooks remain **unintroduced**. No source NPC is automatically present in the starting scene; only the explicitly initialized protagonist is tactical. Initial scheme cursors wait for their declared signals and contain no completed attempt, elapsed period or event. The player knowledge projection includes only explicitly supplied discoveries. Revision remains zero and there are no accepted turns.

The activation document is staged, with main writes disabled. These commands do not register a production campaign, change Valenthia, dispatch workers or publish anything. Supporting multi-actor starting parties, further mutable condition schemas and production owner/worker parity require separate implementation and verification; do not infer those capabilities from the package tests.

Validation: `python3 -m unittest automation.test_shared_adventure_packages -v`, `node engine/test-adventure-packages.mjs`, and the existing `node engine/test-portability.mjs` on a clean exact checkout. The new fixture exercises nonempty recursive dependency review, initial actors/relationships/sites/arcs/hooks/schemes, isolation, held/stale/unknown inputs and absence of invented play.
