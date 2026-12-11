# Continental and global adventure library

**Reconciled draft edition 1 — adoption held.** Twelve independent level 5–15 designs are now indexed alongside the existing city, regional and companion library. They describe possible starting conflicts, finite opposition, local expedition maps, independent motives, choices and possible endings. They establish no events or current conditions in any campaign.

The source is [PR #80 at `3eb2b0eb`](https://github.com/coolcop17409-wq/new-dnd-world-campaign/tree/3eb2b0eb8bfd65e85879dab62542437ccdcceb9c/content/adventure-templates/continental-v1). This integration preserves all 114 prior catalogue IDs and adds the twelve track IDs below. It does not merge the draft’s older catalogue, instance overlay or historical preparation wholesale. [Exact reconciliation record](integration.json). The prior main [publication receipt](publication.json), [static portability receipt](portability-check.json) and [editorial review](review.md) are retained as historical evidence of that earlier publication; their pins and scores do not certify changed files in this revision.

| Track | Adventure | Setting |
|---|---|---|
| OR-C01 | [The Commonwealth's Long Shadow](orath-expansion.md) | Orath |
| OR-C02 | [The Price of Mortal Freedom](orath-western-program.md) | Orath |
| OR-C03 | [The Hands That Harvest Heaven](orath-godslaying.md) | Orath |
| AR-C01 | [When the Anvil Gates Fall](arden-total-war.md) | Arden |
| AR-C02 | [The Walking Citadels](arden-siege-monsters.md) | Arden |
| AR-C03 | [The War of Broken Altars](arden-god-battles.md) | Arden |
| NA-C01 | [The Chains Beneath the Sun](namarra-slave-trade.md) | Namarra |
| NA-C02 | [The Earth Opens Its Mouth](namarra-tunneling.md) | Namarra |
| NA-C03 | [The Prison of the Uncrowned Gods](namarra-divine-captivity.md) | Namarra |
| GL-C01 | [The Five Broken Crowns](global-great-wyrms.md) | Global |
| GL-C02 | [The Last Light of Heaven](global-dying-gods.md) | Global |
| GL-C03 | [Heirs of the Shattered Sky](global-demigods.md) | Global |

## Design requirements

Apply proposed VDS-1 as an editorial diagnostic, not new adopted rules: independently motivated differentiated adversaries; realistic institutional opposition; competent allies who can actually win; discoverable concrete causal means; genuine choices; meaningful persistent outcomes. Primary forms are Conqueror, Malevolent, Schemer, Creature, and, when genuinely supported, Redeemable/Beyonder. No archetype quota or forced redemption. Do not invent a cosmic cause for every god death. Existing 100-point rubric and QDF remain separate from the 10-point diagnostic. Powerful gods use CR30-like design benchmarks; five chromatic Great Wyrms use exact legacy FTD CR27 blocks. [Shared mechanics](mechanics.md) controls source references; unique god/custody effects remain proposed and require adoption in the selected ruleset before use.

## Using a track

Read its definition, map and dependency manifest. Then stage the selected campaign’s era, actual geography, actors, conditions, rules and eligibility through the [instance preparation gate](../../../campaigns/INSTANCE_CONTRACT.md). Every manifest currently remains `draft_dependency_review`; neither catalogue selection nor a valid file hash grants adoption. Resolve the listed holds before introducing its events. Once adopted, a campaign retains its selected source revision and changes only its own actual state.

**Kestrel has one reusable definition:** [regional Kestrel](../regional-v1/kestrel.md), selected through `regional-or-vy-w-v1`. OR-C02 references that same station. Do not instantiate another roster, prisoner set, facility or reward, and never reset a station already resolved in the selected campaign. The Regency, Hollow Pennant and Nightglass remain individual adventures.

## Connections across scales

[City interfaces](city-interfaces.json) provide 34 optional routes between the shared city portfolios and these tracks. They preserve each local adventure’s cause and outcome. [Outcome interfaces](outcome-interfaces.json) identify 24 conditional effects on named assets, routes, people and institutions. Neither file is a live event queue. A link applies only when the same actual dependency, access, time and independent decision support it; credible news transmission remains separate. Source city pins must be refreshed and reviewed when those definitions change.

Arden’s war, siege industry and divine sovereignty are separate pressures; Namarra’s trafficking, disturbed underground ecology and proposed captivity are likewise distinct. The regional branches and frontier/sea journeys in the track definitions supplement the city portfolios. Their exact world placement, travel and ecological conditions remain preparation gates. This release does not claim complete national or wilderness coverage outside Orath.

## Evidence and remaining holds

- [Shared mechanics](mechanics.md) preserves attributed 2014-family references. [Divine design](divine.md) contains explicitly proposed unique gods, restraints and effects; these are not adopted rules. Current party, source blocks, finite resources and actual scene conditions need encounter review.
- [Setting scope](setting-scope.json) separates stable world references from mutable era/instance conditions. Current whereabouts, knowledge, alliances, custody and survival cannot be copied out of mixed historical sources.
- [Imported editorial review](source-editorial-review.md) preserves the earlier author’s assessment as provenance. Its scores and previous checks do not certify these reconciled packages. New integration tests check catalogue preservation, exact files, map geometry and conditional interface integrity; they do not certify narrative quality or readiness.
- Package-specific holds cover original actor identities and resources, site access, funding, proposed mechanics, dependency closure and independent instance adoption. No new live campaign, scheme resolution, game time or player action results from publication.

Run `python3 -m unittest automation.test_continental_packages -v` and the shared-package validator for structural verification. Real gameplay and downstream projection remain separate evidence-dependent checks.
