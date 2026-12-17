# Estate and market playtest

This is a local development build from `codex/desktop-local-alpha` at `493b78f4`. It includes the earlier continuity changes. The live campaign and its original source files remain separate. Only accepted fictional time can put work on the local review queue. Opening a panel or leaving the app closed consumes no time.

## What happened over three weeks

A disposable test used the seven opening accounts and 69 finite order IDs in the pinned Day 462 packet. It closed Days 462 through 482. An independent control ran the same evidence without stopping. The second copy closed 11 days, reopened the SQLite database and continued for ten more days. Both produced matching account balances, order histories, receipt IDs and review positions.

| Fixture result at the start of Day 483 | Orders |
| --- | ---: |
| Work accepted and paid | 64 |
| Customer cancelled before work began | 1 |
| Waiting on available stone and inspection | 3 |
| Storage completed, awaiting release and 200 copper | 1 |

The opening books already included 244 copper of service charges. The later collections cleared those balances without earning them again. The test deliberately supplied customer responses and shift evidence. These numbers describe a regression case and have no effect on actual play. Separate tests exercise partial shipments, rejection, sale, replenishment and an interrupted trade route.

## Using the private tools

- Use `inspect_source_domains` with kind `economy`. Use an estate name or settlement for `id`, or null for all. Set `through` to the last visit to list changes **after** that time. Use `offset` to page through changes. The response includes the accepted cutoff, source commit, working balances, due orders and incoming loads. It grants the player no new knowledge.
- Inspect `due` before advancing time, then `order` by stable ID. Each order retains its signed terms, schedule, steward, opening charges, intake decision and current position. Resolve due work before closing that day. A missed appointment needs a specific obstacle and a dated retry. A customer can cancel before work or custody begins.
- Inspect `operations` for supported fields. Apply actual changes through `apply_source_domains`. Each order step cites the pinned disposition, prerequisites, custody, current cash and previous receipt. A later step in the same batch can refer to operation one as `@1`. A failure discards the batch. Direct manual postings cannot use an indexed order or invoice as a second payment path.
- Inspect `market_book` by settlement. At a new location, an observed on-site discovery and the owning shop tables are required for preparation. A rumor, map pin or earlier zero-contact draw cannot open a shop. Use `templates` by town or village to screen local candidates before the random draw.
- Keep offscreen results private. Use a credible observation, a conversation or a delivered report before disclosing anything. An in-person purchase still requires current terms, an actual seller and player authorization.

## Operating rules

The order bridge handles the signed service lines and finite half-tonne stone pickups in this checkpoint. Service work requires a distinct staffed slot and evidence of capacity. Nightly storage on the applicable accounts uses cumulative rounding. Other services earn on acceptance. Customer-owned goods stay outside estate stock. Each load moves through reservation, buyer-grade clearance, dispatch and acceptance or return. Cost stays in transit until acceptance. Collections require a distinct tender and a balance due.

City preparation uses a compatible one-use package and the individual review offsets in the dealer table. Rural preparation saves the contact count and draws eligible templates in numeric order without repeating a local seller or item. It schedules a first check after 21 days for a sale model and 35 for other rural contacts. Newly bound contacts begin with zero available units until actual title, custody and permission are recorded. Prepared maker contacts carry no finished stock.

For uncertain single open offers, the host checks the chance of change, then draws among feasible outcomes using the registered relative weights. An actual outside sale records proceeds. A replacement needs a distinct piece. Incoming consignments have a route, supplier and earliest arrival day. The shared clock stops for disposition. A documented interruption delays current loads on that route only. It does not reset asking prices.

Fresh local enterprises can schedule customer follow-ups, retry a missed visit, lose a customer or issue a quote. Booking requires the buyer's current agreement. An optional six-day work cycle leaves other businesses on their own seven-day schedules. Daily bills keep the same identity when a longer period is reviewed together. The 360-day fixture compares daily, six-day and quarterly reviews.

The Tower's pinned operating policy enables separate six-day, quarter-end and annual review prompts. Existing payroll bills retain their recorded dates. A review alone creates no levy, income, collection or payment.

## Boundaries

- Earlier local imports can adopt the index prospectively after the existing backup step. A conflicting service posting, previously advanced books or unmatched order evidence leaves the affected history held for reconciliation. The application never replays the campaign to fill a gap.
- The DM must establish real staff availability, equipment, access, customer decisions, compatible sources, title and route evidence. A stated capacity slot prevents duplicate use of that slot. There is no general-purpose fleet or labor planner.
- Standing programmes outside the 69 indexed orders, custom changes to production mix, complete civic tax and harvest assessment, Blackthorn tax and Carrow carry, and automatic maker commission fulfillment remain outside this bridge. External seller proceeds are a private sales record. They do not create a second personal purse.
- The development build uses the normal desktop profile when launched directly. Use a disposable campaign for experiments. Keep the entire unpacked directory together.

## Verification

All 13 new regression cases passed on Windows. The full run passed 929 of 932 tests with no skips. Windows denied symbolic-link creation in the existing content, reference image and visual repository tests. Those three checks remain unverified on this machine.

TypeScript and the renderer build passed. I checked the packaged Windows app with a disposable profile, including the speech runtime, seven panels, preset and custom character creation, export, restore and restart. The 100 runtime modules and compiled renderer matched the workspace. The archive contained no raw campaign directories or saves. Signed-in model play was not tested.

The unpacked Windows x64 build at `release/economy/win-unpacked` is unsigned and retains the alpha.6 label. The SHA-256 of `resources/app.asar` is `7fb2ae3228a58d477c7dffa79e95319e33b1160f535447018d18631e313009c1`.

To reproduce the simulation checks with the project dependencies available, run these commands in `desktop` using Node 24.

```powershell
node scripts/compile-shared.mjs
node --test tests/economy-away.test.mjs tests/estate-operations.test.mjs tests/simulation-review.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```
