import { _electron as electron } from "playwright";
import { mkdtemp, writeFile, mkdir, readFile, realpath, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { approvedWorldMap, previewSourceImport, sealSourceArchive, validateSourceArchive } from "../src/campaign-import.mjs";
import { sourceFixture } from "../tests/fixtures/source-import-fixture.mjs";
import { assertInformationalControls } from "./reference-panel-assertions.mjs";

function disposableArchive() {
  const fixture=sourceFixture({configure({state}) {
    state.scene.id="synthetic-road";
    state.scene.location="Fixture place, outer road";
    state.actors.v.purse_cp=125;
    state.domain_facts={
      promise:{kind:"quest",value:{arc:"PRIVATE key",status:"accepted"},visibility:"player_known",disclosure:"Deliver the key."},
      private:{kind:"npc_knowledge",value:{holder:"mara",statement:"PRIVATE unrevealed clue",learning_basis:"Direct observation"},visibility:"private"}
    };
  }});
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
  return sealSourceArchive({...fixture,approvedAssets:[approvedWorldMap(png,{sourceFileId:"file_synthetic_fixture",uploadedName:"fixture.png"})]});
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const synthetic = !process.env.SDND_SOURCE_ARCHIVE;
const fixture = synthetic ? disposableArchive() : JSON.parse(await readFile(process.env.SDND_SOURCE_ARCHIVE,"utf8"));
const preview = previewSourceImport(fixture);
const {head,profile,continuity} = validateSourceArchive(fixture);
const data = await realpath(await mkdtemp(path.join(os.tmpdir(), "sdnd-source-import-ui-")));
const archive = process.env.SDND_SOURCE_ARCHIVE || path.join(data,"fixture.sdndsource");
const backup = path.join(data, "source-campaign.sdndsave");
const env = { ...process.env, SDND_TEST_USER_DATA: data };
delete env.SDND_TEST_PROVIDER;
const start = () => electron.launch({ chromiumSandbox: true, args: [path.join(root, "scripts/electron-ui-harness.mjs"), ...(process.platform === "linux" ? ["--disable-gpu"] : []), ...(process.env.SDND_CLOUD_TCP_ONLY === "1" ? ["--ozone-platform=headless"] : [])], env, timeout: 30000 });
const assertSandbox = async (application) => assert.equal(await application.evaluate(({ app }) => app.commandLine.hasSwitch("no-sandbox")), false);
const state = async (page) => (await page.evaluate(() => window.game.invoke("bootstrap"))).data;
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sourceCounters = (view) => ({ clock: view.clock, character: view.character, party: view.party, rules: view.rules, known: view.known, domains: view.domains, pendingDecision: view.pendingDecision, sourceImport: view.sourceImport, mapDigests: (view.atlas?.maps || []).map((map) => ({ id: map.id, sha256: createHash("sha256").update(map.asset || "").digest("hex") })) });
let app;
try {
  if (synthetic) await writeFile(archive,JSON.stringify(fixture),{mode:0o600,flag:"wx"});
  app=await start();
  await assertSandbox(app);
  let page = await app.firstWindow();
  page.setDefaultTimeout(synthetic?15000:150000);
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.waitForFunction(() => !!window.game);
  await app.evaluate(({ dialog }, archive) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [archive] }); }, path.resolve(archive));
  await page.getByRole("button", { name: "Settings and backups", exact: true }).click();
  await page.getByRole("button", { name: "Import source campaign", exact: true }).click();
  const review = page.locator(".source-import-review");
  await review.getByRole("heading", { name: "Review source campaign import", exact: true }).waitFor();
  assert.equal((await state(page)).campaigns.length, 0, "Reviewing source import creates no local campaign");
  assert.ok(await review.locator(".coverage-table tbody tr").count() >= 6);
  assert.equal(await review.locator(".import-actor").count(), preview.party.length);
  await review.getByText("Check playable continuity",{exact:true}).click();
  assert.equal(await review.locator("details tbody tr").count(),preview.continuity.length);
  assert.ok(await review.getByText("Pending decision",{exact:true}).isVisible());
  assert.ok(!/PRIVATE\s*[—-]|secret plan|no[- ]arrival|private trigger/i.test(await review.innerText()), "Review contains no hidden source plan markers");
  await review.getByRole("button", { name: "Import reviewed local copy", exact: true }).click();
  await page.getByText("Source campaign imported as a separate local copy. GitHub remains unchanged.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  const imported = (await state(page)).view;
  assert.equal(digest(imported.clock),digest(head.state.clock));
  const actors=[imported.character,...imported.party];
  assert.equal(actors.length,profile.player_view_actor_ids.length);
  for(const actor of preview.party){
    const current=actors.find(a=>a.id===actor.id);
    assert.ok(current);
    assert.equal(digest(current.hp),digest(actor.hp),"HP must match including unknowns");
    for(const pool of actor.resources){
      const counter=current.resources.find(r=>r.name===pool.name);
      assert.ok(counter&&counter.current===pool.current&&counter.max===pool.max,"Mismatch in a source resource");
    }
  }
  const visible=fixture.playerScene?.visibleActorIds||profile.player_view_actor_ids;
  assert.ok((imported.scene.markers||[]).every(row=>visible.includes(row.id)));
  assert.equal(imported.scene.locationId??null,continuity.locationId);
  assert.equal(imported.known.quests.length,continuity.quests.length);
  assert.equal(imported.sourceImport.readiness.canPlay,preview.canPlay);
  assert.equal(imported.revision,0);
  assert.equal(imported.sourceImport.mode,"independent-local");
  if(synthetic){
    assert.deepEqual(imported.character.currency,{gp:1,sp:2,cp:5});
    assert.equal(imported.scene.locationId,"fixture-place");
    assert.equal(imported.known.quests[0].status,"accepted");
    assert.equal(imported.party[0].hp,null);
    assert.doesNotMatch(JSON.stringify(imported),/PRIVATE/);
  }
  const expected = sourceCounters(imported);
  for (const panel of ["Character", "Inventory", "Spells & features", "Actions", "Notes & quests", "Scene map", "Atlas"]) {
    await page.locator(".panel-tabs").getByRole("button", { name: panel, exact: true }).click();
    await assertInformationalControls(page.locator(".reference-column .panel-content"),panel);
    if(panel==="Notes & quests"){
      await page.getByRole("button",{name:"Known quests",exact:true}).click();
      assert.equal(await page.locator(".quest-card").count(),continuity.quests.length);
      if(synthetic)assert.ok(await page.getByRole("heading",{name:"Deliver the key.",exact:true}).isVisible());
    }
    assert.ok(!/PRIVATE\s*[—-]|secret plan|no[- ]arrival|private trigger/i.test(await page.locator("body").innerText()), "Player panels do not expose hidden source plan markers");
    assert.equal((await state(page)).view.revision, 0, "Reading source panels never advances campaign state");
    if (panel === "Scene map") assert.equal(await page.locator(".map-marker").count(), imported.scene.markers.filter((marker) => marker.visible !== false && Number.isFinite(marker.x) && Number.isFinite(marker.y)).length, "All recorded visible positions render in the reference diagram");
    if (panel === "Inventory") for (const item of imported.character.inventory.filter((item) => item.transferable === false || item.custodyUncertain)) assert.equal(await page.locator(".inventory-card").filter({ has: page.locator("strong").filter({ hasText: item.name }) }).getByRole("button", { name: /^(Give|Equip|Use)$/ }).count(), 0, "Uncertain custody is a reference, not a transfer, equipment or use action");
  }
  const hasAsset=!!fixture.approvedAssets?.length;
  if(hasAsset){
  const selectedMap = imported.atlas.maps.find((map) => map.asset?.startsWith("data:image/png;base64,"));
  assert.ok(selectedMap,'The source attachment must be present alongside shared maps.');
  if(imported.atlas.maps.length>1) await page.getByRole("combobox",{name:"Reference map"}).selectOption(selectedMap.id);
  await page.locator('svg image[href^="data:image/png;base64,"]').waitFor();
  const decoded = await page.evaluate(async () => { const element = document.querySelector('svg image[href^="data:image/png;base64,"]'); const image = new Image(); image.src = element.getAttribute("href"); await image.decode(); return { width: image.naturalWidth, height: image.naturalHeight }; });
  const approvedMap = imported.atlas.maps.find((map) => map.asset?.startsWith("data:image/png;base64,"));
  assert.equal(decoded.width, approvedMap.width, "Approved map width matches the attached asset");
  assert.equal(decoded.height, approvedMap.height, "Approved map height matches the attached asset");
  assert.ok(imported.atlas.maps.some((map) => map.asset?.startsWith("data:image/png;base64,")));
  }
  await app.evaluate(({ dialog }, backup) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: backup }); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [backup] }); }, backup);
  await page.getByRole("button", { name: "Settings and backups", exact: true }).click();
  await page.getByRole("button", { name: "Export campaign", exact: true }).click();
  await page.getByText("Campaign backup exported.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Import / restore", exact: true }).click();
  await page.getByText("Campaign restored as an independent local copy.", { exact: true }).waitFor();
  const restored = (await state(page)).view;
  assert.notEqual(restored.id, imported.id);
  assert.equal(digest(sourceCounters(restored)), digest(expected), "Portable restore preserves the exact public source snapshot");
  const restoredId = restored.id;
  await app.close();
  app = await start();
  await assertSandbox(app);
  page = await app.firstWindow();
  page.setDefaultTimeout(synthetic?15000:150000);
  await page.waitForFunction(() => !!window.game);
  const reopened = (await state(page)).view;
  assert.equal(reopened.id, restoredId);
  assert.equal(digest(sourceCounters(reopened)), digest(expected), "Restart preserves the exact public source snapshot");
  assert.equal(reopened.revision, 0);
  await mkdir(path.join(root, "test-results"), { recursive: true });
  await writeFile(path.join(root, "test-results", "source-import-ui-smoke.json"), JSON.stringify({ status: "passed", synthetic, importedPartyCount: imported.party.length, knownLocationCount: imported.known.locations.length, approvedMapCount: imported.atlas.maps.length, sourceRevision: imported.sourceImport.sourceRevision, localGameplayEvents: 0, chromiumSandbox: true, productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1", realAccount: false, checks: ["native picker review and explicit local import", "pinned source clock, HP and resources retained", "unknown source values remain unknown", "player-visible sheets retained", "all player panels exclude undisclosed preparation", ...(hasAsset?["approved attachment decoded"]:[]), "portable export/import and restart preserve source copy", "no local gameplay or GitHub mutation"] }, null, 2));
  console.log("PASS source campaign reviewed, locally imported, exported, restored and reopened without gameplay.");
} finally {
  try { await app?.close(); }
  finally { await rm(data,{recursive:true,force:true,maxRetries:3}); }
}
