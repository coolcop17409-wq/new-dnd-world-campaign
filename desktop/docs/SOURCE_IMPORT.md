# Existing campaign import

The desktop app can create an independent local continuation from an active source campaign. Importing does not change GitHub activation, write a gameplay event, advance fictional time, replay dice, or replace the existing GitHub writer.

Choose **Import source campaign**, select a `.sdndsource` file, review the source commit, exact pause, party counters, coverage and unresolved items, then create the local copy. The picker and confirmation share a digest-bound token. Ordinary `.sdndsave` portable restores remain a separate operation.

The source archive contains exact compressed file bytes, Git blob and SHA-256 hashes, the complete Git tree inventory and commit object, selected rules and exceptions, all immutable accepted originals, current owner records, and historical baseline owner bytes when their pins differ. The activation-pinned `openHot` receipt must match the current packet. An optional connected readback records that the same packet was independently obtained through the connected source.

The active packet supplies current counters and positions. Older character sheets supply static mechanics only where supported, with field references retained. Unknown values remain unknown. The immutable imported baseline remains separate from locally accepted turns. Detailed estate, market, companion, relationship and scheme owners are preserved privately; normalized local domains retain their exact source references and accepted overlays.

Raw scene prose may mix visible facts and DM preparation. An archive therefore needs a source-bound reviewed player scene before continuation is enabled. Player panels receive only the reviewed scene, explicitly known atlas entries, visible actors and disclosed facts. Original evidence, private schemes and unintroduced preparations are never returned by the import preview. Attached, approved PNG map bytes are optional and remain local; external artwork references are preserved without assuming that the files are available offline.

Supported source-backed actions use the same local request identity, durable receipts, transactional save and retry protections as new campaigns. Imported spells or attacks without a complete supported resolver are marked as reference material. Reading their original descriptions does not authorize invented mechanics. A mechanical gap stops the affected operation; it does not substitute a starter actor, encounter or location.

## Creating a source archive

From a trusted local repository whose exact commit was checked against the connected repository:

```bash
node desktop/scripts/export-source-campaign.mjs \
  --repo /absolute/path/to/repository \
  --ref EXACT_40_CHARACTER_COMMIT \
  --output /outside/repository/Campaign.sdndsource \
  --connected-packet /private/connected-open-hot.json \
  --player-scene /private/reviewed-player-scene.json
```

The exporter evaluates only the existing activation-pinned connector from that trusted checkout, after verifying its Git blob. It supplies a read-only transport with no mutation methods and calls `openHot`. The app never executes code from an imported archive. Output must be a new file outside the repository, so personal campaign snapshots cannot accidentally enter the shared content package.

The optional reviewed player-scene JSON contains `headBlob`, `description`, `pendingDecision`, `visibleActorIds`, and `reviewBasis`. Its head pin must match the archive. This is an explicit disclosure review, not automatic filtering of private prose.

For an explicitly approved attachment, add `--approved-world-map /path/map.png`, `--approved-world-map-file-id file_...`, and optionally `--approved-world-map-name 'Original upload name.png'`. Only bounded PNG raster bytes are accepted; URLs and executable SVG are not imported as images.

Integrity checks prove consistency with the supplied commit, not the identity of an unknown archive publisher. Review the repository and commit in the import dialog. No credentials are required or included in a campaign archive.

## Verification

See [Source campaign continuity](SOURCE_CONTINUITY.md) for import statuses, disclosure limits and the disposable rehearsal.

`node --test desktop/tests/campaign-import.test.mjs` exercises exact-byte and tree binding, original inventory checks, changed-packet rejection, duplicate paths, structural limits, unresolved disclosure review, preservation of unknown counters, player projection boundaries, and SQLite/portable-save recovery with synthetic fixtures. Personal campaign files are not test fixtures or packaged content.
