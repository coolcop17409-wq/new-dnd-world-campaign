# Shared adventure library — initial creation and independent campaigns

**Main edition: city-v1, regional-v1, companion-v1, continental-v1. DM preparation, not an active campaign.** Reusable designs establish prospective local truths and scenario options for a separately initialized compatible instance. They are not events, offers, rumors actually heard, accepted quests, current locations, deployed factions, or party membership. No previously played outcome is a starting condition.

| Library | Coverage | Status |
| --- | --- | --- |
| [City-v1](city-v1/README.md) | 34 city portfolios, 76 supporting fieldbooks; 61 source delivery routes cross-referenced | Curated drafts |
| [Regional-v1](regional-v1/README.md) | 28 Orath units, 84 case routes, plus Wychstone Hold | 71 draft choices, 2 linked options, 8 reserves, 0 source holds, 4 individual entries |
| [Companion-v1](companion-v1/README.md) | Mara, Fenar, Cirren, with independent family/scholarly openings | 3 curated drafts |
| [Continental-v1](continental-v1/README.md) | 12 continent/global level 5–15 definitions | Published selectable drafts; no instance adoption |
| [Generic patterns](../adventure-patterns.md) | 6 existing patterns | Retained unchanged |

[Selection index](index.json) · [Curation report and limitations](curation-report-v1.md) · [Current-instance owner navigation](../../prep/dm-only/adventures/README.md).

## Shared versus individual classification

[Kestrel](regional-v1/kestrel.md) is a shared intact starting scenario. The Ashen Regency, Hollow Pennant and Nightglass are individual campaign adventures, excluded from the shared selection index rather than awaiting generic conversion. [Individual campaign routing](../../campaigns/valenthia/preparation/individual-adventures.md). Preserve existing accepted outcomes and source paths; one shared station does not reset its completed counterpart in an existing campaign. [The common beneath the white stones](regional-v1/or-os-w.md#or-os-w-a--the-common-beneath-the-white-stones) and [The old waystation spur](regional-v1/or-cr-w.md#or-cr-w-b--the-old-waystation-spur) are also shared; no source-separation holds remain in the 84-case regional inventory.

## How to select and instantiate

1. Establish campaign ID, approved world seed/era, selected ruleset, starting geography and player character. Browse only compatible definitions; select a stable template ID and an explicit reason. The selection index contains 126 template-only rows (6 existing generic patterns and 120 shared draft definitions), not a live quest register.
2. Read the exact pinned definition and only the applicable local packets. Reconcile geography and era with approved world facts; named actors, budgets, special magic and fixed initial rosters remain proposals until explicitly validated and locked for this instance. Check actual motives, knowledge, opposition, independent entry, funding, mechanics, party and meaningful exit under QDF-1 and G1/G2/G3 at the appropriate scope. Do not transfer historical review passes or another campaign's homebrew/party baseline. No artificial actor knowledge, compulsory quest acceptance or automatic ownership.
3. Record actual initial adoption, choices, discoveries, NPC actions, ongoing clocks, inventory/custody, relationships, offers and outcomes only in the selected instance's owners. Templates remain immutable definitions; new editorial revisions use versioned content and fresh source pins. A selected scenario may change only through accepted instance actions and independent actors; no reset or duplicate activation.
4. Preserve original legacy owners and all accepted history. Existing Valenthia play continues at its confirmed pause; this library is not a replacement source of truth, current-status overlay, scheduler or automatic activation. The main initializer recognizes selected template IDs but cannot itself certify readiness; the content expansion has not been exercised in a new live campaign.

## Authoring convention

New work begins as a reusable initial design wherever possible. Maintain explicit immutable source provenance and distinct instance-owned execution, not a shared evolving history. Keep optional city scenes in their portfolio fieldbooks, regional choices in their own scoped units, personal stories as independent actor arcs, and continent-wide work in separately versioned packages. Do not infer causal connection from proximity or shared names. When a draft becomes ready, perform independent review and publish a deliberately adopted revision; prior scores belong to the reviewed version. The shared-only continental publication preserved all 114 prior IDs and added 12 new IDs. Do not merge the stale mixed PR #80 catalogue over current main. Kestrel remains one regional template and is referenced from OR-C02.

## Required development and adoption gate

Classify before writing: reusable initial design or individual campaign development. Maintain a stable template ID, version and root blob, plus a dependency manifest that identifies each necessary shared definition, support packet, setting/atlas reference, actor/faction definition and rules dependency with exact source pins. Mark legacy links as **provenance** only when they are not required to run the scenario; otherwise resolve to reusable owners or explicitly hold adoption. Review recursive dependencies; a link count or valid hash is not a semantic review. Run `python3 automation/shared_adventure_packages.py` to check catalogue and inventory pins, draft package pins and inventory of legacy references. The Gorvath manifest is a scoped draft example, not a certified dependency closure.

Before initialization, stage a separate instance preparation record: selected world baseline/era, geography IDs, protagonist/party, rules and experience, selected template IDs and exact pins, compatible starting NPC/faction definitions and initial conditions, independent hooks, prerequisites, known information and review dispositions. Validate every operational dependency and explicit approval before accepting an adoption; hold unresolved dependencies. Preserve initial conditions distinct from actual time, offers, acceptance, discoveries, resources and outcomes. Use the executable preparation stage `python3 -m automation.campaign_preparation <explicit-seed.json>` and the staged export procedure in [instance contract](../../campaigns/INSTANCE_CONTRACT.md). The preparation record pins selected roots and known support, reports unresolved dependencies and adoption holds, and is verified again before staged export. Semantic package completeness, actor/scheme population and production portability remain separate gates. No change to Valenthia results from staging a reusable template.
