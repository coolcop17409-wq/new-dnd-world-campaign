import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const hash=data=>createHash('sha256').update(data).digest('hex');
export const SRD_DIGEST='658bea9549d66cfafe91142f7a6b8fa68a4f6448998beffc70ddeb04fb5e7f3b';
let catalogue;
function data(){
 if(catalogue)return catalogue;
 const compressed=readFileSync(new URL('../content/2014-reference.json.gz',import.meta.url));
 if(hash(compressed)!==SRD_DIGEST)throw Object.assign(Error('2014 reference failed verification.'),{code:'SOURCE_NOT_FOUND'});
 catalogue=JSON.parse(gunzipSync(compressed,{maxOutputLength:6_000_000}));
 return catalogue;
}
const norm=t=>String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const SRD_TOOL={type:'function',name:'reference_2014',description:'After consulting local selected rules and repository RULES, search licensed SRD 5.1 by creature, spell, feature, item, condition, skill or rule name. Supply an exact returned key and next start to page. A reference never adds a creature, capability or permission.',strict:true,parameters:{type:'object',additionalProperties:false,required:['query','key','start'],properties:{query:{type:'string'},key:{type:['string','null']},start:{type:['integer','null']}}}};
// The travel index supplies names and CR only. Accept an equivalent 2014
// sheet only on an unambiguous edition, exact name and exact CR match.
export function monster2014(ref,cr,{conditional=false}={}){
 const [name,source,...extra]=ref.split('|');
 if(source!=='MM'||extra.length||!/^\d+(?:\/\d+)?$/.test(String(cr)))return null;
 const [n,d=1]=String(cr).split('/').map(Number);
 const rows=data().tables.monsters.rows.filter(r=>r.name.toLowerCase()===name.toLowerCase()&&r.challenge_rating===n/d);
 if(rows.length!==1||!conditional&&rows[0].armor_class.length!==1)return null;
 const row=rows[0],key='monsters/'+row.index;
 const refPage=lookup2014({query:name,key,start:0});
 return {row:structuredClone(row),reference:refPage.sourceReferences[0]};
}

export function lookup2014({query,key,start}){
 const db=data(),q=norm(query),offset=start??0;
 const invalid=()=>{throw Object.assign(Error('Provide a valid 2014 reference or page offset.'),{code:'INVALID_CONTEXT_REQUEST'});};
 if(!q||q.length>200||!Number.isSafeInteger(offset)||offset<0)invalid();
 const candidates=[];
 for(const [table,source] of Object.entries(db.tables))for(const row of source.rows){
  const id=table+'/'+row.index, name=norm(row.name);
  if(key&&key!==id)continue;
  const score=name===q||norm(row.index)===q?100:name.startsWith(q)?35:name.includes(q)?25:table==='rule-sections'&&norm(row.desc).includes(q)?5:0;
  if(score||key)candidates.push({name:row.name,key:id,score,source,row});
 }
 candidates.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const result={privateToDM:true,matches:candidates.slice(0,12).map(({name,key})=>({name,key})),sourceReferences:[],instruction:'2014 SRD 5.1, Wizards of the Coast, via 5e-bits. Local approved rulings and selected modules prevail. Do not guess when missing. No access to linked paths or images.'};
 if(!candidates.length){if(key)invalid();return result;}
 if(!key&&candidates[1]?.score===candidates[0].score)return result;
 const best=candidates[0],body=JSON.stringify(best.row,(k,v)=>k==='url'||k==='image'?undefined:v);
 if(offset>=body.length)invalid();
 const end=Math.min(body.length,offset+12000);
 const source={kind:'srd-2014',repository:db.repo,commit:db.commit,path:best.source.path,gitBlob:best.source.blob,key:best.key,sha256:hash(body),start:offset,end};
 return {...result,key:best.key,text:body.slice(offset,end),nextStart:end<body.length?end:null,complete:!offset&&end===body.length,sourceReferences:[source]};
}

// Exact names, never a fuzzy stat-block substitution. Build once from the
// checksum-verified 2014 catalogue and keep campaign terms out of this index.
let names;
export function exact2014Mentions(text, tables=['monsters','spells','conditions'], limit=2) {
  if(!names){
    names=new Map();
    for(const [table,{rows}] of Object.entries(data().tables))for(const row of rows){
      const name=norm(row.name);
      if(!name||name.length<3)continue;
      const key=name.split(' ')[0];
      if(!names.has(key))names.set(key,[]);
      names.get(key).push({table,key:table+'/'+row.index,name:row.name,phrase:name});
    }
  }
  const words=norm(text).split(' '), matches=[];
  for(let i=0;i<words.length&&matches.length<limit;i++){
    const candidates=(names.get(words[i])||[]).filter(e=>tables.includes(e.table) &&
      words.slice(i,i+e.phrase.split(' ').length).join(' ')===e.phrase).sort((a,b)=>b.phrase.length-a.phrase.length);
    const [first,second]=candidates;
    if(!first||second?.phrase===first.phrase||matches.some(m=>m.key===first.key))continue;
    matches.push(first);
    i+=first.phrase.split(' ').length-1;
  }
  return matches.map(({key,name})=>lookup2014({key,query:name,start:0}));
}
