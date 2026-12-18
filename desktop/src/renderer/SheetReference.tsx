import React,{useState} from "react";
import {list,match,spellGroups,inventoryGroups,featureGroups,actionGroups,actionSections,selection,slotLevel,title,amount,signed,custodyNotice,type Row} from "./sheet";
import "./sheet.css";

type Props={view:Row;catalog:Row;tab:string;inspect:(entry:Row)=>void;
  toggle:(kind:"items"|"spells",id:string,enabled:boolean)=>Promise<void>};

function Pool({p,compact=false}:{p:Row;compact?:boolean}){
  const name=p.id==="pactMagic"?"Pact slots":slotLevel(p)?"Slots":p.name||title(p.id);
  const recovery=Object.hasOwn(p,"effectiveRecovery")?p.effectiveRecovery:p.recovery;
  return <span className="sheet-pool" title={recovery?"Recovers on "+recovery:undefined}>{compact?"Uses":name}
    <b>{p.current??"—"}/{p.max??"—"}</b>
    {p.max<=10&&p.max>0&&p.current!=null&&<span aria-hidden="true">{Array.from({length:p.max},(_,i)=><i key={i} className={i<p.current?"ready":""}/>)}</span>}
  </span>;
}
function Group({name,count,pools=[],children,summary}:{name:string;count:number;pools?:Row[];children:React.ReactNode;summary?:string}){
  const [closed,setClosed]=useState(false);
  return <section className="sheet-group">
    <h3><button className="sheet-bar" aria-expanded={!closed} onClick={()=>setClosed(!closed)}>
      <span className="sheet-section-name">{name} <small>{count}</small></span>
      {summary&&<small className="storage-load">{summary}</small>}
      {pools.map(p=><Pool p={p} key={p.id}/>)}<span className="sheet-chevron" aria-hidden="true">{closed?"＋":"−"}</span>
    </button></h3>
    {!closed&&children}
  </section>;
}
function details(r:Row){
  const dmg=r.damage??r.damageDice;
  return [r.attackBonus!=null?signed(r.attackBonus)+" to hit":null,dmg!=null?[amount(dmg),r.damageType||dmg?.type].filter(Boolean).join(" "):null,
    r.range!=null?(typeof r.range==="number"?r.range+" ft":r.range):null].filter(Boolean).join(" · ");
}
function timeLabel(raw:string){
  const s=String(raw||"").toLowerCase();
  return ({"1 action":"1A",action:"1A","bonus action":"1BA","1 bonus action":"1BA",reaction:"1R","1 reaction":"1R"} as Row)[s]||raw||"—";
}

export function SheetReference({tab,view,inspect,catalog,toggle}:Props){
  const [section,setSection]=useState("spells"),[filter,setFilter]=useState("All"),[query,setQuery]=useState(""),[saving,setSaving]=useState(false);
  const c=view.character,pinned=selection(view.preferences?.actionList),pools=list(c.resources);
  const spells=spellGroups(c),isMagic=tab==="magic";
  const kind=isMagic?section:tab;
  const change=(id:string)=>{setSection(id);setFilter("All");setQuery("");};
  const storage=kind==="inventory"?inventoryGroups(c):[];
  const filters=kind==="inventory"?["All",...storage.map(g=>g.name),"Attuned","In Actions"]:
    kind==="spells"?["All","Prepared","Ritual","Concentration","In Actions"]:
    kind==="actions"?["All","Actions","Bonus actions","Reactions","Other"]:["All","Limited uses"];
  const uses=(f:Row)=>pools.filter(p=>p.id===f.resourceId||p.origin?.featureId===f.id&&f.id||p.name&&p.name===f.name);
  const label=kind==="inventory"?"item":kind==="spells"?"spell":kind==="features"?"feature":"action";
  function pin(k:"items"|"spells",r:Row){
    const on=pinned[k].includes(r.id);
    return <label className="sheet-pin" title={on?"Remove from Actions":"Show in Actions"}>
      <input aria-label={"Show "+r.name+" in Actions"} type="checkbox" checked={on} disabled={saving||!r.id}
        onChange={async e=>{setSaving(true);try{await toggle(k,r.id,e.target.checked);}finally{setSaving(false);}}}/>
    </label>;
  }
  function body(){
    if(kind==="inventory"){
      const shown=storage.map(g=>({...g,entries:g.entries.filter(i=>match(query,i.name,i.kind,i.description,g.name,i.notes,i.tags)&&
        (filter==="All"||filter===g.name||filter==="Attuned"&&(i.attuned||i.attunement===true)||filter==="In Actions"&&pinned.items.includes(i.id)))}))
        .filter(g=>g.entries.length||(!query&&(filter==="All"||filter===g.name)&&!storage.find(b=>b.key===g.key)?.entries.length));
      return shown.map(g=><Group key={g.key+query+filter} name={g.name} count={g.entries.length}
        summary={[g.inside?"In "+g.inside:null,g.weight!=null||g.capacity!=null?
          (g.weight==null?"?":Number(g.weight.toFixed(3)))+(g.capacity!=null?" / "+g.capacity:"")+" lb":null].filter(Boolean).join(" · ")}>
        {!g.entries.length?<p className="empty-storage">No contents recorded</p>:
        <div className="reference-row gear legend"><span>Name</span><span>Weight</span><span>Qty</span><span>GP ea.</span><span>Actions</span></div>}
        {g.entries.map(i=>{
          const attack=list(c.attacks).find(a=>(a.itemId||a.id)===i.id);
          const charge=i.charges||pools.find(p=>p.origin?.itemId===i.id);
          const notice=custodyNotice(i);
          const caption=[i.equipped?"Equipped":null,i.attuned||i.attunement===true?"Attuned":null,attack?details(attack):title(i.kind||i.type),
            typeof i.notes==="string"?i.notes:null,charge?.current!=null?charge.current+"/"+(charge.max??"—")+" charges":null].filter(Boolean).join(" · ");
          return <div className="reference-row gear inventory-card" key={i.id}>
            <button className="sheet-summary" aria-label={"Details for "+i.name} onClick={()=>inspect({...i,actionStats:attack&&details(attack)})}>
              <span className="sheet-title"><strong>{i.name}</strong>{caption&&<small>{caption}</small>}
              {notice&&<small className={i.custodyUncertain?"sheet-caution":undefined}>{notice}</small>}</span>
              <span title="Stack weight">{Number.isFinite(i.weight)&&i.quantity!==null?Number((i.weight*(i.quantity??1)).toFixed(3))+" lb":"—"}</span><span>{i.quantity??"—"}</span>
              <span title="Unit value in gold pieces">{Number.isFinite(i.costCp)?i.costCp/100:i.costGp??"—"}</span>
            </button>{pin("items",i)}
          </div>;
        })}
      </Group>);
    }
    if(kind==="spells"){
      return spells.map(g=>({...g,entries:g.entries.filter(s=>match(query,g.name,s.name,s.description,s.school,s.sourceClasses)&&
        (filter==="All"||filter==="Prepared"&&(s.prepared||s.alwaysPrepared||g.level===0)||filter==="Ritual"&&s.ritual||filter==="Concentration"&&s.concentration||filter==="In Actions"&&pinned.spells.includes(s.id)))}))
      .filter(g=>g.entries.length||g.pools.length&&!query&&filter==="All").map(g=>
        <Group key={g.level+query+filter} name={g.name} count={g.entries.length} pools={g.pools}>
          {!g.entries.length?<p className="fine">No recorded spells at this level.</p>:<div className="reference-row magic legend"><span>Name</span><span>Time</span><span>Range</span><span>Hit / DC</span><span>Actions</span></div>}
          {g.entries.map(s=>{
            const info=list(view.actions).find(a=>a.command?.spellId===s.id);
            const attack=s.attackBonus??(s.attackType?s.spellAttackModifier:null);
            const dc=s.saveDC??(s.saveAbility?s.spellSaveDC:null);
            const classNames=(Array.isArray(s.sourceClasses)?s.sourceClasses:[s.classId]).map(title).join(", ");
            return <div className="reference-row magic spell-card" key={s.id}>
              <button className="sheet-summary spell-heading" aria-label={"Details for "+s.name} onClick={()=>inspect({...s,status:info?.status,reason:info?.reason,actionStats:details(s)})}>
                <span className="sheet-title"><strong>{s.name}</strong>
                  <small>{[classNames,s.school,amount(s.damage),s.ritual?"Ritual":null,s.concentration?"Concentration":null,g.level>0?s.prepared||s.alwaysPrepared?"Prepared":s.prepared===false?"Not prepared":null:null].filter(Boolean).join(" · ")}</small>
                </span>
                <span title={s.castingTime}>{timeLabel(s.castingTime)}</span>
                <span>{typeof s.range==="number"?s.range+" ft":String(s.range||"—").replace(/ feet/gi," ft")}</span>
                <span>{attack!=null?signed(attack):dc!=null?"DC "+dc:"—"}</span>
              </button>{pin("spells",s)}
            </div>;
          })}
        </Group>);
    }
    if(kind==="features"){
      return featureGroups(c,catalog).map(g=>({...g,entries:g.entries.filter(f=>match(query,g.name,f.name,f.description,f.source)&&(filter==="All"||uses(f).length))})).filter(g=>g.entries.length).map(g=>
        <Group key={g.name+query+filter} name={g.name} count={g.entries.length}>
          {g.entries.map(f=><button key={f.id||f.name} className="sheet-entry" aria-label={"Details for "+f.name} onClick={()=>inspect(f)}>
            <span className="sheet-title"><strong>{f.name}</strong><small>{[f.actionType,title(f.usage),typeof f.source==="string"?f.source.replace(/^System Reference Document 5.1.*$/,"SRD 5.1"):null].filter(Boolean).join(" · ")}</small></span>
            {uses(f).map(p=><Pool compact p={p} key={p.id}/>)}<span aria-hidden="true">›</span>
          </button>)}
        </Group>);
    }
    return actionGroups(view).filter(g=>filter==="All"||filter===g.name).map(g=>({...g,entries:g.entries.filter(a=>match(query,a.name,a.from,a.description,a.reason))})).filter(g=>g.entries.length).map(g=>
      <Group key={g.name+query+filter} name={g.name} count={g.entries.length}>
        {actionSections(g.entries).map(section=><div className="action-section" key={section.name}>
          <h4>{section.name}</h4>
          {section.name==="Actions in combat"?<div className="combat-basics">
            {section.entries.map((a,i)=><React.Fragment key={a.name}>{i>0&&", "}
              <button type="button" aria-label={"Details for "+a.name} onClick={()=>inspect(a)}>{a.name}</button>
            </React.Fragment>)}
          </div>:section.entries.map((a,i)=><button key={i} className="sheet-entry" data-reference={a.from||"inherent"} aria-label={"Details for "+a.name} onClick={()=>inspect({...a,actionStats:details(a)})}>
            <span className="sheet-title"><strong>{a.name}</strong>
            {(details(a)||a.from?.startsWith("Spell")||a.cost)&&<small>{[a.from?.startsWith("Spell")?a.from.slice(8):null,details(a),a.cost].filter(Boolean).join(" · ")}</small>}
            {a.status==="Unavailable"&&a.reason&&<small className="sheet-caution">{a.reason}</small>}</span>
            {a.status&&!["Reference","Conditional"].includes(a.status)&&<span className={"sheet-status "+(a.status==="Unavailable"?"sheet-caution":"")}>{title(a.status)}</span>}
            <span aria-hidden="true">›</span>
          </button>)}
        </div>)}
      </Group>);
  }
  const results=body(),money=c.currency||c.money||{};
  const modifier=c.spellcastingAbility&&c.abilities?.[c.spellcastingAbility];
  return <div className="panel sheet">
    {isMagic?<div className="sheet-tabs">{["spells","features"].map(s=><button key={s} aria-pressed={section===s} onClick={()=>change(s)}>{title(s)}</button>)}</div>:<h2>{title(kind)}</h2>}
    {kind==="inventory"&&<>
      <div className="currency-strip">{["pp","gp","ep","sp","cp"].map(id=><div key={id}><span className={"coin "+id}/><strong>{money[id]??"—"}</strong><small>{id.toUpperCase()}</small></div>)}</div>
      {c.carriedWeight!=null&&<p className="fine">{c.carriedWeight} lb carried{c.carryingCapacity!=null?" / "+c.carryingCapacity+" lb":""}</p>}
      {list(view.known?.offers).filter(o=>o.status==="offered"&&o.toId===c.id).map(o=><p key={o.id}>{list(view.known?.actors).find(a=>a.id===o.fromId)?.name||"Someone"} offers {o.quantity} {o.itemId==="currency:cp"?"copper pieces":o.name||"items"}.</p>)}
    </>}
    {kind==="spells"&&<div className="sheet-stats">
      <div><strong>{typeof modifier==="number"?signed(Math.floor((modifier-10)/2)):String(c.spellcastingAbility||"—").toUpperCase()}</strong><small>{typeof modifier==="number"?String(c.spellcastingAbility).toUpperCase()+" modifier":"Ability"}</small></div>
      <div><strong>{signed(c.spellAttack??c.spellAttackModifier??c.spellcasting?.attackModifier)}</strong><small>Spell attack</small></div>
      <div><strong>{c.spellSaveDC??c.spellSaveDc??c.spellcasting?.saveDC??"—"}</strong><small>Save DC</small></div>
    </div>}
    <input className="sheet-search" type="search" placeholder={"Find "+(label==="item"||label==="action"?"an ":"a ")+label} aria-label={"Search "+kind} value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="sheet-filters">{filters.map(f=><button key={f} aria-label={f==="Actions"?"Filter standard actions":undefined} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    {(kind==="inventory"||kind==="spells")&&<p className="sheet-helper">Check a box to show that {label} in Actions.{kind==="inventory"?" Describe packing changes in chat.":""}</p>}
    {kind==="actions"&&<p className="sheet-helper">Choose extra entries in Inventory or Spells. Describe your action in chat.</p>}
    {results.length?results:<p className="muted">{query||filter!=="All"?"No matches.":"No "+kind+" recorded."}</p>}
    {kind==="features"&&pools.some(p=>!slotLevel(p))&&<details className="sheet-resources"><summary>Resource pools</summary>{pools.filter(p=>!slotLevel(p)).map(p=><Pool key={p.id} p={p}/>)}</details>}
  </div>;
}
