# Maps and image sources

The [offline atlas](../atlas/) contains the approved world map, all 34 city plans, their overlays and the interactive reader. The existing hosted edition and editable sources keep their identities. Portraits and unrelated artwork stay in their existing galleries.

- [Standalone HTML](https://github.com/coolcop17409-wq/new-dnd-world-campaign/raw/refs/heads/main/atlas/standalone.html) · [City pack](https://github.com/coolcop17409-wq/new-dnd-world-campaign/raw/refs/heads/main/atlas/city-maps.zip) · [Checksums and app paths](../atlas/manifest.json)
- [World map](../atlas/world.png) · [Orsaven](../atlas/orsaven.png) · [Other city maps](../atlas/cities/) · [SVG and transparent PNG overlays](../atlas/overlays/)

- [Open the official campaign atlas](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/). Use the world map, city directory, political directory or journeys from the atlas navigation. The header search covers all four sections and city-level places.
- Editable atlas master: https://chatgpt.com/library?file_id=libfile_70639e30a8e88191893e8c0afca5ed4b&account_id=personal
- Current official map image supplied to the project: `Offial New World Map.png` (remains in project sources).
- Companion portraits and scene artwork: use the existing Drive galleries and the current visual routes in `campaign/continuity/reference-visual-routes.md`.

When the GitHub migration is activated, retain the same image cadence, tone rules, and visual source ownership. Do not treat a GitHub link or generated image as canon without the owner's established process.

## Atlas review

**December 12, 2026 · Offline copy of Edition 77.** The repository includes both original downloads, the 36 split runtime files, city map data, and the world marker, state and coastline exports. [Verification and maintenance](../atlas/README.md#source-and-verification) cover the original file hashes and all 1,564 descriptions. The atlas retains its Day 454 geographic coverage. This packaging change preserves the hosted release and leaves the older derivative recovery issue below separate.

**Edition 77 · Full ADS-1 atlas review · December 10, 2026.** Applied the adopted [atlas-description rubric](../content/atlas-editorial/rubric.md) to all 1,564 descriptions: 756 revised and 808 retained after full independent reading. Each final entry has ten criterion scores, literal evidence, source and collection checks, and an exact text fingerprint. All meet the 85-point publication threshold and integrity gates. Revisions strengthen place identity, everyday activity, physical relationships and readable history while removing repetitive or unsupported claims. Existing artwork, names, IDs, coordinates, map relationships and Day 454 geographic coverage are preserved. The existing master and city pack are updated, and the same owner-private Site is published. [Release evidence and verification](../content/atlas-editorial/edition-77.md).

**Edition 76 · Plain-language descriptions · December 10, 2026.** Rewrote all 1,564 atlas descriptions and completed a separate full-prose review of every replacement. Entries now identify the place, describe concrete activity or character, and preserve useful history, routes and access limits. The revised [editorial standard](../content/atlas-editorial/README.md) requires text-specific evidence; earlier numerical scores remain historical. The existing master is version 76, the city download pack is version 3, and the same private Site is published and browser-verified. All artwork, names, IDs, map geometry and Day 454 geographic coverage are retained. [Release evidence and verification](../content/atlas-editorial/edition-76.md).

**Edition 75 · Source-reference correction · December 9, 2026.** Restored the two missing Silverward and Wayfarer source lookup keys used by 15 regional entries, pointing to their adopted public geography. The private Site and existing master were saved and independently verified. Descriptions, names, pins, base artwork, city records and regional Day 454 coverage are unchanged. The current Day 462 handoff was reviewed: temporary trail obstacles and an unscouted alternative do not establish a new permanent route or arrival. [Run evidence](../automation/jobs/results/JOB-SCHEDULED-ATLAS-20261209.json). The legacy standalone derivative blocker below remains open.

**Edition 74 · Atlas descriptions · December 9, 2026.** All 1,564 descriptions received independent editorial review, including the 34 city profiles, 402 districts, 600 city locations, 179 polities, seven geographic overviews, 329 regional records and 13 journey introductions. The world map’s regional selector and the city overview and reading controls open the longer profiles. [Editorial standard and current records](../content/atlas-editorial/)

**Atlas navigation.** The [city directory](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/?section=cities) groups 34 illustrated plans by region. Within each city, the gazetteer groups entries by district. The [political directory](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/?section=polities) organizes 29 major states and 150 minor polities by region and political status. The [journey directory](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/?section=journeys) links 13 journey notes and 14 world-register routes to their mapped places. City and prison bookmarks also work from earlier editions.

**Great Wyrm prisons.** The atlas includes 34 settlements, 402 districts and outlying precincts, 600 location records and 573 landmark pins. Each custodial city has a **Wyrm prison** layer and a **Locate prison** button. Ashcrown, Stormhold, Thornveil and Blackweir show the prison compounds on their city plans. Frostbound shows Iskora’s remote prison in a separate mountain inset. The same seals and outlines appear in the downloadable overlays. The five captive identities follow the [custodial states reference](../world/politics/dragonborn-vathrune.md).

The major city collection was introduced in edition 71. It covers the 32 settlements in the city brief plus Dunwall and Caer Veylan, the occupied lower Dornal port and the western Veyran regional city. The original Orsaven plate retains all 24 districts, 96 locations and 87 pins. The regional register retains all 329 entries and its Day 454 review coverage.

Open a city from its directory card, the world gazetteer or an atlas search result. The city view supports independent artwork, boundaries, district names, pins, location names and public institution markers. The city register distinguishes established names from new cartographic designs. Each plan has an illustrative street layout and an unsurveyed scale. An entry without a known street-level position can still be found in the gazetteer.

[Download all city maps and transparent overlays](https://chatgpt.com/library?file_id=libfile_0a4501de30dc81919ffecee24643c03e&account_id=personal) · [City register and release metadata](../content/atlas-index.json) · [City-specific JSON records](../content/city-maps/) · [Publication procedure](../automation/jobs/definitions/atlas.md#publish-the-interactive-atlas)

The verified standalone master has SHA-256 `711caf1358bf776ecd15dd40295c5940edccb4d95b1e5a396c3ad61b1174f2aa`. The JSON city records are extracted from the master. For live play, open only the city record relevant to the scene. A map designation records the atlas design. Discovery, custody and events stay with their respective campaign records.

### Earlier Orsaven edition

The [v70 release](https://github.com/coolcop17409-wq/new-dnd-world-campaign/commit/548b419af78b274fab51601670e39cbaee46d7b6) established the Orsaven plate and the permanent Site address.

### Previous regional review and derivative recovery

**Orath routes and Greyreach passage through Day 454 · `ATLAS-D454-GREYREACH-THORNMERE-ILVARAN-001` — partial derivative recovery.** That edition carried 329 unique entries and the adopted Day 431–454 relationships: the Greyreach southward-current and Blackweir-reef hazard; the played Orsaven–Thornmere western road; Thornmere’s separate commercial survey collection; the partly played homeward route toward Raukhar’s Rest; the northern Ossent natural stone arch; and Ilvaran’s public outer-valley entry.

Existing Thornmere and Raukhar’s Rest regional anchors are retained. The survey collection, reef hazard, stone arch and outer-valley entry are official searchable atlas locations but remain unpinned. Accepted play establishes route sequence and planning time, not exact road alignment, mileage, reef extent, sailing course or crossing coordinate. The party had entered Ilvaran’s outer valley by Day 454 but had not yet reached Raukhar’s Rest.

The embedded Official world map remains byte-identical at 1774 × 887, SHA-256 `5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767`. Search, aliases, nesting, parent cycles, route order, source targets, SVG register content and candidate preview captions were independently validated.

The v69 master was saved and read back exactly, SHA-256 `a2b654652c5dec074deea92a6100bd98690529496f8d4788b298f0c5afecb490`.

**Derivative blocker:** the specified SVG `libfile_9b506d61a5208191aaa86f32100ecfe0`, transparent PNG `libfile_cb3bd386e910819187a767f1b4b6ee7a`, and preview `libfile_58d6beffe2c481918bffb5c188806a48` records now return `not_found`. Their prior immutable bytes remain recoverable and were verified: SVG v23 `022d04dc45e67502e91b101c1012ad73b2c20aecfcc1128a0f51377d712aad13`, PNG v9 `eff9cf0996966d3937c24c89b0bdd48074037fe7accc9bad6537e5c8a6868395`, preview v21 `1a8b866a49e74c077f50dd8cb185237a821e6ec0656018a2ce6cfb7949cbdc0b`. A metadata-only SVG candidate (unchanged painted geometry) and revised preview candidate passed local validation at `c004be9d12c113532a2e2848dcb9e6abafe576ab2c9032ee4e9ce10069585aaf` and `33d10ead909d199e5111d1c941db3a03ec24b5a2f08c0d5c4a72bba665ea07a0`, but were not published. Exact version restore of SVG v23 also returned `not_found`; no substitute Library identities were created. Resume derivative publication only if the original records return or the owner explicitly authorizes replacement identities.

Accepted play was rechecked through `D454-0700-ILVARAN-OUTER-VALLEY-FENAR-RAUKHAR-ROAD-PENDING-001` at `f187666084d7c702c524c49a1489cd7f2b102785`. Adopted geography is blob `0cc17fa4cd768cfd6d35b0617654f3cbaf0d323e`, committed at `55318f4e86237104c54be38340c62e01d9377463`.

Estate handoff scope: retain the existing walk-in service and dated fleet receipts. D383 supplies the western field-inspection summary only. For `D356-EST-ATLAS`, leave the remaining specific service and title effects with their owners until the party receives their terms or the registry reconciles the records. For `D334-ESTATES-ATLAS`, `C266-HANDOFF-Atlas`, `C279-HANDOFF-Atlas`, `VISIT236-HANDOFF-Atlas` and the earlier internal plot effect, retain any undelivered details pending an actual site inspection or specific steward report. A barge passing through the keep does not release separate yard information.

Previous editions: [Day 429 Orsaven, Wayfarer and Briar publication](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/99b5cab311c1d6be97fee1ef2ff4f8ecf5e49160/assets/README.md#atlas-review) · [Day 407 Silverward and Wayfarer publication](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/a77a8bb53c05a994f39ce8f4d9e9a7d4f7063d8b/assets/README.md#atlas-review) · [Silverward Mine](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/508695ef2b08500cc95bac85ea6aa0fe32b874ef/assets/README.md#atlas-review) · [Caul’s manor and the Vaishnavi ancestral seat](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/8cf960f60dfeb1aff5c8688adba8819395a618da/assets/README.md#atlas-review) · [Official Silverward pins](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/ecfbbfa7f0ca69c71348de8f0fc647195c65e7b3/assets/README.md#atlas-review) · [Day 368 Orsaven Concord office](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/1c16e3384d1080597d015e9a1c4f28839af1a411/assets/README.md#atlas-review) · [Day 367 Orseld frontier route](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/125f68b6815b262a9f2639511e136d68bb8b2b81/assets/README.md#atlas-review).

### Earlier scoped publications

- [Western Ossent hospice-route placements through Day 356](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/3656f0ea25605c4b5418a0a4b30cd4c0419f813e/assets/README.md#atlas-review).
- [Silverward and Orseld regional placements through Day 356](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/78a65b6f0cf1fc75f3d2d57a7becf0e0d577aa73/assets/README.md#atlas-review).
- [Day 337 Silverward return edition](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/a8a9d11c54c79a451b1780198be326e42f98df9d/assets/README.md#atlas-review).
- [Day 334 Silverward Crossing and western customs road edition](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/18476cd14230b5c0ec3dcb230969a6574cb9a89d/assets/README.md#atlas-review).
- [Day 326 Orsaven edition and jurisdiction correction](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/48d439b56e43de987a346ce2f1f3b23db91249e8/assets/README.md#atlas-review).
- [Day 320 review and original publication record](https://github.com/coolcop17409-wq/new-dnd-world-campaign/blob/eda85dac75afe77cc3dd003685504975ab0c5295/assets/README.md#atlas-review). The verified Day 320 route edition covered the Crownsunder-side memorial. The November 24 worldbuilding update recorded the 150 adopted minor entities, lower-Zafira Serefen and Stonefold League on the Saltward Basin rim.
- [Earlier verified edition](../archive/continuity/continuity-readme-before-live-fastpath-20261123.md#atlas-review).

