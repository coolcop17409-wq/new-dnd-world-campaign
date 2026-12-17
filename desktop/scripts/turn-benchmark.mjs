// Run against the desired desktop checkout as the current directory. Measures
// pre-transport request shape, never account latency or model quality.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const load = name => import(pathToFileURL(resolve('src',name+'.mjs')).href);
const { CampaignStore } = await load('store');
const { GameService } = await load('game');
const { loadBundledContent } = await load('content');
const { WorldRepository } = await load('world-retrieval');
const { VisualRepository } = await load('visual-repository');
const { ProjectGuidance } = await load('project-guidance');
const { loadCharacterCatalog } = await load('character-catalog');
const directory=mkdtempSync(join(tmpdir(),'sdnd-turn-measurement-'));
const local=name=>({cacheDir:join(directory,name),fetchImpl:async()=>{throw Error('Offline measurement');}});
const store=new CampaignStore(directory);
const result=[];
try {
  const content=loadBundledContent();
  const provider={respond:async({input,instructions,tools})=>{
    const bytes=value=>Buffer.byteLength(JSON.stringify(value));
    result.push({turn:input.findLast(row=>row.role==='user').content,tools:tools.length,bytes:bytes({input,instructions,tools}),
      inputBytes:bytes(input),instructionBytes:bytes(instructions),toolBytes:bytes(tools)});
    const text='The quay is still quiet.';
    return {text,toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]};
  }};
  const game=new GameService({store,content,provider,model:'fixture',reasoningEffort:'high',conversationMode:'open',
    worldRepository:new WorldRepository(local('world')),visualRepository:new VisualRepository(local('art')),
    projectGuidance:new ProjectGuidance(local('guidance')),characterCatalog:loadCharacterCatalog()});
  for(const input of ['OOC: How many hit points do I have?', '(OOC) How many hit points do I have?', 'I smile and say hello.']){
    const id=game.createCampaign({name:'Isolated measurement '+result.length,characterName:'Ari',starterId:'fighter'}).id;
    await game.submit({campaignId:id,requestId:'probe',input,expectedRevision:0});
    assert.equal(game.view(id).revision,0);
  }
  console.log(JSON.stringify(result));
} finally {
  store.close();
  rmSync(directory,{recursive:true,force:true});
}
