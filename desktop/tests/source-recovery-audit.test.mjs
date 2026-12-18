import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeSourceFile,sourceJSON} from '../src/campaign-import.mjs';
import {inspectSourceCampaign} from '../src/source-runtime.mjs';
import {readCampaignContextTool} from '../src/conversation-context.mjs';
import {recoveryAudit} from '../src/source-recovery-audit.mjs';

function example(){
  const file=(path,row)=>encodeSourceFile(path,Buffer.from(JSON.stringify(row)));
  const chunk=(id,data={})=>file('automation/recovery/chunks/D300/'+id+'.json',{request_id:id,...data});
  const old=chunk('wrong',{story:'excluded-example',source_checkpoint:'pause'});
  const prior=chunk('earlier',{story:'excluded-example'}),replacement=chunk('corrected',{source_checkpoint:'pause',
    supersedes:['earlier'],superseded_blobs:{[prior.path]:prior.gitBlob}});
  const gate=file('automation/recovery/mode.json',{rng_gate:{correction_checkpoint:'pause',voided_blobs:{[old.path]:old.gitBlob}}});
  return {old,prior,replacement,archive:{source:{repository:'fixture/local',commit:'fixture'},files:[old,prior,replacement,gate]}};
}
test('voided and superseded results direct the DM to the correction and preserve original bytes',()=>{
  const {old,prior,replacement,archive}=example(),state={sourceImport:{archive}};
  const read=(name,args)=>readCampaignContextTool({state,name,args});
  const hits=read('campaign_source_search',{query:'excluded-example'});
  assert.equal(hits.rows.length,2);
  for(const row of hits.rows){
    assert.equal(row.status,row.path===old.path?'voided':'superseded');
    const direct=read('campaign_source_read',{path:row.path});
    const legacy=inspectSourceCampaign({state},{kind:'source',id:row.path+'#L1-L1'}).result;
    for(const x of [row,direct,legacy]){
      assert.equal(x.auditOnly,true);assert.equal(x.replacement,replacement.path);assert.doesNotMatch(x.text,/excluded-example/);
    }
  }
  assert.equal(sourceJSON(archive,prior.path).story,'excluded-example');
  assert.match(read('campaign_source_read',{path:replacement.path}).text,/corrected/);
});
test('different bytes at the same path cannot inherit a void or supersession',()=>{
  const {archive,old,prior}=example();
  for(const row of [old,prior]){
    archive.files[archive.files.indexOf(row)]=encodeSourceFile(row.path,Buffer.from('{"request_id":"different"}'));
  }
  assert.equal(recoveryAudit(archive,old.path),null);assert.equal(recoveryAudit(archive,prior.path),null);
});

test('a scoped correction points to evidence without voiding the rest of an accepted record',()=>{
  const {archive}=example();
  const original=encodeSourceFile('automation/recovery/chunks/D301/one.json',
    Buffer.from(JSON.stringify({request_id:'PLAY-REC-A',story:'preserve the visit'})));
  const correction=encodeSourceFile('automation/recovery/chunks/D301/two.json',
    Buffer.from(JSON.stringify({request_id:'PLAY-REC-B',source_evidence:'Correction to a quote in PLAY-REC-A @'+original.gitBlob})));
  archive.files.push(original,correction);
  const value=readCampaignContextTool({state:{sourceImport:{archive}},name:'campaign_source_read',args:{path:original.path}});
  assert.equal(value.auditOnly,false);
  assert.equal(value.authority,correction.path);
  assert.match(value.text,/preserve the visit/);
});
