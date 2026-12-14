// No account, model calls, user folder or remote service. Run this same
// file in both prepared desktop trees for paired, reproducible workloads.
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version;
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
const start=performance.now(),dir=mkdtempSync(join(tmpdir(),'sdnd-benchmark-'));
const store=new CampaignStore(dir);
try{
  const noNet=async()=>{throw Error('The benchmark must use verified local data.');};
  const args=name=>({cacheDir:join(dir,name),fetchImpl:noNet});
  const repo=new WorldRepository(args('world')),guide=new ProjectGuidance(args('guide'));
  let sent,requests=0,clock;
  const provider={async respond({instructions,input,tools}){
    requests++;
    const body=input[0].content;
    const packet=JSON.parse(body.slice(body.indexOf('{')));
    sent={prepareMs:performance.now()-clock,bytes:Buffer.byteLength(JSON.stringify({instructions,input,tools})),
      contextChars:body.length,intelligence:packet.intelligence?JSON.stringify(packet.intelligence).length:0};
    return {text:'An isolated benchmark response.',toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'An isolated benchmark response.'}]}]};
  }};
  const game=new GameService({store,provider,model:'benchmark',content:loadBundledContent(),worldRepository:repo,projectGuidance:guide,conversationMode:'open'});
  const seed=game.createCampaign({name:'Temporary campaign',characterName:'Ren',starterId:'fighter'});
  const state=store.load(seed.id);
  const bootMs=performance.now()-start;
  state.id=randomUUID();
  const id=state.id;
  const actor=state.world.actors.find(a=>a.locationId===state.scene.id&&a.visible)||state.world.actors[0];
  actor.locationId=state.scene.id;actor.visible=true;
  if(!state.known.actors.some(a=>a.id===actor.id))state.known.actors.push({id:actor.id,name:actor.name});
  store.create(state);
  function advance(turns){
    for(let n=state.revision;n<turns;n++){
      const requestId='sample-'+n;
      store.beginRequest(id,{requestId,expectedRevision:n,input:n===0?'I give '+actor.name+' my word to return the green book.':'Another brief exchange '+n});
      state.revision=n+1;
      store.commit(id,{requestId,expectedRevision:n,state,assistant:n===0?'The bookseller accepts your promise.':'An explicitly synthetic local reply about the waterfront. '.repeat(3)});
    }
  }
  advance(12);
  const rows={};
  async function measure(label,input){
    const values=[],count=6;
    for(let i=0;i<count;i++){
      const before=requests;
      clock=performance.now();
      await game.submit({campaignId:id,expectedRevision:state.revision,input,requestId:randomUUID()});
      const end=performance.now();
      assert.equal(requests-before,1);
      if(i)values.push({...sent,turnMs:end-clock});
    }
    rows[label]=Object.fromEntries(Object.keys(sent).concat('turnMs').map(k=>[k,+median(values.map(v=>v[k])).toFixed(2)]));
  }
  await measure('dialogue','I nod and wait for her answer.');
  await measure('newScene','When I enter the unfamiliar city of Ilarath what would stand out?');
  await measure('npc','I ask '+actor.name+' if they remember our arrangement.');
  await measure('adventure','Are there any leads for work in Orsaven?');
  await measure('travel','OOC: If we travel for three weeks, who might act while we are away?');
  await measure('estate','OOC: Explain outstanding wages and production liabilities in the estate ledger.');
  advance(500);
  await measure('history','What did I promise to bring back to '+actor.name+'?');
  assert.equal(store.load(id).revision,500);
  console.log(JSON.stringify({version,bootMs:+bootMs.toFixed(2),rows,requests,toolsExecuted:0,samples:5}));
}finally{store.close();rmSync(dir,{recursive:true,force:true});}
