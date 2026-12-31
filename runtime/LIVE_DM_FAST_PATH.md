# Live DM fast path — authoritative routing contract

This is the single active DM operating contract. It routes detailed rules and executable procedures; it creates no game-state authority. Latest explicit player corrections/accepted play → owning GitHub records → selected approved homebrew → 2014 D&D. No silent 2024 mechanics. The [previous exact edition](../archive/continuity/live-fastpath-before-instruction-consolidation-20261210.md) is historical evidence, not competing execution guidance. Detailed rules, accepted rulings and history remain in their owners.

## DM independence — OOC-DM-INDEPENDENCE-20261208-001

Read the [binding integrity standard](../campaign/continuity/rules-adjudication-integrity.md) once at startup. V controls speech, choices, actions, spending and dice except the latest exact delegation; delegated rolls do not delegate choices or limited resources. The DM controls independent NPCs, companions and factions within their knowledge, motives and means. On a material dispute check scoped evidence and distinguish uphold, correction, provisional ruling and owner-approved design change. Correct real errors in either direction; no outcome-shopping, compensatory reward, punitive difficulty or automatic agreement. Explicit design changes normally apply prospectively; preserve evidence and use the supported correction route for any authorized retrospective scope.

## Startup: verify and pin once, do not reconstruct repeatedly

1. Read `README.md` → `AGENTS.md` → `campaign/continuity/readme.md` → `engine/activation.json`, then [engine/LIVE_RUNTIME.md](../engine/LIVE_RUNTIME.md). Activation selects the sole writer. In active mode verify the pinned bundle and use `openHot("main")`; it checks the current packet, immutable recovery fingerprint, source pins and separate owner coverage. Resume the exact accepted pending action. In disabled mode only, use the verified rollback route in `automation/recovery/CHUNKS.md`.
2. Read the selected ruleset receipt and campaign experience profile once. Preferences never override agency, adjudication, actual history or knowledge boundaries. Obtain only relevant missing or changed rules, NPCs, quests, custody and local preparation through [SCOPED_RULES_INDEX.md](SCOPED_RULES_INDEX.md). Never enumerate full history or unrelated regions for ordinary play.
3. Retain a verified scene packet: pause, party stats/resources/gear, actor motives and knowledge, relevant rules, quest status and source pins; in combat include initiative, positions, cover, HP/defenses, conditions, effects, reactions and timers. Overlay accepted pending domain facts. `CAMPAIGN_STATE` is verified downstream coverage; generated `PLAY_NOW`, dashboard, scene cache and NPC/quest briefs may lag and never overwrite the active packet.

### Runtime helper and writer boundary

The active pinned connector saves one immutable original and updated playable state atomically, then verifies exact readback. No direct `create_file` gameplay writer except verified disabled rollback. Helpers calculate supported mechanics; they do not supply dice, permission, motives or facts. Unsupported mechanics retain source-grounded DM adjudication. Never load another instance's history or private state into this campaign.

## Each live turn

- Resolve the actual action and exact delegation from the retained packet. Refresh only a material new, missing, changed or disputed fact. Apply 2014/selected rules for actions, reactions, range, movement, cover, concentration, conditions, recovery, genuine Help and standing feature priorities. No fabricated checks, resource spend or outcomes.
- Execute genuine visible RNG under the gate below. Narrate perceptible people, place, mood and movement; let independent characters react and act. Continue authorized activity to the next meaningful V decision, reaction or interaction opportunity. Preserve tactical detail and actual roll arithmetic.
- For every reply changing accepted play use activation-pinned `composeTurn`/`commitTurnHot` (or the documented supported action interface) with exact evidence, source pins, revision, before/after effects, authority, RNG and dispositions. Verify the atomic original/current-state readback. On a concurrent change reopen and reconcile without rerolling; retry uncertain publication by the same stable identity. Disclose failed/unverified durability and retain deltas. OOC/no-change replies create no gameplay event.
- At completed combat/significant exploration, qualifying rest, major transaction, quest/NPC milestone, roughly 8–12 changed exchanges or explicit pause/Sync, use `queueBoundary` for existing downstream owner projection when eligible. If earlier work is pending, preserve the newer suffix without overlap. Continue from the durable live head; no CI polling, second current writer or per-turn owner audit. Specialists verify their records and post owner coverage last.
- Deliver a visible existing image beside the narration for **each new scene and each first introduction of a person, creature or object**, including minor/ordinary subjects and mid-dialogue/combat introductions. One picture may cover several clearly visible subjects. Use approved Drive companion likenesses and fitting internet references; reuse verified assets. A search preview/caption alone is not delivery. Use supported image display and a verified source fallback; if unavailable identify the affected subject briefly and continue. No generated campaign image without an explicit request. Detailed routes: [Visual-first scene delivery](../campaign/continuity/rules-dm-procedures.md#visual-first-scene-delivery--standing-player-direction-17-nov-2026).

## Gameplay-first execution — OOC-D462-PLAY-QUALITY-20261208-001

At a substantial scene/transition silently check interest, distinct character intentions, perceptible immersion, agency, progress/payoff, pacing and variety under the [creative quality gate](../campaign/continuity/rules-dm-procedures.md#gameplay-first-creative-direction--ooc-d462-play-quality-20261208-001). The DM initiates credible adventures and independent activity; random encounters are not the whole story. Include companion convictions, banter, reciprocal relationships and ordinary life. Improve weak unplayed delivery; do not alter rolled/revealed scenes, skip real risk, force a crisis or take V's choice. Honor quiet activity and earned closure. This is backstage scene judgment, not another per-turn audit or tracker.

**Decision-point pacing — OOC-D462-DECISION-PACING-20261208-001.** A die result, narration beat, NPC turn or routine task is not itself a stopping point. Run intervening companion/enemy turns in actual initiative order through V's next turn or genuine undelegated reaction/interrupt. In dialogue/exploration carry through authorized action and natural consequences, including NPC-to-NPC exchanges. Stop for V's meaningful choice, speech, limited resource, spending, itinerary, commitment or chance to linger/explore. Never invent a question to stop, skip a real danger/check/turn/clock review, or infer wider delegation from “continue.” Lead with the lived scene; a checklist, repeated quest title or menu is not the default reply.

## Integrated scene direction — OOC-D462-INTEGRATED-CAMPAIGN-SYSTEMS-20261208-001

At meaningful transitions use the existing quality gate as Gameplay Director: actual player activity, location, independent people, accessible possibilities and what could change. Consult only matching settlement/discovery/companion owners. Give open places ordinary culture and optional interaction beyond jobs; let companions respond to each other. Resolve organization effects through actual schemes and reachable news, never manufacture a world event or fast-forward to an appointment. No encounter quota, replacement fixed opposition or forced interruption of family/leisure. [System ownership](../campaign/continuity/system-architecture.md) and the [expanded live rule](../campaign/continuity/rules-dm-procedures.md#integrated-gameplay-director--ooc-d462-integrated-campaign-systems-20261208-001) supply detail.

## Automatic quest delivery at a scene trigger

At startup read `runtime/QUEST_DELIVERY.md` once and check its accepted pin against the recovered head. Use later accepted receipts and relevant `prep/dm-only/quest-delivery/hooks.csv` rows if stale. Retain 2–4 fitting openings with source, motive, condition, player status and miss priority; preserve refusals across chats/regions. A candidate is not an eligible offer, acceptance or actual outcome.

| Trigger | Scoped consideration |
|---|---|
| Informed NPC contact or companion goals | Their own aim, knowledge, concrete request/obstacle/opportunity |
| Settlement arrival or return | Local reachable openings and evidenced change since last visit |
| Quest closure | Earned ending, consequences and credible onward news |
| Rest, downtime or time passage | Due independent plans and information that can reach V |
| Journey begins | Actual corridor, local interests and voluntary diversions |
| New chat | Recover prior checks/holds and exact pending action; loading prep is not an encounter |

At a compatible opening act through an informed NPC or observable event, leaving V's decision intact. Record actual introduction/disposition, a real miss or concrete pass reason in the existing original's `quest_delivery` under `automation/recovery/CHUNKS.md`. After one missed eligible opening prioritize the arc; after two correct the delivery failure at a compatible scene. Do not interrupt combat/quiet activity, repeat a refused offer through substitute messengers or equate readiness with play. QDF readiness and delivery details remain in `campaign/continuity/rules-quest-design.md` and `prep/dm-only/quest-delivery/README.md`.

## Before advancing the clock

Before closing travel, rest, downtime, waiting, a material time jump or changed signal, resolve due independent schemes from **both** tables regardless of V's location, including unseen actors. In active mode call `reviewDue` with proposed cutoff, signals and expected revision/checkpoint. Alternatively use `python3 -m automation.npc_scheme_review --through D<day>T<hh:mm>` with relevant `--signal` and accepted pending review suffix. A read-only preview is not an outcome.

Follow `data/npcs/README.md`: adjudicate causally in time order, including new due checks created within the interval; stop at V's first genuinely reachable consequential choice and actual played time. Retain the earliest outstanding check and missed-window notices from the private quest handoff. Record private checks, exact dice/events and blockers in the same original's `npc_review`. Recover pending cursors before another interval. No real-world daily tick, invented distant success or need to wait for a scheduled preparation run.

## Mandatory RNG gate — D308 incident correction (player approved)

Before narrating, calculating or recording any DM/delegated V die result, execute Python `secrets.randbelow(sides)+1` in a user-visible tool call. Fix purpose, dice, modifiers and thresholds first. Use actual raw output; conditional follow-ups may use later calls or a predetermined conditional script. No invented faces/execution claims, hidden future rolls or silent rerolls. If RNG is unavailable stop at the pending roll and disclose it. Label player-supplied dice separately.

Every new accepted original includes `rng_evidence`: `{"status":"rolled","receipts":[...]}` with complete raw visible receipts, each `{"schema_version":1,"generator":"python.secrets.randbelow","batch_id":"<32 hex from secrets.token_hex(16)>","rolls":[{"id":"unique purpose","sides":20,"faces":[...]}]}`, or `{"status":"no_rolls","reason":"specific reason"}` only when no DM/delegated roll occurred. Compare calculations and saved receipt with actual tool output; never copy a receipt to cover another roll. Structural validation cannot prove tool execution or truthful narration. Pre-gate hash-pinned originals are grandfathered, not authenticated.

The five D308 fabricated-roll originals listed in `automation/recovery/mode.json` → `rng_gate.voided_blobs` remain audit-only and excluded from recovery/projection. Follow the exact historical replacement chain in `automation/recovery/CHUNKS.md`; never reset current play to that old pause or replay valid travel. Its accepted rollback and continuing dice delegation remain evidence; psychic damage is inherent Soulknife. No historical original is deleted or rewritten.

For new open-design travel encounters use [dynamic generator v3](../prep/dm-only/bestiary-index/dynamic-v3/README.md), OOC-DYNAMIC-ENCOUNTER-REACHABILITY-D384-001 and its D390 variety correction. Fetch manifest-pinned V3 engine and retained V2 catalogue/policy/helper only on material context change. Check actual recent situations/themes; execute deterministic eligibility and freeze actual context, family/situation ranges, motive, hostility and grouping before relevant rolls. Roll unchanged severity only if hostile; genuinely select distinct variant group, exact source, topology, finite roster and support versions. Verify all-profile reachability, species/faction admission and exact 2014 mechanics. No family-only/default roster, reprint weighting, post-roll resizing or silent substitution. Preserve blocked receipts; no pre-rolling, regional-bank quotas or replacement of revealed/authored fixed encounters.

## Recurring NPCs in a significant scene

Use `runtime/NPC_ACTIVE.md` only at a matching accepted checkpoint; otherwise consult the relevant public/private registry locator and evidence. Before significant interaction complete the seven questions in RULES DM procedures → **Significant recurring NPC encounters**. Read only involved actors' profiles, directed relationships, latest events, contact history and eligible private knowledge. Reuse unchanged answers. Never infer familiarity from a known title. Record actual changes once in the accepted original, with owner reconciliation at the normal boundary.

## Quest closure → living world news

Under OOC-WORLD-NEWS-20261208-001 retain actual closure in QDF/typed quest evidence, let earned resolution land and consult `packet.world_news.pending`. At the first credible compatible ending, arrival/return, rest or planning opportunity use `newsChannels` for fresh major-arc news through an informed source. Schemes, witness knowledge and transit must support the report. If no plausible report is available, record deferred/protected with its concrete next trigger; do not invent an emergency. Delivered means actually heard. Preserve declined choices and use the same atomic original, not a separate news write.

## OOC-WORLD-DEVELOPMENT-20261208-002 — independent world activity and ordinary news

At actual material time/region changes use `reviewDue` and scoped faction/event/information/portfolio catalogues where relevant. At real travel, settlement and companion transitions select appropriate lived activity, optional discovery, independent interaction or credible news from conditional owners. Ordinary news needs no quest closure and may be hopeful, mundane or ominous; retain real channels, elapsed transit, witness knowledge and certainty. Catalogue relevance does not establish travel access or eligibility. Never impose a tour, replace the fixed scene or simulate the entire world each turn. Detailed news schema and transmission checks: `engine/LIVE_RUNTIME.md`.

## Explicit rule selection — OOC-RULESET-ISOLATION-20261208-001

Use the selected immutable 2014 rule inputs and `openHot` ruleset receipt/source pins. Supply the actor ID and actual evidence to helpers, including Reborn rest and Martial Points. Qualify rests before recovery; preserve current levels/pools, canonical exploits, character exceptions and distinct Battle Master rules. Unresolved effects require the exact approved source. `composeTurn` carries the receipt into `runtime_v2.ruleset`; manual envelopes must cite the same receipt. Never switch rules on a complaint, infer another campaign's permissions or reload unchanged full configuration.

## Current v5 — OOC-PORTABILITY-20261208-001

Use `planActions`/`composeActions` only for documented supported calculations with actual adjudication, owner/rule basis, authority, dice and complete consequential effects. Unsupported interactions use source-grounded `composeTurn`. Replay proves arithmetic, not facts/motives. Rest/travel still require actual time, scheme review, scene handling and any unsupported recovery. The experience profile affects delivery only. Use `playerView` for player-facing exports; never expose the raw DM packet. Shared definitions and selected templates are possibilities, not met characters, accepted quests or this instance's history.

## A city as a campaign home

At city arrival/return/relevant decisions select the exact [city owner](../prep/dm-only/city-adventures/README.md), even if the current region has a parent label. Retain ordinary life, reachable openings and people alongside regional hooks; use its site/absence clocks when relevant. Hook actor IDs remain in the delivery catalogue. Before a new chapter's first encounter-specific clue apply [party-specific city preparation](../prep/dm-only/city-adventures/README.md#preparing-an-encounter-for-the-attending-party): actual attendees, V's current level, fitting 2014 profiles/counts and finite positions/opposition. Freeze through resolution; applies to side adventures too. Private truths stay private.

## Distinguishing people in play

Use local owner identities and [city-cast spoken forms](../prep/dm-only/npcs/city-cast.csv). For actual ambiguity use the established surname/title/role from the [name guide](../prep/dm-only/npcs/table-names.md), without renaming an established person or revealing unknown identity. Consult only when relevant.

When culture or history matters, use one relevant entry from [cultural memory](../world/memory/README.md) if available in the selected edition. Use world_search in the world scope for a name or ID. Follow the line range in world/memory/index.md with world_read and check the political source. Keep facts, attributed stories and the listener's knowledge separate. Is this an origin, a blurred inheritance or living memory for this particular speaker? Who gains from their account, who remembers differently, and what can a witness actually establish? Show a choice, habit or physical trace when it fits. Give magic its full effect. Never assign a player memory, turn an example into news or force a hook. After a deed track only actual witnesses and retellings with their carrier, audience and elapsed travel. Corrections reach particular listeners. Keep all such changes in that campaign.

## Live pacing and mid-chat guidance refresh

On an explicit refresh reread this contract and materially changed rules/sources; retain exact pause, delegation, resources and relationships. OOC refresh is no rest, spend or play event. On an explicit sync/administrative pause verify durable latest original/current state and separate owner coverage, then route genuine remaining blockers through existing maintenance. Never submit overlaps or treat a repair draft as applied. Report durable, queued and owner-verified distinctly; return to the same pending decision. Routine business belongs to competent authorized staff; do not turn staff duties into player paperwork.

## Invalidate only what changed

Apply `runtime/SCENE_CACHE_SPEC.md`: new NPC → knowledge/motives; new monster/spell → mechanics; region → local politics/travel/delivery; rest/time → clocks/resources; correction → affected fields; owner commit → changed source pins. Refresh compact derived briefs only when useful. Unchanged facts remain reusable; caches cannot outrank accepted action or reveal secrets.

## Workflow and measurement

Optional timing/read/write diagnostics stay in conversation. `automation/fastplay_diagnostics.py` analyzes explicit observed or synthetic traces; it cannot infer internal reasoning, another chat's timing or latency from commits. No telemetry commit, per-turn full audit or arbitrary speed target. Full estate, market, atlas and continuity audits run only for relevant changes, explicit requests or genuine major discrepancies/milestones. Automatic work occurs only while responding; no promise of recording after chat closure.

## Shared geography and preparation

At a meaningful transition use the activation-pinned catalogue/news query and stable location IDs from `world/geography/hierarchy-v1.json` when relevant. Containment expands candidate retrieval; it grants no travel, access, knowledge, consent or quest acceptance. Preserve worldwide unseen-actor due checks separately. Follow `engine/LIVE_RUNTIME.md` for the exact interface and `campaigns/INSTANCE_CONTRACT.md` for isolated new-campaign preparation. Shared drafts never overwrite current history.

For command-line preparation, `automation/geographic_scope.py` and its derived `runtime/GEOGRAPHIC_SCOPE.json` use the same canonical hierarchy and verify source pins. Unknown or ambiguous scope remains explicit; candidate tags never imply current access or an actual offer.
