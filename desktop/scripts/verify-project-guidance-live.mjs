// Opt-in public GitHub read verification. No account credential, local campaign
// or accepted gameplay file is opened by this script.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {ProjectGuidance,GUIDANCE_PATHS} from '../src/project-guidance.mjs';
const commit=process.argv[2],output=resolve(process.argv[3]||'test-results/project-guidance-live.json');
assert.match(commit||'',/^[a-f0-9]{40}$/);
const dir=mkdtempSync(join(tmpdir(),'sdnd-guidance-live-')),requests=[];
try{
 const repo=new ProjectGuidance({cacheDir:dir,seedPath:null,fetchImpl:async(url,options)=>{requests.push({url,method:options.method});return fetch(url,options);}});
 const current=await repo.snapshot({commit});assert.equal(current.status.source,'github');assert.equal(current.pin.commit,commit);assert.equal(current.sourceReferences.length,GUIDANCE_PATHS.length);
 const offline=await new ProjectGuidance({cacheDir:dir,seedPath:null,fetchImpl:()=>{throw new Error('Offline reopen attempted network');}}).snapshot({commit});
 assert.deepEqual(offline.pin,current.pin);assert.equal(offline.instructions,current.instructions);assert.deepEqual(offline.sourceReferences,current.sourceReferences);
 assert.ok(requests.every(row=>row.method==='GET'));assert.equal(requests.length,GUIDANCE_PATHS.length+2);
 const result={status:'passed',pin:current.pin,liveGitHubNetwork:true,credentialsUsed:false,requestCount:requests.length,requestMethods:['GET'],verifiedSourceCount:current.sourceReferences.length,instructionCharacters:current.instructions.length,characterNeutral:!(/\b(?:V|Valenthia|Mara|Fenar|Cirren|Elara|Soulknife|Reborn)\b/.test(current.instructions)),sourceReferences:current.sourceReferences,offlineReopenExact:true,campaignsOpened:0,gameplayEvents:0};
 assert.equal(result.characterNeutral,true);mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,requestCount:requests.length,verifiedSourceCount:result.verifiedSourceCount,output}));
}finally{rmSync(dir,{recursive:true,force:true});}
