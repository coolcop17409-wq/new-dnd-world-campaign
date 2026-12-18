import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeBlobs,encodeGitFiles} from '../scripts/git-blob-batch.mjs';
import {encodeSourceFile,gitObjectHash} from '../src/campaign-import.mjs';

const row = {path:'data/owner.json',gitBlob:gitObjectHash(Buffer.from('a'))};
const framed = (bytes, sha=gitObjectHash(bytes)) => Buffer.concat([
  Buffer.from(`${sha} blob ${bytes.length}\n`), bytes, Buffer.from('\n')
]);

test('batch export preserves order, duplicate objects, binary and empty files',()=>{
  const bodies = [Buffer.from([10,0,13,255,10]),Buffer.alloc(0),Buffer.from([10,0,13,255,10])];
  const rows = bodies.map((b,i)=>({path:`data/entry-${i}.json`,gitBlob:gitObjectHash(b)}));
  const output = Buffer.concat(bodies.map(b=>framed(b)));
  assert.deepEqual(decodeBlobs(rows,output),rows.map((r,i)=>encodeSourceFile(r.path,bodies[i])));
  assert.deepEqual(encodeGitFiles('.',[]),[]);
});

test('batch export rejects missing, corrupt, substituted, truncated and extra data',()=>{
  const good = framed(Buffer.from('a'));
  for (const bytes of [
    Buffer.from(row.gitBlob+' missing\n'),framed(Buffer.from('b')),
    framed(Buffer.from('b'),row.gitBlob),Buffer.alloc(0),good.subarray(0,-1),
    Buffer.concat([good,good]),Buffer.from(row.gitBlob+' tree 1\na\n')
  ]) assert.throws(()=>decodeBlobs([row],bytes));
  assert.throws(()=>encodeGitFiles('.', [{...row,gitBlob:row.gitBlob+'\nHEAD'}]),/Invalid source/);
});
