// Only reusable geography, institutional and political facts belong in the
// shared cache. An edge is a reason to read two passages, never a new fact.
import {preparedPeople} from './npc-index.mjs';
import {geography} from './local-research.mjs';
import {relationshipContext} from './relationship-context.mjs';

const normal=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const ignore=new Set('the that this them what when where should these could might would into there they have from does somebody here tell more want there again with about make after only town city state across same who whom how why can could may but are for against refuse here enter approach common help during order ask look might some please visit does seem which like wonder know look through'.split(' '));
const words=s=>new Set(normal(s).split(' ').filter(t=>t.length>=3&&!ignore.has(t)));
const contains=(text,name)=>name && (' '+text+' ').includes(' '+name+' ');
const variants=w=>w.length<4?[w]:[w,w.endsWith('s')?w.slice(0,-1):w+'s'];
const topical=terms=>topics(new Set([...terms].flatMap(variants)));
const local=new WeakMap();
const political=/^world\/politics\/(?!start-here|open-questions)[\w-]+\.md$/;
const transition=/\b(?:arriv\w*|enter\w*|reach|visiting|visit|travel\w*|explore|cross|capital|route|customs|famous|lore|culture|district|local|place|settle\w*|landmark|city|province|town|country)\b/;
const concepts=[
 'govern governs government ministers governance allows authorize permits allowed judge council crown king queen monarchy royal authority ruler laws legal court magistrate minister leadership appoints permission strings decides',
 'politics political diplomats ally tradeoffs influence alliance negotiate alliance embargo borders allegiance claim opposes mutual dispute concession factions rivals negotiation support treaty allies cooperating cooperate cooperation coalition enemies backers',
 'wars conquest attack threat military army invasion troops defences defense garrison border skirmish raids marshal siege aid war expansion resistance',
 'bankers commerce commercial finance money sells credit trade merchant merchants shipping firm firms houses trade exchange loans market guilds tariff tariffs customs paying payment port duties tolls goods taxes',
 'worship divine shrine cult temples priesthood god pray holy faith religion clergy deity temple gods',
 'institution school teaching teachers scholars mage mages wizards academy magic magical colleges tutors arcane learning study libraries',
 'introduction introductions sponsor sponsorship roads courier messengers network routes letters introductions distance travelers trade crossing sailing transport navigable passage river',
 'charity hospice shelter healers asylum sick healing aid hospices doctor wounded rest hospital refugee',
 'tradition traditions culture custom festivals food language speech customs dress people clothing life manners etiquette celebrate',
 'ancestor ancestors origin history historical formerly before past founded rebellion conquest convergence',
 'warden wardens license authority safety protection law vigil watch hired salvage crew patrol guild adventurers rescue guards',
 'burial funerals grave graves cemetery bodies rites ritual dead vaults keepers keeper undertaker tombs ashes mortuary mourn'
].map(row=>new Set(row.split(' ')));
function topics(terms){
  return concepts.flatMap((set,i)=>[...terms].some(t=>set.has(t))?[i]:[]);
}
const pathScore=(path,indices)=>{
  if(indices.some(i=>[5,7,10,11].includes(i))&&path.endsWith('institutions-wardens.md'))return 10;
  if(indices.some(i=>[3,6].includes(i))&&path.endsWith('languages-magic-trade.md'))return 6;
  if(indices.includes(4)&&path.endsWith('foundations-divinity.md'))return 5;
  return 0;
};
// Avoid initiating a repository-wide download from an automatic hint.
function available(snapshot,entry){
  const repo=snapshot.repository;
  return snapshot.documents?.has(entry.path)||!repo?.hasObject||repo.hasObject(snapshot.index,entry);
}
function lineRows(doc,entry){
  let heading='',offset=0;
  const rows=[];
  for(const [index,text] of doc.text.split('\n').entries()){
    const start=offset;
    offset+=text.length+1;
    // Some older scoped editions blanked only the dated header. Neither
    // event appendices nor their surviving fragments are setting sources.
    if(/^(?:#+\s+(?:Reconciled\s+)?accepted (?:play|campaign history)|Later explicit corrections below govern|### D\d{2,4}-)/i.test(text))break;
    if(text.startsWith('#')){heading=text.replace(/^#+\s*/,'');continue;}
    if(text.length<14||/^\s*(?:<!--|\|[\s|:-]+$)|\b(?:OOC-|D\d{2,4}-|Day\s*\d|V\b|Known history|Valenthia|played placement|played outcomes|actual campaign|three recovered sites|detained suspects|under a royal postwar grant|accepted evidence)\b|archive\/|automation\/recovery/i.test(text))continue;
    const body=normal(text),label=normal(heading),terms=words(body);
    rows.push({entry,doc,start,line:index+1,text,body,label,terms,topics:topics(terms)});
  }
  return rows;
}
function buildIndex(snapshot){
  const entries=snapshot.index.entries.filter(e=>political.test(e.path)&&available(snapshot,e)).slice(0,32);
  const key=snapshot.repository||snapshot, revision=snapshot.pin.indexSha256+':'+entries.map(e=>e.gitBlob).join(',');
  if(local.get(key)?.revision===revision)return local.get(key).value;
  const value=Promise.all(entries.map(async e=>lineRows(await snapshot.document(e,true),e))).then(groups=>{
    const rows=groups.flat(),freq=new Map();
    for(const row of rows)for(const term of row.terms)freq.set(term,(freq.get(term)||0)+1);
    return {rows,freq};
  });
  local.set(key,{revision,value});
  value.catch(()=>{if(local.get(key)?.value===value)local.delete(key);});
  return value;
}

function matchPlaces(g,raw){
  const hits=[],text=normal(raw).split(' ').slice(0,120);
  for(const token of raw.toLowerCase().match(/[a-z0-9_-]+(?:\.[a-z0-9_-]+)+/g)||[]){
    if(g.ids.has(token))hits.push({label:token,ids:[token]});
    if(hits.length===5)break;
  }
  for(let i=0;i<text.length&&hits.length<6;i++){
    for(let n=Math.min(10,text.length-i);n>=1;n--){
      const label=text.slice(i,i+n).join(' ');
      if(label.length<3||!g.names.has(label)||ignore.has(label))continue;
      const ids=[...g.names.get(label)];
      if(!hits.some(h=>h.ids.length===ids.length&&ids.every(id=>h.ids.includes(id))))hits.push({label,ids});
      i+=n-1;
      break;
    }
  }
  return hits.slice(0,5);
}
function chain(g,id){
  const queue=[id],nodes=new Map();
  while(queue.length&&nodes.size<9){
    const n=g.ids.get(queue.shift());
    if(!n||nodes.has(n.id))continue;
    nodes.set(n.id,n);
    queue.push(...(n.parent_ids||[]));
  }
  return [...nodes.values()];
}

function rankPassages(index,lexical,topicIds,ids,names,input){
  const explicit=[...lexical].filter(w=>!names.includes(w));
  const forms=[...new Set([...lexical].flatMap(variants))];
  const pairs=explicit.slice(1).map((word,i)=>explicit[i]+' '+word);
  const phraseHits=body=>pairs.some(pair=>contains(body,pair));
  const paths=new Set([...ids.values()].map(n=>n.source?.path));
  const directNames=names.filter(n=>contains(input,n));
  const ranked=[];
  for(const row of index.rows){
    const {entry,body,label,terms}=row;
    const exact=forms.filter(w=>terms.has(w));
    const discussed=names.filter(n=>contains(body,n));
    const overview=names.filter(n=>contains(label,n));
    const authority=paths.has(entry.path),stated=discussed.filter(n=>contains(input,n));
    if(directNames.length&&!stated.length&&!overview.some(n=>contains(input,n))&&!authority)continue;
    const common=topicIds.filter(t=>row.topics.includes(t));

    if(!exact.length&&!discussed.length&&!overview.length&&!common.length)continue;
    // A related institution need not be physically in this city. Its
    // generic institutional limit is useful, its local presence unproven.
    if(!exact.length&&!discussed.length&&!overview.length&&(!common.length||(!authority&&!pathScore(entry.path,topicIds))))continue;
    const linksOnly=!topicIds.length||!explicit.length;
    const weight=w=>Math.min(12,Math.log2((index.rows.length+1)/(index.freq.get(w)||1))+3);
    const subjectTerms=exact.filter(w=>!names.includes(w));
    let score=Math.min(39,subjectTerms.reduce((n,w)=>n+weight(w),0));
    score+=Math.min(18,discussed.length*(linksOnly?11:5))+Math.min(7,overview.length*3)+Number(authority)*3;
    score+=Math.min(18,common.length*6)+pathScore(entry.path,common);
    score+=stated.length*16;
    if(directNames.length===1&&stated.length&&discussed.length>stated.length)score+=12;
    if(phraseHits(body)||phraseHits(label))score+=21;
    if(label.length>=6&&contains(input,label))score+=9;
    if(input.length>6&&body.includes(input))score+=20;
    if(!linksOnly&&!subjectTerms.length&&!stated.length)score*=.62;
    if(!linksOnly&&entry.path.endsWith('geography-seats.md'))score*=.7;
    if(!linksOnly&&row.text.length>900)score*=.60;
    if(entry.path.endsWith('history.md')&&!topicIds.includes(9))score*=.55;
    if(row.text.startsWith('|'))score*=.9;
    if(linksOnly&&discussed.length===1&&row.body.startsWith(discussed[0]+' '))score+=10;
    if(topicIds.includes(11)&&entry.path.endsWith('institutions-wardens.md')&&/funerar|burial|last road/.test(body+' '+label))score+=29;
    if(!directNames.length&&!discussed.length&&!overview.length&&names.length&&!/institutions-wardens|languages-magic-trade/.test(entry.path))score*=.4;
    if(authority&&stated.some(name=>body.startsWith(name+' ')))score+=7;
    if(subjectTerms.length>1&&topicIds.includes(6)&&/introduction/.test(body))score+=9;
    if(score>=9)ranked.push({row,score,links:discussed,exact});
  }
  ranked.sort((a,b)=>b.score-a.score||a.row.line-b.row.line);
  const first=ranked[0];
  if(!first)return [];
  // Second hop across independently owned sources by uncommon entities.
  const links=new Set([...first.row.terms].filter(w=>w.length>=5&&w.length<60&&index.freq.get(w)<=55&&
    !ignore.has(w)&&!lexical.has(w)&&new RegExp('\\b'+w[0].toUpperCase()+w.slice(1)+'\\b').test(first.row.text)));
  const other=[];
  for(const row of index.rows){
    if(row.entry===first.row.entry)continue;
    const connected=[...links].filter(w=>row.terms.has(w));
    if(!connected.length)continue;
    const existing=ranked.find(match=>match.row===row);
    if(!existing)continue;
    const score=(existing?.score||0)+Math.min(10,5*connected.length);
    other.push({row,score,links:connected,exact:existing?.exact||[]});
  }
  const candidates=[...ranked,...other].sort((a,b)=>b.score-a.score);
  const picked=[first],used=new Set([first.row.entry.path]);
  for(const candidate of candidates){
    if(used.has(candidate.row.entry.path)||candidate.score<Math.max(13,first.score*.38))continue;
    if(!candidate.links.length&&!candidate.exact.some(w=>first.exact.includes(w)))continue;
    used.add(candidate.row.entry.path);
    picked.push(candidate);
    if(picked.length===3)break;
  }
  return picked;
}

function fragment(snapshot,match){
  const {row,links,exact}=match;
  const center=exact.map(w=>row.text.toLowerCase().indexOf(w)).find(n=>n>=0)||0;
  const left=Math.max(0,Math.min(row.text.length-740,center-215));
  const quote=row.text.slice(left,left+740),startChar=row.start+left;
  const source=snapshot.source(row.entry,row.doc.sha256,row.line,row.line,{
    ...(row.doc.projection?{projection:row.doc.projection,offsetBasis:'scoped edition'}:{}),
    startChar,endChar:startChar+quote.length,charEncoding:'utf16-code-units'
  });
  return {quote,source,authority:row.entry.authority,links:links.slice(0,4),truncated:row.text.length!==quote.length};
}


async function cityPassage(snapshot,city,query){
  const entry=snapshot.index.entries.find(e=>e.path===city.source?.path&&e.gitBlob===city.source.blob);
  if(!entry||!available(snapshot,entry))return;
  const doc=await snapshot.document(entry,true);
  if(!doc.text)return;
  const target=city.source_local_id;
  const matches=[];
  let start=0,active=null;
  for(const [i,line] of doc.text.split('\n').entries()){
    if(/^\s*"id"\s*:/.test(line))active=line.split('"')[3];
    if(/^\s*"description"\s*:/.test(line)&&active){
      const terms=words(line);
      matches.push({score:Number(target===active)*100+[...query].filter(t=>terms.has(t)).length,
        row:{entry,doc,start,line:i+1,text:line},links:[active,city.id],exact:[]});
    }
    start+=line.length+1;
  }
  matches.sort((a,b)=>b.score-a.score);
  const hit=matches[0];
  if(hit&&(target?hit.links[0]===target:hit.score>0))return fragment(snapshot,hit);
}
const uncertain=error=>['WORLD_SOURCE_UNAVAILABLE','WORLD_SOURCE_MISSING','WORLD_OFFLINE','WORLD_NETWORK','WORLD_NETWORK_UNAVAILABLE','WORLD_RATE_LIMITED'].includes(error.code);

const unknownSite=/\b(?:unknown|unverified|unidentified|unfamiliar|unmapped|uncharted|unnamed|unexplored|unmarked|strange|mysterious|undiscovered)\s+(?:[a-z0-9]+\s+){0,3}(?:ruins?|dungeons?|caverns?|sites?|buildings?|places?|towers?|vaults?|shrines?|temples?|villages?|settlements?|cities|city|castles?|galleries|gallery|caves?|forts?|fortress(?:es)?|islands?|roads?|woods?|forests?|regions?|mountains?|lands?|passages?|tombs?)\b/;
const unverified={unresolvedDestination:true,scope:'The described site lacks a verified identity. Use established scene facts and actual exploration. Do not substitute a known city, nearby ruin or route.'};
async function selectLore(snapshot,state,input,scene){
  if(!snapshot?.index?.entries||!snapshot.pin?.indexSha256||typeof snapshot.document!=='function')return unknownSite.test(normal(input))?{result:unverified}:{};
  const lexical=new Set([...words(input)].slice(0,40)),query=normal(input),intent=topical(lexical);
  const g=await geography(snapshot);
  if(!g)return unknownSite.test(query)?{result:unverified}:{};
  const requests=matchPlaces(g,input),movement=transition.test(query);
  // An unknown site may be outside the established settlement. A mention
  // of its point of departure or an ambiguous "gate" is not a site ID.
  if(unknownSite.test(query))return {result:unverified};
  const destination=/\b(?:[Ee]nter|[Vv]isit|[Aa]rrive (?:at|in)|[Tt]ravel to|[Hh]ead to|[Rr]each)\s+((?:[A-Z][\p{L}’'-]*\s*){1,6})/u.exec(input)?.[1]?.trim();
  if(destination&&!matchPlaces(g,destination).length&&!state.known?.locations?.some(p=>normal(p.name)===normal(destination)))
    return {result:unverified};
  if(!intent.length&&!movement&&!requests.length)return {};
  const ambiguous=[],ids=new Map(),related=[];
  const explicit=new Set(requests.filter(r=>r.ids.length===1).map(r=>r.ids[0]));
  for(const r of requests){
    // Only a uniquely named, verified ancestor can disambiguate a namesake.
    const within=r.ids.filter(id=>chain(g,id).slice(1).some(n=>explicit.has(n.id)));
    if(r.ids.length>1&&within.length!==1){
      ambiguous.push({alias:r.label,options:r.ids.slice(0,5)});
      continue;
    }
    const nodes=chain(g,within[0]||r.ids[0]);
    related.push(...nodes);
    for(const n of nodes)ids.set(n.id,n);
  }
  if(!requests.length){
    const current=scene?.hierarchy?.[0]?.id||state.scene?.locationId||state.scene?.id;
    if(g.ids.has(current))for(const n of chain(g,current))ids.set(n.id,n);
  }
  const result={
    ...(related.length?{requestedPlaces:[...ids.values()].slice(0,10).map(n=>({id:n.id,name:n.name,kind:n.kind,parentIds:n.parent_ids}))}:{}),
    ...(ambiguous.length?{ambiguous,resolve:'Verify the exact ID. Do not merge namesakes.'}:{}),
    ...(!requests.length&&movement?{scope:'Current surroundings only. No new destination verified.'}:{}),
    ...(!related.length&&scene?.ambiguous?{unresolvedCurrent:scene.matchIds}:{}),
  };
  if(!ids.size&&ambiguous.length)return {result,geoSource:g.source};
  const names=[...new Set([...ids.values()].filter(n=>!['continent','region'].includes(n.kind))
    .flatMap(n=>[n.name,n.display_name,...(n.aliases||[])]).filter(n=>n&&!n.includes('.')).map(normal))].slice(0,16);
  if(requests.length&&intent.length&&!movement&&scene?.hierarchy){
    for(const n of scene.hierarchy)if(n.kind==='city'||n.kind==='state'){const name=normal(n.name);if(!names.includes(name))names.push(name);};
  }
  // The verified site outranks its district, and the district its city,
  // independent of word order. Do not reuse the current city's description
  // as evidence for a destination which has not been established.
  const parent=[...ids.values()].find(n=>n.city_map?.path);
  const city=[...ids.values()].filter(n=>n.source_local_id&&n.source?.path?.startsWith('content/city-maps/'))
    .sort((a,b)=>chain(g,b.id).length-chain(g,a.id).length)[0]||
    (parent&&!ambiguous.length?{...parent,source:parent.city_map}:null);
  const [index,description]=await Promise.all([buildIndex(snapshot),
    city&&(movement||related.length)?cityPassage(snapshot,city,lexical):null]);
  const matches=rankPassages(index,lexical,intent,ids,names,query);
  const politics=matches.map(match=>fragment(snapshot,match));
  return {result,geoSource:requests.length||!scene?.sourceReferences?.length?g.source:null,
    passages:(description?(intent.length?[politics.shift(),description,...politics]:[description,...politics]):politics).filter(Boolean)};
}

// Use the selected edition's directory, then read one complete account. Never
// splice fragments of two tellings or silently pull a newer edition.
export async function memoryPassage(snapshot,input,places=[]){
  const entries=snapshot?.index?.entries;
  const index=entries?.find(e=>e.path==='world/memory/index.md');
  if(!index||!available(snapshot,index))return;
  const query=normal(input);
  const theme=/\b(?:customs?|history|historical|origins?|past|traditions?|culture|ancestors?|legend|lore|faith|worship\w*|religion|temple|shrine|god\w*|priests?|pray\w*|festivals?|remember\w*|witness\w*|stories|story|founding|wars?|treaty|memorial|rituals?|beliefs?|what happened|tell me about)\b/.test(query);
  if(!theme&&!transition.test(query)&&!/[a-z]\d{2,3}\b/i.test(query))return;
  const names=places.map(p=>normal(p.name)).filter(Boolean);
  const dir=await snapshot.document(index,true);
  const matches=[];
  for(const m of dir.text.matchAll(/^- \[([A-Z]\d+) · (.+?)\]\(([a-z]+\.md)#[^)]+\) · (\d+)–(\d+)\s*$/gm)){
    const [,id,label,file,first,last]=m;
    const key=normal(label).replace(/^the /,'');
    const deity=file==='faiths.md'&&key.split(/\s+(?:and|in)\s+/)[0];
    const named=key.length>3&&contains(query,key)||deity&&deity.length>=3&&contains(query,deity);
    const local=names.indexOf(normal(label));
    const exact=contains(query,id.toLowerCase());
    if(!exact&&!named&&local<0)continue;
    const bias=file==='cities.md'&&/\b(?:city|arrive|visit|town)\b/.test(query)||
      file==='faiths.md'&&/\b(?:religion|worship|faith|temple)\b/.test(query);
    matches.push({id,label,file,first:+first,last:+last,score:exact?10000:(named?1000+key.length:100-local)+(bias?20:0)});
  }
  matches.sort((a,b)=>b.score-a.score);
  const hit=matches[0];
  if(!hit||matches[1]?.score===hit.score&&matches[1].label!==hit.label)return;
  const entry=entries.find(e=>e.path==='world/memory/'+hit.file);
  if(!entry||!available(snapshot,entry))return;
  const doc=await snapshot.document(entry,true);
  const lines=doc.text.split('\n').slice(hit.first-1,hit.last);
  if(lines[0]!=='## '+hit.id+' · '+hit.label||lines.length!==hit.last-hit.first+1||lines.slice(1).some(l=>/^## /.test(l)))return;
  return {quote:lines.join('\n'),source:snapshot.source(entry,doc.sha256,hit.first,hit.last,
    doc.projection?{projection:doc.projection,offsetBasis:'scoped edition'}:{}),truncated:false,
    use:'Possible local account. Distinguish origin, contested memory and witnesses. Check age, lifespan, access and magical evidence. Show a relevant custom or voice only if it fits. No new event or shared knowledge is established.'};
}

export async function loreAndRelationships({snapshot,state,store,input,maxChars=9000,localScene=null}){
  const cap=Number.isSafeInteger(maxChars)?Math.min(maxChars,24000):9000;
  const packet={privateToDM:true,lore:{},relationships:{},sourceReferences:[]};
  if(cap<JSON.stringify(packet).length)return {};
  const room=()=>JSON.stringify(packet).length<=cap;
  const add=(parent,key,value)=>{
    parent[key]=value;
    if(room())return true;
    delete parent[key];
    return false;
  };
  const [bundle,people]=await Promise.all([
    selectLore(snapshot,state,input,localScene).catch(e=>{
      if(!uncertain(e))throw e;
      return {result:{available:false,reason:'Additional lore unavailable. Use only verified local facts.'}};
    }),
    relationshipContext({snapshot,state,store,input,localScene})
  ]);
  const dossiers=bundle.result?.unresolvedDestination?[]:await preparedPeople(snapshot,state,localScene,input).catch(error=>{
    if(!uncertain(error)&&error?.code!=='WORLD_SCOPE_DENIED')throw error;
    return [];
  });
  if(bundle.result){
    packet.lore={instruction:'Reference candidates only. Verify the quoted passage and scope before use. A name, connection or shared custom establishes no alliance, contact, travel or knowledge. Current local evidence controls.'};
    if(!room())packet.lore={};
    if(bundle.geoSource)packet.sourceReferences.push(bundle.geoSource);
    Object.assign(packet.lore,bundle.result);
    if(!room()){packet.lore={};packet.sourceReferences=[];}
  }
  if(localScene?.ambiguousPeople?.length&&!bundle.result?.unresolvedDestination){
    add(packet.lore,'ambiguousPeople',localScene.ambiguousPeople);
  }
  if(people?.focus?.length&&!bundle.result?.unresolvedDestination){
    const {focus,...gate}=people;
    if(add(packet,'relationships',{...gate,focus:[]})){
      for(const row of focus){
        packet.relationships.focus.push({...row.summary});
        if(!room())packet.relationships.focus.pop();
      }
      if(!packet.relationships.focus.length)packet.relationships={};
    }
  }
  const append=passage=>{
    if(!passage)return;
    const {source,...match}=passage;
    const entries=packet.lore.passages||=[];
    entries.push({...match,sourceIndex:packet.sourceReferences.length});
    packet.sourceReferences.push(source);
    if(!room()){
      entries.pop();packet.sourceReferences.pop();
      if(!entries.length)delete packet.lore.passages;
    }
  };
  if(!bundle.result?.unresolvedDestination&&!bundle.result?.ambiguous&&!localScene?.ambiguous){
    const memory=await memoryPassage(snapshot,input,bundle.result?.requestedPlaces||localScene?.hierarchy||[]).catch(e=>{
      if(!uncertain(e))throw e;
    });
    append(memory);
  }
  append(dossiers[0]);
  append(bundle.passages?.[0]);
  const cards=packet.relationships.focus||[];
  for(const key of ['priorDialogue','contact','agreements','profile','changes','privateEvidence','capabilities','related']){
    for(const card of cards){
      const data=people.focus.find(row=>row.summary.id===card.id)?.[key];
      if(data)add(card,key,data);
    }
    if(key==='agreements')append(bundle.passages?.[1]);
    if(key==='profile')append(bundle.passages?.[2]);
  }
  append(dossiers[1]);
  append(bundle.passages?.[3]);
  return packet;
}
