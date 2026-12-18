# Campaign automation over 360 elapsed days

All five desktop reviews completed at Days 31, 181 and 361 in a single new Dunwall save. A second independent run reached Day 361 and repeated the quest and maintenance reviews after corrections. All 17 signed-in responses used the selected model `gpt-6.3-astra` at high reasoning. The [run records](world-year-results.json) include model usage, timing, response ID hashes, input and draft checksums, accepted history hashes, and measurements from the three saved revisions.

## Test design

The test used the desktop app’s SQLite store, game rules, dice receipts, protected ChatGPT connection and normal private review worker. The control script played a fixed opening through level 3. Scripted inputs then exercised the clock, travel, enterprise, quest, dispatch, political and merchant rules. The test supplied initial NPC balances, actions and choices. The app rolled genuine uncertain outcomes. ChatGPT prepared the five reviews at each checkpoint. It did not narrate or choose 360 days of actions.

Every day the test stopped at due work, processed it in order and calculated all five local reviews. It saved each 30-day block, then checked the committed history. The first run made 1,800 daily local checks. The disposable scheduler used injected test dates at the milestones. The system clock, normal one-request-per-job daily limit, installed preferences and playable campaigns were left alone. Job execution was invoked directly. No real-time waiting or always-on operating system service was tested.

At each milestone the script compared the state and event chain before and after all model calls, checked for pending requests and duplicate runs, closed SQLite, and read the drafts back through the DM reader. A separate portable export and import of the live-tested final save retained all 15 private drafts and the same event chain. The imported copy had background consent off. No draft basis appeared in its player view.

## Comparison with the December 17 GitHub reports

| Area | Hosted evidence | What happened in the desktop run |
| --- | --- | --- |
| [Quests](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/automation/jobs/results/JOB-SCHEDULED-QUESTS-20261217.json) | The job checked witness knowledge, separate evidence paths and holds on introducing private material. | The initial story stayed closed. A refused job stayed refused. An active survey became completed. A later job failed. The next job was still an offer on Day 361. The reviews kept private activity separate from testimony. |
| [Estates](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/automation/jobs/results/JOB-SCHEDULED-ESTATES-20261217.json) | Seven accounts and 69 order references reconciled without an extra accrual. | The single test estate closed 360 shifts on a six-day calendar, accrued daily costs, hit capacity, made 12 sales and crossed four tax boundaries. Cash matched revenue less money actually paid at all three checks. |
| [Magic shops](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/automation/jobs/results/JOB-SCHEDULED-SHOPS-20261217.json) | No dealer review was due at the hosted cutoff. No roll or new stock was warranted. | Three incoming lots arrived on their own dates. There were 30 genuine turnover checks. Two lots were withdrawn, two remained available and no sale was invented. The model made no extra rolls. |
| [Atlas](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/automation/jobs/results/JOB-SCHEDULED-ATLAS-20261217.json) | Hosted geography and 34 city packages were checked. Site verification remained partial. | The desktop tracked 3, 9 and 15 completed legs. It distinguished the direction actually travelled from the reverse link and retained access checks for future trips. The test covered one city. |
| [Maintenance](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/main/automation/jobs/results/JOB-SCHEDULED-MAINTENANCE-20261217.json) | Hosted checkpoint, resource and NPC checks ran with some repository work blocked. | The NPC received the dispatch on Day 20. The player learned the report separately on Day 44. The private reporting chain survived long after the message left the recent event list. The player never received an inferred political outcome. |

## Reconciliation

All amounts below are copper pieces. The initial capital belonged to a synthetic buyer. The player’s 10 gp stayed unchanged.

| Recorded measurement | Day 31 | Day 181 | Day 361 |
| --- | ---: | ---: | ---: |
| Closed days | 30 | 180 | 360 |
| Units produced | 60 | 285 | 555 |
| Units sold | 45 | 270 | 540 |
| Units still on hand | 15 | 15 | 15 |
| Revenue | 900 | 5,400 | 10,800 |
| Payments made | 390 | 2,455 | 5,155 |
| Cash | 510 | 2,945 | 5,645 |
| Outstanding bills | 10 | 155 | 155 |
| Tax assessed to date | 0 | 210 | 510 |
| Tax accrued since last assessment | 50 | 90 | 90 |
| Market turnover checks | 2 | 13 | 30 |

The live model initially confused a political plan’s target of 19 steps with the number of attempts. The worker now separates attempts, failures, successful steps, goal and effort remaining. In the first run, 11 of 20 attempts succeeded. On the separate follow-up run, the live maintenance review correctly recorded 10 successes, 10 failures, 9 steps still needed and no remaining effort. The different totals came from new dice. Reaching the effort limit left the goal unmet.

The worker now carries trip evidence into quest preparation, preserves past production, collections and turnover, checks the continuity of shift postings, and separates NPC delivery from player disclosure. Older drafts remain available for comparison. They no longer automatically supply current terms after a new revision. Oversized requests drop whole records and identify omitted counts. Full save records remain local.

The comparison tests specific behaviors. A single city, enterprise and seller cannot establish parity with every hosted contract, publication workflow, source collection, campaign length or user choice. Long-running AI preparation is advisory. Player actions, actual deliveries, verified transactions and accepted play still control state changes.

## Reproduction

From the desktop directory, run `node --test tests/world-year.test.mjs` with a supported Node runtime for the offline regression, including a deliberate missing-posting check on a disposable copy. The signed-in diagnostic uses `node node_modules/electron/cli.js scripts/live-world-jobs.mjs --live --profile "<installed profile directory>" --year`. This makes up to 15 live calls using plan allowance. Replace `--year` with `--year-end --only quests,maintenance` to repeat just the two final reviews on a fresh, independently rolled scenario. Temporary databases contain private test material. The report here omits model prose, credentials and local profile paths.
