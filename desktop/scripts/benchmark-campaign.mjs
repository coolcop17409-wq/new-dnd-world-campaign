// An isolated workload for the player view. No sign-in, network or existing saves.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {refreshPlayerView} from '../src/local-maintenance.mjs';
import {projectAtlasImages} from '../src/visual-projection.mjs';
import {spellingHints} from '../src/dictation.mjs';

const dir=mkdtempSync(join(tmpdir(),'sdnd-perf-'));
const store=new CampaignStore(dir);
try {
  const service=new GameService({store,content:loadBundledContent()});
  const {id}=service.createCampaign({name:'Benchmark',characterName:'Arin',starterId:'fighter'});
  const state=store.load(id);
  const hint=()=>spellingHints(store.speechContext(id),'Orsaven');
  const refresh=()=>projectAtlasImages(store,id,refreshPlayerView({store,service,campaignId:id}).view,null);
  function measure(fn) {
    const times=[];
    fn();
    for(let i=0;i<9;i++){
      const start=performance.now();
      fn();
      times.push(performance.now()-start);
    }
    return Number(times.sort((a,b)=>a-b)[4].toFixed(2));
  }
  for(const turns of [0,50,500]){
    for(let n=state.revision;n<turns;n++){
      const requestId='benchmark-'+n;
      store.beginRequest(id,{requestId,expectedRevision:n,input:'Sample interaction '+n});
      if(n%10===0)store.receipt(id,requestId,'player-input-chat:1',{fixture:true},()=>({replyRequestId:'reply-'+n,input:'Sample reply'}));
      state.revision=n+1;
      store.commit(id,{requestId,expectedRevision:n,state,assistant:'A synthetic response for transcript rendering. '.repeat(12)});
    }
    const view=refresh();
    assert.equal(view.transcript.length,turns*2+turns/10);
    assert.equal(hint(),spellingHints(view,'Orsaven'));
    const report={turns,transcriptRows:view.transcript.length,hintMs:measure(hint),refreshMs:measure(refresh)};
    assert.equal(store.load(id).revision,turns);
    console.log(JSON.stringify(report));
  }
} finally {
  store.close();
  rmSync(dir,{recursive:true,force:true});
}
