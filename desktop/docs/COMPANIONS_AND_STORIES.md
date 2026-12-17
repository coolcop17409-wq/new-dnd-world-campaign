# Companions and unfinished stories

The update runs in new and imported local campaigns. It includes [imported advancement](IMPORTED_LEVELS.md) and earlier simulation changes. No live campaign or personal save was used for playtesting.

## What changes during play

A companion can decide to investigate a concern, ask for help or keep a finding private. For example, a clerk tells Reed where a missing register might be. The player leaves alone for the ridge. Reed has enough time to check one shelf before the archive closes. A failed check uses effort. A locked archive can justify a delay. When they meet again, Reed may ask the player for help. A direct request pauses the turn for the player’s answer.

The clock advances through play. Time spent away from the computer, looking through panels or installing the update cannot move a plan forward. The DM establishes motives, access, evidence, stakes and deadlines. A quest does not acquire a deadline simply because a day has passed.

### Companion decisions

- New campaigns can recruit a willing, known local NPC through actual dialogue with the player’s explicit agreement. The NPC needs established statistics. A recruit keeps their original identity, motives and knowledge, can leave voluntarily and needs an agreement for each travel leg.
- Imported party members can act on local events they witnessed or verified information held by that individual. A profile describing the limits of someone’s knowledge cannot establish that they learned a particular fact. Membership changes through this feature apply only to locally recruited NPCs.
- Independent attempts use a finite effort budget and an optional private check fixed in advance. A missing, incapacitated or misplaced participant cannot make the attempt. A hold records the reason and the next review without consuming effort. Independent work never pays the player, accepts a request or completes their quest.
- Direct speech requires the right speaker and a listening player in the same place. A courier can bring a report after actual transit. Arriving at an NPC does not inform the player. Refusals and quiet scenes remain protected.

### Following a neglected storyline

The private review distinguishes a potential lead, a genuine missed opening, an introduction, disclosed terms, player decisions and later developments. Each recorded miss needs an eligible opening and an actual conversation. The review preserves the cause and next trigger. An elapsed interval alone cannot create a miss.

The DM sees up to six prioritized stories at a time. A blocked reminder can be deferred with a reason, a trigger and a future check. This frees space for another story. The delay expires on new evidence or a changed quest disposition. It never postpones an independent deadline. For imported quests without a dated local update, the displayed elapsed interval starts at import.

An offerer can set a withdrawal condition on an outstanding offer. If the underlying plan succeeds while those exact terms remain unanswered, the game blocks late acceptance. The journal still shows the last known offer until a credible disclosure changes it to withdrawn. A prior acceptance or refusal survives the deadline. The app does not infer a quest failure or create a reward.

## DM reference

All steps use the existing local turn and save transaction. Private preparation cannot commit a turn by itself.

| Record | How to use it |
| --- | --- |
| `dialogue` | Use `companion` with `join` or `leave` for a real membership decision. A local recruit’s travel agreement names the destination. |
| `undertaking` | Use `scope` of `companion` and a witnessed `triggerId` or an imported holder’s `knowledgeId`. Include the goal, constraint, means, participants, effort, steps and review interval. |
| `storyId` | Link an undertaking to an open quest. An independent nonparty lead uses local scope. Only the actual offerer can set `onCompletion` to `withdraw` for the current offer. |
| `opportunity` | For a separate unintroduced opening, check eligibility and record real introduction or missed contact. Put the specific reason in the operation basis and supply `nextTrigger`. |
| `review` | Resolve the earliest due attempt, hold or end. Use the actual cursor. Roll once when a committed check applies. |
| `defer_story` | Supply `questId`, `expectedStatus`, `reason`, `nextTrigger` and `nextCheck` in absolute campaign minutes. Read older records through the private world and living ledgers. |
| `dialogue` or `briefing` | Cite a companion’s latest review event as `developmentId` for direct speech. Set `askPlayer` to true when an answer is needed. Alternatively disclose an actual report from that event through an informed speaker. |

The imported archive and its original state remain read-only. Archived schemes retain their own resolvers. Locally initiated companion work cannot replace a source scheme or import another campaign’s adventure templates.

## Verification

The 16 new cases include private failure, an interrupted search, an actual split and reunion, two-way travel consent, imported holder evidence, missed contact, a blocked reminder queue, a withdrawn offer, courier delivery, and portable save and retry checks. The chat tests use an offline provider and disposable campaigns. Signed-in model behavior was not tested.

The full run passed 985 of 988 tests. Windows denied symbolic-link creation in three existing tests for content, reference images and the visual cache. Those cases remain unverified. Run the suite with Node 24 from the desktop project.

```powershell
node --test tests/adventure-delivery.test.mjs tests/adventure-effects.test.mjs tests/living-world.test.mjs tests/source-continuity.test.mjs
node --test --test-concurrency=4 tests/*.test.mjs
```

The unsigned Windows x64 build is in `release/companions/win-unpacked`. Keep the directory together. It retains the alpha.6 version label and uses the regular desktop profile when launched normally. The cumulative patch targets `493b78f4`.

The initial packaging attempt overlapped an edit to the bundled guide and failed verification. The replacement build passed TypeScript, the renderer build, installed speech checks and offline application checks, including seven panels, character creation, portable saves and restart. All 294 packaged files passed SHA-256 verification. The 163 project files matched the workspace, including 107 runtime modules. No player save or raw campaign directory was bundled. The SHA-256 of `resources/app.asar` is `99325b97ec4b279405029f739398747676feb21dde17a93abcc788d4a16a8425`.
