import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GUIDANCE_PATHS,makeGuidancePack} from '../src/project-guidance.mjs';
const args=process.argv.slice(2),value=name=>args.includes(name)?args[args.indexOf(name)+1]:null;
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
let input;
if(value('--input'))input=JSON.parse(readFileSync(value('--input'),'utf8'));
else{
 const commit=value('--commit');if(!/^[a-f0-9]{40}$/.test(commit||''))throw new Error('Supply an exact local Git --commit or a verified --input source set.');
 const git=(...params)=>execFileSync('git',params,{cwd:root,maxBuffer:4*1024*1024});
 input={commit,tree:git('rev-parse',commit+'^{tree}').toString().trim(),sources:GUIDANCE_PATHS.map(path=>({path,gitBlob:git('rev-parse',commit+':'+path).toString().trim(),text:new TextDecoder('utf-8',{fatal:true}).decode(git('show',commit+':'+path))}))};
}
const pack=makeGuidancePack(input),output=resolve(value('--output')||resolve(root,'desktop/content/project-guidance.seed.json'));
writeFileSync(output,JSON.stringify(pack,null,2)+'\n');
console.log(JSON.stringify({output,commit:pack.commit,tree:pack.tree,sources:pack.sources.length,packSha256:pack.packSha256}));
