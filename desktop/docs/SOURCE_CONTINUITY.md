# Source campaign continuity

Import review now separates file preservation from the local records the DM can use. Open **Check playable continuity** for individual missing values and the status of each domain. The review creates no events. A source campaign without a reviewed, head-bound player scene remains held for play.

## What carries forward

- The immutable packet preserves the original pause. The player sees only reviewed text and visible markers. A unique known place can link a qualified scene to its atlas entry without inventing map coordinates.
- Current player-known quest facts and a specifically marked, checkpoint-matched public owner table populate **Notes & quests → Known quests**. A partial milestone, ambiguous status or conflict stays recorded for source review. Closed and refused work cannot silently reopen.
- DM follow-ups use current local dispositions, holder-specific source knowledge and explicit, dated refusal evidence. Knowledge limits and old refusals remain private. Preparatory adventures never become instance history.
- An exact purse total becomes equivalent gold, silver and copper for accounting. A missing purse remains unknown. Missing counters, conditions, concentration and timers require source review before relying on them.
- Owner records and line references stay available for inspection. The profile and public-table projections intentionally cover only recognized structures. Other historical prose needs review. No old save is rewritten in place.

## Read-only rehearsal

On 15 December 2026, the activation-pinned GitHub reader and the independent exporter matched at main commit `97f04e77`. The unreviewed archive held play as expected. A separate disposable copy used reviewed excerpts of that same original and a visibility check for this rehearsal only. The copy was saved locally, reopened read-only and compared against the original packet and owners. All 97 checks passed. They covered the clock and exact private pause, visible choice, positions, available counters, discoveries, public commitments, scoped knowledge, refusal evidence, next triggers, estate cutoffs, reconciled balances and purse value. Local history and gameplay event counts stayed at zero. The private files were removed.

One companion lacks numeric HP and resource pools. Separate structured effects, conditions and concentration were unavailable. Historical knowledge and refusal indexing remain partial. The rehearsal did not exercise an authenticated DM turn, prove all future NPC behavior, approve an actual player scene, switch writers or migrate live play.

## Reproducible local checks

From the desktop directory, run `node --test tests/source-continuity.test.mjs tests/campaign-import.test.mjs`. After a renderer build, `node scripts/source-import-smoke.mjs` uses synthetic data by default. It checks import review, player visibility, the known quest, visible positions, an approved fixture image, export, restore and restart. Test saves are deleted even on failure.

The synthetic smoke passed in sandboxed Linux Electron using the headless test harness. Its environment substitutes the process singleton. Windows networking, the native file dialog and account behavior are outside this check.
