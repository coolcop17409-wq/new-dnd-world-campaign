import {importLegacySave} from "./legacy-ui-save.mjs";
import { _electron as electron } from "playwright";
import { assertReferencePanelReadOnly } from "./reference-panel-assertions.mjs";
import { mkdtemp, writeFile, mkdir, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = await realpath(await mkdtemp(path.join(os.tmpdir(), "sdnd-homebrew-ui-")));
await writeFile(
  path.join(data, "preferences.json"),
  JSON.stringify({
    model: "test-fixture",
    saveFolder: path.join(data, "campaigns"),
  }),
);
const app = await electron.launch({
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
    SDND_TEST_PROVIDER: "homebrew",
  },
  timeout: 30000,
});
let page;
try {
  assert.equal(
    await app.evaluate(({ app }) => app.commandLine.hasSwitch("no-sandbox")),
    false,
  );
  page = await app.firstWindow();
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page
    .getByRole("button", { name: "Begin a campaign", exact: true })
    .click();
  await page.locator(".creation-rules summary").click();
  await page.locator(".creation-rules .homebrew-options input").first().check();
  assert.equal(await page.locator(".creation-rules .homebrew-enrollment input").count(),0);
  await page.locator(".creation-rules summary").click();
  await importLegacySave(app,page,{name:'TEST FIXTURE — manual check',characterName:'Fixture Scout',homebrewSelection:{restRecovery:true}});
  await page
    .getByRole("heading", { name: "Fixture Scout", exact: true })
    .first()
    .waitFor();
  const before = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(before.delegateDice, false);
  const skill = before.character.skills.find((row) => row.proficient === false);
  assert.ok(skill);
  const initialResources=before.character.resources;
  assert.ok(!initialResources.some(row=>row.id==="martialPoints"));
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await assertReferencePanelReadOnly(page, "Actions");
  const actionText = `I roll a ${skill.name} check.`;
  await page.getByLabel("Your action or dialogue").fill(actionText);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.waitForFunction(
    async () => {
      const response = await window.game.invoke("bootstrap");
      return response.data.view.pending[0]?.requiredRoll?.sides === 20;
    },
    null,
    { polling: 250 },
  );
  const pending = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(pending.revision, 0);
  assert.deepEqual(pending.character.resources, initialResources);
  assert.equal(pending.pending.length, 1);
  const requestId = pending.pending[0].requestId;
  await page.locator('[data-testid="pending-response"]').waitFor();
  assert.match(
    await page.locator('[data-testid="pending-response"]').innerText(),
    /d20/i,
  );
  assert.match(
    await page.locator('[data-testid="pending-response"]').innerText(),
    /DC 15/,
  );
  assert.equal(
    await page.getByLabel("Your actual die faces", { exact: true }).count(),
    0,
    "Manual dice are reported through ordinary chat, not a separate form",
  );
  await page.getByLabel("Your action or dialogue").fill("I rolled 0");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .locator('[data-testid="pending-response"]')
    .getByText(/Reply with exactly 1 actual d20 face/)
    .waitFor();
  assert.equal(
    await page.getByRole("alert").count(),
    0,
    "Dice corrections remain in the DM conversation, not a global error alert",
  );
  const invalid = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(invalid.revision, 0);
  assert.equal(invalid.pending[0].requestId, requestId);
  assert.deepEqual(invalid.character.resources, initialResources);
  await page.getByLabel("Your action or dialogue").fill("I rolled 14");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .getByText(
      "TEST FIXTURE: The skill check and actual die face were recorded. What do you do next?",
      { exact: true },
    )
    .waitFor();
  const after = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.equal(after.revision, 1);
  assert.deepEqual(after.character.resources, initialResources);
  assert.equal(after.pending.length, 0);
  assert.equal(
    after.transcript.find(
      (row) => row.role === "user" && row.content === actionText,
    )?.requestId,
    requestId,
  );
  assert.equal(
    after.transcript.find(
      (row) => row.role === "user" && row.content === "I rolled 14",
    )?.parentRequestId,
    requestId,
    "The chat roll remains attached to its original action",
  );
  const record=page.locator(".message.dm .roll-record");
  await record.locator("summary").click();
  assert.match(await record.innerText(), /1d20 \[14\].*DC 15.*Player reported/);
  assert.doesNotMatch(await record.innerText(), /purpose-[a-f0-9]{32}/);
  await mkdir(path.join(root, "test-results"), { recursive: true });
  await page.screenshot({
    path: path.join(root, "test-results", "homebrew-manual-dice.png"),
  });
  await writeFile(
    path.join(root, "test-results", "homebrew-ui-smoke.json"),
    JSON.stringify(
      {
        status: "passed",
        syntheticProvider: true,
        realAccount: false,
        realGameplay: false,
        chromiumSandbox: true,
        productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1",
        checks: [
          "legacy campaign with linked rest rules and no enrollment",
          "explicit skill choice in ordinary chat without an action card",
          "pending manual die faces preserve resources",
          "invalid chat-reported faces preserve the same request and resources",
          "chat-reported d20 resumes same request without spending resources",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS: sandboxed homebrew UI awaited manual dice and resolved one skill check with an isolated synthetic provider.",
  );
} catch (error) {
  if (page && !page.isClosed())
    await page
      .screenshot({
        path: path.join(root, "test-results", "homebrew-ui-failure.png"),
      })
      .catch(() => {});
  throw error;
} finally {
  await app.close();
}
