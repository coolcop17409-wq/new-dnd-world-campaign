# Adventure delivery and independent activity

## Ownership

The desktop uses the shared geographic hierarchy, scoped template index, dependencies and city interfaces through `scene-index.mjs`. A campaign keeps its own actors, motives, discoveries, agreements, plans, ledger and quest status in its SQLite save. This work adds fields on individual local owners. Existing owners and their original deadlines remain valid. Imported campaigns keep their separate source-domain owners. No GitHub writer, maintenance task or wall clock runs these procedures.

The DM sees conditional preparation and private reviews. Players see what they were told, experienced or agreed to. A hidden lead or received report gives no player knowledge. Source updates can change reference suggestions, while local decisions and original source identities stay with their accepted events.

## From preparation to play

`adventureContext` combines current geography and local state with up to three candidates and two exact scoped passages. City, regional, continental and global routes come from the existing source graph. Related city and larger tracks carry the conditional interface. A multi-state local plan can use an applicable continental definition. A personal opening starts with this campaign's actual companion and a witnessed local event. The shared projection still withholds the original campaign's personal arcs. General local opportunities can grow from actual nearby events.

The shared library contains curated drafts. Root and direct dependency checks establish identity only. The app never auto-activates an adventure. The DM applies QDF-1 from `campaign/continuity/rules-quest-design.md` and the delivery procedure in `campaign/continuity/rules-dm-procedures.md`. G1 concerns the premise, actors and stakes. G2 concerns delivery, independent knowledge, access, means, funding, achievable choices and exit. G3 concerns actual encounter mechanics and resolution. A credible introduction does not resolve future encounter readiness.

The existing `record_fiction` tool handles the following stages.

1. A scoped `undertaking` may use `templateId` and its exact `template` path from the pinned shared edition. The local owner records the definition and manifest identities. An applicable actor, opportunity and selected rules still need review. Existing legacy path-only plans retain their previous behavior.
2. An `opportunity` with stage `eligible` records a concrete first step, access, knowledge, opposition, alternatives, funding and party-level range. It requires a present known lead and, for a city definition, a verified city match. It remains private preparation.
3. The watchdog checks recent direct conversations and flags unreviewed contacts. The DM may classify an actual compatible opportunity as `missed` using the dialogue event ID and a next trigger. The next compatible context prioritizes it. Mere contact does not increment the missed count. A skipped opening creates no automatic invitation.
4. Stage `introduced` requires an actual subsequent conversation by the lead heard by the player. The DM separately records a real `quest` offer with its `undertakingId` and terms. Acceptance or refusal uses the existing player authority review. Reopening a declined tracked offer requires explicit renewed authorization within that request, without accepting it.
5. The existing quest owner tracks active work, completion and failure. After closure, stage `consequence` links a later actual event to the local outcome. It grants no automatic reward, news or sequel.

One delivery record can cite a given conversation once. A request containing only private preparation cannot finish as a played event. None of the selection logic advances the clock.

## Plans, reviews and communication

A detailed `undertaking.plan` is grounded in a verified definition or a known actual trigger. It holds means, lead knowledge, other NPC participants, optional organization and dependencies, review interval and eligible wake event kinds. Its parent holds the objective, constraints, finite effort, required progress, sector and optional predeclared uncertainty. Organizations act through actual NPCs. The private owner index detects potential new signals from recent events known to the lead. A DM-confirmed `signal` moves a review forward to the current fictional minute. It never resolves an outcome or grants knowledge.

The existing due queue orders individual reviews, including unseen plans. A detailed plan checks applicable personnel and dependencies. Attempts consume effort, use the existing durable RNG for declared uncertainty and preserve failures. Holds retain effort. Overdue steps use their review minute and remain ordered by their next deadline. The normal time gate can still stop at an intervening deadline. A completion or failure never chooses the player's action.

The build pins the actual `engine/world-clock.js` factory at blob `3f674abcebb40680e0c283c6c8e81de1a1e2a7f9`. Each detailed step checks its previous review, outcome and successor against that factory. The desktop queue and finish gate retain responsibility for all other pending owners. The accepted event remains conditional on the atomic local commit.

For news, `dispatch.afterId` requires delivery of the same report to the next sender before forwarding. Each hop needs named endpoints, an available speaker and elapsed fictional travel. The pinned `engine/information-network.js` validator checks the full chain. The route stays private. A `briefing` allows a present known source or actual recipient to relay the exact statement once, retaining reported certainty.

## Limits and verification

The DM still judges credibility, delivery timing, whether particular facts justify a signal, and whether a new event really follows from an earlier one. The opportunity track covers conversations with a named lead. Direct discoveries can still use the existing exploration and observation tools. There is no automatic assignment of a quest to every object. The app does not certify draft publication readiness, simulate distant military or economic outcomes without adjudication, or infer actual travel times and funding from a title. The DM must supply the appropriate evidence and apply the relevant mechanics.

Run `node scripts/compile-shared.mjs` and then `node --test tests/adventure-delivery.test.mjs tests/living-world.test.mjs tests/scene-index.test.mjs` from the desktop directory. Tests use disposable saves and genuine local RNG. Scripted provider calls check DM tool execution, player-view filtering, export, import and retry. They cannot establish signed-in storytelling quality.
