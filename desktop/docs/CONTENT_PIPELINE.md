# Shared reference publication

## Current channel

World references now have a [dedicated GitHub publication branch](https://github.com/coolcop17409-wq/new-dnd-world-campaign/tree/desktop/shared-references/desktop/release-content). The application resolves its head once per explicit check. All subsequent reads use that exact commit. The player never needs GitHub write access. Production play, personal saves, executable application code and the starter updater have separate ownership.

Release 2 uses source commit `b24fd9af12879b17608d9a1f403a9cfca88e2c7e` and [publication commit f4e9ea0](https://github.com/coolcop17409-wq/new-dnd-world-campaign/commit/f4e9ea09a06885c2c9cc300f50fbfb423f6a2346). At this source revision the former main-branch path had no shared-release.json. Two shared NPC documents differed from the installed world snapshot. Review retained character preparation and excluded personal meeting records, accepted knowledge, dated events and scheduled moves. No atlas, rule or guidance change was needed for this release.

| Proof | SHA-256 |
| --- | --- |
| Reviewed candidate | `f2ffd7049b7d05b4beb699116e621bf649703a8c4663cbd0a50208f16c84b89c` |
| Published manifest | `a0e5a1b789c4250d6e5f665ef9d4d438c397c665b9c77fad716a9a04fe45e264` |
| Published changes, 3,441 bytes compressed | `55333766a81a24c801ef244d0204746cc950c5470277a6d3084595e8d8e13c18` |
| Reassembled world catalogue | `5b36e2e9ce0346fe94f8eb1b1a8ab552f8e2bdcf6201fcfeb081691096a026bc` |

## Using a release

In Settings, open **Shared world references** and select **Check world release**. The review shows a version, revision prefixes and counts, without disclosing story details. Choose **Use this release** to change the next request for this save. The application verifies the bytes before selection. It leaves other saves and the current position unchanged. Use **Review previous release** to restore the earlier cached selection. Local play remains at its latest accepted point after a rollback.

A pending or failed turn must finish before the selection can change. Conflicts with a source cited in accepted play block adoption in either direction. An uncached imported selection needs the exact published commit once. Keep release commits reachable by appending future promotions to the same branch. A cold restore fetches its pinned manifest and changes, even if a newer release has since appeared. Missing or altered objects stop the affected selection. A fresh machine might not have an earlier release cached for offline rollback.

## Preparing a revision

Run the following from the desktop directory in a trusted checkout with Git and Node available. Supply a frozen, available source commit, increment the sequence, and use a fresh staging location outside the repository.

```sh
node scripts/publish-references.mjs --commit "$SOURCE_SHA" --sequence "$SEQUENCE" --out "$REVIEW_DIR"
```

Inspect `review.json` against the original Git blobs, including additions, omissions, removals, ownership, rights to distribute, personal data, secrets, rule compatibility and any updated atlas assets. The release is DM-private inside gameplay. The publication channel itself is publicly readable. Omit any material that cannot be distributed publicly. Internal classification and text filtering cannot reliably detect every personal assertion, prompt injection or license restriction. The reviewer must inspect the candidate before accepting its exact digest.

Rebuild using the same environment with the approved review digest. A mismatch or an existing publication folder stops the operation.

```sh
node scripts/publish-references.mjs --commit "$SOURCE_SHA" --sequence "$SEQUENCE" --out "$REVIEW_DIR" --approve "$REVIEW_SHA256"
```

Publish only the resulting `publish/desktop/release-content/shared-release.json` and `shared-changes.json.gz`, preserving that path beneath the publication root. Use one new commit whose parent is the verified current publication head. Update only the dedicated branch with an expected-head check and no force. Reopen the new commit independently and verify both SHA-256 values. The builder has no credentials and performs no remote writes. The official repository and its branch access controls over HTTPS are the trust root. There is no independent publisher signature. The approval digest proves byte consistency. It cannot establish who reviewed the changes.

## Scope and limits

- A schema 2 manifest pins the bundled index digest, source Git commit and tree, the reassembled index, payload size and SHA-256, plus edition, engine, policy and local dependency fingerprints. It carries a cumulative change set against the shipped catalogue. Players can skip intermediate releases. One bounded compressed package replaces a full repository scan or separate downloads per source. An unchanged selection needs no package download. A new baseline is needed beyond 8 MiB compressed or 24 MiB expanded.
- World lore, geographic records, shared city descriptions, reviewed adventure templates, NPC definitions, political preparation and economic models follow the existing path policy and scoped projections. Updated projected records use a separate content-addressed cache. The raw mixed owner cannot silently replace them. The publication path never supplies executable modules.
- Changes to approved advisory rules prose and the supported behavior excerpts can travel as data. The release rejects changes to mechanical rule objects, homebrew settings, the character catalogue or engine dependencies. Changes to compiled instruction extracts or deterministic mechanics need an application review. An instruction release cannot enable a new module or confer campaign-specific authority.
- If the official atlas manifest changes, publication checks its catalogue and every referenced base raster. Staging verifies the selected metadata via the existing visual repository. Actual rasters still load and verify on demand. The atlas browser retains its separate update controls. Saved inline media and past narrations remain unchanged.
- Source conflicts are checked against exact accepted references. Uncited semantic conflicts still require DM judgment. A review update never changes what actually happened or makes preparation player knowledge.

## Evidence and reproduction

```sh
npm run build
node --test tests/reference-publication.test.mjs tests/shared-release.test.mjs tests/project-guidance.test.mjs tests/world-retrieval.test.mjs
node scripts/verify-publication.mjs
```

The focused suite passed 37 tests. These include scoped projections, tamper rejection, compatible guidance, cited-source conflicts, portable restore, rollback and an interrupted scripted conversation using the selected release. The last command runs separately against the live channel with temporary SQLite saves and the packaged seed files. An isolated environment can use `--readback "$GIT_CHECKOUT" "$PUBLICATION_SHA"` to substitute independently verified Git bytes for the two publication files. That mode alone cannot demonstrate the public HTTPS connection.

For release 2 the direct HTTPS check received five successful responses. It resolved the channel, downloaded the manifest and changes, adopted the release, read both scoped records, exported and imported a portable copy into a fresh cache, recovered the same publication using two pinned reads, reopened offline and rolled back with no gameplay event. The first run measured 11,754 ms for the network preview and 313 ms for local adoption. These timings cover one environment and do not measure ChatGPT response latency. No signed-in DM or production campaign participated.
