# Imported characters and news after a quest

This local Windows playtest includes the earlier [estate, crew and taxation work](ESTATES_AND_LEVELS.md). It uses the same 2014 character catalogue for creation and advancement. The tests use disposable saves. No level, payment or world event was applied to a live campaign.

## Using an earned milestone

Open the local imported campaign and ask the DM to preview the next class level. Give the new choices in chat. A preview leaves the award available. The app checks the saved class levels and ability scores again when applying the gain. An eligible new class starts at level one. Each existing class and the new class must meet its entry requirements before the gain.

| Example using V at total level 8 | Expected result |
| --- | --- |
| Preview Rogue 6 | Deception and Stealth show previously selected expertise. Insight and Perception show proficiency. Two new picks remain. |
| Choose those two new skills with fixed HP | Rogue 6 and Fighter 3. On the undamaged test sheet, 54 HP becomes 60 and the proficiency bonus rises to +4. |
| Preview Fighter 4 instead at level 8 | Choose the new ability improvement or eligible feat. Earlier choices stay in place. |
| Check Wizard | Intelligence 10 falls short of 13. No award is consumed. |
| Check Bard | Charisma 16 qualifies. Choose an eligible skill, instrument, two cantrips and four spells. |

The active sheet keeps its inventory, money, ongoing effects, damage, expended dice and rest progress. New Hit Dice go to the correct class pool. A character at zero HP stays down. The app retains the character’s actual saving throws and existing bonuses. It can adjust the imported defense total for an explicitly equipped light armor record. An inventory listing alone does not establish what is equipped.

The original archive remains read-only. The local save stores the new choices with the actor, archive and catalogue identities. Earlier class totals are used for calculations. Only later choices establish the order of local advancements. Archived text cannot trigger an automatic level gain.

This requires a verified player sheet with the relevant class and subclass information, all six scores and saves, skill training, proficiency bonus, HP and reconciled Hit Dice. Existing tool and language indicators depend on recorded training. Historical equipment ownership alone cannot supply training. Missing earlier spell selections or ambiguous subclass history can prevent advancement. A basic preset lacking a build remains unsupported. Companion advancement is outside this update.

## Information and adventures

Newly recorded quest completions and failures each leave a private reminder in the local save. This applies to both imported campaigns and new campaigns. There is no retroactive queue based on historical prose. An ending can stand on its own. The quest’s own consequences and fresh news from another storyline are tracked separately.

* Use `defer_news` for an actual obstruction, with the closed quest ID, reason and next trigger. Combat, protected scenes and the closing reply do not clear a reminder.
* Record a witnessed event with `news`. For a report about an established different quest, include its `arcQuestId`. Without that link the report is ordinary news. The DM judges the narrative connection.
* Use `dispatch` and its due `review` for a courier. An informed speaker or a recipient who has actually received the report must be present, known and able to speak to the listening player for `briefing`.
* Credit at most one pending ending in a reply. A second telling of the same source event earns no additional credit, even after restarting. No quest acceptance, reward or passage of time follows from the reminder.

Imported campaigns can use the local courier route and disclosure tools alongside their existing source records. Imported plans, enterprises and other independent work retain their own resolvers. The [companion update](COMPANIONS_AND_STORIES.md) adds personal plans and checks for neglected storylines. This build does not add new magical or pigeon delivery rules.

## Verification

Run from the desktop project with Node 24 and the repository fixtures available.

```powershell
node --test tests/source-level.test.mjs tests/level-compiler.test.mjs tests/level-chat.test.mjs tests/adventure-delivery.test.mjs tests/adventure-effects.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```

The imported V fixture combines read-only character records and live counters with a disposable campaign. The chat checks use an offline test provider. They exercise the same local preview, authorization, save and reload paths. Signed-in model play and a live campaign migration were not tested.

The final regression run passed 969 of 972 tests with no skips. Windows denied symbolic-link creation with `EPERM` in three existing content, reference-image and visual-repository checks. These checks remain unverified. All advancement and delivery cases passed.

TypeScript, the renderer build and the packaged offline checks passed. The application opened its panels, marked granted and selected training, created characters and restored a portable save across a restart. All 106 runtime modules and the compiled renderer matched the workspace. The archive contained no raw campaign directories or player saves.

The unsigned Windows x64 playtest is in `release/imported/win-unpacked` and keeps the alpha.6 label. Keep the directory together. A normal launch uses the desktop profile, so use a disposable campaign for experiments. The SHA-256 of `resources/app.asar` is `9014f42aa42fdd3981d70ab93ed291357477c0479d3e3de4696de3ad46cceeda`. The cumulative patch targets commit `493b78f4`.
