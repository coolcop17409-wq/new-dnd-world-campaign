# Travel, supplies and interruptions

This Windows playtest includes the [companion and story work](COMPANIONS_AND_STORIES.md) and the earlier simulation updates. It runs against local campaigns. The tests use disposable saves and synthetic imported campaigns. They do not play a turn for V.

## Try it in chat

Choose an established destination and a route the party can actually take. For example, “Walk the east road with Mara at a normal pace. Check what we have to eat before leaving.” Specify any mounts and who is going. A companion left behind stays at the departure site.

If someone stops you on the road, decide how to respond. You can observe, avoid the encounter, talk or attempt something else the situation permits. After resolving it, “Continue along the same road” uses the outstanding minutes. A completed turn can be closed and reopened during an interruption. The location header shows the time left.

For a multi-day trip, choose a campsite, account for evening activity, then tell the DM how the party spends the night. An overnight wait and a completed rest have different effects. Food or feed shortages need a real resupply.

## What is recorded

- Chat travel, verified route actions, local approaches and the imported Silareth bypass keep the route, travelers, times and remaining distance in travel minutes. The special water crossing keeps its own outcome rules and records successful passage once.
- A scheduled review can stop movement before arrival. The party remains together at the stop. Each new stopping point has its own location. Bystanders and tactical map positions stay where they were established. The remaining route is checked again before continuation. A due review takes priority over a simultaneous random check.
- An overland day records the region, terrain, mode, pace, exposure, risk, known conditions, supply debits and encounter results. A later change in conditions must be grounded before the next day starts. No weather generator or unverified mileage is assumed.
- The default daily travel allowance is eight hours. A shorter allowance can be established at departure. The day check is at the midpoint of the planned travel minutes for that day. Local walks and the fixed Silareth bypass do not start another overland day.
- Each traveler who requires food consumes one ration day. A riding or draft animal consumes one feed day. The app uses accessible player stock and confirmed shared supplies. Personal bags of other travelers are excluded. A Reborn traveler is exempt from food. Imported inventory displays and the shared counters represent the same stores.
- For an imported day with a recorded encounter and a pending debit, the next overland step settles the outstanding supplies, honors the existing streak and trip count, and skips a second occurrence. The original imported checkpoint stays intact.

## Random encounters

New campaigns use the travel table checked against the repository module. Imported campaigns use the selected module. If it is absent, the app skips random checks. The DM establishes risk and plausible regional situations before play. Fixed encounters and independent plots continue even during a quiet day.

The engine draws an eligible daytime percentile and, after a miss, checks an exposed camp if the party sleeps there. A final roadside night can be part of the declared itinerary. Recorded secure shelter skips the night check. Two successive encounter days protect the next travel day. The standard planned cap is 70 percent of travel days rounded down, with a one-day exception. Open trips allow seven encounter days in a rolling ten.

A hit draws a category. Severity is separate and requires an actual hostile situation. A hit alone never starts combat, forces an action or grants a result. The dice appear in the chat roll record. Retrying an unchanged request reuses its saved dice. A changed request cannot replace the same draw.

## Scope and checks

A declared trip uses confirmed time and ordinary foot, mounted or cart travel. Resolving exact regional opponents, dispositions, weather, obstacle outcomes and any exceptional travel or rest still needs the DM. The app does not run a regional creature catalogue automatically. It does not infer a return route, substitute another traveler or advance the campaign while the computer is idle.

The desktop currently expects one overland itinerary per travel day. Keep a day's route together. For an unlinked walk over 30 minutes the DM must supply a journey plan. A route closure or a missing traveler blocks continuation until the underlying issue is resolved. The overnight step allows the next day after eight hours of accounted time. Recovery is checked separately.

The [journey tests](../tests/journey.test.mjs) cover selected rules, interrupted movement, saved decisions, supply shortfalls, changing risk, both kinds of camp, actual rest, trip limits, independent reviews and retries. The [source scene tests](../tests/source-scene-tools.test.mjs) include a delayed Silareth bypass. In that case a review at minute 30 leaves 60 minutes outstanding on a 90-minute route. Closing the route blocks further movement. Only the final arrival records the traversal.

## Windows verification

All 1,010 tests passed, including 22 new cases for journeys and the imported bypass. TypeScript, the renderer build and offline packaged checks passed. The packaged app opened all seven panels, created preset and custom characters, exported and restored saves, and reopened them after a restart. The journey tests use the real local store with controlled dice and simulated DM authorization. No signed-in model session was used.

The unsigned x64 build is in `release/journeys/win-unpacked`. Keep the executable beside the supplied files. The archive contains 296 verified files, including all 109 runtime modules, and no personal saves or raw campaign directories.

The SHA-256 digest for `resources/app.asar` is `1F6EA21CB355BB95D66F2284806F1F9DA0F3E4BC174439E0423E14D028276AEB`.
