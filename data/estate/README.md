# Estate journals — active GitHub owners

GitHub is authoritative following the owner-directed 2026-11-20 cutover. Root `README.md`, `AGENTS.md`, live `campaign/continuity/readme.md`, current campaign rules and the latest accepted player rulings govern. Do not write campaign state back to Drive. `trackers/csv/property/` and workbook exports preserve the imported reference position and historical formulas; they are not the destination for new transactions.

## Live owners and boundaries

- `events.csv`: append-only economic legs: cash, incurred obligations, payments, income, receivables, tax/Carrow, transfers, other estate inventory. Each event has a stable ID, actual day, estate, evidence and appropriate liability/receivable/stock key. A payment clears its original liability without repeating expense. A collection clears its receivable without repeating income.
- `blackthorn-operations-events.csv`: actual six-grade production, maintenance/idle labor, dispatch, acceptance, sales, stock costs and returns. The replay bridges these events into the financial report; do not copy their income, cash or inventory effects into `events.csv` again.
- `operational-checkpoint.csv`: dated operational outcomes, durable offscreen draw stages, live order/readiness overlays, customer custody, fleet status, request dispositions, dependencies, next triggers and scoped administrative receipts. `Blackthorn order` records with `Confirmed` status contain the order schema in JSON. `Prerequisite` records with `Complete` status identify the actual day and all applicable gate evidence. An `Estate registration` row with `Registered` status and an evidenced appointment day, source and steward opens a separate post-snapshot account. Registration records the actual legal and operating scope. These rows overlay reference schedules/orders in the replay. Preparation, quotations and open requests are not transactions.
- `routine-accrual-meta.json`: verified Blackthorn closed-day marker and separately identified elapsed current-day activity. It must not advance before dependent journal entries reconcile. Other estates' coverage is recorded explicitly in `operational-checkpoint.csv`.
- `snapshot-meta.json`: immutable opening-reference boundary, **not** the present posting cutoff. Original cashbook IDs in `baseline_event_ids` identify the imported Day231 cash snapshot. Liabilities/stock and Blackthorn operation history close at Day230. New Day231 operations therefore legitimately follow the Day230 operation close without becoming part of the imported Day231 cash snapshot.
- Opening balances, liabilities, inventory, tax checkpoint and rates retain their original meanings. Do not reset historical carry or post them twice. Opening receivables were zero. The six opening Blackthorn grades were physically verified on Day231; the F03 eight-ton lot is a non-additive subset.
- `fixed-assets.csv`, `movable-assets.csv`, `valuations.csv` retain recorded ownership/cost/valuation limits. Blackthorn's adopted 8,000gp aggregate estimate is not additive to component values; its cash/stock/liability valuation boundary remains undefined. New fleet location and operating findings overlay in the operational journal.

## Actual posting and safety

Use signed cash and balance deltas with positive income/expense amounts for ordinary events. Explicit retrospective reversals require an exact resolved authorization manifest and `retcon_adjustment`; unmanifested negative income/expense is rejected. Keep estate accounts separate. A customer advance increases cash and a liability, then actual accepted service earns income and clears that advance. Customer-owned grain, meal, cargo and storage lots remain custody records, never House-owned stock. Describe quantity units explicitly: Blackthorn stock is tonnes; the current Miregate pilot is pounds.

Preserve physical stock, reservations, in-transit ownership/cost and buyer acceptance separately. Physical `verified` status is not buyer-quality certification. Under the explicit Day200redo, the Miregate pilot completed/sold233 with no current inventory; the old rejected244lot is superseded evidence. No sale/shipment may bypass its actual readiness and acceptance gates. Dispatch releases the corresponding on-site reservation and moves the same quantity/cost into transit; acceptance earns revenue and releases COGS once. Later payment is a distinct leg.

The source payroll cycle is 201+7n. Pay only actual earned work, from the owning estate's funds; Meret's combined wage is paid once through Miregate. Current-day completed work can be recorded while the full daily close remains open. Never prepay unworked time. D231-ESTATE-NO-RESERVES-001 abolishes all discretionary reserves and cash floors. Cash less actual obligations is informational; a proposed budget is not a payable or restricted cash.

Blackthorn's adopted nonlabor grade costs include routine care of Hedda's existing draft pair once. V's additional four coach horses and packed feed remain separate evidenced character/estate facts. Do not invent extraordinary treatment, horse purchases or a second feed charge. Routine upkeep, outward freight, payroll, capital work and stock cost remain distinct.

Blackthorn tax is 10% of positive cumulative taxable operating profit, including the adopted startup treatment and historical carry. First period remains Day59–271, payable272. Carrow remains 3% of positive cumulative gross profit under the adopted basis, payable with tax, capped at2,900gp excluding the old100gp deposit, expiring at Day5534. Accrue the rolling first bill from actual earned activity; an open tax period is not a tax holiday. Record assessment changes separately from cash payments. Other estates retain their own first-period startup losses and 10% positive-profit rules; no cross-estate netting. Do not erase unpaid bills when dates pass.

## Recovery and verification

Use RUN-PROTOCOL-v2 and the single live writer slot in `campaign/continuity/readme.md`. Read and guard the GitHub branch head and affected blob SHAs. Persist and read back PREPARED/DRAW_STARTED before offscreen RNG, then RESOLVED before dependent postings. An unrecoverable started draw is held, never replaced. Determined competent work uses no roll. Draw/task estimates are not reconstructed NPC statistics. Historical outcomes are not rerolled without explicit player retcon. D244-ESTATE-REDO-D200-001 is that bounded exception; its replacement draws must never be rerolled.

Re-read before writing; use scoped atomic Git trees/commits and expected-head updates. Rebuild `blackthorn_operations.py`, `estate_ledger.py`, `blackthorn_tax.py`, `estate_audit.py`, tracker validation and dashboard/packet as appropriate. Validate source IDs, actual cash, payable/receivable balances, physical/cost roll-forward and all applicable service prerequisites. Tests validate implementation, not campaign outcomes. Record the successful posting cutoff only after saved dependent entries verify. Preserve a recovery receipt for any partial write.

`migration/TEST_REPORT.md` remains the post-cutover validation backlog. A real full F03 dispatch/acceptance/receivable/collection chain does not prove every partial-delivery case or all possible service dependencies. Do not relabel those broader checks passed.

## Latest estate run

D368-WT-COLLECTION-VARIANCE-001 governs actual Western Customs Tower collection rounds. The Day 360 filing has 38.24 gp outstanding and 0 gp collected through Day 368 about 11:40. The first collection round is Day 369. The two original tax legs now reference the verified filing prerequisite. The historical 51-finding replay below predates this link repair.

D368-ESTATE-D367-CLOSE-001 / D368-ESTATE-VERIFY-001 record source coverage through full Day367 and elapsed Day368~11:00, not the remaining Day368 close. The later owner-approved D368-WT-RECONSTRUCTED-TAX-REGISTER-001 in RULES and D360-WT-TAX-SETTLEMENT-001 in the operational journal supersede the earlier missing-tax-base blocker; the two D360-WT-TAX-* economic legs are assessed receivables, unpaid. Day369 engineer inspection/payment, payroll and collections remain actual-condition dependent. Current dated source rows supersede the historical run paragraphs below.

Scoped maintenance ADMIN-MAINT-D368-20261130-01, tested main2a5a92efe1684b3dd005ca1748a821e1526b4a8c: run `python automation/blackthorn_operations.py` **before** `python automation/estate_ledger.py`, as estate-audit.yml already does. Blackthorn PASS1128 events; ledger CHECK4635 unique events/51 findings (49 existing D367 missing schedule references; two D360 tax legs lack prerequisite_ref). C266-ARCH-RES-245 has its original producer C266-BT-PROD-245-BT-STOCK-PREMIUM-ARCH-STONE; the bridge supplies the BT-OPS-prefixed predecessor from the matching generated operations report. Running the ledger without that dependency can report a missing predecessor; never duplicate either source event to cure it. The Day360 tax ruling is accepted but its required evidence/task references remain an Estates verification dependency. Full finding IDs and next checks: existing maintenance receipt and sync-repair/IMPLEMENTATION_REPORT.md. This is scoped verification, not a full-ledger pass or new economic activity.


D356-EST covers all seven accounts through Day 356 about 19:35, with full closes through 355. D356-EST-REGIONAL owns the funded crossing work, tower payroll exception and separate conditional ancestral-seat account. D356-EST-RESULT and its corrective supplement own new customer responses and actual technical results. Use the dated order rows for fulfillment, collections, retention and outstanding service dates. The Day338 owner capital leg is paired with the single matching debit in the character journal.

D337-ESTATE records completed Days 334–336 and elapsed Day 337 through about 11:30. Two separate stewardship accounts begin on their actual appointment days. Silverward’s 15gp Day334 payday is overdue pending lawful funding. Western Customs Tower’s first payday is 341. The Fort’s submitted 120gp return is due 343. For booked work and the open morning shifts see the dated customer orders in the operational journal.

D334-ESTATES reconciles the four estates from the Day 325 close and previously posted Day 326 activity through the Day 333 close and elapsed Day 334 daylight (about 18:33). Use the newest per-estate coverage entries in `operational-checkpoint.csv`; the D334 work rows carry finite future jobs, remaining storage custody, the BARGE01 Day 335 return, the next Crown return on Day 336, and the earliest possible arrival of named buyer replies on Day 341. Day 327 and Day 334 settlements, actual costs and cumulative liabilities are recorded in the journals. Detailed commercial decisions, original dice and local information dates are in D334-ESTATES-RESOLVED and D334-ESTATES-BIDS-RESOLVED.

D326-RIVER-REPLIES completes the Day 244–326 Miregate and Reedbed outreach correction. Each of the 83 paired outreach days now has a dated disposition. The operational journal identifies every accepted order, each service date, original dice, declines, unavailable slots and previously settled decisions. The economic journal records elapsed performance and cash, with open storage earned by ton-day. Five booked Miregate jobs await their service dates and one storage lot awaits release on Day 330. The completed close remains Day 325.

Going forward, Meret and the Reedbed leads pursue distinct, reachable customers on staffed days while contribution fails to cover wages and upkeep sustainably. On rest days use the established duty-desk contact route where feasible. Preserve each customer’s own reply and return date while pursuing other customers. Each elapsed opportunity needs a response or specific dated dependency, fulfillment when feasible, a repeat offer at first successful contact and separate earned/collected postings. The next local work includes Day 327 bakery pickup, Day 329 bakery pickup and storage intake, Day 330 grain release, Day 331 berth work and Days 332–334 local passage. Recheck actual shared capacity and already-booked work.

D326-ESTATE-CATCHUP-001 advances all four registered estates from the verified Day319 close through completed Day325 and separately posts elapsed Day326 daytime at the accepted ~17:15 recovery checkpoint. Durable draw D326-ESTATE-DRAW-01 owns the Blackthorn catalog contact, Miregate market contact and Reedbed passing-trade demand exactly once; routine fulfillment, production, payroll, upkeep, storage, Crown duty, tax and Carrow remain deterministic. Day326 is not a full close. The Day327 catalog pickup, Day328 Miregate second shift and queued Reedbed storage remain unearned. Exact balances, stock, bookings and verification are in the journals/report; V and the active scene are unchanged.

D320-ESTATE-CATCHUP-001 remains the prior verified close through Day319 plus elapsed Day320 morning. Its outcomes and original draw are preserved and were not rerolled by D326.

D281-ESTATE-CATCHUP-001 closes all four registered estates through Day280 and separately posts elapsed Day281 daytime through the accepted ~20:36 recovery cutoff. D281-ESTATE-DRAW-01 records Miregate outlet assent and Reedbed passing-trade outcomes once. Current-day night/full close remains open; V, the active Kestrel scene and personal resources are unchanged. Exact balances and open commitments are in the verified journals/report.

D279-MIREGATE-VISIT236-MANAGEMENT-RECON-001 corrects omitted management from236visit/237departure. VISIT236-* owns new retrospective customer acquisition, finite fulfilled work, retention/pricing responses and farm sowing272 without replaying existing trade/rolls/payments. Operational journal owns detailed results and first-load capacity correction; events.csv owns actual financial legs; VISIT236-ADMIN owns verification. Accounting remains278close plus279~10:25morning. Miregate outlet/pricing work remains active; four acres now sown, next grower review280, indicative maturity392–422. Earlier current farm-input holds are superseded by performed work. Caereth whole-route/sample terms remain a separate unresolved proposal.

D279-ESTATE-CATCHUP-001 owns the new chronological catch-up: remainder266storage and full267–278work, plus279~10:25morning custody/contacts. Financial owner batch f7c648597fdb5712215fee7d1eb91523394c20f2 was exact-readback verified before advancing the close marker. All four estates close through278;279daytime/night remains open, with no whole279production, wages, ton-days or afternoon service fees. C279-* outcomes, request dispositions and COVERAGE-D279-* own current status; ADMIN-ESTATE-D279-20261122-01 owns verification. First Blackthorn tax149.21gp and Carrow112.22gp were actually settled272; new272–361 accruals are separate. Farm conditional2.5cp meal offtake still needs crop/seed/sowing-window input; Caereth route/full-price/sample terms remain held. No personal-resource or live-checkpoint change.

Previous run (dated history): D266-ESTATE-CATCHUP-001 owns the new245–266 chronological run, including remaining244storage. Owning financial batch cfcb1d706406e7f93c7b9802f61fa2cc037c1b33 was exact-readback verified before advancing the daily marker: fullclose265 plus elapsed266daytime;266night/storage remainder staysopen. Consult ADMIN-ESTATE-D266-20261121-01 and COVERAGE-D266-* for verification and precise Caerethquote/farm-proposal limits. Current future commitments/custody are C266-NEXT-*/C266-CUSTODY/C266-RB-CUSTODY. Older paragraphs below describe their recording-day position, not later balances.

Prior run: 
D244-ESTATE-CATCHUP-001 is newly authorized offscreen adjudication through the live Day244 early-evening checkpoint, preserving V's scene and choices. It covers completed Days231–243 and separately recorded elapsed Day244 work; Day244 is not a completed night/calendar close. Consult the verified coverage receipt in `operational-checkpoint.csv`, actual journals and generated report for saved balances and any remaining gaps. The punt is operational by accepted Day235 ruling and has a Day237 passenger finding; its missing historical repair cost is now resolved by D244-MIREGATE-PUNT-COST-RECON-001:20gp ordinary restoration recognized235 and settled244, with existing operation/capacity preserved. Pending technical and commercial requests retain their precise prerequisites and owners in the operational journal.

## Routine competence clarification

Apply `D244-ESTATE-ROUTINE-COMPETENCE-001` in `campaign/continuity/rules-estate-economy.md` to all new estate adjudication. Separate journal legs do not require separate random success gates. Record ordinary professional readiness/fulfillment directly when its real prerequisites are satisfied; roll only for identified material uncertainty. Existing outcomes and pending work are preserved. The scoped implementation/verification receipt is `ADMIN-ESTATE-COMPETENCE-D244-001` in `operational-checkpoint.csv`.

## Day200 retrospective replacement — D244-ESTATE-REDO-D200-001

The explicit player redo makes R200-FIN-* manifests and signed R200-* economic corrections current through Day244earlyevening. Original snapshots/rolls remain superseded history. Blackthorn `Status=retcon` operations replace exactly the manifest’s200–244source IDs for physical replay; they do not bridge full income twice. Old financial bridge plus exact net corrections preserves imported opening checks. Current stock must match corrected replay; later operations use its corrected cost basis.

Full close243; elapsed244daytime only. Fort duty225 after224acceptance,120gp due245notcollected. Reedbed safe service222 and BARGE01upper8t voyage delivered242/returned243. Miregate pilot sold233; no rejected244lot. Current requests explicitly supersede obsolete holds/customer dates. No capital transfer charged again. The later D244-MIREGATE-PUNT-COST-RECON-001 resolves the former punt cost gap; retain prior unknown-cost notes as history. ADMIN-ESTATE-REDO-D244-001 owns verification/handoffs.

## Active customer acquisition — D244-ESTATE-PROSPECT-SINCE-START-001

All registered stewards actively prospect for every currently available and realistically producible product/service from their actual beginnings. Current live briefs are PS244-BRIEF-*; PS244-ACTIVE-MANDATE persists this continuing request. The latest RULES supersedes the old ordinary-new-Orsaven-customer restriction to V. Preopening outreach is permitted; work/income requires real operating capacity. Existing historical all-surplus sales, prior resolved outcomes and capital transfers are preserved once.

PS244-DRAW-01 owns fourteen distinct resolved new customer decisions; never reroll. `Status=supplement` Blackthorn operations add omitted actual pickups to the prior canonical replay. The exact bounded `Blackthorn retrospective supplement` manifest validates full rows/authority; original financial bridge remains immutable and PS244-FIN-* records own exact net corrections, actual dates, cash/capacity proof and source IDs. Later operations use the updated stock cost. Retrospective financial adjustments sort after original/bridged entries on their recording day so an actual day244stock reservation cannot precede its own production. No wholesale replacement of the earlier redo.

New live priorities: PS-BT-E1tarchitectural253order (.114actualreserved/.886futureoutput); PS-MG-F4tstorageuntil246 with1.15unearnedadvance at244; existing245crewplan,248F04arrival,250NorthQuayreadiness and named slots remain. No further Housegrainpilot/passengertrip/250bargejob after declined offers. Fort's existing Crown duty/245collection continues, no extra private fee. The later D244-MIREGATE-PUNT-COST-RECON-001 resolves the historical punt cost and settlement. Fullclose243 and elapsed244only; ADMIN-ESTATE-PROSPECT-D244-001 owns this supplement's verification and per-consumer handoffs.

## Punt repair settlement — D244-MIREGATE-PUNT-COST-RECON-001

The player's explicit request to determine/reconcile the omitted cost is resolved as new scoped retrospective adjudication, not a recovered old invoice. Fixed complete bill20gp:12gp independent professional service at existing4gp/bench-day benchmark plus8gp newly agreed delivered materials. Recognize ordinary reinstatement expense/payable at accepted usable235completion; Meret pays20gp244 from Miregate. Journal IDs MG-PUNT-RECON-COST-D235 and MG-PUNT-RECON-PAY-D244 clear the same liability once. This closes only the missing punt cost/payment dependency after verification. Keep its235operational status,237capacity and239return; no new repair, V instruction, cash transfer, test or boat valuation.

## Same-day source ordering

New economic event types ending `_after_event` use `reference_id` to name an exact same-day predecessor event. The ledger preserves legacy ordering for all other rows and rejects missing, cross-day or cyclic predecessors. This records production before its reservation and adopted opening corrections before dependent remaining-day earnings; it never bypasses physical, liability, prerequisite or amount checks.

A new `tax_adjustment_before_event` can name an original same-day tax adjustment on the same estate and liability. This preserves the sequence of a retrospective reassessment followed by an existing credit without rewriting the original row. All balance checks still apply.


## D388 estate reconciliation of the Day368 shared-fund order

Hessa Marr administers a shared fund for Silverward Crossing and the Vaishnavi ancestral seat. From receipt of V’s instructions on Day373 she may use available capital and realized receipts for either site, after actual obligations. Record site-specific expenses, assets, earnings and balanced internal allocations. Other estates and third-party assets stay separate. The Exchange accepted V’s 1,000 gp on Day368 and paid Hessa on Day373. The D383 steward report confirms receipt and the three submitted Crown field inspections. See data/estate/operational-checkpoint.csv under D373-HESSA-1000GP-DRAFT-SETTLED-NEWS-D383-001 and D383-PRIORITY-ESTATE-CIRCUIT-THREE-INSPECTIONS-REPORTED-001.

## Day 462 estate posting cutoff

All seven estate accounts close through Day 461. Day 462 includes activity through 11:00. The `D462-COVERAGE-` rows in `operational-checkpoint.csv` index open orders and retention already resolved at intake. Append `-462` to an order ID for its dates and terms. `D462-EST-PORTFOLIO` and the seven `D462-LINES-` rows index continuing work. `D458-WT-INSTALLMENT-RETURNS` lists the actual Tower tenders.


## Reconciled accepted play through Day462

Later explicit corrections below govern their stated scope; no unplayed preparation is promoted to an outcome.

### D368-HESSA-SW-AS-SHARED-FUNDS-RULING-001

Hessa's available Silverward and seat funds fully interchangeable under standing mandate; all actual obligations and funding gates remain.

Exact user 'She can mix it, all her coin can be used for both Silverward and the ancestorial seat' overrides ringfencing for these two properties. Actual expenses/revenues separately attributed; no double-counting or authority over other funds.

[Original accepted evidence](../../archive/continuity/accepted-d325-d462/events-0351-0400.json).
