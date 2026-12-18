// One-off signed-in integration test. All player data and events are synthetic.
// Only the installed connection and selected model are used from the profile.
import {app,safeStorage} from 'electron';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {ChatGPTAuth} from '../src/auth.mjs';
import {selectedReasoningEffort} from '../src/model-settings.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {purseCopper} from '../src/purse.mjs';
import {WorldJobs} from '../src/world-jobs.mjs';
import {titleOffer} from '../tests/fixtures/title-offer.mjs';

const profile=process.argv[process.argv.indexOf('--profile')+1];
if(!process.argv.includes('--live')||!process.argv.includes('--profile')||!isAbsolute(profile))throw Error('Use --live --profile <app profile>');
const dir=mkdtempSync(join(tmpdir(),'sdnd-title-'));
// The OS key store is bound to the installed Electron profile.
app.setPath('userData',profile);
const report={cases:[]};
console.log('Isolated report folder',dir);
app.whenReady().then(async()=>{
  let store;
  try{
    const auth=new ChatGPTAuth({storageDir:join(profile,'connection'),safeStorage,openExternal:()=>{throw Error('Sign-in unavailable.');}});
    const status=auth.status();
    if(!status.connected||!status.planEnabled||!status.account?.id)throw Object.assign(Error('Connect ChatGPT first.'),{code:status.error?.code||'NO_CONNECTION'});
    const prefs=JSON.parse(readFileSync(join(profile,'preferences.json'),'utf8')),model=prefs.model;
    const choice=(await auth.models()).find(m=>m.slug===model);
    assert.ok(choice,'Selected model unavailable.');
    report.model=model;
    const provider=new ChatGPTProvider({auth});
    store=new CampaignStore(join(dir,'saves'));
    const service=new GameService({model,provider,store,conversationMode:'open',reasoningEffort:selectedReasoningEffort(choice,prefs.reasoningEffort),
      worldRepository:new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:async()=>{throw Error('Bundled references only.');}}),
      content:loadBundledContent(),characterCatalog:loadCharacterCatalog()});
    const dialogueOnly=process.argv.includes('--dialogue-only');
    for(const operating of dialogueOnly?[false]:[true,false]){
      const {id}=service.createCampaign({name:'Isolated title trial',characterName:'Liora',starterId:'fighter'});
      const {input,state,hero,name,deed}=await titleOffer(service,id,{operating,dialogueOnly,priceCp:operating||dialogueOnly?100:0});
      const requestId=randomUUID();
      const row={name,input,operating,dialogueOnly};
      report.cases.push(row);
      writeFileSync(join(dir,'progress.json'),JSON.stringify(report));
      await service.submit({campaignId:id,requestId,expectedRevision:1,input},()=>{});
      const after=store.load(id),holdings=after.world.living?.owners.filter(o=>o.name===name)||[];
      const [owner]=holdings;
      Object.assign(row,{revision:after.revision,registered:owner?.title?.ownerId===hero,
        paid:purseCopper(state.character)-purseCopper(after.character),sellerGain:purseCopper(after.world.actors.find(a=>a.id==='mira'))-200,
        manager:owner?.business?owner.actorId:null,nextReview:owner?.nextDue,events:after.world.events.filter(e=>e.kind==='deed').length});
      writeFileSync(join(dir,'progress.json'),JSON.stringify(report));
      assert.equal(holdings.length,1);
      assert.equal(row.events,1);
      assert.equal(row.registered,true);
      assert.equal(row.paid,deed.priceCp);
      assert.equal(row.sellerGain,deed.priceCp);
      if(operating){
        assert.equal(owner.business.ownerId,hero);
        assert.deepEqual(owner.business,{...state.world.living.owners.find(o=>o.id==='reedbank').business,ownerId:hero});
        assert.equal(owner.nextDue,state.world.living.owners.find(o=>o.id==='reedbank').nextDue);
      }else assert.equal(owner.status,'held');
      const jobs=new WorldJobs({store,id,service,account:status.account.id});
      assert.equal(jobs.status().enabled,true);
      await jobs.tick(undefined,'estates');
      const work=store.campaignWork(id);
      row.review=work.attempts.estates?.status;
      assert.equal(row.review,'ready');
      assert.equal(work.body.plan.estates.books.filter(b=>b.id===owner.id&&b.account.ownerId===hero).length,1);
      assert.deepEqual(store.load(id),after);
      row.unchangedByReview=true;
      writeFileSync(join(dir,'progress.json'),JSON.stringify(report));
    }
    report.passed=true;
  }catch(e){report.passed=false;report.error=e.code||e.name;report.where=String(e.stack).split('\n').find(x=>x.includes('live-title-trial.mjs'))?.trim();}
  finally{
    store?.close();
    writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2));
    app.exit(report.passed?0:1);
  }
});
