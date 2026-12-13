import assert from "node:assert/strict";

const gameplayControl =
  /^(?:choose action|submit this intention|record\s*&\s*resume|cast(?:\s|$)|give(?:\s|$)|pay(?:\s|$)|equip(?:\s|$)|unequip(?:\s|$)|attack(?:\s|$)|roll(?:\s|$)|travel(?:\s|$)|go there(?:\s|$)|take (?:a )?(?:short|long|overnight) rest|use(?: item| feature| action| this|$)|accept(?:\s|$)|decline(?:\s|$)|claim(?:\s|$)|prepare(?:\s|$)|unprepare(?:\s|$))/i;
export async function assertInformationalControls(container, context) {
  const labels = await container
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons
        .filter((button) => button.getClientRects().length)
        .map((button) =>
          (button.getAttribute("aria-label") || button.textContent || "")
            .replace(/\s+/g, " ")
            .trim(),
        ),
    );
  assert.deepEqual(
    labels.filter((label) => gameplayControl.test(label)),
    [],
    `${context} must contain reference controls, not gameplay controls`,
  );
  assert.equal(
    await container
      .locator(
        'textarea:not([readonly]):not(.private-notes textarea):visible, input[type="number"]:visible, [contenteditable="true"]:visible',
      )
      .count(),
    0,
    `${context} must not expose editable gameplay fields`,
  );
}
export async function assertReferencePanelReadOnly(page, name) {
  await assertInformationalControls(
    page.locator(".reference-column .panel-content"),
    `${name} panel`,
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Submit this intention", exact: true })
      .count(),
    0,
    "The player must act through the conversation, not an intent form",
  );
  assert.equal(
    await page.locator(".proposed-actions button").count(),
    0,
    "Proposal execution controls must not accompany reference panels",
  );
}
export async function inspectReadOnlyWizard(page) {
  await page.getByRole("button", { name: "New campaign", exact: true }).click();
  await page.getByRole("button", { name: "Use a preset", exact: true }).click();
  const creation = page.locator(".creation-preset");
  await creation
    .getByLabel("Campaign name", { exact: true })
    .fill("TEST FIXTURE — read-only spell references");
  await creation
    .getByLabel("Character name", { exact: true })
    .fill("Reference Wizard");
  await creation.locator('input[type="radio"][value="wizard"]').check();
  await page
    .getByRole("button", { name: "Create campaign", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Reference Wizard", exact: true })
    .first()
    .waitFor();
  const baseline = (await page.evaluate(() => window.game.invoke("bootstrap")))
    .data.view;
  assert.ok(
    baseline.character.spells.length > 0,
    "Read-only spell controls are checked on a character who actually knows spells",
  );
  const sheet=page.locator(".reference-column .panel-content");
  const open=async name=>page.locator(".panel-tabs").getByRole("button",{name,exact:true}).click();
  async function setReference(name,enabled){
    const box=sheet.getByRole("checkbox",{name:"Show "+name+" in Actions",exact:true});
    await box.click();
    await page.waitForFunction(({name,enabled})=>{
      const control=[...document.querySelectorAll(".sheet-pin input")].find(c=>c.getAttribute("aria-label")==="Show "+name+" in Actions");
      return control&&!control.disabled&&control.checked===enabled;
    },{name,enabled});
  }
  await open("Actions");
  assert.equal(await sheet.locator('[data-reference]:not([data-reference="inherent"])').count(),0);
  assert.ok(await sheet.getByText("Dash",{exact:true}).isVisible());
  assert.equal(await sheet.locator(".combat-basics").count(),1);
  assert.ok(await sheet.locator(".combat-basics button").count()>=10);
  assert.equal(await sheet.getByText("Actions in combat",{exact:true}).count(),1);
  assert.doesNotMatch(await sheet.innerText(),/short rest|long rest|overnight|Dagger|Fire Bolt/i);
  await open("Inventory");
  assert.deepEqual(await sheet.locator(".sheet-section-name").evaluateAll(els=>els.map(e=>e.firstChild.textContent.trim())),["Equipment","Backpack"]);
  assert.equal(await sheet.locator(".sheet-group").first().locator("strong").first().innerText(),"Dagger");
  const filter=sheet.locator(".sheet-filters");
  await filter.getByRole("button",{name:"Backpack",exact:true}).click();
  assert.equal(await sheet.locator(".sheet-section-name").count(),1);
  assert.equal(await sheet.getByRole("checkbox",{name:"Show Dagger in Actions",exact:true}).count(),0);
  await sheet.locator(".sheet-bar").click();
  assert.equal(await sheet.locator(".inventory-card").count(),0);
  await filter.getByRole("button",{name:"All",exact:true}).click();
  await setReference("Dagger",true);
  await open("Spells & features");
  const headings=await sheet.locator(".sheet-section-name").evaluateAll(els=>els.map(e=>e.firstChild.textContent.trim()));
  assert.deepEqual(headings,["Cantrips","1st level","2nd level"]);
  for(const group of await sheet.locator(".sheet-group").all()){
    const names=await group.locator(".spell-heading strong").allTextContents();
    assert.deepEqual(names,names.slice().sort((a,b)=>a.localeCompare(b)));
  }
  await setReference("Shield",true);
  await sheet.getByRole("button",{name:"Features",exact:true}).click();
  assert.match(await sheet.innerText(),/School of Evocation/);
  await open("Actions");
  assert.deepEqual((await sheet.locator('[data-reference]:not([data-reference="inherent"]) strong').allTextContents()).sort(),["Dagger","Shield"]);
  await sheet.locator(".sheet-filters").getByText("Reactions",{exact:true}).click();
  assert.deepEqual(await sheet.locator('[data-reference] strong').allTextContents(),["Opportunity attack","Shield"]);
  await open("Inventory");
  await setReference("Dagger",false);
  await open("Spells & features");
  await setReference("Shield",false);
  await open("Actions");
  assert.equal(await sheet.locator('[data-reference]:not([data-reference="inherent"])').count(),0);
  for (const panel of [
    "Inventory",
    "Spells & features",
    "Actions",
    "Atlas",
    "Notes & quests",
    "Scene map",
    "Character",
  ]) {
    await open(panel);
    await assertReferencePanelReadOnly(page, panel);
    if (panel === "Spells & features") {
      assert.ok((await page.locator(".spell-card").count()) > 0);
      await page.locator(".spell-heading").first().click();
      await assertInformationalControls(
        page.getByRole("dialog"),
        "Spell reference dialog",
      );
      await page
        .getByRole("button", { name: "Close dialog", exact: true })
        .click();
    }
    const current = (await page.evaluate(() => window.game.invoke("bootstrap")))
      .data.view;
    for (const field of ["revision", "clock", "scene", "character", "known"])
      assert.deepEqual(
        current[field],
        baseline[field],
        `Reading ${panel} cannot change ${field}`,
      );
  }
}
