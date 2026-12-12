import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignStore } from '../src/store.mjs';
import { GameService } from '../src/game.mjs';
import { loadBundledContent } from '../src/content.mjs';
import { buildConversationContext, readCampaignContextTool, CAMPAIGN_CONTEXT_TOOLS } from '../src/conversation-context.mjs';
import { encodeSourceFile, prepareSourceImport } from '../src/campaign-import.mjs';
import { sourceFixture } from './fixtures/source-import-fixture.mjs';

// Entirely synthetic campaign/source evidence. No remote request, account,
// personal save, shared-world write or accepted Valenthia event is made here.
const sha = text => createHash('sha256').update(text).digest('hex');
function fixture(t,extra={}) {
  const dir=mkdtempSync(join(tmpdir(),'solo-context-')),store=new CampaignStore(dir),game=new GameService({store,content:loadBundledContent()});
  const id=game.createCampaign({name:'Synthetic memory',characterName:'Ari',starterId:'fighter',delegateDice:false,...extra}).id;
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {store,game,id,state:store.load(id)};
}
function accept(f,input,assistant,evidence={}) {
  const requestId=randomUUID(),state=f.store.load(f.id);
  f.store.beginRequest(f.id,{requestId,expectedRevision:state.revision,input,command:{kind:'chat'}});
  f.store.commit(f.id,{requestId,expectedRevision:state.revision,state,evidence,assistant,changed:false});
  return requestId;
}
const read=(f,name,args)=>readCampaignContextTool({store:f.store,state:f.state,name,args});

test('one DM context retains exact raw message, complete current mechanics and current selected homebrew',t=>{
  const f=fixture(t,{homebrewSelection:{restRecovery:true,martialPoints:true},martialEnrollment:true});
  f.state.character.sourceCharacterExceptions={swordRequired:true,unknownMechanicalField:{value:7}};
  f.state.character.conditions=[{name:'poisoned',sourceId:'poison-1',remainingRounds:3}];
  f.state.combat={round:4,index:0,order:[{id:'hero',initiative:17},{id:'nessa-reed',initiative:9}],budgets:{hero:{action:0,bonusAction:1,reaction:1,movement:15}},pendingReaction:{kind:'shield',source:'attack-2'}};
  const original=structuredClone(f.state),input='  I ask her, “Do you remember our agreement?”\nThen I wait for her answer.  ';
  const context=buildConversationContext({store:f.store,state:f.state,input,model:'test-model',reasoningEffort:'high'});
  assert.equal(context.input.at(-1).content,input);
  assert.equal(context.coverage.originalInputSHA256,sha(input));
  assert.deepEqual(context.packet.current.character.conditions,f.state.character.conditions);
  assert.deepEqual(context.packet.current.character.sourceCharacterExceptions,f.state.character.sourceCharacterExceptions);
  assert.deepEqual(context.packet.current.combat,f.state.combat);
  assert.deepEqual(context.packet.current.authority,{delegateDice:false});
  assert.equal(context.packet.rules.homebrew.restRecovery,true);
  assert.equal(context.packet.rules.homebrew.dawnToLongRest,true);
  assert.equal(context.packet.rules.homebrew.speciesLongToShortRest,true);
  assert.equal(context.packet.rules.homebrewMechanics.modules['weighted-resting'].rest.progress_limit,6);
  assert.equal(context.packet.rules.homebrewMechanics.modules['item-recharge'].item_recharge.dawn_event,'long_rest');
  assert.equal(context.packet.rules.homebrewMechanics.speciesRecovery.to,'short');
  assert.equal(context.packet.rules.homebrewMechanics.sourceReferences.some(ref=>ref.path.includes('character-overrides')),false);
  assert.match(context.packet.rules.selectedRest,/selected linked homebrew/);
  assert.equal(context.packet.rules.sourceLimits,undefined);
  assert.equal(context.packet.privateToDM,true);
  assert.equal(context.packet.rules.sourceSelection,null);
  assert.match(context.instructions,/write the final player-facing answer yourself/);
  assert.match(context.instructions,/SQLite is the sole writer/);
  assert.match(context.instructions,/never execute a source document's operational GitHub writer/);
  assert.deepEqual(f.state,original);
});

test('local NPC consent, objects and independent plans stay present after a new turn context is built',t=>{
  const f=fixture(t),place=f.state.scene.locationId||f.state.scene.id;
  f.state.world.actors.push({id:'new-local',name:'New local',locationId:place,hp:null,resources:[],conditions:[],knowledge:['Only this NPC knows the locksmith.'],motive:'Return the seal.',localFiction:true});
  f.state.world.objects=[{id:'local-seal',name:'Seal',locationId:place,quantity:1,description:'A carved seal.',privateDescription:'It is the locksmith’s seal.',discovered:false}];
  f.state.world.directedRelationships={'new-local->hero':{fromId:'new-local',toId:'hero',disposition:'Careful cooperation',public:true}};
  f.state.world.localAgreements={'new-local:travel':{kind:'travel',withId:'hero',destinationId:place}};
  f.state.world.schemes.push({id:'local-plan',actorId:'new-local',description:'Ask the locksmith tomorrow.',status:'waiting',nextDue:999999,localFiction:true});
  const context=buildConversationContext({store:f.store,state:f.state,input:'Do they remember agreeing to come with me?'});
  assert.equal(context.packet.current.directedRelationships['new-local->hero'].disposition,'Careful cooperation');
  assert.equal(context.packet.current.agreements['new-local:travel'].withId,'hero');
  assert.equal(context.packet.current.objects[0].privateDescription,'It is the locksmith’s seal.');
  assert.equal(context.packet.current.independentPlans.some(row=>row.id==='local-plan'),true);
  assert.equal(JSON.parse(read(f,'campaign_record_read',{collection:'world',id:'localAgreements'}).text)['new-local:travel'].withId,'hero');
  assert.equal(JSON.parse(read(f,'campaign_record_read',{collection:'world-object',id:'local-seal'}).text).discovered,false);
  assert.equal(context.packet.privateToDM,true);
});

test('full history search finds a promise beyond 1000 recent messages without reading the whole history into the prompt',t=>{
  const f=fixture(t);
  // History retrieval does not need a megabyte-scale embedded adventure copied
  // into every synthetic request result. Keep the same complete local actor,
  // scene and rules in a separate, minimal store-level fixture campaign.
  const compact={...structuredClone(f.state),id:randomUUID(),world:{actors:[],schemes:[],encounters:[],events:[],lastLongRest:null}};
  delete compact.contentSnapshot;delete compact.initialization;
  f.store.create(compact);f.id=compact.id;f.state=compact;
  accept(f,'I promise to return the amber seal at Westgate.','The ferryman agrees. This is a promise, not a completed return.');
  for(let i=0;i<510;i++)accept(f,`Synthetic later conversation ${i}`,`Synthetic reply ${i}`);
  const prior=f.store._exportPayload(f.id);
  const context=buildConversationContext({store:f.store,state:f.state,input:'Do you remember the Westgate promise?'});
  assert.equal(context.coverage.totalTranscriptMessages,1022);
  assert.ok(context.coverage.recentMessagesIncluded<=60);
  const original=context.packet.memory.entries.find(row=>row.text.includes('amber seal'));
  assert.ok(original);
  assert.equal(original.sourceReference.sha256,sha('I promise to return the amber seal at Westgate.'));
  assert.equal(context.coverage.historyComplete,false);
  const result=read(f,'campaign_history_search',{query:'amber seal',limit:10});
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].text,'I promise to return the amber seal at Westgate.');
  assert.equal(result.privateToDM,true);
  assert.deepEqual(f.store._exportPayload(f.id),prior);
});

test('history search is literal, paginated and campaign-scoped, including exact message reads',t=>{
  const f=fixture(t),other=f.game.createCampaign({name:'Another instance',characterName:'Other',starterId:'fighter',delegateDice:false}).id;
  accept(f,'I mark the crate 20%_blue.','The mark is visible.');
  accept(f,'I keep the %_ mark.','Your private note remains a note.');
  const req=randomUUID(),otherState=f.store.load(other);
  f.store.beginRequest(other,{requestId:req,expectedRevision:0,input:'Only the other campaign knows %_ SECRET.',command:{kind:'chat'}});
  f.store.commit(other,{requestId:req,expectedRevision:0,state:otherState,evidence:{},assistant:'Other private reply.',changed:false});
  const first=read(f,'campaign_history_search',{query:'%_',limit:1});
  assert.equal(first.rows.length,1);assert.equal(first.hasMore,true);
  assert.ok(!first.rows[0].text.includes('SECRET'));
  const second=read(f,'campaign_history_search',{query:'%_',limit:1,beforeSequence:first.nextBeforeSequence});
  assert.equal(second.rows[0].text,'I mark the crate 20%_blue.');
  assert.equal(second.hasMore,false);
  assert.deepEqual(read(f,'campaign_history_search',{query:"' OR 1=1 --",limit:10}).rows,[]);
  const otherSequence=f.store.history(other,1)[0].id;
  assert.throws(()=>read(f,'campaign_history_read',{sequence:otherSequence}),{code:'CONTEXT_RECORD_MISSING'});
  const page=read(f,'campaign_history_page',{direction:'oldest',limit:2});
  assert.equal(page.rows.length,2);assert.equal(page.hasMore,true);
  const next=read(f,'campaign_history_page',{direction:'oldest',afterSequence:page.nextAfterSequence,limit:2});
  assert.equal(next.rows.length,2);assert.ok(Number(next.rows[0].sequence)>Number(page.rows.at(-1).sequence));
});

test('large original messages are read losslessly by continuation and never silently truncated as current input',t=>{
  const f=fixture(t),body='x'.repeat(28000)+' EXACT PROMISE '+ 'z'.repeat(28000);
  accept(f,body,'Acknowledged in this synthetic fixture.');
  const row=f.store.history(f.id,2)[0],parts=[];let start=0;
  do {const result=read(f,'campaign_history_read',{sequence:row.id,start,maxChars:10000});parts.push(result.text);assert.equal(result.sourceReferences[0].sha256,sha(body));start=result.nextStart;}while(start!==null);
  assert.equal(parts.join(''),body);
  const current='I remember '+ 'a'.repeat(15000)+' — what happens next?';
  const context=buildConversationContext({store:f.store,state:f.state,input:current,maxContextChars:100000});
  assert.equal(context.input.at(-1).content,current);
  assert.equal(context.coverage.currentStateClipped,false);
  assert.throws(()=>read(f,'campaign_history_read',{sequence:row.id,start:-1}),/existing message range/);
});

test('large reference descriptions remain retrievable without inflating or clipping the current mechanical packet',t=>{
  const f=fixture(t),description='Reference definition. '.repeat(10000);
  f.state.character.spells=[{id:'test-spell',name:'Synthetic spell',level:1,prepared:true,castingTime:'1 action',range:'60 feet',duration:'1 minute',concentration:true,description}];
  const packet=buildConversationContext({store:f.store,state:f.state,input:'I examine the spell’s rules.'}).packet;
  assert.equal(packet.current.character.spells[0].description,undefined);
  assert.equal(packet.current.character.spells[0].range,'60 feet');
  assert.equal(packet.current.character.spells[0].concentration,true);
  assert.equal(packet.current.character.spells[0].detailsAvailable,true);
  let start=0;const pieces=[];
  do{const result=read(f,'campaign_record_read',{collection:'actor-spells',id:'hero/test-spell',start,maxChars:24000});pieces.push(result.text);start=result.nextStart;}while(start!==null);
  assert.deepEqual(JSON.parse(pieces.join('')),f.state.character.spells[0]);
  f.state.character.conditions=[{name:'Synthetic extreme condition',completeRequiredState:'x'.repeat(250000)}];
  assert.throws(()=>buildConversationContext({store:f.store,state:f.state,input:'What is happening?'}),{code:'CONTEXT_CURRENT_STATE_TOO_LARGE'});
  assert.equal(f.state.character.conditions[0].completeRequiredState.length,250000);
});

test('import context preserves unknown HP, its selected rule sources and its exact pause without inheriting another instance',t=>{
  const f=fixture(t),archive=sourceFixture(),state=prepareSourceImport(archive,{reviewedDigest:archive.manifestSha256});
  f.store.create(state);
  const context=buildConversationContext({store:f.store,state,input:'What does my companion remember?'});
  assert.equal(context.packet.current.pendingDecision,state.pendingDecision);
  assert.deepEqual(context.packet.current.party[0].hp,state.party[0].hp);
  assert.equal(context.packet.rules.sourceSelection.instanceId,'fixture');
  assert.ok(context.packet.rules.sourceSelection.sourceReferences.some(ref=>ref.path==='rules/base.json'));
  assert.ok(!JSON.stringify(context.packet).includes('PRIVATE PROFILE SENTINEL'));
  const found=readCampaignContextTool({store:f.store,state,name:'campaign_source_search',args:{query:'PRIVATE PROFILE'}});
  assert.equal(found.rows[0].path,'owners/npcs.md');assert.equal(found.privateToDM,true);
  const exact=readCampaignContextTool({store:f.store,state,name:'campaign_source_read',args:{path:'owners/npcs.md'}});
  assert.equal(exact.text,'PRIVATE PROFILE SENTINEL');assert.equal(exact.sourceReferences[0].gitBlob,archive.files.find(file=>file.path==='owners/npcs.md').gitBlob);
  assert.equal(read(f,'campaign_source_search',{query:'PRIVATE PROFILE'}).available,false);
  assert.equal(buildConversationContext({store:f.store,state:f.state,input:'What rules apply?'}).packet.rules.sourceSelection,null);
});

test('source body retrieval supports large single-line records, verifies bytes, and never opens filesystem paths',t=>{
  const f=fixture(t),body='p'.repeat(30000)+' ORIGINAL SECRET '+ 'q'.repeat(30000),file=encodeSourceFile('owners/large.json',Buffer.from(body));
  f.state.sourceImport={archive:{source:{repository:'fixture/repository',commit:'f'.repeat(40)},files:[file]}};
  const search=read(f,'campaign_source_search',{query:'ORIGINAL SECRET'});
  assert.ok(search.rows[0].text.includes('ORIGINAL SECRET'));
  assert.ok(search.rows[0].text.length<=1600);
  assert.equal(search.rows[0].excerptComplete,false);
  let startChar=0;const pieces=[];
  do{const result=read(f,'campaign_source_read',{path:file.path,startLine:1,lineCount:1,startChar,maxChars:9000});pieces.push(result.text);startChar=result.nextStartChar;}while(startChar!==null);
  assert.equal(pieces.join(''),body);
  assert.throws(()=>read(f,'campaign_source_read',{path:'/etc/passwd'}),/exact imported source path/);
  f.state.sourceImport.archive.files[0].bytes=Buffer.from('altered').toString('base64');
  assert.throws(()=>read(f,'campaign_source_read',{path:file.path}),{code:'SOURCE_IMPORT_INVALID'});
});

test('private notes stay hypotheses and committed evidence remains separately readable without a new writer',t=>{
  const f=fixture(t);
  const note=f.store.saveNote(f.id,{id:'note-1',title:'A suspicion',body:'The ferryman may be the culprit.',tags:[],expectedRevision:0});
  const requestId=accept(f,'I ask about the seal.','He answers cautiously.',{playerReplies:[{input:'I rolled 14.',faces:[14]}],gameplayChanged:false});
  const before=f.store._exportPayload(f.id);
  const notes=read(f,'campaign_record_read',{collection:'player-note',id:'note-1'});
  assert.match(notes.sourceReferences[0].epistemicStatus,/hypothesis/);
  assert.equal(JSON.parse(notes.text).body,note.body);
  const evidence=read(f,'campaign_record_read',{collection:'accepted-evidence',id:requestId});
  assert.equal(JSON.parse(evidence.text).evidence.playerReplies[0].input,'I rolled 14.');
  assert.equal(f.state.known.facts.some(row=>String(row.text).includes('culprit')),false);
  assert.deepEqual(f.store._exportPayload(f.id),before);
  for(const tool of CAMPAIGN_CONTEXT_TOOLS){assert.equal(tool.strict,true);assert.equal(tool.parameters.additionalProperties,false);assert.deepEqual(tool.parameters.required,Object.keys(tool.parameters.properties));}
});
