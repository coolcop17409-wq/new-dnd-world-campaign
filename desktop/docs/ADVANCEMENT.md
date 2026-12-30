# DM guidance for levels 1–15

The DM tracks advancement without a player request. On every changed turn, check what the player actually accomplished. Review the result after combat, exploration, negotiation, relationship changes and quest endings. At a safe pause, check for a waiting award. Sessions, messages and elapsed time have no value in the calculation.

## Score a distinct accomplishment once

Identify the objective, what changed and the decision or challenge the player faced. Rate the significance of the result and the substance of the challenge separately. Judge the original situation relative to this party, before seeing how quickly they solved it.

| Rating | Meaning | Substance |
| --- | --- | --- |
| 0 | No discernible change | Automatic or passive |
| 1 | Small immediate benefit | Routine interaction |
| 2 | Useful information or limited change | Straightforward challenge |
| 3 | Material progress on an objective or relationship | Several decisions requiring judgment |
| 4 | Significant discovery or lasting consequence | Complex problem requiring adaptation |
| 5 | Defining personal or extraordinary wider consequence | Exceptional challenges that interact |

Award **meaning × substance** advancement points (AP) when meaning is at least 3 and substance is at least 2. Otherwise award zero. A single conversation may settle a dangerous dispute. A long fight against helpless enemies may accomplish very little. Give a clever bypass the same consideration as a frontal assault.

Count a rescue achieved during a failed expedition if it stands on its own. Count a political settlement, companion breakthrough or difficult business achievement on the same terms. Exclude merely accepting work, hearing an unconfirmed rumor, repeating an action, collecting pay, running an estate, resting, passive income, private preparation and out-of-character discussion. An objective, the fight that secured it, the quest update and the payment may all describe one achievement.

## Check both requirements

| Current → next | AP cost | Required accomplishment at this level |
| --- | ---: | --- |
| 1 → 2 | 6 | First opening breakthrough or an independent equivalent worth at least 6 AP |
| 2 → 3 | 12 | Opening conclusion or an independent equivalent worth at least 12 AP |
| 3 → 4 | 90 | One result worth at least 12 AP |
| 4 → 5 | 115 | One result worth at least 12 AP |
| 5 → 6 | 140 | One result worth at least 16 AP |
| 6 → 7 | 165 | One result worth at least 16 AP |
| 7 → 8 | 190 | One result worth at least 16 AP |
| 8 → 9 | 215 | Two distinct results worth at least 16 AP each |
| 9 → 10 | 240 | Two distinct results worth at least 16 AP each |
| 10 → 11 | 265 | Finish a major adventure that settles a strategic objective in a continental conflict |
| 11 → 12 | 290 | Finish a different major adventure that decisively shifts the balance of a continental conflict |
| 12 → 13 | 315 | Bring a major continental storyline to a lasting conclusion |
| 13 → 14 | 340 | Finish a major global adventure with consequences across continents |
| 14 → 15 | 365 | Bring a major global storyline to a lasting conclusion |

Each verified introductory chapter supplies its stated cost. Honor an alternate path and preserve separate goals solved in one clever action. The player can turn down the opening. Never force a particular quest, fight, journey, rest or return to an employer.

Either requirement may come first. Carry surplus AP forward after deducting the cost once. Start fresh on the next level's required accomplishments. From level 10, cap the balance at the current cost while the required ending is outstanding. Keep later achievements on record. The qualifying ending itself still earns its normal points and can carry a surplus. Level 15 ends this schedule.

## Judge the scope of a completed story

Grade **played outcomes**. Allow up to 20 points each for narrative depth, stakes and challenge, 15 each for player agency and lasting consequences, and 10 for resolution. A qualifying ending requires at least 80 out of 100, material player involvement across a multi-stage challenge, an actual resolution and a durable consequence at the required scale. An adventure settles its own strategic objective. A storyline settles the larger conflict. Different adventures in a single war may qualify separately. Never divide a single resolution into several awards.

Rescuing a besieged village might earn 4 × 4 = 16 AP. It cannot by itself open level 11. Breaking the siege that prevents several nations from coordinating their defense could qualify if the player's campaign actually secures that alliance and changes the course of the war. The difference is what happened in play. No border crossing is required. A famous opponent, an important title, a prepared adventure rating or a connection to a larger threat establishes no such result by itself.

## Record and initiate

1. On starting or reopening a save, use the actual sheet, existing credits and pending awards. Begin a new ledger at zero on the current level if none exists. Never replay old history or convert a hypothetical comparison into a grant.
2. In `finish_turn` or `record_scene`, submit the private `milestone` review. Use `null` for routine play, the opening chapter reference for a verified introductory goal, or an array of accomplishments. Use a stable objective ID and adventure ID. Cite the public operation that established the outcome this turn. Explain both scores. For a major ending, identify the earlier objective or previously active quest, give all six scores and explain what changed. Acceptance alone is insufficient. Record distinct accomplishments separately.
3. The local save retains the day, level, request, operation, revision, outcome and credit together. Check existing credit before scoring a later recap, reward or closure. All scoring in this guide is private, even when the player asks directly or quotes a number. Answer through what the hero achieved, how it changed the world and what kind of challenge remains. Never give players a score, abbreviation, formula, threshold, percentage or adventure quota. Leave the scene paused and unrevealed plans private.
4. When both requirements are met, retain the award immediately. Let the scene finish. Initiate the level-up once at the first safe pause, including after a delayed combat or journey. Ask only for the player's remaining class, feature, spell and HP decisions. Leave the award available if the player continues adventuring.
5. Apply only the player's final selections with the existing level-up procedure. Preserve the in-world decision, clock, damage, spent resources and all campaign-specific rules. Never grant a free rest or choose a class, spell, feature or die result on the player's behalf.
