import assert from "node:assert/strict";

const gameplayControl =
  /^(?:choose action|submit this intention|record\s*&\s*resume|cast(?:\s|$)|give(?:\s|$)|pay(?:\s|$)|equip(?:\s|$)|unequip(?:\s|$)|attack(?:\s|$)|roll(?:\s|$)|travel(?:\s|$)|go there(?:\s|$)|take (?:a )?(?:short|long|overnight) rest|use(?: item| feature| action| this|$)|accept(?:\s|$)|decline(?:\s|$)|claim(?:\s|$)|prepare(?:\s|$)|unprepare(?:\s|$)|new note|save note|delete note|archive note|include (?:note )?in chat)/i;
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
    `${context} must contain reference controls, not gameplay or note-editing controls`,
  );
  assert.equal(
    await container
      .locator(
        'textarea:not([readonly]):visible, input[type="number"]:visible, [contenteditable="true"]:visible',
      )
      .count(),
    0,
    `${context} must not expose editable gameplay or note fields`,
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
  for (const panel of [
    "Inventory",
    "Spells & features",
    "Actions",
    "Atlas",
    "Notes & journal",
    "Scene map",
    "Character",
  ]) {
    await page.getByRole("button", { name: panel, exact: true }).click();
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
