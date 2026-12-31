// Small verified source graph. It contains no player state. Selection below
// is computed anew per request so two saves may safely share a revision.
import {adventureGuide,adventureNames,recentActivities} from './adventure-fieldbook.mjs';
import {matchProfiles} from './npc-index.mjs';
import {sharedPath} from './shared-projection.mjs';
const cache=new WeakMap();
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const root='content/adventure-templates/';
const interfaces=root+'continental-v1/city-interfaces.json';
const indexPath=root+'index.json';
const regionalPath=root+'regional-v1/inventory.json';
const sourceFor=(snap,e,d)=>snap.source(e,d.sha256,1,d.text.split('\n').length,d.projection?{projection:d.projection,offsetBasis:'scoped edition'}:{});
async function read(snap,paths,path,sources){
  const e=paths.get(path);
  if(!e||!snap.document)return null;
  const doc=await snap.document(e,true);
  if(!doc.text)return null;
  sources.push(sourceFor(snap,e,doc));
  return JSON.parse(doc.text);
}
async function graph(snap){
  const key=snap.repository||snap;
  const previous=cache.get(key);
  if(previous?.pin===snap.pin.indexSha256)return previous;
  const paths=new Map(snap.index.entries.filter(e=>sharedPath(e.path)).map(e=>[e.path,e]));
  const sources=[];
  const registry=await read(snap,paths,indexPath,sources);
  const cities=await read(snap,paths,interfaces,sources);
  const regional=await read(snap,paths,regionalPath,sources);
  const templates=(registry?.templates||[]).filter(t=>typeof t.source?.path==='string'&&paths.get(t.source.path)?.gitBlob===t.source.blob);
  const regions=[];
  // Derive city membership from the verified regional owner heading, not
  // guessed initials. Only consult already bundled records during setup.
  for(const owner of new Set((regional?.cases||[]).map(r=>r.owner))){
    const e=paths.get(owner);
    if(!e||!(snap.repository?.hasObject?.(snap.index,e)||snap.repository?.seedChunks?.has(e.gitBlob)))continue;
    const doc=await snap.document(e,true);
    // An approach *toward* a city or a hamlet miles outside it is not a
    // local starting point. Prefer the actual first-step anchor.
    const anchor=doc.text.match(/^\*\*Anchor\/first step:\*\* (.+)$/m)?.[1];
    const heading=doc.text.split('\n',1)[0].split(' — ').at(-1);
    regions.push({owner,location:norm(anchor||heading)});
  }
  const value={paths,templates,regions,links:cities?.interfaces||[],sources,pin:snap.pin.indexSha256,packages:new Map()};
  cache.set(key,value);return value;
}
async function dependencies(g,snap,t){
  if(!g.packages.has(t.id)){
    const sources=[];
    const packagePath=t.package||(t.id==='city-gorvath-v1'&&t.source.blob==='a5bf1a5a935c006431621c9e55e16905927abe72'
      ?root+'city-v1/gorvath.dependencies.json':root+'packages/'+t.id+'.dependencies.json');
    const data=await read(snap,g.paths,packagePath,sources);
    const matches=r=>!!r?.blob&&g.paths.get(r.path)?.gitBlob===r.blob;
    const deps=data?.shared_dependencies||[];
    let ok=!!data&&data.template_id===t.id&&data.root?.path===t.source.path&&matches(data.root)&&deps.every(matches);
    if(ok&&['city-harrowdelve-v1','city-gorvath-v1'].includes(t.id)){
      const docs=await Promise.all([data.root,...deps].map(r=>snap.document(g.paths.get(r.path),true)));
      ok=deps.length===5&&new Set(deps.map(r=>r.path)).size===5&&docs.every(d=>!!d.text?.trim());
      if(t.id==='city-harrowdelve-v1')ok=ok&&!!data.localSupport&&docs.at(-1).text.includes('centerbridge-exchange');
    }
    g.packages.set(t.id,{packagePath,source:sources[0],verified:ok,dependencies:ok?deps.map(d=>d.path):[]});
  }
  return g.packages.get(t.id);
}
// Keep discovery and local adaptation on the same vetted graph and package pins.
export async function adventureCatalogue(snapshot){
  if(!snapshot?.index?.entries||!snapshot.document||!snapshot.pin?.indexSha256)return;
  const g=await graph(snapshot);
  return {
    templates:g.templates,entries:g.paths,sources:g.sources,
    packageFor:t=>dependencies(g,snapshot,t),
    cityLink:id=>g.links.find(link=>link.city_template_id===id&&g.paths.get(link.city_source?.path)?.gitBlob===link.city_source?.blob&&
      g.templates.some(t=>t.id===id&&t.source.path===link.city_source?.path))
  };
}

// Join the local quest to its actual undertaking *before* ranking. An
// owner file can contain several independent, separately declined templates.
export function templateStatuses(state,templates){
  const quests=state.known?.quests||[];
  const owners=state.world?.living?.owners||[];
  const byId=new Set(templates.map(t=>t.id));
  const byQuest=new Map(quests.map(q=>[q.id,q]));
  const byOwner=new Map(quests.filter(q=>q.undertakingId).map(q=>[q.undertakingId,q]));
  const status=new Map(),joined=new Set();
  const matches=(t,title)=>adventureNames(t).some(name=>norm(name).length>=6&&norm(name)===norm(title));
  for(const owner of owners){
    const quest=byQuest.get(owner.questId)||byOwner.get(owner.id);
    const id=[owner.templateId,owner.definition?.id,quest?.templateId,quest?.definitionId].find(id=>byId.has(id));
    const stage=quest?.status||owner.opening?.stage||owner.status||'in preparation';
    if(id)status.set(id,stage);
    else if(owner.template){
      const sameFile=templates.filter(t=>t.source.path===owner.template);
      const named=sameFile.filter(t=>[quest?.title,owner.name,owner.definition?.title].some(title=>matches(t,title)));
      // A legacy single-file link may not identify a section. Do not
      // recycle that file until its particular adaptation is established.
      if(named.length===1)status.set(named[0].id,stage);
      else for(const t of sameFile)status.set(t.id,sameFile.length===1?stage:'verify existing adaptation');
    }else continue;
    if(quest)joined.add(quest.id);
  }
  for(const q of quests){
    if(joined.has(q.id))continue;
    const id=[q.templateId,q.definitionId].find(id=>byId.has(id));
    if(id)status.set(id,q.status||'recorded');
    else if(!q.templateId&&!q.definitionId){
      for(const t of templates)if(matches(t,q.title))status.set(t.id,q.status||'recorded');
    }
  }
  return status;
}
export function withinLevels(state,t){
  const range=t.level_range,level=state.character?.level;
  return !Array.isArray(range)||range.length!==2||!Number.isInteger(level)||(level>=range[0]&&level<=range[1]);
}

export async function sourceRoutes(snap,state,{nodes,cityKey,continent,topic,input}){
  if(!snap?.index?.entries||!snap.pin?.indexSha256)return null;
  const g=await graph(snap);
  const sources=[...g.sources],routes=new Map();
  const add=(path,role)=>{
    const e=g.paths.get(path);
    if(e&&!routes.has(path)&&routes.size<19)routes.set(path,{role,path,gitBlob:e.gitBlob,scope:e.scope});
  };
  const city=cityKey&&'city-'+cityKey+'-v1';
  const portfolio=g.templates.find(t=>t.id===city);
  const match=g.links.find(r=>r.city_template_id===city&&r.city_source?.blob===portfolio?.source.blob&&r.city_source?.path===portfolio?.source.path);
  if(cityKey)add('content/city-maps/'+cityKey+'.json','districts and place descriptions');
  for(const node of nodes)add(node.source,node.kind);
  if(topic==='rules')add('rulesets/dnd5e-2014/base.json','rules');
  add('world/economy-models/grain-into-gold-inspired-v1.json','economy and funding');
  const profiles=await matchProfiles(snap,state,cityKey?[...g.paths.values()].filter(e=>e.path.startsWith('prep/dm-only/npcs/'+cityKey+'-')):[],input);
  for(const p of profiles.matches.slice(0,3))add(p.entry.path,'candidate identity and motives');
  const related=g.templates.filter(t=>t.track_id&&match?.track_ids?.includes(t.track_id));
  const regions=new Set(g.regions.filter(row=>cityKey&&(row.location+' ').startsWith(norm(cityKey)+' ')).map(r=>r.owner));
  const statuses=templateStatuses(state,g.templates);
  const recent=recentActivities(state.known?.quests||[],g.templates);
  const repeat=t=>Number(recent.has(adventureGuide(t)?.activity));
  const choices=g.templates.filter(t=>regions.has(t.source.path)&&!statuses.get(t.id)&&withinLevels(state,t));
  let regional;
  for(const t of choices.sort((a,b)=>repeat(a)-repeat(b))){
    if((await dependencies(g,snap,t)).verified){regional=t;break;}
  }
  const spoken=norm(input);
  const direct=g.templates.filter(t=>adventureNames(t).some(name=>name.length>=6&&spoken.includes(norm(name)))).slice(0,2);
  const continental=related.length?related:g.templates.filter(t=>continent&&t.source.path.startsWith(root+'continental-v1/'+continent+'-')).slice(0,2);
  const global=g.templates.filter(t=>t.track_id?.startsWith('GL-')&&(direct.includes(t)||match?.track_ids?.includes(t.track_id)));
  const shortlist=[...new Set([portfolio,...direct,regional,...continental,...global].filter(Boolean))].slice(0,7);
  const candidates=[];
  for(const t of shortlist){
    const d=await dependencies(g,snap,t);
    if(d.source)sources.push(d.source);
    const scope=t.track_id?.startsWith('GL-')?'global':t.track_id?'continental':t.scope;
    // A player can ask about a distant city by name. Keep the research
    // lead, but never treat its residents or adventure as local.
    const outside=(scope==='regional'&&!regions.has(t.source.path))||(scope==='city'&&t.id!==city);
    const status=statuses.get(t.id)||(outside?'verify location':!withinLevels(state,t)?'outside authored levels':undefined);
    const names=adventureNames(t);
    const recorded=statuses.has(t.id)&&(state.known?.quests||[]).find(q=>
      (q.templateId||q.definitionId)?(q.templateId||q.definitionId)===t.id:
        names.some(name=>norm(name)===norm(q.title)));
    const title=statuses.has(t.id)?recorded?.title||t.title:names[0];
    candidates.push({id:t.id,title,scope,owner:t.source.path,...(outside?{differentRegion:true}:{}),manifest:d.packagePath,rootAndDirectBlobsVerified:d.verified,
      status:status||'unplayed candidate',review:t.review||t.status,...(t.level_range?{levelRange:t.level_range}:{})});
    add(t.source.path,scope);
    if(t===portfolio)for(const path of d.dependencies.slice(0,5))add(path,'city support');
  }
  if(match)add(interfaces,'city to track relationship');
  if(topic==='politics'||/\b(government|law|politics|guild|faction|religion|trade)\b/.test(spoken)){
    for(const file of ['institutions-wardens','languages-magic-trade','foundations-divinity','human-states'])add('world/politics/'+file+'.md','setting');
  }
  if(topic==='creature')for(const path of g.paths.keys())if(path.startsWith('prep/dm-only/bestiary-index/')&&path.endsWith('manifest.json'))add(path,'creature index');
  return {leads:[...routes.values()],sources,candidates,...(profiles.ambiguous.length?{ambiguousPeople:profiles.ambiguous,identityCheck:'Resolve the local identity privately before consulting a profile.'}:{}),trackIds:match?.track_ids||[],
    atlasAsset:cityKey?'atlas:city:'+cityKey:null,
    guidance:'Check each owner, dependencies, local access and signals before use. A matching title or a linked campaign track never creates a contact, offer, approval, rumor or outcome. A dependency mismatch requires review.'};
}
