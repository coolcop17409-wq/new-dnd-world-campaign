# Solo DnD World desktop

**Local Windows build 0.7.0-alpha.26** includes the updated World history, Races & politics and Stories reader. Find local builds and their checksums in `desktop/release/`. See [release status](docs/RELEASE_STATUS.md) for verification details.

An integrated desktop alpha with local campaign ownership, ChatGPT account integration and versioned shared content. New and imported campaigns remain independent local saves; Valenthia's existing GitHub campaign and writer are preserved. Version 0.4 uses an open-ended DM conversation with shared GitHub retrieval and full local-history retrieval.

- [Player setup and backup guide](docs/PLAYER_GUIDE.md)
- [D&D stress test plan and playtest scorecard](docs/DND_STRESS_TEST_PLAN.md)
- [Stress test results and open issues](docs/DND_STRESS_TEST_RESULTS.md)
- [Implemented behavior and actual verification status](docs/RELEASE_STATUS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Account integration and protocol evidence](docs/ACCOUNT_CONNECTION.md)

- [Shared engine and implementation matrix](docs/INTEGRATION_AUDIT.md)
- [Living world](docs/LIVING_WORLD.md)
- [Retrieval evidence](docs/RETRIEVAL_INTEGRATION.md)
- [Release contract](docs/RELEASE_CONTRACT.md)

## Development

Build from the repository root checkout with the tracked engine directory available. Run the following commands inside desktop. Requires Node 24 and npm only for development. Install dependencies with `npm ci`, then run `npm test`, `npm run typecheck`, `npm run build`, or `npm start`. Ordinary players use a packaged application and do not install development tools.

`npm run package:windows`, `npm run package:linux`, and `npm run package:mac` prepare unsigned private artifacts; macOS packaging requires macOS. Packaging never publishes. See release status for which targets were actually built and launched.

No license is granted or changed by this alpha. `UNLICENSED` in package metadata prevents accidental npm publication; it is not a new license. Public distribution remains held pending project/content rights and release review.
