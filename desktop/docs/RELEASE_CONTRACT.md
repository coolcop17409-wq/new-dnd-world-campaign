# Controlled shared releases

The current [data publication procedure](CONTENT_PIPELINE.md) uses a separate reviewed branch and a cumulative change package. It replaces the proposed promotion to main below. The bundled starter, local campaign and mechanic boundaries continue to apply.

The desktop application reads GitHub over HTTPS. The local SQLite save owns every player's established facts. Campaign export carries the selected reference identities, conversation, original events, media evidence and preferences. Shared text outside the starter and saved evidence is a content-addressed cache. A fresh machine may need GitHub once to recover an uncached original. A missing pin fails closed. AI gameplay needs an eligible model connection even if every reference is cached.

## Audit and ownership

| System | Earlier implementation | Current route and boundary | Evidence or limit |
|---|---|---|---|
| World, geography, lore and adventures | `WorldRepository.refresh` followed a mutable branch, scanned the repository tree and warmed the separate cache. Established campaigns retained the first pin indefinitely. | Settings → Shared world references → Check world release obtains a bounded released index. An approved selection applies to the next new request for this campaign. | Incremental download and OOC source retrieval through the production DM bridge tested on an isolated simulated channel. No live channel promotion. |
| Existing continuity | World pin in turn evidence and changed conversation state | `ReferenceReleases` checks original source paths and Git blob identities cited in accepted events. A changed or missing cited document blocks adoption. Original play prevails over preparation. | Tested with a changed cited source. This check cannot infer a semantic conflict in unrelated free text. The DM still resolves less direct conflicts. |
| Player authorization | No way to select new shared references per save | Review shows version, SHA prefixes and counts without exposing secret titles. A single-use token binds the review to the save, previous pin and revision. SQLite preferences hold selected and previous pins. Stale map updates cannot alter this field. | Tests exercise bad token, cross-save selection, portable restore and offline rollback. |
| Optional homebrew, combat and rules | Starter role digests and selected per-campaign settings | Release validation locks 2014, the engine interface, homebrew and character manifests and base rules. Reference updates reject changes under `rulesets/` or `world/setting-rules/`. Use the separate campaign rule review for optional changes. | Dependency and rule-change rejection tested. Mechanical corrections require a reviewed application build with migration and parity review. No executable content loader. |
| DM guidance | Refreshing the atlas also changed instruction selection | Atlas refresh is independent. Release guidance must already match the locally verified pack and approved edition. New scoped guidance fingerprints ship in an app update. | Historical operations use their existing request receipts. A changed personal projection requires a reviewed build. |
| Art and maps | Dedicated visual catalogue with raster verification | Continue using the approved, hash-verified catalogue and structured layers. Existing media evidence stays attached to saved replies. Refreshing images neither selects a new world release nor authorizes a new rule. | Separate visual integration and interrupted image tests. No Drive or Library access is assumed. |
| Initial definitions | A changed manifest could replace a starter at the same or an earlier version. A lost selected cache could prevent launch. | New-campaign selection uses a reviewed SHA and strictly newer stable starter version, preserving the rules digest. A lost or invalid cached starter produces a visible notice and falls back to the bundled starter for new games. Existing campaigns use their embedded original package. | Curated starter channel, downgrade, cache fallback and portable snapshot integrity checks. |
| Save recovery | Request-level world, media and instruction receipts | Existing receipts override the new-release selection. Pending or failed requests lock preview, rollback and adoption. Each approved change affects only future requests. | Interrupted OOC reference lookup exercised offline on retry with the original receipts and no gameplay event. |

## Prior schema 1 proposal (historical)

1. Freeze approved shared sources at a Git commit. The existing seed generator records the original Git blob IDs and index SHA-256. Review the scoped projections and permission to distribute every included item.
2. `scripts/pack-references.mjs` generates `release-content/`, including the reviewed privacy projections, and derives `shared-release.json` from the resulting bytes. The separate `scripts/build-shared-release.mjs` describes the development seed only. Development files are never the desktop update endpoint.
3. A future approved publication must increment the release sequence in the packaging step and promote the verified catalogue and files under `desktop/release-content/` on the official repository's main branch. This is deliberate owner action. Builds do not publish, merge or write campaign records. The manifest's trust root is the official GitHub channel over HTTPS. It has no independent publisher signature.
4. The app resolves the channel once and addresses every byte by the resulting commit. Filename allowlists, size and expansion limits, scope policy, SHA-256 hashes, original Git blobs and installed projection fingerprints protect the staging path. Only missing parts download. Selection takes effect after an explicit review, local source verification and preference readback. A failed preview may leave verified cache objects but no selected update.
5. Review previous release allows offline rollback while the prior snapshot remains present and compatible with accepted citations. Removing a later adventure already cited in play requires reconciliation. Rolling back a reference selection never rolls back character state.

## Historical verification and release limit

Run `node --test tests/shared-release.test.mjs tests/content.test.mjs tests/visual-integration.test.mjs`. The tests use disposable campaign directories, local package bytes and simulated GitHub responses. The retry case uses a synthetic model provider and the real SQLite store.

The GitHub read at commit `a3ecf294c487dd04325e5564085457a7174059a5` returned 404 for `desktop/release-content/shared-release.json`. The development build can run from its bundled release. Download from an actual promoted release remains unverified. No owner permission for production cutover, public distribution or historical migration was assumed.

## Portable campaign history

Large starter snapshots previously recurred in every accepted state and request result. New local saves store one immutable starter object under a SHA-256 reference alongside the existing original source archive and ledgers. The SQLite adapter resolves it before game logic, retry or import validation. Portable exports carry the original bytes. Missing, conflicting or corrupt references block recovery.

Existing inline originals remain unchanged. An old save begins using the reference on its next accepted change. Out-of-character replies and retries retain their original representation. Export before upgrading. To return to an earlier application, use that private pre-upgrade copy in a separate profile. Older releases do not understand the new object kind. Do not alternate versions on the same profile.

Active states, replies, evidence and attachments still take space. Portable files remain limited to 512 MiB. Storage growth depends on the campaign. The compact starter does not guarantee any specific number of turns.
