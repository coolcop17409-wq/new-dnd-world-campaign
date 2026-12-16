// Fault injection for a disposable Electron integration test only. Never packaged.
import {app} from 'electron';
import {CampaignStore} from '../src/store.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {ChatGPTAuth} from '../src/auth.mjs';
import {ReferenceImages} from '../src/reference-images.mjs';
import {fixtureAuthority,fixtureMessage,fixtureCall,fixtureTools,assertFixtureResults} from './open-dm-fixture-helpers.mjs';
import {installVisualCoverageFixture} from './visual-ui-coverage-fixture.mjs';
import {decline,refusal} from '../tests/fixtures/recovery.mjs';
import {basename,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {realpathSync} from 'node:fs';
const folder=realpathSync(process.env.SDND_TEST_USER_DATA);
if(dirname(folder)!==realpathSync(tmpdir())||!/^sdnd-ui-integrity-[\w-]+$/.test(basename(folder)))throw Error('Test profile required.');
app.setPath('userData',resolve(folder));
if(process.env.SDND_REVIEW==='fault'){
  ChatGPTAuth.prototype.status=()=>({connected:true,planEnabled:true,accounts:[]});
  const begin=CampaignStore.prototype.beginRequest;
  let fault=true;
  CampaignStore.prototype.beginRequest=function(id,req){
    if(req.input!==decline||!fault)return begin.call(this,id,req);
    fault=false;
    this.db.exec('PRAGMA query_only=ON');
    try{return begin.call(this,id,req);}finally{this.db.exec('PRAGMA query_only=OFF');}
  };
  ChatGPTProvider.prototype.respond=async function(opts){
    const authority=fixtureAuthority(opts,input=>input===decline);
    if(authority)return authority;
    if(!opts.input.some(r=>r.type==='function_call_output'))return fixtureTools([
      fixtureCall('record_fiction',{operationId:'decline',basis:'The player explicitly declines the offer.',eventJson:JSON.stringify(refusal),sourceRefs:[]}),
      fixtureCall('finish_turn',{changed:true,pendingDecision:'Where next?'})]);
    assertFixtureResults(opts.input);
    return fixtureMessage('The warden accepts your refusal.\n\n| Offer | Decision |\n|---|---|\n| Red barge | Declined |\n\nWhere next?');
  };
  installVisualCoverageFixture(ChatGPTProvider);
  ReferenceImages.prototype.search=async()=>({results:[]});
}
await import('../src/main.mjs');
