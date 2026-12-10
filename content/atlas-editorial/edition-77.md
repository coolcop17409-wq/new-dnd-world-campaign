# Atlas edition 77 — full ADS-1 review and revision

**Published December 10, 2026.** [Open the official atlas](https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/).

The owner requested a complete review and revision of all world and city descriptions using the adopted atlas-description rubric. The release covers every one of the existing **1,564 descriptions**: **756 revised**, **808 retained after review**. A retained entry was read and assessed against the same final standard; retention does not mean skipped work.

## Scope and results

| Description type | Reviewed | Revised | Retained |
| --- | ---: | ---: | ---: |
| Major states | 29 | 29 | 0 |
| Minor polities | 150 | 139 | 11 |
| Geographic overviews | 7 | 7 | 0 |
| World-register entries | 329 | 240 | 89 |
| City overviews | 34 | 33 | 1 |
| City districts | 402 | 124 | 278 |
| City locations | 600 | 172 | 428 |
| Journey introductions | 13 | 12 | 1 |
| **Total** | **1,564** | **756** | **808** |

All 34 city maps are covered. The geographic register retains 329 identities, the political collection 29 major states and 150 minor entities, and the city records 402 districts and 600 locations. The 13 journey introductions and 7 regional overviews were also independently reviewed.

## What changed

- Entries identify the place and its actual purpose early. Physical setting, ordinary work, inhabitants and cultural meaning carry the description where established sources support them.
- City, district and landmark entries now supply information appropriate to their scale. Neighboring shops and institutions have distinct services; parent descriptions do not have to be repeated in every child entry.
- Self-evident commentary, redundant conclusions and unsupported claims were cut. Stage Veil Cosmetics and Gilt Thread Repairs are examples where a shorter entry better serves the reader.
- Historical visits and dated events are separated with `Known history:` paragraphs where useful. The corpus has 220 such labels, compared with 0 in edition 76. The label does not turn a past event into a present condition.
- Dunwall’s freight description no longer implies uninterrupted river navigation into Drusk. Caereth’s Eastwatch-named district does not establish the separate inland city’s sovereignty. Caereth/Rethwyn route wording and the Day 277 Keld-household visit were checked against actual receipts.
- The Great Wyrms remain autonomous captive beings, held through maintained confinement and finite magical protections. Frostbound’s prison remains a remote mountain inset rather than a structure in its town hall.
- Roads distinguish travel mode, stage order, actual journey time, planning estimate and unresolved alignment. The Silverward ferry cannot take a loaded coach; the hospice and customs branches remain separate; Orsaven’s river is not silently joined to the Miregate system.
- Access remains specific: a public towpath is not a private warehouse, an invited audience is not unrestricted palace entry, and a conditional recovery instrument is not final ownership. Routine services are described without turning them into compulsory administrative adventures.

The total descriptive word count changed from **61,475** to **74,643**. Length was not a passing criterion. Ordinary small places remain brief where the supported facts already do their job.

## Review method and limits

The authoritative method is [ADS-1](rubric.md), with an operating guide in [README.md](README.md). The ten criteria weight identity 15, local distinctiveness 15, physical presence 10, independent life 10, causal/geographical coherence 10, cultural/historical/environmental meaning 10, usefulness and agency 10, interest 5, prose/hierarchy 10, and canon/map/knowledge integrity 5.

Each entry’s author and independent reviewer are distinct. The final review records contain ten individually assigned marks, a weighted total, literal identity and useful-detail excerpts, a prose finding, source verification, a collection comparison and the exact final SHA-256. Reviewers read both final text and the edition 76 baseline and checked the relevant political, geographic, city and played-history owners. Corrections returned to the author were re-read before final hash binding.

- `root-independent-editor`: 557 descriptions.
- `revise_cities_b-independent`: 338 descriptions.
- `revise_world-independent-editor`: 323 descriptions.
- `revise_cities_a-independent`: 346 descriptions.

The publication floor is 85/100, with no criterion A01–A09 below 3/5, A10 exactly 5/5 and no unresolved hard failure. All 1,564 records pass those declared gates. Recorded editorial scores range from **85.5** to **100**. Bands: 85–89.9: 67; 90–94.9: 1025; 95–100: 472. These are reasoned editorial assessments, not objective measurements or automated language-model quality guarantees. A 95-point flagship target does not justify adding unsupported detail.

The checker verifies complete coverage, fingerprints, literal excerpts, required evidence fields and score arithmetic. It does **not** automatically judge literary quality or prove source truth from a filename. The independent reading supplies that judgment. Existing unknown locations, conditional permissions and historical limits remain explicit where they matter.

## Preservation and verification

- All 1,564 stable description identities preserved; all 34 city records retain the same non-prose fields, district membership, coordinates, pins, geometry and image references.
- All 36 embedded image data strings remain unchanged. The original 1774×887 world map retains SHA-256 `5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767`.
- The city download pack retains all 139 members; 34 Overlay.json records and the readme were updated. Its 104 other members, including every base image, SVG and PNG overlay, are byte-identical after extraction. ZIP CRC validation passed.
- The master’s city, political, regional-register and journey text matches the canonical JSON exactly. Each city JSON inside the download pack matches the master and repository record.
- All 3 inline executable scripts passed JavaScript syntax checking. JSON blocks parse, and the existing Site builder’s asset and city-record comparison passes.
- Browser preview checks exercised all four sections, the cross-atlas search into Round Court Baths, Allhaven’s reader, city/world links, Frostbound’s remote prison inset and layer download, regional descriptions, and a journey’s map link. Paragraphs render correctly in the existing reader. Browser-extension metadata errors were unrelated to the atlas page; no atlas application error was observed in these checks.
- The existing master and city-pack revisions were downloaded independently after saving and matched the candidate SHA-256 values below. The Site helper built and pushed the matching source, and native deployment status confirmed successful publication to the same owner-private project.

The geographical review horizon remains **Day 454** under `ATLAS-D454-GREYREACH-THORNMERE-ILVARAN-001`. This editorial release advances no campaign time, plays no encounter and changes no accepted event, resource, title, quest outcome or NPC relationship. It does not resolve the historical missing standalone derivative identities documented in [assets/README.md](../../assets/README.md); those unrelated records were not replaced with new identities.

## Verified release identities

| Component | Verified identity |
| --- | --- |
| Baseline campaign commit | `2d4fec4278053844143ba2931a13b04614ff6c64` |
| Master | `libfile_70639e30a8e88191893e8c0afca5ed4b`, version 77 |
| Master immutable file | `file_000000001de881fd9a7bd6ff414377c1` |
| Master SHA-256 | `711caf1358bf776ecd15dd40295c5940edccb4d95b1e5a396c3ad61b1174f2aa` |
| City download pack | `libfile_0a4501de30dc81919ffecee24643c03e`, version 4 |
| City pack immutable file | `file_00000000242481fda18ef039d2543b94` |
| City pack SHA-256 | `25b577cdb1765e1b5ad87c6a4b6a22bd2391c0d5d75fd1569b8faa3a82ce7cfe` |
| Site project | `appgprj_6b199a3047c88191aea676bfdb3dea41` |
| Site source commit | `ebebb9a8ec0cd9c1c7e06771a40260259cdd5cb3` |
| Site saved version | `appgprj_6b199a3047c88191aea676bfdb3dea41~appgver_85c47078140481918dc8d444f6842d8f` |
| Site deployment | `appgdep_6b1b2307d0a88191a750a4e48a89d826` |
| Native publication result | `succeeded` |

Full per-entry evidence lives in [reviews/](reviews/). The machine coverage/projection report is [edition-77-validation.json](edition-77-validation.json). The current release pointer is [atlas-index.json](../atlas-index.json).
