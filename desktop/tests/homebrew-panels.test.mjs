import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { HOME_BREW_DEFINITIONS, normalizeHomebrew } from "../src/homebrew-rules.mjs";
const compiled = await build({ entryPoints: [fileURLToPath(new URL("../src/renderer/HomebrewControls.tsx", import.meta.url))], bundle: true, platform: "node", format: "esm", write: false, jsx: "automatic" });
const { SourceImportReview, HomebrewRulesSelector, HomebrewRestChoices } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`);

test("source import review renders pinned coverage and disclosed party fields without arbitrary preparation", () => {
  const html = renderToStaticMarkup(React.createElement(SourceImportReview, { preview: {
    campaignName: "Valenthia", repository: "owner/repository", sourceCommit: "a".repeat(40), sourceRevision: 42,
    checkpoint: "checkpoint-42", pauseText: "V’s decision remains pending.",
    party: [{ id: "v", name: "V", hp: { current: 21, max: 34 }, resources: [{ name: "Martial Points", current: 3, max: 6 }], privatePlans: "SECRET_PARTY_PLAN" }],
    coverage: [{ domain: "Inventory", status: "preserved", detail: "Owning records and references retained." }],
    private: { scene: "SECRET_FUTURE_ENCOUNTER" }, scene: { pending: "SECRET_PENDING_TEXT" }, canImport: true, canPlay: false,
  }, busy: false, onConfirm() {}, onCancel() {} }));
  assert.match(html, /checkpoint-42/);
  assert.match(html, /Martial Points: 3\/6/);
  assert.match(html, /Owning records and references retained/);
  assert.match(html, /Play remains held/);
  assert.doesNotMatch(html, /SECRET_/);
});
test("homebrew controls use canonical labels and mechanics, with distinct explicit enrollment", () => {
  const html = renderToStaticMarkup(React.createElement(HomebrewRulesSelector, { definitions: HOME_BREW_DEFINITIONS, value: normalizeHomebrew({ preset: "campaign-homebrew" }), onChange() {}, enrollment: false, onEnrollment() {} }));
  for (const definition of HOME_BREW_DEFINITIONS) assert.ok(html.includes(definition.label.replaceAll("&", "&amp;")));
  assert.match(html, /Enroll this character in Martial Points/);
  assert.equal((html.match(/checked=""/g) || []).length, 4, "Master and three homebrew options selected; enrollment stays unchecked");
});
test("overnight controls retain motionless choice and explicit multiclass recovery at the threshold", () => {
  const html = renderToStaticMarkup(React.createElement(HomebrewRestChoices, {
    actors: [{ id: "v", name: "V", level: 4, hp: { current: 20, max: 30 }, homebrew: { rest: { units: 4 } }, hitDice: { pools: [{ classId: "fighter", current: 0, max: 2, sides: 10 }, { classId: "rogue", current: 0, max: 2, sides: 8 }] } }],
    actorIds: ["v"], allocations: {}, context: "secure", motionless: false, overnight: true,
    onActorIds() {}, onAllocations() {}, onContext() {}, onMotionless() {},
  }));
  assert.match(html, /Rest motionless where required/);
  assert.match(html, /choose 2 spent Hit Dice to recover/);
  assert.match(html, /Recover fighter d10/);
  assert.doesNotMatch(html, /Hit Dice to spend/);
});
