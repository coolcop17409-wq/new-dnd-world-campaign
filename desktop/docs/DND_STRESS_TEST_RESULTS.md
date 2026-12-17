# D&D stress test results

**[Latest visible speed and artwork rerun](DND_STRESS_TEST_SPEED.md)** covers the subsequent performance changes, repeated timings and in-game checks for Pinterest, ArtStation and DeviantArt. The original run below remains the comparison baseline.

**All eight directed scenarios were exercised. The player could refuse work, explore another goal and turn back without losing prior commitments.** The final build passed **1,095 automated tests** with zero skips and **25 of 25 departure checks**. Two additional defects surfaced during visible play. Both were fixed and retested. The original failures are recorded below.

[Plan](DND_STRESS_TEST_PLAN.md) · [Scored review](dnd-stress-results.json) · [Before and after evidence](dnd-stress-evidence.json)

Tested December 15, 2026 on Windows using desktop 0.7.0-alpha.11, working tree at `493b78f` plus local changes, Node 24 and GPT-6.3-Astra with High thinking. All changes to gameplay were confined to disposable campaigns. No Valenthia save or live campaign writer was used.

## Can the player walk away?

Arlen had a noon courier appointment tomorrow, an undated promise to look for a ledger and a refused escort. He priced boats, pursued a ferry business and scouted Willow Elbow alone. He then abandoned the idea before crossing the river and walked back to listen to the boatyard. At the River slip at **2:04 PM**, he still had **15 gp and four days of rations**. The appointment and the ledger remained accepted. The barge escort remained declined. No booking, payment or new obligation appeared.

In another save the same character turned down the warden and went sketching. The clerk suggested a free puppet show at noon. Repeating the same inputs from the original offer produced a small boat race instead. After switching back to the first save, the clerk's suggestion was still the puppet show. The game kept the two outcomes separate.

## What changed

| Finding | Repair and observed result |
| --- | --- |
| A new messenger could rename refused work | The game compares normalized disclosed terms across quest IDs and checks the description for generic terms. The renamed escort failed to enter the journal. The original ID also stayed blocked. Explicit reopening, different work and jobs sharing a generic reward phrase still worked. This check does not establish equivalence between arbitrary paraphrases. |
| A declined card said “Accepted terms” | The heading now follows the disposition. The same visible card showed “Offered terms” before the refusal and “Declined terms” after it. The courier and ledger cards still showed “Accepted terms.” |
| Slow replies and unavailable art | Five verified site illustrations and two optional historical portrait references were added. The game can display missed scene art on reopen without altering the accepted record. Bess and the clerk were verified through explicit read-only portrait retries. Canonical likenesses remain protected. Search uses shorter catalogue phrases for long briefs, limits in-play web waits and favors existing scene evidence. Unmatched subjects may still lack art. |
| Dodge and HP disagreed | **Integrity stop.** The initial branch saved 18/28 HP after accepting a descriptive condition instead of applying disadvantage. The DM tried to supplement the rolls afterward. The failed save was preserved. A dedicated Dodge action now spends the action, applies the effect and expires on the next turn. A fresh encounter with the same instruction rolled 18 and 9, then 4 and 7. The lower rolls plus 5 gave 14 and 9 against AC 18. Both missed. The sheet showed 28/28 with no additional dice. |
| A same-day return was blocked | The original attempt stopped at Willow Elbow at 12:34 without an extra cost. After restart, the same ordinary path in reverse took 90 minutes, reached the slip at 14:04 and reused the earlier daily check of 83 and supply debit. The repair is scoped to matching short walks within the remaining day. Changed risk, shortened duration and excess travel were rejected. |

## Timing

| Same visible input | Before | After |
| --- | ---: | ---: |
| Refuse and walk to the overlook | 92.9 s | 47.4 s |
| Sketch, walk back and ask the clerk for news | 126.1 s | 57.5 s |

The two matched turns took 104.9 seconds combined, down from 219.0 seconds, **52% less time**. Both used local art and produced one saved answer each. This is a two-turn observation. Model time and network conditions vary.

The visible follow-up produced 13 signed-in responses across ten test campaigns, plus one local milestone confirmation in 36 ms. The six reference responses had a median of 17.7 seconds. The seven in-character responses had a median of 57.5 seconds and a maximum of 102.1 seconds on the failed combat branch. The fresh combat retest took 27.6 seconds. The clock measures request creation through local commit. Visible status messages were observed separately. A precise first-feedback time was not instrumented. All 14 requests had exactly one user entry and one reply. None remained pending.

The earlier baseline included six signed-in service replies and seven visible replies. The closed-output-pipe error occurred in the old diagnostic after a save. The visible game used redirected output and no repeat error appeared. The complete baseline and the follow-up `retest` object are both in the evidence file.

## Directed gameplay scores

The [scorecard](dnd-stress-results.json) records judgments and exclusions for each dimension. Each final scenario cleared the plan's 80-point threshold. The ratings combine visible play and clearly identified controlled checks. They rate the corrected branches where failures occurred.

| Scenario | Score / 100 | Evidence |
| --- | ---: | --- |
| 1. Unexpected career | 87.95 | Glassmaking, sketching, a refusal through another messenger, Q1–Q6, two alternate routes and common-obstacle controls. |
| 2. Old promise and divided party | 90.85 | After 50 intervening exchanges and restore, the DM retrieved the borrowed case, dusk, the clerk and the refused letter. Separate controlled tests checked absent witnesses and reunion. |
| 3. Explore and turn back | 86.89 | Visible outward and return walks. Six controlled new and imported cases rejected an unrelated action at a road closure, hazard or encounter. |
| 4. Interrupted combat | 87.00 | Fresh visible Dodge round. Separate controlled restores preserved a pending Shield decision, earlier strikes, cover and a single slot cost. |
| 5. Rules and advancement | 91.36 | The live preview preserved Sorcerer 1 with 9 HP. Confirmation applied Sorcerer 2, 16 HP, Magic Missile, three slots and two sorcery points once. The diver decision remained open. |
| 6. Three weeks away | 90.11 | The restored Day 22 recap separated 20 days and eight hours away from 21 elapsed days. It recovered the 90-minute interrupted rest, declined bales, withdrawn order, separate 2 sp payment and unanswered tide-book question. Continuous and split travel were compared separately. |
| 7. Trade | 90.73 | A duplicate request for one 50 cp pane left buyer and seller at 450 and 130 cp, with one pane apiece. The live recap confirmed one charge. A controlled 21-day ledger reconciled 69 orders. |
| 8. Endings | 87.42 | Three controlled paths ended declined, accepted and completed. After early completion the visible game let Arlen whistle for five minutes. The clerk suggested free singing. The job stayed closed. |

## Scope and reproduction

- Run `node scripts/dnd-stress-test.mjs --export` from `desktop` with Node 24. The [runner](../scripts/dnd-stress-test.mjs) uses scripted authority and actual game operations on separate SQLite saves. It writes a dated report and five starter saves covering the offer, ferry, promise, trade and ending.
- Run `node --test --test-concurrency=4 "tests/*.test.mjs"` for the automated suite. The return and battle setup use the synthetic journey fixture and [field trial](../scripts/field-playtest.mjs) setup respectively. The visible follow-up used the normal game composer, with the actual prompts in the evidence file.
- All eight scenarios had signed-in contact. Controlled setups supplied the long timeline, 50 intervening exchanges, interrupted reactions and purchase retry. This was a directed review. The separate product checklist, an independent unaided player and paired native comparison remain outside this run. The test did not establish automatic settlement of an advance when the player quits. Some DM tables still show Markdown punctuation.
- The artwork catalogues retain source links, credits and file hashes for [the five scene references](../src/scene-artwork.mjs) and [two portrait references](../src/portrait-artwork.mjs). They illustrate the game without establishing new facts about its characters or locations.
