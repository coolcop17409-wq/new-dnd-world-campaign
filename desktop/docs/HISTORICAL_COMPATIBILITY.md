# Historical save compatibility verification

**Result: passed.** The actual historical implementation imported the existing Valenthia backup; the new implementation reopened that isolated database read-only, retained every original table and full state, and built the complete current DM context. No Valenthia play or conversation occurred.

| Evidence | Verified value |
| --- | --- |
| Historical desktop version | 0.3.1-alpha.1 |
| Actual baseline commit | `0da7dd1da6d608d3c6927b0b7b822d2b4119275a` |
| Actual baseline tree | `b651ca04816667d05618b3c864a125554143808d` |
| Input backup | Valenthia-Desktop-0.3.0.sdndsave |
| Input backup SHA-256, unchanged after verification | `d7439e24cbcc6129419210348f2df6894014cc2d6183bd094be9064fec694af4` |
| Source archive manifest SHA-256 | `66fba1c324a9cf9b1a864800a8fb664b2c2ed42c80088b828b0239acbdb0f021` |
| Source commit preserved | `3935fb4e31c8550e1b51ce298a759783cd250770` |
| Archived and historical source blobs verified | 1600 |
| Source bytes independently checked | 52405720 |
| Player and companion actors retained | 4 |
| Actors whose unknown HP remains unknown | 1 |
| Complete prompt characters, including instructions | 168502 |
| Current scene/mechanical values clipped | None |
| Valenthia gameplay events, messages, provider calls added | 0 / 0 / 0 |
| Network calls | 0 |

The context checks compare the exact pending decision, clock, authority, scene, combat, HP, AC, resources, conditions, effects, concentration, positions, rest counters, currency and actor exceptions against the historical state. Full inventory, spells, features, attacks and actor originals remain retrievable. Source files pass their byte length, SHA-256 and Git blob checks. Whole-state and every-table hashes remain unchanged after retrieval and reopening.

A separate **synthetic** campaign created by the actual historical code includes an accepted event, transcript, durable receipt, note and preferences. The new implementation opens its SQLite database and restores its portable export without losing those originals. One integrated open-DM continuation creates a synthetic local NPC and records that NPC’s dialogue as one new event. Existing character, party, clock, resources, rules and content definitions remain exact. Retry creates no duplicate event or provider call; reopening preserves both old and new records.

This verifies storage compatibility, context preservation and integrated protocol behavior. The provider replies for the synthetic continuation are deterministic fixtures; this is not a signed-in account or unscripted model-quality test. The actual Valenthia save is never submitted to a provider. All temporary databases are removed, and the supplied backup is never modified.

Reproduce with Node, Git and tar available:

```sh
node scripts/verify-historical-compatibility.mjs --save /absolute/path/to/Valenthia-Desktop-0.3.0.sdndsave
```

The script verifies the exact historical Git tree before loading its code and emits machine-readable evidence to `test-results/historical-compatibility.json`. The private backup is supplied separately and is not packaged or added to Git.
