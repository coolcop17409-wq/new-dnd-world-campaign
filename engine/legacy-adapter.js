(function createLegacyAdapter(){
  "use strict";
  const assert=(x,m)=>{if(!x)throw Error(m)};
  const own=(a,k)=>Object.hasOwn(a,k);
  function csv(raw){
    assert(typeof raw==="string","CSV required");
    const rows=[];let row=[],field="",quoted=false,afterQuote=false;
    const finishField=()=>{row.push(field);field="";afterQuote=false};
    const finishRow=()=>{finishField();if(row.length!==1||row[0]!=="")rows.push(row);row=[]};
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(quoted){if(c==='"'){if(raw[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}else field+=c;continue}
      if(c===","){finishField();continue}
      if(c==="\n"||c==="\r"){if(c==="\r"&&raw[i+1]==="\n")i++;finishRow();continue}
      assert(!afterQuote,"Unexpected character after CSV quote");
      if(c==='"'){assert(field==="","Misplaced CSV quote");quoted=true}else field+=c;
    }
    assert(!quoted,"Unclosed CSV quote");if(row.length||field.length||afterQuote)finishRow();
    assert(rows.length>0,"Empty CSV");
    const header=rows.shift();assert(new Set(header).size===header.length&&header.every(Boolean),"Invalid CSV header");
    return rows.map((r,i)=>{assert(r.length===header.length,"CSV width mismatch row "+(i+2));return Object.fromEntries(header.map((k,j)=>[k,r[j]]))});
  }
  const moment=s=>{const m=/^D(\d{1,5})T([01]\d|2[0-3]):([0-5]\d)$/.exec(s);assert(m,"Invalid scheme time: "+s);return Number(m[1])*1440+Number(m[2])*60+Number(m[3])};
  const parseSchemes=(tables)=>{
    const result=Object.create(null);
    for(const [path,content] of Object.entries(tables))for(const row of csv(content)){
      const key=row.scheme_id;
      assert(key&&!own(result,key),"Duplicate scheme "+key);
      assert(row.last_review&&row.wake_on?.trim(),"Missing scheme review/trigger "+key);
      if(!["signal","closed"].includes(row.next_check))moment(row.next_check);
      result[key]={...row,owner_path:path};
    }
    return result;
  };
  function isDue(row,through,signals=[]){
    const cutoff=moment(through);
    return row.next_check!=="closed"&&(row.next_check!=="signal"&&moment(row.next_check)<=cutoff||row.wake_on.split(/\s+/).some(x=>signals.includes(x)));
  }
  function buildDueIndex(schemes){
    const timed=[],bySignal=Object.create(null);
    for(const row of Object.values(schemes)){
      if(row.next_check==="closed")continue;
      if(row.next_check!=="signal")timed.push({id:row.scheme_id,at:moment(row.next_check)});
      for(const tag of new Set(row.wake_on.split(/\s+/).filter(Boolean)))(bySignal[tag]??=[]).push(row.scheme_id);
    }
    timed.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
    return {timed,bySignal};
  }
  function selectDue(schemes,index,through,signals=[]){
    const cutoff=moment(through),ids=new Set();
    let lo=0,hi=index.timed.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(index.timed[mid].at<=cutoff)lo=mid+1;else hi=mid}
    for(let i=0;i<lo;i++)ids.add(index.timed[i].id);
    for(const signal of new Set(signals))for(const id of index.bySignal[signal]||[])ids.add(id);
    return [...ids].map(id=>{
      const row=schemes[id],date=row.next_check==="signal"?null:moment(row.next_check);
      return {id,effective_at:date!==null&&date<=cutoff?date:cutoff,actor:row.actor_id,source:row.owner_path,previous:row.last_review,next_check:row.next_check};
    }).sort((a,b)=>a.effective_at-b.effective_at||(a.id<b.id?-1:a.id>b.id?1:0));
  }
  function due(schemes,through,signals=[]){return selectDue(schemes,buildDueIndex(schemes),through,signals)}
  function buildIndex(tree,sources,source_commit){
    const entities=Object.create(null),missing=[];
    const known=(p)=>own(tree,p);
    function add(k,path,kind,visibility,extra={}){
      assert(!own(entities,k),"Duplicate indexed identity "+k);
      if(!known(path)){missing.push({id:k,path,reason:"owner path not in pinned tree; unresolved"});return}
      entities[k]={path,blob:tree[path],kind,visibility,...extra};
    }
    for(const [p,sha] of Object.entries(tree)){
      if(/^world\/politics\/[^/]+\.md$/.test(p))add("world."+p.split("/").pop().slice(0,-3),p,"world_canon","mixed");
      else if(/^campaign\/continuity\/rules(?:-[^/]+)?\.md$/.test(p))add("rules."+p.split("/").pop().slice(0,-3),p,"rules","mixed");
      else if(/^prep\/dm-only\/[^/]+\.md$/.test(p))add("prep."+p.split("/").pop().slice(0,-3),p,"adventure_owner","dm");
    }
    for(const [path,prefix] of [["data/npcs/registry.csv","npc."],["prep/dm-only/npcs/registry.csv","private.npc."]]){
      for(const row of csv(sources[path])){
        const direct=row.profile&&known(row.profile)?row.profile:row.evidence_path?.split("#")[0];
        add(prefix+row.npc_id,direct,"npc",prefix==="npc."?"mixed":"dm",{name:row.name,tier:row.tier,lookup:row.lookup,evidence_path:row.evidence_path,registry:path});
      }
    }
    for(const row of csv(sources["prep/dm-only/quest-delivery/arcs.csv"]))add("quest."+row.id,row.owner,"quest","dm",{title:row.title,lookup:row.id,registry:"prep/dm-only/quest-delivery/arcs.csv"});
    for(const row of csv(sources["prep/dm-only/quest-delivery/hooks.csv"]))add("hook."+row.id,"prep/dm-only/quest-delivery/hooks.csv","hook","dm",{lookup:row.id,arc:row.arc,actor:row.actor,regions:row.regions});
    add("location.raukhars-rest","world/politics/dwarves-accord.md","location","mixed",{lookup:"Raukhar's Rest",prep:"prep/dm-only/dm-standing-story-directions.md"});
    add("location.silareth-ridges","world/politics/geography-seats.md","location","mixed",{lookup:"Silareth Ridges",context:"runtime/SCENE_CACHE.md"});
    return {schema_version:1,mode:"read_only_source_index",source_commit,entities,unresolved:missing,notes:"Stable locators, not new canon; mixed/private records are DM-only for retrieval. Not a complete atlas, no duplicate world authority."};
  }
  function party(dashboard){
    assert(dashboard.tracker_status==="PASS"&&Array.isArray(dashboard.party),"Dashboard tracker not verified");
    const result=Object.create(null),ids={Valenthia:"v",Cirren:"cirren",Fenar:"fenar"};
    for(const row of dashboard.party){
      const id=ids[row.name];assert(id&&!own(result,id),"Unexpected/duplicate party actor");
      const num=(x)=>{assert(typeof x==="string"&&x.trim()!==""&&Number.isSafeInteger(Number(x))&&Number(x)>=0||Number.isSafeInteger(x)&&x>=0,"Non-integer counter");return Number(x)};
      const resources=Object.create(null),statuses=Object.create(null);
      for(const r of row.resources){
        if(r.max!==""&&r.max!==null&&r.max!==undefined){assert(!own(resources,r.name),"Duplicate resource");resources[r.name]={current:num(r.current),max:num(r.max),recovery:r.recovery}}
        else statuses[r.name]=r.current;
      }
      result[id]={name:row.name,controller:id==="v"?"player":"dm",hp:{current:num(row.hp),max:num(row.max_hp)},ac:num(row.ac),level:num(row.level),initiative:Number(row.initiative),speed:row.speed===null?null:num(row.speed),purse_cp:row.purse_cp===null?null:num(row.purse_cp),resources,statuses};
    }
    assert(Object.keys(result).length===3,"Incomplete party");
    return result;
  }
  return {csv,moment,parseSchemes,due,isDue,buildDueIndex,selectDue,buildIndex,party};
})
