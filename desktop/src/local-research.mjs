import {sourceRoutes} from './scene-index.mjs';
import {SRD_TOOL,lookup2014} from './srd-2014.mjs';
import {recall} from './campaign-memory.mjs';

function tool(name,description,fields) {
 const properties=Object.fromEntries(Object.entries(fields).map(([key,type])=>[key,{type}]));
 return {type:'function',name,description,strict:true,parameters:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}};
}
const optional=['string','null'];
export const RESEARCH_TOOLS=[
 tool('recall_memory','Search this save by subject, paraphrase or alias. actorId filters to actual speakers and listeners only, otherwise null. Use returned nextOffset or null.',{query:'string',actorId:optional,offset:['integer','null']}),
 tool('calculate','Evaluate add, subtract, multiply, divide, floor, ceil, min or max on one to 24 small numbers. Arithmetic only. Cannot roll dice or change records.',{operation:'string',values:'array'}),
 tool('local_research','Read pinned geography, local opportunity status and source leads. placeId accepts a stable ID, alias or exact place name, null for current. topic is city, politics, rules, creature, opportunity or general. query describes the subject (e.g. a monster name). No discovery, time or eligibility.',{topic:'string',query:'string',placeId:optional})
];
RESEARCH_TOOLS.push(SRD_TOOL);
RESEARCH_TOOLS[1].parameters.properties.values.items={type:'number'};
const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_CONTEXT_REQUEST'});};
const norm=v=>String(v||'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const slug=v=>norm(v).replaceAll(' ','-');
const maps=new WeakMap();
export async function geography(snap){
 const entry=snap?.index?.entries?.find(e=>e.path==='world/geography/hierarchy-v1.json');
 if(!entry||typeof snap.document!=='function')return null;
 const key=snap.repository||snap;
 const prior=maps.get(key);
 if(prior?.pin===snap.pin.indexSha256)return prior;
 const doc=await snap.document(entry,true), data=JSON.parse(doc.text);
 need(Array.isArray(data.nodes)&&data.nodes.length<=20000,'The geographic source is missing its bounded node list.');
 const names=new Map(),ids=new Map();
 for(const node of data.nodes){
  ids.set(node.id,node);
  for(const label of [node.name,node.display_name,...(node.aliases||[])]){
   if(typeof label!=='string')continue;
   const name=norm(label);
   if(!names.has(name))names.set(name,new Set());
   names.get(name).add(node.id);
  }
 }
 const value={pin:snap.pin.indexSha256,ids,names,source:snap.source(entry,doc.sha256,1,doc.text.split('\n').length,doc.projection?{projection:doc.projection,offsetBasis:'scoped edition'}:{})};
 maps.set(key,value);return value;
}
export async function sceneLeads(snap,state,placeId=null,topic='city',input=''){
 const current=state.scene.locationId||state.scene.id;
 const mode=placeId||current;
 const g=await geography(snap);
 const ids=g?.ids.has(mode)?[mode]:[...(g?.names.get(norm(mode))||[])];
 // Locally introduced sites may be children of an established district.
 const parents=new Map([...(state.known?.locations||[]),...(state.world?.locations||[])].map(p=>[p.id,p]));
 let parent=parents.get(mode),hops=0;
 while(!ids.length&&parent&&hops++<8){
   const link=parent.parentId;
   if(g?.ids.has(link))ids.push(link);
   else if(g?.names.has(norm(link)))ids.push(...g.names.get(norm(link)));
   parent=parents.get(link);
 }
 const nodes=[],pending=ids.length===1?[ids[0]]:[];
 const seen=new Set();
 while(pending.length&&nodes.length<12){
  const id=pending.shift(), n=g.ids.get(id);
  if(!n||seen.has(id))continue;
  seen.add(id);pending.push(...n.parent_ids||[]);
  nodes.push({id,name:n.name,kind:n.kind,parentIds:n.parent_ids,source:n.source?.path});
 }
 const city=nodes.find(n=>n.kind==='city'||n.kind==='city_state'||n.source?.startsWith('content/city-maps/'));
 const cityKey=(g?.ids.get(city?.id)?.city_map?.path||city?.source)?.match(/city-maps\/([a-z0-9-]+)\.json$/)?.[1]||slug(city?.name?.split(' / ')[0]);
 const continent=slug(nodes.find(n=>n.kind==='continent')?.name);
 const routes=await sourceRoutes(snap,state,{nodes,cityKey,continent,topic,input});
 const {sources,...routing}=routes||{sources:[],leads:[]};
 const here=state.world.actors.filter(a=>a.locationId===current);
 const quests=(state.known?.quests||[]).filter(q=>!['completed','failed','declined'].includes(q.status));
 const now=state.clock.day*1440+state.clock.minute;
 return {privateToDM:true,place:mode,matchIds:ids.slice(0,10),hierarchy:nodes,ambiguous:ids.length>1,
   atCurrentPlace:current===mode||ids.length===1&&ids[0]===current,
   currentContacts:here.map(a=>({id:a.id,visible:a.visible===true,known:state.known?.actors?.some(k=>k.id===a.id)||false})),
   activeTerms:quests.map(q=>({id:q.id,offerer:q.offererId??null,present:here.some(a=>a.id===q.offererId),status:q.status})).slice(-20),
   dueOrNext:(state.world.schemes||[]).filter(s=>s.status!=='resolved'&&Number.isSafeInteger(s.nextDue)).sort((a,b)=>a.nextDue-b.nextDue).slice(0,6).map(s=>({id:s.id,at:s.nextDue,due:s.nextDue<=now,resolver:s.resolver||'review_scheme'})),
   ...routing,sourceReferences:[...(g?[g.source]:[]),...sources],instruction:'Use world_read to check the exact source before relying on it. Geographic membership, preparation and presence confer no knowledge, permission, offer, distance, visibility or passable route. Verify obstacles, reach, actors and the current local quest status.'};
}
export async function research(service,ctx,name,args){
 if(name==='reference_2014')return lookup2014(args);
 if(name==='calculate'){
  const v=args.values,ops=new Map([['add',(a,b)=>a+b],['subtract',(a,b)=>a-b],['multiply',(a,b)=>a*b],['divide',(a,b)=>a/b],['min',Math.min],['max',Math.max],['floor',Math.floor],['ceil',Math.ceil]]);
  need(ops.has(args.operation)&&Array.isArray(v)&&v.length>0&&v.length<=24&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e12),'Use bounded finite numbers and a supported operation.');
  const fn=ops.get(args.operation),unary=['ceil','floor'].includes(args.operation);
  need(!unary||v.length===1,'Floor and ceil take one number.');
  const result=unary?fn(v[0]):v.reduce((a,b)=>{const n=fn(a,b);need(Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER,'The calculation is outside safe bounds.');return n;});
  return {result,source:'local arithmetic',changesState:false};
 }
 need(args.query.trim()&&args.query.length<=300,'Supply a concise query.');
 if(name==='recall_memory'){
  const offset=args.offset??0;
  need(Number.isSafeInteger(offset)&&offset>=0,'Choose a valid memory page.');
  return recall(service.store,ctx.state,args.query,{actorId:args.actorId,offset});
 }
 need(['city','rules','politics','creature','opportunity','general'].includes(args.topic)&&(!args.placeId||args.placeId.length<=200),'Choose a documented topic and place.');
 const leads=await sceneLeads(ctx.worldSnapshot,ctx.state,args.placeId,args.topic,args.query);
 const search=await ctx.worldSnapshot.search(args.query,{sharedOnly:!ctx.state.sourceImport,state:ctx.state,scope:args.topic==='rules'?'rules-reference':null,limit:5});
 return {...leads,results:search.results,warning:'A creature index is not a stat block. Use only verified 2014 mechanics. No arbitrary network or execution access.'};
}
