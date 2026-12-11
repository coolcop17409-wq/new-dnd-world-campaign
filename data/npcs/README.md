# Recurring NPCs

Use the [registry](registry.csv) for a name, tier, stable ID and source locator. At a significant interaction open only the relevant profile, incoming or outgoing relationship rows and eligible private notes. `runtime/NPC_ACTIVE.md` is the generated shortcut for the pinned scene. A contact's recorded location or last letter is dated evidence. Verify transit, access and subsequent contact before placing that person in a scene.

## Ownership

| Question | Owning record |
| --- | --- |
| Who is this person, and how closely do we track them? | `registry.csv`; each ID survives aliases, promotion, retirement and changes of allegiance. `v` is a reserved relationship endpoint for the player. Explicitly grouped unnamed roles remain groups until play distinguishes individuals. |
| What shapes their conduct now? | `profiles/<id>.md` for indexed S/A/B actors. Tier C follows its evidence path and lookup text to a dated location and interaction. Material facts still solely in the older NPC register retain that owner until reconciled. |
| How does one person feel about another? | `relationships.csv`, one directed row per pair. Qualitative trust, respect, affection, fear, resentment, loyalty and alignment of interests each need their own evidence. Blank means unestablished. Do not infer reciprocity or V’s unspoken feelings. |
| What are they trying to accomplish? | `schemes.csv` for disclosed pursuits; private pursuits, undisclosed developments, beliefs, opposition and motives in `prep/dm-only/npcs/`. Quest field dossiers own encounter design, finite rosters, site state and revelation. |
| What actually changed? | `events.csv` indexes original accepted event IDs, campaign time, people affected, change, knowledge limit and source. Its private counterpart holds undisclosed actuals. The session/recovery source retains the exact original action and dice. Finance, inventory, custody, titles and character counters are posted only by their domain owners. |

Existing `campaign/continuity/npcs.md` and `npcs-contact-register.md` preserve the original text, names, testimony, voice and historical context. For a migrated field, edit its structured owner once; leave a pointer in an older consumer if required. An accepted correction or newer original recovery wins over all summaries. Use the original stable event ID for a later reconciliation. Where a source event contains both concealed and disclosed facts, keep one actual event owner and reveal only the witnessed part. Opening indexes cover selected consequential changes. Earlier evidence remains accessible without replaying it.

## Depth and promotion

| Tier | Maintain |
| --- | --- |
| S · rulers, major antagonists, central actors | Full profile, finite resources, scheme milestones, dependencies, opposition and possible permanent endings. |
| A · companions, family, major allies and rivals | Personal ambitions, relationships beyond V, voice, boundaries and development. Give active pursuits a scheme. |
| B · recurring officials, nobles, merchants, adventurers | Concise profile of motivation, current work, obligations, knowledge, terms and prior decisions. |
| C · minor or incidental | Identity or group description, dated location or last contact, evidence locator. |

Promote on demonstrated recurring stakes, sustained responsibility or a consequential relationship. Demote or retire after an arc ends or involvement recedes. Preserve the ID, history and unresolved obligations. Priority is editorial. It grants no encounter, survival, loyalty or escalation. Index a consequential person as soon as a regional outline, political office or faction plan establishes an independent stake, even before V hears their name. Use the DM-only registry for an unrevealed person and keep the source’s role ID or title when a name is unestablished. Before an introduction or promotion, reconcile current play with the source and any private outline. A first meeting can reveal a name or occupation while leaving allegiance and plans private.

## Profile fields

Disclosed profiles retain the exact single-file `**Focus.**` contract. Private profiles may use the explicitly supported city editorial layouts in `automation/build_npc_active.py`: a single named/stable-ID profile with a recognized substantive focus or actor paragraph, or one uniquely identified section/row in the registered Dunrath, Caer Veylan, Kithring or Embercrown cast owner. Arbitrary name mentions, duplicate sections, unsupported paths and metadata-only stubs fail. A private grouped profile is never a disclosed profile and does not enter the public scene lookup. Contact evidence remains mandatory for every profiled ID.


Record identity (background, age, appearance, voice and mannerisms), psychology (beliefs, desires, fears, flaws and prejudices), immediate goal, long-term ambition, finite resources and influence, named ties and obligations, directional attitudes toward V, actual knowledge, suspicions and errors, and what the person can concede or refuses. Include last evidenced location, activity and interactions, how a decision changed them, and their next feasible action if V stays away. Use an explicit unknown where a missing age, belief or relationship matters. Distinguish testimony, observed fact, inference, private fixed truth and conditional design. Put undisclosed secrets, intentions and future hooks in the private owner with a discovery route. Earlier appearance descriptions and approved likenesses keep their existing source.

## Elapsed-time procedure

1. At a meaningful time skip, scene change or sync, consider only actors with an active commitment, elapsed opportunity, actual incoming information or changed resource. Check the last resolved milestone and dated evidence. A return estimate or review date makes an action eligible for consideration. It establishes no result.
2. Check the actor’s own objective, what reached them and when, travel, people, funds, authority, opposition and prerequisites. Resolve the earliest feasible opportunities in causal order. Let ordinary activity proceed within an existing mandate. A blocked step holds only its dependents. Give allies, relatives, rivals and antagonists real alternatives unrelated to V.
3. The live DM independently adjudicates eligible attempts inside already established time. Fix the attempt, stakes, modifiers and thresholds before genuinely executed RNG when uncertain. Apply the repository RNG and interrupted-draw rules. Deterministic actions need evidence and a cause. Pause at a consequential opportunity for V to intervene while intervention is still possible. No one spends V’s resources or speaks for V.
4. Use the existing per-response immutable recovery and normal boundary sync. Include stable event ID, actual time, actors, prerequisite or scheme, evidence, knowledge holders, route and any domain effects. Preserve partial stages and exact receipts on retry. Update the latest milestone, relationship or profile only when changed. Resolve success, failure, exposure, abandonment, escalation, compromise, rival intervention and permanent loss on their merits. A prepared branch is never a completed milestone.
5. Quest Development prepares private ambitions, rivalries, independent choices and setbacks. Record Maintenance reconciles accepted events, including knowledge delivery and changed relationships. Estate Ledger Updates supplies original IDs for actual operations, costs or information reaching the individual. Existing consumer handoffs carry these effects once. Real-world scheduled runs cannot advance a scheme through fictional time, fabricate a reply or choose for V.

### Resolving a played interval

The live DM owns the decision. At each material advance, take the latest accepted starting checkpoint and the intended end time. Query the two scheme tables globally, including overdue checks. Add changed local triggers from actual receipts, correspondence, capacities or decisions. A day in `next_check` is the earliest planned time to consider the attempt. It promises no worker, delivery, audience or success. `signal` waits for one of the named changes in `wake_on`. An unmet antagonist may begin with something within their own control, such as inspecting their records or choosing which existing obligation to fund. Resolving that first step can itself produce the dispatch, disagreement or loss which wakes another scheme.

1. Start with the earliest opportunity. Check what the actor knows, wants, can afford and can actually reach, and who might oppose them. Resolve a feasible choice now. Declare stakes and modifiers and use genuine recorded RNG where the outcome is uncertain. An NPC may win, lose, abandon the project or permanently defeat a rival offscreen. If a prerequisite actually fails, record the specific obstacle and next time or changed condition. Repeatedly writing “still waiting” is insufficient when the actor has another feasible choice.
2. Apply the outcome to dependent opportunities in the same interval. Rerun selection through the intended end whenever a new timed review or local signal arises. An independent undertaking can pass several milestones in a long journey. Reuse a dated specialist result by its original ID. For a material choice V can perceive and reach, end the interval at the decision and hold only its dependents. A distant conflict, or a possible later rumor, does not reserve a veto for V.
3. Save the checks in causal order in the ordinary immutable gameplay chunk. New actual actions get their original accepted event, with before/after, costs, knowledge holders, disclosure route and genuine roll evidence where applicable. A check that merely holds a dependency is administrative metadata. Enter private developments in the DM-only owner and narrate only consequences V can perceive or has actually learned.
4. Preserve the next check and last receipt in the scheme owner at ordinary sync. If the chat ends earlier, the original chunk supplies both. When an owner lags, pass the verified pending NPC-bearing chunks in causal order (`--pending <path>` repeatedly) to the read-only selector and draft checker. The stored receipt ID is the original request ID plus slash and the one-based position in its checks. Replaying an already posted suffix cannot create another action. Retain the earliest unprocessed check privately if a source or the RNG is unavailable and resume there without replaying later accepted history.

`python3 -m automation.npc_scheme_review --check <draft.json>` verifies that every due or signaled scheme has a disposition through the actual cutoff, including successors due within it. Use the same pending suffix and changed signals as selection. See `automation/recovery/CHUNKS.md` for the small receipt format. This procedure takes effect from the verified D404 11:00 pause. The opening calendar is prospective preparation.

## What they would do without V

When developing or updating an S, A or B profile, give the person a specific choice they can make in their own life, with the means, place and knowledge they actually have. Include what a refusal, failed attempt or competing obligation would change. If liberty, contact or authority is unknown, name the missing evidence instead of filling the gap with an invented action. The conditional next move is unplayed preparation. Only accepted developments belong in the event index.

A disclosed project can have undisclosed milestones. In that case keep its single scheme row in the private index under its existing ID. Look up the actor there before resolving an eligible action. The shared profile carries only the last disclosed position. Review the latest accepted recovery and local estate records at the same in-game cutoff, and track who could have received each result.

## Live scene packet

The mandatory seven-question interaction gate is in `campaign/continuity/rules-dm-procedures.md` under **Significant recurring NPC encounters**. Answer silently in the verified scene packet. Reuse answers until time, knowledge, location, relationships, resources or the player’s actual approach changes. Surface the result through the NPC’s words and actions.

When updating `runtime/SCENE_CACHE.md` at a material transition, include a focus block with its exact accepted checkpoint, source recovery path, and the relevant IDs grouped under `present` and `reachable`. Reachable actors require actual contact. Omit distant schemes from this block. Run `python3 automation/build_npc_active.py` for the projection and `python3 automation/build_npc_active.py --check` for read-only validation. If a focus block is absent or belongs to a different scene, use scoped owner reads. Never regenerate the packet during unchanged combat or dialogue.
