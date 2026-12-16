# Visible DM speed and stress test

The two original walking prompts took **56.6 seconds combined**, down from 104.9 seconds. The game used the same GPT-6.3-Astra model and High thinking setting throughout. The player could refuse an escort, sketch, walk back and get a suggestion for a puppet show without accepting work.

[Timing and save evidence](dnd-stress-speed.json) · [Eight-scenario plan](DND_STRESS_TEST_PLAN.md) · [Earlier stress results](DND_STRESS_TEST_RESULTS.md)

## How long did a reply take?

| Player input | Earlier | Intermediate | Latest measured | DM calls, earlier → latest |
| --- | ---: | ---: | ---: | ---: |
| Decline the escort and walk to the overlook | 47.4 s | 40.1 s, 23.9 s | 19.7 s | 7 → 1 |
| Sketch for ten minutes, return and ask the clerk for news | 57.5 s | 52.8 s, 38.1 s | 36.9 s | 6 → 3 |
| Ask a boat seller for a price and decline to buy | 75.1 s | 57.5 s | 46.0 s | 8 → 3 |
| Scout the gravel shelf on foot | 85.6 s | 72.6 s, 66.1 s | 84.8 s | 11 → 7 |

Times run from request creation through the saved answer. They include model, authorization, local work and artwork waits. DM calls count storytelling rounds only. Results are individual observations, with different replies and genuine new rolls. They establish no guaranteed response time.

The first two comparisons use the previous report's baseline and identical prompts on fresh copies of the original offer. The boat comparison uses the first ferry inquiry in this rerun. Each trip to the gravel shelf used the same player words. The three repeated walks used the saved pre-walk game state with a fresh transcript, so only the last three walk timings share that setup. No live Valenthia save was used.

The long scouting turn needed real travel adjudication and an image search. The first attempt used an unsupported habitat name. A later attempt treated normal daylight as a change in the weather without evidence. The prompt now includes supported terrain values and distinguishes routine footing from weather changes. The game still rejects unsupported weather and applies the actual risk check. The last replay did not repeat the weather error. It still took **84.8 seconds** after two record lookups missed, the DM sent malformed action data and a subsequent step referenced a destination that had not yet been disclosed. All of those attempts were rejected. The successful walk rolled 95 on a d100 once and used one ration. Long trips remain above a minute in this sample.

## What the game did

| Scenario | Observation |
| --- | --- |
| Unexpected career | The seller asked 28 gp for a used boat with oars. The character held 15 gp before and after. No rental, job or payment followed. |
| Old promises | After 50 intervening turns the DM recalled a case due by dusk and correctly distinguished the refused letter delivery. The recap took 8.1 s. |
| Walk away and come back | The player left at 11:05, scouted at 12:35, abandoned the ferry idea before crossing and returned at 14:05. The return took 15.8 s. One daily roll and one ration covered both legs. The courier appointment and ledger promise stayed accepted, the escort stayed declined. |
| Combat | Dodge applied disadvantage to both attacks. The bear rolled 15 and 18, then 12 and 11. One hit cost 5 HP. Dodge ended at the next player turn with 23/28 HP. The response took 28.3 s. |
| Choice and advancement | The preview took 19.1 s and left level 1 and 9 HP intact. Separate confirmation applied Sorcerer 2 once, with Magic Missile and 16 HP. The 42 ms local confirmation is excluded from DM comparisons. |
| Three weeks away | The restored time was day 22 at 11:00. The interrupted 90-minute rest remained incomplete. The recap took 18.6 s and left the clock unchanged. |
| Trade | The merchant recap took 10.9 s. A single 50 cp purchase left one pane and 450 cp. |
| Quiet ending | Five minutes of whistling advanced the clock to 11:25. The escort remained completed. The reply took 29.2 s. |

## Illustrations and text

A separate reference request displayed a Pinterest longship, an ArtStation mountain fortress and a DeviantArt river bend together. The three saved image hashes matched the inspected public previews. The campaign stayed at revision 7. The app keeps source information behind **Image source** and omits credit lines in chat. Search results are references only. The game keeps rights metadata, verifies the actual picture and retains approved character likenesses. The game did not find a verified image for the green rowboat or for the gravel shelf on the original outing.

## What changed and how to repeat it

Ordinary actions can share one DM call and one draft. Event validation, independent authorization, dice, interruption handling and save receipts still run separately. A changed action invalidates a held draft. The game rechecks an existing answer when only the final decision or an illustration needed confirmation. The model receives relevant known locations, valid terrain names and applicable 2014 equipment references up front.

The 23 saved test exchanges include intermediate runs. The visible run used the Windows desktop development build with disposable campaigns and the authorized test profile on December 15, 2026. Repeat the exact inputs in the evidence file on clean copies. Compare saves, rolls, clocks and commitments as well as elapsed time. The build was updated in the workspace. The installed application was not replaced.

The Node 24 suite passed **1,105 tests** and the scripted departure run passed **25 of 25 checks**. The tests cover disconnection after staging, interrupted illustration delivery, and replay without repeated actions, searches or rolls. TypeScript checks and the desktop build passed. No blinded assessment of prose quality was performed. The earlier report tracks the separate endurance and campaign coverage limits.
