// A pre-existing local save, the real chat composer, and no signed-in account.
// The offline correction must reach the open sheet through the same submit IPC.
import { _electron as electron } from "playwright";
import { mkdtemp, realpath, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { GameService } from "../src/game.mjs";
import { CampaignStore } from "../src/store.mjs";
import { loadBundledContent } from "../src/content.mjs";
import { loadCharacterCatalog } from "../src/character-catalog.mjs";
import { sorcerer } from "../tests/fixtures/level-character.mjs";
import { assertReferencePanelReadOnly } from "./reference-panel-assertions.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "test-results");
const data = await realpath(await mkdtemp(join(tmpdir(), "sdnd-level-ui-")));
const saveFolder = join(data, "campaigns");
const input = "Apply my confirmed milestone: Sorcerer 2, Magic Missile, fixed HP";
const priorInput = "Sorc 2, magic missile";
const priorReply = "**Campaign progression:** Milestone leveling adopted. Your advancement and spell choice are confirmed, although the application's character sheet cannot currently apply the level-up and remains at Level 1 pending an update.";
const launch = () => electron.launch({
  chromiumSandbox: true,
  args: [
    join(root, "scripts/electron-ui-harness.mjs"),
    ...(process.platform === "linux" ? ["--disable-gpu"] : []),
    ...(process.env.SDND_CLOUD_TCP_ONLY === "1" ? ["--ozone-platform=headless"] : []),
  ],
  env: { ...process.env, SDND_TEST_USER_DATA: data, SDND_TEST_PROVIDER: "" },
  timeout: 30000,
});

function createSaves() {
  const store = new CampaignStore(saveFolder);
  try {
    const game = new GameService({
      store, content: loadBundledContent(), characterCatalog: loadCharacterCatalog(),
      conversationMode: "open",
    });
    const start = game.createCampaign({ name: "Milestone test", characterChoices: sorcerer() });
    const old = game.createCampaign({ name: "Older save", characterChoices: sorcerer() });
    // Reproduce a committed pre-fix exchange without sending its old response
    // through today's DM validation or changing the original Level 1 state.
    const request = { requestId: "old-reply", expectedRevision: old.revision };
    store.beginRequest(old.id, { ...request, input: priorInput, command: { kind: "chat", conversationVersion: 1 } });
    store.commit(old.id, { ...request, state: store.load(old.id), assistant: priorReply, changed: false });
    return { start, old };
  } finally { store.close(); }
}

let app, page;
const openTab = name => page.locator(".panel-tabs").getByRole("button", { name, exact: true }).click();
const sheet = () => page.locator(".reference-column .panel-content");

async function checkSpellView(level) {
  const advanced = level === 2;
  assert.match(await page.locator(".campaign-identity").innerText(), new RegExp("Sorcerer\\s+" + level + "\\b"));
  const hp = await page.locator('.quick-stats [title="Hit points"]').textContent();
  assert.equal(hp.replace(/\s/g, ""), advanced ? "16/16" : "9/9");
  assert.equal(await sheet().locator(".sheet-pool b").textContent(), advanced ? "3/3" : "2/2");
  const missile = sheet().getByRole("button", { name: "Details for Magic Missile", exact: true });
  assert.equal(await missile.count(), advanced ? 1 : 0);
  assert.ok(await sheet().getByRole("button", { name: "Details for Shield", exact: true }).isVisible());
}

async function checkCharacterView() {
  assert.match(await sheet().locator(".panel-heading").textContent(), /Sorcerer · Level 2 · Milestone leveling/);
  const points = sheet().locator(".resource-row").filter({ hasText: "Sorcery Points" });
  assert.equal((await points.locator(".resource-count").textContent()).replace(/\s/g, ""), "2/2");
  assert.match(await sheet().locator(".stat-grid").textContent(), /16\s*\/\s*16/);
  assert.match(await sheet().locator(".sheet-line").textContent(), /2\s*\/\s*2\s*d6/);
  await assertReferencePanelReadOnly(page, "Character");
}

try {
  await mkdir(output, { recursive: true });
  const { start, old } = createSaves();
  await writeFile(join(data, "preferences.json"), JSON.stringify({ saveFolder, lastCampaignId: start.id }));
  app = await launch();
  page = await app.firstWindow();
  await page.setViewportSize({ width: 1440, height: 960 });
  await openTab("Spells & features");
  await checkSpellView(1);
  const editor = page.getByLabel("Your action or dialogue");
  const ooc = page.getByRole("button", { name: "Out of character (read only)" });
  await editor.fill("Where were we?");
  await ooc.click();
  assert.equal(await editor.inputValue(), "OOC: Where were we?");
  assert.equal(await ooc.getAttribute("aria-pressed"), "true");
  await ooc.click();
  assert.equal(await editor.inputValue(), "Where were we?");
  await editor.fill(input);
  await editor.press("Enter");
  await page.locator(".message.dm[data-request], [data-testid=pending-response]").first().waitFor();
  assert.equal(await page.getByTestId("pending-response").count(), 0, "The level-up interrupted chat");

  // No tab switch, refresh, bootstrap call or reopen between the reply and these checks.
  await checkSpellView(2);
  await assertReferencePanelReadOnly(page, "Spells & features");
  await sheet().getByRole("button", { name: "Details for Magic Missile" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, "level-ui-spells.png") });
  await sheet().getByRole("button", { name: "Features", exact: true }).click();
  assert.ok(await sheet().getByText("Font of Magic", { exact: true }).isVisible());
  await openTab("Character");
  await checkCharacterView();
  await page.screenshot({ path: join(output, "level-ui-character.png") });

  // A verified prior confirmation should take effect on open. No extra
  // player message, settings change, rest, or manual refresh is required.
  await page.locator("#campaign-select").selectOption(old.id);
  await page.locator(".section-toolbar").getByText(old.name, { exact: true }).waitFor();
  await checkCharacterView();
  await openTab("Spells & features");
  await checkSpellView(2);
  assert.equal(await page.locator(".message.player").count(), 1);
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await page.locator(".campaign-identity").waitFor();
  assert.equal(await page.locator("#campaign-select").inputValue(), old.id);
  await checkCharacterView();
  await openTab("Spells & features");
  await checkSpellView(2);
  await page.locator("#campaign-select").selectOption(start.id);
  await page.locator(".section-toolbar").getByText(start.name, { exact: true }).waitFor();
  await openTab("Spells & features");
  await checkSpellView(2);
  await app.close();
  app = null;

  const store = new CampaignStore(saveFolder);
  try {
    const saved = store.load(start.id);
    assert.equal(saved.revision, start.revision + 1);
    assert.deepEqual(saved.clock, start.clock);
    assert.equal(saved.pendingDecision, start.pendingDecision);
    assert.equal(store.events(start.id).length, 1);
    assert.equal(store.history(start.id).filter(row => row.role === "user" && row.content === input).length, 1);
    assert.deepEqual(store.pending(start.id), []);
    const recovered = store.load(old.id);
    assert.equal(recovered.revision, old.revision + 1);
    assert.equal(store.events(old.id).length, 1);
    assert.deepEqual(store.history(old.id).slice(0, 2).map(row => row.content), [priorInput, priorReply]);
    assert.deepEqual(recovered.character, saved.character);
    assert.deepEqual(recovered.clock, old.clock);
    assert.equal(recovered.pendingDecision, old.pendingDecision);
    assert.deepEqual(store.pending(old.id), []);
  } finally { store.close(); }
  await writeFile(join(output, "level-ui-smoke.json"), JSON.stringify({
    status: "passed", realAccount: false, input, level: 2, hp: 16, slots: 3,
    sorceryPoints: 2, learned: "Magic Missile", openSheetUpdated: true,
    restartVerified: true, clockAndPausePreserved: true, eventsPerSave: 1, priorConfirmationRecoveredOnOpen: true,
  }, null, 2));
  console.log("PASS: chat advanced an existing Sorcerer to 2, updating the open spell list and header on the same reply. Character resources and the saved pause survived restart.");
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: join(output, "level-ui-failure.png") }).catch(() => {});
  throw error;
} finally {
  if (app) await app.close().catch(() => {});
  await rm(data, { recursive: true, force: true, maxRetries: 3 });
}
