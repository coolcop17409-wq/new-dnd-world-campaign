import {importLegacySave} from "./legacy-ui-save.mjs";
import { _electron as electron } from "playwright";
import { runCreatorSmoke } from "./creator-ui-smoke.mjs";
import {
  assertReferencePanelReadOnly,
  inspectReadOnlyWizard,
} from "./reference-panel-assertions.mjs";
import { mkdtemp, mkdir, writeFile, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const until = async (fn) => {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("UI persistence condition timed out");
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export async function runDesktopSmoke({
  executablePath,
  packaged = false,
  outputPrefix = packaged ? "packaged" : "desktop",
} = {}) {
  if (packaged && !executablePath)
    throw new Error("A packaged executable path is required.");
  if (packaged && process.env.SDND_CLOUD_TCP_ONLY === "1")
    throw new Error(
      "Packaged verification requires native process-singleton support; the cloud harness override is not permitted. Run this check on a native runner.",
    );
  const data = await realpath(await mkdtemp(
    path.join(
      os.tmpdir(),
      packaged ? "sdnd-packaged-test-" : "sdnd-desktop-test-",
    ),
  ));
  const out = path.join(root, "test-results");
  await mkdir(out, { recursive: true });
  const env = { ...process.env, SDND_TEST_USER_DATA: data };
  // Offline package verification never injects a provider or replaces the production writer/lock.
  delete env.SDND_TEST_PROVIDER;
  if (packaged) delete env.SDND_CLOUD_TCP_ONLY;
  const launchOptions = {
    chromiumSandbox: true,
    ...(packaged ? { executablePath: path.resolve(executablePath) } : {}),
    args: [
      ...(!packaged
        ? [path.join(root, "scripts/electron-ui-harness.mjs")]
        : []),
      ...(process.platform === "linux" ? ["--disable-gpu"] : []),
      ...(!packaged && process.env.SDND_CLOUD_TCP_ONLY === "1"
        ? ["--ozone-platform=headless"]
        : []),
    ],
    env,
    timeout: 30000,
  };
  let app, page;
  let phase = "launch";
  const mark = value => { phase = value; console.log(`Desktop smoke: ${value}`); };
  const watchdog=setTimeout(()=>{console.error(`Desktop smoke exceeded its ten-minute deadline during ${phase}`);app?.process()?.kill('SIGKILL');},600000);
  watchdog.unref();
  const closeApp=async()=>{
    const current=app;if(!current)return;
    let timer;
    try{await Promise.race([current.close(),new Promise((_,reject)=>{timer=setTimeout(()=>{current.process()?.kill('SIGKILL');reject(new Error(`Desktop smoke application close timed out during ${phase}`));},10000);})]);}
    finally{clearTimeout(timer);if(app===current)app=null;}
  };
  let metadata;
  const reportPath = path.join(out, `${outputPrefix}-smoke.json`);
  try {
    app = await electron.launch(launchOptions);
    metadata = await app.evaluate(({ app, BrowserWindow }) => ({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      version: app.getVersion(),
      executable: process.execPath,
      chromiumSandboxDisabled: app.commandLine.hasSwitch("no-sandbox"),
    }));
    assert.equal(
      metadata.chromiumSandboxDisabled,
      false,
      "Chromium sandbox must not be disabled for this smoke check",
    );
    if (packaged) {
      assert.equal(
        metadata.isPackaged,
        true,
        "Verification must launch the actual packaged application",
      );
      assert.equal(
        path.basename(metadata.appPath),
        "app.asar",
        "Verification must load the packaged asar bundle",
      );
    }

    page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(30000);
    mark("first-run window and preload");
    await page.waitForLoadState("domcontentloaded");
    await page.waitForFunction(() => !!window.game);
    const security = await app.evaluate(({ BrowserWindow }) => {
      const p =
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {
        sandbox: p.sandbox,
        contextIsolation: p.contextIsolation,
        nodeIntegration: p.nodeIntegration,
      };
    });
    assert.deepEqual(security, {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    });
    await page.setViewportSize({ width: 1400, height: 900 });
    await until(() =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.isVisible(),
      ),
    );
    await page
      .getByRole("button", { name: "Begin a campaign", exact: true })
      .waitFor({ state: "visible" });
    const bootstrap = await page.evaluate(() =>
      window.game.invoke("bootstrap"),
    );
    assert.equal(bootstrap.ok, true);
    assert.equal(bootstrap.data.campaigns.length, 0);
    assert.equal(bootstrap.data.connection.connected, false);
    await page.screenshot({
      path: path.join(out, `${outputPrefix}-first-run.png`),
    });
    mark("open a legacy campaign");
    await importLegacySave(app,page,{name:'UI verification campaign',characterName:'Test Adventurer'});
    await page
      .getByRole("heading", { name: "Test Adventurer", exact: true })
      .first()
      .waitFor();
    const created = await page.evaluate(() => window.game.invoke("bootstrap"));
    assert.equal(created.ok, true);
    assert.equal(created.data.view.revision, 0);
    assert.equal(created.data.campaigns.length, 1);
    assert.equal(
      JSON.stringify(created.data.view).includes("contentSnapshot"),
      false,
    );
    for (const name of [
      "Inventory",
      "Spells & features",
      "Actions",
      "Atlas",
      "Notes & quests",
      "Scene map",
      "Character",
    ]) {
      mark(`read-only ${name} panel`);
      await page.getByRole("button", { name, exact: true }).click();
      await assertReferencePanelReadOnly(page, name);
      assert.equal(
        (await page.evaluate(() => window.game.invoke("bootstrap"))).data.view
          .revision,
        0,
      );
    }
    await page.screenshot({
      path: path.join(out, `${outputPrefix}-character.png`),
    });
    mark("reading preferences and sidebar notes");
    assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
    assert.equal(await page.getByLabel("Auto-scroll replies").isChecked(),false);
    await page.getByRole("button",{name:"Settings and backups",exact:true}).click();
    await page.getByRole("button",{name:"Light mode",exact:true}).click();
    assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
    await page.getByRole("button",{name:"Close dialog",exact:true}).click();
    await page.getByLabel("Auto-scroll replies").check();
    await page.getByRole("button",{name:"Notes & quests",exact:true}).click();
    await page.getByRole("button",{name:"New note",exact:true}).click();
    await page.getByLabel("Title",{exact:true}).fill("Temporary");
    await page.getByLabel("Your notes",{exact:true}).fill("For removal");
    await page.getByRole("button",{name:"Delete note",exact:true}).click();
    await page.getByRole("button",{name:"Confirm removal",exact:true}).click();
    await page.getByLabel("Your notes",{exact:true}).waitFor({state:"hidden"});
    assert.equal((await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view.notes.length,0);
    await page.getByRole("button", { name: "New note", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("A private suspicion");
    await page
      .getByLabel("Your notes", { exact: true })
      .fill("I suspect the boatman knows more. This is not a world fact.");
    await page.getByLabel("Tags or known place names").click();
    await until(async () => {
      const r = await page.evaluate(() => window.game.invoke("bootstrap"));
      return r.data.view.notes.some((n) => n.body.includes("boatman"));
    });
    let current = (await page.evaluate(() => window.game.invoke("bootstrap")))
      .data.view;
    assert.equal(current.revision, 0);
    assert.equal(current.known.facts.length, 0);
    assert.equal(current.notes.length, 1);
    await page.getByLabel("Your notes",{exact:true}).fill("A revised thought about the boatman.");
    await page.getByLabel("Title",{exact:true}).click();
    await until(async()=> (await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view.notes[0]?.body==="A revised thought about the boatman.");
    await page.getByRole("button",{name:"Known quests",exact:true}).click();
    await assertReferencePanelReadOnly(page, "Notes & quests");
    mark("save a sheet reference");
    await page.getByRole("button",{name:"Inventory",exact:true}).click();
    const beforeDraft=(await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view;
    await page.locator("#chat-input").fill("OOC: Explain");
    await page.getByRole("button",{name:"Details for Longsword",exact:true}).first().click();
    await page.getByRole("button",{name:"Add to chat draft",exact:true}).click();
    assert.equal(await page.locator("#chat-input").inputValue(),"OOC: Explain Longsword");
    const afterDraft=(await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view;
    assert.deepEqual([afterDraft.revision,afterDraft.character,afterDraft.clock,afterDraft.pending],[beforeDraft.revision,beforeDraft.character,beforeDraft.clock,beforeDraft.pending]);
    await page.locator("#chat-input").fill("");
    await page.getByRole("checkbox",{name:"Show Longsword in Actions",exact:true}).click();
    await until(async()=> (await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view.preferences.actionList?.items.includes("longsword"));
    mark("scene map view preference");
    await page.getByRole("button", { name: "Scene map", exact: true }).click();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await until(async () => {
      const r = await page.evaluate(() => window.game.invoke("bootstrap"));
      return r.data.view.preferences.sceneMap?.zoom === 1.2;
    });
    await page.screenshot({
      path: path.join(out, `${outputPrefix}-scene-map.png`),
    });
    current = (await page.evaluate(() => window.game.invoke("bootstrap"))).data
      .view;
    assert.equal(current.revision, 0);
    assert.equal(current.preferences.sceneMap.zoom, 1.2);
    mark("export and import independent campaign");
    const backup = path.join(data, "ui-backup.sdndsave");
    await app.evaluate(({ dialog }, backup) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: backup,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [backup],
      });
    }, backup);
    await page
      .getByRole("button", { name: "Settings and backups", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Export campaign", exact: true })
      .click();
    await page
      .getByText("Campaign backup exported.", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Import / restore", exact: true })
      .click();
    await page
      .getByText("Campaign restored as an independent local copy.", {
        exact: true,
      })
      .waitFor();
    const imported = (
      await page.evaluate(() => window.game.invoke("bootstrap"))
    ).data;
    assert.equal(imported.campaigns.length, 2);
    assert.notEqual(imported.view.id, created.data.view.id);
    assert.equal(imported.view.notes.length, 1);
    assert.equal(imported.view.revision, 0);
    const resumeId = imported.view.id;
    if (packaged && process.platform === "win32") {
      mark("second launch against the same disposable profile");
      await promisify(execFile)(metadata.executable, [], {
        env, windowsHide: true, timeout: 20000,
      });
      assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),1);
      const original=(await page.evaluate(()=>window.game.invoke("bootstrap"))).data;
      assert.equal(original.campaigns.length,2);
      assert.equal(original.view.id,resumeId);
      assert.equal(original.view.revision,imported.view.revision);
      assert.deepEqual(original.view.pendingDecision,imported.view.pendingDecision);
    }
    mark("restart saved campaign");
    await closeApp();
    app = await electron.launch(launchOptions);
    const resumed = await app.firstWindow();
    page = resumed;
    resumed.setDefaultTimeout(30000);
    resumed.setDefaultNavigationTimeout(30000);
    await resumed.waitForFunction(() => !!window.game);
    const reopened = (
      await resumed.evaluate(() => window.game.invoke("bootstrap"))
    ).data;
    assert.equal(reopened.view.id, resumeId);
    assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
    assert.equal(await page.getByLabel("Auto-scroll replies").isChecked(),true);
    assert.equal(reopened.view.notes[0].body,"A revised thought about the boatman.");
    assert.equal(reopened.view.notes[0].title, "A private suspicion");
    assert.equal(reopened.view.preferences.sceneMap.zoom, 1.2);
    assert.deepEqual(reopened.view.preferences.actionList.items,["longsword"]);
    assert.equal(reopened.view.revision, 0);
    mark("read-only wizard references");
    await inspectReadOnlyWizard(app,resumed);
    console.log(
      "Opened a legacy save, inspected seven panels, saved private note/map preferences, exported, imported and resumed through the real UI bridge.",
    );
    const report = {
      status: "passed",
      packaged,
      harness: !packaged,
      productionSingletonObserved:
        packaged || process.env.SDND_CLOUD_TCP_ONLY !== "1",
      platform: process.platform,
      architecture: process.arch,
      realAccount: false,
      metadata,
      checks: [
        ...(packaged
          ? ["actual packaged executable", "asar bundle loaded"]
          : []),
        "Chromium sandbox enabled and renderer context isolation verified",
        "preload bridge",
        "empty campaign directory",
        "real disconnected account status",
        "UI campaign creation with bundled content and SQLite",
        "seven reference panels read only, including a wizard’s populated spell list and reference dialog",
        "sidebar note create, edit, remove and restart with dark default and persisted reading preferences",
        "map zoom without movement",
        "adding a name from inventory preserves OOC, clock, resources and revision",
        "grouped spells, features and equipment, opt-in Actions, exact reaction filter and campaign-specific preferences across export and restart",
        "export/import via real IPC with native dialogs stubbed",
        "restart exact local campaign",
      ],
      limits: [
        "Native file dialogs are replaced only to select temporary test paths.",
        "This is an executable smoke test, not installer, Gatekeeper, signing, or real-account inference verification.",
      ],
      dataDirectory: data,
    };
    await closeApp();
    app = null;
    if (packaged) {
      mark("restore the export into a different empty desktop profile");
      const profile=await realpath(await mkdtemp(path.join(os.tmpdir(),"sdnd-packaged-restore-")));
      app=await electron.launch({...launchOptions,env:{...env,SDND_TEST_USER_DATA:profile}});
      page=await app.firstWindow();
      page.setDefaultTimeout(30000);
      await page.getByRole("button",{name:"Import a save",exact:true}).waitFor();
      const snapshot=async()=> (await page.evaluate(()=>window.game.invoke("bootstrap"))).data;
      const fresh=await snapshot();
      assert.equal(fresh.campaigns.length,0);
      assert.equal(fresh.connection.connected,false);
      await app.evaluate(({dialog},backup)=>{
        dialog.showOpenDialog=async()=>({canceled:false,filePaths:[backup]});
      },backup);
      await page.getByRole("button",{name:"Import a save",exact:true}).click();
      await page.getByRole("button",{name:"Inventory",exact:true}).waitFor();
      const restored=await snapshot();
      assert.equal(restored.connection.connected,false);
      assert.equal(restored.campaigns.length,1);
      assert.notEqual(restored.view.id,created.data.view.id);
      assert.notEqual(restored.view.id,resumeId);
      for(const field of ["revision","clock","pendingDecision","character","party","known","preferences"])
        assert.deepEqual(restored.view[field],imported.view[field],field);
      assert.equal(restored.view.notes[0].body,imported.view.notes[0].body);
      report.checks.push("backup restored into a separate empty disconnected profile");
      if(process.platform==="win32")report.checks.push("simultaneous second launch left one window and the same active save");
      await closeApp();
      app=null;
    }
    mark("full custom creator scenario");
    await runCreatorSmoke({
      executablePath,
      packaged,
      outputPrefix: `${outputPrefix}-creator`,
    });
    report.checks.push(
      "full custom character creator, compiled stats, export/import and exact restart",
    );
    await writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log(
      packaged
        ? "Packaged executable offline checks passed"
        : "Desktop harness first-run checks passed",
    );
    return report;
  } catch (error) {
    if (page && !page.isClosed()) await page.screenshot({path:path.join(out,`${outputPrefix}-failure.png`)}).catch(()=>{});
    await writeFile(
      reportPath,
      JSON.stringify(
        {
          status: "failed",
          packaged,
          harness: !packaged,
          platform: process.platform,
          architecture: process.arch,
          realAccount: false,
          metadata,
          phase,
          error: String(error.message),
          dataDirectory: data,
        },
        null,
        2,
      ),
    );
    throw error;
  } finally {
    clearTimeout(watchdog);
    if (app) await closeApp().catch(() => {});
  }
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await runDesktopSmoke();
