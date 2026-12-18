# Campaign automation in the desktop app

The Electron main process runs five local jobs for the open campaign. Users need no repository, GitHub token, operating system scheduler or ChatGPT automation. Existing saves pick up the checks on open. An imported campaign remains a local copy. No local job has a GitHub writer.

## What each job does

| Job | Automatic local work | Optional AI work | What changes during play |
| --- | --- | --- | --- |
| Atlas | Index known places and parent chains, record indexed changes, flag name conflicts and unconfirmed parents, identify routes to verify. Search the atlas by a known parent name. | Compare the current site to installed geography, jurisdictions and access evidence. | Discovery and journey tools record actual visits, routes and locations. No draft can reveal a place. |
| Estates | Reconcile detailed ledgers on copies, compare obligations and receivables, identify shift, payroll, tax, staff, inventory and delivery checks. | Review operating constraints, discrepancies, authority and next postings. | The estate resolver closes elapsed shifts and handles verified sales, payments and other operations. An unpaid invoice remains outstanding. |
| Quest development | Separate active, offered, unintroduced, declined and closed leads. Carry independent deadlines and pending news. | Check shared adventure readiness, geography, companions, clues, opposition, alternatives, mechanics and closure. | A genuine conversation or other eligible scene can establish an offer or consequence. No automatic acceptance, failure or reward. |
| Magic shops | Index contacts, inventory, incoming consignments and due reviews. Preserve empty survey results. | Prepare local sellers, item candidates, effects and terms to verify. | Local surveys and seller reviews use saved dice. A sourced piece has one current custodian. A purchase needs present participants, a current exact quote, verified player authority and funds. |
| Record maintenance | Check the accepted event chain, personal custody, open schemes, delivery status, private knowledge and due work. Rebuild pending journal views. | Identify discrepancies and unresolved commitments. | Corrections use the normal gameplay path. No silent repair of a counter, ledger, knowledge state or history. |

## Scheduling and privacy

- Opening or refreshing the active campaign checks its revision, reference selection and current UTC day. A local recheck also verifies the complete event chain. Repeated checks leave the accepted revision, pending decision and clock unchanged.
- Private preparation starts automatically for the open campaign with a connected ChatGPT account and a selected, available model. An explicit off persists locally for that save. A restored copy uses the connected default. Each in-flight request is bound to the campaign ID, folder, account connection and selected model. The worker starts after 12 idle seconds and requests one job at a time. It checks again after five minutes when the queue is empty. The daily limit is one reserved request per job per active save per UTC day. No backfill runs for missed days.
- Each pass uses the installed reference cache and a bounded selection of that save’s private records. AI preparation uses the player's connected model. The only available AI tool submits a proposed review. A rejected or malformed response, connection failure or interrupted reservation cannot create a campaign event. A reserved request can consume its daily slot even if the provider never received it.
- Pending and failed gameplay requests take precedence. If the user starts a turn, changes saves, switches account or exits, a late response cannot overwrite a newer review. The worker never resolves real dice, advances time, spends money or changes inventory while idle.
- Private work lives in the local SQLite table `campaign_work`. A portable save carries bounded private draft history. It excludes the local on/off preference and daily reservations. Checks rebuild after import. Save files contain DM-only information, so keep backups private.
- The DM gets relevant drafts with the ordinary turn context and can page a specific job with `campaign_record_read` using collection `review`. Drafts and summaries alone grant no source authority. The original context is retained across a retry. Detailed operations still require their normal evidence, authority, dice and accepted event.
- An unchanged world clock always means the same elapsed fictional time. A fortnight of travel during play can encounter multiple deadlines. A fortnight with the computer off creates no game events.

## Differences from the hosted campaign

The [360-day simulation report](WORLD_YEAR.md) compares one new save against the five hosted jobs at three milestones. It covers the operating calendar, private messages, directional travel, finite merchant stock and a separate live check of political progress. The normal app still schedules preparation by UTC day. Advancing the campaign several months does not itself trigger hundreds of ChatGPT requests.

See the [live comparison and test procedure](LIVE_WORLD_REVIEWS.md) for the December 17 checks against all five hosted jobs. The private worker uses the selected opening’s routes and scene evidence. New market research can suggest conditional 2014 SRD items before a survey. A survey, including a zero-contact survey, supersedes these suggestions. Changes to play preferences invalidate prior drafts.

## Upgrading from alpha.22

Alpha.23 rebuilds local checks on opening the save. Checksummed alpha.22 proposals can stay in the bounded private backup history. The app retires them from the DM context and review reader. Existing daily reservations still count. If a row reads “Prior draft retired”, the next request for that job can run on the next UTC day while the save is open, idle and opted in.

- Quest and maintenance reviews carry longer terms and distinguish a quest's status from the progress of an individual step. Directly conflicting status claims that name a tracked quest can cause a draft to be rejected. This check cannot detect every paraphrase. Verify proposals against the record before using them.
- Imported estate reviews include ledger keys and full unpaid totals alongside each selected account. The request identifies omitted bills, orders and accounts when the records exceed the available space. A reference alone establishes neither the creditor nor a payment deadline.
- Atlas review prioritizes nearby conflicts, then names other conflicts from the known map. Both known records accompany a duplicate name. A shared name or region does not establish identical places.

## Scope

Local play does not maintain a public atlas site, rewrite reference packages, operate repository pull requests or run a service on a closed computer. New saves develop independent businesses, sellers, opportunities and political plans from their own evidence. Valenthia's assets, private schemes, bespoke signed contracts and historical exemptions only exist in a verified source import. An AI review may identify missing data or unsupported actions. It cannot certify its own conclusions.

The primary checks are in `tests/world-jobs.test.mjs`, `tests/estate-operations.test.mjs`, `tests/economy-away.test.mjs`, `tests/living-world.test.mjs`, `tests/simulation-review.test.mjs` and `tests/local-maintenance.test.mjs`. Run `node scripts/world-jobs-smoke.mjs` after building the renderer to exercise the desktop controls in a disposable profile. Supplying an unpacked executable as the first argument checks a signed-out package. These automated tests use synthetic accounts or no account. They do not measure creative parity with a live signed-in ChatGPT session.
