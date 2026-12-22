// Pass the printed offline root and, optionally, signed-in observation files.
// Never merge pilots or repeat IDs into the primary timing distribution.
import {readFileSync,readdirSync,writeFileSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {rows,rules} from './fixtures.mjs';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]),paths=process.argv.slice(3);
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const output=mkdtempSync(join(tmpdir(),'sdnd-scorecard-'));
console.log(output);
const index=json(join(root,'index.json')),all={};
for(const result of index.results){
 const folder=join(root,result.path),evidence=readdirSync(folder).find(x=>x.startsWith('sdnd-'));
 if(evidence&&!['storage','soak'].includes(result.key))all[result.key]=json(join(folder,evidence,'results.json'));
}
const sample=paths.flatMap(path=>readFileSync(path,'utf8').trim().split(/\r?\n/).filter(Boolean).map(l=>JSON.parse(l)));
const schedule=rows('Signed-in schedule');
const measured=new Map();
for(const o of sample){
 assert.ok(schedule.some(s=>s[0]===o.id&&s[5]===o.category)&&!measured.has(o.id)&&!o.pilot,'Duplicate, pilot or unexpected signed-in trial '+o.id);
 measured.set(o.id,o);
}
const count=(a,f)=>a.filter(f).length;
// Keep the original mechanical proxy unchanged. Surface cases where
// reaching a command is a false positive or a player decision may be right.
const met=o=>o?.checked===true&&o.goal===true&&o.ms<30000;
function flag(o){
 if(!o)return 'Unrun';
 if(!o.checked)return 'Interrupted. Inspect separate replay evidence';
 if(o.creature==='Gibbering Mouther'&&o.goal!=null&&!o.startVerified)
  return 'Opening checks need review before crediting the action';
 if(o.creature==='Basilisk'&&o.goal!=null)
  return o.revisionDelta===0&&!o.rolls?.length?'Check player gaze choice':'Verify gaze decision before action';
 if(o.heldDice>0)return 'Inspect recorded but unused rolls';
 if(o.goal===false)return 'Inspect requested action and actual outcome';
 return '';
}
const stats=observations=>{
 const complete=observations.filter(x=>x.checked&&Number.isFinite(x.ms));
 const sorted=complete.map(x=>x.ms).sort((a,b)=>a-b);
 const pct=p=>sorted[Math.ceil(sorted.length*p)-1]??null;
 const n=observations.length,k=count(observations,met),p=k/n,z=1.959964,d=1+z*z/n;
 const center=(p+z*z/(2*n))/d,margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
 return {attempts:n,reopened:complete.length,errors:observations.filter(x=>x.error).map(({id,error})=>({id,error})),
   below30s:count(complete,x=>x.ms<30000),combatGoalBelow30s:k,flaggedFastGoals:count(observations,x=>met(x)&&!!flag(x)),goalMiss:count(complete,x=>x.goal===false),
   statisticalInterval:n&&observations.every(x=>['Player action','Compound action','Handoff'].includes(x.category))?[center-margin,center+margin]:null,
   p50:pct(.50),p95:pct(.95),p99:pct(.99),max:pct(1),slowest:complete.find(x=>x.ms===pct(1))?.id,
   ...Object.fromEntries(['calls','input','output','measured'].map(key=>[key,observations.reduce((a,o)=>a+(o[key]??o.usage?.[key]??0),0)]))};
};
const groups=Object.entries(Object.groupBy(sample,x=>x.category));
const combat=sample.filter(o=>['Player action','Compound action','Handoff'].includes(o.category));
const timing={scope:'Service submit through local readback in milliseconds. Checked means saved request and reopen succeeded. Goal checks are mechanical proxies only. Rendering and independent narrative grading are not measured.',interval:'Two-sided Wilson 95% for proxy outcomes, descriptive only. Sessions may be correlated.',total:stats(sample),combat:stats(combat),byCategory:Object.fromEntries(groups.map(([k,v])=>[k,stats(v)])),segments:{}};
for(const k of ['history','start','allies'])timing.segments[k]=Object.fromEntries(Object.entries(Object.groupBy(combat,x=>x[k])).map(([s,v])=>[s,stats(v)]));
const local=Object.fromEntries(Object.entries(all).map(([k,v])=>[k,{rows:v.length,pass:count(v,x=>x.pass===true),fail:count(v,x=>x.pass===false),excluded:count(v,x=>x.status==='above cap'),reviews:count(v,x=>x.status==='review'||x.scope==='review'||x.review?.length>0)}]));
const csv=(file,data)=>writeFileSync(join(output,file+'.csv'),data.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
const scores=[['Class','Level','Pillar','Core assignments','Subclass assignments','Probe passes','Probe failures','Probes missing','Signed planned','Signed attempted','Signed reopened','Service below 30s','Combat goal below 30s','Signed missing','Human review']];
const results=new Map((all.pillars||[]).map(x=>[x.id,x]));
for(const [,cls,l]of rows('Level grid'))for(const pillar of ['Combat','Social','Exploration']){
 const match=r=>r[1]===cls&&r[2]===l;
 const core=rows('Core cases').filter(r=>match(r)&&r[3]===pillar),shape=rows('Three pillars').filter(r=>match(r)&&r[4]===pillar);
 const tests=[...core,...shape].map(r=>results.get(r[0]));
 const goals=schedule.filter(r=>match(r)&&r[4]===pillar);
 const tried=goals.map(r=>measured.get(r[0])).filter(Boolean);
 scores.push([cls,l,pillar,core.length,shape.length,count(tests,x=>x?.pass),count(tests,x=>x?.pass===false),count(tests,x=>!x),goals.length,tried.length,count(tried,x=>x.checked),count(tried,x=>x.checked&&x.ms<30000),pillar==='Combat'?count(tried,met):'',goals.length-tried.length,'Unreviewed']);
}
csv('Scorecard',scores);
csv('Signed-in',[['Case','Class','Level','Subclass','Pillar','Type','Creature','Party','Start','History','Status','ms','Goal check','Calls','Error','Review flag'],...schedule.map(r=>{
 const o=measured.get(r[0]);return [...r.slice(0,10),!o?'unrun':o.checked?'reopened':'failure',o?.ms??o?.failureMs,o?.goal,o?.calls,o?.error,flag(o)];
})]);
const variants=new Map((all.variants||[]).filter(x=>x.pass).map(x=>[x.id,x]));
const registers=new Map((all.registers||[]).map(x=>[x.id,x]));
const moves=new Set((all.creatures||[]).filter(x=>x.pass&&x.moves>0).map(x=>x.id));
const grants=(all.grants||[]).filter(x=>x.pass);
const selected=new Set([...grants.filter(x=>x.kind==='secrets').map(x=>x.spell),...grants.flatMap(x=>x.offered??[]),
 ...(all.registers||[]).filter(x=>x.pass).flatMap(x=>x.offered??(x.spell?[x.spell]:[]))]);
const route=new Map(grants.filter(x=>['direct','adjudication'].includes(x.kind)).map(x=>[x.spell,x.kind]));
const choices=new Set((all.options||[]).filter(x=>x.status==='compiled').map(x=>x.option||x.id));
const above=new Set((all.options||[]).filter(x=>x.status==='above cap').map(x=>x.id.slice(11)));
csv('Review',[['Source','ID','Name','Observed scope','Further review'],...['Feature register','Spell register','Option register','Creature moves'].flatMap(key=>rows(key).map(r=>{
 const x=registers.get(r[0]),option=r[0].split('.').slice(1).join('.');
 const name=r[{'Feature register':4,'Spell register':1,'Option register':2,'Creature moves':6}[key]];
 let status=choices.has(option)?'selected':above.has(option)?'above level 8':x?.pass?x.scope:'unverified';
 if(variants.has(r[0]))status=variants.get(r[0]).kind;
 if(key==='Creature moves')status=moves.has(r[0].split('/')[0])?'description compared':'unverified';
 if(key==='Spell register'&&x?.pass){
  if(route.has(r[0]))status=route.get(r[0])==='direct'?'direct command listed':'DM required for effect';
  else if(selected.has(r[0]))status='special grant observed';
 }
 return [key,r[0],name,status,key==='Creature moves'?'Individual move adjudication':key==='Feature register'?'Independent source and child-action verification':key==='Spell register'?'Grant, casting and effect review':'Conditional branches and interactions'];
}))]);
const clean=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const comparison=rows('Rules cross-check').map(([id,cls,level,name,scope])=>{
 const ref=rules.features.rows.find(x=>x.index===id);
 assert.ok(ref&&ref.name===name&&ref.class.index===cls&&ref.level===level);
 const same=rows('Feature register').filter(r=>clean(r[1])===clean(cls)&&r[2]===level);
 const matches=same.filter(r=>clean(r[4])===clean(name));
 const decision=!ref.desc?.some(p=>p.trim())?'missing text':matches.length===1?'name and level only':matches.length>1?'ambiguous name':'needs mapping';
 return [id,cls,level,name,scope,decision,matches.map(r=>r[0]).join(' | '),matches.map(r=>registers.get(r[0])?.scope||'untested').join(' | '),same.map(r=>r[4]).join(' | '),'unreviewed'];
});
csv('Rules',[['SRD key','Class','Level','Feature','SRD scope','Match','Exact candidate IDs','Default sheet','Same-level options','Independent rule review'],...comparison]);
const crosscheck=Object.fromEntries(Object.entries(Object.groupBy(comparison,r=>r[5])).map(([k,v])=>[k,v.length]));
const summary={version:index.version,crosscheck,local,timing,unrun:schedule.filter(r=>!measured.has(r[0])).map(r=>r[0]),gates:{release:'unverified',combatNumericalMinimum:timing.combat.attempts===312&&timing.combat.combatGoalBelow30s>=297&&['Player action','Compound action','Handoff'].every(k=>timing.byCategory[k]?.combatGoalBelow30s>=99),uiTiming:'not measured',independentReview:'outstanding'}};
writeFileSync(join(output,'Summary.json'),JSON.stringify(summary,null,2));
console.log('Signed-in',sample.length,'remaining',summary.unrun.length,'combat',combat.length,'proxy below 30s',timing.combat.combatGoalBelow30s);
