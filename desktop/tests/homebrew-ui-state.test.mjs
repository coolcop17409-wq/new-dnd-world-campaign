import test from "node:test";
import assert from "node:assert/strict";
import { selectionFrom, changeSelection, sameSelection, restOptions, restActors, restPlanOptions } from "../src/renderer/homebrew-ui-state.ts";
import { normalizeHomebrew } from "../src/homebrew-rules.mjs";

test("creation defaults remain 2014 and the homebrew preset can be customized without hidden keys", () => {
  assert.equal(selectionFrom().preset, "standard-2014");
  assert.equal(selectionFrom().martialPoints, undefined);
  const selected = selectionFrom({ preset: "campaign-homebrew", secret: "private" });
  assert.equal(selected.speciesLongToShortRest, true);
  assert.equal(selected.secret, undefined);
  const changed = changeSelection(selected, "revival", false);
  assert.equal(changed.preset, "custom");
  assert.equal(changed.revival, false);
  assert.equal(selected.revival, true);
  assert.equal(sameSelection(selected, changed), false);
  assert.equal(sameSelection({}, { preset: "standard-2014" }), true);
});
test("legacy presets and explicit rest overrides agree between renderer and runtime", () => {
  const values = [undefined, false, true];
  for (const preset of [undefined, "standard-2014", "campaign-homebrew", "custom"])
    for (const weightedRests of values) for (const dawnToLongRest of values)
      for (const speciesLongToShortRest of values) for (const restRecovery of values) {
        const legacy = Object.fromEntries(Object.entries({ preset, weightedRests, dawnToLongRest, speciesLongToShortRest, restRecovery }).filter(([, value]) => value !== undefined));
        assert.deepEqual(selectionFrom(legacy), normalizeHomebrew(legacy), JSON.stringify(legacy));
      }
});
test("rest allocations include only individually selected visible actors and never retain deselected spending", () => {
  assert.deepEqual(restActors({ character: { id: "v" }, party: [{ id: "n" }, { id: "secret", visible: false }, { id: "v" }] }).map((actor) => actor.id), ["v", "n"]);
  const allocations = { v: { hitDice: 2 }, n: { hitDice: 3 }, secret: { hitDice: 9 } };
  const options = restOptions(["v", "v"], allocations, "wilderness", true);
  assert.deepEqual(options, { actorIds: ["v"], context: "wilderness", motionless: true, hitDiceByActor: { v: { hitDice: 2 } } });
  assert.equal(allocations.n.hitDice, 3);
});

test("a weighted overnight crossing the long-rest threshold sends recovery choices and never stale Hit Dice spending", () => {
  const actors = [{ id: "v", homebrew: { rest: { units: 4 } } }];
  const allocations = { v: { hitDice: 2, hitDiceByClass: { fighter: 1 }, recoverHitDiceByClass: { fighter: 2 } } };
  assert.deepEqual(restPlanOptions(actors, ["v"], allocations, "secure", true, true).hitDiceByActor.v, { recoverHitDiceByClass: { fighter: 2 } });
  assert.deepEqual(restPlanOptions(actors, ["v"], allocations, "wilderness", true, true).hitDiceByActor.v, { hitDiceByClass: { fighter: 1 } });
  assert.deepEqual(restPlanOptions(actors, ["v"], allocations, "secure", true, false).hitDiceByActor.v, { hitDiceByClass: { fighter: 1 } });
});

test("one rest and recovery switch always changes the entire rest/recharge group", () => {
  const grouped = selectionFrom({ preset: "campaign-homebrew" });
  const disabled = changeSelection(grouped, "restRecovery", false);
  assert.equal(disabled.restRecovery, false);
  assert.equal(disabled.weightedRests, false);
  assert.equal(disabled.dawnToLongRest, false);
  assert.equal(disabled.speciesLongToShortRest, false);
  assert.equal(disabled.martialPoints, undefined);
  assert.equal(disabled.revival, true);
  const enabled = changeSelection(disabled, "restRecovery", true);
  assert.equal(enabled.weightedRests, true);
  assert.equal(enabled.dawnToLongRest, true);
  assert.equal(enabled.speciesLongToShortRest, true);
});
