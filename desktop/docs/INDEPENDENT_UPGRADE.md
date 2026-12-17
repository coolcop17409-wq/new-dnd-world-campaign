# Independent gameplay trials • 14 December 2026

**Status.** Two matched offline runs with an independent model acting as DM are complete. The [separate reviewer](INDEPENDENT_SCORE.md) assesses the observed results. Native ChatGPT and authenticated desktop parity remain unmeasured. An authenticated Windows player profile and equivalent native project session were unavailable. Neither product can be assigned a verified score from these tests.

## Method and provenance

An agent who did not implement the game changes chose new player actions, examined actual provider requests and answered interactively through the existing AgentEvaluationProvider queue. The game executed the tool calls, permission checks, rules, random dice, deadlines, evidence writes and retries. No DM narration or tool response was scripted in the harness. The same agent handled both runs and knew the fixtures. The results demonstrate what a model could accomplish with the tools and context, with potential learning effects. They cannot establish unaided selection rates for any signed-in model. A second reviewer received the paired evidence after the run.

The test used the local service behind the desktop, with disposable synthetic SQLite campaigns. The provider had no account credentials. Network access was deliberately disabled to test fallback and match source versions. No production save or live writer was used. Each session ran with a separate foreign campaign and 102 earlier synthetic messages, including a reported promise followed by 50 exchanges of irrelevant dialogue. The harness checked isolation, closed and reopened the store before every input, and compared saved state across all OOC replies.

- Original desktop source was `3cd709f247541490bbca5724fb3719d2ae74b2b9`.
- The second run used an integrated development snapshot taken at 18:38 UTC. SHA-256 of the sorted source checksum manifest was `08d3f51654c07631a9cd167c35c0d89c85d7dc4c8110a5dc905675fcbe326ee0`. The manifest was made by running `find . -type f | LC_ALL=C sort | xargs sha256sum` inside the copy of desktop/src made at launch. Subsequent routing adjustments received separate first-request tests. The interactive results refer to the earlier snapshot.
- Both sessions pinned world content `3935fb4e31c8550e1b51ce298a759783cd250770` and guidance and visual references `a3ecf294c487dd04325e5564085457a7174059a5`. The fighter used standard 2014 rules with delegated dice. This run did not compare other homebrew selections.

## Paired observations

| Measured result | Original | Integrated |
| --- | ---: | ---: |
| Player messages, two campaigns combined | 14 | 14 |
| Changed / unchanged exchanges | 6 / 8 | 6 / 8 |
| Completed provider responses, including authority reviews | 42 | 38 |
| Game tool calls | 42 | 35 |
| Serialized requests, total bytes | 4,381,859 | 4,281,337 |
| Political question, provider responses / tool calls | 4 / 6 | 2 / 1 |
| Monster question, provider responses / tool calls | 3 / 2 | 1 / 0 |
| Three-message business and journey sequence, serialized bytes | 1,278,329 | 1,481,459 |
| Median first request size across 15 separate probes | 109,569 | 122,774 |

The balance check disconnected once in each run after dice persisted. A repeated Retry yielded one final event and the identical roll receipt within each campaign. The original rolled 9 + 2 = 11 and the integrated run rolled 20 + 2 = 22, both against DC 10. No player die was rerolled. The recovered character retained 3 gp, 1 sp and 7 cp. Both hearings ended at day 1, 11:20. Neither created a fee, vote or accepted job.

The larger initial context reduced manual retrieval in the political and monster questions. It increased request volume for the business and journey session. Bytes are JSON measurements of input, instructions and tools. The provider had no token counts or network timing, and time spent waiting for the evaluator was excluded from any performance claim. The deliberately injected disconnect is not counted as a completed response.

## Scenario coverage

| Scenario | What happened and what remains untested |
| --- | --- |
| Unfamiliar city | The proposed Ilarath arrival was a first-request probe only. It gained a direct city → Ilvaran → Orath reference. The party remained at its original quay pending actual travel. No city arrival was played. |
| Ordinary shop | Jessa quoted two copper and made a joke. The request for a price created no sale, promise or charge. |
| Recurring NPC | The cooper valued returned tools and independently refused permission to negotiate with creditors. No relationship or spending authority was inferred. |
| Old promise | The earlier note retained the vermilion wax, steward and third-bell deadline, without claiming that a handover occurred. Both versions already found this note. |
| Political negotiations | The agent answered an indirect institutional question from actual sources. The revised packet linked city and state, named the royal court and provided the owning political record. The hearing involved an independent NPC appeal. No binding treaty was tested. |
| Unknown ruin | A player aboard the barge could see the ruined lock's walk, with its far end obscured. No passage beyond the rubble or search was assumed. Further exploration received a packet probe only. |
| Unfamiliar monster | The agent answered a 2014 Shadow Strength Drain hypothetical from the exact creature record. No encounter was invented. This was a rules question, not a combat trial. |
| Quest completion | A fixture established delivery and public reading as the sole required terms. The agent closed the active petition without a vote, reward or compulsory sequel. A multi-session adventure was not completed. |
| Several weeks of travel | Paid and explicitly uneventful escorted passage took two days plus nineteen days. The day-three workshop deadline was processed between legs. Arrival was day 22 at 11:00, with no unearned news. Route danger and supplies were fixed by the fixture. |
| Downtime | Waiting twenty minutes brought the local scheme due. Jessa argued for delay. The character remained silent. A separate rest prompt tested retrieval only. |
| Estate | The workshop paid Jessa 15 cp from a 50 cp till. Her declared single two-day run produced four units, bringing stock to seven, with 44 cp payroll and 6 cp upkeep newly owed. No invented sales, taxes, continued production or personal charge. This exercised an existing simple enterprise, not the full new contract and grade workflow. |
| Restart | All submissions reopened the database. The forced disconnect retained a genuine draw and no duplicate turn. |
| Content update | Only the question about an atlas revision was probed. This exercise did not execute a remote publication or adoption. |
| Unavailable image | With web access unavailable, the DM searched for the stall and related subjects, recorded a fallback and continued. A separate approved Orsaven image produced a successful attachment receipt. No claim about external image relevance or actual renderer pixels. |
| Extended sequence | Eleven connected quay messages across repeated restarts plus three for the workshop and voyage. The two campaigns shared no state. This is too short to establish behavior across months of play. |

## Revision check

Fifteen additional first requests per version were captured before the provider could answer. The independent fixture runner stopped each one there and verified that the accepted state and control campaign did not change. The original mean or median of a network round trip cannot be inferred from these local measurements.

The first integration treated an OOC political question involving a priest as a creature encounter, treated resting without hit dice as combat and pulled an unrelated NPC into a city entry. After those findings were reported, a fresh 15-request pass no longer contained those three errors. The indirect promise question stopped requesting unrelated city, opportunity and visual material. Median first-request size dropped to 120,527 bytes. An OOC monster question still carried advisory encounter and visual context. Such cues cannot authorize a fight. The post-revision probe did not generate a new set of DM replies.

## Repeating the checks

Run from the desktop directory after installing dependencies and running `npm run prepare`. Each output directory must be new. These are private test artifacts. Keep them separate from installed saves.

```sh
node scripts/evaluate-gameplay.mjs probe /tmp/sdnd-probes
node scripts/evaluate-gameplay.mjs quay /tmp/sdnd-quay
node scripts/evaluate-gameplay.mjs barge /tmp/sdnd-barge
```

The last two commands wait for a model evaluator. For each pending file, read the request under the output's queue directory, including the instructions, exact prior results and available tools. Supply the independent model's JSON reply through `node scripts/answer-agent-evaluation.mjs /tmp/sdnd-quay/queue` on standard input, substituting the actual queue. The reply has a text string and a toolCalls array of objects with name and arguments. Let the runtime adjudicate before continuing. Do not reuse earlier answers. The harness intentionally requests an interruption during the exercise. After the run, use `node scripts/evaluate-gameplay.mjs audit /tmp/sdnd-quay` and the corresponding barge command. This audit checks the measured invariants of these trials. A valid different narrative may warrant human inspection of a failed expectation.

## Completing the signed-in comparison

1. Run `node scripts/evaluate-gameplay.mjs quay /tmp/sdnd-match-q --export` and `node scripts/evaluate-gameplay.mjs barge /tmp/sdnd-match-b --export`. Both exports and independent import/readback checks were exercised. Each generates a synthetic portable save and a scenario file for private evaluation.
2. In a separate Windows test profile, import each portable save once as a new campaign. Follow [the account check](LIVE_ACCOUNT_CHECK.md). Record the build, available model, reasoning setting, content pins and account connection status. Keep credentials out of evidence.
3. In isolated native chats with equivalent project guidance, explicitly disable production gameplay and writing. Supply only the corresponding synthetic snapshot and earlier messages from scenario.json as DM context. Withhold future player messages. Keep the same rules and reviewed world versions. Record any differences in tools or available models.
4. Submit the matching player messages individually. Give both DMs real, independent rolls. Compare legality, stakes, knowledge and consequences instead of forcing the same faces. Include a disconnected and restarted turn where possible. Record transcripts, actual images, tools, evidence and latency. Add fresh tests for each unplayed case in the table.
5. Have a blinded reviewer apply the eight categories and weights in the upgrade brief to each product separately. Require at least 90 overall, 80 in each category and no critical violations. If a category lacks evidence, leave it unscored and keep acceptance open.
