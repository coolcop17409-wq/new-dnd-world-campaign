#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const cat=read(path.join(here,'catalogue.json')),p=read(path.join(here,'world-policy.json'));
const profiles=cat.rows.map(row=>Object.fromEntries(cat.columns.map((c,i)=>[c,cat.dictionaries[i][row[i]]])));
const engine=new Function('policy',fs.readFileSync(path.join(here,'engine.js'),'utf8')+'\nreturn createEncounterEngine(policy);')(p);
const [cmd,arg,file]=process.argv.slice(2);let r;
if(cmd==='plan')r=engine.plan(profiles,read(file),arg);
else if(cmd==='pick')r=engine.pick(read(arg),Number(file));
else if(cmd==='travel')r=engine.travelPlan(read(arg));
else if(cmd==='category')r=engine.category(Number(arg));
else if(cmd==='severity')r=engine.severity(Number(arg),file==='hostile');
else if(cmd==='profile')r=profiles.filter(x=>x.ref===arg||x.group===arg||x.family===arg);
else if(cmd==='check'){const c=read(path.join(here,'example-context.json'));const a=engine.plan(profiles,c,'monster'),b=engine.plan(profiles,c,'humanoid');r={profiles:profiles.length,unique:new Set(profiles.map(x=>x.ref)).size,groups:new Set(profiles.map(x=>x.group)).size,allClassified:profiles.every(x=>x.habitats?.length),monsterFamilies:a.eligibleFamilies,humanoidFamilies:b.eligibleFamilies};r.pass=r.profiles===3809&&r.unique===3809&&r.groups===3480&&r.allClassified&&r.monsterFamilies===199&&r.humanoidFamilies===7;if(!r.pass)process.exitCode=1;}
else {console.error('Use plan CATEGORY CONTEXT.json | pick PLAN.json FACE | travel CONTEXT.json | category FACE | severity FACE hostile | profile REF | check');process.exit(2);}
console.log(JSON.stringify(r,null,2));
