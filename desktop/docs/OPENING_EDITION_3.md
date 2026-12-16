# Opening edition 3

Development on `codex/desktop-local-alpha` for independent new local campaigns. No release, migrations, live turns, artwork, packaging or distribution. The preview is a local development check. The three situations, timings, payments and connections below are local fiction. This file contains DM spoilers.

## File inventory

| Desktop files | Responsibility |
| --- | --- |
| `src/first-adventures.mjs`, `src/first-adventures-v3.mjs` | Edition routing, definition hash, confirmed premise, recovery and public projection |
| `src/opening-reader.mjs`, `src/opening-choice-v3.mjs`, `src/opening-choice-v3.d.mts` | Immutable public passages, stories and legacy answers, interview, eligibility and approved connections |
| `src/opening-sites.mjs`, `src/opening-situations.mjs`, `src/opening-dunwall.mjs`, `src/opening-frontier.mjs`, `src/opening-selwick.mjs` | Geography, private situation, sites, travel times, actors, funding and episode outcomes |
| `src/opening-play.mjs`, `src/dm-adjudication.mjs`, `src/open-dm-bridge.mjs`, `src/open-dm.mjs`, `src/conversation-context.mjs`, `src/milestone-review.mjs` | Authorized attempts, encounters with witnesses, clocks, personal memory, scoped DM context and advancement |
| `src/main.mjs`, `src/game.mjs`, `src/store.mjs` | IPC validation, character ownership, save creation, local drafts and idempotent retry |
| `src/renderer/WorldIntroduction.tsx`, `src/renderer/OpeningReader.tsx`, `src/renderer/OpeningPlanner.tsx`, `src/renderer/CharacterCreator.tsx`, `src/renderer/JournalReference.tsx`, `src/renderer/index.tsx`, `src/renderer/styles.css` | Header library, reading positions, interview, character review and saved preferences |
| `scripts/preview-introduction.mjs`, `scripts/first-adventures-ui-smoke.mjs`, `scripts/creator-ui-smoke.mjs` | Offline preview and level 1 creation across all three regions |
| `scripts/legacy-ui-save.mjs`, `scripts/desktop-smoke.mjs`, `scripts/reference-panel-assertions.mjs`, `scripts/game-ui-smoke.mjs`, `scripts/homebrew-ui-smoke.mjs`, `scripts/dialogue-ui-smoke.mjs`, `scripts/visual-ui-smoke.mjs` | Import synthetic older saves in disposable profiles to exercise legacy gameplay and references |
| `tests/fixtures/openings-legacy.json`, `tests/first-adventures.test.mjs`, `tests/world-introduction.test.mjs`, `tests/opening-v3.test.mjs` | Frozen output, explicit edition 2 coverage, reading checks, scripted play and recovery |
| `docs/OPENING_EDITION_3.md` | Implementation record and human playtest sheet |

The existing edition 1 and 2 modules and original opening selector are unchanged. Older saves reopen against their own definitions. The six pre-change fixture rows include the hashes, journals, first descriptions and decisions. A future change to a shipped edition needs a new immutable definition. Revision zero contains no accepted quest, time advance, companion, roll or purchase. Selecting a region is separate from accepting a relationship or the job.

## Sources and local decisions

The desktop offline repository supplied the shared politics records for history, divinity, geography, languages, the Iron Dominion, the dwarven states, Veyr, human states and the Underdark. Cross-checked the hierarchy at Git blob `77e068b740351f65db0e88729307a9104d352360`, the Dunwall, Selwick and Harrowdelve city maps, and all three city templates. The template checks concern eligibility only. No published adventure text or map was added.

* Kheldorn belongs to Arden. Brackenfold is an outlying holding without a map pin. Harrowdelve requires actual travel. The war remains on the frontier.
* The Dunwall crossing is the city of Dunwall on Orath. Veyran soldiers control it. Market Stone belongs to the Oval Market, Hoop Court to Ropemakers’ Rise. Only pedestrians enter the market center.
* The human Charter Coast spans two continents. The southern branch has geographic parent Namarra and separate state ownership. The Teamsters’ Yard belongs to Oxcart Gate in Selwick. The road, quarry and caves are local mainland sites. Lastlight remains an island on the history map. There is no route to Vhalzareth.

Rules checked against the selected desktop 2014 package, local SRD 5.1 profiles and `world/setting-rules/new-unnamed-world.json`. No healing potions, recovery shortcuts, automatic interpretation of languages, imported character exceptions or automatic rest. The worg knows Goblin and Worg. The black bear and giant spider are distinct 2014 profiles. Combat needs actual actor statistics, positions, intent, reaction and resource checks at contact. A prepared roster never initiates combat.

### Readiness by gate

| Gate | Evidence | Remaining check |
| --- | --- | --- |
| G1 narrative integrity | Each private situation records a cause, actors with separate motives, information routes, prior events and consequences of inaction. The same cause survives the paired tests. | Human readers should retell each crisis, including the difference between observation and suspicion. |
| G2 playability and agency | Tested explicit refusal, departure, a lost witness, a blocked path, noncombat resolutions, a failed check in each region and two levels with elective class choices. | Play unscripted alternatives with a first-time player, especially unconventional allegiances, an impatient rescue and a player interested only in work. |
| G3 encounter and resolution readiness | The local packets supply routes, timings, cues, senses, danger, escape, surrender where applicable, funds and level conditions. Profiles are checked by exact 2014 name and CR. Tested finite payments, a spell-depleted solo character, signal alternatives, darkness, a combined resolution, replay and no duplicate awards. | Conditional for live contact. Lock the actual opposition, distances, light, help and current sheet before dice. Individual combat balance and open-ended rulings still require playtesting. There is no claim that every fight is safe for one level 1 hero. |

### Contrasting anonymous replays

| Crisis | First character | Second character |
| --- | --- | --- |
| Wanted Alive | A former courier recognizes the boat call, gets a quiet warning out and earns a dock introduction. The boat owner refuses to risk her crew. | A former soldier asks for public custody, gets protection for a witness and earns the officer’s support. The officer retains authority. |
| The Winter Herd | A farmer recognizes the tags, turns the flock through the side gate and gets an invitation to lambing. | A hunter reads the wolf’s signals, shows the trail to the shepherd and gets a possible introduction to the rescue crew. |
| The Road Below | A baker knows the flour seller, gets her driver released and faces a late delivery and a chance at a share in a delivery run. | A traveler who actually knows Undercommon recognizes “water,” talks to the worker directly and hears a request for a surface host. |

Dunwall was exercised first. After public delivery, a player who claims the reward receives 60 gp from the officer once. The player can leave immediately. A warning and a quiet evacuation can bypass the shop. Other routes involve the yard, a witness or official custody. A lost witness leaves physical evidence and a neighbor.

A prompt diversion can save all forty sheep. The missing shepherds remain a separate problem. The search can cross the pass or use the mine. A negotiated exit can settle the raid. Five households fund 25 gp in the shepherd’s care, subject to agreement. The return trip for help takes time.

The surface guide can coordinate both crews and remain above. The quarry stair and the sloped path provide separate approaches. Signals or drawings can replace translation. The garden and stream lead to different tradeoffs. The wagon owners entrust 40 gp to the merchant for the agreed first rescue. The eleven and the long-term road decision remain separate.

### Data and test boundaries

A local SQLite row retains original drafts and private biography, linked by campaign ID and removed with that campaign. These are excluded from portable exports. The save carries approved interpretations, their scope, the starting premise and player preferences. Keep the original database if the unshared wording is needed. The portable save is unencrypted. Treat it as a private backup. As elsewhere in the app, it can contain private operational receipts, including DM material established during play. The standalone page contains public content only.

The interview suggests a small set of authored links offline. Marking facts and correcting the interpretation is explicit. Arbitrary prose does not establish powers, relationships, known locations or success. New characters see all fourteen stories. Older saves still apply their stored reading preferences. Play style now asks about interests, companions and what the DM may add. Existing saved instructions remain effective. The app validates the authorized operation and the resulting episode change. The DM still judges whether an improvised solution actually succeeds and which change it supports.

## Verification record

Development checks ran on Windows using Node 24.24, disposable databases and an isolated copy of the app for the full suite, build and Electron tests. No installed player profile or connected DM account was used.

| Run | Result |
| --- | --- |
| TypeScript and development build | Passed. No installer was built. |
| Focused regression run | 51 passed after the header library and creator changes. The checks include recovery, earlier editions, story clues, openings and character rules. |
| Full Node suite during opening development | 1,156 passed, none skipped. Includes creation, conversation, import, legacy fixtures, rules, advancement and recovery. |
| New Electron test `node scripts/first-adventures-ui-smoke.mjs` | Passed in the isolated app. Tested the header before creation, during creation and during play. Checked the continuous history and map, story 14, optional interview, retained drafts and approval, cancel without a save, all three custom level 1 starts, saved preferences and restart. Checked 880, 960 and 1,380 pixel widths. |
| Standalone page | Opened offline at 375 pixels in Edge. Decoded the embedded map and checked width, seven history sections, fourteen story links, story navigation and the Selwick entry. The preview build checks for sampled private details. |
| Full `npm run test:desktop` rerun | All nine invocations passed in sequence, including both Second Wind entry paths through restart, homebrew, dialogue, model settings, visuals, leveling and synthetic source import. The separate opening smoke test passed again in all three regions. The recovery smoke test also passed, including a simulated first-write failure and retry. |
| Follow-up Node regression tests | All 104 passed, including visual delivery, correction, replay and diagnostics. The build and typecheck also passed. |

Both Second Wind tests originally expected four completed model rounds. Read-only checks of both disposable databases confirmed two rounds, matching the diagnostics export. The first round resolved the action. Stop interrupted the first narration before it completed. Retry reused the action and completed one narration. The app attached the approved North Quay illustration automatically, so it needed no presentation correction.

The follow-up changed `scripts/game-ui-smoke.mjs` to verify both saved rounds, the single attached scene, zero correction requests and preservation across restart. The test provider in `scripts/visual-ui-coverage-fixture.mjs` now accepts the current correction wording and searches for each missing subject type. The new case in `tests/visual-integration.test.mjs` exercises a missing portrait and object together. It confirms that the app keeps the original narration after the correction and creates no gameplay event. Production code was unchanged in this follow-up.

The paired Dunwall experiments held the class and sheet constant. They varied the approved backgrounds, goals and connections. An additional high-Charisma character trained in Deception tried the public surrender. The scripted provider stopped after recording the transfer and before the reply. Both a retry and recovery of that interrupted portable save restored the same private instructions and transferred 60 gp once per independent save. The application keeps a hash of its private opening guidance in the recovery receipt and reconstructs the instructions from that campaign’s pinned edition. Checks searched exported data before play, after play and mid-turn for private cause text, hidden locations or unshared words. These sample checks cannot guarantee that a future model will never volunteer a secret.

The scripted provider supplied actions and replies. The desktop campaign service processed the operations, real SQLite writes, retries and level choices. Failed rolls in these exercises were synthetic player inputs. The automated checks establish which alternatives are available and how the app records outcomes. Free-form adjudication and timing still need people at the table.

### Editorial decisions

The revised passages are the basis of the reader. Story 08 names the missing miner where the pronoun could also refer to the captain. The guided history identifies Vathrune where it comes up. Selwick’s short preview uses a wide shelf to agree with the longer account and the local physical layout. World history and Stories sit next to Settings. Seven chapters form one scrollable account of the Convergence and the world today. The story index opens each of the fourteen stories with its history note folded. The original edition 3 passages and question list remain part of the recovery fingerprint. The library omits the FAQ. Only the optional interview remains in the creator.

New campaigns use a player-built level 1 character and one of the three regional beginnings. The desktop creation endpoint rejects presets and a missing or unknown region. An older character or North Quay campaign can still be opened, imported and advanced. No existing save was converted. Six optional connections have authored actions and returns. Other approved goals use the dialogue, disclosure and quest systems.

## Read-once test sheet

Run with an unfamiliar reader, offline, with notes folded. Give no spoken setting introduction. Ask whom they followed, what changed, which detail made the ending clear and what they reread. The following are reviewer expectations, never an in-game quiz. Automated checks searched only the story bodies for the setup and resolution. All human readings are pending.

| Story | Check for understanding |
| --- | --- |
| 01 | Both children are at home. A forest and a street have become neighbors. |
| 02 | A soldier joins his father and the crowd kills the god who ruled them. |
| 03 | The magic fails. The mother and priest still help the boy through the night. |
| 04 | The displaced boy hid the same toy the soldier’s daughter finds. |
| 05 | The bridge helps both families. The stranger needs an oven. |
| 06 | The person who taught the sailor to bargain is the vendor’s granddaughter. |
| 07 | Seven towns choose their own ruler. The third crown is for that ruler. |
| 08 | The last chair was for the miner who could barely walk. |
| 09 | The mother questions whose freedom the school celebrates. |
| 10 | The unfaded crown still shows. A pocket could hide it. |
| 11 | The baker offers the sailor breakfast for saving his life. |
| 12 | The child may run the shop by the end of the elf’s short trial. |
| 13 | Both see in darkness but need a lamp to distinguish colors. |
| 14 | The woman chooses the name Lani herself. |

For each opening ask where the character stands, who needs help, what is dangerous and what they can try or decline. Listen for the wolf helping the riders and the three reachable options, the captain’s need for witnesses before the sergeant isolates him, and the difference between four confirmed survivors and eleven unexplained rings.

After the first decision, ask how strangers from different worlds became neighbors, what a god’s death means for a household, who has power here and what recently changed, why this particular hero might help or leave, and what the player wants remembered in five sessions. Time the guided reading, try keyboard navigation, and return in a later session to see if a personal response feels earned. Record any confusing names and repeated sentences before opening notes.
