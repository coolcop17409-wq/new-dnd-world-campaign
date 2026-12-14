// Projection is applied to an entire verified record before paging, search,
// or indexing. No filter can be bypassed by asking for a neighboring slice.
import {createHash} from 'node:crypto';
export const digestText=text=>createHash('sha256').update(text).digest('hex');
export const personal=/\b(?:Valenthia|Mara Venn|Fenar|Cirren|Tessa Morwyn|Day\s*\d+|D\d{2,4}T\d{2}|current checkpoint|accepted campaign history|player override|V['’]s)\b/i;
const privateLine=line=>personal.test(line)||/\bV\b|Known history:|campaigns\/|trackers\/|private[_ -]history|live\/current\.json|^\s*<!-- Source:/i.test(line);
export function sharedPath(path){
  if(path.startsWith('prep/dm-only/bestiary-index/')&&/(?:README\.md|route-test-context\.json|test-report\.json)$/.test(path))return false;
  return !/^(?:prep\/dm-only\/(?:city-adventures|world-development|adventures)\/|content\/(?:index\.json|atlas-editorial\/|adventure-templates\/(?:companion-v1\/|packages\/companion-|curation-report))|rulesets\/examples\/)/.test(path);
}
const pick=(r,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]));
export function cityProjection(data,geometry=false){
  const city=pick(data,['schema_version','city_id','city_name','parent_world_name','coordinate_plane']);
  city.base_image=pick(data.base_image||{},['sha256','width','height']);
  for(const type of ['districts','locations']){
    city[type]=(data[type]||[]).map(row=>{
      const result=pick(row,['id','name','kind','district','district_id','anchor','polygon','color','xy']);
      if(!geometry&&typeof row.description==='string'){
        const base=row.description.split(/\n*(?:known history|campaign history|played history):/i)[0].trim();
        if(base&&!privateLine(base))result.description=base;
      }
      return result;
    }).filter(row=>!privateLine(row.name||''));
  }
  return city;
}
// Exact unchanged bytes for clean sources. Explicit schemas drop instance-only
// fields for mixed owners. Omitted lines never establish negative evidence.
export function sharedText(path,text){
  if(!sharedPath(path)||!text)return '';
  if(path.startsWith('prep/dm-only/bestiary-index/'))return text;
  if(path.endsWith('.json')){
    let data;
    try{data=JSON.parse(text);}catch{return '';}
    if(path.startsWith('content/city-maps/'))return JSON.stringify(cityProjection(data),null,2);
    if(path==='world/geography/hierarchy-v1.json'){
      data.nodes=data.nodes.filter(n=>!privateLine(n.name)&&!privateLine(n.display_name||''));
      return JSON.stringify(data,null,2);
    }
    if(path==='content/adventure-templates/index.json'){
      data.templates=data.templates.filter(r=>!r.id.startsWith('companion-')&&!personal.test(JSON.stringify(r)));
      return JSON.stringify({id:data.id,templates:data.templates},null,2);
    }
    if(!personal.test(text)&&!/Known history:|campaigns\/|private_history|\bV\b/.test(text))return text;
    // Drop mixed prose fields, preserving the separate mechanical settings.
    return JSON.stringify(data,(key,value)=>{
      if(/^(history|accepted_history|private_history|personal|current_state|campaign_state|standing_permissions|overrides|source_evidence)$/i.test(key))return undefined;
      if(typeof value==='string'&&privateLine(value))return undefined;
      return value;
    },2);
  }
  if(path.startsWith('prep/dm-only/npcs/')){
    // The identity, independent motive and means can be templates. Relationship
    // history and scheduled moves must originate with this campaign.
    return text.split('\n').map(line=>/^(?:# |\*\*(?:Focus|Identity and voice|Beliefs, desires and vulnerabilities|Finite resources and authority|Knowledge and boundaries)\.\*\*)/.test(line)&&!privateLine(line)?line:'').join('\n');
  }
  // The reconciled-play appendix contains paragraphs and headings without
  // names or dates. Removing individual lines still discloses other outcomes.
  // Blank the whole appendix, preserving line numbers for the scoped edition.
  if(path.startsWith('world/politics/')){
    let appendix=false;
    return text.split('\n').map(line=>{
      if(/^\s*#{1,6}\s+(?:reconciled\s+)?accepted (?:play|campaign history)\b/i.test(line))appendix=true;
      return appendix||privateLine(line)?'':line;
    }).join('\n');
  }
  return text.split('\n').map(line=>privateLine(line)?'':line).join('\n');
}
export function sourceProjection(original,text){
  if(original.text===text)return original;
  return {...original,text,projection:{version:1,sha256:digestText(text),originalSha256:original.sha256}};
}
export function projectionCheck(row){
  return row.projection?.version===1 && row.projection.originalSha256===row.sha256 && row.projection.sha256===digestText(row.text);
}

const approved={
  'world-repository.seed.json': '5ef5385ff4b27d8dad332e276b8dca998832987809cb24eb2cc0a3b4b8b672d9',
  'project-guidance.seed.json': '1673fe729eb43e26f54d381b1337c7f09276ac193fe83eff0f6c52a4613196a7',
  'visual-repository.seed.json': '220866b749ffb51d4cbaf2567ca100d1e31a5f8d5ae134b3c9cc452687025732'
};
export function assertScopedSeed(name,bytes,value){
 if(approved[name]!==digestText(bytes))throw Error('Unverified reference edition: '+name);
 return value;
}
