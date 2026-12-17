// Run from desktop with an unused private directory as argv[2]. The separate
// evaluator answers only the queued app prompts and authority questions.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {VisualRepository} from '../src/visual-repository.mjs';
import {sorcerer} from '../tests/fixtures/level-character.mjs';
import {AgentEvaluationProvider} from './agent-evaluation-provider.mjs';

assert.ok(process.argv[2],'Supply a new isolated directory');
const root=resolve(process.argv[2]);
mkdirSync(root,{mode:0o700});
const provider=new AgentEvaluationProvider({directory:join(root,'provider')});
const offline=name=>({cacheDir:join(root,name),fetchImpl:async()=>{throw Error('Offline fixture');}});
const open=()=>new CampaignStore(join(root,'campaigns'));
let store=open();
const service=()=>new GameService({store,provider,content:loadBundledContent(),characterCatalog:loadCharacterCatalog(),
  model:'actual-evaluator-agent',conversationMode:'open',worldRepository:new WorldRepository(offline('world')),
  projectGuidance:new ProjectGuidance(offline('guidance')),visualRepository:new VisualRepository(offline('art'))});
let game=service();
const id=game.createCampaign({name:'Offline milestone',characterChoices:sorcerer()}).id;
const scenario={kind:'Independent DM on disposable local save',realAccount:false,stages:[],status:'running'};
function save(){
  writeFileSync(join(root,'evaluation.json'),JSON.stringify({...scenario,providerCalls:provider.calls},null,2),{mode:0o600});
}
const facts=c=>({level:c.level,spells:c.spells.map(s=>s.name),hp:c.hp,resources:c.resources.map(({name,current,max})=>({name,current,max}))});
try {
  const base=store.load(id);
  const seed={requestId:randomUUID(),expectedRevision:0};
  scenario.setup='Fictional fixture only. A rescue has already earned the next milestone for this level 1 Draconic Sorcerer. The player has yet to select the new spell. The scene is paused on North Quay.';
  store.beginRequest(id,{...seed,input:scenario.setup,command:{kind:'fixture-reference'}});
  store.commit(id,{...seed,state:base,evidence:{fixtureOnly:true},assistant:'The milestone is earned. Choose the spell and HP method before I apply it.',changed:false});
  const prompts=[
    'Apply the milestone I earned. Take Sorcerer 2 with fixed HP. What choice do I still need to make?',
    'Sorc 2, Magic Missile.',
    '(OOC) After we reopen, what did I learn, and what level, HP, spell slots and sorcery points do I have now?'
  ];
  for (const [i,input] of prompts.entries()) {
    const before=store.load(id),requestId=randomUUID();
    if(i===2){
      store.close();store=open();game=service();
      assert.deepEqual(store.load(id),before);
    }
    const view=await game.submit({campaignId:id,requestId,input,expectedRevision:before.revision});
    const after=store.load(id), req=store.request(id,requestId);
    const entry={input,assistant:req.result.assistant||view.transcript.at(-1).content,before:facts(before.character),
      after:facts(after.character),pendingDecision:after.pendingDecision,revision:after.revision,restart:i===2,
      toolNames:store.receipts(id,requestId).filter(r=>r.operationId.startsWith('tool:open-dm:')).map(r=>r.spec.name)};
    scenario.stages.push(entry);save();
    assert.equal(req.status,'committed');
    assert.deepEqual(after.clock,base.clock);
    assert.equal(after.character.level,i===0?1:2);
    assert.equal(view.character.level,after.character.level);
    assert.equal(after.character.spells.filter(s=>s.id==='magic-missile').length,i===0?0:1);
    assert.equal(after.character.hp.max,i===0?9:16);
    if(i===2)assert.deepEqual(after,before);
    console.log('Committed',i+1);
  }
  scenario.status='completed';
  console.log('Evaluation complete');
} catch(error) {
  scenario.status='failed';scenario.error=error.message;throw error;
} finally {save();store.close();}
