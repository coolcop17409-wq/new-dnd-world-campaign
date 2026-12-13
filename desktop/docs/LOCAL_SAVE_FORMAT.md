# Local saves and recovery

The desktop app owns a separate SQLite database named `campaigns.sqlite` in the chosen save folder. An explicit verified source import creates a separate local copy; the app does not write a Git commit or use the live GitHub campaign writer. SQLite ships with Electron's Node runtime; players do not install a database server.

## Version 1

| Table | Responsibility |
| --- | --- |
| `campaigns` | Exact initialized state, current accepted state, local revision, integrity hashes and import lineage. |
| `requests` | Durable input and command, expected revision, stable request identity, completion/error status and exact accepted result. |
| `receipt_intents` | Immutable declaration that a specific operation is about to execute. |
| `receipts` | Immutable operation specification and original result, including RNG and completed provider output. |
| `accepted_events` | Immutable accepted evidence, next state, response and predecessor hash. Only changes to accepted state appear here. |
| `transcript` | Both sides of each completed exchange, including out-of-character explanations. |
| `notes` / `note_history` | Personal notes with their own optimistic revisions and preserved prior versions. |
| `preferences` | Local reading preferences, such as map pan/zoom; never creature movement. |
| `projections` | Idempotent work coverage tied to an accepted revision; cannot rewrite the head. |

The database uses WAL, full synchronous commits, foreign keys, strict tables and immediate write transactions. A partial unique index permits only one unresolved request per campaign. Expected revisions prevent stale panels or competing database handles from committing a second turn. The desktop shell also permits one application instance for a save location.

The store validates JSON, campaign identities, edition selection and revision transitions. The game service separately validates mechanics and player authority; a checksum cannot establish that a narrative or ruling was correct.

Custom character initialization stores the exact submitted choices, verified character-catalogue identity/version/digest, compiled selected definitions and creation warnings. The separate creation catalogue is not a sixth world-content role and is not copied into every event. Imports and resume preserve the saved actor even if that catalogue is absent or updated. The original preset path and schema-1 saves remain supported. Creating or importing a character does not create an accepted gameplay event.

## Turn and operation durability

1. Persist the player's original input and command before inference.
2. Persist each operation's stable identity and exact specification before its producer runs.
3. Persist the original result before using it in a subsequent inference request or accepted state.
4. Validate the proposed state in the game service.
5. Atomically commit accepted evidence, state, request result, both transcript entries and projection work.
6. Open an independent read-only connection and compare the exact committed result before reporting success.

A repeated request with different input fails. A repeated operation with different specifications fails. An accepted request cannot be regenerated or replaced. A reply with `changed:false` must retain the byte-equivalent accepted state and revision; it adds a conversation exchange but no gameplay event.

In 0.3.1, new chat requests carry an interpretation-version marker. The original request stays immutable; a validated effective command, any separate intent-extraction result and actual binding evidence are recorded in receipts. Exact player text and disclosed identities constrain interpretation. Legacy pending requests retain their previous execution semantics, so an upgrade cannot change an already recorded tool result or die. Fresh chat turns in an older campaign use the new interpreter without changing the campaign's original content or history.

Conversation guidance is stored in the request's turn-status evidence, separately from the accepted fictional pause. A blocked action or a missing choice can therefore produce a fresh chat question without rewriting the prior scene or creating a gameplay event. Player-reported dice supplied in chat remain attached to the original pending request. Their reply identity and exact text are recorded; resending a reply cannot create another turn, spend twice or draw new dice.

An interruption after an operation's result is committed resumes with that result. If local storage or the process fails **between the durable operation intent and its result**, the operation is explicitly uncertain. The app does not execute it again or accept a turn that ignores it. Preserve that save for evidence-based recovery. This deliberately prefers an honest held operation over a hidden reroll. A stored intent alone is not proof that an event happened in the world.

The ordinary reading view may load only recent conversation entries. `searchTranscript` queries the entire local transcript with a bound campaign ID and literal search phrase against decoded JSON message text. It returns up to the most recent 200 matching entries by default, in conversation order, without changing a record. Wildcards and SQL punctuation in the phrase remain literal text; queries and result limits are bounded.

`refreshPlayerView` reconstructs the accepted player view and source-linked journal before recording coverage for queued revisions. A current complete reconstruction can cover older queued revisions; previously completed receipts are retained. This maintenance changes no actor, resource, event or fictional time. If recording coverage fails, the accepted campaign and rebuilt view remain usable and the queue is reported pending for a later refresh. Import and restart can resume this local work without a server or the creator's maintenance chats.

Crash tests kill a real child process immediately before the final SQLite commit and immediately after commit but before acknowledgment. Recovery observes either the whole previous state or exactly one whole next state, while earlier operation receipts survive. These are synthetic tests, not campaign play or real ChatGPT account tests.

## Portable export and import

The portable file is JSON with `format: "solo-dnd-world-save"`, `schemaVersion: 1`, `exportedAt`, an allowlisted `payload`, and a SHA-256 checksum. A consistent SQLite read transaction collects the current state, all accepted originals, complete transcript, pending input/receipts, note history and preferences. The runtime embeds its pinned content snapshot and assets in the campaign state. The exporter does not read arbitrary paths or include account storage.

Exports are written to a new private file, synchronized, atomically published without replacing another file, and read back. An existing export is never silently overwritten. JSON credentials with protected token/secret keys are rejected. User-authored text is not scanned or claimed to be free of secrets a person deliberately pasted into it.

Import checks format/schema, checksum, exact table columns, request fingerprints, original event chain, latest state, transcript correspondence and receipt integrity before inserting anything. It creates a new local campaign identity and preserves the original accepted records byte-for-byte. Import lineage records the original identity and export checksum. The operational head receives the new identity; prior evidence keeps its original identity. The original and imported campaigns can then diverge independently. Import is initialization/recovery, not invented gameplay. An export's self-contained checksum detects damage; it is not a cryptographic guarantee against a person intentionally forging a new export on their own computer.

## Migrations and backups

Schema 1 is the first desktop save schema. No older schema is silently converted. Unsupported versions and unrecognized databases are opened without applying a migration and return a clear error. A future migration must be explicitly implemented, tested, and preceded by `backupDatabase(newPath)`, which uses SQLite `VACUUM INTO` for a consistent snapshot and validates that snapshot with `integrity_check`. Copying an active `.sqlite` file without its WAL is not the backup procedure.

Installing a new app build does not replace the selected save folder. No uninstall cleanup should remove campaigns or account data without a separate user choice. Restoring a backup imports a separate campaign and leaves the existing one available.

## Tested boundaries

`node --test desktop/tests/store.test.mjs` exercises isolation, stable retries, real persisted RNG, pending exclusivity across database handles, local disk-write failure, process crashes, exact combat pause, long transcript, OOC replies, independent note history, import continuation, tampered exports, hostile columns, read-only storage, unknown schemas and verified database backups. The tests do not establish signed installer behavior, hardware power-loss guarantees beyond SQLite/filesystem semantics, or actual player acceptance of model adjudication.

## Immutable imported objects (0.3)

Source imports use an additive `immutable_objects` table while ordinary schema-1 save payloads retain their existing format. `sourceImport.archiveRef` and `campaignDomains.sourceRecordsRef` bind immutable original bytes by SHA-256. The store hydrates those references only for the trusted main-process service; accepted states and requests retain the compact references. Update/delete triggers prevent replacement. Ordinary turns cannot change a source identity.

Portable exports include only the referenced objects, once. Validation checks each object hash and every initial/current/event/request reference before insertion; missing or modified objects fail closed. Restored campaigns receive a separate local identity and keep original evidence bytes. The prior application cannot operate a source-backed campaign it does not understand; do not downgrade an imported campaign. Existing normal campaigns remain compatible and are not recompiled.

## Open conversation requests in 0.4

New production requests carry `conversationVersion: 1`, retain the exact raw player message and bypass intent extraction. Existing pending legacy requests keep their original marker and receipts. No database schema migration or actor recompilation is required.

The request pins model/reasoning effort and the verified shared repository revision. Immutable provider rounds, world reads, source provenance, authority findings and genuine dice are receipts. Replayed reducers must reproduce the recorded result and canonical state/evidence digest. General local actors, locations, facts, objects and plans belong to the campaign's world state, with private/public distinctions and local-fiction provenance; they do not edit shared definitions.

The accepted state records its shared source pin under conversation.world. Read-only exchanges retain their pin in request evidence without manufacturing a gameplay revision. The full transcript and imported originals remain local and retrievable beyond the recent-context window. Portable exports retain this evidence; shared source text remains an integrity-checked cache and can be reacquired at the exact pinned revision. A missing historic cache/source is an explicit retrieval error, never silent adoption of new canon.

## 0.5 image attachments

A compatible additive `media_assets` table stores immutable, deduplicated raster bytes by campaign and SHA-256, with source metadata. Image references are presentation outcomes in original request evidence; accepted transcript text and gameplay history retain their existing format. Image retrieval alone creates no gameplay event. Portable exports include the optional image table once per asset; older image-free exports remain supported. Individual images are bounded to 12 MB, campaign media to 256 MB and the complete portable envelope to 512 MB. State/reference JSON retains its separate 96 MB bound. Import verifies metadata, byte hashes and raster structure before creating a separate campaign. Credentials are excluded.

Presentation profile, guidance pin and atlas pin receipts preserve the exact selected sources through interruption and retry. Existing pending 0.4 requests use their original schema and context; new presentation tools are not injected into their recorded operation history.
