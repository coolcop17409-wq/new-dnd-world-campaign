// Build only from the reviewed source tracked alongside this desktop tree.
// Production never fetches or evaluates JS. A different Git blob is an engine upgrade.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir=new URL('../src/compiled/',import.meta.url);
mkdirSync(dir,{recursive:true});
for(const [module,identity,expected] of [
  ['mechanics','mechanicsBlob','a21abb76e8ab71fdfe6f109e8cc895a2ead195bf'],
  ['world-clock','worldClockBlob','3f674abcebb40680e0c283c6c8e81de1a1e2a7f9'],
  ['information-network','informationNetworkBlob','67d958538fd6b0ec29f2ce33afdc7397837d56ea']
]){
  const input=new URL('../../engine/'+module+'.js',import.meta.url);
  const body=readFileSync(input,'utf8').replaceAll('\r\n','\n');
  const blob=createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
  assert.equal(blob,expected,'Review the changed shared engine and compatibility tests before changing the build pin.');
  const source='// Generated from engine/'+module+'.js. Never edit.\nexport const '+identity+'="'+blob+'";\nexport default '+body+';\n';
  writeFileSync(new URL(module+'.mjs',dir),source);
}

await import('./compile-instructions.mjs');
