# Desktop alpha — implementation and verification

**December 11, 2026 · 0.1.0-alpha.1 · development review build, not a public release.**

Source: [draft PR #97](https://github.com/coolcop17409-wq/new-dnd-world-campaign/pull/97). Repository baseline: `3935fb4e31c8550e1b51ce298a759783cd250770`. Changes are confined to `desktop/`, its CI workflow, and a link in `application/README.md`. Valenthia's activation, writer, owner records, source pins, accepted history and pending decision are unchanged. No development test is accepted campaign play.

## Implemented scope

The Electron application includes integrated chat and seven panels: character/skills, inventory, spells/features, available actions, atlas, notes/journal, and scene map. Its privileged main process owns a separate SQLite campaign writer, an official ChatGPT account adapter, local game tools and a verified read-only GitHub content cache. No personal campaign, transcript or credential is written to GitHub.

New campaigns have independent identities, character choices, pinned content, notes, history, discoveries, relationships, resources and pending requests. The store atomically saves accepted evidence and state, independently reads it back, persists genuine dice receipts, refuses stale/duplicate changes, and exports/imports portable backups without account credentials. Unknown schemas are rejected; future migrations require a verified backup. Notes, map preferences and content maintenance do not advance play.

The prepared Orsaven starter, **Glass Below the Water**, has six connected chapters, two level-three characters, eight named NPCs, finite rewards, independent fictional-time plans, threats, routes and a consequential pressure mechanism. The bounded runtime implements actions, spells, combat/reactions, rests, resource limits, player-owned or explicitly delegated dice, quest terms, transfers, escorts, relationships and causal hazards. This is preparation intended for several sessions; no real sessions are claimed.

The atlas has 163 public directory entries, canonical Orsaven geometry and original exact tactical diagrams. It is a limited public subset, not the complete illustrated atlas. Valenthia's personal history and private owner records are excluded.

## Phase gates

| Brief phase | Implementation and evidence | Gate status |
| --- | --- | --- |
| A — inspect/connect | Current repository inspected; runnable shell; documented OAuth/PKCE/JWT/refresh, actual-account model discovery and Responses adapter. Cryptographic/streaming fixtures pass. | **Blocked for real-account proof.** An eligible user's consent and protected desktop credentials are required. |
| B — persistence/turn loop | SQLite writer, genuine RNG receipts, evidence/readback, retries, manual-roll continuation, model-change recovery, import/export and crash tests. | **Pass in automated fixtures.** Actual account play unverified. |
| C — requested panels | All panels share one accepted projection. Typed and card actions share validation/commit. Real renderer/IPC/SQLite tests cover reading, notes, map preferences, spending and restart. | **Automated desktop pass**, subject to platform evidence below. |
| D — playable starter | Reviewed bounded scenario, causal mechanisms, finite payments and independent plans; content/mechanics tests. | **Partial.** Approved scene/person/creature art and independent multi-session playtest outstanding. |
| E — package/test independently | Bundled Node/SQLite, Windows/Linux installers and Apple Silicon Mac archive; automated installed-app checks pass on Windows/Linux. | **Partial.** Native Mac execution, clean personal-computer installation, eligible account and independent player use remain unverified. |
| F — release readiness | Compatibility, rights, security, backup behavior and acceptance gaps documented. | **Not release-approved.** No signing, notarization, license change, billing or public release. |

## Verification evidence

The development suite passes **144 tests** on Linux and Windows, with none skipped or failed. Coverage includes actual SQLite transactions and child-process crashes, account protocol fixtures, content/update isolation, action authority, combat/reactions/concentration, hidden information, independent plans, finite rewards and actual runtime pressure-mechanism/manual-save recovery. The alternate water route now has an accessible consenting guide, actual skiff/line/capacity checks, a durable crossing roll and a non-combat path; failed attempts consume fictional time without moving the party or rerolling. Local view/journal coverage is refreshed after accepted turns and on resume; coverage-write failures remain queued and are reported separately from accepted play. TypeScript checks and the production renderer build pass. Production dependency audit reports zero known vulnerabilities at this run.

Two Electron/Playwright harnesses use the real renderer, IPC, game service and SQLite store:

- Offline first run creates a campaign, inspects all seven panels without a turn, autosaves a speculative note without changing world knowledge, persists map zoom without movement, exports/imports through real IPC with native file dialogs stubbed, and resumes the exact imported campaign after restart.
- A clearly labeled synthetic provider processes an explicitly requested Second Wind with genuine local dice, spends once, updates all seven panels to revision 1, and preserves exact state/transcript across restart. This is not a real account or player session.

The cloud Linux environment denies Unix-domain sockets. Early local harness runs used a **test-only** TCP/headless mode that skipped Electron's native process-singleton acquisition. They proved UI/storage behavior, not production isolation: review discovered that Playwright's default also disabled Chromium's OS sandbox, despite the renderer preference being enabled. All final source/package harnesses now explicitly require `chromiumSandbox:true` and reject the `no-sandbox` switch. Native CI supplies the development sandbox helper and installs the Debian package before exercising its packaged executable. Production code has no singleton override or sandbox-disable flag; harnesses/providers are excluded from packages. The cloud environment also lacks protected OS keyring storage, so real account connection correctly fails closed.

Legacy read-only suites pass: runtime 152, rulesets 14, portability 11, adventure packages 21 and geography 8; connector bundle reproducibility also passes. These checks did not write or advance Valenthia. The source diff against the baseline is empty for protected campaign/runtime/rules/world/preparation paths.

### Native packages

Native evidence: [workflow run 48861241586](https://github.com/coolcop17409-wq/new-dnd-world-campaign/actions/runs/48861241586), source commit `f9416bac44326ab3c848ec62ae93df88ac7283e3` (source tree `eb1f2289363b3fb8d51d72c8e19c9ebc5cf484a6`). Subsequent documentation-only changes do not change that build's provenance.

| Platform | Built | Observed verification | Still unverified |
| --- | --- | --- | --- |
| Windows x64 | NSIS installer and portable ZIP | 144 tests, typecheck/build, sandbox-enabled source UI, silent installer execution, installed `app.asar` launch, all panels, local creation/notes/map preferences, export/import and exact restart | Real account; personal-computer trust prompts; signed distribution; upgrade/uninstall behavior; actual sessions |
| Linux x64 | Debian installer and portable ZIP | 144 tests, typecheck/build, sandbox-enabled source UI, actual Debian installation, installed `/opt/Solo DnD World/solo-dnd-world` launch, same offline panel/save/restart checks | Real account/system keyring; other distributions; upgrade/uninstall behavior; actual sessions |
| macOS Apple Silicon | App bundle ZIP cross-built on Linux | Archive CRC, expected bundle/executable, exact production source/content comparison and absence of test fixtures | Both native `macos-latest` and `macos-15-intel` jobs remain queued without execution. No native launch, DMG, sign-in, signing or notarization certified. |

All builds are unsigned; the Mac build is also unnotarized. Automated installers ran in disposable CI machines. File dialogs in executable tests select temporary paths through test stubs. These results are not another person's clean-computer acceptance or real-account play. No OS security feature was disabled to make the final native checks pass. The Windows hash/line-ending and platform path/signal test issues, and Linux screenshot timing issue, were fixed before the final run.

## Acceptance matrix

**Pass (fixture)** means automated synthetic campaign/provider inputs, not an actual eligible-account session. **Partial** identifies a remaining concrete test rather than treating implementation as proof.

| ID | Status | Evidence or remaining dependency |
| --- | --- | --- |
| A01 clean installation | Partial | Windows NSIS and Linux Debian install and installed-app checks pass in disposable native CI. Clean personal-computer trust/installation and Mac execution unverified; signing unavailable. |
| A02 eligible account/tool exchange | Blocked | Official adapter/protocol fixtures implemented; actual user consent and protected credentials required. |
| A03 permission/expiry/usage recovery | Pass (fixture); real unverified | Grant, refresh, revocation, network, usage, incomplete streams and preserved requests; no billing fallback. |
| A04 independent campaigns | Pass (fixture/UI) | Independent identity/state/notes/history; import creates separate copy. |
| A05 no personal GitHub writes | Pass (fixture) | Local writer; GET-only content client; no gameplay GitHub token/upload route. |
| A06 inspection read-only | Pass (fixture/UI) | All panels preserve revision; inspection never spends or moves. |
| A07 UI/chat action costs | Pass (fixture/UI) | Same GameService; genuine dice and one committed Second Wind spend; exact retry. |
| A08 stale/uncertain action | Pass (fixture) | Revision, target/range/components/equipment/resource validation before effects. |
| A09 interrupted dice | Pass (fixture) | Original receipts reused after interruption/model change; uncertain writes held without reroll. |
| A10 crash/storage interruption | Pass (fixture) | Real child process killed before/after commit; transaction failures and stable receipts. Hardware power loss untested. |
| A11 accepted retry | Pass (fixture) | Returns exact committed result without duplicate effects. |
| A12 combat resume | Pass (fixture) | Exact decision/initiative/HP/effects/reactions/positions/timers survive restart. Real combat unverified. |
| A13 common panel revision | Pass (fixture/UI) | All seven panels share revision 1/resource state after action and restart. |
| A14 speculative note | Pass (fixture/UI) | Separate note revisions; no world/NPC knowledge change. |
| A15 display-only map | Pass (fixture/UI) | Separate view preferences; tested zoom produces no movement/action/time. |
| A16 hidden information | Pass (fixture) | Allowlisted projection and separate public narrator exclude private motives, rationales, offers and offscene rolls. |
| A17 shared content updates | Pass (fixture) | Immutable GET/digests, explicit adoption for new campaigns; old embedded versions remain. Public feed not released. |
| A18 unavailable network | Pass (fixture/UI) | Offline references/notes work; missing/interrupted AI preserves state and pending action. |
| A19 portable restoration | Pass (fixture/UI) | Evidence, receipts, content, full conversation, notes/preferences; validation before insertion; no credentials. Separate-install test outstanding. |
| A20 storage/migration errors | Partial | Read-only/write-failure/damage/unknown schema tested; no real full device or prior-schema migration certified. |
| A21 competing writers | Partial | Competing database handles reject conflicts. Native app lock acquisition observed in Windows/Linux executable tests; competing live GUI windows not independently tested. |
| A22 legacy Valenthia | Pass (read-only regression) | Protected sources unchanged and legacy suites pass; no accepted play generated. |
| A23 long history | Pass (fixture) | Exact head/transcript restart; search beyond recent 1,000 entries; bounded model context with current state. Real long campaign unverified. |
| A24 independent several sessions | Unverified | Requires a player, eligible account, approved artwork and actual playtest. |

## Remaining release dependencies and limits

1. **Actual account gate:** On a desktop with protected credentials, an eligible user must authorize plan usage, discover models, complete streamed inference plus local tool return, restart, and exercise recovery. The route is officially documented; fixtures do not establish account/application eligibility. No ChatGPT website session, native history or Work credentials are imported.
2. **Native installation/signing:** Appropriate Windows signing and macOS signing/notarization credentials are needed for trusted distribution. Independently test installation, upgrades, uninstall/save preservation and reconnection. Do not disable OS security to bypass unsigned build warnings.
3. **Rights/artwork:** No software release license has been adopted; the package remains `UNLICENSED`. Owner confirmation is needed for software/setting distribution. SRD 5.1 attribution is included. Private atlas/portrait/scene assets and third-party catalogue material are not automatically redistributable. Approved scene/first-introduction art is missing; diagrams do not fulfill that policy.
4. **Actual play acceptance:** The starter is reviewed and mechanically tested, but no independent player has completed it. Conversation quality, multi-session pacing and the complete experience require real play before a release claim.

The alpha supports its two declared starters and bounded mechanics. Broader character creation, complete leveling, full illustrated atlases, estate/market simulation, software auto-update, additional scenarios and monetization are not implemented. Unsupported actions are disclosed rather than half-applied. Content adoption affects new campaigns, not prior accepted history. Storage failure between operation intent and durable result is held for evidence-based recovery rather than silently rerolled.

See [PLAYER_GUIDE.md](PLAYER_GUIDE.md), [ARCHITECTURE.md](ARCHITECTURE.md), [LOCAL_SAVE_FORMAT.md](LOCAL_SAVE_FORMAT.md), [ACCOUNT_CONNECTION.md](ACCOUNT_CONNECTION.md), and [content/RIGHTS.md](../content/RIGHTS.md).
