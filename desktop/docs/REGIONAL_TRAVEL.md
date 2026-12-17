# Solo DnD World 0.7.0-alpha.7

Windows x64 · Private playtest · 15 December 2026

The installer and portable ZIP are in [release/weather](../release/weather). They are unsigned. Extract the entire ZIP to a new folder before opening Solo DnD World.exe. Close other copies first and export your campaigns before changing builds. The welcome screen and Settings identify this candidate. New campaigns start with the North Quay diver. The starter package is 0.1.1. Existing saves keep their own snapshots.

## A road that changes

Try a measured 24-mile route at normal pace. On easy ground it takes eight hours. If the first day is spent crossing mud, it covers 12 miles. If the road dries the next day, the final 12 miles take four hours. Additional pauses preserve the fractional miles already covered. Double difficulty from two descriptions of the same ground is prevented.

The DM establishes the ground, known route length or easy-ground travel time, and the people and animals actually going. Slow, normal and fast pace use 18, 24 and 30 miles per eight hours. The system never infers mileage from a diagram or gives a horse an automatic speed increase. The header shows time left and, when known, weather, mileage and difficult ground. Fast movement reduces passive Perception by five. Heavy rain can block ordinary sight and impose disadvantage on hearing checks. Unusual senses, exposure saves, exceptional loads and forced marches need explicit adjudication.

An observation can establish weather. A forecast roll requires a regional basis, season and a table of grounded effects with fixed weights totaling 100. A new day can use new evidence. A rolled closure leaves the party at its actual location without starting a travel day or consuming travel supplies. Opening the route again requires a later observed change or a successful clearance attempt. Waiting, taking shelter and resting are separate actions. Weather does not count against encounter frequency.

## Regional encounters

The desktop uses the pinned v3 planning rules with the v2 ecological metadata. The compiled data cover 3,809 exact source profiles in 3,480 identity groups. The generator uses country, continent, habitat, climate, available water, day or night, grounded facts and the last six regional situations saved by this desktop. Rain can make a drainage hazard eligible. An inland dry road does not automatically get a flood. The game applies the selected travel module's existing quiet days, night checks and limits before drawing a situation.

A category is followed by a weighted family and situation where eligible. Creature groups require evidence about size, mixing and motive. A hostile event needs actual evidence before severity. The planning budget uses the traveling player and participating party members. Exact profile, variant, source and group composition are retained. A single option needs no invented roll. The result remains private until discovered. An impossible selection preserves the existing result for adjudication. No creature is automatically placed on a map and no combat begins from the generator alone.

Imports retain the campaign's encounter selection and pending travel accounting. If the module is absent, the app skips its random checks. For old journeys without regional context, or when no credible regional evidence exists, the DM still needs to establish the situation. The app does not reconstruct a complete six-encounter history from arbitrary imported prose. It does not generate an independent global weather history for unvisited places. A DM still verifies opponent statistics, travel restrictions, positioning, visibility, exposure and the player's decisions.

## Verification

- All 1,026 automated tests passed on Windows with no skips. [Journey cases](../tests/journey.test.mjs) cover new and imported campaigns, interrupted and blocked routes, weather, visibility, daily supplies, night checks, regional tables, retry, separate-profile restore and roster privacy.
- Two controlled 21-day journeys each ran with and without extra interruptions. The interrupted version stopped once per day and reloaded on day ten. Both variants matched on 504 miles, 21 ration days, ten secure nights, ten exposed nights, 31 encounter checks, arrival time and saved history. The last evening was a wait. Other tests cover business, refusals, rest and delayed news separately. This is a deterministic comparison of travel accounting.
- The [regional audit](../release/weather/regional-audit.json) compares the compact metadata with the complete pinned catalogue over five synthetic habitats, two light conditions and five categories. All 50 plans matched. The 20 creature and humanoid tables retained every eligible exact profile.
- [Backup tests](../tests/store.test.mjs) simulate denied links, a competing file creation and a refused write. An exclusive copy and digest verification support volumes without hard links. The existing backup and the original campaign stayed intact. A physical restricted drive still needs an independent trial.
- The first package check found a nullable version display during startup. The corrected renderer compiled. The NSIS batch launcher then failed. The [Windows packaging script](../scripts/windows-release.mjs) now invokes the same pinned compiler directly. An independent packaging repeat succeeded. The installer payload matched all 90 ZIP files. The one additional file matched the NSIS elevation helper. All 299 internal archive files passed SHA-256 verification.
- The extracted ZIP opened with a disposable profile, displayed all seven panels, created preset and custom characters, retained notes and map preferences, exported, restored and restarted. The installer payload was extracted for comparison. It was never installed on this computer.

## Review materials

Open [the supplied scorecard](../release/weather/Solo-DnD-World-Playtest-Scorecard.html), select **Open review** and choose [the offline results](../release/weather/Solo-DnD-Playtest-alpha7.json). The review includes evidence and gaps for all eight scenarios and all 24 checks. Seven checks passed, 13 remain open and four require another environment or participant. Both sets of gameplay ratings remain blank. The [build manifest](../release/weather/build-manifest.json) identifies the installer, ZIP, cumulative patch, runtime archive and content hashes. [Offline checks](../release/weather/offline-checks.txt) lists the executed cases.

This assessment used disposable local campaigns. No personal save, authenticated model session, native ChatGPT comparison or current live campaign was used. A clean installation and upgrade cycle, independent multi-session play and a separate review of live migration remain outstanding. The earlier [travel notes](JOURNEYS.md) describe the preceding build.
