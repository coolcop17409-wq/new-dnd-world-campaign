// Small verified source graph. It contains no player state. Selection below
// is computed anew per request so two saves may safely share a revision.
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
    if(!e||!snap.repository?.seedChunks?.has(e.gitBlob))continue;
    const doc=await snap.document(e,true);
    const heading=doc.text.split('\n',1)[0];
    regions.push({owner,title:heading});
  }
  const value={paths,templates,regions,links:cities?.interfaces||[],sources,pin:snap.pin.indexSha256,packages:new Map()};
  cache.set(key,value);return value;
}
async function dependencies(g,snap,t){
  if(!g.packages.has(t.id)){
    const sources=[];
    const packagePath=t.package||root+'packages/'+t.id+'.dependencies.json';
    const data=await read(snap,g.paths,packagePath,sources);
    const matches=r=>!!r?.blob&&g.paths.get(r.path)?.gitBlob===r.blob;
    const deps=data?.shared_dependencies||[];
    const ok=!!data&&data.template_id===t.id&&data.root?.path===t.source.path&&matches(data.root)&&deps.every(matches);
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
  const related=g.templates.filter(t=>t.track_id&&match?.track_ids?.includes(t.track_id));
  const regions=new Set(g.regions.filter(row=>cityKey&&(' '+norm(row.title)+' ').includes(' '+norm(cityKey)+' ')).map(r=>r.owner));
  const regional=g.templates.find(t=>regions.has(t.source.path));
  const spoken=norm(input);
  const direct=g.templates.filter(t=>t.title?.length>=6&&spoken.includes(norm(t.title))).slice(0,2);
  const continental=related.length?related:g.templates.filter(t=>continent&&t.source.path.startsWith(root+'continental-v1/'+continent+'-')).slice(0,2);
  const global=g.templates.filter(t=>t.track_id?.startsWith('GL-')&&(direct.includes(t)||match?.track_ids?.includes(t.track_id)));
  const shortlist=[...new Set([portfolio,...direct,regional,...continental,...global].filter(Boolean))].slice(0,7);
  const candidates=[];
  for(const t of shortlist){
    const d=await dependencies(g,snap,t);
    if(d.source)sources.push(d.source);
    const scope=t.track_id?.startsWith('GL-')?'global':t.track_id?'continental':t.scope;
    const quest=(state.known?.quests||[]).find(q=>q.templateId===t.id||q.definitionId===t.id);
    candidates.push({id:t.id,title:t.title,scope,owner:t.source.path,manifest:d.packagePath,rootAndDirectBlobsVerified:d.verified,
      status:quest?.status||'unplayed candidate',review:t.review||t.status,...(t.level_range?{levelRange:t.level_range}:{})});
    add(t.source.path,scope);
    if(t===portfolio)for(const path of d.dependencies.slice(0,5))add(path,'city support');
  }
  if(match)add(interfaces,'city to track relationship');
  if(cityKey){
    const npc=[...g.paths.keys()].filter(path=>path.startsWith('prep/dm-only/npcs/'+cityKey+'-'));
    const names=[spoken,...(state.known?.actors||[]).map(a=>norm(a.name))].join(' ');
    const score=p=>norm(p.split('/').at(-1).slice(cityKey.length+1,-3)).split(' ').filter(s=>s&&names.includes(s)).length;
    for(const p of npc.sort((a,b)=>score(b)-score(a)).slice(0,3))add(p,'candidate identity and motives');
  }
  if(topic==='politics'||/\b(government|law|politics|guild|faction|religion|trade)\b/.test(spoken)){
    for(const file of ['institutions-wardens','languages-magic-trade','foundations-divinity','human-states'])add('world/politics/'+file+'.md','setting');
  }
  if(topic==='creature')for(const path of g.paths.keys())if(path.startsWith('prep/dm-only/bestiary-index/')&&path.endsWith('manifest.json'))add(path,'creature index');
  return {leads:[...routes.values()],sources,candidates,trackIds:match?.track_ids||[],
    atlasAsset:cityKey?'atlas:city:'+cityKey:null,
    guidance:'Check each owner, dependencies, local access and signals before use. A matching title or a linked campaign track never creates a contact, offer, approval, rumor or outcome. A dependency mismatch requires review.'};
}
