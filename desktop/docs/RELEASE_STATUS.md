# Desktop 0.7.0-alpha.39 · Local Windows candidate

## Advancement through level 15

The DM evaluates what changed and how difficult it was to achieve. The app checks the evidence and credits each distinct result once. Clever solutions, rescues and negotiations count. The player can take another path through the opening and still earn the next level.

The first safe pause brings an offer. Ask about progress to hear which accomplishments mattered and what sort of challenge remains. Existing saves keep their current level and any recorded awards. New tracking begins with the next played result. See the [player guide](PLAYER_GUIDE.md#milestone-leveling).

## Alpha.38

## Combat and campaign opening

On a verified turn, a precise command such as “I take Dodge and end my turn” can run through the local calculator before the first DM response. The app records each step and checks the current actor, action cost and prior result. An unsuccessful stand cannot trigger conditional Dodge. Unclear instructions, held decisions and unsupported combat situations stay with the DM. Imported campaigns keep their own rule checks. The early strike path is restricted to locally created characters.

ChatGPT still chooses independent tactics and writes the reply. A Scout, Manticore, Bandit Captain, Unicorn, Dryad or Mage can use a checked close-range attack sequence when its sheet and circumstances match. The Shadow calculator requires an explicit lighting ruling. A target with Strength 4 or lower needs separate adjudication before rolling. A completed rest restores a locally tracked Strength reduction. Complex transformations and unresolved consequences still require review.

For new local encounters, the DM can choose checked attacks for a Swarm of Rats, Imp, Wight, Mimic, Hell Hound, Ochre Jelly, Couatl, Giant Constrictor Snake, Green Dragon Wyrmling and Young White Dragon. These options cover individual moves. Other tactics, special abilities and disputed sources can still require DM review. A white dragon's cold cone uses one damage roll and a Constitution save for each target. Dodge affects eligible Dexterity saves. The green wyrmling's poison cone still needs review because the bundled save fields and description disagree.

On an eligible unarmed hit against a creature with damaging contact, the attack is final. If Absorb Elements is available, the app holds the actual incoming damage until the player picks a slot or declines. Reopening that decision keeps the original roll. This covers the supported contact reactions in locally created campaigns. It does not enable every spell trigger.

A truncated DM response can get one replacement within the same timeout for specific stream and server interruptions. Completed tools and existing dice keep their original request identity. Cancellation, refusal and account limits do not trigger a replacement. If a check lacks a recorded outcome, the app asks the DM to finish the check using its existing die. A failed recovery leaves the request pending.

Opening a long save checks each committed state against the accepted event and reuses that encoding for the payload hash. The existing save schema, export size limit and content checks remain in effect. See the [Windows verification report](../release/Alpha.38/Verification.md) for measurements and outstanding limits.

## Alpha.37

## Level 1–8 testing and character fixes

Druids can choose their starting focus again. A first level in Ranger or Paladin no longer reduces the spell slots of another class that already has Spellcasting. Spell Sniper only offers spell lists with eligible attack cantrips. Saved list IDs stay the same.

Expanded spell lists from backgrounds and ancestry now apply to each eligible class at its own casting rank. The two Wizard schools with access to Dunamancy can choose their source spells. Players still need to learn or prepare the spells. A Lore Bard choosing Additional Magical Secrets sees eligible Strixhaven spells too.

Named weapon proficiencies include the singular equipment names on new sheets. The DM can choose Sneak Attack for an eligible Rogue recruit. A verified ordinary melee weapon can now resolve the applicable physical resistance or immunity, including the combined weapon and Sneak Attack dice. Ordinary unarmed strikes use the same physical defenses. A Monk with Ki-Empowered Strikes bypasses nonmagical resistance and immunity starting at level 6. On a close melee hit, six verified creature profiles can inflict contact damage on the attacker. The engine checks the creature’s own dice separately from the attack. Unknown equipment, possible corrosion or an open Absorb Elements choice need separate adjudication.

Dash and Disengage now have separate commands for the ordinary action, a Rogue’s Cunning Action and a Monk’s Step of the Wind. The Monk’s option spends one ki and records double jump distance for the turn. Walking out of a visible enemy’s reach pauses for a possible opportunity attack unless the enemy cannot react or Disengage applies.

Characters can drop prone on verified level ground without spending movement. Standing from prone requires a positive speed. An explicit order to stand and then Dodge can use the completed stand in the same turn. Dismounting rounds half speed down for new actions.

Local encounters now check a verified Gibbering Mouther’s start-of-turn saves before player and recruit actions. When Gibbering compels movement, the app records the direction and takes only verified steps, pausing before hazards and possible reactions. When a single verified mouther can bite during that movement, the DM chooses whether to react. The local engine handles the bite and any knockdown save, then checks the rest of the route. For a compelled melee attack on an ordinary five-foot grid, the app can select the target while leaving a weapon choice to the player. Complex reach and multiple threats need separate adjudication. The map charges for affected ground. The DM also gets a reminder to check Petrifying Gaze and leave the choice of looking away to the player. The basilisk can choose whether to use the gaze.

On a locally built Paladin, Aura of Protection contributes to local combat saves from level 6 while conscious. The effect uses range to allies and the highest qualifying bonus. The base modifiers on the sheet stay unchanged. The original Beast Master companion selection now carries its own reference card beside the chosen beast.

In a crowd the DM can look up people by ID when their sheets no longer fit in the conversation. Combatants and actors with conditions or active effects stay in the immediate context.

Opening a long campaign now looks up each recorded roll or action by both request and operation ID. The app still checks the complete saved event chain and the match between the state, conversation, and accepted requests. The save format stays the same.

The [isolated testing guide](action-coverage/Running.md) explains the coverage reports and remaining limits. Existing campaigns stay at their current decision when opened.

## Dismount, Hide and attack

Dismounting costs half the character's speed. A rogue can use Cunning Action to Hide from a specific observer behind verified concealment. The engine charges the bonus action even on a failed check. A successful Hide gives the first attack against that observer advantage, subject to normal disadvantage. The attack reveals the character on a hit or a miss.

If the DM paused for confirmation after rolling Stealth, confirm the held Hide and name the intended attack. The app checks the original die, observer and positions before using the recorded result. Opening a save does not spend actions or advance combat.

## Conditional combat plans

ChatGPT chooses the intentions, explicit fallback targets, timing and resource use. The local engine checks initiative, costs and live conditions before each order. A checked approach stops if it cannot reach the selected target safely. An explicit chase can instead spend the action on Dash. An unplanned situation returns to the DM. Player choices and optional reactions remain player decisions.

The combat context includes ranges, sight, cover, recent conversation and companion preferences. A narrower set of unambiguous player commands can be checked locally. Every command retains its review evidence. Uncertain instructions still get a separate review. A post-combat report records changed resources without granting loot. Final narration follows actual outcomes.

New local options include verified cone breaths and recharge, Shield for named recruits, slot scaling, selected area spells, repeat saves, movement effects and ongoing concentration. Unsupported combinations, unknown defenses and missing sheet information use full adjudication.


## Local combat

The DM can send independent tactics together. The app checks each step against the latest initiative, action costs and target, preserving the results before a decision or interruption. The player's end-turn action still requires authorization. The DM chooses the route and narrates after the rolls.

Fenar can enter her ten-minute Rage and choose claws, bite or tail. Her current sheet provides the Insignia bonus. Bite heals once on her own turn below half HP. The DM can reserve a Tail defense against a hit within ten feet. A recruited barbarian has the separate basic Rage for ordinary 2014 play. Special effects, exceptions and unsupported choices still go through the full DM process.

Healing Word, Cure Wounds, Magic Missile and Spiritual Weapon use verified companion sheets and base slots. The DM chooses targets, healing recipients and movement waypoints. Walking checks movement cost, terrain, obstructions, occupancy and possible opportunity attacks. Complex routes and uncertain effects require adjudication.

## Companion turns

ChatGPT chooses whether to burst a web with a Strength check or attack the webbing. A successful early cut preserves the next attack. The DM sees the result before deciding where to move, what to attack or whether to spend a bonus action. The app keeps the remaining HP of damaged webbing.

The verified imported Longtooth sheet supports Double-Claw Rend, including the greataxe draw, optional Reckless Attack, Shift and a fang strike. The Insignia bonus applies only to the fangs. The app preserves higher temporary HP, tracks exposure until the next turn and checks the remaining Shift uses. Changes to source gear, an active Rage or an uncertain defense require the full DM procedure.

A giant spider can descend on a verified climbable surface. The app keeps map elevation in feet and checks reach after movement. Horizontal movement alone preserves the current height.

## Combat and companions

The DM chooses tactics and targets. The app can resolve a standard NPC attack from a verified sheet in one request, including dice, costs, damage and the end of that turn. This covers equipped companion weapons, Extra Attack against one enemy, Fire Bolt, Eldritch Blast, Toll the Dead and the giant spider’s Bite and Web. The player still chooses whether to cast Shield. Movement, unusual effects and other discretionary reactions use the full DM process. Combat lengths vary with the number of decisions, rolls and lookups.

A new companion cannot share any of the hero’s classes. This includes a one-level multiclass choice. The filter applies to first meetings and leaves established relationships intact. Existing imported campaigns keep their own party.

## Earlier solo play work

Quick start pairs an editable level-one fighter, rogue or wizard with any of the three opening stories. Character checks and explicit approval still apply. Full creation and the story interview remain available. Campaign creation, the sheet and Catch up work locally. Sending a turn or an out-of-character question to the AI DM requires ChatGPT.

Short companion replies in imported games can use a single verified scene. Immutable source validation is reused within an individual read or turn. The DM can group adjacent independent NPC turns in order and must stop at player decisions and reaction windows. The composer shows known initiative, resources and editable move drafts. Numeric dice tables backed by saved public rolls can be expanded. Prices and choices remain visible.

The journal separates commitments, offers, deferred matters and history from records with uncertain outcomes. Optional questions and side-story prompts only prepare drafts. The DM checks each location and the campaign's existing commitments before introducing anything new. These prompts add no automatic events or rewards.

## Earlier adventure work

The DM now has specific guidance for ordinary life, meaningful danger, earned shortcuts, lasting consequences and companions’ independent plans. Quest preparation separates early success from walking away. These changes leave character rules, dice, payments, milestones and existing play intact.

City and regional excerpts come from the selected adventure. Each reusable pattern gets its own entry. Shared release 3 provides the detailed city notes. Campaigns pinned to older editions retain those sources and receive general guidance when a note is absent. Imported campaigns keep their own quest records and local cast. A long record that cannot fit is flagged for a complete read before the DM relies on it.

Windows checks use isolated profiles. See the verification record alongside the installer for test results and limitations.

## Alpha.28 reader

World history introduces the Convergence, the three continents and the calendar before explaining the causes and consequences of 35 events. Races & politics describes how each society governs and how its history affects residents. All 14 stories include a visible historical note and a link to the event or society behind the story. The original adventure definitions and campaign save format are unchanged.

## Alpha.27 estates and background AI

Local campaigns register completed purchases and grants in the same turn as the deed. The Estates review follows the title and any existing operations. Unstaffed holdings wait for verified operating terms. Background AI starts when the active campaign is connected to an available ChatGPT model. Turning it off for a save persists across reconnects.

## Alpha.26 reader

The mountain kingdoms entry in Races & politics now covers the gold and shield dwarves of Aundar, Kheldorn and Talveren. The change affects only the reader.

## Alpha.25 reader

World history now presents seven eras with approximate dates. Open Races & politics from the reader to explore the public history of the peoples and states, search for a community and return to the timeline. The reader includes revised editions of all fourteen stories and their notes. The map keeps regional views. Older Selwick bookmarks open on mainland Namarra. The original campaign definitions and save format remain unchanged.

## Alpha.24 verification

The companion data sent to the renderer now applies the same resource filter as the party sheet when opening historical Valenthia backups. Original sheets retain their archived counters. The source exporter verifies Git objects in batches. Migration evidence and private backups stay outside the repository.

## Alpha.23 verification

All five signed-in background reviews completed on a fresh Valenthia copy at Day 462, 11:00. Alpha.23 reconciled seven estates, 69 open orders and 18 unpaid balances. The quest and maintenance checks preserved the status of accepted work while distinguishing deferred travel. The atlas named both known records in a nonlocal conflict and left their identity unresolved. The shop review found no work due. See [Campaign automation](CAMPAIGN_AUTOMATION.md) for operating limits.

The Windows ZIP passed a restart, local recheck and portable save round trip. All five private drafts remained readable. No turn, journal entry, payment, new knowledge or clock change occurred. The restored copy required separate consent and made zero AI requests. A separate offline upgrade test rejected the earlier conflicting proposal, retained daily limits and retired earlier drafts from the DM context.

All 1,200 automated tests passed. The unsigned x64 installer and ZIP contain matching executable and application payloads. These results cover local preparation. The hosted atlas and maintenance reports still have incomplete checks, and the local import flags limited coverage of estate operations and knowledge. The hosted campaign and its schedules are unchanged. This run did not repeat a full migration or authorize a live cutover.

The local release folder keeps one version. Earlier package paths in the dated entries below describe prior releases. Their checksums and reports remain in the archive.

# Desktop 0.7.0-alpha.22 · Local Windows candidate

Long combat requests can resolve multiple participants in one submission. The default allowance renews when the staged encounter, initiative position, round or action budget changes. An unchanged fight still stops after 24 fresh model responses without progress. A single request remains bounded by 96 model responses and 512 tool calls. Explicit caller limits, cancellation, player decisions and the single guarded save still apply.

All 1,197 automated tests passed. A 45-response test completed in one submission. Two previously interrupted combat requests with 31 and 25 responses also completed without manual Retry in recorded offline tests. A separate simulated disconnect after response 25 resumed with six responses left and kept all 100 prior records intact. The unsigned Windows installer and ZIP contain the same application. The previous release is in `desktop/release/Archive/valenthia-alpha21/`.

# Desktop 0.7.0-alpha.21 · Local Windows candidate

Alpha.21 passes the scout's independent agreement and the survey duration to the permission check. A separate decision is still required to travel on a verified route. Existing recorded decisions retain their original meaning on retry. All 1,194 automated tests passed. The signed-in scouting retest correctly left horse clearance unresolved on a failed check and kept the party at the original location.

Alpha.20 combined world-year automation and Valenthia inventory changes from both alpha.19 builds. Its 1,192 tests passed, but a signed-in survey exposed the missing agreement. Its installer and ZIP are archived in `desktop/release/Archive/valenthia-alpha20/`. A long combat continuation reached the per-attempt processing limit. Retry recovered it with every previous result intact.

The local installer and ZIP are unsigned. Look in `desktop/release/Current/` for those files and the checksums. Earlier builds retain their original folder names in `desktop/release/Archive/`. Keep campaign saves and private migration inputs outside the repository. This release does not change who writes the live campaign.

## Desktop development · First steps

New campaigns begin with a player-built level 1 character in Brackenfold, Dunwall or mainland Selwick. World history and fourteen stories are available beside Settings. The optional character interview and approved connections can change the opening and later play. The player reviews the starting scene before creation and can decline the adventure.

Existing North Quay and regional saves keep their own opening editions. Source campaign imports remain independent local copies. See the [player guide](PLAYER_GUIDE.md) for creation and import instructions.

The Windows development build passed isolated desktop, regional and recovery checks. First-time reading, unscripted narration and encounter balance still need human playtesting.

## Earlier releases

# Desktop 0.7.0-alpha.11 - private testing

In the Alpha 10 live trial the DM remembered the fighter’s remaining HP and next action after a brown bear’s Multiattack. A separate three-week journey exposed a recap error. The dice check interpreted the final zero in d100 as a roll. The player received only a correction. This update treats the die size as a whole, still checks reported faces and requests a complete replacement answer. An interrupted rest on a journey leaves a dated record for future recaps. The game does not infer missing past events.

# Desktop 0.7.0-alpha.10 — private testing

See [the Alpha 10 trial](ALPHA10_TRIAL.md) for supported enemy attacks, the signed-in comparison with Alpha 9 and remaining release checks. Use a separate test campaign. Keep the live campaign on its current writer.

# Desktop 0.7.0-alpha.9 — private testing

See [Alpha 9 playtest notes](ALPHA9_PROGRESS.md) for interruption evidence, encounter source recovery, sheet drafts, the three-week simulation and the remaining live checks.

This Windows candidate includes the revised North Quay opening, travel interruptions, weather, [hourly exposure, hazard resolution and regional creature mechanics](EXPOSURE.md), and an exclusive-copy backup fallback. The desktop version is visible in Settings. Existing saves retain their own content snapshots. A signed-in comparison and independent Windows installation trial remain open.

**Keep live play on its existing writer.** The Windows builds are unsigned. Use isolated saves for evaluation. Keep a backup before installing. The desktop reads the selected shared content and saves each campaign on this device.

Chat now waits for a verified save before displaying completed outcomes. Read-only questions, genuine public rolls, character changes, imported knowledge and clock boundaries have new checks. The app uses the same visibility rules for the atlas and chat. Current starter content ships with the build.

See [the alpha.5 follow-up](ALPHA6_REVIEW.md) and [the import rehearsal](SOURCE_CONTINUITY.md). Offline results cover controlled behavior. Signed-in Windows play, a matched native comparison, complete spell automation and live migration remain unverified. Keep the source review gate in place.

## Earlier changes

# Desktop 0.7.0-alpha.5 — milestone leveling

The chat DM can preview, validate and commit level gains from a character’s saved 2014 choices. The open sheet receives the updated character in the same response. The active save retains prior damage, resources spent, equipment, effects and original character creation evidence. Older interrupted requests keep their tool set. A narrow recovery path handles an unambiguous prior confirmation, with an explicit local chat correction available for an older save. See [the player guide](PLAYER_GUIDE.md).

The tests use disposable campaigns. A scripted provider exercises tool use, refusal, request replay and recovery. The desktop test exercises the real renderer and save store offline. These tests make no claim about a personal Windows save or an authenticated account. The GitHub campaign writer and accepted history are unchanged.

# Desktop 0.7.0-alpha.4 — scene maps and visual search

The Atlas lists available world and known city artwork. Scene map opens the relevant illustrated city and centers on a verified marker when available. Tactical plans with their own coordinate systems remain in the scene where they apply. A local scene illustration can accompany the map. Opening or adjusting a map does not change gameplay.

Web requests require a search and no longer ask for historic, openly licensed or public-domain pictures. The app checks for a fitting existing depiction and preserves reuse warnings, sources and approved likenesses. If an account rejects the image-specific fields, the app can use structured links from standard web search. A permission refusal ends that attempt. The public collections remain available. The same image appears once per reply, even in old conversations with duplicate records.

Under **Settings and backups → DM diagnostics → Check recent image searches**, inspect how many candidates were returned, downloaded, approved and shown. No query or story text appears here. A local match or approved portrait may bypass web search. See [technical limits](VISUAL_UPGRADE.md). Existing source owners and gameplay evidence are unchanged.

# Desktop 0.7.0-alpha.3 — web image search

This version adds a separate request for existing web images through the selected ChatGPT account. It runs alongside the two public collections when an illustration is missing. Web results require a successful thumbnail review. Availability depends on the account, model and network. The application never requests image generation.

An existing notice for the abandoned glasshouse yard can display a bundled architectural reference without changing saved history. A voice or a reported creature alone should no longer trigger an introduction. Missing illustrations are grouped under a disclosure in chat. Details of lookup and review outcomes appear in the redacted DM diagnostics for new searches. See [visual delivery and privacy](VISUAL_UPGRADE.md).

# Desktop 0.7.0-alpha.2 — larger saves and interrupted requests

Long NPC recollections, original scene descriptions, reference lists and extended effect evidence can be read in verified pages from the active local save. Positions, conditions, counters, permissions and turn order keep priority. A page references the current actor by identity. The app holds an oversized turn if active mechanics alone cannot fit. It never cuts them off to force a reply.

Reopen the same campaign after updating and use **Retry response** on the existing interrupted message. The application reuses a completed request or resumes its original evidence. A turn stopped before context creation can now prepare the original input with paging. Do not send the same action separately.

# Desktop 0.7.0-alpha.1 — campaign context and reference delivery

This review build uses the existing local writer, 2014 rules, selected modules and saved model choice. A private scene packet now brings together scoped GitHub guidance, local memories, NPC relationships, conditional adventures and active clocks. It refreshes after relevant changes within a turn. Ordinary conversation cannot advance those clocks. The live campaign writer remains separate.

- [Reference images, search and model limitations](VISUAL_UPGRADE.md)
- [Reviewed GitHub reference updates and rollback](CONTENT_PIPELINE.md)
- [Lore and relationships](LORE_UPGRADE.md)
- [Adventure delivery and independent plans](LIVING_UPGRADE.md)
- [Estate accounting and unsupported imported operations](ECONOMY_UPGRADE.md)
- [Independent gameplay observations and signed-in reproduction](INDEPENDENT_UPGRADE.md)
- [Independent offline scores and unmet acceptance criteria](INDEPENDENT_SCORE.md)

Use disposable saves for evaluation. The signed-in native comparison and real model thumbnail review still require a connected account. The initial offline trials did not meet the 90-point goal. See the release report for subsequent tests and package hashes.

# Desktop 0.6.7-alpha.2 — interrupted DM turns

Reopen the same save and use **Retry response** on the interrupted message. A corrected proposal can receive a new permission review after the app verifies that the earlier step failed without applying. Completed steps, rolls, refusals and original reviews stay fixed. The app still stops for conflicting saved evidence. The save format and live campaign writer are unchanged.

In the lens chamber a willing, present NPC can close the two shutters separately outside combat. The player's wheel operations remain separate from those closures and from any choice to lift the prism. Run `node --test tests/turn-corrections.test.mjs` after preparation to check this behavior with a scripted provider and disposable local saves.

# Desktop 0.6.6-alpha.1 performance update

Typing and streamed replies leave saved messages mounted. Dictation reads only public names from the verified local head for spelling hints. Microphone input is encoded in small blocks as it arrives. No model, rules, save schema or gameplay writer changed. Keep the same save folder when updating.

For repeatable measurements run `npm run prepare` and `node scripts/benchmark-campaign.mjs` from the desktop directory with dependencies installed. This creates and removes a temporary SQLite campaign. Each timing is the median of nine calls after warmup. To compare with 0.6.5, run the same script there with `store.speechContext(id)` replaced by the former `service.view(id)` lookup.

| Synthetic turns | Transcript rows including roll replies | Hint lookup, 0.6.5 → 0.6.6 | Local refresh, 0.6.5 → 0.6.6 |
| ---: | ---: | ---: | ---: |
| 0 | 0 | 35.40 → 5.87 ms | 50.85 → 56.41 ms |
| 50 | 105 | 196.73 → 3.22 ms | 235.20 → 63.20 ms |
| 500 | 1,050 | 1,731.16 → 3.16 ms | 1,761.07 → 69.60 ms |

Recorded on a Linux development machine with Node 24.24.0. Refresh includes the local player view, maintenance checks and media projection with no remote atlas. An empty campaign was slightly slower to refresh in this run. These timings exclude UI rendering, audio recognition, network traffic and model generation. Actual results depend on CPU, save complexity and storage.

The chat reader now groups player replies by request, keeps the original time and operation ordering and verifies each receipt checksum. Accepted events supply their own image records. Unchanged replies still use their committed evidence. The desktop uses one returned player view per submitted or retried turn and verifies the current revision before acknowledging projection coverage.

## Previous milestone

# Desktop 0.6.5-alpha.1 local dictation fix

Windows x64 includes the Whisper Small English model. The former online preference moves to an installed Whisper Turbo model when available and to Small otherwise. The app preserves local engine choices, spelling hints, device preferences, DM connection and campaign saves. After a transcription failure, retry or discard the unsent recording in chat. No audio goes to the ChatGPT connection.

These Windows packages are unsigned review builds. See DICTATION and LOCAL_WHISPER for device setup and verification limits.

## Previous milestone

# Desktop 0.6.4-alpha.1 audio update

Choose the recording input and playback output, test the signal, and use an explicitly selected transcription engine. The local Windows x64 Whisper runtime ships with the app. Verified model weights download separately. The online option introduced here was incompatible with the sign-in route and was removed in 0.6.5. See DICTATION and LOCAL_WHISPER for the privacy boundary and tests.

The installer and portable build are unsigned review packages. No campaign migration or change to the live writer is included. Account access, accuracy on the player's microphone and parity with native ChatGPT require direct testing.

## Previous milestone

# Desktop 0.6.3-alpha.1 review build

The runtime now compiles reviewed GitHub mechanics and information routing, separates reference projections from upstream originals and checks shared releases per campaign. Reference navigation, storage groups and Windows dictation are described in PLAYER_GUIDE. Refer to INTEGRATION_AUDIT for the implementation matrix and to the separate checks report for actual results. This is an unsigned private review candidate. Public promotion, a full mixed-source rights review, signed-in account testing and a matched native campaign assessment remain open. No production migration or merge is authorized by this build.

## Previous milestone

# Desktop 0.6.2-alpha.1 review build

This unsigned desktop update reorganizes sheet references, saves per-campaign Actions preferences and moves the played-exchange archive into chat. Related discoveries appear with known people, places and quests. Optional diagnostic exports use schema 2 with modelCalls, fictionalMinutes and completedCombatRounds. Previous exports remain unchanged. Natural pacing applies to new DM requests. An interrupted response retains its original context and evidence.

Recovered source labels depend on the sheet and the 2014 catalogue. Unknown locations and unavailable feature metadata remain unassigned. Automated provider tests use synthetic conversations. A previous installed version’s diagnostics do not verify a live account exchange in this build.

## Previous milestone

# Desktop 0.6.1-alpha.1 review build

Reading controls, dark and light themes, sidebar note editing, bounded journal pages and approved atlas overlays. This is an unsigned development build. The signed-in account gate from 0.6.0 remains open. Verification for each build is recorded separately.

The city layers use the verified per-city JSON from the selected GitHub atlas snapshot and its own coordinate plane. Only known places receive interactive labels. The world overlay is a bounded geometry extract from edition 77 at a3ecf294c487dd04325e5564085457a7174059a5. It uses 115 positions before knowledge filtering, 31 major state outlines and three coastline paths. Source hashes from atlas/manifest.json must match the bundle before display. This omits private routes, prose and finer local claims. The app never runs remote SVG or HTML. Saved campaigns retain their original rules and maps.

## Previous milestone

# Desktop 0.6.0-alpha.1 review build

This unsigned development candidate continues the open DM application. It adds typed local memory, scoped tools, source-linked geographic leads, licensed 2014 reference lookup, dice details, private reports from due plans, local portraits and opt-in redacted diagnostics. See DM_PARITY.md for scope, sources, recovery and open gates. Automated tests and independently model-driven checks are separate. The current signed-in installed Responses path and matched native ChatGPT evaluation remain release gates. Use the build-specific verification report for exact results and hashes. No personal campaign archive or credentials ship with this app.

## Prior 0.5 verification status

December 12, 2026 · 0.5.1-alpha.1 · development review build.

This patch fixes interrupted dialogue and knowledge effects for NPCs whose initial knowledge is stored as text. It keeps the original text as the first entry when that NPC learns something. Opening a campaign leaves accepted history and pending request checkpoints intact. Reopen the affected campaign and choose **Retry response** to continue the original turn.

The app now displays approved GitHub atlas images and persistent inline chat imagery. Project operating guidance is loaded from separately verified GitHub sources and adapted to the current player character. Local saves remain authoritative; no live Valenthia record or writer was changed.

## Implemented

- A source-pinned catalogue of 35 approved bare maps: the world, Orsaven and 33 other cities. World and Orsaven images are bundled for offline use; other city images download lazily. Manifest sizes, SHA-256, Git blobs, raster formats and dimensions are checked. No executable atlas HTML or V-specific historical overlays enter the player view.
- Atlas selection respects local known-location records. Reference browsing never records travel or discovery, and old schematic coordinates are not pasted onto new raster maps.
- `search_visuals`, `show_visual` and `visual_unavailable` let the DM attach actual existing images to saved replies. First-scene/introduced-subject coverage is checked before final acceptance. Images cannot grant authority, spend resources, alter the clock or establish canon.
- Public reference-image search uses Wikimedia Commons with verified original bytes, source attribution and license information. Canonical character likenesses cannot be replaced with random web portraits. No generated artwork or borrowed Work credentials.
- Deduplicated immutable image storage in each local campaign, bounded portable export/import, exact readback and private local rendering. Arbitrary model URLs, HTML, local files and other campaigns’ images cannot become renderer images.
- Eleven exact repository guidance sources are verified and retained. A compact character-neutral adaptation covers agency, genuine dice, 2014 rules, independent NPCs, pacing, visuals and knowledge boundaries. Local runtime equivalents preserve integrity without invoking GitHub live-writer commands. Only the selected imported campaign’s own experience profile is used.
- Guidance and media revisions are separate from pinned campaign content. Refresh changes no gameplay state. Pending 0.4 requests retain their original tool schema, context and dice; new presentation capabilities begin with a subsequent request.

## Verification scope

Real public GitHub checks fetched and verified all catalogue metadata plus world, Orsaven and Allhaven images, then reopened the cache offline. A separate real check verified all eleven project-guidance blobs. Public image retrieval downloaded an actual Commons JPEG, matched the original SHA-1 and local SHA-256, independently decoded its pixels and reopened the exact image offline.

Focused tests cover source integrity, malicious paths/URLs, private identity masking, character isolation, canonical portrait protection, guidance budgets, interrupted replies, historical pending-request compatibility, portable media and wrong-coordinate overlays. Electron UI tests decode the real Orsaven PNG in both atlas and saved chat, enlarge it, preserve a missing approved portrait honestly and verify export/import/restart without gameplay changes. Those UI provider replies are explicitly synthetic.

The accompanying build-specific verification report records final automated counts, exact source and artifact hashes, and observed native installation and executable results. Prior 0.4 verification does not certify this build. Independent agent evaluations, when included, are distinct from the installed account’s public Responses transport.

## External limits

Signed-in regression tests use a dedicated QA profile and synthetic campaigns. The app does not borrow credentials from ChatGPT Work.

Companion portraits and other approved private galleries still outside GitHub need their own authorized source; ChatGPT sign-in does not grant Drive access. A failed image lookup remains explicit and does not stop play or authorize invented links. Commons is a limited reference collection, not a guarantee of a suitable image for every fictional subject.

Windows signing and macOS signing/notarization credentials remain unavailable. The build is unsigned. General DM interpretation, every 2014 feature combination, ongoing level-up, long-term player acceptance and software auto-update are not claimed as exhaustively verified.
