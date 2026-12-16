# Civic accounts, boats and work schedules

This local Windows playtest builds on [the earlier estate and market changes](ECONOMY_CONTINUATION.md) at `493b78f4`. The new rules apply to verified imports of the Day 462 campaign. A fresh campaign retains its own economy. Operations follow accepted in-world time while the party is elsewhere. Closing the application, opening a panel or waiting in real life advances nothing.

## What can change during an absence

| Site | The steward can track | Evidence required before money changes hands |
| --- | --- | --- |
| Western Customs Tower | Census, rosters, services, quarterly filings, year-end adjustments, harvest assessments and arrears | Actual receipts by bill, or a completed voluntary service against that resident's bill |
| Silverward Crossing | Independent population count, Hessa's duty and wages, hall and tether services | Verified local count and actual service or payroll records. The Tower levy does not apply here |
| Miregate | Mill staff, milling and storage limits, separate skiff and punt journeys | Worked shifts, a real booking, a boatman for each craft, customer acceptance and tender |
| Reedbed | Yard and bench use, barge location, condition, reach, crew availability and cargo | Actual loading, worked legs, return, handover and itemized settlement |

In the private DM tools, inspect `due` before advancing through midnight. Inspect `labor` or `fleet` by site and `civic` by district or filing ID. Use `operations` for the exact fields. Submit accepted steps through `apply_source_domains`, citing the pinned sources and current balances. A day cannot close with outstanding shifts, voyages or due filings. Record actual work or an applicable dated obstruction. An absent employee needs an explanation. Setting a plan or a booking earns nothing.

On return, inspect `economy` with the last visit time in `through`. Follow the receipt IDs to check the details. The results stay private until the party receives a credible report or observes the change. Pause for any decision outside the steward's authority.

## Tax and calendar rules

The Tower starts with 152 households and 608 civilians. The 148 earned-income accounts include public employees. Four dependent accounts have no earnings. Census changes alone never invent or delete bills. Each six-day civic review covers staffing and services. All 60 cycles fit the 360-day year. Separate seven-day pay dates remain in force.

* Confirm the existing register and any changes at each 90-day close. A missing declaration can hold the filing until a specified retry. Year-end requires actual full-year figures for every taxable account. Earlier installments reduce the same payer's liability, starting with unpaid arrears. Already-paid overages await a ruling.
* Marginal income rates are 0%, 5%, 10%, 15% and 20% at thresholds of 0, 50, 150, 400 and 1,000 gp. A 5% business levy offsets only the same owner's income tax on those profits, up to that tax. Ordinary final sales are taxed at 1% and luxury sales at 3%. Exempt and wholesale sales are excluded.
* The host saves a d100 at the first staffed round. Use the same result for a companion harvest covering the same conditions. Only unresolved variable profits change. A disaster waits for actual losses. Known wages, realized sales and fixed rents stay unchanged. Integer copper goes to the largest fractional remainders, with register order breaking ties.
* Assess land only after actual evidence. The four documented annual rental classes are 6 gp for small commercial property and 10, 30 or 60 gp for farms. Weather, flood or pest losses below half the five-year yield reduce the individual agricultural bill in proportion to yield. Total crop failure can reduce it to zero.
* Assessment creates a receivable. Cash arrives only on actual tender. A voluntary work credit records expense and reduces the named bill without an additional wage or receipt. The 5% Tower designation tracks qualifying receipts without spending them.

## Staffing and route decisions

Schedules cover up to 360 days on six- or seven-day rotations. One person can work only one scheduled shift per day. Completed shifts accrue wages to the owning estate. Paying the resulting obligation is a separate action. A scheduled operator who misses work cannot provide the day's mill, bench or yard capacity. Without a roster plan, the existing service check still requires evidence of available staff.

Miregate can mill 2.5 tonnes daily and has 8 tonnes of dry storage. Reedbed has three one-tonne bays and one full or two half bench slots. Departing freight and existing handling orders share the 16-tonne daily yard limit.

| Vessel | Verified capacity | Hired crew each worked day |
| --- | --- | --- |
| MG-SKIFF-01 or MG-PUNT-01 | Two local passengers with light gear per boat | One boatman at 1 gp per boat |
| RB-BARGE-01 | 12 tonnes local or 8 on a qualified reach | One master and two hands, 4 gp total |
| RB-BARGE-02 | 10 tonnes local | One master and two hands, 4 gp total |

The pilot allows one active freight crew. This implementation uses conservative minimum round trips of three worked days for passengers and four for freight. A route interruption retains the hull and crew and moves the next check. Idle days create no crew wages. Damage and repair require inspection in port. Repair invoices stay separate. Authorized House transport uses boat time and wages and creates no ticket income.

## Existing saves and limits

A new request can adopt the private registers after the normal backup. Pending requests retain their original behavior. Advanced fleet records, mismatched sources and conflicting local tax activity require reconciliation. The application preserves the old books. It never invents missing days or rewrites the live campaign.

The planner covers the named rosters, assets and customer services. Additional hiring pools, a second freight crew, changed taxpayer identities, unverified land values, inheritance and payment in goods still require separate handling. Blackthorn profit tax and Carrow carry remain separate. There is no automatic tax or census model for Silverward.

## Reproducing the checks

Use Node 24 and the project dependencies in `desktop`. The tests read the pinned campaign, estate, policy and report fixtures from the repository and use disposable local saves.

```powershell
node scripts/compile-shared.mjs
node --test tests/civic-fleet.test.mjs tests/economy-away.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```

The tax replay matched all 148 prior individual bills and the 68,990 copper subtotal. The reference land assessment covered 136 parcels and totaled 146 gp. The three-week roster test included one missed day for Voss and three days off for Hessa. A delayed barge survived a database restart with the same receipts as uninterrupted play. Four worked days earned 16 gp in crew wages. Collecting 32 gp for freight left the unrelated 43 copper storage balance intact. These are test cases only.

## Windows build and results

All 18 focused cases passed. The complete suite passed 947 of 950 with no skips. Windows denied symbolic-link creation with `EPERM` in three existing tests for content, reference images and the visual repository. Those cases remain unverified.

TypeScript, renderer compilation and the offline packaged checks passed. A disposable profile covered the speech runtime, seven panels, preset and custom character creation, export, restore and restart. Signed-in model play remains untested. All 102 runtime modules and the compiled renderer matched the workspace. The archive contained no saves or raw campaign directories.

Keep the unsigned Windows x64 build together in `release/civic/win-unpacked`. It retains the alpha.6 label and normally uses the desktop profile when opened directly. Use a separate test campaign for experiments. The cumulative source patch includes the two earlier simulation passes and targets `493b78f4`. The SHA-256 of `resources/app.asar` is `b15f8ea64a6efcb7375a2dbde20a210324d4ce55534a148a8d6d88f63ca0f23d`.
