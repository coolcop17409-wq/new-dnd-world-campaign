# Immutable recovery chunks — v2, GitHub authority

**Live mode:** `automation/recovery/mode.json` is authoritative for storage routing. `mode:"legacy"` means keep the existing `active.json` procedure unchanged. **Do not switch to chunks while any legacy accepted event is unsynchronized**, an accepted-play owner batch is still running, or a live chat is writing the old format.

This is a storage optimization only, never permission for another player action, RNG, resource expense, NPC outcome or game-time passage. Immutable GitHub files are public repository records (DM labels restrict in-game revelation, not access).

## Production runtime writer (activation-gated)
If engine/activation.json says active, the per-response original below is saved in the same guarded commit as campaigns/valenthia/live/current.json through engine/LIVE_RUNTIME.md and the pinned connector. The original format, exact dice gate, immutable path, boundary digest, bridge and existing verified owner projection remain binding. The old create_file-only path below is legacy fallback only when active runtime is disabled through verified rollback. No direct create_file gameplay writes while active.

## Per-response fast path after a verified v2 cutover

1. Resolve the live turn from verified rules, actual executed dice and independent NPC agency. Preserve the exact original accepted-play event envelope, including `request_id`, `base_commit`, checkpoints, `source_evidence`, `pending_action`, dependencies, and every event's before/after/owner-path fields. Validate using `automation.recovery_chunks.chunk_content` and `automation.recovery_journal.check`.
2. Store **one UTF-8 JSON file only** at `automation/recovery/chunks/D<campaign-day>/<PLAY-REC-D...>.json` (see `chunk_path`) through GitHub `create_file`, guarded by file nonexistence. Its exact JSON is `chunk_content(entry)`. Read the specific file back and compare parsed object and `digest(entry)`. On an identical retry, return success without another commit; on mismatched same ID, reject and retain original; never rename, overwrite or delete accepted chunks. Do not write an index or `active.json` each turn.
3. Keep the verified in-conversation tactical packet. On a new chat, read owner checkpoint and `mode.json`, list only the relevant current-day and later `automation/recovery/chunks/D###/` directories since the last verified owner/checkpoint; check exact entries and reconstruct the unverified suffix through checkpoint/dependency links. **If ordering, coverage or an overlapping prior request is ambiguous, do not infer or replay**: consult verified owner receipts/chunk paths narrowly. Avoid bulk retrieval of closed history.
4. If a GitHub write fails, the action remains accepted in conversation but **not durable** until a verified chunk exists. Report it rather than claiming success or doing an unrelated audit.

### Quest evidence on the same write

After the quest-delivery adoption checkpoint, include `quest_delivery` in each new original. For a continuing ordinary exchange use `{"ordinary":"specific reason","scenes":[]}`. At a material NPC, settlement, closure, return, time, journey or planning trigger include the scene's accepted event ID, region, available sources, actors, triggers and evidence-backed dispositions. A pure new-chat load or OOC exchange has no chunk. Multiple triggers at one opportunity share a scene. Private NPC resolutions alone cannot establish that V encountered a storyline. The field travels in the existing immutable envelope and compatibility journal. At sync, post actual changes once to QUESTS and the relevant owners; keep skipped opportunities and unrevealed preparation private. The exact field contract, corrective supplements and worker procedure are in `prep/dm-only/quest-delivery/README.md`.

### Offscreen scheme receipt on elapsed play

Add `npc_review` to a material time advance or a response with an eligible changed trigger. A new recovery crossing a game day after the D404 cutover requires the field, including a quiet interval with empty checks. A known timed check crossed within a day also requires review. Use the cutoff reached in play, including an early stop for a reachable decision. Use existing `rng_evidence` and event IDs. This private metadata can travel in the same immutable chunk as the scene. Keep it out of player narration.

For example, this **synthetic** receipt belongs to no campaign actor:

```json
{"through":"D410T16:00","signals":["guild-notice"],"checks":[
  {"scheme":"example-plan","at":"D410T12:00","previous":"opening","outcome":"acted","basis":"The holder had the original and a willing witness.","event_id":"EXAMPLE-ACTION","next_check":"D412T09:00"}
]}
```

Each check names its scheme, actual time, prior receipt (initially `opening`), basis, outcome and next check. For `acted` or `ended`, include an accepted `event_id` in this same original. For `reused`, include `source` in the form `owning/path#ORIGINAL-ID`. For `blocked`, state the missing prerequisite and next check. For `choice`, use the actual pause and specify the reachable decision. Use `closed` for a permanent ending, or `signal` for a real dependency. If the next dependency changes, include its new tag list in the optional `wake_on` field. It takes effect immediately in the pending suffix and posts to the scheme at sync. The effective next date must follow the checked time. A later check in the same chunk uses `REQUEST-ID/1` for its first predecessor, and so on by check position.

Pass any accepted NPC-bearing suffix pending owner posting as `npc_pending` to `chunk_content`. For connector-only play, use the same selection, evidence and verification steps manually and save the original once. A later recovery may resolve a missed wholly offscreen opportunity in a verified elapsed interval. On each backdated check, set `earlier_source` to the original immutable accepted chunk with timed endpoints bracketing the action. Verify it against the corrected active chain and check existing decisions first. A missed reachable choice, ambiguous timing or contradiction holds its dependents for the live DM. Preserve the original and V’s actual pause.

## A genuine natural sync boundary

Once the user reaches completed combat/significant exploration, qualifying rest, important transaction/NPC or quest milestone, roughly 8–12 substantive changed exchanges, or explicitly pauses/requests sync:

- Prepare a **single immutable** `automation/recovery/boundaries/<PLAY-...>.json` containing the exact ordered unsynced chunk paths and their `automation.recovery_journal.digest` values, built with `make_boundary`. The initial `source_checkpoint` must equal the currently accepted **owning** checkpoint (or a fully verified prerequisite). Later entries must form a continuous, unambiguous checkpoint chain. Store/read back this boundary with GitHub `create_file`; no guessed latest event or automatic time advance.
- `.github/workflows/immutable-recovery.yml` runs only on a new boundary file, **not** on ordinary chunk files. It loads those files at the immutable boundary commit, checks hashes and identities, and refuses to overwrite any pending `active.json` journal.
- Its background adapter `automation/recovery_chunk_bridge.py` constructs the exact legacy-compatible v1 recovery journal once for that boundary, commits it through the existing non-force guarded writer, then directly uses `automation.auto_sync_submit.submit` to create one deduplicated draft `[CAMPAIGN-SYNC]` PR. It does not rely on a token-generated second Actions push. The established independent Work worker applies owning records/validates CAMPAIGN_STATE last. No auto-merge.
- After a **verified** complete receipt and recovery cleanup, the original chunk files and boundary stay immutable in Git history. A future boundary must use only newer unsynced chunks, not repost an already accepted event. Historical dependencies remain resolved by pinned prior request manifests and verified receipts. A blocked boundary stays available for the maintenance worker to retry by exact ID after resolving the blocker; never delete chunks to force progress.

## Controlled cutover

Requirements **all at once**: (a) verified `[CAMPAIGN-SYNC]` owner/checkpoint receipt and matching generated view; (b) `active.json` has zero entries; (c) no conflicting Work writer or earlier unhandled boundary; (d) latest accepted live chat is at a known recoverable checkpoint; (e) chunk tests and bridge tests passed, and the mode flip uses a guarded current-main write.

Only then set `mode.json` to `{"schema_version":2,"mode":"chunked","activation_checkpoint":"<exact current owner checkpoint>","cutover_commit":"<verified current SHA>"}`. Do not manufacture a recovery entry for activation. Live DMs must use immutable chunks after cutover, not legacy per-turn append; the v1 `active.json` becomes **background compatibility output only**. Existing Project instructions refer to the repository's latest owning procedure.

If the mode is still `legacy`, **v2 is not active**, even if code/README/CI exists. Reverting after new chunks requires verified migration of every outstanding exact entry into the old journal before changing the mode; never just toggle the flag or lose the chunk stream.

## Known limits

Chunking reduces per-response payload size and avoids rewriting a growing file, but does not remove one necessary durable write/readback. Startup after many unsynced turns may require several small chunk reads. A bridge can refuse overlapping batches or unresolved checkpoint history; preserve entries and let maintenance reconcile rather than bypassing checks. Neither the synthetic tests nor staging activation alone prove future live latency.


## Mandatory RNG gate — D308 incident correction (player approved)
Before narrating, calculating or recording any DM or delegated V die result, execute Python `secrets.randbelow(sides)+1` in a user-visible tool call. Fix purpose, die sizes, relevant modifiers and decision thresholds before rolling. Use the actual raw output exactly; conditional follow-up dice may be rolled in later visible calls or a predetermined conditional script. No fictional faces, invented execution claims, or silent rerolls. If execution is unavailable, stop at the pending roll and disclose it. Hidden future preparation never rolls unplayed events. Player-supplied dice remain labeled as such, never falsely claimed as DM execution.
Each newly accepted chunk MUST include `rng_evidence`: either `{"status":"rolled","receipts":[...]}` with the complete raw visible receipts, each `{"schema_version":1,"generator":"python.secrets.randbelow","batch_id":"<32 hex from secrets.token_hex(16)>","rolls":[{"id":"unique purpose","sides":20,"faces":[...]}]}`, or `{"status":"no_rolls","reason":"specific reason"}` only when no DM/delegated roll occurred. Record player-supplied dice separately in evidence. Reference actual faces in calculations; compare the chunk to the original tool output, not merely its own text. Do not use a copied receipt to cover another roll.
The immutable bridge structurally checks receipt presence, shape, face range and duplicate batch IDs within the boundary for new chunks; it **cannot** attest that a ChatGPT tool ran or that prose faithfully matches receipts. Visible execution and actual arithmetic review remain required. Existing pre-gate original chunks are hash-pinned grandfathered, not authenticated. 
**D308 correction:** mode.json `rng_gate.voided_blobs` lists five fabricated-roll chunks (audit only, NEVER apply or resume them). Do not include them in a boundary or recover their HP/resources/checkpoints; resume the replacement branch directly from D308-1020-CROWNSUNDER-ROAD-THREE-PERYTONS-APPROACH-V-DECISION-001 and its actual valid D307 recovery dependency. Preserve original files unchanged; do not replay valid prior travel. User approved rollback of the entire invalid combat and continued dice delegation until stopped; psychic damage is inherent Soulknife, not homebrew. This is an explicit exception to following a superseded suffix, not a new gameplay roll.

## Reviewed historical serialization repairs (2026-12-08)

`historical-format-repairs.json` pins exact original Git blobs and narrowly reviewed format repairs. `automation/recovery_format.py` creates a compatibility view only after that binding passes. Original chunks and boundary digests remain unchanged. The view carries original path/blob/digest and repair digest; the assembled journal and transport bind that exact view.

Allowed repairs are the verified creation-parent SHA, exact source quotations for omitted event before/after fields, and lossless conversion of already recorded typed dice receipts. Receipt batch IDs, generator declarations, sides, faces, order and unused-roll annotations are preserved. New chunk writes still use the standard schema. This does not authenticate historical tool execution, turn prose into a raw receipt, fill missing dice metadata, or waive RNG validation. Missing receipts still block the dependent suffix.

For a boundary spanning a reviewed format repair, supply the exact original loader to `make_boundary(..., loader=...)`; manifest rows continue to hash the original objects. Workers retain `recovery_provenance` in the compatibility journal and request evidence. Never substitute the normalized view for an original file.

### Historical accepted dice transcripts (D356–D367 repair)

Eight exact, blob-pinned originals in `historical-dice-transcripts.json` preserve recorded faces, outcomes and batch IDs in narrative or compressed fields. They are accepted historical play, not newly executed rolls or recovered raw tool outputs. `rng_gate.py` recognizes only these exact originals, checks the full original evidence and all batch IDs, and rejects changed bytes, changed paths, changed evidence, repeated batches and voided fabricated D308 rolls. Missing generator metadata remains missing. No raw receipt is synthesized; external execution is not authenticated. New/unregistered rolls still require the normal typed receipt. This replaces the mistaken requirement to reconstruct unavailable original tool output before applying already accepted play. The compatibility list does not authorize any new event, time advance or reroll.
