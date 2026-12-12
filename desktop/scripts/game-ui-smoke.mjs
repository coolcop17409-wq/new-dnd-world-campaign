import { _electron as electron } from "playwright";
import { assertReferencePanelReadOnly } from "./reference-panel-assertions.mjs";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = await mkdtemp(path.join(os.tmpdir(), "sdnd-game-ui-fixture-"));
await writeFile(
  path.join(data, "preferences.json"),
  JSON.stringify({
    model: "test-fixture",
    saveFolder: path.join(data, "campaigns"),
  }),
);
const start = () =>
  electron.launch({
    chromiumSandbox: true,
    args: [
      path.join(root, "scripts/electron-ui-harness.mjs"),
      ...(process.platform === "linux" ? ["--disable-gpu"] : []),
      ...(process.env.SDND_CLOUD_TCP_ONLY === "1"
        ? ["--ozone-platform=headless"]
        : []),
    ],
    env: {
      ...process.env,
      SDND_TEST_USER_DATA: data,
      SDND_TEST_PROVIDER: "second-wind",
    },
    timeout: 30000,
  });
const assertSandbox = async (application) =>
  assert.equal(
    await application.evaluate(({ app }) =>
      app.commandLine.hasSwitch("no-sandbox"),
    ),
    false,
    "Chromium sandbox must not be disabled in the UI fixture",
  );
let app = await start();
try {
  await assertSandbox(app);
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1400, height: 900 });
  await page
    .getByRole("button", { name: "Begin a campaign", exact: true })
    .click();
  await page.getByRole("button", { name: "Use a preset", exact: true }).click();
  await page
    .locator(".creation-preset")
    .getByLabel("Campaign name", { exact: true })
    .fill("TEST FIXTURE — saved action");
  await page
    .locator(".creation-preset")
    .getByLabel("Character name", { exact: true })
    .fill("Fixture Adventurer");
  await page
    .locator(".creation-preset")
    .getByLabel("Let the game roll my character’s dice")
    .check();
  await page
    .getByRole("button", { name: "Create campaign", exact: true })
    .click();
  await page.getByLabel("Your action or dialogue").fill("I use Second Wind");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .getByText(
      "TEST FIXTURE: You catch your breath. Second Wind has been used. What do you do next?",
      { exact: true },
    )
    .waitFor({ timeout: 30000 });
  const state = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(state.revision, 1);
  assert.equal(
    state.character.resources.find((r) => r.id === "secondWind").current,
    0,
  );
  assert.equal(state.transcript.length, 2);
  assert.equal(state.pending.length, 0);
  for (const name of [
    "Inventory",
    "Spells & features",
    "Actions",
    "Atlas",
    "Notes & journal",
    "Scene map",
    "Character",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await assertReferencePanelReadOnly(page, name);
    const v = (await page.evaluate(() => window.game.invoke("bootstrap"))).data
      .view;
    assert.equal(v.revision, 1);
    assert.equal(
      v.character.resources.find((r) => r.id === "secondWind").current,
      0,
    );
  }
  await mkdir(path.join(root, "test-results"), { recursive: true });
  await page.screenshot({
    path: path.join(root, "test-results", "desktop-game-fixture.png"),
  });
  await app.close();
  app = await start();
  await assertSandbox(app);
  const resumed = await app.firstWindow();
  await resumed.waitForFunction(() => !!window.game);
  const recovered = (
    await resumed.evaluate(() => window.game.invoke("bootstrap"))
  ).data.view;
  assert.equal(recovered.revision, 1);
  assert.equal(
    recovered.character.resources.find((r) => r.id === "secondWind").current,
    0,
  );
  assert.equal(recovered.transcript.length, 2);
  await writeFile(
    path.join(root, "test-results", "game-ui-smoke.json"),
    JSON.stringify(
      {
        syntheticProvider: true,
        realAccount: false,
        realGameplay: false,
        productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1",
        checks: [
          "explicit typed action through UI IPC",
          "genuine saved dice via runtime",
          "single resource spend",
          "all seven panels informational only with no gameplay controls and the same revision",
          "restart exact saved action and transcript",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS: synthetic provider UI turn updated all seven panels once and survived restart; no real-account or real-play claim.",
  );
} finally {
  await app.close();
}
