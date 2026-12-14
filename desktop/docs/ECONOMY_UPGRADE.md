# Local enterprise and imported estate accounting

## Source boundaries

The shared Grain Into Gold model in `world/economy-models/grain-into-gold-inspired-v1.json` establishes the currency and accounting distinctions. The selected instance establishes titles, calendars, wages, funding and policy. The owner's `campaign/continuity/rules-estate-economy.md`, `data/estate/README.md`, dated registers and journals take precedence over historical property workbooks or forecasts. Instance-specific approvals do not follow a template into another save.

New campaigns continue to use the existing local undertaking, title transfer, independent reviews, named actors, purse checks, guarded operation IDs and private living ledger. Existing simple enterprises and earlier saves retain their original calculations. Players can ask a normal question or request a transaction in chat. The following technical protocol is for the DM. No manager window, additional save store, background simulation or external service is required.

## Detailed local books

1. Establish an NPC-run business with actual local rates, daily capacity, storage, named manager and any upkeep or tax payees. Use verified sources. Scheduling is preparation. An actual transfer of title still requires a deed, consent, both purses, and reviewed player authority.
2. At inception or a reconciled empty shift boundary call `record_fiction` with a `settle` event containing the enterprise id, `expectedRevision` (initially zero), and `entries`. Each entry needs a unique stable id and action. Never reset earlier balances. A successful batch increments the book revision once. Read it using `campaign_record_read` with collection `living` and the enterprise id.
3. The first entry is `open`. List the actual salaried staff and daily wages in copper, the distinct product grades and units, operational gates, days between wage settlements and tax period. Rates reconcile to the undertaking. The original manager remains responsible. A new hire must agree to their wage at the full shift boundary and starts prospectively.
4. Commission each gate only from an actual successful worker attempt or the business's successful independent review. Record separate performance evidence for outreach, contractor expenses, damage and repairs. Reusing a receipt cannot complete a second gate. An improvement is capitalized at actual invoiced cost. It does not imply an undocumented production increase.
5. Review at real deadlines. A review closes complete 24-hour shifts since the previous cutoff and preserves partial days. A hold, missing worker, uncommissioned gate, outstanding damage, absent material or full store limits production. Salaried staff and ongoing upkeep still incur actual obligations. Schedule review before a fresh operational decision. A due review is never automatic sale evidence.

The detailed schema is supplied on relevant economic requests through `ESTATE_DETAIL`. Keep each batch to one real decision. The processor stages all entries, staff, agreement, inventory and purse changes together and checks the balance equation before any save. A refused choice or invalid later leg rolls back the batch. The normal open DM atomic save remains the only local writer.

| Workflow | Checks and posting |
| --- | --- |
| Funding and supplies | Owner capital moves from a real purse. Raw purchases consume stock held by a distinct supplier under exact terms and transfer actual cash. |
| Production | Each grade declares one raw input ratio or extraction. A full shift uses the selected grade. Productive direct labor and actual materials enter inventory. Idle labor, management, security and upkeep are period expenses. |
| Contract and retention | `lead` records actual outreach. A new `contract` needs independently agreed item, quantity and total price. A returning customer's paid predecessor is linked without reusing its terms. |
| Fulfillment | `reserve` prevents another sale of the same grade. `ship` transfers quantity and proportional cost to transit. `accept` requires separate buyer acknowledgement, moves custody, recognizes income and releases COGS once. `return` restores exact stock cost without revenue. |
| Settlement | A real advance credits cash and a liability. Acceptance earns it, creating a receivable only for the remainder. `collect` and `pay` reduce existing balances. A returned lot's actual advance can be refunded. |
| Independent cash sale | An actual present NPC purchase needs matching trade and tender. Away from the player a fresh successful review can ground recorded buyer terms. A separate exact cash transaction consumes them once, moves goods and changes both balances. No remote automatic knowledge. |
| Staff authority | A player owner can expressly grant an expiring manager mandate with a cumulative due-bill payment limit and a separate sales quantity cap at or above list. Additional spending, hiring, funding, below-list terms or player purchases require a separate authority finding. |
| Tax | Local positive profit after operating expenses and COGS uses the established basis-point rate or explicitly sourced marginal brackets. Negative carry stays in the same account. Current accrual remains separate from closed bills. Tax settlement never duplicates expense. |

All copper and quantity values are safe integers. Weighted cost allocation uses integer arithmetic and retains the remainder on the original lot. Cash, inventory, transit, capital improvements and receivables less unpaid bills and advances must equal contributed capital plus earnings less assessed tax. Capital and accruals are never sold stock or player pocket money.

## Continuing a verified imported account

`inspect_source_domains` keeps original records and estimates private. An estate lookup now distinguishes imported inventory at its immutable cutoff from subsequent local postings. A supported Blackthorn account also has a read-only next-day rate preview. Unavailable coverage or unreconciled obligations must be investigated before posting.

- Existing domain checks still require an actual time interval, source pins, original predecessor, next review and evidence. Existing `estate_post`, `estate_transfer`, market ownership, stock, dealer reviews and limited disclosure remain available. A transfer requires the exact shared-fund mandate. Market workbooks under `trackers/csv/magic-shops/` provide offering and custody context only.
- For a proven Blackthorn full-day close, `estate_review` accepts `routine: "from-register"`. Cite the original `data/estate/blackthorn-rates.csv`. The app applies inclusive dated rates and the cumulative rounded upkeep difference as in `automation/routine_accruals.py`. Management pay and upkeep incur expense. Production labor initially remains a separate obligation awaiting actual allocation.
- For actual unchanged capacity and a verified matching shift only, include `repeatShiftDay` from the equivalent weekday in the last seven complete source days. Cite the original Work outcome record in prerequisite references, plus both PASS reports, original estate events and operational checkpoint in source references. The app checks the six-grade inventory legs and original cost basis, active payroll, and distinct supplier accrual. In the test reference, daily nonlabor totals **8.968 gp** on the supplier register and **8.98 gp** after the six separate stock roundings. Original sub-copper carry stays in fixed ten-thousandths. On a corresponding maintenance shift the production wage instead enters idle expense. No sale, task, inspection, remittance, paid outcome, or owner decision is copied.
- The historical journals and their reporting bridge remain immutable. This adapts `automation/estate_ledger.py`, `automation/blackthorn_operations.py`, and `automation/blackthorn_rules.py` principles. Existing order obligations, reservations, private information and physical verification do not authorize a sale or guarantee buyer acceptance.

## Limits

A local order ships and settles as one lot, with partial cash settlement supported. The detailed local model does not implement multi-input recipes, open market repricing, staff severance, automatic capacity increases or source-specific proportional part-day compensation. A price, hire, goal, service, need, opportunity or outcome still requires the DM to consult the owning source and resolve credible evidence. A language model's interpretation of that evidence remains fallible.

The exact repeated-shift bridge is deliberately narrow. It cannot price a changed historical product mix, reconcile a changed fractional supplier balance, release a pre-import reservation or reconstruct an arbitrary historical shipment. The automated Carrow share, legacy rolling tax adjustments, civic reserves, collection variance and full custom market turnover remain source-owned. Use supported proven legs for actual settlements only. Report unsupported calculations instead of substituting a generic tax, simulating receipts, or copying another campaign's rules. The tool reports these limits directly.

## Verification and timings

Run `npm run prepare`, then `node --test tests/estate-operations.test.mjs` and `node scripts/estate-benchmark.mjs` in the desktop directory. The tests use disposable campaigns, synthetic decisions and isolated copies of economic owner files. They do not perform live transactions. The hosted Python preview for a hypothetical seven-day window independently returned 49 gp management, 53.20 gp production payroll and 12.50 gp cumulative upkeep. The JavaScript test checks each day's rounding and the complete maintenance and production split.

For 1,000 in-memory reviews per case after ten warm-ups on Node 24.24, the original simple review and detailed review used identical production volumes and aggregate wages. One-day median took 0.0105 and 0.0160 ms respectively. Thirty-day median took 0.0089 and 0.0197 ms. These are CPU timings of the living-world review with synthetic actor helpers, excluding SQLite, the model, network and imported source parsing.
