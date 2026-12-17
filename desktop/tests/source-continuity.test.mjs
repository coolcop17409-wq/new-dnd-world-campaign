import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {gitObjectHash,prepareSourceImport,previewSourceImport,sourceCampaignView,sourceContentFor,sourceText,validateSourceArchive,validateSourceState} from '../src/campaign-import.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';
import {importedFollowups} from '../src/source-continuity.mjs';
import {compactSourceNarration} from '../src/source-runtime.mjs';
import {CampaignStore} from '../src/store.mjs';
import {purseCopper} from '../src/purse.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';

const questPath='campaign/continuity/quests.md',profilePath='data/npcs/profiles/mara.md';
const statuses=archive=>Object.fromEntries(previewSourceImport(archive).continuity.map(r=>[r.domain,r.status]));
function configure({head,state,profile,files}) {
  state.scene.id='current-approach';
  state.scene.location='Fixture place, eastern approach';
  state.actors.v.purse_cp=1205;
  state.actors.v.combat={conditions:[{kind:'restrained',source:'PRIVATE location',expires:7}],
    effects:[{name:'Ward',expiresAt:11,source:'PRIVATE source'},{name:'PRIVATE effect',visibility:'private'}],
    concentration:{spell:'Ward',source:'PRIVATE source'}};
  profile.context_paths.push(questPath);
  files[questPath]=[
    '# Current quest status — ADMIN-QUEST-FIXTURE','',
    'Through '+head.checkpoint+' · owner','',
    '| Quest / stable accepted event | Actual status and next step |','|---|---|',
    '| Bell tower — D004-ACCEPTED-001 | ACCEPTED. Return with a brass key. |',
    '| Bridge proposal — D005-REFUSAL-001 | DECLINED. No contract. |',
    '| Garden — D005-REPORT-001 | Search COMPLETE. Outcome still undecided. |',
    '| Errand — D005-SETTLED-001 | CLOSED / PAID. Delivery complete. |','',
    'Only accepted progress is summarized here; no resources reposted. Public status does not reveal unrevealed preparation.','',
    '## Historical accepted updates — source-date only, not live resume instructions','',
    'D003-WATCH-001 — Fixture hero declined the PRIVATE watch commission.',
    'D004-OTHER-001 — Someone else declined an unrelated offer.',
    'D005-CORRECTED-001 — Fixture hero refused an unrelated offer. Correction, invalidated.'
  ].join('\n');
  files[profilePath]='**Knowledge and its limits.** PRIVATE cannot identify the sender.\nOther private information.\n';
  head.baseline_sources[profilePath]=gitObjectHash(Buffer.from(files[profilePath]));
}
const fixture=()=>sourceFixture({configure});
test('disclosed owner rows carry line evidence and preserve ambiguous dispositions',()=>{
  const archive=fixture(),state=prepareSourceImport(archive);
  assert.deepEqual(state.known.quests.map(q=>q.status),['accepted','declined','recorded','completed']);
  for(const row of state.known.quests){
    const ref=row.sourceReferences[0];
    assert.equal(ref.path,questPath);
    assert(sourceText(archive,ref.path).split('\n')[ref.startLine-1].includes(row.description));
    assert.equal(ref.commit,archive.source.commit);
  }
  assert.equal(state.campaignDomains.continuity.historicalRefusals.length,1);
  assert.equal(state.known.quests.length,4);
  assert.equal(statuses(archive).Commitments,'partial');
  const view=sourceCampaignView(state);
  assert.equal(view.known.quests[0].title,'Bell tower');
  assert.doesNotMatch(JSON.stringify([view,previewSourceImport(archive)]),/PRIVATE|source_profile_limits|D003-WATCH/);
});
test('unrouted, stale, unreviewed or malformed public tables cannot populate a campaign',()=>{
  for(const mutate of [
    ({profile})=>profile.context_paths.pop(),
    ({files})=>files[questPath]=files[questPath].replace('D005-1100-FIXTURE','D004-STALE'),
    ({files})=>files[questPath]=files[questPath].replace('Public status','Draft status'),
    ({files})=>files[questPath]=files[questPath].replace('ACCEPTED.','DM-only candidate.'),
    ({files})=>files[questPath]=files[questPath].replace('Bell tower','Garden'),
  ]){
    const archive=sourceFixture({configure(ctx){configure(ctx);mutate(ctx);}});
    assert.equal(statuses(archive).Commitments,'unavailable');
    const state=prepareSourceImport(archive);
    assert.deepEqual(state.known.quests,[]);
    assert.deepEqual(state.campaignDomains.continuity.historicalRefusals,[]);
  }
});
test('typed knowledge stays holder-specific and only explicit disclosures cross into the player view',()=>{
  const archive=sourceFixture({configure(ctx){
    configure(ctx);
    ctx.state.domain_facts={
      'PRIVATE-knowledge':{kind:'npc_knowledge',visibility:'player_known',disclosure:'She recognizes the handwriting.',
        value:{statement:'PRIVATE identity of writer',learning_basis:'direct inspection',holder:'mara'}},
      hidden:{kind:'quest',visibility:'private',value:{arc:'PRIVATE plan',status:'accepted'},disclosure:'PRIVATE activity'},
      invited:{kind:'quest',visibility:'player_known',value:{arc:'PRIVATE commission',status:'introduced'},disclosure:'A clerk requests an audience.'},
      accepted:{kind:'quest',visibility:'player_known',value:{arc:'PRIVATE survey',status:'accepted'},disclosure:'You agreed to survey the ford.'},
      conflict:{kind:'quest',visibility:'player_known',value:{arc:'Bridge proposal',status:'resumed'},disclosure:'A different entry reports further activity.'},
    };
  }});
  const state=prepareSourceImport(archive),dm=state.campaignDomains;
  assert.equal(Object.keys(dm.knowledge).length,2);
  const fact=dm.knowledge[JSON.stringify(['mara','PRIVATE-knowledge'])];
  assert.equal(fact.statement,'PRIVATE identity of writer');
  assert.equal(fact.visibility,'private');
  assert.equal(dm.continuity.conflictingQuests,true);
  assert.equal(state.known.quests.find(q=>q.title==='Bridge proposal').status,'recorded');
  const view=sourceCampaignView(state);
  assert.equal(view.known.quests.length,6);
  assert.equal(view.known.quests.at(-2).status,'introduced');
  assert.equal(view.known.quests.at(-1).status,'accepted');
  assert.equal(view.known.facts[0].text,'She recognizes the handwriting.');
  assert.doesNotMatch(JSON.stringify(view),/PRIVATE|learning_basis/);
});
test('location links require a unique known place, never a hidden discovery or similar substring',()=>{
  const archive=fixture(),state=prepareSourceImport(archive);
  assert.equal(state.scene.locationId,'fixture-place');
  assert.equal(state.scene.id,'current-approach');
  assert.deepEqual(state.scene.markers.map(({id,x,y})=>[id,x,y]),[['v',0,0],['mara',-5,0]]);
  const view=sourceCampaignView(state);
  assert.equal(view.scene.locationId,'fixture-place');
  assert.equal(compactSourceNarration(view,state).known.locations[0].id,'fixture-place');
  const duplicate=sourceFixture({configure(ctx){configure(ctx);ctx.discovery.discoveries.push({...ctx.discovery.discoveries[0],id:'elsewhere'});}});
  assert.equal(prepareSourceImport(duplicate).scene.locationId,undefined);
  const other=sourceFixture({configure(ctx){
    configure(ctx);
    ctx.state.scene.location='The fixture place suffix';
    ctx.state.domain_facts={
      hidden:{kind:'world',visibility:'private',disclosure:'PRIVATE',value:{record_type:'atlas_discovery',location_id:'secret',name:ctx.state.scene.location,region:'SECRET'}},
      visible:{kind:'world',visibility:'player_known',disclosure:'You found the park.',value:{record_type:'atlas_discovery',location_id:'park',name:'Park',region:'Green'}},
    };
  }});
  assert.equal(statuses(other)['Scene in atlas'],'unavailable');
  assert.deepEqual(prepareSourceImport(other).known.locations.map(l=>l.id),['fixture-place','park']);
});
test('private scene review, missing counters and hidden party records remain gated',()=>{
  const archive=sourceFixture({playerScene:false,configure({profile}){profile.player_view_actor_ids=['v'];}});
  const preview=previewSourceImport(archive),state=prepareSourceImport(archive),view=sourceCampaignView(state);
  assert.equal(preview.canPlay,false);
  const status=statuses(archive);
  for(const row of ['Commitments','Purse','Conditions','Effects and timers','Concentration','Refusals','Individual knowledge','Next triggers','Estate balances','Estate cutoffs'])assert.equal(status[row],'unavailable',row);
  assert.equal(status['Pending decision'],'review required');
  assert.equal(state.character.currency,null);
  assert.throws(()=>purseCopper(state.character),/known/);
  assert.equal(state.party.length,1);
  assert.equal(view.party.length,0);
  assert.equal(view.scene.markers.length,1);
  assert.doesNotMatch(JSON.stringify([view,preview]),/Fixture companion|PRIVATE/);
});
test('private follow-ups use live holder records and explicit refusals without a starter offer or any mutation',async()=>{
  const state=prepareSourceImport(fixture());
  const before=structuredClone(state);
  const next=await adventureContext({state,input:'Ask my companion about the watch job and the bell tower.'});
  assert.equal(next.privateToDM,true);
  assert.deepEqual(next.local.map(q=>q.title),['Bell tower']);
  assert.equal(next.refused[0].title,'Bridge proposal');
  assert.equal(next.historicalRefusals.length,1);
  assert.equal(next.knowledge.length,1);
  assert.equal(next.knowledge[0].holder,'mara');
  assert.match(next.knowledge[0].statement,/PRIVATE cannot identify/);
  assert(next.sourceReferences.some(ref=>ref.path===profilePath&&ref.startLine===1));
  assert.deepEqual(state,before);
  assert.equal(importedFollowups({...state,sourceImport:null},'work'),undefined);
  state.campaignDomains.knowledge[JSON.stringify(['mara','profile-knowledge-limits'])].statement='Updated by local evidence.';
  state.known.quests[0].status='completed';
  state.known.quests[0].lastEvidence={requestId:'local'};
  const current=importedFollowups(state,'companion and bell tower');
  assert.equal(current.knowledge[0].statement,'Updated by local evidence.');
  assert.equal(current.local[0].status,'completed');
  assert.equal(current.local[0].readCurrent,true);
  assert.equal(current.local[0].record,undefined);
});
test('source disposition cannot be replayed or silently reopened by a local operation',async()=>{
  const state=prepareSourceImport(fixture()),base=structuredClone(state);
  const ctx={id:state.id,request:{requestId:'fixture-local',input:'On the bell tower job.'},base,state,content:sourceContentFor(state),
    evidence:{operations:[],outcomes:[],rolls:[],sources:[]},changed:false,performed:false,ooc:false,openDM:true,modern:true};
  const invoke=(q,status)=>executeDMAdjudication({},ctx,'record_fiction',{operationId:'quest-'+q.id,basis:'Synthetic actual campaign evidence.',sourceRefs:[],
    eventJson:JSON.stringify({kind:'quest',status,expectedStatus:q.status,id:q.id})});
  for(const q of ctx.state.known.quests.slice(1))await assert.rejects(invoke(q,'offered'),/recorded source disposition/);
  assert.deepEqual(ctx.state.known.quests,base.known.quests);
  await invoke(ctx.state.known.quests[0],'active');
  assert.equal(ctx.state.known.quests[0].status,'active');
  assert.equal(ctx.state.liveState.scene.pending,base.liveState.scene.pending);
});
test('SQLite recovery preserves exact effects, denomination value, immutable pending choice and zero local events',t=>{
  const directory=mkdtempSync(join(tmpdir(),'continuity-'));
  let store;
  t.after(()=>{store?.close();rmSync(directory,{recursive:true,force:true});});
  const archive=fixture(),before=JSON.stringify(archive),state=prepareSourceImport(archive);
  store=new CampaignStore(directory);store.create(state);store.close();
  store=new CampaignStore(directory);
  const actual=store.load(state.id);
  validateSourceState(actual);
  assert.deepEqual(actual.liveState,validateSourceArchive(archive).head.state);
  assert.deepEqual(actual.character.currency,{gp:12,sp:0,cp:5});
  assert.equal(purseCopper(actual.character),1205);
  assert.equal(actual.character.effects[0].expiresAt,11);
  assert.equal(actual.character.conditions[0].expires,7);
  assert.equal(actual.character.concentration.spell,'Ward');
  assert.deepEqual(actual.campaignDomains.knowledge,state.campaignDomains.knowledge);
  assert.deepEqual(actual.known.quests,state.known.quests);
  assert.equal(actual.pendingDecision,archive.playerScene.pendingDecision);
  assert.equal(store.history(state.id).length,0);
  assert.equal(store.events(state.id).length,0);
  assert.equal(actual.campaignDomains.revision,0);
  assert.equal(JSON.stringify(archive),before);
});
