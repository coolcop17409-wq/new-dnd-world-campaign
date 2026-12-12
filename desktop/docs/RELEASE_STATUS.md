# Desktop alpha — implementation and verification

**December 11, 2026 · 0.3.1-alpha.1 · development review build, not a public release.**

Source: [draft PR #97](https://github.com/coolcop17409-wq/new-dnd-world-campaign/pull/97). Repository baseline: `3935fb4e31c8550e1b51ce298a759783cd250770`. Changes are confined to `desktop/`, its CI workflow, and a link in `application/README.md`. Valenthia's activation, writer, owner records, source pins, accepted history and pending decision are unchanged. No development test is accepted campaign play.

## Chat-only interaction and scene continuity update

Gameplay now uses ordinary chat exclusively. The seven side panels are informational: no cast, attack, equip, rest, quest, spending or separate dice controls. Clarifications and actual player roll faces stay in the conversation. Enter sends; Shift+Enter inserts a newline. Campaign creation, account settings, backups and private-note management remain app controls. The renderer bridge rejects structured gameplay commands and dice submissions, independently of the visible controls.

This fixes the reported North Quay failure. The prepared opening can disclose the woman at the nearby workshop frontage without moving her. An explicit approach follows the existing five-minute route before conversation; testimony and an offer require actual presence. An offer is not automatically accepted. A blocked attempt displays the current clarification rather than repeating a stale scene question.

New requests bind actual player wording to public identities and supported mechanics. A separate bounded interpretation pass can extract intent, but cannot choose hidden targets, spend unrequested resources, invent rolls or waive the rules. Missing choices are asked in chat. Legacy pending requests preserve their original tool receipts; new turns in old saves use the new interpretation without rewriting content, history or character data.

The compatibility check uses the actual 0.3 production source tree to reproduce the failed approach, then reopens and continues its save with 0.3.1. It verifies the complete original payload unchanged on reopen, exact old events/content/transcript, five-minute travel, no NPC relocation, no automatic quest acceptance or resource spend, stable retries and exact portable restore. This is synthetic save compatibility, not an in-place installer upgrade on the owner's PC.

The owner has reported successful PC installation, character creation and live DM responses on 0.3.0. The reported action failure is evidence of a real defect, not a failed sign-in. The corrected 0.3.1 flow still needs confirmation with that actual account and save. Automated dialogue tests use labeled synthetic providers; they do not establish live model behavior. The app offers a chat-style interface, not ChatGPT website history, memory or connector parity.

Local verification passes 473 automated tests, TypeScript and the production renderer build. The affected intent/runtime regressions were rerun after the final rest-context correction. All four real Electron source UI flows pass, including the exact reported dialogue, read-only panels, chat dice, custom creation, backups and restart. The restricted cloud harness explicitly records its test-only singleton override and keeps the Chromium sandbox enabled; native builds verify production singleton behavior separately. An intermittent pre-window cloud harness timeout was not reproduced by the final successful runs or startup diagnostic and is not evidence of a production failure.

The final removed-control comparison also checks the previously available choices: receiving an actual NPC offer, explicit group/motionless resting and Hit Dice spending, multiclass Hit Dice recovery and agreed escorts remain reachable through chat. Those bindings use the existing resolvers; NPC agreement, resource eligibility and rest duration remain validated.

### Current 0.3.1 Windows verification

The frozen build is commit `f7697c20f1495b1c88079ad5d03d2592b69055a2`, tree `db55ba3ea38a3d59f4e7f828671ac1716c33f3e1`. Windows job `150412547871` in [workflow run 48907043826](https://github.com/coolcop17409-wq/new-dnd-world-campaign/actions/runs/48907043826) passed **476 tests**, with zero failures, skips or cancellations, plus TypeScript/build, all four native source UI flows, NSIS installation and installed packaged-app creation/reference-panel/export/import/restart checks. The final native count includes the last added boundary tests after the earlier local 473-test run.

Both downloaded artifact digests and sizes match the GitHub API; all archive CRC checks pass. All 47 production source/content/renderer files in the portable `app.asar` match the frozen build exactly, and no campaign save, credential or test harness is packaged. Installer execution and installed launch are verified separately; the installed `app.asar` was not independently hashed. Native checks preserve Chromium sandbox, context isolation and the production singleton. These use isolated synthetic campaigns/providers, not the owner's real account or an in-place upgrade of that PC. The installer remains unsigned. Later report-only commits do not change this build's provenance.

Historical 0.3/0.2/0.1 platform evidence below does not certify other 0.3.1 executables. This fix does not implement every 2014 spell, feature or generic item effect, nor routes to every atlas entry; existing unsupported mechanics remain explicit internal limitations.

## Previous 0.3 homebrew and source import update

This update adds three selectable settings: Martial Points, linked Homebrew rest & recovery, and revival. The linked choice combines weighted resting, dawn recharge on qualifying Long Rests and species Long Rest features on Short Rests. Individual recovery counters remain intact. Existing-campaign changes use a reviewed, backed-up administrative receipt; they do not become gameplay events.

A verified read-only source importer preserves the exact Valenthia pause, all original accepted evidence, detailed owners, selected rules and character exceptions. It creates an independent SQLite campaign; no live writer or source record is edited. Imported original files are immutable, content-addressed objects stored once and included once in portable saves. Mutable state is separate, and local accepted turns remain on the existing evidence chain.

The local domain adapter keeps companions, directed relationships, holder-specific knowledge, estate balances/obligations, stock and independent scheme cursors. Due reviews are tied to actual fictional time, pinned source evidence and durable RNG. Domain tools cannot spend V’s resources, manufacture standing mandates or reveal remote private results. Player panels receive explicit disclosures and current companion sheets.

The final integrated local suite passed **381 tests**, with none failed or skipped, plus TypeScript and the production renderer build. Coverage includes 324 combinations of legacy and explicit rest settings compared across the UI and runtime, source-reference and inventory safeguards. A real Electron import through the native file-picker interface verified the exact source pause and counters, unknown HP preservation, private-plan exclusion, all panels, the approved PNG, portable restore and exact restart. Synthetic provider fixtures separately verify manual dice, rest/recharge, revival costs and failure, local domain checks and interruption recovery. No fixture is accepted Valenthia play or evidence of a live ChatGPT account session.

The actual source archive contains 1,593 current source files, 681 immutable originals, seven historical baseline owner versions, 329 known atlas entries and the supplied official world map. A source-backed initialization, no-change synthetic response, export, reopen and independent restore were verified without advancing its source head. The deliverable campaign has zero new turns and no synthetic transcript. Historical 0.1 compatibility and source-object crash/corruption tests pass; see SOURCE_STORAGE_AUDIT.md. Native 0.3 executable results are recorded after the build checks; historical 0.2/0.1 results below are not proof for the new executable.

**Internal remaining mechanics:** The complete MP catalogue is preserved, but Figure It Out is the supported spending resolver; other exploits remain reference-only until their exact effects are implemented. The source scene supports an actual survey and separately chosen bypass; giant-spider poison/web combat is not automated. Revival requires a source-grounded eligible opportunity and explicit costs, not a generic resurrection button. Broader prepared spell effects, all estate production/shipment/capacity/tax workflows, calendar-dawn scheduling with the rest group off and ongoing level-up remain implementation work. These are not external account blockers.

**Verification at the original 0.3 build:** Automated account fixtures did not prove a personal account session. The owner subsequently reported PC installation, character creation and live DM replies, as noted above. Signing/notarization, corrected live action resolution, installer upgrade preservation and independent multi-session play remain unverified. Existing approved images are included only where supplied; other external artwork remains referenced.

### Previous 0.3 native package verification

The final production build is commit `3cd5d4821840ad435d63a07fa8510b550c67e4bb`, tree `b229c158dd75aac5e07549d4d1bb153c37530734`. Native evidence comes from individual jobs in [workflow run 48886468835](https://github.com/coolcop17409-wq/new-dnd-world-campaign/actions/runs/48886468835); the queued Apple Silicon job does not count as execution. Later report-only commits do not change the build provenance.

| Platform | Observed verification | Remaining platform limits |
| --- | --- | --- |
| Windows x64 | Job `150341478107`: 381 tests, typecheck/build, native source UI, NSIS installation, installed packaged executable, custom creator and linked homebrew settings, export/import and exact restart | Unsigned; personal-computer trust, installation/upgrade/uninstall and real-account play unverified |
| Linux x64 | Job `150341478577`: 381 tests, typecheck/build, native source UI, Debian installation and installed packaged executable with the same creator/settings/save/restart checks | Other distributions, protected system keyring/account use and personal-computer acceptance unverified |
| macOS Intel | Job `150341478804`: 381 tests, typecheck/build, native source UI and actual packaged app launch, creator/linked settings, save restoration and restart | App bundle execution verified; DMG installation, clean personal-computer trust, signing/notarization and real-account play unverified |
| macOS Apple Silicon | Rebuilt archive CRC, ARM64 executable, all 14 framework links and exact 44 production source/content/UI files verified against the final build | Native runner unassigned; no native launch, UI, installation, account, signing or notarization proof |

All observed native UI checks keep the Chromium sandbox enabled and verify production singleton acquisition and renderer context isolation. The native source harness separately verifies manual dice and one-time MP spending with a synthetic provider; that provider and test harness are excluded from the downloadable application. File dialogs select temporary paths through test stubs. These are disposable CI checks, not another person's independent playtest. Package reports record artifact hashes and exact production-file comparisons. The imported Valenthia archive and private campaign save are delivered separately and are never included in the application packages.

## Implemented scope

The Electron application includes integrated chat and seven panels: character/skills, inventory, spells/features, available actions, atlas, notes/journal, and scene map. Its privileged main process owns a separate SQLite campaign writer, an official ChatGPT account adapter, local game tools and a verified read-only GitHub content cache. No personal campaign, transcript or credential is written to GitHub.

New campaigns have independent identities, custom character choices or optional presets, pinned content, notes, history, discoveries, relationships, resources and pending requests. The store atomically saves accepted evidence and state, independently reads it back, persists genuine dice receipts, refuses stale/duplicate changes, and exports/imports portable backups without account credentials. Unknown schemas are rejected; future migrations require a verified backup. Notes, map preferences and content maintenance do not advance play.

The prepared Orsaven starter, **Glass Below the Water**, has six connected chapters, two level-three characters, eight named NPCs, finite rewards, independent fictional-time plans, threats, routes and a consequential pressure mechanism. The bounded runtime implements actions, spells, combat/reactions, rests, resource limits, player-owned or explicitly delegated dice, quest terms, transfers, escorts, relationships and causal hazards. This is preparation intended for several sessions; no real sessions are claimed.

The atlas has 163 public directory entries, canonical Orsaven geometry and original exact tactical diagrams. It is a limited public subset, not the complete illustrated atlas. Valenthia's personal history and private owner records are excluded.

## Phase gates

| Brief phase | Implementation and evidence | Gate status |
| --- | --- | --- |
| A — inspect/connect | Current repository inspected; runnable shell; documented OAuth/PKCE/JWT/refresh, actual-account model discovery and Responses adapter. Cryptographic/streaming fixtures pass. | **Partial.** Owner reports live DM replies; corrected action flow and account recovery need real-session verification. |
| B — persistence/turn loop | SQLite writer, genuine RNG receipts, evidence/readback, retries, chat roll continuation, model-change recovery, import/export and crash tests. | **Pass in automated fixtures.** Corrected actual-account gameplay remains unverified. |
| C — requested panels | All panels share one accepted projection and are informational. Chat alone submits gameplay through validation/commit. Real renderer/IPC/SQLite tests cover reading, notes, map preferences, chat spending and restart. | **Automated desktop pass**, subject to platform evidence for each build. |
| D — playable starter | Reviewed bounded scenario, causal mechanisms, finite payments and independent plans; content/mechanics tests. | **Partial.** Approved scene/person/creature art and independent multi-session playtest outstanding. |
| E — package/test independently | Bundled Node/SQLite, Windows/Linux installers and both Mac archives; installed-app checks pass on Windows/Linux and native packaged-app checks pass on Intel Mac for the recorded builds. | **Partial.** Owner reports PC installation/use of 0.3.0; native Apple Silicon execution, corrected live play and installer upgrade remain unverified. |
| F — release readiness | Compatibility, rights, security, backup behavior and acceptance gaps documented. | **Not release-approved.** No signing, notarization, license change, billing or public release. |

## Character creator update

Begin campaign now opens a custom 2014-era creator. The original two presets remain shortcuts. Source-specific choices cover all 13 classes, subclasses, published player species, backgrounds, feats, equipment, spells and class decisions. The owner-selected species policy excludes changelings and options granting a flying speed, including later racial flight. Setting-book options are available without inventing setting membership or prior history; mechanical prerequisites still apply. NPC-only monster templates, Unearthed Arcana and 2024 rules are not published 2014 player options.

The main-process compiler validates choices and derives the initial sheet. It supports levels 1–20, explicit multiclass order, standard array, 27-point buy, reported scores and HP rolls, fixed HP, proficiencies, ASIs/feats, class choices, source equipment packages or reported starting wealth, and per-class spell selections. The creation catalogue is independently hashed. Selected facts, source references and choices are saved; the entire catalogue is not repeated in every turn. Old saves do not recompile on import or resume.

Catalogue breadth is not full combat automation. Many selected features and spells remain source-reference cards with explicit unsupported effects; the bounded action resolver must not silently invent them. The starter remains prepared for level three. Initial higher-level creation does not implement ongoing level-up or encounter scaling.

### Previous 0.2 verification

The complete local suite passes **259 tests**, with none failed or skipped. TypeScript and the production renderer build pass. This includes 65 representative class/level builds across all 13 classes, plus an actual-catalogue sweep of all 231 permitted species at levels one and five and all 113 background packages (575 fixture builds). Additional cases cover known-spell learning limits, subclass schools, spell grants and replacements, required feat choices, racial and earned-level prerequisites, custom backgrounds/origins, actual reported HP/wealth faces, and multiclass spell/Hit Die pools.

An independent historical compatibility check used the actual 0.1 source tree `9909ea5054d56fe704cfe61e477eb9e51376dfa1`: its writer created a synthetic accepted turn, notes and preferences. Version 0.2 reopened the database with the entire exported payload unchanged, imported a separate copy, continued revision 1 to 2, preserved the original evidence chain and retried without duplicate effects. This is synthetic save compatibility, not a personal-computer installer upgrade test.

The Electron creator test uses real controls and the privileged compiler: custom creation by default, required choices, source search, package equipment, manual HP, custom background and origin, a multiclass/spell/feat draft, cancellation without changing an existing campaign, and exact export/import/restart. It verifies visible footer controls at 1400×1000, 1366×768 and 780×700. The original preset and synthetic turn tests also pass. Local execution uses the documented cloud singleton harness with Chromium's sandbox enabled; it does not prove the production singleton or real account. The same creator test is included in native packaged-executable checks.

Native 0.2 Windows and Linux packages passed [workflow run 48874776306](https://github.com/coolcop17409-wq/new-dnd-world-campaign/actions/runs/48874776306), built from commit `4f14566a5118cb5ab571acd5364cb5cad57e1d01`, tree `00c6995a916305969ef9b8f9e2db4e914ba31278`. The NSIS and Debian installers were actually installed; their installed executables loaded `app.asar`, kept the Chromium sandbox enabled, and passed preset/custom creation, panel, backup/import and exact restart tests. The custom flow also exercises reported HP, custom background/origin and an uncommitted multiclass/spell/feat draft. Native singleton acquisition is observed; file dialogs select temporary paths through test stubs. All 33 packaged production source/content/UI files match the reviewed local build, and no campaign database or test harness is packaged.

The Apple Silicon archive was cross-built, passed ZIP CRC checks, retained its application/framework links, and matched the same 33 production files. Native Intel Mac execution reached unit tests and exposed four test-fixture failures caused by macOS's system temporary-directory alias. The fixtures now resolve their own temporary roots; production path protections remain unchanged. The focused 13 tests pass locally. That test-only fix is commit `edbcecef7100ae614ff02621b808c0476afe501f`, tree `4ed3f525a40a0c5423634e89a655e762bab7846e`. The native Intel Mac job in [rerun 48875794600](https://github.com/coolcop17409-wq/new-dnd-world-campaign/actions/runs/48875794600) now passes all 259 tests, renderer checks, packaging and the sandbox-enabled packaged-app creator/export/import/restart flow. Its app bundle was launched directly from the native build; installation through its DMG was not tested. Apple Silicon native execution remains queued. Apple Silicon launch, clean personal-computer installation, signing and notarization remain unverified. The earlier 0.1 evidence below remains historical. Download metadata records each exact build source and separates later test/documentation changes.

### Catalogue and remaining scope

The hashed creation package contains 13 classes, 124 subclass options, 231 permitted species/source variants, 113 backgrounds, 108 feats, 525 spells, 566 equipment records and 520 feature options from 45 sources. Counts include printed-source variants, not unique species. [Catalogue provenance](CHARACTER_CATALOG_PROVENANCE.md) records exact coverage and the digest.

This update completes the broader creation flow, not universal 2014 gameplay automation. Reference-only class/feat/spell effects, some passive/conditional modifiers, companion operation, infusion application, armor donning/doffing and explicit casting-hand/mount changes remain internal implementation work. Selected companion definitions do not create an owned creature or a past summoning; learned infusion formulas do not manufacture items. Supported resolvers reject unsupported casts/effects where identified. Real-account access, native-platform evidence, signing and independent play acceptance remain separate gates.

## Previous 0.1 verification evidence

The development suite passes **144 tests** on Linux and Windows, with none skipped or failed. Coverage includes actual SQLite transactions and child-process crashes, account protocol fixtures, content/update isolation, action authority, combat/reactions/concentration, hidden information, independent plans, finite rewards and actual runtime pressure-mechanism/manual-save recovery. The alternate water route now has an accessible consenting guide, actual skiff/line/capacity checks, a durable crossing roll and a non-combat path; failed attempts consume fictional time without moving the party or rerolling. Local view/journal coverage is refreshed after accepted turns and on resume; coverage-write failures remain queued and are reported separately from accepted play. TypeScript checks and the production renderer build pass. Production dependency audit reports zero known vulnerabilities at this run.

Two Electron/Playwright harnesses use the real renderer, IPC, game service and SQLite store:

- Offline first run creates a campaign, inspects all seven panels without a turn, autosaves a speculative note without changing world knowledge, persists map zoom without movement, exports/imports through real IPC with native file dialogs stubbed, and resumes the exact imported campaign after restart.
- A clearly labeled synthetic provider processes an explicitly requested Second Wind with genuine local dice, spends once, updates all seven panels to revision 1, and preserves exact state/transcript across restart. This is not a real account or player session.

The cloud Linux environment denies Unix-domain sockets. Early local harness runs used a **test-only** TCP/headless mode that skipped Electron's native process-singleton acquisition. They proved UI/storage behavior, not production isolation: review discovered that Playwright's default also disabled Chromium's OS sandbox, despite the renderer preference being enabled. All final source/package harnesses now explicitly require `chromiumSandbox:true` and reject the `no-sandbox` switch. Native CI supplies the development sandbox helper and installs the Debian package before exercising its packaged executable. Production code has no singleton override or sandbox-disable flag; harnesses/providers are excluded from packages. The cloud environment also lacks protected OS keyring storage, so real account connection correctly fails closed.

Legacy read-only suites pass: runtime 152, rulesets 14, portability 11, adventure packages 21 and geography 8; connector bundle reproducibility also passes. These checks did not write or advance Valenthia. The source diff against the baseline is empty for protected campaign/runtime/rules/world/preparation paths.

### Previous 0.1 native packages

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
| A01 clean installation | Partial | Windows NSIS and Linux Debian install and installed-app checks pass in disposable native CI; Intel Mac packaged-app execution passes. Apple Silicon execution, Mac DMG installation and clean personal-computer trust/installation are unverified; signing unavailable. |
| A02 eligible account/tool exchange | Partial | Official adapter/protocol fixtures pass; owner reports live DM replies on PC. Corrected 0.3.1 local tool resolution and recovery need actual-account confirmation. |
| A03 permission/expiry/usage recovery | Pass (fixture); real unverified | Grant, refresh, revocation, network, usage, incomplete streams and preserved requests; no billing fallback. |
| A04 independent campaigns | Pass (fixture/UI) | Independent identity/state/notes/history; import creates separate copy. |
| A05 no personal GitHub writes | Pass (fixture) | Local writer; GET-only content client; no gameplay GitHub token/upload route. |
| A06 inspection read-only | Pass (fixture/UI) | All panels preserve revision; inspection never spends or moves. |
| A07 chat action costs | Pass (fixture/UI) | Chat-only public bridge; genuine dice, one committed resource spend and exact retry. Panels cannot submit actions. |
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

1. **Actual account verification:** The owner has reported live DM replies on PC. Verify the corrected 0.3.1 action/tool exchange, restart and recovery with that account; synthetic fixtures do not prove those behaviors. No ChatGPT website session, native history or Work credentials are imported.
2. **Native installation/signing:** Appropriate Windows signing and macOS signing/notarization credentials are needed for trusted distribution. Independently test installation, upgrades, uninstall/save preservation and reconnection. Do not disable OS security to bypass unsigned build warnings.
3. **Rights/artwork:** No software release license has been adopted; the package remains `UNLICENSED`. Owner confirmation is needed for software/setting distribution. SRD 5.1 attribution is included. Private atlas/portrait/scene assets and third-party catalogue material are not automatically redistributable. Approved scene/first-introduction art is missing; diagrams do not fulfill that policy.
4. **Actual play acceptance:** The starter is reviewed and mechanically tested, but no independent player has completed it. Conversation quality, multi-session pacing and the complete experience require real play before a release claim.

The alpha supports custom character creation and its two original presets with bounded play mechanics. Complete ongoing leveling, automatic resolution of every selected feature/spell, full illustrated atlases, estate/market simulation, software auto-update, additional scenarios and monetization are not implemented. Unsupported actions are disclosed rather than half-applied. Content adoption affects new campaigns, not prior accepted history. Storage failure between operation intent and durable result is held for evidence-based recovery rather than silently rerolled.

See [PLAYER_GUIDE.md](PLAYER_GUIDE.md), [ARCHITECTURE.md](ARCHITECTURE.md), [LOCAL_SAVE_FORMAT.md](LOCAL_SAVE_FORMAT.md), [ACCOUNT_CONNECTION.md](ACCOUNT_CONNECTION.md), and [content/RIGHTS.md](../content/RIGHTS.md).
