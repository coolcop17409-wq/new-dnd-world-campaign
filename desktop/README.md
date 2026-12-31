# Solo DnD World desktop

**Windows alpha.40** bundles [cultural memory and reviewed DM guidance](docs/DM_GUIDANCE.md). New campaigns use shared references 4. Existing campaigns keep their selection until the player reviews and adopts a release. The DM tracks [advancement](docs/ADVANCEMENT.md) from what the hero accomplishes and waits for player choices.

The local engine resolves explicit combat sequences, checked approaches, selected spells, reactions and supported monster abilities. ChatGPT chooses tactics and narrates the results. The DM introduces companions from classes the hero has yet to take. Up to two companions can join from hero level 2. See the [companion guide](docs/TRAVELING_COMPANIONS.md) and [release notes](docs/RELEASE_STATUS.md).

The desktop app keeps each campaign in an independent local save. Valenthia continues in the app. GitHub preserves the pre-combat archive and provides shared references. Its campaign writer stays disabled.

With ChatGPT connected and a model selected, [background preparation](docs/CAMPAIGN_AUTOMATION.md) runs for the open save while idle. You can turn it off for that save in Settings and backups. The DM records purchases and accepted grants in play even with background preparation off.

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
