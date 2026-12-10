# Atlas description edition 76

**Published December 10, 2026.** The owner rejected the prior prose as incomprehensible. This pass rewrote every description at its own map scale, then assigned each replacement to a reviewer who had not written the draft. The review compared the complete original and replacement, with relevant political and played geography records. Previous numerical assessments remain in Git history; they were not carried forward as quality claims.

## Coverage

| Description type | Rewritten and independently reviewed |
| --- | ---: |
| City overview | 34 |
| District or outlying zone | 402 |
| City location | 600 |
| Major state | 29 |
| Minor polity | 150 |
| Geographic overview | 7 |
| Regional register entry | 329 |
| Journey introduction | 13 |
| **Total** | **1,564** |

Every description differs from the source edition. The [review records](reviews/) contain the original and final prose hashes, source references, author and reviewer, literal excerpts and an independent review finding. The baseline is campaign commit `3945d42d409f6e332ac44cbfa500d165128190a5` and Library master version 75. Authors and reviewers are separate for all entries. No new numerical prose scores were assigned.

## Editorial changes

Openings identify what the place actually is. Supporting sentences describe the work, residents, physical features, customs, history or travel conditions that distinguish it. Ordinary points can use one or two useful sentences. Repeated moral lessons, explanations of obvious functions and abstract claims about memory or power were removed. Cultural and fantastic features remain where established: elven and dwarven communities, the consequences of Lathander's death, Moradin's frontier defense, and the captive Great Wyrms.

The second reading corrected 21 city entries, 12 political/geographic profiles and 77 regional entries. Corrections include Bellhaven's pilot apprenticeship, Caereth's horse-lane custom, a mistaken descent direction, the difference between supplying valley estates and owning them, the starting point for the hospice road's eighteen miles, actual route bearings and dangerous access conditions. Caereth's circle requests advance notice; the atlas no longer turns that request into a newly invented entry requirement. Earlier hospitality, employment inquiries and individual voyages retain their original limits.

The relation between the earlier report-only Orseld post and the later visited junction post is left unresolved. The wording no longer asserts that they must be separate places. No new identity, pin, route or event was invented to settle the ambiguity.

## Verification

- `python3 automation/check_atlas_descriptions.py`: all 1,564 current prose hashes match complete independent review records. This checks coverage and evidence; it is not an automatic prose grader.
- Compared every non-prose city and regional field with the previous master: names, aliases, coordinates, polygons, parents, sources and knowledge metadata are unchanged.
- Compared all embedded image payloads with the previous master. The original 1774 × 887 world image retains SHA-256 `5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767`. All 34 city illustrations are unchanged.
- Checked all embedded JSON and parsed all three executable scripts. All 13 rendered journey leads exactly match the reviewed records.
- Built the existing Site from the independently read-back master and ran the build helper with `--check`, including all city JSON projections.
- Browser preview: opened world, city, political and journey sections; read a state profile and a journey; toggled district layers; opened Frostbound's prison inset; used cross-atlas search to open Westfold Court. The existing SVG/PNG city overlays retain their exact bytes, including prison markings.
- Live browser: opened the successful publication, searched the world gazetteer for Frostbound and used **Explore Frostbound** to open the rewritten city profile.
- Replaced and independently read back both existing Library artifacts. Their bytes exactly match the validated local outputs. The city ZIP contains all 34 updated JSON overlays; its drawings and SVG/PNG overlays are unchanged.

## Published identities

| Artifact | Verified identity |
| --- | --- |
| Live atlas | https://solo-dnd-world-atlas.talentedfennel6.chatgpt.site/ |
| Master | `libfile_70639e30a8e88191893e8c0afca5ed4b`, version 76 |
| Master SHA-256 | `bf7dc2984615af609a491d3384201bed1f0aa6e8da595831bb9c9b6f0b32dc9f` |
| City pack | `libfile_0a4501de30dc81919ffecee24643c03e`, version 3 |
| City pack SHA-256 | `587d6fc023016b9756ce2e49c1dd899b414385b2fe8d3668d79c5b64483d140e` |
| Site project | `appgprj_6b199a3047c88191aea676bfdb3dea41` |
| Site source commit | `dee203800a22c0375c74d8ff7b8214b0f7f9dfa9` |
| Site version | `appgprj_6b199a3047c88191aea676bfdb3dea41~appgver_bcea0c83af1c8191a2428d518e164e9e` |
| Successful deployment | `appgdep_6b1b0fe70e108191a519fdbabd7e6cf5` |

The Site retains its owner-private audience and existing address. Geographic coverage remains the adopted Day 454 scope. This is an editorial publication, with no campaign time, player action, resource, custody or discovery changes. The older missing standalone world SVG/PNG/preview identities remain a separate documented derivative issue in the [asset register](../../assets/README.md#previous-regional-review-and-derivative-recovery); they did not prevent updating the interactive atlas or the available city pack.
