// The installer may only contain audited shared editions of the source text.
// Never package the development cache, campaign folders or a raw repository.
import {readFileSync,writeFileSync,readdirSync,copyFileSync,mkdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {describeRelease,validateRelease} from '../src/shared-release.mjs';
import {assertScopedSeed} from '../src/shared-projection.mjs';
const dir=fileURLToPath(new URL('../content/',import.meta.url));
const out=fileURLToPath(new URL('../release-content/',import.meta.url));
mkdirSync(out,{recursive:true});
const files=readdirSync(dir);
const seeds=['world-repository.seed.json','project-guidance.seed.json','visual-repository.seed.json'];
assert.ok(lstatSync(out).isDirectory());
for(const name of readdirSync(out))assert.ok(files.includes(name)&&lstatSync(join(out,name)).isFile(),'Unexpected release entry '+name);
await import('./build-shared-seed.mjs');
const read=name=>readFileSync(join(out,name));
for(const seed of seeds)assertScopedSeed(seed,read(seed),JSON.parse(read(seed)));
for(const name of files){
  if(seeds.includes(name)||name==='shared-release.json'||/^world-repository\.part-/.test(name))continue;
  assert.match(name,/^(2014-CREDITS\.md|2014-reference\.json\.gz|README\.md|RIGHTS\.md|(?:adventure|atlas|character-options(?:\.manifest)?|homebrew-rules(?:\.manifest)?|manifest|rules|starters|starting-scene)\.json|atlas-geometry\.json\.gz|visual-repository\.[a-f0-9]{64}\.png)$/);
  assert.ok(lstatSync(join(dir,name)).isFile());
  copyFileSync(join(dir,name),join(out,name));
}
const manifest=validateRelease(describeRelease(1,read(seeds[0]),read(seeds[1])));
writeFileSync(join(out,'shared-release.json'),JSON.stringify(manifest,null,2)+'\n');
assert.deepEqual(readdirSync(out).sort(),files.sort());
