import {_electron as electron} from 'playwright';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const data=realpathSync.native(mkdtempSync(join(tmpdir(),'sdnd-solo-play-')));
const env={...process.env,SDND_TEST_USER_DATA:data};
delete env.SDND_TEST_PROVIDER;
const executablePath=process.argv[2];
let app;
try{
  app=await electron.launch({chromiumSandbox:true,env,...(executablePath?
    {executablePath:resolve(executablePath),args:[]}:{args:[resolve('scripts/electron-ui-harness.mjs')]}),timeout:35000});
  const page=await app.firstWindow();
  page.setDefaultTimeout(14000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const button=name=>page.getByRole('button',{name,exact:true});
  await button('Quick start').click();
  await page.locator('.quick-grid').first().getByRole('button').first().click();
  await page.locator('.quick-grid').last().getByRole('button').first().click();
  await page.locator('.quick-start').getByLabel("Character name").fill("Test Rowan");
  if(process.env.SDND_SMOKE_OUTPUT)await page.screenshot({path:join(process.env.SDND_SMOKE_OUTPUT,'quick.png')});
  await button('Review character & opening').click();
  assert.ok(await button('Create campaign').isDisabled());
  await page.getByLabel(/I approve this beginning/).check();
  await button('Create campaign').click();
  await page.locator('article.opening').waitFor();
  await button('Catch up · local').click();
  const state=async()=>page.evaluate(async()=> (await window.game.invoke('bootstrap')).data.view);
  const initial=await state();
  assert.equal(initial.revision,0);
  assert.equal(initial.character.name,'Test Rowan');
  assert.equal(initial.character.ac,19);
  assert.equal(initial.character.classLevels.fighter,1);
  assert.ok((await page.locator('.catch-up').textContent()).includes(initial.pendingDecision));
  await button('Ask without acting').click();
  await button('Downtime').click();
  await button('Where could I spend a quiet evening with a companion?').click();
  assert.match(await page.locator('#chat-input').inputValue(),/^OOC: Where/);
  await button('Ask without acting').click();
  assert.ok(await button('Where could I spend a quiet evening with a companion?').isDisabled());
  if(process.env.SDND_SMOKE_OUTPUT)await page.screenshot({path:join(process.env.SDND_SMOKE_OUTPUT,'scene.png')});
  await page.locator('#chat-input').fill('');
  await button('Side stories').click();
  await button('I look for a friendly game at a tavern.').click();
  assert.equal(await page.locator('#chat-input').inputValue(),'I look for a friendly game at a tavern.');
  const final=await state();
  assert.equal(final.revision,0);
  assert.deepEqual(final.clock,initial.clock);
  assert.deepEqual(final.transcript,initial.transcript);
  assert.deepEqual(errors,[]);
  console.log('Quick start, approval, local recap, draft protection and unchanged save passed');
}finally{
  await app?.close();
  if(basename(data).startsWith('sdnd-solo-play-')&&realpathSync.native(join(data,'..'))===realpathSync.native(tmpdir()))
    rmSync(data,{recursive:true,force:true,maxRetries:5});
}