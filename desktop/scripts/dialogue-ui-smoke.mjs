import { _electron as electron } from "playwright";
import { mkdtemp, mkdir, writeFile, realpath } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { DIALOGUE_FIXTURE as fixture } from "./dialogue-ui-provider-fixture.mjs";
import { assertReferencePanelReadOnly } from "./reference-panel-assertions.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = await realpath(await mkdtemp(path.join(os.tmpdir(), "sdnd-dialogue-ui-fixture-")));
const output = path.join(root, "test-results");
await mkdir(output, { recursive: true });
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
      SDND_TEST_PROVIDER: "dialogue",
    },
    timeout: 30000,
  });
const security = async (app) => {
  const result = await app.evaluate(({ app, BrowserWindow }) => {
    const preferences =
      BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
    return {
      chromiumSandboxDisabled: app.commandLine.hasSwitch("no-sandbox"),
      sandbox: preferences.sandbox,
      contextIsolation: preferences.contextIsolation,
      nodeIntegration: preferences.nodeIntegration,
    };
  });
  assert.deepEqual(result, {
    chromiumSandboxDisabled: false,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  });
  return result;
};
function savedEvidence(id) {
  const db = new DatabaseSync(
    path.join(data, "campaigns", "campaigns.sqlite"),
    { readOnly: true },
  );
  try {
    return {
      state: JSON.parse(
        db.prepare("SELECT state_json FROM campaigns WHERE id=?").get(id)
          .state_json,
      ),
      events: db
        .prepare(
          "SELECT evidence_json FROM accepted_events WHERE campaign_id=? ORDER BY revision",
        )
        .all(id)
        .map((row) => JSON.parse(row.evidence_json)),
      dice: db
        .prepare(
          "SELECT count(*) AS total FROM receipts WHERE campaign_id=? AND operation_id LIKE 'dice:%'",
        )
        .get(id).total,
    };
  } finally {
    db.close();
  }
}
const resources = (view) => ({
  hp: view.character.hp,
  currency: view.character.currency,
  resources: view.character.resources,
  inventory: view.character.inventory,
});
const stamp = (clock) => clock.day * 1440 + clock.minute;
let app, page, metadata;
try {
  app = await start();
  page = await app.firstWindow();
  metadata = await security(app);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page
    .getByRole("button", { name: "Begin a campaign", exact: true })
    .click();
  await page.getByRole("button", { name: "Use a preset", exact: true }).click();
  const creation = page.locator(".creation-preset");
  await creation
    .getByLabel("Campaign name", { exact: true })
    .fill("TEST FIXTURE — ordinary dialogue");
  await creation
    .getByLabel("Character name", { exact: true })
    .fill("Dialogue Fixture Adventurer");
  // No dice delegation: approaching a visible person over the prepared open
  // route does not need an invented roll or a resource-spending action card.
  assert.equal(
    await creation
      .getByLabel("Let the game roll my character’s dice")
      .isChecked(),
    false,
  );
  await page
    .getByRole("button", { name: "Create campaign", exact: true })
    .click();
  await page.getByLabel("Your action or dialogue").waitFor();
  const before = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  const ipcBoundary = await page.evaluate(
    async ({ campaignId, revision }) => {
      const rejected = await window.game.invoke("submit", {
        campaignId,
        expectedRevision: revision,
        requestId: crypto.randomUUID(),
        input: "I use Second Wind.",
        command: null,
      });
      let rollFormRejected = false;
      try {
        await window.game.invoke("provideRolls", { campaignId, faces: [10] });
      } catch (error) {
        rollFormRejected = /Unknown command/.test(error.message);
      }
      return {
        rejected,
        rollFormRejected,
        current: (await window.game.invoke("bootstrap")).data.view,
      };
    },
    { campaignId: before.id, revision: before.revision },
  );
  assert.equal(ipcBoundary.rejected.ok, false);
  assert.equal(ipcBoundary.rejected.error.code, "CHAT_INPUT_REQUIRED");
  assert.equal(ipcBoundary.rollFormRejected, true);
  assert.equal(ipcBoundary.current.revision, before.revision);
  assert.deepEqual(resources(ipcBoundary.current), resources(before));
  assert.deepEqual(ipcBoundary.current.pending, before.pending);
  const initial = savedEvidence(before.id);
  assert.equal(
    initial.state.world.actors.find((actor) => actor.id === fixture.actorId)
      .locationId,
    fixture.locationId,
  );
  for (const [input, narration] of [
    [fixture.firstInput, fixture.firstNarration],
    [fixture.secondInput, fixture.secondNarration],
  ]) {
    const composer = page.getByLabel("Your action or dialogue");
    if (input === fixture.firstInput) {
      await composer.fill("A draft");
      await composer.press("Shift+Enter");
      assert.equal(await composer.inputValue(), "A draft\n");
      assert.equal(
        (await page.evaluate(() => window.game.invoke("bootstrap"))).data.view
          .revision,
        0,
      );
      await composer.fill(input);
      await composer.press("Enter");
    } else {
      await composer.fill(input);
      await page.getByRole("button", { name: "Send", exact: true }).click();
    }
    await page.locator(".streaming").waitFor();
    await page
      .getByRole("button", { name: "Stop response", exact: true })
      .waitFor();
    assert.ok(
      (await page.locator(".message.player").allTextContents()).some((text) =>
        text.includes(input),
      ),
    );
    await page.locator('.streaming [data-phase="composing"]').waitFor();
    const pendingBody = await page.locator(".streaming .message-body").innerText();
    assert.match(pendingBody, /Writing the reply/);
    assert.doesNotMatch(pendingBody, /TEST FIXTURE/, "Keep the provider's partial narration private.");
    assert.equal(savedEvidence(before.id).state.revision,input===fixture.firstInput?0:1,
      "Composing the reply must leave the last accepted revision intact.");
    await page
      .locator(".message.dm:not(.streaming) .message-body")
      .getByText(narration, { exact: true })
      .waitFor({ timeout: 30000 });
    await page.locator(".streaming").waitFor({ state: "hidden" });
  }
  const current = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(current.revision, 2);
  assert.equal(stamp(current.clock) - stamp(before.clock), 5);
  assert.equal(current.scene.id, fixture.locationId);
  assert.deepEqual(resources(current), resources(before));
  assert.equal(
    current.known.quests.find((quest) => quest.id === fixture.questId)?.status,
    "offered",
  );
  assert.equal(current.pending.length, 0);
  assert.equal(current.proposals.length, 0);
  assert.equal(current.turnStatus.kind, "resolved");
  assert.equal(current.pendingDecision, fixture.nextDecision);
  assert.deepEqual(
    current.transcript
      .filter((row) => row.role === "user")
      .map((row) => row.content),
    [fixture.firstInput, fixture.secondInput],
  );
  const evidence = savedEvidence(before.id);
  assert.equal(
    evidence.state.world.actors.find((actor) => actor.id === fixture.actorId)
      .locationId,
    initial.state.world.actors.find((actor) => actor.id === fixture.actorId)
      .locationId,
  );
  assert.equal(evidence.dice, 0);
  assert.equal(evidence.events.flatMap((event) => event.rolls || []).length, 0);
  assert.equal(
    evidence.events[1].outcomes.find((row) => row.action === "approach-talk")
      .minutes,
    5,
  );
  const conversation = await page.locator(".chat-column").innerText();
  assert.ok(
    !/not (?:at|in) (?:the )?current location|cannot resolve|can.t resolve|No automatic resource spend|Action unresolved/i.test(
      conversation,
    ),
  );
  assert.ok(
    !(await page.locator(".composer-area").innerText()).includes(
      fixture.firstDecision,
    ),
  );
  assert.match(
    await page.locator(".composer-area .decision").innerText(),
    /What do you ask or choose/,
  );
  for (const panel of [
    "Inventory",
    "Spells & features",
    "Actions",
    "Atlas",
    "Notes & quests",
    "Scene map",
    "Character",
  ]) {
    await page.getByRole("button", { name: panel, exact: true }).click();
    await assertReferencePanelReadOnly(page, panel);
    if (panel === "Notes & quests") {
      await page
        .getByRole("button", { name: "Known quests", exact: true })
        .click();
      await assertReferencePanelReadOnly(page, "Offered quest");
      assert.match(
        await page.locator(".reference-column .panel-content").innerText(),
        /Offered/i,
      );
    }
    const view = (await page.evaluate(() => window.game.invoke("bootstrap")))
      .data.view;
    assert.equal(view.revision, 2);
    assert.equal(view.scene.id, fixture.locationId);
    assert.deepEqual(resources(view), resources(before));
    assert.equal(
      view.known.quests.find((quest) => quest.id === fixture.questId).status,
      "offered",
    );
  }
  await page.screenshot({ path: path.join(output, "dialogue-ui-fixture.png") });
  await app.close();
  app = await start();
  page = await app.firstWindow();
  await security(app);
  await page.waitForFunction(() => !!window.game);
  const recovered = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  for (const field of [
    "id",
    "revision",
    "clock",
    "pendingDecision",
    "character",
    "known",
    "scene",
    "transcript",
    "turnStatus",
  ])
    assert.deepEqual(recovered[field], current[field]);
  assert.equal(savedEvidence(before.id).dice, 0);
  await writeFile(
    path.join(output, "dialogue-ui-smoke.json"),
    JSON.stringify(
      {
        status: "passed",
        syntheticProvider: true,
        realAccount: false,
        realGameplay: false,
        productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1",
        metadata,
        checks: [
          "literal freeform user inputs through real UI; no action card clicked",
          "source-grounded visible woman and public reference",
          "actual authorized approach and question using prepared five-minute route",
          "NPC remains at her source location",
          "actual NPC testimony and offered quest without acceptance",
          "HP, resources, inventory and currency unchanged",
          "zero dice receipts or fabricated roll",
          "current prompt; no obsolete rejection or proposal",
          "all seven panels read-only and consistent, including offered quest",
          "Enter sends and Shift+Enter preserves a newline without submitting",
          "pending player message, working state and Stop response visible",
          "renderer command and separate dice IPC rejected without mutation",
          "exact saved dialogue, state and conversation status after restart",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS: synthetic ordinary dialogue executed through UI, resolved a five-minute approach and quest offer, preserved resources/NPC location, and survived restart.",
  );
} catch (error) {
  if (page && !page.isClosed())
    await page
      .screenshot({ path: path.join(output, "dialogue-ui-failure.png") })
      .catch(() => {});
  await writeFile(
    path.join(output, "dialogue-ui-smoke.json"),
    JSON.stringify(
      {
        status: "failed",
        syntheticProvider: true,
        realAccount: false,
        realGameplay: false,
        metadata,
        error: error.message,
        dataDirectory: data,
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  if (app) await app.close().catch(() => {});
}
