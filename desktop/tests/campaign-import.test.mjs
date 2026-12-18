import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sourceFixture } from './fixtures/source-import-fixture.mjs';
import { CampaignStore } from '../src/store.mjs';
import { validateSourceArchive, sourceText, sourceBytes, previewSourceImport, prepareSourceImport, sourceCampaignView, sourceContentFor, validateSourceState, sourceDigest, treeHash, approvedWorldMap } from '../src/campaign-import.mjs';

const reseal=archive=>{const {manifestSha256,...body}=archive;archive.manifestSha256=sourceDigest(body);return archive;};
test('source archive binds exact bytes, commit, tree, packet and original inventory',()=>{
  const archive=sourceFixture(),parsed=validateSourceArchive(archive,{expectedRepository:'fixture/repository',expectedCommit:archive.source.commit});
  assert.equal(parsed.head.checkpoint,'D005-1100-FIXTURE');assert.equal(parsed.originalCount,1);
  assert.equal(sourceText(archive,'owners/npcs.md'),'PRIVATE PROFILE SENTINEL');assert.equal(Buffer.from(sourceText(archive,'owners/npcs.md')).compare(sourceBytes(archive,'owners/npcs.md')),0);
  assert.throws(()=>validateSourceArchive(archive,{expectedCommit:'f'.repeat(40)}),/differs/);
});
test('changed bytes, missing immutable originals, duplicate paths and changed connected packet fail',()=>{
  for(const mutate of [a=>a.files[0].bytes='AAAA',a=>a.files.shift(),a=>a.files.push(a.files[0]),a=>a.verification.packet.state.actors.v.hp.current=2,a=>a.commitObject=Buffer.from('tree '+a.source.tree+'\nchanged').toString('base64')]){
    const archive=sourceFixture();mutate(archive);reseal(archive);assert.throws(()=>validateSourceArchive(archive),e=>e.code==='SOURCE_IMPORT_INVALID');
  }
});
test('unsafe paths, Git path collisions and excessive nesting fail before processing',()=>{
  assert.throws(()=>treeHash([{path:'../outside',mode:'100644',gitBlob:'a'.repeat(40)}]),/Invalid Git tree/);
  assert.throws(()=>treeHash([{path:'a',mode:'100644',gitBlob:'a'.repeat(40)},{path:'a/b',mode:'100644',gitBlob:'a'.repeat(40)}]),/collision/);
  const a=sourceFixture();let x=a.extra={};for(let i=0;i<100;i++)x=x.n={};assert.throws(()=>validateSourceArchive(a),/structural limits/);
});
test('missing disclosure review is explicit and preserves exact private pending decision',()=>{
  const archive=sourceFixture({playerScene:false}),preview=previewSourceImport(archive),state=prepareSourceImport(archive);
  assert.equal(preview.canImport,true);assert.equal(preview.canPlay,false);assert.equal(preview.blockers[0].code,'PLAYER_SCENE_REVIEW');
  assert.equal(state.liveState.scene.pending,'PRIVATE PENDING SENTINEL');assert.ok(!JSON.stringify(preview).includes('PRIVATE'));
});
test('local import preserves current counters and unknown HP instead of stale sheet defaults',()=>{
  const archive=sourceFixture(),before=JSON.stringify(archive),state=prepareSourceImport(archive,{localId:'local-fixture',reviewedDigest:archive.manifestSha256});
  assert.equal(state.revision,0);assert.equal(state.initialization.acceptedEvents,0);assert.deepEqual(state.character.hp,{current:10,max:10});
  assert.equal(state.party[0].hp,null);assert.equal(state.party[0].speed,null);assert.equal(state.character.homebrew.rest.units,4);
  assert.equal(state.rules.homebrew.speciesLongToShortRest,true);assert.equal(JSON.stringify(archive),before);
  assert.throws(()=>prepareSourceImport(archive,{reviewedDigest:'0'.repeat(64)}),/changed after review/);
  assert.equal(sourceContentFor(state).adventure.actors.length,0);assert.equal(sourceContentFor(state).startingScene.id,'fixture-place');
});
test('renderer projection excludes originals, raw pause, profiles, schemes and DM preparation',()=>{
  const state=prepareSourceImport(sourceFixture()),view=sourceCampaignView(state),out=JSON.stringify(view);
  for(const sentinel of ['PRIVATE','sourceRecords','commitObject','baseline_original','gzip+base64'])assert.ok(!out.includes(sentinel),sentinel);
  assert.equal(view.pendingDecision,'Which visible path do you choose?');assert.equal(view.party[0].hp,null);
});
test('local source validation rejects invalid counters, time regression and changed original baseline',()=>{
  for(const mutate of [s=>s.character.resources.push({id:'invalid',current:-1,max:1}),s=>s.character.hp=null,s=>s.party[0].hp={current:4,max:2},s=>s.clock.day=1,s=>s.liveState.scene.pending='replacement',s=>s.character.inventory.push({id:'bad',name:'Bad item',quantity:-1})]){
    const state=prepareSourceImport(sourceFixture());mutate(state);assert.throws(()=>validateSourceState(state),e=>e.code==='SOURCE_IMPORT_INVALID');
  }
});
test('only bounded approved raster attachments project as data images',()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const a=sourceFixture();a.approvedAssets=[approvedWorldMap(png,{sourceFileId:'file_synthetic_fixture',uploadedName:'fixture.png'})];reseal(a);
  const view=sourceCampaignView(prepareSourceImport(a));assert.equal(view.atlas.maps.length,1);assert.ok(view.atlas.maps[0].asset.startsWith('data:image/png;base64,'));
  assert.throws(()=>approvedWorldMap(Buffer.from('<svg onload="bad()"/>'),{sourceFileId:'file_fixture',uploadedName:'bad.svg'}),/PNG raster/);
  a.approvedAssets[0].bytes=png.subarray(0,16).toString('base64');reseal(a);assert.throws(()=>validateSourceArchive(a),/PNG raster/);
});
test('source identity survives SQLite restart and portable independent import without gameplay events',t=>{
  const directory=mkdtempSync(join(tmpdir(),'source-import-test-'));let store;
  t.after(()=>{store?.close();rmSync(directory,{recursive:true,force:true});});
  const state=prepareSourceImport(sourceFixture(),{localId:'source-fixture'});store=new CampaignStore(directory);store.create(state);store.close();
  store=new CampaignStore(directory);const recovered=store.load(state.id);validateSourceState(recovered);
  assert.equal(recovered.sourceImport.archiveDigest,state.sourceImport.archiveDigest);assert.deepEqual(recovered.liveState,state.liveState);assert.equal(store.history(state.id).length,0);
  const exported=store.exportCampaign(state.id,join(directory,'fixture.sdndsave'));assert.ok(exported);
});
