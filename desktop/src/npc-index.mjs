// Index *scoped* sections of the verified city only. The cache stores no
// campaign state, aliases, prior interactions or inferred relationships.
const cache=new WeakMap();
const rows=v=>Array.isArray(v)?v:[];
const normal=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const contains=(q,label)=>label.length>=3&&(' '+q+' ').includes(' '+label+' ');
const cleanName=s=>s.replace(/\s*\((?:(?:private )?role|[AB](?:, unnamed role)?)\)$/i,'').trim();
async function sections(snapshot,entry){
  const repo=snapshot.repository||snapshot;
  if(repo.hasObject&&!snapshot.documents?.has(entry.path)&&!repo.hasObject(snapshot.index,entry))return [];
  let index=cache.get(repo);
  if(!index||index.pin!==snapshot.pin.indexSha256)cache.set(repo,index={pin:snapshot.pin.indexSha256,sections:new Map()});
  if(index.sections.has(entry.path))return index.sections.get(entry.path);
  const doc=await snapshot.document(entry,true);
  const lines=doc.text.split('\n'),title=lines[0].replace(/^#\s+/,'').trim();
  if(!title)return [];
  const group=entry.path.endsWith('-cast.md');
  const profiles=[{entry,title,name:cleanName(title.split(' — ')[0]),group,start:1,end:group?1:lines.length,
    id:entry.path.split('/').at(-1).slice(0,-3)}];
  if(group){
    for(let i=1;i<lines.length;i++){
      if(!/^#{2,6} /.test(lines[i]))continue;
      if(profiles.at(-1).end===lines.length)profiles.at(-1).end=i;
      const member=/^#{2,3} ([a-z][a-z0-9-]+) — (.+)$/.exec(lines[i]);
      if(member)profiles.push({entry,id:member[1],name:cleanName(member[2]),title:member[2],start:i+1,end:lines.length});
    }
  }
  index.sections.set(entry.path,profiles);
  return profiles;
}

export async function matchProfiles(snapshot,state,entries,input){
  if(!snapshot?.document||!input)return {matches:[],ambiguous:[]};
  const query=normal(input);
  const records=(await Promise.all(entries.filter(e=>e.scope==='mixed-npc-reference'&&e.path.startsWith('prep/dm-only/npcs/')&&e.path.endsWith('.md')).map(e=>sections(snapshot,e)))).flat();
  const actors=[...rows(state.known?.actors),...rows(state.party),...rows(state.world?.actors)];
  const identities=new Map();
  for(const actor of actors){
    for(const value of [actor.name,actor.id,...rows(actor.aliases)]){
      const label=normal(value);
      if(!actor.id||!contains(query,label))continue;
      if(!identities.has(label))identities.set(label,new Set());
      identities.get(label).add(actor.id);
    }
  }
  const hits=new Map();
  for(const profile of records){
    const names=[profile.name,profile.title,profile.id];
    if(!profile.group){
      // Accept an unambiguous short greeting while preserving a different
      // full name (for example, an unrelated person with the same forename).
      const first=normal(profile.name).split(' ')[0];
      if(first.length>=3&&first!=='the'&&/^[A-Z]\S+ [A-Z]/.test(profile.name)&&
        (query.endsWith('greet '+first)||query.endsWith('hello '+first)))names.push(first);
      for(const actor of actors){
        if(actor.id===profile.id||actor.templateId===profile.id||normal(actor.name)===normal(profile.name)){
          names.push(actor.name,...rows(actor.aliases));
        }
      }
    }else if(!/\b(?:greet|cast|actors|profiles|roster)\b/.test(query))continue;
    for(const label of new Set(names.filter(v=>typeof v==='string').map(normal))){
      if(!contains(query,label))continue;
      if(!hits.has(label))hits.set(label,new Set());
      hits.get(label).add(profile);
    }
  }
  const matches=new Set(),ambiguous=[];
  for(const [label,profiles]of [...hits].sort(([a],[b])=>b.length-a.length)){
    if([...hits.keys()].some(longer=>longer!==label&&contains(longer,label)))continue;
    if(identities.get(label)?.size>1){
      ambiguous.push({alias:label,options:[...identities.get(label)].slice(0,5)});
      continue;
    }
    if(profiles.size>1){
      ambiguous.push({alias:label,options:[...profiles].map(p=>p.id).slice(0,5)});
      continue;
    }
    matches.add([...profiles][0]);
  }
  return {matches:[...matches].sort((a,b)=>Number(!!a.group)-Number(!!b.group)),ambiguous};
}

export async function preparedPeople(snapshot,state,scene,input){
  if(!snapshot?.read||!Array.isArray(scene?.leads))return [];
  const paths=new Map(scene.leads.map(e=>[e.path,e.gitBlob]));
  const entries=snapshot.index.entries.filter(e=>paths.get(e.path)===e.gitBlob);
  const {matches}=await matchProfiles(snapshot,state,entries,input);
  return Promise.all(matches.slice(0,2).map(async p=>{
    const page=await snapshot.read(p.entry.path,{sharedOnly:true,startLine:p.start,endLine:Math.min(p.end,p.start+149),maxChars:1300});
    return {quote:page.text,source:page.source,links:[p.name,p.id],truncated:page.truncated||p.end>p.start+149,
      authority:p.group?'Cast index only. Identify the member before using any profile.':
        'Candidate identity and motives only. Verify the local person, prior evidence, what they could learn and what they actually learned. No contact, consent or knowledge inferred.'};
  }));
}
