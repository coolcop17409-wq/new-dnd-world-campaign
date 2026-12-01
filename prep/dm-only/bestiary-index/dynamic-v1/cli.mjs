#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../../../..');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const manifest=read(path.join(here,'manifest.json'));
const policy=read(path.join(here,'world-policy.json'));
const engine=new Function('policy',fs.readFileSync(path.join(here,'engine.js'),'utf8')+'\nreturn createEncounterEngine(policy);')(policy);
function load(category,ctx,all=false){
 const kinds=category==='monster'?['natural_candidate']:category==='humanoid'?['generic_role']:[];
 const admission=new Set((ctx?.admissions??[]).map(a=>a.ref));
 return manifest.shards.filter(s=>all||kinds.includes(s.kind)||s.kind==='conditional'&&admission.size&&[...admission].some(x=>x.localeCompare(s.min)>=0&&x.localeCompare(s.max)<=0)).flatMap(s=>read(path.join(root,s.path)).profiles);
}
const [command,arg,contextFile]=process.argv.slice(2);
let result;
if(command==='plan'){const ctx=read(contextFile);result=engine.plan(load(arg,ctx),ctx,arg);}
else if(command==='pick'){const table=read(arg);result=engine.pick(table,Number(contextFile));}
else if(command==='travel'){result=engine.travelPlan(read(arg));}
else if(command==='category'){result=engine.category(Number(arg));}
else if(command==='severity'){result=engine.severity(Number(arg),contextFile==='hostile');}
else if(command==='classify'){const upstream=read(path.join(root,manifest.sourceManifest));const raw=upstream.raw_shards.flatMap(s=>read(path.join(root,s.path)).files.flatMap(f=>f.rows));const groups=upstream.identity_shards.flatMap(s=>read(path.join(root,s.path)).groups);result=engine.compile(raw,groups,upstream);}
else if(command==='check'){const a=load('monster',{},true);result={profiles:a.length,identities:new Set(a.map(x=>x.group)).size,uniqueRefs:new Set(a.map(x=>x.ref)).size,expected:manifest.classifiedProfiles};if(result.profiles!==manifest.classifiedProfiles||result.uniqueRefs!==manifest.classifiedProfiles||result.identities!==manifest.identityGroups)process.exitCode=1;}
else {console.error('Use: plan CATEGORY CONTEXT.json | pick FROZEN_PLAN.json FACE | travel TRAVEL_CONTEXT.json | category FACE | severity FACE hostile | classify | check');process.exit(2);}
console.log(JSON.stringify(result,null,2));
