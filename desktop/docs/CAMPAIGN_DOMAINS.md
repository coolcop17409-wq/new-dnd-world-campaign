# Source campaign domains

The desktop import preserves the immutable owning files and accepted originals alongside a separate local playable state. Importing, opening a panel, listing due work, and running tests do not advance campaign time or add an event to Valenthia's GitHub campaign.

The initial verified Valenthia import retains three companion sheets, 27 canonical scheme cursors from the current live packet, 188 vendor lots, and seven estate accounts. The source pause remains Day 462 at 11:00. Source files and private preparation stay in the immutable archive. Mutable domain state contains normalized current records, source pins and local receipts; it does not copy the large journals into every turn.

## Supported continuation

| Domain | Actual local operations | Boundaries |
| --- | --- | --- |
| Companions | Preserve exact current sheets; directed relationship updates; holder-specific observations, inferences and delivered facts. | Never infer reciprocity, V's feelings, a recipient's knowledge, or undocumented stats. Character combat/resource actions use the game runtime. |
| Independent NPC plans | Exact timed or signaled due selection; source-backed acted, reused, blocked, ended or reachable-choice dispositions; successor checks inside the elapsed interval. | The app does not choose V's action. Actual uncertain checks use persistent RNG; a held dependency is not an invented success. |
| Estates | Integer-copper incurred bills, payments, earned receivables, collections, customer advances, earned advances, and balanced transfers under an explicit mandate. Daily coverage reviews record actual verified closes or blockers. | Payment does not expense twice; collection does not earn twice. Service acceptance needs prerequisite evidence. Elapsed time creates no income, work or payment. Accounts and obligations remain separate. |
| Markets | Actual title/custody-backed delivery, independent sale, withdrawal and return; due dealer review and next eligible day. | Stock appearance is not a purchase. Domain-only player purchases are prohibited because money, inventory, title and custody need a paired player-authorized transaction. |
| Player knowledge | Explicit source-backed disclosure statements and player-held knowledge facts. | Shared source CSV files can contain private information. Raw schemes, relationships, market terms, estate balances, source gaps and private rolls never enter the player projection by default. |

`campaign-domains.mjs` provides pure reducers and safe projections. `source-domain-tools.mjs` connects them to the same pending local GameService request and SQLite commit used for normal play. There is no separate GitHub writer and no background wall-clock simulation.

The provider may privately inspect exact sources with bounded text paging, request a source-grounded check, and stage supported domain operations. The host supplies the accepted-event identity from the current pending request. The provider cannot supply an accepted flag or die faces. Gameplay authority metadata is stored as `authority`; no account credentials belong in campaign state. Uncertain review operations name actual durable RNG receipts and must match their check results. A canonical scheme/dealer/estate predecessor fixes the RNG identity: renaming an operation or moving its timestamp cannot obtain another face for the same attempt.

A long elapsed interval can stage an intermediate review without advancing the game clock, then resolve a genuinely later successor using its new cursor. The turn cannot save with due imported reviews outstanding. The reducer reselects after each transaction, so a newly scheduled check inside the same cutoff is not omitted. A reachable V decision cannot be passed. Source day-only market dates retain day precision instead of acquiring a fabricated appointment time.

## Evidence and financial basis

Initial finance uses the pinned PASS estate replay and Blackthorn operations reports, opening obligations/receivables, original economic legs and the existing Blackthorn bridge. Detailed outstanding balances must reconcile exactly to the report before an account is enabled. Source precision is accumulated with integer arithmetic and rounded HALF_UP to copper, following `automation/blackthorn_rules.py` and `automation/estate_ledger.py`. A disagreement disables postings for the affected account rather than inventing a balancing coin.

Every transaction checks its expected local revision, stable identity, exact before values, campaign cutoff, source references and authority. A retry with the same identity and content reuses the result; changed content under that identity fails. An accepted source event cannot be posted again under a new transaction identity. The entire candidate reducer is copied and validated before it replaces local state.

The source audit reused these existing contracts:

- `automation/npc_scheme_review.py`: exact campaign stamps, predecessor receipts, actual cutoffs, causal successors, signals, closed-state and player-choice rules.
- `automation/magic_shop_review_queue.py`: confirmed campaign-day selection only; queueing does not roll, reveal or resolve turnover.
- `automation/estate_ledger.py`: distinct cash, liabilities, receivables, earned income and incurred expense; real prerequisite references; no duplicate Blackthorn bridge legs.
- `automation/blackthorn_rules.py`: effective daily rate intervals and HALF_UP positive-profit assessment. Exported helpers calculate only supplied actual inputs; they never infer a work day or tax basis.

## Preserved but not automatically adjudicated

The complete six-grade production, reservation, shipment, capacity, custody, tax-period carry, payroll, service and commercial retention workflows remain in their original owning records and Python validators. The desktop does not silently substitute a simpler production or tax engine. A verified actual obligation/receivable or other supported posting can continue locally, but missing prerequisite, title, capacity, service or tax evidence must remain unresolved.

Historical prose knowledge and disclosure are not converted into universal player or companion knowledge. Profiles, letters, old reports, quest preparation, reference schedules and proposed commercial terms remain distinguishable from accepted actions and actual delivery. New freeform world creation and arbitrary player purchases are outside this bounded domain adapter.

## Verification

`node --test desktop/tests/campaign-domains.test.mjs desktop/tests/source-domain-tools.test.mjs desktop/tests/source-domain.integration.test.mjs` exercises 27 focused tests: real pinned Valenthia import without a clock/counter change; all seven estate baseline reconciliations; integer rounding; no duplicate payment/income; advance liabilities; blocked unauthorized V spending; exact due times; successor checks; actual choice cutoffs; directed relationships and holder knowledge; safe public projection; persisted RNG replay and retiming resistance; source pin substitution; caller-face rejection; staged intermediate review; and host-bound pending request identities.

These tests validate implementation, not new campaign outcomes. They do not establish parity for the full historical estate simulator or turn an unplayed scheme into history. Two tests exercise the actual GameService tool loop with a real temporary SQLite store, including a disconnect after a signal-triggered draw and exact retry without a second event or die. Packaged desktop and account-backed inference verification remain separate release checks.
