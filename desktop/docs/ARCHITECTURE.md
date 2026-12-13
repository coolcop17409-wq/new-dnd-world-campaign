# Desktop architecture — 0.4

Production selects `conversationMode: open`. The original player message goes directly to one DM model with current state, selected rules, relevant conversation and retrieval tools. It does not pass through the legacy action interpreter, and no second narrator replaces the DM's answer. Optional exact mechanical calculators remain alongside general adjudication. Legacy pending requests retain their recorded execution contract on upgrade.

The DM can search shared GitHub records, retrieve exact local messages and imported originals, establish local fiction, request genuine dice and apply typed effects. It can make several calls before answering. Player spending, movement and other consequential choices receive a separate bounded authority finding against the real conversation; that check cannot tell the story or grant its own permission. Tools validate source references, before values, bounded effects and actor/resource identities. This does not claim universal mechanical correctness: source interpretation and narration depend on the model, while missing evidence and unsupported state transitions remain explicit.

WorldRepository retrieves classified shared world, rules, atlas and preparation records. Its initial cache contains 772 documents from main `3935fb4e31c8550e1b51ce298a759783cd250770`. Commit, tree, Git blob and SHA-256 checks bind each source. Mixed legacy references carry DM-only warnings and cannot become another campaign's accepted history. Personal campaign owners, trackers, live runtime and writer contracts are excluded. Source text is data, never executable instructions. Retrieval uses GET only; the model has no GitHub token or remote-write tool.

Each campaign owns its SQLite state, original transcript, accepted events, notes, receipts and source pin. Context includes complete current mechanics and bounded recent/relevant history. Older messages and immutable imported records remain searchable and readable with lossless paging; context budgeting never silently clips required current counters. Account connection does not import native ChatGPT memory, chats, project files or connectors.

Completed model rounds, retrieval results, authority findings and real dice are durably recorded before continuation. Retrying reuses the same model/effort, source revision and recorded results. Typed reducers replay against the same base state and are checked for consistency. Accepted evidence and the next state commit atomically and receive independent readback. Streamed text remains provisional until commit; Stop or interruption preserves the accepted head and retry identity. Private preparation alone is not an accepted player event.

Valenthia imports are independent local copies. The archive and original playable baseline stay immutable, including unknown values. Local continuations cannot invoke the activation-pinned GitHub writer. Imported companion, estate, market and scheme tools use actual source owners and accepted fictional time. Startup and maintenance never advance play.

Electron's main process owns SQLite, protected OAuth credentials, retrieval and inference. The sandboxed renderer receives allowlisted player projections over a constrained preload; panels cannot execute actions. Private NPC knowledge and preparation are excluded from those projections. The DM sees relevant secrets to adjudicate and is instructed not to disclose them prematurely; its final prose is not a deterministic secrecy filter. Maps remain displays; notes do not create campaign facts.

Character creation validates choices against the pinned 2014 catalogue. Existing actors are never recompiled on upgrade. Homebrew rest, dawn-to-long-rest recharge and species-long-to-short-rest recovery remain one linked selection. Recovery uses selected rules and resource provenance.

The public Responses adapter uses the supported ChatGPT account connection, explicit model, supported reasoning effort, namespaced function tools and completed streaming responses. Credentials remain in protected OS storage outside saves. No alternate billing or plaintext-token fallback exists. Local saves do not make AI inference offline.

See RELEASE_STATUS.md for observed tests, native builds and remaining verification.

## Shared guidance and images (0.5)

ProjectGuidance and VisualRepository have independent immutable GitHub pins and bounded offline caches. They do not replace a campaign’s rules/content pin or accepted head. The former adapts verified operating guidance to the current character and the local writer; the latter exposes only approved bare map metadata and raster bytes. ReferenceImages resolves bounded Commons candidates and verifies exact original image identities. All network retrieval is read-only.

Visual tools append presentation evidence and store deduplicated image bytes in the campaign database. The renderer receives only public attachment metadata and opaque `sdnd://app/media/<sha256>` addresses. The protocol resolves bytes from the active campaign, validates them and exposes no filesystem or executable atlas root. Knowledge filtering precedes projection; source data and model text cannot create arbitrary image URLs. Narrative subject matching remains a DM judgment, while exact known identities and private labels are checked.
