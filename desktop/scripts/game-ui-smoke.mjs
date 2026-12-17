import {importLegacySave} from "./legacy-ui-save.mjs";
import { _electron as electron } from "playwright";
import { assertReferencePanelReadOnly } from "./reference-panel-assertions.mjs";
import { mkdtemp, writeFile, readFile, mkdir, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fromSheet=process.argv.includes("--from-sheet");
const data = await realpath(await mkdtemp(path.join(os.tmpdir(), "sdnd-game-ui-fixture-")));
await writeFile(
  path.join(data, "preferences.json"),
  JSON.stringify({
    model: "test-fixture",
    speech:{engine:"cloud",vocabulary:"Orsaven"},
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
function savedGuardKnowledge(id) {
  const db = new DatabaseSync(path.join(data, "campaigns", "campaigns.sqlite"), {readOnly:true});
  try {
    const row = db.prepare("SELECT state_json FROM campaigns WHERE id=?").get(id);
    return JSON.parse(row.state_json).world.actors.find(a=>a.id==="quay-guard").knowledge;
  } finally { db.close(); }
}
try {
  await assertSandbox(app);
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1400, height: 900 });
  await importLegacySave(app,page,{name:'TEST FIXTURE — saved action',characterName:'Fixture Adventurer',delegateDice:true});
  const editor=page.getByLabel("Your action or dialogue");
  await editor.fill("I reach the desk");
  assert.ok(await page.evaluate(async()=>{
    const view=(await window.game.invoke("bootstrap")).data.view;
    try {await window.game.invoke("startDictation",{token:crypto.randomUUID(),campaignId:view.id});return false;}
    catch(e){return /microphone/.test(e.message);}
  }),"A script cannot start listening without a trusted gesture.");
  const mic=page.getByRole("button",{name:"Dictate message",exact:true});
  const migrated=(await page.evaluate(()=>window.game.invoke("audioStatus"))).data;
  assert.deepEqual(migrated.settings,{engine:"small.en",vocabulary:"Orsaven"});
  assert.equal(JSON.parse(await readFile(path.join(data,"preferences.json"),"utf8")).speech.engine,"small.en");
  await page.locator("#audio-settings").click();
  await page.locator("#speech-engine").waitFor();
  assert.equal(await page.locator("#speech-engine").inputValue(),"small.en");
  assert.equal(await page.locator('#speech-engine option[value="cloud"]').count(),0);
  assert.equal(await page.locator("#speech-vocabulary").inputValue(),"Orsaven");
  console.log("PASS: migrated the former account dictation preference to Whisper with spelling hints intact.");
  await page.locator("#save-speech").click();
  await page.getByText(/Saved. Use the microphone/).waitFor();
  await page.locator("#audio-enable-devices").click();
  await page.locator('.audio-devices select[aria-label="Audio input"] option').nth(1).waitFor({state:"attached",timeout:15000});
  await page.getByLabel("Audio input",{exact:true}).selectOption({index:1});
  const output=page.getByLabel("Audio output",{exact:true});
  if(await output.isEnabled()&&await output.locator("option").count()>1)await output.selectOption({index:1});
  await page.keyboard.press("Escape");
  await mic.waitFor({timeout:15000});
  const live=page.locator(".mic-active meter");
  await mic.click();
  await live.waitFor({timeout:15000});

  assert.equal(await editor.inputValue(),"I reach the desk");
  assert.ok(await page.locator(".composer .send-button").isDisabled());
  await page.keyboard.press("Escape");
  await mic.waitFor({timeout:15000});
  assert.equal(await editor.inputValue(),"I reach the desk");
  await editor.fill("I wait here");
  await editor.evaluate(el=>el.setSelectionRange(2,6));
  await mic.click();await live.waitFor({timeout:15000});
  await page.waitForTimeout(1500);
  await page.getByRole("button",{name:"Finish dictation"}).click();
  await mic.waitFor({timeout:15000});
  assert.equal(await editor.inputValue(),"I wait here");
  await page.getByRole("button",{name:"Retry recording"}).click();
  await mic.waitFor({timeout:15000});
  assert.equal(await editor.inputValue(),"I ask the clerk here");
  console.log("PASS: local retry reused the same audio without another microphone capture.");
  await page.getByRole("button",{name:"Play recording"}).waitFor();
  assert.equal((await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view.revision,0,"Dictation must not submit gameplay.");
  console.log("PASS: synthetic dictation requires a user click, cancels cleanly and inserts editable draft text only.");
  if(fromSheet){
    await editor.fill("I use");
    await page.getByRole("button",{name:"Spells & features",exact:true}).click();
    await page.getByRole("button",{name:"Features",exact:true}).click();
    await page.getByRole("button",{name:"Details for Second Wind",exact:true}).first().click();
    await page.getByRole("button",{name:"Add to chat draft",exact:true}).click();
    assert.equal(await editor.inputValue(),"I use Second Wind");
    const unsent=(await page.evaluate(()=>window.game.invoke("bootstrap"))).data.view;
    assert.equal(unsent.revision,0);
    assert.equal(unsent.character.resources.find(r=>r.id==="secondWind").current,1);
  }else await editor.fill("I use Second Wind");
  assert.equal(await page.getByRole("button",{name:"Play recording"}).count(),0);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.locator('.streaming [data-phase="composing"]').waitFor();
  assert.doesNotMatch(await page.locator('.streaming').innerText(), /TEST FIXTURE/,
    'The provider draft must remain private until verification');
  const promptGap=()=>page.evaluate(()=>document.querySelector('.message.player').getBoundingClientRect().top-document.querySelector('.conversation').getBoundingClientRect().top);
  assert.ok(Math.abs(await promptGap()-14)<3,'Begin at the submitted player message');
  await page.locator('.streaming').evaluate(el=>{el.style.minHeight='1500px';});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.ok(Math.abs(await promptGap()-14)<3,'Growth must not pull the reader to the bottom');
  await page.locator('.streaming').evaluate(el=>el.style.minHeight='');
  const provisional=(await page.evaluate(()=>window.game.invoke('bootstrap'))).data.view;
  assert.equal(provisional.revision,0,'A streamed draft must not commit staged resources.');
  assert.equal(provisional.character.resources.find(r=>r.id==='secondWind').current,1);
  await page.getByRole('button',{name:'Stop response',exact:true}).click();
  await page.getByRole('button',{name:'Retry response',exact:true}).waitFor();
  await page.locator('.streaming').waitFor({state:'hidden'});
  const stopped=(await page.evaluate(()=>window.game.invoke('bootstrap'))).data.view;
  assert.equal(stopped.revision,0);
  assert.equal(stopped.character.resources.find(r=>r.id==='secondWind').current,1);
  assert.equal(stopped.pending.length,1);
  const requestId=stopped.pending[0].requestId;
  const priorKnowledge=savedGuardKnowledge(stopped.id);
  assert.equal(typeof priorKnowledge,'string');
  await page.getByRole('button',{name:'Retry response',exact:true}).click();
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
  // Typing should leave accepted message text mounted, preserving selection.
  const savedText = await page.locator('.message.dm:not(.streaming) .message-body').first()
    .evaluateHandle(body => body.firstChild);
  await editor.fill('An unsent edit');
  assert.equal(await savedText.evaluate(node => node?.isConnected),true,'Draft edits must not remount chat history');
  await editor.fill('');
  await savedText.dispose();
  assert.ok(state.transcript.every(row=>row.requestId===requestId),'Retry retains the same original request.');
  assert.equal(state.pending.length, 0);
  assert.ok(!JSON.stringify(state).includes('The brass latch needs replacing.'));
  for (const name of [
    "Inventory",
    "Spells & features",
    "Actions",
    "Atlas",
    "Notes & quests",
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
  await page.getByRole('button',{name:'Notes & quests',exact:true}).click();
  await page.getByRole('button',{name:'Past play',exact:true}).click();
  await page.locator('.journal-turn-card summary').click();
  assert.match(await page.locator('.journal-turn-card').innerText(),/Second Wind/);
  await page.getByRole('button',{name:'Close dialog',exact:true}).click();
  await page.getByRole('button',{name:'Character',exact:true}).click();
  const diagnostics = path.join(data, 'dm-diagnostics.json');
  const photo=path.join(data,'synthetic-private.png');
  await writeFile(photo,Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64"));
  await app.evaluate(({dialog},paths)=>{
    dialog.showSaveDialog=async()=>({canceled:false,filePath:paths.diagnostics});
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[paths.photo]});
  },{diagnostics,photo});
  await page.getByRole('button',{name:'Settings and backups',exact:true}).click();
  await page.getByRole('button',{name:'Export DM diagnostics',exact:true}).click();
  await page.getByText('Redacted DM diagnostics saved.',{exact:true}).waitFor();
  const raw=await readFile(diagnostics,'utf8'), report=JSON.parse(raw);
  assert.equal(report.turns.length,1);
  assert.equal(report.turns[0].gameplayEvent,true);
  const timing=report.turns[0].timing;
  assert.equal(timing.attempts,2);
  assert.ok(Number.isInteger(timing.firstMeaningfulTextMs));
  assert.ok(timing.verifiedCompletionMs>=timing.firstMeaningfulTextMs);
  assert.ok(Number.isInteger(timing.imageToolMs));
  assert.equal(report.turns[0].transcriptMessages,2);
  // Stop interrupts the first draft before a provider receipt is written.
  // Retry reuses the tools. North Quay has an exact scene reference, so
  // neither a visual correction nor a second narration is needed.
  const {modelCalls,visuals,errors}=report.turns[0];
  assert.equal(modelCalls.length,2,'One saved tool round and one completed narration');
  assert.ok(modelCalls.every(r=>r.bytes>0&&r.ms>=0));
  assert.deepEqual(errors,[]);
  assert.equal(visuals.attached,1);
  assert.equal(visuals.corrections,0);
  assert.equal(visuals.unavailable,0);
  assert.equal(visuals.searches.length,0);
  const reply=state.transcript.at(-1);
  assert.equal(reply.visuals.length,1);
  const [picture]=reply.visuals;
  assert.deepEqual(picture.subjects,[{kind:'scene',id:state.scene.id,label:state.scene.name}]);
  assert.equal(picture.referenceOnly,true);
  assert.equal(picture.url,'sdnd://app/media/'+picture.sha256);
  assert.ok(!raw.includes('brass latch')&&!raw.includes('TEST FIXTURE')&&!raw.includes(requestId));
  await page.getByRole('button',{name:'Add portrait',exact:true}).click();
  await page.getByText('Approved portrait saved with this campaign.',{exact:true}).waitFor();
  await page.getByRole("button",{ name:"Close dialog",exact:true }).click();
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
  const audio=(await resumed.evaluate(()=>window.game.invoke("audioStatus"))).data;
  assert.equal(audio.settings.engine,"small.en");
  assert.equal(
    recovered.character.resources.find((r) => r.id === "secondWind").current,
    0,
  );
  assert.equal(recovered.transcript.length, 2);
  assert.deepEqual(recovered.transcript.at(-1).visuals,reply.visuals,'Restart preserves the attached scene');
  const knowledge=savedGuardKnowledge(recovered.id);
  assert.equal(knowledge.length,2);
  assert.equal(knowledge[0],priorKnowledge);
  assert.equal(knowledge[1].text,'The brass latch needs replacing.');
  assert.equal(knowledge[1].provenance.requestId,requestId);
  assert.ok(!JSON.stringify(recovered).includes(knowledge[1].text));
  await writeFile(
    path.join(root, "test-results", fromSheet?"sheet-ui-smoke.json":"game-ui-smoke.json"),
    JSON.stringify(
      {
        syntheticProvider: true,
        realAccount: false,
        realGameplay: false,
        productionSingletonObserved: process.env.SDND_CLOUD_TCP_ONLY !== "1",
        checks: [
          "redacted local diagnostics and approved raster portrait import without gameplay changes",
          "former account dictation setting migrated to Whisper, failed transcription retried with identical bytes and no new microphone access",
          "synthetic dictation through real preload and IPC, trusted gesture required, Escape discards, Done inserts into editable draft without a gameplay event",
          fromSheet?"sheet draft sent as ordinary chat through UI IPC":"explicit typed action through UI IPC",
          "genuine saved dice via runtime",
          "single resource spend",
          "two saved model rounds after retry and one automatic scene illustration retained across restart",
          "Retry preserves the prepared NPC's original knowledge and appends one private dialogue record across restart",
          "real draft deltas before completion; Stop preserves pending request and accepted resources; Retry resumes once",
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
