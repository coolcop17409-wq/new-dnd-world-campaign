import {_electron as electron} from 'playwright';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {fillLevelOneFighter} from './creator-ui-smoke.mjs';

const data=realpathSync.native(mkdtempSync(join(tmpdir(),'sdnd-first-adventures-')));
const executablePath=process.argv[2];
const env={...process.env,SDND_TEST_USER_DATA:data};
delete env.SDND_TEST_PROVIDER;
const launch=()=>electron.launch({chromiumSandbox:true,env,...(executablePath?
  {executablePath:resolve(executablePath),args:[]}:{args:[resolve('scripts/electron-ui-harness.mjs')]}),timeout:35000});
let app;
try{
  app=await launch();
  const page=await app.firstWindow();
  page.setDefaultTimeout(12000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const header=page.locator('.topbar');
  const library=page.locator('.library');
  const openBook=async title=>{
    await header.getByRole('button',{name:title,exact:true}).click();
    await library.waitFor();
  };
  const closeBook=async()=>{
    await page.keyboard.press('Escape');
    await library.waitFor({state:'detached'});
  };
  await openBook('World history');
  assert.equal(await library.locator('article section').count(),7);
  assert.equal(await library.locator('.event-date').count(),35);
  assert.equal(await library.locator('figure').getByText(/Selwick/i).count(),0);
  await button('Races & politics').click();
  const search=library.getByRole('searchbox');
  await library.locator('.book-index button').filter({hasText:'The mountain kingdoms'}).click();
  assert.equal(await library.locator('article h4').count(),3);
  assert.match(await library.locator('article').innerText(),/Gold dwarves and shield dwarves/i);
  assert.doesNotMatch(await library.innerText(),/shifter|silareth ridges/i);
  await search.fill('shifter');
  await library.getByRole('status').filter({hasText:'No matching people or places.'}).waitFor();
  for(const [term,heading] of [['dwarf','The mountain kingdoms'],['Bellwater','The Underdark'],
    ['dragonborn','The Vathrune Compact'],['high elf','The elven courts'],['gnome halfling','The Open Table Accord']]){
    await search.fill(term);
    await library.getByRole('heading',{name:heading,exact:true}).waitFor();
  }
  await search.fill('zzzzzz');
  await library.getByRole('button',{name:'Clear search'}).click();
  await search.fill('Talveren');
  await button('Timeline · Roads and harbors →').click();
  await library.locator('#chapter-1').waitFor();
  assert.ok(await library.locator('.reader-book').evaluate(el=>el.scrollTop>0));
  assert.equal(await library.locator('input,summary').count(),0);
  assert.equal(await library.getByText(/Ask about this world|offline answers/).count(),0);
  await closeBook();
  const initial=await page.evaluate(async()=> (await window.game.invoke('bootstrap')).data);
  assert.equal(initial.campaigns.length,0);
  assert.equal('starters' in initial.content,false);
  for(const args of [{starterId:'fighter'},{starterId:'wayfarer',firstAdventureId:'arden'},{characterChoices:{name:'Old start'}}]){
    const result=await page.evaluate(data=>window.game.invoke('createCampaign',data),{...args,name:'Blocked',characterName:'Old start'});
    assert.equal(result.ok,false);
  }
  await button('Begin a campaign').click();
  const creator=page.locator('.character-creator');
  await creator.getByLabel('Campaign name',{exact:true}).fill('A new beginning');
  await creator.getByLabel('Character name',{exact:true}).fill('Pip');
  assert.equal(await creator.getByText(/subjects to leave out|Leave these subjects out/i).count(),0);
  const cardOrder=()=>creator.locator('[data-origin]').evaluateAll(cards=>cards.map(card=>card.dataset.origin));
  const originalOrder=await cardOrder();
  assert.equal(originalOrder.length,3);
  if(!executablePath)await page.screenshot({path:'test-results/creation.png'});
  assert.equal(await creator.getByText(/World history|Stories people tell|North Quay|Glass Below the Water/).count(),0);
  assert.equal(await page.getByText(/Use a preset|Wayfarer/).count(),0);
  await openBook('World history');
  const plate=library.locator('.world-plate img');
  await plate.evaluate(img=>img.decode());
  if(!executablePath)await page.screenshot({path:'test-results/history.png'});
  await library.locator('.book-index button').filter({hasText:'Roads and harbors'}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'chapter-1');
  await button('View world map').click();
  await button('Hide map').click();
  await button('Read stories →').click();
  assert.equal(await library.locator('.book-index button:not(.map-link)').count(),14);
  await library.getByRole('heading',{name:'The boy who went for salt'}).waitFor();
  const notes=library.locator('.story-history');
  const destinations=['The worlds meet','The first mortal godslaying','The death of Lathander',
    'Farms on conquered land','The Broken Roads','The reopening of the sea routes','The Union of Seven Holds',
    'The mountain kingdoms','The Veyran Commonwealth','How Ossent split in two','The Harbor Compacts',
    'The elven courts','The Underdark','The Underdark'];
  for(const [i,destination] of destinations.entries()){
    await library.locator('.book-index button:not(.map-link)').nth(i).click();
    const title=await library.locator('#story-title').innerText();
    assert.equal(await notes.locator('h4').innerText(),'A little history');
    assert.ok(await notes.locator('p').isVisible());
    assert.equal(await library.locator('details,summary').count(),0);
    await notes.getByRole('button').click();
    await library.locator('article').getByRole('heading',{name:destination,exact:true}).waitFor();
    await library.locator('article').getByRole('heading',{name:destination,exact:true}).evaluate(el=>{
      const pane=el.closest('article').getBoundingClientRect();
      const rect=el.getBoundingClientRect();
      if(rect.top<pane.top||rect.bottom>pane.bottom)throw Error('Destination outside reader: '+el.textContent);
    });
    await button('Read stories →').click();
    assert.equal(await library.locator('#story-title').innerText(),title);
  }
  await library.locator('.book-index button').first().click();
  await button('Next story →').click();
  await library.locator('.book-index button').filter({hasText:'Her own name'}).click();
  await library.getByRole('heading',{name:'Her own name'}).waitFor();
  for(const width of [1380,960,880]){
    await page.setViewportSize({width,height:width===1380?940:width===880?640:730});
    assert.ok(await library.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    assert.ok(await library.locator('.book-index button > span:first-child').evaluateAll(numbers=>
      numbers.every(n=>n.clientHeight<=Number.parseFloat(getComputedStyle(n).lineHeight)+1)));
    assert.ok(await header.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(!executablePath)await page.screenshot({path:'test-results/intro-'+width+'.png'});
  }
  await button('Read world history →').click();
  await library.locator('#chapter-1').waitFor();
  assert.ok(await library.locator('.reader-book').evaluate(el=>el.scrollTop>0));
  await closeBook();
  assert.equal(await creator.getByLabel('Character name',{exact:true}).inputValue(),'Pip');
  await button('Character interview').click();
  await creator.locator('.interview-note textarea').first().fill('A traveler looking for work.');
  await page.screenshot({path:'test-results/interview.png'});
  await creator.getByLabel('Permission',{exact:true}).selectOption('Use my words');
  await creator.getByLabel('Place this answer points to').selectOption('namarra');
  await button('Play style').click();
  assert.equal(await creator.getByText(/Leave these subjects out|Keep off the page|Never include/).count(),0);
  await button('Idea').click();
  await button('Back to your story').click();
  assert.equal(await creator.locator('[data-origin=namarra]').getAttribute('aria-pressed'),'true');
  await creator.locator('[data-origin=orath]').click();
  await creator.getByLabel('Optional personal connection').selectOption('carrier');
  assert.deepEqual(await cardOrder(),originalOrder);
  assert.equal(await creator.locator('.world-fit').count(),0);
  await page.setViewportSize({width:880,height:640});
  for(const selector of ['.creator-nav','.creator-main','.world-intro']){
    assert.ok(await creator.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  assert.ok(await creator.locator('.creator-nav').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  await page.setViewportSize({width:960,height:730});
  await button('Character interview').click();
  assert.equal(await creator.locator('.interview-note textarea').first().inputValue(),'A traveler looking for work.');
  await button('Back to your story').click();
  assert.ok((await creator.locator('.world-hook').textContent()).includes('Market Stone'));
  assert.equal(await creator.getByLabel('Campaign name',{exact:true}).inputValue(),'A new beginning');
  if(!executablePath)await page.screenshot({path:'test-results/creation-laptop.png'});
  await openBook('Stories');
  await library.getByRole('heading',{name:'Her own name'}).waitFor();
  await closeBook();
  assert.equal(await creator.getByLabel('Optional personal connection').inputValue(),'carrier');
  await button('Next · Class').click();
  await creator.getByLabel('Starting class',{exact:true}).selectOption('fighter');
  await creator.getByLabel('Starting class',{exact:true}).selectOption('sorcerer');
  await creator.locator('.creator-nav button').first().click();
  assert.equal(await creator.locator('[data-origin=orath]').getAttribute('aria-pressed'),'true');
  assert.equal(await creator.getByLabel('Optional personal connection').inputValue(),'carrier');
  await button('Cancel').click();
  assert.equal((await page.evaluate(async()=> (await window.game.invoke('bootstrap')).data)).campaigns.length,0);
  await button('Begin a campaign').click();
  for(const [i,id,city] of [[0,'orath','Dunwall'],[1,'arden','Brackenfold'],[2,'namarra','Selwick']]){
    if(i)await button('New campaign').click();
    const form=creator;
    await form.locator('[data-origin='+id+']').click();
    if(!i)await form.getByLabel('Optional personal connection').selectOption('carrier');
    await form.getByLabel('Campaign name',{exact:true}).fill('Exercise '+city);
    await form.getByLabel('Character name',{exact:true}).fill('Pip');
    await fillLevelOneFighter(page,form,'Pip');
    assert.ok(await form.getByRole('button',{name:'Create campaign'}).isDisabled());
    const preview=await form.locator('.world-review .world-excerpt p').textContent();
    await form.getByLabel(/I approve this beginning/).check();
    if(!i){
      await openBook('Stories');
      await closeBook();
      assert.ok(await form.getByLabel(/I approve this beginning/).isChecked());
    }
    await form.getByRole('button',{name:'Create campaign'}).click();
    const opening=page.locator('article.opening');
    await opening.locator('h2').filter({hasText:city}).waitFor();
    const v=await page.evaluate(async()=> (await window.game.invoke('bootstrap')).data.view);
    assert.equal(v.scene.description,preview);
    assert.equal(v.character.level,1);assert.equal(v.revision,0);
    assert.equal(v.introduction.id,id);assert.equal(v.known.quests.length,0);
    assert.equal(v.transcript.length,0);
    await page.locator('#chat-input').fill('A private draft.');
    await openBook('World history');
    assert.equal(await library.locator('article section').count(),7);
    await closeBook();
    await openBook('Stories');
    await library.getByRole('heading',{name:'The boy who went for salt'}).waitFor();
    await button('Next story →').click();
    await closeBook();
    await page.waitForFunction(async()=> (await window.game.invoke('bootstrap')).data.view.preferences.reader.read.includes(1));
    assert.equal(await page.locator('#chat-input').inputValue(),'A private draft.');
    await page.locator('#chat-input').fill('');
    if(!i){
      await button('Notes & quests').click();
      const journal=page.locator('.panel details').filter({has:page.locator('summary').filter({hasText:'Your goals and limits'})}).first();
      await journal.locator('summary').first().click();
      assert.equal(await journal.getByText(/Leave these subjects out|Keep off the page|Never include/).count(),0);
      await journal.getByLabel('Humor',{exact:true}).check();
      await button('Save future preferences').click();
      await page.waitForFunction(async()=> (await window.game.invoke('bootstrap')).data.view.preferences.play.interests.includes('Humor'));
      const saved=await page.evaluate(async()=> (await window.game.invoke('bootstrap')).data.view);
      assert.equal(saved.scene.description,preview);assert.equal(saved.revision,0);
      await button('Character').click();
    }
    if(!executablePath&&i===2)await page.screenshot({path:'test-results/intro-scene.png'});
    console.log(city,'created, private preparation withheld, library accessible without changing play');
  }
  await app.close();app=null;
  app=await launch();
  const resumed=await app.firstWindow();
  await resumed.locator('article.opening h2').filter({hasText:'Selwick'}).waitFor({timeout:15000});
  const result=await resumed.evaluate(async()=> (await window.game.invoke('bootstrap')).data);
  assert.equal(result.view.revision,0);
  assert.equal(result.campaigns.length,3);
  console.log(result.version,result.buildId,'resumed on the exact starting choice');
}finally{
  await app?.close();
  if(basename(data).startsWith('sdnd-first-adventures-')&&realpathSync.native(join(data,'..'))===realpathSync.native(tmpdir()))
    rmSync(data,{recursive:true,force:true,maxRetries:5});
}
