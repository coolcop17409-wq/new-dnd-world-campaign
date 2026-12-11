import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CampaignStore, json } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';

// Explicit compatibility evidence, not a real playtest. The historical writer
// runs only on synthetic temporary data. No credentials, network, Electron user
// folder, Valenthia record or live campaign writer is read or changed.
// The default is the published 0.1 source commit. A source-equivalent commit may
// be supplied as argv[2] or SOLO_DND_COMPAT_SOURCE_COMMIT; its complete Git tree
// must match the published source tree below. Commit metadata need not match.
//   node desktop/scripts/verify-version-compatibility.mjs
// Workspace-equivalent source (used for the recorded local verification):
//   node desktop/scripts/verify-version-compatibility.mjs 7b7a9e763564db09f4e82fb76b370f92db4f9ca9
// Kept outside npm test because a shallow source checkout may omit old history.
const PUBLISHED_OLD_COMMIT='23c64453e889b3bc92f591da3f803aa2dbb56dcd';
const EXPECTED_OLD_TREE='9909ea5054d56fe704cfe61e477eb9e51376dfa1';
const OLD_COMMIT=process.argv[2]||process.env.SOLO_DND_COMPAT_SOURCE_COMMIT||PUBLISHED_OLD_COMMIT;
assert.match(OLD_COMMIT,/^[a-f0-9]{40}$/,'Supply an exact historical commit SHA.');
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const repository=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:desktop,encoding:'utf8'}).trim();
let oldType;
try { oldType=execFileSync('git',['cat-file','-t',OLD_COMMIT],{cwd:repository,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim(); }
catch { throw new Error(`Historical commit ${OLD_COMMIT} is unavailable in this checkout. Fetch the published history or supply an existing source-equivalent commit as the first argument or SOLO_DND_COMPAT_SOURCE_COMMIT. The required source tree is ${EXPECTED_OLD_TREE}.`); }
assert.equal(oldType,'commit','The exact historical source commit is required; this check must not substitute current presets.');
const oldTree=execFileSync('git',['rev-parse',`${OLD_COMMIT}^{tree}`],{cwd:repository,encoding:'utf8'}).trim();
assert.equal(oldTree,EXPECTED_OLD_TREE,'The selected historical commit does not contain the published 0.1 source tree.');
const temporary=mkdtempSync(join(tmpdir(),'solo-dnd-version-compat-'));
const stores=[];
const hash=value=>createHash('sha256').update(json(value)).digest('hex');
const tool=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
const response=(toolCalls=[])=>({id:randomUUID(),text:'Synthetic compatibility fixture: the reported result is recorded.',toolCalls,output:toolCalls.length?toolCalls.map(c=>({type:'function_call',namespace:c.namespace,name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)})):[{type:'message',role:'assistant',content:[{type:'output_text',text:'Synthetic compatibility fixture: the reported result is recorded.'}]}]});
function providerFor(actionId,extra={}) {
  const rounds=[response([tool('perform_action',{operationId:'compatibility-action',actionId,targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'The isolated synthetic fixture explicitly authorizes this action and reports its die faces.',...extra}),tool('finish_turn',{changed:true,pendingDecision:'What does this synthetic test actor choose next?'})]),response()];
  return {respond:async request=>{
    if(request.instructions.includes('You are the narrator'))return response();
    const next=rounds.shift();assert.ok(next,'Unexpected provider round in compatibility fixture.');return next;
  }};
}
try {
  const extracted=join(temporary,'historical-source');mkdirSync(extracted);
  const archive=execFileSync('git',['archive','--format=tar',OLD_COMMIT,'desktop/src','desktop/content','desktop/package.json'],{cwd:repository,maxBuffer:32*1024*1024});
  execFileSync('tar',['-x','--no-same-owner','-C',extracted],{input:archive});
  const historical=join(extracted,'desktop');
  const [{CampaignStore:OldStore},{GameService:OldGame},{loadBundledContent:oldContent}]=await Promise.all(['store','game','content'].map(name=>import(pathToFileURL(join(historical,'src',`${name}.mjs`)).href)));
  const oldVersion=JSON.parse(readFileSync(join(historical,'package.json'),'utf8')).version;
  assert.equal(oldVersion,'0.1.0-alpha.1');
  const oldDirectory=join(temporary,'old-version-save');
  const oldStore=new OldStore(oldDirectory);stores.push(oldStore);
  const oldGame=new OldGame({store:oldStore,content:oldContent(),provider:providerFor('second-wind'),model:'synthetic-compatibility-provider'});
  const initial=oldGame.createCampaign({name:'Synthetic old-version compatibility campaign',characterName:'Compatibility fixture',starterId:'fighter',delegateDice:false});
  oldStore.saveNote(initial.id,{id:'compatibility-note',title:'Synthetic note',body:'This note belongs only to the isolated compatibility fixture.',tags:['synthetic','compatibility'],expectedRevision:0});
  oldStore.savePreferences(initial.id,{leftCollapsed:true,rightCollapsed:false,syntheticCompatibility:true});
  const oldRequestId=randomUUID();
  await oldGame.submit({campaignId:initial.id,requestId:oldRequestId,expectedRevision:0,input:'Use Second Wind. Synthetic player-reported d10 face: 7.',command:{kind:'action',actionId:'second-wind',rolls:[{purpose:'second-wind-healing',faces:[7]}]}});
  const oldHead=oldStore.load(initial.id),oldView=oldGame.view(initial.id),oldEvents=oldStore.events(initial.id),oldHistory=oldStore.history(initial.id,100),oldNotes=oldStore.notes(initial.id),oldPreferences=oldStore.preferences(initial.id);
  assert.equal(oldHead.revision,1);assert.equal(oldEvents.length,1);assert.equal(oldHistory.length,2);
  assert.equal(oldHead.character.resources.find(r=>r.id==='secondWind').current,0);
  const oldReceipts=oldStore.receipts(initial.id,oldRequestId);
  const oldDice=oldReceipts.find(r=>r.operationId.startsWith('dice:'));
  assert.deepEqual(oldDice.result.faces,[7]);assert.equal(oldDice.result.source,'player_reported');
  const portablePath=join(temporary,'old-version-export.json');oldStore.exportCampaign(initial.id,portablePath);
  const oldPayload=JSON.parse(readFileSync(portablePath,'utf8')).payload;
  oldStore.close();stores.splice(stores.indexOf(oldStore),1);

  // In-place reopen: the complete old portable payload, including exact state
  // and event bytes/hashes, is unchanged by the newer store and read-only view.
  const reopenedStore=new CampaignStore(oldDirectory);stores.push(reopenedStore);
  const reopenedGame=new GameService({store:reopenedStore,content:loadBundledContent()});
  assert.deepEqual(reopenedStore.load(initial.id),oldHead);assert.deepEqual(reopenedGame.view(initial.id).character,oldView.character);
  assert.deepEqual(reopenedStore.history(initial.id,100),oldHistory);assert.deepEqual(reopenedStore.events(initial.id),oldEvents);
  assert.deepEqual(reopenedStore.notes(initial.id),oldNotes);assert.deepEqual(reopenedStore.preferences(initial.id),oldPreferences);
  const reopenedPath=join(temporary,'reopened-export.json');reopenedStore.exportCampaign(initial.id,reopenedPath);
  const reopenedPayload=JSON.parse(readFileSync(reopenedPath,'utf8')).payload;
  assert.deepEqual(reopenedPayload,oldPayload,'Opening the 0.1 database and viewing it in the current runtime changed old saved payload bytes.');
  reopenedStore.close();stores.splice(stores.indexOf(reopenedStore),1);

  // Portable import: only the new local operational campaign identity/origin
  // changes. The original accepted event states and hashes remain immutable.
  const importedStore=new CampaignStore(join(temporary,'new-version-import'));stores.push(importedStore);
  const importedGame=new GameService({store:importedStore,content:loadBundledContent()});
  const imported=importedStore.importCampaign(portablePath,{validateState:state=>importedGame.validateImport(state)});
  assert.notEqual(imported.id,initial.id);assert.deepEqual(importedStore.load(imported.id),{...oldHead,id:imported.id});
  assert.deepEqual(importedGame.view(imported.id).character,oldView.character);assert.deepEqual(importedStore.history(imported.id,100),oldHistory);
  assert.deepEqual(importedStore.events(imported.id),oldEvents);assert.deepEqual(importedStore.notes(imported.id),oldNotes);assert.deepEqual(importedStore.preferences(imported.id),oldPreferences);
  assert.deepEqual(importedStore.receipts(imported.id,oldRequestId),oldReceipts);

  // A real current-runtime transaction continues the imported old revision;
  // fixture faces are explicitly reported, not generated or presented as play.
  const continuedGame=new GameService({store:importedStore,content:loadBundledContent(),provider:providerFor('check',{skillId:'perception',dc:10}),model:'synthetic-compatibility-provider'});
  const newRequestId=randomUUID();
  await continuedGame.submit({campaignId:imported.id,requestId:newRequestId,expectedRevision:1,input:'Make the established synthetic Perception check, DC 10. Reported d20 face: 12.',command:{kind:'action',actionId:'check',skillId:'perception',rolls:[{purpose:'check-perception',faces:[12]}]}});
  const continued=importedStore.load(imported.id),continuedEvents=importedStore.events(imported.id),continuedHistory=importedStore.history(imported.id,100);
  assert.equal(continued.revision,2);assert.equal(continuedEvents.length,2);assert.deepEqual(continuedEvents[0],oldEvents[0]);
  assert.equal(continuedEvents[1].predecessorHash,oldPayload.campaign.head_hash);assert.deepEqual(continuedHistory.slice(0,oldHistory.length),oldHistory);
  assert.deepEqual(continued.character,oldHead.character);assert.deepEqual(continued.contentSnapshot,oldHead.contentSnapshot);assert.deepEqual(continued.initialization,oldHead.initialization);
  assert.deepEqual(importedStore.notes(imported.id),oldNotes);assert.deepEqual(importedStore.preferences(imported.id),oldPreferences);
  assert.equal(importedStore.receipts(imported.id,newRequestId).filter(r=>r.operationId.startsWith('dice:')).length,1);
  await continuedGame.retry({campaignId:imported.id,requestId:newRequestId});assert.equal(importedStore.events(imported.id).length,2);
  const finalPath=join(temporary,'continued-current-export.json');importedStore.exportCampaign(imported.id,finalPath);
  console.log(JSON.stringify({passed:true,historicalCommit:OLD_COMMIT,publishedHistoricalCommit:PUBLISHED_OLD_COMMIT,historicalTree:oldTree,sourceTreeMatchesPublished:true,historicalVersion:oldVersion,currentVersion:JSON.parse(readFileSync(join(desktop,'package.json'),'utf8')).version,syntheticOnly:true,checks:{oldRuntimeAcceptedTurn:true,oldRuntimeNotesAndPreferences:true,inPlaceReopenEntirePayloadExact:true,portableImportHeadExactExceptNewLocalId:true,portableImportImmutableEventsExact:true,portableImportTranscriptExact:true,portableImportOriginalDiceAndReceiptsExact:true,notesAndPreferencesExact:true,continuedFromRevision:1,continuedToRevision:2,continuationPreservedOldHashChain:true,retryDidNotDuplicateEvent:true,currentExportVerified:true},fingerprints:{oldPayloadSHA256:hash(oldPayload),reopenedPayloadSHA256:hash(reopenedPayload),oldCharacterSHA256:hash(oldHead.character),continuedCharacterSHA256:hash(continued.character),oldAcceptedHeadHash:oldPayload.campaign.head_hash,newEventPredecessorHash:continuedEvents[1].predecessorHash}},null,2));
} finally {
  for(const store of stores)store.close();
  rmSync(temporary,{recursive:true,force:true});
}
