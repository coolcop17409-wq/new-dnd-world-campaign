# Runtime v2 implementation and migration status

Owner-approved 2026-12-08; active authority remains the existing GitHub owners. This is an incremental, GitHub-only migration, not a new campaign or external hosting plan.

## Implemented
- Pure typed transaction reducer, exact before/after checks, bounded arithmetic, rejection of unsupported mechanics, revision guard, strict receipt shape and duplicate protection.
- One atomic Git tree/commit containing immutable event plus current state, demonstrated on the isolated synthetic branch; never merge it.
- Source-pinned Day 462 read-only play packet, 298 indexed locators to existing owners, source-derived 27-scheme read-only schedule preview, and freshness checks that invalidate on changed owner/index/queue pins or any recovery inventory change. No extra canon or public DM disclosure.
- Automated tests via GitHub Actions and direct trusted code execution, plus durable verification receipts.

## Read-only trial
For an existing verified source tree and exact baseline source tree, load the packet, index, and queue preview and run preflight. In a trusted checkout `node engine/verify-shadow.mjs --require-fresh` checks current Git pins, exact recovery inventory, party projection, checkpoint, and source-derived due list. If stale, use the existing mandatory recovery route; never reconstruct from a stale packet. Connector-only execution can use the same pure preflight functions from a reviewed pinned main revision with the two exact trees. No additional mandatory startup fetches; compare data access only in a scoped trial. The actual current save protocol remains unchanged.

## Next migration stages (gated)
1. Expand the typed schema and deterministic reducers to all active state: actions/reactions, initiative, effects, death/zero HP, saves, concentration, conditions, limited features and exact 2014/homebrew recovery. Reuse source rules and genuine visible RNG. Each unsupported effect must fail closed rather than silently approximate. Add fixtures from actual accepted history, without rerolling.
2. Add typed custody/inventory, money transfers and equipment, quest/NPC knowledge/relationship changes, travel/communication, and cross-domain effects; integrate existing estate, tax, market and dynamic-encounter modules rather than replace them. Prove before/after and causal prerequisites and compare against current owner records. Historical evidence with no original roll receipt stays honestly classified.
3. Implement the actual live turn adapter (trusted module, exact source revision and event-file existence, guarded Git ref update, readback, retry and interrupted-write recovery) and a deterministic current head compiler refreshed with each accepted transaction. Prove no stale head overrides a newer original. No independent background agent should be necessary for state usability. Full scene context, world scheme decisions, mechanics and player authorization need typed evidence, not just receipt strings.
4. Prove real read-only dual-run parity at a verified cutoff: exact party/custody, NPC knowledge and timers, quest dispositions, estate/market owner links, clock, rules pins, latest accepted pending action. Do not reinterpret or replay accepted dice. Test current-owner compatibility projections and external handoffs; all downstream readers must switch together or explicitly consume a validated projection. Compare representative turn timings and context size against existing fast path.
5. Only after all gates pass: coordinate a short writer lock and ensure no legacy in-flight turns/claims, record exact expected branch head and checkpoint, switch routing atomically, and verify one real accepted turn end-to-end with rollback and preserved evidence. Do not remove historical files. Do not schedule separate agents or auto-merge a transport. Legacy procedure remains the only live writer before activation.

The new architecture is functional in shadow mode, not yet a full implementation of every game mechanic or the authoritative persistence system. `activation.json` is an explicit no-cutover gate. No gameplay advanced in this work.

## Verified connector transaction adapter
The generic transport adapter at engine/transaction-adapter.js now executes the guarded two-file transaction on an isolated branch. Two actual GitHub synthetic transactions passed readback; the adapter's exact retry returned idempotent with all write functions disabled, and main was rejected. Latest published code passed 34 runtime and 4 legacy adapter unit tests; seven observed CI runs passed. See engine/verification/final-shadow-v1.json. Production main remains blocked and full mechanical/domain parity and activation are not complete.
