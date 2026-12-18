import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {GameService} from '../src/game.mjs';

const data=realpathSync(mkdtempSync(join(tmpdir(),'sdnd-review-ui-')));
const saveFolder=join(data,'saves');
const store=new CampaignStore(saveFolder);
const service=new GameService({store,content:loadBundledContent()});
const id=service.createCampaign({name:'Review fixture',characterName:'Meri',starterId:'fighter'}).id;
const original=store.load(id);
store.close();
writeFileSync(join(data,'preferences.json'),JSON.stringify({lastCampaignId:id,saveFolder,model:'fixture-thinking'}));
const executablePath=process.argv[2];
const app=await electron.launch({chromiumSandbox:true,executablePath,args:executablePath?[]:[fileURLToPath(new URL('electron-ui-harness.mjs',import.meta.url))],
  env:{...process.env,SDND_TEST_USER_DATA:data,SDND_TEST_PROVIDER:'model-settings'}});
try{
  const page=await app.firstWindow();
  await page.getByRole('button',{name:'Settings and backups'}).first().click({timeout:20000});
  const panel=page.getByRole('region',{name:'Campaign automation'});
  await panel.getByText('Last local check',{exact:false}).waitFor({timeout:10000});
  assert.equal(await panel.locator('tbody tr').count(),5);
  await panel.getByText('Recheck locally').click();
  if(executablePath){
    assert.equal(await panel.getByText('Allow background AI for this save').isDisabled(),true);
  }else{
    await panel.getByText('Turn off background AI').click({timeout:6000});
    await panel.getByText('Allow background AI for this save').click({timeout:6000});
    await panel.getByText('Turn off background AI').click({timeout:6000});
  }
  await panel.getByText('Allow background AI for this save').waitFor();
  assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  const check=new CampaignStore(saveFolder,{readOnly:true});
  assert.deepEqual(check.load(id),original);
  assert.equal(check.campaignWork(id).consent,executablePath?null:false);
  assert.equal(check.events(id).length,0);
  check.close();
  console.log('Campaign automation UI verified in a temporary campaign.');
}finally{
  await app.close();
  rmSync(data,{recursive:true,force:true});
}
