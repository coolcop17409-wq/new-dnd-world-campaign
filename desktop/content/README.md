# Orsaven: Glass Below the Water

This is a new independent local starter scenario, prepared under the desktop implementation assignment. It is not Valenthia's past, a fork of Valenthia's resources, or an activation of the repository's held adventure library. Creating it records only the player's chosen starting configuration. All NPC contacts, quest offers, commitments, dice and outcomes must occur during actual play.

The starter begins in Orsaven's canonical North Quay. A missing glassworker leads, if the player pursues it, through an abandoned kiln yard, an inhabited flooded maintenance gallery, a salvage bargain and a dangerous glass pressure mechanism. Six connected chapters support investigation, rescue, negotiation, combat, withdrawal and lasting consequences. The material is intended for approximately three to five sessions, not certified as having been played.

Two level-three standard-human characters are available: a Champion fighter and an Evocation wizard. Their scores follow the 2014 standard array plus standard-human increases; HP uses fixed post-first-level gains. Currency and equipment are explicit initialized choices, not invented previous purchases. No Valenthia-specific rules, history, powers, property, contacts, or dice delegation transfer. The selected rest rule is standard 2014, visibly stated during creation; weighted resting is not selected. The setting's no-healing-potions rule and food/water spell bans are preserved.

## Package files

| File | Role |
| --- | --- |
| `manifest.json` | Version, exact file sizes/digests, source baseline, explicit distribution hold |
| `rules.json` | Selected edition, bounded mechanics, source pins, SRD attribution |
| `starters.json` | Complete initialized character choices, owned item instances, spells and features |
| `atlas.json` | Public geographic identity and sanitized Orsaven descriptions; city polygons/pins; original tactical diagram data |
| `adventure.json` | Private reusable actors, motives, means, knowledge, chapter material, threats, clues, routes, quest definitions, funding and independent plans |
| `starting-scene.json` | Initial public location and hero position, with no NPC introductions |

`src/content.mjs` verifies the manifest, bounded JSON, hashes, unique identities, selected rules, actor/site/encounter dependencies, actual funding, and unintroduced/unstarted state. It rejects code, extra assets, path traversal, redirects, wrong editions, missing dependencies and altered bytes. `publicCatalog` explicitly returns public creation/reference data; private actors, schemes, chapters and unrevealed encounter diagrams are omitted.

## Substantive preparation review

- **Place:** North Quay's small craft and glass businesses come from the current Orsaven source. The city sits on its existing trade channel. The scenario never connects this channel to Miregate or asserts new continent-scale geography. New yard/interior identities are scoped to this starter and do not amend the official atlas.
- **People:** Eight named NPCs have separate motives, means, knowledge and limits. Nessa seeks a living apprentice, Tammel his wages and sister, Orlan an escape from debt. They can cooperate, bargain, refuse or withdraw for intelligible reasons.
- **Physical evidence:** Rope, tracks, a trapped worker, observable machinery and shutter symbols carry the investigation. No document chase is needed. Test DCs describe concrete triggers and consequences before a roll.
- **Choices:** The player may refuse, negotiate, recruit help, use another entrance, rescue people first, stop machinery, help a risky extraction or leave. No prepared chapter chooses player speech, spending, mercy or violence. The separate water-hatch approach begins at the accessible quay, where Tammel owns a serviceable skiff and line. It requires actual route disclosure, his independent guidance agreement, capacity and equipment checks, and a genuine declared Athletics check. Failure leaves the party at departure after ten minutes; no fabricated damage or automatic guardian fight follows.
- **Danger:** Each planned opposition encounter contains one explicitly statted creature, warnings and alternatives. Guardian visual flavor adds no secret resistance. Existing foes do not multiply to cancel clever success. Tactical maps are exact for the bounded scenario; canonical city scale remains unsurveyed.
- **Economy:** Nessa's 35 gp covers the proposed 10 gp location payment plus 15 gp rescue payment. Payment requires an actual accepted offer, achieved milestone, communication and custody. Orlan's 100 gp consists of finite wages/deposit, not a reward budget. Forecast item value never creates a sale.
- **Independence:** Nessa and Orlan have prospective fictional-time triggers. Their means are rechecked against actual state when due. Orlan’s damaged-hoist test uses his actual Strength modifier against a prepared DC only after shutdown, available workers and equipment are established. Nessa’s request for help is deterministic testimony, not a guaranteed Watch response. A due flag alone does not perform an action, roll, flood, injury or news delivery. Real elapsed wall time has no game effect.
- **Knowledge:** Public directory access is part of explicit initialization, not prior travel. New scene/NPC information must be disclosed during play. Private preparation is not returned by normal player panels.

## Provenance and limitations

The baseline repository commit is `3935fb4e31c8550e1b51ce298a759783cd250770`. Exact selected rule, world and geography file digests are recorded in `rules.json`. Orsaven district polygons and location coordinates retain the current canonical IDs and original geometry. Geographic directory entries outside Orsaven are names/containment only; the full world raster and other city plates are not packaged.

The source atlas contains accepted Valenthia history. This package uses an explicit public subset, strips historical paragraphs and replaces selected campaign-laden descriptions with geographic/service descriptions. It never imports a player's visits, possessions or contacts. There are 163 public directory entries in this version; this is not a claim that the complete illustrated atlas has been redistributed.

Scene/person/creature artwork is **not supplied**: creator-private Library assets are not automatically available to another player, and rights for public redistribution have not been verified. Tactical schematic data is not a substitute for the established scene-art policy. The app must report that visual shortfall honestly.

The scenario has been structurally validated and editorially reviewed, but has not had a real-account multi-session playtest. Mechanical automation supports only the runtime's declared operations. A spell card is not a claim its complete effects are automated; unsupported effects require a validated implementation rather than guessed state changes. Estate/market simulation, complete leveling and a world-wide adventure runtime remain outside this bounded starter.

## Updates

Update discovery resolves the official GitHub `main` commit first, then reads all package bytes at that immutable SHA. Downloads are GET-only and require verified digests. The package cache is independent of campaign state. A download never changes a campaign's version, history, relationships or resources; adoption is a separate explicit operation. Released content versions must be bumped for changed bytes. This initial `0.1.0` remains an unpublished development candidate.
