// Real renderer, IPC, SQLite and local rules. Model and connection are fixtures.
import {_electron as electron} from 'playwright';
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {makeExercise,decline} from '../tests/fixtures/recovery.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=realpathSync.native(mkdtempSync(join(tmpdir(),'sdnd-ui-integrity-')));
const saveFolder=join(data,'campaigns');
const store=new CampaignStore(saveFolder),game=new GameService({store,content:loadBundledContent(),conversationMode:'open'});
const id=await makeExercise(game),battle=await makeExercise(game,true),before=store.load(battle);
store.close();
let app,page;
async function launch(mode){
  writeFileSync(join(data,'preferences.json'),JSON.stringify({saveFolder,lastCampaignId:mode==='map'?battle:id,model:mode==='fault'?'synthetic':null}));
  app=await electron.launch({chromiumSandbox:true,args:[join(root,'scripts/recovery-ui-harness.mjs')],
    env:{...process.env,SDND_TEST_USER_DATA:data,SDND_REVIEW:mode},timeout:35000});
  page=await app.firstWindow();page.setDefaultTimeout(12000);
  await page.locator('#chat-input').waitFor();
}
const tab=name=>page.locator('.panel-tabs').getByRole('button',{name,exact:true}).click();
const inspect=fn=>{const s=new CampaignStore(saveFolder,{readOnly:true});try{return fn(s);}finally{s.close();}};
try{
 await launch('offline');
 await page.locator('#chat-input').fill(decline);
 assert.equal(await page.locator('.send-button').isDisabled(),true);
 await page.locator('#chat-input').press('Enter');
 assert.equal(await page.locator('#chat-input').inputValue(),decline);
 assert.equal(inspect(s=>s.pending(id).length),0);
 await tab('Actions');await page.getByRole('button',{name:'Details for Second Wind'}).waitFor();
 console.log('A18 offline composer blocked, draft and reference panel available');
 await app.close();app=null;
 await launch('fault');
 const input=page.locator('#chat-input');
 await input.fill(decline);await page.locator('.send-button').click();
 await page.locator('.save-status').filter({hasText:'Not saved'}).waitFor();
 assert.equal(await input.inputValue(),decline);assert.ok(await input.isEditable());
 assert.equal(inspect(s=>s.pending(id).length),0);
 assert.equal(inspect(s=>s.load(id).known.quests.find(q=>q.id==='escort').status),'offered');
 console.log('A20 first write rejected, message editable with Not saved');
 await input.press('Enter');
 await page.locator('.save-status').filter({hasText:'Saved locally'}).waitFor();
 await page.locator('.reply-grid td').filter({hasText:'Declined'}).waitFor();
 assert.equal(await input.inputValue(),'');
 inspect(s=>{
   assert.equal(s.load(id).known.quests.find(q=>q.id==='escort').status,'declined');
   assert.equal(s.history(id).filter(r=>r.content===decline).length,1);
   assert.equal(s.history(id).length,4);assert.equal(s.events(id).length,2);
 });
 console.log('A20 one decline and one reply, no pending lock. Markdown rendered as table');
 await app.close();app=null;
 await launch('map');await tab('Actions');
 const card=page.getByRole('button',{name:'Details for Second Wind'});
 assert.match(await card.innerText(),/Unavailable/i);assert.match(await card.innerText(),/No bonus action/i);
 await tab('Scene map');
 await page.getByRole('button',{name:'Zoom in'}).last().click();
 await page.getByRole('button',{name:'Add map note'}).click();
 await page.locator('.map-canvas').last().click({position:{x:164,y:108}});
 await page.getByLabel('Map note',{exact:true}).fill('Check the paving');
 await page.getByRole('button',{name:'Save map note'}).click();
 await page.getByText('Check the paving',{exact:true}).waitFor();
 await page.waitForFunction(async()=>{const b=await window.game.invoke('bootstrap');return b.data.view.preferences.sceneMap?.zoom>1;});
 await app.close();app=null;
 await launch('map');await tab('Scene map');
 await page.getByText('Check the paving',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Remove map note 1'}).click();
 await page.getByText('Check the paving',{exact:true}).waitFor({state:'hidden'});
 inspect(s=>{assert.deepEqual(s.load(battle),before);assert.deepEqual(s.preferences(battle).battleNotes,[]);});
 console.log('A13 A15 unavailable reason correct. Zoom, annotation, reopen and removal preserved play');
} catch(e){
 if(page&&!page.isClosed())console.log(await page.locator('.banner,.save-status,[data-testid="pending-response"]').allTextContents().catch(()=>[]));
 throw e;
} finally{
 if(app)await app.close();
 if(dirname(data)===realpathSync.native(tmpdir())&&basename(data).startsWith('sdnd-ui-integrity-'))rmSync(data,{recursive:true,force:true});
}
