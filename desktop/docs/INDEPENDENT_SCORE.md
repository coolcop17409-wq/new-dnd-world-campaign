# Independent gameplay assessment · 14 December 2026

**The offline desktop proxy scored 86.0 before and 87.5 after the initial integration.** Both fall short of 90 overall and the 80 minimum for imagery. Native ChatGPT, the signed-in Windows client and the final packaged build remain **unscored**. These trials establish no parity result.

I reviewed the recorded play independently of the implementation and the DM. I knew which build produced each run. The same DM agent handled both conditions through a file queue. Familiarity with the scenarios could influence the second run. Fourteen replies per build, across two separate campaigns, are too few to establish a reliable difference in general play.

## Evidence and method

The baseline was `3cd709f247541490bbca5724fb3719d2ae74b2b9`. The comparison used the 18:38:45 UTC development snapshot, identified by its source manifest in [the trial report](INDEPENDENT_UPGRADE.md). Both used the same pinned world, guidance and atlas, standard 2014 rules, delegated dice and local campaign store. External retrieval was deliberately offline. No production campaign was involved.

I compared the paired initial states, player prompts, responses, request records, receipts and post-turn snapshots. The starting state in each pair differed only in campaign and lineage IDs. All 28 committed request results matched the corresponding snapshots. All 80 queue request and response pairs matched their recorded hashes. No other-campaign canary appeared in those exchanges or the captured probes. The summaries below use zero-based turn numbers from the disposable runs. P denotes the eleven quay turns and M the three workshop and travel turns.

Scores are reviewer judgments in five-point increments using the requested quality bands. Each column stands on its own. I graded the observed replies, saved consequences and relevant evidence supplied to the DM. Where only preparation improved, I identify that explicitly. Unplayed scenarios carry no assumed success or failure. The total is the sum of each score multiplied by its percentage weight.

| Category | Weight | Baseline | Integrated | Evidence behind the rating |
|---|---:|---:|---:|---|
| Image relevance and delivery | 15% | 70 | 70 | P5 returned the correct approved Orsaven map. Both cached rasters matched the recorded SHA-256. Six other searches in P1, M0 and M1 yielded no image per build. Play continued with honest notices. P1 searched for wax, yet its unavailable-subject list recorded only the scene and Jessa. |
| GitHub source accuracy | 15% | 85 | 90 | Both P6 replies correctly distinguished Ilarath from Ilvaran and avoided inventing an appeal process. The integrated reply grounded a possible audience in the court's actual reception of delegations. The first packet supplied the city record. Follow-up world operations fell from six to one. Some probe matches were irrelevant. |
| Instruction adherence | 15% | 95 | 95 | All eight OOC turns per build left the saved state unchanged. A quote caused no purchase. P2 used the authorized roll once. P7 correctly distinguished Strength loss from damage with no encounter. |
| Adventure integration | 15% | 80 | 85 | P9 kept the dispute separate from an accepted quest. M0 closed the petition upon reading without a reward, vote or forced sequel. The increase credits the observed private review at closure, with scoped excerpts, conditional links and eligibility checks. Both players saw the same limited consequence. |
| Independent world simulation | 10% | 90 | 90 | P3 advanced exactly 20 minutes to Jessa's intervention. M1 resolved one authorized workshop batch on day 3 before arrival on day 22. M2 withheld untransmitted accounts. |
| Character and relationship continuity | 10% | 95 | 95 | P0 recovered the wax, steward and deadline across 50 intervening notes without claiming a handover. P10 used Jessa's trust over borrowed tools and distrust around creditors to deliver a personal refusal. |
| Estate and economic management | 10% | 95 | 95 | P8 rejected unrecorded ownership. M0 moved 15 cp from a 50 cp till to Jessa, leaving 35 cp and the player's 317 cp intact. M1 increased stock from 3 to 7, accrued 44 cp payroll and 6 cp upkeep, with no fabricated revenue. |
| Natural gameplay and pacing | 10% | 85 | 85 | Both shop exchanges used humor and left room for a decision. Travel respected the prepaid passage. Repeated image notices distracted from the scenes. The integrated saved question nudged the player toward approaching the stones while the character remained aboard. |
| **Weighted total** | **100%** | **86.0** | **87.5** | **Acceptance remains open.** |

## Integrity and remaining gaps

P2 disconnected after the durable roll. The recorded random source was `node_crypto_randomInt`. The baseline rolled 9 + 2 = 11 and the integrated run rolled 20 + 2 = 22 against DC 10. Each recovered the original receipt unchanged after reopen and retry. P4 recalled its own result. No critical breach was observed in these samples. This leaves broader integrity, privacy and isolation testing open.

The two sets of 15 first-request probes measured context only. A subsequent set of 15 confirmed the revised routing dropped the Priest stat block from the political question, combat from “No hit dice,” unrelated geography from the unnamed ruin and enterprise context from the quiet conversation. Median serialized request sizes were 109,569, 122,774 and 120,527 bytes respectively. The revised probes ended before any model answer, so they do not change the grades.

Actual city arrival, negotiation, ruin exploration, monster adjudication, major-arc consequences, restorative downtime, shared update adoption and extended campaign play remain unobserved here. The hearing, rules question, ruin approach and already-read petition each covered only part of those scenarios. The trials also lacked inline rendering, online candidate selection, model vision, homebrew eligibility and complex estate operations. Separate provider, automation and release checks cannot establish how a signed-in DM handles them.

For the live comparison, repeat the matched scenarios with independent rolls and fresh unscripted choices on disposable saves. Preserve the visible replies, rendered images, durable outcomes and exact model settings. Have an independent reviewer score each service separately against the same weights and inspect every critical gate before declaring acceptance.
