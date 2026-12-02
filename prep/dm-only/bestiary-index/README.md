# Full master bestiary index — selection metadata, DM-only

Adopted FULL-BESTIARY-REGIONAL-ELIGIBILITY-D384-001. Upstream [5etools-mirror-3/5etools-src](https://github.com/5etools-mirror-3/5etools-src), pinned commit `59e39dfbedd660ddaa044eed05972fe52c1b1f0c`; exact [coverage manifest](59e39df/manifest.json). This index is a generated search reference, not a second mechanics authority or a regional census.

| Verified coverage | Count |
|---|---:|
| Indexed source files | 114 / 114 |
| Base name+source statblock records (all editions) | 4,684 |
| Legacy-source candidates (2014 family source-screened) | 3,809 |
| Revised/post-cutover excluded pending explicit legacy evidence | 875 |
| Conservative legacy identity groups | 3,480 |
| Groups with multiple alternatives | 309 |
| Embedded variant references retained | 238 |
| Legacy records flagged NPC/named-review | 1,194 |
| Legacy records with no explicit environment tag | 2,976 |

Identity grouping combines same normalized names and explicit legacy reprint links; it does not flatten mechanically distinct versions, resolve inherited modifiers or claim 3,480 unique biological species. Many records are named characters, professions, age forms, summons or setting-specific variants. Each region groups biological/organizational families; select a distinct variant and exact version in separate weighted nested draws. Never weight an identity by number of reprints. All 3,809 name+source keys survive; no record silently replaced by revised content.

## Active dynamic workflow

[Dynamic v3](dynamic-v3/README.md) is the live selection route. All 3,809 legacy source profiles retain habitat priors (833 published, 890 inherited, 2,086 inferred). V3 audits every exact record, corrects generic-role classification and dynamically builds weighted family/situation, distinct variant, exact-source and composition tables. Every eligible distinct variant/source has a positive path under compatible context; no reprint weight inflation. V2 code/catalogue/policy remain pinned inputs and historical evidence. No recurring manual regional-table maintenance.

## Use
- Read manifest once when preparing a region. It contains all source paths, blob SHAs, publication dates, raw shard paths and identity-shard ranges.
- Identity shards `59e39df/groups-01.json` through `groups-06.json` hold compact selection aliases and exact version references, CR/type, explicit habitats, movement, flags. Raw parts `part-01.json` through `part-08.json` also include trait/action/sense/type tags, copy refs, reprint refs, embedded variant refs and source/version metadata. Tags are search hints, not verified behavior or mechanics; missing fields stay unknown.
- Prepare against [regional admission](../encounter-regions/README.md): query across all 6 groups or 8 raw shards once for new region preparation, consider source-backed and ecologically justified habitat-unknown choices, then retain the small region card. Do not reload master during ordinary live actions. Mechanics use the exact source JSON, resolving all copy/mod/template and associated spell/legendary dependencies as required by RULES DM procedures. Indexed metadata is not authorization to import prohibited spells or setting canon.
- Metadata includes every index source even when revised/excluded; publication date and explicit source/edition screen are preliminary. Do not follow revised reprint links, invent compatible versions, or use unreviewed named characters, campaign setting lore, exceptional divine/planar effects, or unavailable source data. A new source/version needs verified compatibility and the campaign's actual permission before admission.

## Rebuild/coverage verification
Read upstream `data/bestiary/index.json`, `data/books.json`, `data/adventures.json` and `js/parser.js` source metadata at one exact commit. Fetch every index path exactly, not guessed lowercase aliases (Plane Shift uses `ps-*`). Record each blob SHA, count and metadata, source dates, legacy/revised/unknown screen, copy/embedded-version/reprint pointers. No unknown source silently defaults to legacy. Generate sharded raw and identity views; group same normalized name and explicit eligible reprint targets transitively, preserving every name+source version. Cross-check source coverage against the upstream index, exact row count, group unique keys, every legacy variant present exactly once, and no excluded variants in groups. Verify each written shard and manifest before switching the pointer. Retain old pinned revisions used by past encounters. Update only changed coverage on material upstream changes; use already verified edition otherwise. Readback of all 114 paths and all six group shards confirmed 3,480 unique groups and 3,809 unique legacy source alternatives. Metadata only: no full proprietary statblocks or setting prose are copied. Source date screen excludes newer material unless verified otherwise.

## Maintenance
Repair only materially changed source, world rule or verified classification defect. Quest Development continues for authored adventures, not random-table expansion. Preserve versioned source pins and accepted play.
