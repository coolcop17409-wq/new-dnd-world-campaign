# Alpha 6 verification guide

This private desktop candidate follows the 15 December review of 4a6c8d73. It keeps one local SQLite writer per save. Shared GitHub releases remain read-only to players. No app test writes to a live game, changes its activation or transfers its history to a new world.

## Player-visible changes

- Choose **OOC** in chat or type a marked question. The request stays read-only even when more tools are requested. Completed refusals without effects leave chat usable. Activity replaces draft output until a save is verified.
- Actual public roll records show dice, source, rules and results. Reported faces remain searchable. The game binds effects to the responsible actor, action budget, eligible target, spell source and relevant dice. A recovered ally returns to initiative. Actors who cannot act can still end a turn.
- A confirmed level gain uses the updated sheet for its mechanical summary. Missing choices remain open. No rest or extra confirmation is needed for the player’s final authorized selection.
- Search matches ordinary NPC names, district and city word order, and individual moments in a dialogue. The app separates a refused offer from a candidate adventure. Offscreen or incapacitated listeners cannot simply acquire a new conversation.
- Encounter grids show numbered rows, lettered columns and a current-turn indicator. The renderer centers the first and last squares and their cover without changing the saved positions, reach or movement. Prepared artwork keeps its original coordinates.
- Map discovery applies to chat, atlas, cache and display. Portraits, illustrations and maps have distinct purposes. Missing images can be retried without another gameplay event.
- Transactions use known purse totals, authority and actual stock. Quiet time closes elapsed intervals. An interruption or decision stops time. A completed producer can still own and sell remaining stock. Delivery time, receipt and public disclosure are distinct.
- The bundled starter is identified separately from reviewed world references and the atlas. A missing starter publication no longer produces a network warning.

The mechanical rules and typed outcomes are the primary checks. The final prose pass catches common unsupported statements and tables. It cannot prove the truth of every paraphrase or cover every rule, exceptional feature and combination of spells.

## Reproducing controlled checks

Use a disposable checkout, Node 24 and a clean directory for each test campaign. From the desktop directory run `npm ci`, `npm run typecheck`, `npm run build`, `npm test`, and `npm run test:desktop` in a supported Electron environment. The import smoke uses a synthetic archive by default. Leave SDND_SOURCE_ARCHIVE unset.

Keep the supplied external review kit separate. Run its unchanged `run.mjs` from the prepared desktop directory. On alpha 5 all four controls passed and the 26 deliberately selected challenges failed. On the integrated candidate all 30 passed. This is regression coverage and gives no estimate of the frequency of faults in real play.

Run `node scripts/turn-benchmark.mjs` against either prepared checkout. It uses the full offline retrieval stack, an isolated campaign per prompt and a deliberately minimal reply. The measured quantity is serialized request bytes before transport. It includes instructions, input and tools. The fixture intentionally supplies no illustration, so evaluate every follow-up separately.

| First request | Alpha 5 | Alpha 6 |
|---|---:|---:|
| OOC question about current HP | 30 tools, 102,526 bytes | 10 tools, about 61 KB |
| Same question with parenthesized OOC | 30 tools, 112,414 bytes | 10 tools, about 61 KB |
| Greeting | 30 tools, 113,355 bytes | 17 tools, about 89 KB |

## Play evidence

The scripts below accept a new directory and use the independent agent provider queue. A separate DM answers each actual runtime request. The queue does not simulate an authenticated transport or measure real network latency. It stores private test prompts locally. Never use it with a live save.

| Script in scripts/ | Coverage |
|---|---|
| unscripted-dm-evaluation.mjs | Fictional long history, negotiation, refusal, novel action, local travel and restart |
| unscripted-combat-evaluation.mjs | Basic two-round practice bout and read-only recap |
| tactical-evaluation.mjs | Multi-round condition, cover, healing, concentration, interrupted roll, restart and reaction when eligible |
| enterprise-evaluation.mjs | Quiet rest, walking to a verified market, city map, single purchase, dispatch, disclosure and reload |
| milestone-evaluation.mjs | Missing choice, Sorcerer 2 with Magic Missile, sheet readback and reopening |

Use `node scripts/answer-agent-evaluation.mjs <queue-directory>` to submit the independent DM’s JSON response on standard input. Separate controls exercise intentionally incorrect drafts and the live UI. A fixture's opening facts, including any earned milestone or existing business, are setup only. Dice used in play are drawn during the run. The scorecard supplied with this build distinguishes initial findings, new runs and direct regression tests.

## Source coverage and limits

A read-only comparison used main 97f04e77 and reviewed publication f4e9ea09. The bundled index matched 770 of 772 selected Git identities. The reviewed update matched 772. Local campaigns receive 551 eligible shared paths, with instance-only records excluded. Both selections yielded the 169 tested profile passages in 132 NPC documents. The supplement is bound to approved text and exact source digests. It does not update an immutable release file.

Only 121 of 123 template dependency sets verify. The Gorvath dependency manifest is absent and a Harrowdelve dependency is a restricted companion file. Keep those packages unavailable until reviewed shared definitions exist. A place match is never acceptance of an adventure.

See [Source continuity](SOURCE_CONTINUITY.md) for the read-only rehearsal and remaining review requirements. Keep Valenthia on the active GitHub writer.

## Release gate

Retain private testing. Compare the same initial facts, model, reasoning effort, visibility, player messages and rules on the installed signed-in Windows client and in native ChatGPT. Preserve independent rolls and collect the visible dialogue, redacted timings and exact save readbacks. Score each scenario separately using the original weights. A score below 80, invented result, lost decision, material disclosure, unauthorized action, corrupt save or duplicate effect blocks release. Account eligibility, real latency, online artwork quality, signing, redistribution clearance and full source migration remain distinct checks.
