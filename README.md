# Solo DnD World · Desktop alpha.40

**Valenthia continues in the desktop app.** The selected local save is the only place to play or record new turns. GitHub preserves the pre-combat checkpoint at Silareth Ridges on Day 462 at 11:00, the original evidence, app code and reference material. Keep saves, credentials and new private records off GitHub.

The [five campaign checks](desktop/docs/CAMPAIGN_AUTOMATION.md) run when the save is open. With ChatGPT connected and a supported model selected, private AI preparation starts automatically for the active save while idle. You can turn it off per save under Settings and backups. GitHub validates the archived sources and builds the app. Do not resume repository play, replay old worker requests or dispatch a second writer. A future handback needs explicit owner approval, a verified fresh export and a reconciliation of subsequent play.

## Development and worldbuilding

Start with the [desktop setup](desktop/README.md), [DM guidance](desktop/docs/DM_GUIDANCE.md) and [cultural memory index](world/memory/index.md). Use disposable saves for development. The archived runtime has no startup role in ordinary development.

## Historical repository procedures

The instructions below for live turns and background writes apply only to the former GitHub campaign. The desktop handoff takes precedence.

**Adventure library:** [Geographic and scope-based DM preparation index](prep/dm-only/adventures/README.md). This routes existing owners; live eligibility and accepted state remain separate.

[Open the official interactive world and city atlas](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/) · [Offline atlas and downloads](atlas/) · [Atlas releases](assets/README.md#atlas-review)

**Single operational fast-play contract:** [runtime/LIVE_DM_FAST_PATH.md](runtime/LIVE_DM_FAST_PATH.md). Read this after the mandatory repository startup chain. This supersedes contradictory older *procedural* advice; no accepted gameplay, RPG ruling, NPC relationship, DM secret, or owned record is overwritten by a fast-play routing guide.

**Functional system map:** [Integrated campaign architecture](campaign/continuity/system-architecture.md) routes world, simulation, economy, adventure, character, gameplay direction, rules and persistence through the current owners and five existing jobs. Operational live play still uses the fast path.

**Active runtime routing (currently V5):** [Activation state](engine/activation.json) determines the sole live writer. [Operational contract](engine/LIVE_RUNTIME.md) · [migration and verification](engine/MIGRATION.md). Active mode uses the atomic accepted original/current state pair; disabled mode uses the verified legacy recovery route.

## Authority and game
**DM independence and adjudication integrity — OOC-DM-INDEPENDENCE-20261208-001 (binding):** [Rules](campaign/continuity/rules-adjudication-integrity.md). Disagreement, negotiation, dissatisfaction and requests for explanation are not rule changes. Check the evidence and uphold valid favorable **or** unfavorable outcomes; correct actual errors in either direction. Explicit owner design changes retain final authority, normally prospectively, with material tradeoffs and any authorized retrospective scope stated. No outcome-shopping, retaliatory difficulty, or invented compensation.

Since the owner-directed cutover on 2026-11-20, GitHub owns live text and structured records. Drive Docs and workbooks are historical. The [offline atlas](atlas/) includes the approved map assets. Other art stays in Drive/Library. Public DM-only prep is private **in-game**, not access-controlled. Authority: latest explicit player corrections/accepted play → owning GitHub sources → adopted homebrew → 2014 D&D where silent. Check RULES before other 2014 references. Open `migration/TEST_REPORT.md` items remain unverified, never infer a pass.

V controls speech, actions, choices, money and limited features except explicit existing delegation. DM controls NPC/companion motives/actions and genuinely executed dice. Maintain tactical mechanics, appropriate Help, consequential agency and distinct NPC knowledge. Never pre-roll unplayed events, invent resource spend, reset time, reveal DM secrets or turn OOC planning into play.

## Mandatory startup

Read README.md → AGENTS.md → campaign/continuity/readme.md; read engine/activation.json. When active, use the pinned bundle and `openHot` primary live packet in engine/LIVE_RUNTIME.md. The bundle checks the legacy owner checkpoint, exact current state and immutable recovery fingerprint in one scoped opening. It returns the actual pending action and current counters. Read runtime/LIVE_DM_FAST_PATH.md for creative/agency and scoped rule guidance; obtain only genuinely relevant missing or changed owner facts, never bulk-read histories. The legacy CAMPAIGN_STATE is owner coverage, not the current pause if it trails accepted play. Do not use old generated PLAY_NOW, SCENE_CACHE or dashboard to overwrite current values. When the runtime is disabled after a verified rollback, the older chunked recovery route remains available: read CAMPAIGN_STATE, recover exact later immutable originals using automation/recovery/CHUNKS.md, cross-check generated packet and actual owners, and continue the precise accepted pause.

## During live play

Apply 2014 and approved homebrew, genuine visible dice and independent NPC decisions. When activation is active, every changed reply publishes one immutable original recovery chunk **and the updated playable state atomically** using engine/LIVE_RUNTIME.md and the pinned connector. A failed or uncertain write must be disclosed and retried by exact stable identity, not replayed. Never use the old create_file-only gameplay writer concurrently. At a genuine milestone, rest, major transaction, ~8–12 changed exchanges or explicit pause/Sync, the connector queues the existing projection boundary if eligible. The five existing specialist jobs and existing sync bridge publish verified domain records and legacy coverage checkpoint; this is not a prerequisite to resume from the already durable active head. Do not poll CI or perform unrelated administrative audits during play. OOC no-change discussion produces no accepted event.

**No model or lore shortcut is authorized.** Preserve fair tactics, player agency, relationships, source-specific rules, meaningful consequences and approved visual procedure.

## Owners and specialist work
In active mode `campaigns/valenthia/live/current.json` owns the exact latest playable pause and live counters, materialized from accepted originals. `campaign/continuity/` owns independently posted coverage checkpoint, log, RULES, quests, historical NPC evidence and custody. `data/npcs/README.md` routes recurring profiles, relationships, schemes and events. `runtime/NPC_ACTIVE.md` is a derived scene lookup. `trackers/csv/{v,cirren,fenar}/` and `data/characters/events.csv` own character values. `data/estate/`, `trackers/csv/property/`, `trackers/csv/magic-shops/` own estates and markets; `world/politics/` world canon; `prep/dm-only/` private setup. `runtime/PLAY_NOW.md`, `runtime/REGION_PREP.md`, `runtime/SCENE_CACHE.md`, `dashboard/dashboard.json` are convenience views only. Scheduled specialist tasks and background repairs never advance game time, choose V actions, or automatically merge proposal PRs.

Original full root routing preserved at `archive/continuity/root-readme-before-live-fastpath-20261123.md`.

### Current live interface
Use activation-pinned openHot / composeTurn / commitTurnHot in engine/LIVE_RUNTIME.md. OOC-WORLD-NEWS-20261208-001 integrates major plot developments at real quest completion and natural delivery without forcing player decisions. Maintenance discovers durable pending projection and seals only fully verified covered history pages.

### Source-pinned runtime capabilities
The active bundle also exposes source-pinned world-development catalogues, explicit mechanics helpers, ordinary causal news, recovery partition integrity and guarded history compaction. See engine/LIVE_RUNTIME.md; older migration/fixture instructions are historical only. The current profile and timeline manifest separate shared setting references from instance-specific state. No second live campaign or physical main compaction is implied.

### Explicit ruleset selection — OOC-RULESET-ISOLATION-20261208-001
The active profile selects [Valenthia's ruleset](campaigns/valenthia/ruleset.json), with a separate 2014 core, shared world canon, optional homebrew modules and this instance's character overrides. [Ruleset architecture](rulesets/README.md). Use the activation-pinned connector's ruleset()/mechanics; never infer homebrew from another campaign's profile. Existing current state and original accepted history remain untouched. Reusable rules do not confer V's lineage, current resources, tactical permissions, property or plot. No unapproved mechanical change.

### Instance portability — OOC-PORTABILITY-20261208-001
The active v5 runtime records an effective ruleset fingerprint and offers replay-validated planActions/composeActions for bounded supported actions. campaigns/INSTANCE_CONTRACT.md describes disjoint instances, curated shared baselines, experience profiles and the local read-only companion. Current production remains Valenthia only; new initializer output is staged/fixture until explicit authorization and verified consumers. Preserve existing live owners and accepted history.
