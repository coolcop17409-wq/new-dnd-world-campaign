#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url)),v2=path.join(here,"../dynamic-v2");
const read=f=>JSON.parse(fs.readFileSync(f,"utf8")),code=f=>fs.readFileSync(f,"utf8");
const manifest=read(path.join(here,"manifest.json")),root=path.resolve(here,"../../../..");
for(const entry of [...manifest.inputs,...manifest.files]){
  const data=fs.readFileSync(path.join(root,entry.path));
  const sha=createHash("sha1").update(Buffer.from("blob "+data.length+"\0")).update(data).digest("hex");
  if(sha!==entry.blob_sha)throw Error("Manifest blob pin mismatch: "+entry.path);
}
const cat=read(path.join(v2,"catalogue.json")),policy=read(path.join(v2,"world-policy.json"));
const profiles=cat.rows.map(row=>Object.fromEntries(cat.columns.map((c,i)=>[c,cat.dictionaries[i][row[i]]])));
const engine=new Function(code(path.join(here,"engine.js"))+"\nreturn createEncounterEngineV3;")()(policy,code(path.join(v2,"engine.js")));
const [cmd,a,b,c,d]=process.argv.slice(2);let result;
if(cmd==="plan")result=engine.plan(profiles,read(b),a);
else if(cmd==="audit")result=engine.auditReachability(read(a));
else if(cmd==="pick")result=engine.pick(read(a),Number(b));
else if(cmd==="profiles")result=engine.profilePlan(read(a),Number(b),Number(c));
else if(cmd==="selection")result=engine.selectionPlan(read(a),Number(b),Number(c),read(d));
else if(cmd==="roster")result=engine.selectRoster(read(a),read(b));
else if(cmd==="profile")result=profiles.filter(p=>p.ref===a||p.group===a||p.family===a).map(p=>engine.classify(p));
else if(cmd==="travel")result=engine.travelPlan(read(a));
else if(cmd==="category")result=engine.category(Number(a));
else if(cmd==="severity")result=engine.severity(Number(a),b==="hostile");
else if(cmd==="check")result=new Function(code(path.join(here,"test.js"))+"\nreturn testEncounterV3;")()(engine,profiles,read(path.join(here,"route-test-context.json")));
else throw Error("Use plan CATEGORY CONTEXT | audit PLAN | pick TABLE FACE | profiles PLAN FAMILY_FACE SITUATION_FACE | selection PLAN FAMILY_FACE SITUATION_FACE OPTIONS | roster SELECTION FACES | travel CONTEXT | category FACE | severity FACE hostile | check");
console.log(JSON.stringify(result,null,2));
