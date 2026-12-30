# First steps in Solo DnD World

For a new campaign, read [the three current beginnings](STARTING_ADVENTURES.md). The [DM review](STARTING_ADVENTURES_DM.md) covers the revised scenes, alternate routes, rewards and possible endings. See [Opening edition 3](OPENING_EDITION_3.md) for the original version of the current interview and reader.

## Earlier openings

The material below covers older campaigns in Sarazir, Orsaven and Thalanor. Keep those saved openings and their approved choices when reopening a game.

The player should be able to tell a friend what happened to the world, why this particular character is here and what they want to do next. Use the first decision to test whether the introduction worked.

## What the player encounters

A child goes to fetch salt water and comes back with a pine cone. A story told about the Convergence can change with the teller. The twelve centuries since the joining of the worlds, the mortal revolt against Bane, the surviving communities of faith and the Dominion’s settlements come from the political reference. The folktale and the three local crises are original starting situations for new desktop campaigns.

The player can browse all three regions, say where home is and choose what they would risk their life to do. A direct selection takes precedence over the proposed start. A motive guides the suggestion before home, and home before a closely related 2014 background. With none of those signals, the map initially shows Orath. The app uses neither ancestry nor class to assign loyalties. Personal history goes to the DM as character context. It never counts as evidence of play.

The same motive does different work in different cities. Someone seeking betrayal can hear a boy predict a singer’s cough in Orsaven, hear an accusation from a boat in Sarazir or notice a second length of green wool tighten across a gap in Thalanor. The first decision belongs to the player.

## Design references

The four distinct adventures in the [reference collection](https://github.com/5etools-mirror-3/5etools-src/tree/main/data/adventure) informed the structure. The desktop openings use original characters, language, local magic and situations.

| Reference | What to test here |
| --- | --- |
| [Lost Mine of Phandelver](https://www.dndbeyond.com/sources/dnd/lmop) | Can a player follow the physical trail from a small incident into a place worth exploring? Let them miss the coach and see whether they can still make progress. |
| [Waterdeep: Dragon Heist](https://www.dndbeyond.com/sources/dnd/wdh) | Do different people want different things from the same incident? See whether helping a family builds a relationship that can survive the immediate danger. |
| [Tide of Retribution](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/adventure/adventure-tor.json) | Does the disaster change what is possible? Follow the passengers instead of catching the falling rope. The people on the boat and in the market must act on their own. |
| [Frozen Sick](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/adventure/adventure-fs.json) | Does a visible sign lead to a cause the character can reach? Compare water marks in the kitchen with the mill outflow. Test an approach that stays above ground. |

## GM notes for new local saves

| Opening | Why here | First milestone | Second milestone |
| --- | --- | --- | --- |
| The Last Boat Out | The invasion displaced growers. A broker exploits the evacuation traffic into Zafira. | Address the immediate danger and reach the earlier boat or arrange a real extraction. | Resolve the pursuit and the raised water. People, seed stock and evidence can have different fates. |
| The Second Voice | Veyr’s occupation of Dunwall drives singers into exile. A tutor uses their trust to find the people sheltering them. | Break the deception and establish a way to the earlier passengers. | Resolve the captives’ fate and the danger to host households. A public performance has a cost. |
| Where the Orchard Fell | A broker blocked a local drain to flush out escapees. The ground gave way. | Resolve the danger at the lip and establish a real route to the millers. | Settle both the flood and the pursuit. The residents decide where they go and who may learn their route. |

Use [the political reference](../../world/politics/start-here.md), especially [regional security](../../world/politics/veyr-regional-security.md), [the Dominion](../../world/politics/iron-dominion.md), [human states](../../world/politics/human-states.md), [the Underdark](../../world/politics/elves-underdark.md), [the timeline](../../world/politics/history.md) and [geography](../../world/politics/geography-seats.md). The wars are independent. Veyr has occupied Dunwall. Sarazir is away from the fighting. The Elderweald refuge has no established direct passage to distant Vhalzareth.

## Readiness for playtesting

- **G1 · Narrative integrity · PASS for the three written premises.** The causes, people, limits of their knowledge, separate local payoffs and conditional contacts are set out in [the second edition](../src/first-adventures-v2.mjs). The parent city adventures retain independent causes.
- **G2 · Playability · PASS for offering each opening.** Each first scene gives an immediate decision, a route after a missed opportunity and a way to decline. Every act depends on accepted play. Test retreat, early rescue and refusal in actual sessions before judging pacing.
- **G3 · Encounter resolution · CONDITIONAL.** The chapters give starting hazards, visible warnings, routes, likely opposition and alternatives. Resolve the exact party, site, light, distances, initiative, profiles, current HP and exits before the relevant encounter. Check critical damage and poison risk for a lone level 1 adventurer. Preserve earned shortcuts and lock threats before dice. The two groups of scripted milestones verify the save and advancement machinery. They cannot establish live balance.

## Reproducing the checks

In the desktop folder, build with Node 24 using `node scripts/build.mjs`. Run `node --test tests/first-adventures.test.mjs tests/world-introduction.test.mjs`. The offline reader is built by `node scripts/preview-introduction.mjs`. On an interactive Windows desktop, run `node scripts/first-adventures-ui-smoke.mjs` with a disposable profile. Have a player go through the prologue once without coaching, then ask what they thought was urgent and what they thought they were free to ignore.

The first edition is frozen for existing campaigns. The selected edition and answers travel in the opening record. Future content revisions should receive another edition so a saved story can reopen on the same terms.
