// Distribution contains scoped reference editions. Full Git blob identity
// remains available for integrity checks and old request receipts.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {digestText,sharedText,cityProjection,sourceProjection} from '../src/shared-projection.mjs';
import {gitBlobHash} from '../src/world-retrieval.mjs';
import {makeGuidancePack,sharedGuidance} from '../src/project-guidance.mjs';
import {validateVisualSource} from '../src/visual-repository.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=join(root,'release-content');
mkdirSync(out,{recursive:true});
const read=name=>readFileSync(join(root,'content',name));
const fingerprints={};
const write=(name,data)=>{
 const body=Buffer.from(JSON.stringify(data));
 fingerprints[name]=digestText(body);
 writeFileSync(join(out,name),body);
};
const world=JSON.parse(read('world-repository.seed.json'));
const paths=new Map(world.index.entries.map(row=>[row.gitBlob,row.path]));
world.projections={};
for(const c of world.chunks){
 assert.match(c.file,/^world-repository\.part-\d{3}\.json\.gz$/);
 const raw=read(c.file);
 assert.equal(digestText(raw),c.sha256);
 const rows=JSON.parse(gunzipSync(raw,{maxOutputLength:8*1024*1024}));
 for(const row of rows){
  assert.equal(gitBlobHash(Buffer.from(row.text)),row.gitBlob);
  const path=paths.get(row.gitBlob);assert.ok(path);
  const text=sharedText(path,row.text);
  if(text!==row.text){
    world.projections[row.gitBlob]={sha256:digestText(text),originalSha256:digestText(row.text),version:1};
    row.text=text;
  }
 }
 // Uncompressed DEFLATE inside ASAR for cross-OS reproducibility. The outer
 // installer compresses all files together.
 const bytes=gzipSync(Buffer.from(JSON.stringify(rows)),{level:0});bytes[9]=255;
 assert.ok(bytes.length<2*1024*1024);
 c.bytes=bytes.length;c.sha256=digestText(bytes);
 writeFileSync(join(out,c.file),bytes);
}
write('world-repository.seed.json',world);
const guidance=JSON.parse(read('project-guidance.seed.json'));
assert.deepEqual(makeGuidancePack(guidance),guidance);
guidance.sources=guidance.sources.map(row=>sourceProjection(row,sharedGuidance(row.path,row.text)));
guidance.projected=true;
write('project-guidance.seed.json',guidance);
const visual=JSON.parse(read('visual-repository.seed.json'));
validateVisualSource(visual.index);
visual.index.approvals=visual.index.approvals.map(row=>sourceProjection(row,''));
visual.index.citySources=visual.index.citySources.map(row=>sourceProjection(row,JSON.stringify(cityProjection(JSON.parse(row.text),true))));
visual.index.projected=true;
write('visual-repository.seed.json',visual);
console.log('Scoped reference fingerprints',fingerprints);
