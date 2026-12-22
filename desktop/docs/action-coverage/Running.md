# Running level 1–8 tests

## Desktop timing in Alpha.38

Build the renderer first. In the isolated signed-in harness set `SDND_COVERAGE_UI=1` before launching Electron. The test opens a hidden, sandboxed desktop renderer in memory. It accepts only the test campaign and the scheduled message. It never starts background inference or selects a save from the player profile. The renderer uses the actual Send button, display, dice record and composer. The test adapter routes the request to the ordinary game service, projects the player view, and runs local maintenance against a fresh disposable database. The renderer runs without other installed-app windows, network art display or background jobs. An independent reopen checks identity, input, state, reply, rolls and outstanding requests.

Use `ms` for the conservative Send-to-display-and-readback measurement. It includes the renderer update and a second frame after the composer clears. `uiMs` ends at that frame. `serviceMs` is the narrower game service interval. Fixture preparation, the independent reboot check and sign-in time are outside the clock. `usage.rounds` records completed provider responses and tool names. `usage.recoveries` records automatic replacement calls within a round. Never merge a follow-up with the original sample. Inspect creature choices, ordinary action outcomes and any held dice before crediting the numerical gate.

In the endurance harness `SDND_KEEP_ENDURANCE=1` retains only its own synthetic test databases so different releases can open identical histories. Leave it unset to remove successful trial saves after measurement.

Use Node 24 in the desktop directory with the bundled references and dependencies prepared. The [baseline plan](README.md) and [searchable tables](Plan.html) define the workload. The planner is a source register. The results live in each run directory.

```sh
npm run test:coverage
node scripts/action-coverage/run.mjs single actions creatures
node scripts/action-coverage/run.mjs storage endurance soak saveScale
node --test tests/*.test.mjs
node scripts/dnd-stress-test.mjs
```

The first command runs the default offline groups sequentially. The second shows how to select groups for a focused check. The third adds real storage, scripted DM endurance an eight-hour wall-clock run and a separate save reopening benchmark. Each process prints a fresh temporary directory. Keep the index and group results. The runner exits nonzero on a failed assertion and records a separate exclusion status for choices above level 8. A missing result file means the group did not finish.

## Evidence by group

| Group | Tested behavior | Interpretation |
| --- | --- | --- |
| single, multi, advance | Legal sheet construction, prerequisite rejection, attack and slot progression, injury preservation during level gains | Covers the declared builds and advancement sequences. Other legal choice permutations remain possible. |
| registers, options | Feature visibility, spell list admission, off-list rejection, prerequisites, inventory, equipment prices, grants and companion builds | A valid grant or a visible card does not prove that its effect resolves in play. Compare the original default build with the specialized follow-up by ID. |
| variants | Explicit opt-in, alternate grant, duplicate choice, level boundary and replacement checks for 46 class features, plus the ordinary Paladin rank limit for Find Greater Steed | A named card and an equipped feature can still require a DM to apply their rules. |
| grants | Subclass spell lists at every unlocked level, Lore Bard admission and rejection, all ordinary spell command routes | A safe refusal of a direct cast still requires DM adjudication. Complex choice trees retain review markers. |
| opposition | Creature handoffs, all deep pairings with a Disengage response and a separate Stealth check, five breath cones and spider attacks | A creature whose special attack needs a DM defends on the local path. Story, special attacks and exact terrain still need review. |
| actions | Actual player attack and repeat limit, Dash and Disengage variants, Fighter resources, wizard spell costs, unlocks and denials | An unavailable reaction is tested separately from spending the reaction. |
| creatures | Stat block import, move descriptions, executable attack edges, critical hits, defenses and 13 × 53 matchup probes | A retained description does not exercise a special move. Conditional defenses that need adjudication must stop before HP changes. |
| pillars | Targeted mechanics, skill checks, witness boundaries, private knowledge and resource invariants at every core and subclass assignment | Each card exercises part of its scenario. A passing probe does not certify every branch or the prose. |
| sequences | Reproducible legal and illegal operations, encounter size and roster constraints | A failure includes its seed and the first failing prefix. The number of active participants is tested independently of encounter balance. |
| interactions | Crossed observer, range, concealment, order, reaction, defenses, witness, recovery, slot and interruption cases | An independent pair check covers the dimensions declared in each matrix. Four mutations verify that wrong values fail. Other rule interactions need separate cases. |
| scale | Named identity lookup, an early correction, crowded room, concurrent SQLite handles and 1/2/4/8 workers | Context assembly and storage timings exclude model latency. |
| stories | Six themes with acceptance and refusal paths, three reopens per path, history search, quest states, selected deeds, companions, levels and portable saves | Scripted evidence for persistence. Does not grade unprompted tactical or narrative choices. |
| saveScale | 100 and 1,000 turns with a level 8 Wizard and eight operation receipts per turn, opened twice | Compares the same workload across versions. Timings vary with disk contention. |
| storage, soak | Genuine elapsed time, idempotent commits, checkpoint reopen, export and reimport | These use a small synthetic state with a long history. No real account or UI is involved. |
| endurance | One thousand requests per class through the open DM request loop, two fixture replies per turn and real storage | Fixed observation tool and bounded context. Timing includes commits and evidence checks. |

## Isolation and signed-in trials

The default runner never starts Electron, connects a provider or opens an existing campaign. Each store is created under a newly allocated temporary root. Fixed faces and scripted authority are confined to test instances. Character and 2014 reference hashes must match the source register. Keep synthetic full data outside version control. Preserve original failures and report retests separately.

The separate Electron entry point is `scripts/action-coverage/signed.mjs`. Use a dedicated, already authorized test profile with its own empty campaigns directory. It requires the identical resolved `COVERAGE_PROFILE` and `SDND_TEST_USER_DATA` directories, a matching temporary-profile name, and the matching Electron user data switch. It never signs in or obtains credentials from another profile. Run only one instance. Set `SDND_FIRST_CASE` and `SDND_CASES` to a bounded slice. The `--pilot` switch selects the 24 controls. The `--sample` switch selects the 520-case schedule shuffled within levels using seed 3702014. Run only under an authorized plan with a budget for the selected slice. The harness caps total provider calls and stops for reported connection or usage limits. No purchase or fallback account is part of the runner.

Each turn starts from a new synthetic campaign ID in a fresh database. Cold means the database was reopened before submission. Long adds 100 history entries. Neither setting implies a machine restart or a 10,000-turn save. Timings run from submission to service return and local result lookup. The additional independent reopen checks the state, saved reply and rolls. The packaged UI is tested separately. For the player-visible latency gate, also measure rendering and when the composer is ready. Keep verified service timings separate from that measurement.

```sh
node scripts/action-coverage/summarize.mjs OFFLINE_ROOT OBSERVATIONS_FILE
```

The `--retest` switch defaults to the four pilot posture cases. Pass a comma-separated list in `SDND_RETEST_IDS` to use particular schedule IDs instead. Retests are flagged and excluded from primary statistics.

Use both `--retest --variants` with `SDND_FIRST_CASE=0` and `SDND_CASES=9` and leave `SDND_RETEST_IDS` unset for three independent phrasings of each of three high-risk actions. Each has a separate result ID. Review the actual next decision and recorded dice. The combat goal column is a mechanical proxy. It can miss a correct forced pause or incorrectly credit an action that lacked a required check. Read the review flags before treating any fast action as correct.

To resume an interrupted storage exercise, run `node scripts/action-coverage/soak.mjs --eight-hours` with `SDND_SOAK_RESUME` set to the original temporary directory's basename. The process accepts a synthetic checkpoint after the initial export, checks the last revision on a fresh database copy and excludes the pause from active time. Keep the original checkpoint and describe the new run as segmented. Use a fresh eight-hour run for uninterrupted process and memory measurements.

Use `--retest --checkpoints` with three cases starting at zero and no ID filter to exercise three reconstructed Sorcerer pauses. These synthetic scenes reproduce the opening dice recorded in verification runs. They test a compulsory melee choice, an opportunity reaction while moving north and an order to stand and Dodge after both successful saves. The fixture adapter is discarded before the measured request. A repeated start roll invalidates the result.

For recovery after an interruption, pass the isolated failed trial directory in `SDND_RETRY_PATH` and use the same dedicated test profile with `--replay`. A replay copies the failed trial into a fresh directory and checks the original input, revision, rolls, commit and independent reopen. Do not retry an account or quota failure.

The observation argument is optional. Additional disjoint primary files may follow. The summarizer rejects pilots, unexpected cases and duplicate IDs. It emits per-class, per-level and per-pillar counts, a timing summary, the entire signed-in schedule and a source review list. Unrun cases stay visible. A saved request is never sufficient evidence for semantic correctness. Inspect the player’s original intent, actual operation and resulting public text separately.

Before a release decision, inspect every flagged capability gap, unverified source branch and remaining rule interaction. The independent rules review, blind transcript grading, human play sessions and platform checks in the plan need their own evidence. The scripts never install a build, deploy a reference channel or update live play.
