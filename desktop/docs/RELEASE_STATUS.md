# Desktop alpha — implementation and verification

**Work in progress, December 11, 2026. No public release.** Repository baseline: `3935fb4e31c8550e1b51ce298a759783cd250770`. Final verification and artifact inventory will replace this interim status before delivery.

Implemented in isolated `desktop/`: protected official account adapter; SQLite campaign store with exact evidence/readback, operation receipts and portable import/export; local game service; complete requested interface panels; reviewed bounded Orsaven starter and verified read-only content cache. Integration and gameplay review are still underway.

Verified so far: official protocol documentation checked; isolated OAuth/stream fixtures; crash/retry/storage fixtures; content validation/download fixtures; source preservation and legacy runtime regression suites. These are automated development tests, not actual player sessions.

Not yet verified: real eligible account authorization/inference/tool exchange, OS installation, signed/notarized packages, or independent multi-session play. Current Linux development environment lacks an encrypted system keyring for a real connection. Windows/macOS credentials and sign-in must be tested on those actual systems. No website session, Work credential or API billing substitute is used.

Original scene/person/creature artwork is not included because existing large assets rely on private owner files and redistribution permission has not been established. Exact vector maps are reference diagrams, not replacements for the standing scene-illustration policy. Software/setting release license, signed desktop distribution and any later commercial integration eligibility remain owner/external release decisions.
