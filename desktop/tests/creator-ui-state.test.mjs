import test from "node:test";
import assert from "node:assert/strict";
import {
  visibleSpecies,
  filterOptions,
  pointBuyCost,
  issueStep,
  selectedIds,
} from "../src/renderer/creator-ui-state.ts";
test("creator picker excludes inherited, later and temporary flight flags and changeling leaves without excluding class spell access", () => {
  const options = [
    { id: "human-variant-phb", name: "Variant Human", eligible: true },
    { id: "gem-dragonborn-ftd", name: "Gem Dragonborn", flightGranted: true },
    { id: "fairy-wbtw", name: "Fairy", speeds: { fly: 30 } },
    { id: "winged-tiefling-scag", speed: { walk: 30, fly: 30 } },
    { id: "changeling-mpmm", name: "Changeling" },
    { id: "hidden-leaf", baseName: "Changeling" },
    { id: "drow-phb", name: "Drow", flightGranted: false },
    { id: "flagged", eligible: false },
  ];
  assert.deepEqual(
    visibleSpecies(options).map((x) => x.id),
    ["human-variant-phb", "drow-phb"],
  );
  assert.equal(options.length, 8);
});
test("source and text filters preserve stable distinct printed-source options", () => {
  const options = [
    { id: "elf-high-phb", name: "High Elf", source: "PHB" },
    { id: "elf-high-custom", name: "High Elf", source: "TCE" },
  ];
  assert.deepEqual(
    filterOptions(options, "elf", "PHB").map((x) => x.id),
    ["elf-high-phb"],
  );
  assert.equal(filterOptions(options, "", "").length, 2);
  assert.deepEqual(
    options.map((x) => x.source),
    ["PHB", "TCE"],
  );
});
test("point buy reflects 2014 nonlinear costs and cannot present out-of-range scores as affordable", () => {
  assert.equal(
    pointBuyCost({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 }),
    27,
  );
  assert.equal(
    pointBuyCost({ str: 13, dex: 13, con: 13, int: 12, wis: 12, cha: 12 }),
    27,
  );
  assert.ok(
    pointBuyCost({ str: 20, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }) > 27,
  );
});
test("required-choice links route to meaningful creation steps and never coerce raw objects to option identities", () => {
  assert.equal(issueStep("spells.wizard.spellbook"), 7);
  assert.equal(issueStep("equipment.0.quantity"), 8);
  assert.equal(issueStep("classes.0.subclassId"), 1);
  assert.equal(issueStep("asi.0"), 6);
  assert.deepEqual(selectedIds([{ id: "forged" }, "real", 2]), ["real"]);
  assert.deepEqual(selectedIds("one"), ["one"]);
});
