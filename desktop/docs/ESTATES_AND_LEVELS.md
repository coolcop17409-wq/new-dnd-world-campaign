# Estate templates, hiring and multiclassing

This is a local Windows playtest based on `493b78f4`. It extends the [civic and fleet build](CIVIC_FLEET.md) and supersedes its limits on new hires, concurrent freight and inheritance. Only time accepted in the game can move work forward. An absent player can return to changed accounts, delayed deliveries and unpaid invoices. A private event reaches the character through observation or a delivered report.

## Starting another estate

Pick the template for the actual work. Supply the new site's own title, inspected asset, capacity, roster, rates, customers and contracts. Templates carry no cash, customers, wages, population or tax authority from their examples. Use separate assets for separate businesses. An existing unfinished ledger cannot be reopened as an empty business.

| Template | What consumes capacity | What counts as earned |
| --- | --- | --- |
| `goods-producer` | Physical output, available materials and unreserved storage | An accepted delivery or real stock sale |
| `farm` | Actual crop, labor, harvest timing and storage | Accepted produce, with no automatic harvest income |
| `storage` | Units under custody on each booked day | Completed service accepted by the customer |
| `inn` | Occupied rooms on each booked night | Accepted stay. Interrupted stays can require a refund |
| `landlord-security` | Contracted tenancies or posts with guard coverage | Accepted work for an actual tenant or customer |
| `ferry-taxi` | Seats, one party per craft at a time and an available operator | Completed passage and handover |

For **local campaigns**, create the usual staffed business undertaking. Open its detailed ledger with `settle`, adding `template` and a unique `assetId`. Include the manager, worker or guard, and an inspection gate. Farms need verified `harvestDays` counted from operating day one. For services, use a grade with no material input. Set `firstDay`, `lastDay` and `serviceBasis` on signed contracts. Every booked day requires a successful staffed review. Service days cannot be warehoused or shipped. A missed day leaves the booking interrupted and any deposit unearned. Record actual rejection and refund separately.

For **imported campaigns**, inspect `operations` for `estateTemplates` and use `estate_site` only after actual authority, title and staffing are established. The `open` action adds one empty private account. Use campaign dates for `estate_labor` shifts. Record verified `produce` lots for goods and crops. Use `book` to commit on-hand goods or service capacity. Continue with `estate_order` for work, release, acceptance, collection or a dated obstacle. The template covers a single asset and unit type per account. Physical inputs and crop evidence for imported sites require steward verification.

## Hiring and a second freight crew

Inspect `labor` for local rates, candidates and plans. The `candidate` action records actual contact, qualifications and availability for a finite period. Use `hire` only with consent, need and funding. A hired person must still be assigned to a shift or voyage. One qualified substitute can cover one missing position. Actual work accrues a payable. Payment is separate. Finish or cancel commitments before release.

Reedbed can operate both barges when the additional voyage has a real paying customer, its own hired master and two hired deckhands, a positive contribution after projected crew and nonlabor costs, and enough unrestricted funding for outstanding commitments. Use `secondCrew` with demand and cost evidence. The 16-tonne daily loading yard is shared. The second hull retains its local-only limit. An underway delay keeps the crew with the vessel. If a delay extends work beyond the hire term, record actual renewed consent with `extensionBasis`. Idle days earn no automatic voyage wages.

## One-time inheritance

The Tower charges **5% on the part of a verified inheritance above 1,000 gp**. This playtest applies one exemption to the complete in-district succession before distribution. Values are aggregated before rounding to the nearest copper. For a 1,500 gp inheritance, the taxable amount is 500 gp and the bill is 25 gp.

Use `civic_tax` with `inheritance` for an actual transfer, one decedent, the liable representative, full asset values and proof of local jurisdiction. Uncertain title or incomplete valuation must wait. No calendar date, forecast or random draw creates an inheritance. The application records an exempt succession once. A taxable assessment creates a receivable. Partial tenders stay on that bill, with a dated follow-up. Actual receipts go entirely to the separately tracked reserve for major repairs. They cannot pay routine wages or transfers and do not receive a second 5% designation. Use `repair_bill` and `repair_payment` for an inspected contractor invoice.

## Character choices

A verified 2014 desktop character can enter a new class at a milestone. The app checks the requirements of all classes held and the class being entered using scores earned before the entry. Later improvements cannot repair an earlier invalid choice. A character who stays single-class does not need to meet multiclass thresholds. The creator displays the relevant requirements. In play, name the new class and make its level-one choices in chat.

Skills, tools and languages display existing training and current selections. A proficient skill remains eligible for expertise. Previously earned choices in a growing selection group are retained. Pending chat previews include the marked options in the saved reply. This earlier build required a desktop creation history. The [imported character update](IMPORTED_LEVELS.md) adds advancement for verified imported sheets. See the [player guide](PLAYER_GUIDE.md).

## Verification

The disposable regression cases cover all six templates in both paths, interruption and refund, inheritance installments and repair restrictions, replacement workers and separate voyages. One barge returned while a second route stayed blocked. The two crews accrued 24 gp for six combined workdays and only the completed voyage was invoiced. Character cases cover all 13 class entry rules, first-level spell choices, saved proficiency markers, and a Sorcerer taking a first Rogue level through chat without moving the game clock.

All 70 focused checks passed. The full suite passed 960 of 963 with no skips. Windows denied symbolic-link creation with `EPERM` for the existing content, reference-image and visual-repository tests. Those three cases remain unverified. The test provider exercised the level-up chat path offline. Signed-in model play was not tested.

TypeScript and the renderer build passed. The packaged executable verified the speech runtime, seven panels, a preset save and a custom character, including export, restore and restart. The UI test confirmed that Athletics was marked proficient and unavailable to select again, while Acrobatics displayed its selection. All 104 runtime modules and the compiled renderer matched the workspace. No raw campaign or save directories were bundled.

With Node 24, the repository fixtures and project dependencies, run the following commands in `desktop`.

```powershell
node scripts/compile-shared.mjs
node --test tests/civic-fleet.test.mjs tests/estate-operations.test.mjs tests/level-compiler.test.mjs tests/level-chat.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```

The unsigned Windows x64 build in `release/estates/win-unpacked` retains the alpha.6 label. Keep the whole directory together. Normal launches use the desktop profile, so use a disposable campaign for experiments. The SHA-256 of `resources/app.asar` is `944cf16510f49c4bab2d21d27d52ab5055acc0964f9d614f8dabe8de7997d78b`. The cumulative patch includes the earlier simulation work and targets the original commit `493b78f4`.
