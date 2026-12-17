# Solo DnD World · Alpha 8 review and development plan

**15 December 2026 · Windows x64 · Private testing**

**Fix journey resolution first.** In two disposable campaigns, checking a character’s bootlaces counted as evidence to move past a hostile encounter. The same problem affected road closures and hazards. The next build should prove that the player can leave Orsaven, spend three weeks away and return with every decision, roll and consequence intact.

## What is ready

| Area | Evidence to build on |
|---|---|
| Windows candidate | Settings shows `0.7.0-alpha.8`. The installer and ZIP exist. All six artifact hashes in the [build manifest](../release/exposure/build-manifest.json) matched. I compared 146 packaged files with the workspace, including 115 runtime files, with zero differences. |
| Source and tests | [Draft PR 97](https://github.com/coolcop17409-wq/new-dnd-world-campaign/pull/97) still points to Alpha 6 at `493b78f4`. Before this review, the local patch covered all 54 modified and 35 untracked paths and passed a reverse application check. TypeScript and all **1,044** Node 24.24.0 tests passed on Windows. The sandbox blocked three temporary symlinks on the first run. The full rerun passed with zero skips. |
| Campaign simulation | The [import comparison](SIMULATION_CONTINUATION.md) reconciled 27 embedded plans to 131 at the reviewed snapshot, including 16 timed checks. Tests cover [companion initiative and refusals](COMPANIONS_AND_STORIES.md), [closure news and imported level gains](IMPORTED_LEVELS.md), [six estate templates, hiring and inheritance](ESTATES_AND_LEVELS.md), orders, markets, fleets and distinct civic and payroll calendars. |
| Travel | The [journey tests](../tests/journey.test.mjs) compare 504 miles, 21 ration days and 31 encounter checks with extra stops and a day-ten reload in both campaign types. [Exposure, exhaustion and hazards](EXPOSURE.md) have focused tests. The separate absence tests cover rivals, stock and debt. A combined adventure remains unproven. |

These results describe the unsigned local candidate. The package smoke result comes from its build record. This review did not install the app, use a signed-in model, change a personal save or advance V’s campaign.

## Findings that change the work order

### 1. Unrelated evidence can clear a journey interruption

I reused the [journey fixtures](../tests/journey.test.mjs) for a fresh character and a synthetic import. In each case I recorded a successful attempt to check bootlaces at the stop, then cited that event in the next operation. The fixture supplies test dice and stubs model authorization. This reproduces a validation gap in the local engine. It does not measure how often a signed-in DM would submit those operations.

| Starting point | Operation with unrelated evidence | Observed in both fixtures | Required outcome |
|---|---|---|---|
| Level 3 forest draw, two hostile wolves, before combat | `resolve`, then `advance` | The incident disappeared and the party arrived. | Keep the encounter until a relevant response settles it. |
| Regional hazard before a hazard plan exists | `resolve` | The journey went from encounter to paused and lost the hazard. | Require actual avoidance or resolve the hazard plan. |
| Storm closes the road before departure | `reopen` with a clear-weather change | The party arrived despite no observation of the road. | Keep the closure until a relevant observation or successful clearance. |

[Journey validation](../src/journey.mjs) checks timing, visibility, location and event type, but those facts alone cannot establish what the event resolved. The existing prepared-hazard and combat-end paths already require more specific evidence.

### 2. A creature selection can outlive the available rules

Of 3,809 regional profiles, 307 match exact bundled statistics and 70 support automatic basic attacks. These counts describe catalogue coverage. They cannot predict encounter frequency. In both fixtures a missing source left a fixed roster marked `source-required`. Retrying `creatures` failed because a binding already existed, while [combat setup](../src/local-combat.mjs) requires a ready binding. A legitimate noncombat outcome can still resolve the encounter.

The current budget uses the lead level and attending character count. [The campaign travel rule](../../campaign/continuity/rules-travel-communication.md) explicitly selects V’s level for planning. Preserve that rule and individual statistics. Treat any different mixed-level policy for new campaigns as a separate design choice.

### 3. Fresh worlds have gaps in usable shared content

I checked all 26 packaged seed chunks and ran the [adventure catalogue](../src/scene-index.mjs). **551 of 772** indexed paths supply text. The [privacy filter](../src/shared-projection.mjs) correctly withholds six mixed world-development files and 146 mixed city-preparation files. Other shared material remains available. **121 of 123** template packages verify. Gorvath has a city-level file but lacks the expected package manifest. Harrowdelve references a restricted companion source.

## Execution order

### P0 · Make the next Windows build safe to playtest

- [ ] **Preserve the baseline.** Record the cumulative patch, lockfile, content pins and archive digest together. Reproduce Alpha 8 from a clean checkout before publishing a successor. Keep generated binaries and private saves out of Git. Give the next candidate a distinct visible build ID.
- [ ] **Add the six failing cases first.** Extend `tests/journey.test.mjs` using the three rows above for both campaign types. In [the event recorder](../src/dm-adjudication.mjs) and [journey handler](../src/journey.mjs), bind evidence to the specific interruption, the relevant actor or route, and the observed outcome. Check hostility, avoidance, negotiation and reopening. A matching identifier by itself cannot prove what happened.
- [ ] **Prove both rejection and success.** Reject unrelated, stale, private and reused evidence without changing time, food, dice, the roster or the pending decision. Accept a genuine detour, negotiated passage, observed clearance or matching combat end exactly once. Repeat after restore and through ordinary chat with authorization enabled. Preserve older saves without making up evidence.
- [ ] **Recover a missing creature source.** In [regional creature handling](../src/regional-creatures.mjs), retain the exact selection and show the DM what is missing. Allow one verified retry when an approved matching source becomes available. Test an incomplete mixed group, a mismatched source, a restart and duplicate submission. Spawn the complete group once or leave it pending. Never change the selection for convenience.

**Exit check** — Run the focused journey and store tests, typecheck, full suite and packaged smoke. Retain a before-and-after record for each reproduced failure. No unresolved interruption may silently become completed travel.

From a prepared `desktop` checkout with Node 24 and the locked dependencies, use the following commands after adding the six regression cases. The current suite does not include those cases. Keep the default synthetic source fixture and run desktop checks with disposable profiles.

```powershell
node --version
if ($env:SDND_SOURCE_ARCHIVE) { throw 'Use the synthetic import fixture for this run.' }
node --test tests/journey.test.mjs tests/store.test.mjs
npm.cmd run typecheck
node --test --test-concurrency=4 tests/*.test.mjs
npm.cmd run build
npm.cmd run test:desktop
```

For the packaged smoke, set `SDND_PACKAGED_EXECUTABLE` to the exact candidate and run `node scripts/packaged-smoke.mjs`. The Alpha 8 baseline is `release/exposure/win-unpacked/Solo DnD World.exe`. The default release directory contains an older executable. Record the tested version and hashes beside the results. A development build and an extracted installer still leave the clean installation check open.

### P1 · Prove one adventure from first session to return

| Order | Work | Evidence needed to finish |
|---|---|---|
| 1. First session | Install on clean Windows. Use a disposable profile and an eligible account. Play the existing North Quay opening, walk away, ask an OOC question, cancel, reconnect and reopen. | One saved outcome per accepted request, no OOC cost, exact pending choice after restart. Record model, effort, first feedback, final latency, retries and failures. Follow the [account check](LIVE_ACCOUNT_CHECK.md). |
| 2. One region | Use Orsaven, one reachable destination and a verified route. Add reviewed shared definitions for local routines, a buyer, a rival and a companion with an independent motive. Activate each only when justified. Repair Gorvath’s package path and give Harrowdelve a campaign-neutral dependency separately. | Two fresh saves diverge without inheriting V’s history. Both repaired packages pass dependency and usable-text checks before enabling them. Updating references leaves accepted play intact. |
| 3. Three weeks away | Combine journey, rest, companion, rival, courier, shop and estate tests. Decline an offer, leave a willing companion behind, carry one order and let a quote expire. Include secure and exposed nights, an interrupted rest, a disruption and a return. | Compare long and split intervals under identical recorded inputs in fresh and imported fixtures. Restart on day ten. Match the next decision, event identities, knowledge, supplies, reviews, inventory, cash, debts and unfinished work. Accept quiet and consequential returns. |
| 4. Play and recovery | Test card-to-chat drafting with the same validation as typed actions. Check stale targets, reactions, concentration, level gains, all panels, map inspection, image relevance and long-history recall. | One authorized cost, one committed revision and the same visible state after restart. Test two windows, denied or full storage, failed migration, upgrade, reinstall and a credential-free restore on a second profile. |

Use the earliest due event across systems. Stop for a reachable player choice. Add a private diagnostic with the last covered time, next review, missing evidence and source version for each area. Keep hidden results out of player panels.

### P2 · Expand where the pilot exposes limits

- **World and economy.** Add supported pigeon and magical communication only with route and sender evidence. Reconcile Blackthorn profit tax, Carrow carry and unsupported production or payment cases against the owners. Retain the tested six-day and seven-day calendars. Test a failed delivery and a full year without invented revenue.
- **Rules coverage.** Prioritize creature abilities, defenses, spells and recovery interactions encountered in the pilot. Test interrupted watches, split parties, water accounting and exposed mounts where the selected rules and actual records support them. Keep unknown values explicit.

## Acceptance and V’s separate migration decision

In the [local scorecard viewer](../release/weather/Solo-DnD-World-Playtest-Scorecard.html), choose **Open review** and select [the Alpha 8 review data](alpha8-playtest.json). The viewer is identical to the supplied scorecard. Seven checks have offline passes, 14 remain open and three need a clean machine, eligible account or independent player. The journey defect blocks sign-off independently of the checklist.

Run all eight scenarios on the installed desktop and native ChatGPT with matched starting facts, player prompts, rules, visibility, model and effort where available. Use independent genuine rolls. Keep missing scores blank. Record each score with supporting evidence. Require **80 or higher per scenario**, aim for **90+**, and stop on fabricated dice, unauthorized choices or spending, disclosure, lost decisions, duplicated effects or corrupted saves. An independent player should finish three sessions and a restore without a recap or developer repair. Review signing and content permissions separately before public distribution.

**V stays on the GitHub writer.** The pinned read-only check found matching current and owner checkpoints. A [migration rehearsal](SOURCE_CONTINUITY.md) still needs a fresh frozen copy, a reviewed player-visible scene, companion counters, effects, concentration, historical knowledge, commitments and refusal evidence. Compare the exact pause and financial balances before and after restore and rollback. Keep unresolved facts unknown. Any live switch requires a separate owner decision.
