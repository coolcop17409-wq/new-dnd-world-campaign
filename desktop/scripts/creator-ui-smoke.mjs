import { _electron as electron } from "playwright";
import { mkdtemp, mkdir, writeFile, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { previewCharacter } from "../src/character-creator.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const groupStep = (group) =>
    /ability/.test(group.type)
      ? 4
      : /feat|feature|option/.test(group.type)
        ? 6
        : /equipment|item|weapon|armor/.test(group.type)
          ? 8
          : /spell/.test(group.type)
            ? 7
            : 5;

function fighterChoices(catalog,name="Mara Stoneward"){
    const species = catalog.species.find(
      (row) => row.id === "dwarf-mountain-phb",
    );
    const background = catalog.backgrounds.find(
      (row) => row.id === "soldier-phb",
    );
    assert.ok(species && background, "Expected official 2014 fixture options");
    const choices = {
      name,
      speciesId: species.id,
      backgroundId: background.id,
      classes: [{ classId: "fighter", level: 1 }],
      abilityMethod: "standard-array",
      abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
      choices: {},
      asi: [],
      skills: [],
      expertise: [],
      languages: [],
      tools: [],
      equipmentMethod: "package",
      startingGoldRolls: [],
      equipment: [],
      spells: {},
      details: {},
    };
    return {choices,species,background};
}

async function waitForPreview(page,creator){
      await page.waitForTimeout(220);
      await creator
        .locator('.creator-bottom [role="status"]')
        .filter({ hasNotText: "Checking choices" })
        .waitFor();
}

async function finishFighter(page,creator,catalog,choices,step){
    const settled=()=>waitForPreview(page,creator);
    // Choose every required group through rendered controls. Nested package choices
    // are discovered from the same privileged rules used by preview, never by
    // injecting a finished character or modifying campaign state.
    for (let pass = 0; pass < 12; pass++) {
      const preview = previewCharacter(choices, catalog);
      const missing = preview.requirements.groups.filter(
        (group) =>
          !choices.choices[group.id] && !group.optional && group.count > 0,
      );
      if (!missing.length) break;
      for (const group of missing) {
        let picked;
        if (group.id === "class.fighter.skills")
          picked = ["acrobatics", "perception"];
        else if (
          group.type === "feature" &&
          group.options.some((option) => option.id === "defense-phb")
        )
          picked = ["defense-phb"];
        else
          picked = [...group.options]
            .sort((a, b) =>
              a.id === "longsword-phb" ? -1 : b.id === "longsword-phb" ? 1 : 0,
            )
            .slice(0, group.count)
            .map((option) => option.id);
        assert.equal(
          picked.length,
          group.count,
          `Fixture has enough choices for ${group.id}`,
        );
        await step(groupStep(group));
        const field = creator.locator(
          `[data-choice-group=${JSON.stringify(group.id)}]`,
        );
        for (const id of picked)
          await field
            .locator(`input[data-option-id=${JSON.stringify(id)}]`)
            .check();
        choices.choices[group.id] = picked;
        await settled();
        if (group.id === "class.fighter.skills") {
          const granted = field.locator("label").filter({ hasText: "Athletics" });
          assert.match(await granted.innerText(), /Proficient/);
          assert.equal(await granted.locator("input").isDisabled(), true);
          assert.match(
            await field.locator("label").filter({ hasText: "Acrobatics" }).innerText(),
            /Selected/,
          );
          console.log("Creator smoke: granted and selected training labels verified");
        }
      }
    }
    await step(8);
    const preEquip = previewCharacter(choices, catalog);
    for (const item of preEquip.character.inventory.filter((item) =>
      /^(Chain Mail|Shield|Longsword)$/i.test(item.name),
    )) {
      await creator.getByLabel(`Equip ${item.name}`, { exact: true }).check();
      choices.equipment.push({
        itemId: item.id,
        quantity: item.quantity,
        equipped: true,
      });
      await settled();
    }
    const expected = previewCharacter(choices, catalog);
    assert.deepEqual(
      expected.issues,
      [],
      "A fully selected non-preset character compiles",
    );
    return expected;
}

// Use the real sheet for every regional opening, including nested loadout choices.
export async function fillLevelOneFighter(page,creator,name){
  const catalog=await page.evaluate(async()=>(await window.game.invoke("bootstrap")).data.content.characterOptions);
  const {choices,species,background}=fighterChoices(catalog,name);
  const step=index=>creator.locator(".creator-nav button").nth(index).click();
  await step(1);
  await creator.getByLabel("Starting class",{exact:true}).selectOption("fighter");
  await step(2);
  await creator.getByLabel("Species or lineage",{exact:true}).selectOption(species.id);
  await step(3);
  await creator.getByLabel("Background",{exact:true}).selectOption(background.id);
  await waitForPreview(page,creator);
  await finishFighter(page,creator,catalog,choices,step);
  await step(9);
  await waitForPreview(page,creator);
}

export async function runCreatorSmoke({
  executablePath,
  packaged = false,
  outputPrefix = packaged ? "packaged-creator" : "creator",
} = {}) {
  if (packaged && (!executablePath || process.env.SDND_CLOUD_TCP_ONLY === "1"))
    throw new Error(
      "Packaged creator verification requires a native executable and production singleton support.",
    );
  const out = path.join(root, "test-results");
  const data = await realpath(await mkdtemp(path.join(os.tmpdir(), "sdnd-creator-ui-")));
  await mkdir(out, { recursive: true });
  const env = { ...process.env, SDND_TEST_USER_DATA: data };
  delete env.SDND_TEST_PROVIDER;
  if (packaged) delete env.SDND_CLOUD_TCP_ONLY;
  const launch = () =>
    electron.launch({
      chromiumSandbox: true,
      ...(packaged ? { executablePath: path.resolve(executablePath) } : {}),
      args: [
        ...(!packaged
          ? [path.join(root, "scripts/electron-ui-harness.mjs")]
          : []),
        ...(process.platform === "linux" ? ["--disable-gpu"] : []),
        ...(process.env.SDND_CLOUD_TCP_ONLY === "1"
          ? ["--ozone-platform=headless"]
          : []),
      ],
      env,
      timeout: 30000,
    });
  let app;
  let metadata;
  let page;
  let phase = "launch";
  const mark = value => { phase = value; console.log(`Creator smoke: ${value}`); };
  const watchdog=setTimeout(()=>{console.error(`Creator smoke exceeded its ten-minute deadline during ${phase}`);app?.process()?.kill('SIGKILL');},600000);
  watchdog.unref();
  const closeApp=async()=>{
    const current=app;if(!current)return;
    let timer;
    try{await Promise.race([current.close(),new Promise((_,reject)=>{timer=setTimeout(()=>{current.process()?.kill('SIGKILL');reject(new Error(`Creator smoke application close timed out during ${phase}`));},10000);})]);}
    finally{clearTimeout(timer);if(app===current)app=null;}
  };
  try {
    app = await launch();
    page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(30000);
    mark("first-run creator");
    metadata = await app.evaluate(({ app, BrowserWindow }) => {
      const prefs =
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {
        isPackaged: app.isPackaged,
        appPath: app.getAppPath(),
        chromiumSandboxDisabled: app.commandLine.hasSwitch("no-sandbox"),
        sandbox: prefs.sandbox,
        contextIsolation: prefs.contextIsolation,
        nodeIntegration: prefs.nodeIntegration,
      };
    });
    assert.equal(metadata.chromiumSandboxDisabled, false);
    assert.equal(metadata.sandbox, true);
    assert.equal(metadata.contextIsolation, true);
    assert.equal(metadata.nodeIntegration, false);
    if (packaged) {
      assert.equal(metadata.isPackaged, true);
      assert.equal(path.basename(metadata.appPath), "app.asar");
    }
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.waitForFunction(() => !!window.game);
    const actualBootstrap = await page.evaluate(() =>
      window.game.invoke("bootstrap"),
    );
    assert.equal(actualBootstrap.ok, true);
    const catalog = actualBootstrap.data.content.characterOptions;
    const {choices,species,background}=fighterChoices(catalog);

    await page
      .getByRole("button", { name: "Begin a campaign", exact: true })
      .click();
    const creator = page.locator(".character-creator");
    const rules = page.locator(".creation-rules");
    await rules.locator("summary").click();
    assert.equal(await rules.locator(".homebrew-master input").isChecked(), false, "New campaigns default to standard 2014 rules");
    assert.equal(await rules.locator(".homebrew-options input").count(), 3, "Three source-backed homebrew options are selectable");
    await rules.locator(".homebrew-master input").check();
    assert.equal(await rules.locator(".homebrew-options input:checked").count(), 3);
    await rules.locator(".homebrew-options input").nth(2).uncheck();
    assert.match(await rules.locator('[role="status"]').innerText(), /Custom house rules/);
    await rules.locator(".homebrew-options input").nth(2).check();
    await rules.locator(".homebrew-enrollment input").check();
    await rules.locator("summary").click();
    const step = async (index) => {
      mark(`initial character step ${index}`);
      await creator.locator(".creator-nav button").nth(index).click();
    };
    const settled=()=>waitForPreview(page,creator);
    await creator
      .getByLabel("Campaign name", { exact: true })
      .fill("UI custom character verification");
    await creator
      .getByLabel("Character name", { exact: true })
      .fill(choices.name);
    await creator.locator('[data-origin="orath"]').click();
    await creator.getByLabel("Pronouns", { exact: true }).fill("she/her");
    choices.details.pronouns = "she/her";
    await step(9);
    assert.equal(
      await creator
        .getByRole("button", { name: "Create campaign", exact: true })
        .isDisabled(),
      true,
      "Incomplete character cannot be created",
    );
    await step(1);
    await creator
      .getByLabel("Starting class", { exact: true })
      .selectOption("fighter");
    assert.equal(await creator.getByLabel("Levels in Fighter").count(),0);
    assert.equal(await creator.getByLabel("Subclass for Fighter").count(),0);
    await step(2);
    const speciesOptions = await creator
      .getByLabel("Species or lineage", { exact: true })
      .locator("option")
      .allTextContents();
    assert.ok(
      speciesOptions.length > 100,
      "Full species catalogue is available",
    );
    assert.ok(
      !speciesOptions.some((name) =>
        /changeling|aarakocra|fairy|owlin|winged|protector/i.test(name),
      ),
      "Banned species variants never appear",
    );
    await creator
      .getByLabel("Search species or lineage", { exact: true })
      .fill("mountain");
    await creator
      .getByLabel("Species or lineage", { exact: true })
      .selectOption(species.id);
    await step(3);
    await creator
      .getByLabel("Background", { exact: true })
      .selectOption(background.id);
    await step(4);
    assert.equal(
      await creator
        .getByLabel("Ability score method", { exact: true })
        .inputValue(),
      "standard-array",
    );
    await creator
      .getByLabel("Ability score method", { exact: true })
      .selectOption("point-buy");
    assert.match(
      await creator.locator(".creator-step-scroll").innerText(),
      /Points used: 27 \/ 27/,
    );
    await creator
      .getByLabel("Ability score method", { exact: true })
      .selectOption("standard-array");
    assert.equal(await creator.getByLabel("Hit points after first level").count(),0);
    await step(0);
    assert.equal(
      await creator.getByLabel("Character name", { exact: true }).inputValue(),
      choices.name,
      "Moving steps retains identity",
    );
    await step(2);
    assert.equal(
      await creator
        .getByLabel("Species or lineage", { exact: true })
        .inputValue(),
      species.id,
      "Moving steps retains species",
    );
    await settled();
    const expected=await finishFighter(page,creator,catalog,choices,step);
    await step(9);
    await settled();
    await creator.getByLabel(/I approve this beginning/).check();
    assert.equal(
      await creator
        .getByRole("button", { name: "Create campaign", exact: true })
        .isEnabled(),
      true,
    );
    for (const viewport of [
      { width: 1400, height: 1000 },
      { width: 1366, height: 768 },
      { width: 780, height: 700 },
    ]) {
      await page.setViewportSize(viewport);
      const button = await creator
        .getByRole("button", { name: "Create campaign", exact: true })
        .boundingBox();
      assert.ok(
        button &&
          button.y >= 0 &&
          button.y + button.height <= viewport.height &&
          button.x >= 0 &&
          button.x + button.width <= viewport.width,
        "Creation actions stay visible at desktop and laptop sizes",
      );
      if (viewport.width === 1366)
        await page.screenshot({
          path: path.join(out, `${outputPrefix}-laptop-review.png`),
        });
    }
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.screenshot({
      path: path.join(out, `${outputPrefix}-review.png`),
      fullPage: true,
    });
    mark("create compiled custom character");
    await creator
      .getByRole("button", { name: "Create campaign", exact: true })
      .click();
    await page
      .getByRole("heading", { name: choices.name, exact: true })
      .first()
      .waitFor();
    let state = (await page.evaluate(() => window.game.invoke("bootstrap")))
      .data.view;
    assert.equal(state.character.ancestry, species.name);
    assert.equal(state.character.level, 1);
    assert.equal(state.introduction.id,"orath");
    assert.equal(state.character.abilities.str, 17);
    assert.equal(state.character.abilities.con, 15);
    assert.equal(state.character.hp.max, expected.character.hp.max);
    assert.equal(state.character.ac, expected.character.ac);
    assert.equal(
      state.character.inventory.find((item) => item.name === "Longsword")
        ?.equipped,
      true,
    );
    assert.equal(state.rules.homebrew.preset, "campaign-homebrew");
    assert.equal(state.character.homebrew.martialEnrolled, true);
    assert.ok(state.character.resources.find((resource) => resource.id === "martialPoints")?.max > 0);
    assert.equal(state.revision, 0);
    assert.equal(state.transcript.length, 0);
    const expectedCharacter = structuredClone(state.character);
    const expectedClock = structuredClone(state.clock);
    const backup = path.join(data, "custom-character.sdndsave");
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
    mark("review and apply prospective house rules");
    const settingsRules = page.locator(".homebrew-settings");
    await settingsRules.locator(".homebrew-options input").nth(1).uncheck();
    await settingsRules.getByRole("button", { name: "Review rule changes", exact: true }).click();
    await settingsRules.getByRole("region", { name: "Rule change review" }).waitFor();
    let beforeApply = (await page.evaluate(() => window.game.invoke("bootstrap"))).data.view;
    assert.equal(beforeApply.rules.homebrew.dawnToLongRest, true, "Review alone changes no rule");
    assert.equal(beforeApply.revision, 0);
    await settingsRules.getByRole("button", { name: "Cancel rule review", exact: true }).click();
    await settingsRules.getByRole("button", { name: "Review rule changes", exact: true }).click();
    await settingsRules.getByRole("button", { name: "Apply reviewed rules", exact: true }).click();
    await page.getByText("House rules updated for future actions. Current resources are preserved.", { exact: true }).waitFor();
    beforeApply = (await page.evaluate(() => window.game.invoke("bootstrap"))).data.view;
    assert.equal(beforeApply.rules.homebrew.restRecovery, false);
    assert.equal(beforeApply.rules.homebrew.weightedRests, false);
    assert.equal(beforeApply.rules.homebrew.dawnToLongRest, false);
    assert.equal(beforeApply.rules.homebrew.speciesLongToShortRest, false);
    assert.equal(beforeApply.revision, 1);
    assert.deepEqual(beforeApply.character, expectedCharacter, "Applying a rule change does not refill or rewrite actor resources");
    assert.deepEqual(beforeApply.clock, expectedClock, "Applying a rule change does not advance fictional time");
    mark("export and import custom character");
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
    state = (await page.evaluate(() => window.game.invoke("bootstrap"))).data
      .view;
    assert.deepEqual(state.character, expectedCharacter);
    const savedId = state.id;
    mark("restart custom character");
    await closeApp();
    app = await launch();
    page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(30000);
    await page.waitForFunction(() => !!window.game);
    state = (await page.evaluate(() => window.game.invoke("bootstrap"))).data
      .view;
    assert.equal(state.id, savedId);
    assert.deepEqual(state.character, expectedCharacter);
    assert.equal(state.rules.homebrew.preset, "custom");
    assert.equal(state.rules.homebrew.dawnToLongRest, false);
    assert.equal(state.character.homebrew.martialEnrolled, true);
    assert.ok(state.character.resources.find((resource) => resource.id === "martialPoints")?.max > 0);
    assert.equal(state.revision, 1);
    await page
      .getByRole("button", { name: "New campaign", exact: true })
      .click();
    const advanced = page.locator(".character-creator");
    const advancedStep = async (index) => {
      mark(`advanced draft step ${index}`);
      await advanced.locator(".creator-nav button").nth(index).click();
    };
    await advancedStep(1);
    await advanced
      .getByLabel("Starting class", { exact: true })
      .selectOption("wizard");
    assert.equal(await advanced.getByLabel("Levels in Wizard").count(),0);
    assert.equal(await advanced.getByRole("button",{name:"Add another class"}).count(),0);
    await advancedStep(2);
    await advanced
      .getByLabel("Species or lineage", { exact: true })
      .selectOption(species.id);
    await advanced
      .getByLabel("Customize my origin using Tasha’s optional rules")
      .check();
    await advancedStep(5);
    await advanced.locator('[data-choice-group^="origin."]').first().waitFor();
    assert.ok(
      (await advanced.locator('[data-choice-group^="origin."]').count()) > 1,
      "Tasha origin shows explicit proficiency and language replacements",
    );
    await advancedStep(2);
    await advanced
      .getByLabel("Customize my origin using Tasha’s optional rules")
      .uncheck();
    await advancedStep(3);
    await advanced
      .getByLabel("Background", { exact: true })
      .selectOption("custom-background-phb");
    await advanced
      .locator('[data-choice-group="background.custom-feature"]')
      .waitFor();
    assert.equal(
      await advanced
        .locator(
          '[data-choice-group="background.custom-feature"] input[type="checkbox"]',
        )
        .count(),
      catalog.backgrounds.length - 1,
    );
    await advancedStep(5);
    await advanced
      .locator('[data-choice-group="background.skill.0"]')
      .waitFor();
    assert.equal(
      await advanced
        .locator(
          '[data-choice-group="background.skill.0"] input[type="checkbox"]',
        )
        .count(),
      18,
    );
    assert.ok(
      (await advanced
        .locator(
          '[data-choice-group="background.tool-language"] input[type="checkbox"]',
        )
        .count()) > 20,
    );
    await advancedStep(7);
    const cantrips = advanced.locator('[data-choice-title="Wizard cantrips"]');
    const spellbook = advanced.locator(
      '[data-choice-title="Wizard spellbook"]',
    );
    await cantrips.waitFor();
    for (const pool of [cantrips, spellbook]) {
      const selectedNames = new Set();
      let picked = 0;
      for (const option of await pool.locator("input[data-option-id]").all()) {
        const id = await option.getAttribute("data-option-id");
        const spell = catalog.spells.find((row) => row.id === id);
        if (selectedNames.has(spell.name)) continue;
        await option.check();
        selectedNames.add(spell.name);
        if (++picked === (pool === cantrips ? 3 : 6)) break;
      }
    }
    await advancedStep(4);
    await advancedStep(7);
    assert.equal(await cantrips.locator("input:checked").count(), 3);
    assert.equal(await spellbook.locator("input:checked").count(), 6);
    await advancedStep(1);
    assert.equal(await advanced.getByLabel("Starting class", {exact:true}).inputValue(),"wizard");
    await advanced.getByLabel("Starting class",{exact:true}).selectOption("sorcerer");
    await advanced.getByLabel("Subclass for Sorcerer",{exact:true}).selectOption({index:1});
    const selectedSubclass=await advanced.getByLabel("Subclass for Sorcerer",{exact:true}).inputValue();
    assert.ok(selectedSubclass);
    await advancedStep(2);
    await advancedStep(1);
    assert.equal(await advanced.getByLabel("Subclass for Sorcerer",{exact:true}).inputValue(),selectedSubclass);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    const afterDraft = (
      await page.evaluate(() => window.game.invoke("bootstrap"))
    ).data;
    assert.equal(
      afterDraft.campaigns.length,
      2,
      "Discarding an advanced draft creates no campaign",
    );
    assert.equal(afterDraft.view.id, savedId);
    assert.deepEqual(afterDraft.view.character, expectedCharacter);
    await writeFile(
      path.join(out, `${outputPrefix}-ui-smoke.json`),
      JSON.stringify(
        {
          status: "passed",
          packaged,
          syntheticFixture: true,
          realAccount: false,
          realGameplay: false,
          productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1",
          metadata,
          checks: [
            "custom creator is default",
            "three independent homebrew options with grouped rest and recharge and explicit Martial Points enrollment",
            "prospective rule review/cancel/apply preserves actor resources and clock",
            "incomplete build cannot create",
            "full species catalogue and banned-variant exclusion",
            "selections survive navigation",
            "source-specific class, subclass, species and background",
            "required training, fighting style and nested package choices",
            "explicit equipment activation",
            "privileged compiled stats",
            "no gameplay event at creation",
            "exact custom-character export/import/restart",
            "maximum first-level hit points and point-buy controls",
            "PHB custom background source, equipment package and combined training selectors",
            "explicit Tasha custom-origin proficiency replacement controls",
            "level 1 subclass and separate spellbook/cantrip selections retain choices without changing a saved campaign",
          ],
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS: custom 2014 character built through UI, compiled, exported, restored and reopened unchanged.",
    );
  } catch (error) {
    if (page && !page.isClosed())
      await page
        .screenshot({ path: path.join(out, `${outputPrefix}-failure.png`) })
        .catch(() => {});
    await writeFile(
      path.join(out, `${outputPrefix}-ui-smoke.json`),
      JSON.stringify(
        {
          status: "failed",
          packaged,
          realAccount: false,
          realGameplay: false,
          metadata,
          phase,
          error: error.message,
          dataDirectory: data,
        },
        null,
        2,
      ),
    );
    throw error;
  } finally {
    clearTimeout(watchdog);
    if (app) await closeApp();
  }
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await runCreatorSmoke();
