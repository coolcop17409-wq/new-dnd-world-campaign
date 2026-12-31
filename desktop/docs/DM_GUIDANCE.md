# DM guidance in Alpha.40

The selected local campaign owns play. GitHub hosts code, shared canon, rules and the historical archive. A reference update changes what the DM can consult in future turns. It grants no discovery, reputation, level, permission or time advance.

## Choosing an edition

New desktop campaigns start with shared release 4. To update an existing campaign, open **Settings and backups → Shared world references → Review included release 4**. Check the campaign name and revision, then choose **Use this release**. **Review previous release** offers the prior selection. Finish or recover any interrupted reply before switching. The app checks earlier citations for conflicts.

**Campaign rules → Let the DM roll my dice** controls only dice. Review and apply the change to grant or revoke permission. The player still decides what to do, say, spend and risk.

## Playing the world

Use [the memory directory](../../world/memory/index.md) and [the DM guide](../../world/memory/README.md) for a relevant custom, conversation or discovery. Keep a historical event distinct from what a speaker remembers, what a family teaches and what the listener believes. A long life makes firsthand knowledge possible. It still requires a witness. Respect evidence gained through investigation and magic.

For example, an elder in Ossent lights two candles during the Long Vigil. She lost brothers on opposite sides. Let her decide what she wants to say. Give the player room to ask, offer company or move on. That encounter is one possible use of the source. It enters history only through actual play.

Give an adversary a goal, resources and an independent next move. Offer concrete opportunities when timing and access fit. Let a completed adventure end. Trace news through witnesses, carriers and actual travel time. Keep negotiations within the payer’s means. Describe useful goods, effects and prices before asking about purchases. Competent stewards handle delegated tasks within their authority. A plan, dispatch and completed delivery are separate events.

## Rulings and verification

The installed adapter selects reviewed passages by exact source identity and topic. The [release regression](../tests/reference-publication.test.mjs) exercises both editions, every indexed memory, adoption and rollback. The [compiler](../scripts/compile-instructions.mjs) binds the revised line ranges. A new unreviewed guidance owner blocks adoption until its excerpts are checked. Keep the original seed available for earlier saves and retries.

V’s imported campaign uses fixed class HP, the existing death-save ruling for downed opponents and companion advancement one level behind V. On an authorized level, Cirren continues as a Knowledge cleric and Fenar as a Beast barbarian. They favor Constitution at their next ability improvements. The app preserves damage and spent pools. Existing level gaps close at the next approved level. Features marked for reference still require DM adjudication. These choices and Cirren’s healing reserve stay with the imported party.

Deferred imported quests can be brought back to a current offer at the player’s request. Accepting the offer requires a separate decision. Refused and closed quests retain their recorded disposition. Propose genuine Help before a roll and flag legal Sneak Attack opportunities, including on another creature’s turn. Never select an optional player action or reaction.

Run `npm test`, `npm run typecheck` and `npm run build` in `desktop`. Use temporary profiles for desktop checks. The tests verify mechanics and source access. A human playtest is still needed to evaluate the quality of the DM’s storytelling.
