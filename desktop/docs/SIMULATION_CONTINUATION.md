# Desktop simulation checks

Local Windows review build based on `493b78f41815` on `codex/desktop-local-alpha`. The application still reports `0.7.0-alpha.6`. No release channel, live writer, accepted campaign data or scheduled task changed.

## What changed in play

- A fresh source import compares each plan table with its archived Git identity, checks the owner and actor, and follows accepted review receipts. New plans get review dates or signals. No one acts during import. A missing table, duplicate ID, conflicting history or unsupported closure produces a warning and holds the clock.
- On the next new gameplay request for a compatible older import, the app exports a verified `before-plan-refresh-*.sdndsave` beside the SQLite database. It stages the updated schedule against the frozen archive. Only a changed turn commits the projection. A previously pending request keeps its original schedule. Local progress, closed plans, the original packet and accepted events stay intact. The backup contains private campaign records.
- Time stops at the earliest eligible review. A daily close covers one completed day. A documented block can postpone the next attempt through the next midnight. Tomorrow's payroll, stock and revenue require separate evidence.
- An unassigned dealer cannot receive stock. An observed reopening signal puts the dealer back on the review list. A player purchase requires a current offer for the same lot, quantity, price and buyer. A changed review or stock posting invalidates the quote. Ask the seller for a fresh quote after an upgrade or a trip.
- Travel checks authored access, special crossings, actual travelers and elapsed time. A companion who stays behind keeps their location. An explicit absence takes priority over a map marker. A declined improvised offer needs the player's authorized request before it can be offered again.

## Evidence

The frozen packet, profile, two plan tables, production reader and legacy adapter in the checkout have matching Git blob IDs at the reviewed commit `97f04e77`. A read-only comparison with the repository's `schemeSnapshot` and due selector matched every plan record, source pin and review position. It also matched the eligible plan sets for 200 distinct signals checked individually at the pause.

| Check at Day 462, 11:00 | Result |
| --- | ---: |
| Frozen packet | 27 plans |
| Reconciled inventory | 131 plans |
| Waiting on signals | 113 |
| Timed reviews within 60 days | 16 |
| Closed | 2 |
| Due at the pause | 0 |
| First midnight | 7 estate and 4 market reviews |

A synthetic three-week absence exercised a refusal, a companion left behind, an unresolved bid, a closed dealer, stock, an unpaid obligation and daily accounting. Reopening a disposable SQLite checkpoint partway through produced the same domain receipts, clock, known facts and next review as the uninterrupted run. Another test interrupted the first turn of an older import after a staged action. Retrying twice left one accepted turn and one restorable pre-upgrade backup.

The new checks were written from the supplied reports. The external review scripts were unavailable. The scenarios use scripted decisions and disposable data. They do not establish a signed-in narration score or simulate ongoing trade, supplies, weather, encounters or every NPC's decisions.

## Local verification

With Node 24.24.0 and the locked dependencies, run the following from `desktop`.

```powershell
node scripts/compile-shared.mjs
node --test tests/simulation-review.test.mjs tests/campaign-domains.test.mjs tests/world-integrity.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```

All 22 tests in `simulation-review.test.mjs` passed. The full run passed 916 of 919 tests with zero skips. Windows denied symbolic link creation with `EPERM` in the existing content, reference image and visual repository tests. Their checks of symbolic links remain unverified on this machine.

Type checking and the renderer build passed. The Electron import check and the packaged executable's offline smoke tests passed using temporary profiles. The unpacked x64 app verified the speech runtime and English model, opened the seven panels, created preset and custom characters, exported, restored and reopened saves. The packaged archive matched all 98 local runtime modules and the compiled renderer. No raw campaign directories or save files were present in the archive.

The local `resources/app.asar` SHA-256 is `e9f5715de27d9dd73b74ce42d0f57deeff4c36483a54e109fe5d1349b97096b8`.

The local executable is unsigned. Keep the entire `release/win-unpacked` directory together. The app uses its usual desktop profile when launched normally. Use a disposable campaign for playtesting. No account session, installer, macOS build, live campaign turn or production cutover was tested.
