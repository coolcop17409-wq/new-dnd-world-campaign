# Regional lore and recurring characters

The desktop prepares a private, read-only set of relevant facts before adjudication. It uses the current local state, immutable accepted events, the pinned geography graph and the same scoped world records used by the manual research tools. No additional account, external index, API fee or hosted vector database is required.

## From a question to an owner

1. Resolve exact place IDs and normalized names or aliases. Keep the requested place distinct from the player’s location. Follow verified parent links through the city, state and continent. An ambiguous name returns possible IDs. No travel, accessibility or discovery follows from a match.
2. Match the message against cached political paragraphs and their headings. Rank terms by rarity, exact phrases, active geography, owning sources and related concepts. Find a second source by shared uncommon names or overlapping topics. For example, a question in Ossent about making common cause against Veyr can retrieve the local conditions on cooperation and the separate regional security account. Neither describes the outcome of a negotiation in this campaign.
3. Retrieve the exact passage from the scoped edition. Preserve the input revision, Git blob, digest of the edition actually read, line and character offsets. A city description must come from its pinned map. City-states have both a political owner and a city map. Allhaven and the seven other city-states now resolve both.
4. Keep the triggering statement and original record separate. The model checks what a passage establishes and whether anyone in the scene could know it. Search associations cannot establish distances, laws, consent, events or authority. Omitted, unavailable or ambiguous evidence remains unresolved.

The politics index is cached by repository, pinned revision and available blobs. It uses locally available, scoped documents and never starts a bulk network refresh. The ordinary indexed world search and exact owner reads remain available for broader questions. An already projected release keeps its scoped digest. Reconciled campaign-play appendices in the three mixed political owners are removed as entire sections from new shared editions, preserving line numbers. Raw owning records and accepted campaign history remain unchanged.

Local concept groups handle paraphrases around royal authority, commerce, institutional sponsorship, travel, worship and other recurring subjects. This approach keeps private history on the machine during retrieval and makes relevance decisions inspectable. It can miss unfamiliar paraphrases and names. A hosted embedding index could increase recall but would introduce separate credentials, cost, remote disclosure and invalidation work. The existing DM still receives the selected passages over its configured connection.

## Significant encounters

The private review follows **Significant recurring NPC encounters** in the repository’s DM procedures. A name, an addressed occupation, direct conversational reference or prior dialogue can select a person. A generic intention to seek work elsewhere does not summon bystanders from the old scene. A routine greeting can proceed without a seven-question review.

The selected person’s current record, motives, relevant terms, directed relationships, resources, individual knowledge, private constraints and independent plans inform the seven questions. The DM decides the answer to each one. Missing or contradictory evidence requires checking the relevant owner. The app never assigns loyalty, consent, recognition or a successful outcome.

Spoken history is resolved through the existing campaign memory index. Before supplying a prior statement, the app reads the original operation by campaign ID, request ID, accepted-event hash and operation index, then checks that the person spoke or was an actual listener. A report retains its source and audience. A private exchange is DM context only. The current relationship and terms remain distinct from old dialogue.

An imported continuation can use its own verified contact register, profiles and event indexes. The origin digest and instance identity must match. A shared city NPC dossier requires an exact title match and is conditional preparation. A group profile routes the DM to a named section. These records do not create a person in the scene or establish a meeting. New campaigns do not consult another instance’s archive.

## Limits and verification

The module bounds the packet, prioritizes up to two people, and includes complete references for passages that fit. Long descriptions and dialogue may be excerpted. When necessary, consult the existing history, record, source and world read tools. The review supplies questions and evidence, without enforcing a narrative outcome or requiring a second narrator. No automated test can establish how consistently an independent live model will portray these people.

After preparing dependencies and running the desktop build, set `SDND_TEST_RELEASE=1` and run `node --test tests/lore-intelligence.test.mjs tests/scene-index.test.mjs tests/parity.test.mjs tests/campaign-import.test.mjs`. The focused run passed all 32 tests, including the nine new cases. Scenarios include Ilarath versus Ilvaran, two Western Gates, an unverified destination and unnamed ruins, an indirect political question, merchant sponsorship, an unplayed city dossier, priority of current terms, private listener boundaries, a promise after 75 intervening exchanges and campaign isolation.

A local Linux Node 24 timing sample isolated the extra retrieval call after scene lookup. Nine warm repetitions returned medians of 22.06 ms for the Veyr alliance question, 9.26 ms for Ilarath entry and 0.02 ms for a quiet pause. Their private packets used 5,434, 6,448 and 71 JSON characters. The first political lookup took 508.88 ms during concurrent tests. These are environment-specific measurements of retrieval alone. They exclude model latency, image discovery and the rest of the desktop turn.
