# Source storage and historical compatibility verification

The 0.3 desktop store adds content-addressed immutable source objects to the existing schema-version-1 database. Ordinary pre-import campaign payloads retain their exact initialization, accepted event, request, transcript and receipt bytes. Source archive bytes are stored once and hydrated for runtime use; accepted turns retain references rather than copying the complete archive.

## Historical 0.1 evidence

Executed against the published 0.1 source tree using the locally available source-equivalent commit:

```sh
node desktop/scripts/verify-version-compatibility.mjs 7b7a9e763564db09f4e82fb76b370f92db4f9ca9
```

| Evidence | Verified result |
| --- | --- |
| Historical version | `0.1.0-alpha.1` |
| Current version | `0.3.0-alpha.1` |
| Published historical commit | `23c64453e889b3bc92f591da3f803aa2dbb56dcd` |
| Source-equivalent local commit | `7b7a9e763564db09f4e82fb76b370f92db4f9ca9` |
| Required complete Git tree | `9909ea5054d56fe704cfe61e477eb9e51376dfa1` — exact match |
| In-place reopen | Entire exported payload unchanged, including exact original state/event bytes and hashes |
| Portable import | New local identity only; original accepted events, transcript, receipts, reported dice, notes and preferences unchanged |
| Continuation | Current runtime accepted revision 1 → 2, preserving old head as the new event predecessor |
| Retry | No duplicate accepted event or original die |

This execution's original and reopened payload SHA-256 were both `361b050c8840d50d404976371e418ef8bd1616714653ee82f1c2e1fd3b15202d`. The original and continued character SHA-256 were both `f570478150ef5b9cc48d26294bca7a394b7ae55d762fe3525650369799db1c76`. Payload hashes include synthetic execution identities/timestamps and are evidence for this run, not fixed expected hashes for every future run.

## Source object audit

All 10 source-object tests pass: eight independent audit cases plus two existing deduplication/stress cases.

`desktop/tests/source-object-store.test.mjs` exercises forty accepted turns with a large synthetic source archive, exact restart/import recovery, deduplication across imported campaigns, size bounds and attempted source replacement.

`desktop/tests/source-object-audit.test.mjs` adds independent checks for:

- Atomic rejection of a missing source reference: no poisoned campaign row remains and the database reopens normally.
- Exact source hydration from read-only storage, rejection of writes and unchanged database bytes.
- SQLite snapshot backup containing the accepted WAL head and original source objects.
- Immediate and startup rejection of an immutable object with a mismatched content hash, even when SQLite structural integrity passes.
- Actual forced-process termination immediately before and after commit, preserving a complete prior or next accepted state and the original operation receipt.
- Read-only access to a historical ordinary database without creating an immutable-object table.
- Refusal to label a structurally valid but source-hash-corrupt backup as verified.

The audit exposed a missing-reference creation failure that could previously commit a campaign row before hydration failed. Reference validation now runs inside the transaction before the accepted state is written. A second defect let SQLite-structurally-valid but source-hash-corrupt backups report verified. Backup verification now validates every campaign’s source objects and accepted evidence chain against the read-only snapshot before returning success. No live campaign, real user save or account connection was used in these tests.
