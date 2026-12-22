import {GameService} from '../../src/game.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {catalog,fixture,classRow} from './fixtures.mjs';
import {freshBudget,rollTotal} from '../../src/mechanics-v5.mjs';
import {enemy} from './scene.mjs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const content=loadBundledContent();
const sheets=new Map();
export function hero(cls,l,sub){
 const id=[cls,l,sub].join('/');
 if(!sheets.has(id))sheets.set(id,fixture([classRow(cls,l,sub)]).character);
 return structuredClone(sheets.get(id));
}
export const service=new GameService({store:{},characterCatalog:catalog,content,conversationMode:'open'});
// No production dice overrides. Only this unconnected test instance uses fixture faces.
service.draw=(ctx,id,purpose,{actorId,sides,count=1,modifier=0,dc=null,mode='normal'})=>{
 const faces=Array.from({length:count},()=>sides===20?ctx.face:1);
 const total=rollTotal(faces,sides,mode,modifier);
 const roll={actorId,id:id+'-'+purpose,purpose,source:'test',sides,mode,faces,modifier,total,dc,...dc===null?{}:{success:total>=dc}};
 ctx.evidence.rolls.push(roll);
 return roll;
};
service.authorizeDMOperation=async(ctx)=>{if(ctx.denied)throw Object.assign(Error('Synthetic refusal'),{code:'ACTION_AUTHORITY_REQUIRED'});return {authorized:true}};
export function arena(h,foes=[enemy('Goblin','yard')]){
 const a=structuredClone(h),enemies=structuredClone(foes);
 const actors=[a,...enemies];
 const scene={id:'yard',name:'Training ground',approximate:false,coordinateScale:5,feetPerCell:5,gridSize:1,markers:actors.map((x,i)=>({id:x.id,x:2+i%6,y:2+Math.floor(i/6),visible:true})),solidAreas:[],blockedCells:[],difficultCells:[],cover:{}};
 const combat={encounterId:'practice',order:actors.map((x,i)=>({id:x.id,initiative:20-i})),index:0,round:1,budgets:Object.fromEntries(actors.map(x=>[x.id,freshBudget(x.speed)])),pendingReaction:null,advantages:{},allyIds:[a.id],hostileIds:enemies.map(x=>x.id)};
 const state={id:'test',revision:0,character:a,clock:{day:1,minute:480},authority:{delegateDice:true},rules:{edition:'2014'},party:[],combat,scene,world:{actors:enemies,checks:[],events:[],relationships:[],agreements:[],encounters:[{id:'practice',status:'active'}]},known:{actors:enemies.map(x=>({id:x.id,name:x.name})),facts:[]},pendingDecision:'Your decision'};
 return {id:state.id,base:structuredClone(state),state,content,openDM:true,trustVersion:1,tacticalVersion:11,modern:true,face:12,request:{requestId:randomUUID(),input:'Synthetic test',expectedRevision:0,command:{kind:'chat'}},evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'rules/synthetic-2014.md'}],proposals:[]}};
}
export function report(name){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-'+name+'-')),cases=[];
 console.log(dir);
 return {cases,async test(id,run){
  try{const details=await run();cases.push({id,pass:true,...details})}
  catch(e){cases.push({id,pass:false,message:e.message.slice(0,220),at:e.stack.split('\n')[1]?.trim().slice(-90)})}
 },finish(){
  const failures=cases.filter(x=>x.pass===false);
  writeFileSync(join(dir,'results.json'),JSON.stringify(cases));
  console.log(name,cases.length,'failures',failures.length,JSON.stringify(failures.slice(0,3)));
  if(failures.length)process.exitCode=1;
 }};
}
