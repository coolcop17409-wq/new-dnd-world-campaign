// Test-only. Exercise recovery and the original North Quay gameplay using
// a portable save, without exposing any legacy choices in the new creator.
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,dirname,join} from 'node:path';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';

export async function importLegacySave(app,page,options){
  await page.waitForFunction(()=>!!window.game);
  // Electron expands Windows short paths (RUNNER~1), while TMP can retain
  // the alias. Resolve both sides with the same OS path implementation.
  const profile=realpathSync.native(await app.evaluate(({app})=>app.getPath('userData')));
  assert.equal(dirname(profile),realpathSync.native(tmpdir()));
  assert.match(basename(profile),/^sdnd-/);
  const folder=await page.evaluate(async()=>(await window.game.invoke('bootstrap')).data.saveFolder);
  assert.equal(realpathSync.native(folder),join(profile,'campaigns'));
  const dir=mkdtempSync(join(tmpdir(),'sdnd-legacy-ui-'));
  try{
    const path=join(dir,'legacy.sdndsave');
    const store=new CampaignStore(join(dir,'campaigns'));
    try{
      const service=new GameService({store,content:loadBundledContent()});
      const {id}=service.createCampaign({starterId:'fighter',...options});
      store.exportCampaign(id,path);
    }finally{store.close();}
    await app.evaluate(({dialog},file)=>{
      const original=dialog.showOpenDialog;
      dialog.showOpenDialog=async()=>{
        dialog.showOpenDialog=original;
        return {canceled:false,filePaths:[file]};
      };
    },path);
    const imported=await page.evaluate(()=>window.game.invoke('importCampaign'));
    assert.equal(imported.ok,true,JSON.stringify(imported.error));
    assert.equal(imported.data.view.delegateDice,options.delegateDice??false);
    await page.reload();
    await page.getByRole('heading',{name:options.characterName,exact:true}).first().waitFor();
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:5});}
}
