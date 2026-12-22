import React,{useState} from "react";
import {sideInvitations,combatOptions,draftAction,journalGroups,lastChange,playPrompts} from "./play-options";
import {discoveries} from "./discoveries";
type Row=Record<string,any>;
type Props={view:Row,blocked:boolean,write:(s:string)=>void,decision?:string|null};
type Mode=keyof typeof playPrompts;
function Combat({view,blocked,write}:Props){
  const c=view.combat;
  const {b,turn,targets,actions}=combatOptions(view);
  const [choice,choose]=useState(""),[aim,setAim]=useState("");
  const action=actions.find(a=>a.id===choice);
  const order:Row[]=c.order||[];
  const targetable=["attack","cast"].includes(action?.command.actionId)&&!c.pendingReaction;
  const target=targetable?targets.find(m=>m.id===aim):undefined;
  const current=order.find(a=>a.id===c.currentActorId);
  return <div className="turn-tools">
    <div className="initiative-strip" aria-label="Visible initiative">
      <b>Round {c.round}</b>
      {order.map(a=><span key={a.id} aria-current={a===current?"step":undefined}>{a.name} {a.initiative}</span>)}
    </div>
    {c.pendingReaction?<strong className="reaction-now">Reaction · {c.pendingReaction.kind==="absorb-elements"?
      <>{c.pendingReaction.incomingDamage} {c.pendingReaction.type} damage · Cast Absorb Elements or decline?</>:
      <>{c.pendingReaction.attacker||"Incoming attack"} {c.pendingReaction.attackTotal} · Cast Shield or decline?</>}</strong>:
      turn?<div className="budget-line">Your turn · {b.action??"?"} action · {b.bonus??"?"} bonus · {b.movement??"?"} ft · {b.reaction??"?"} reaction{b.attacksRemaining>0?" · "+b.attacksRemaining+" attacks left":""}</div>:
        <div className="budget-line">{current?.name||"Another combatant"} acts next</div>}
    {actions.length>0&&<div className="draft-controls">
      <select aria-label="Combat action" value={choice} onChange={e=>{choose(e.target.value);setAim("");}}>
        <option value="">Draft a move…</option>
        {actions.map(a=><option value={a.id} key={a.id}>{a.name} · {a.actionType}{a.status==="Unknown"?" · Ask DM":""}</option>)}
      </select>
      {targetable&&<select aria-label="Visible combatant" value={aim} onChange={e=>setAim(e.target.value)}>
        <option value="">Name a target in chat</option>
        {targets.map(m=><option key={m.id} value={m.id}>{m.name} ({m.x}, {m.y})</option>)}
      </select>}
      <button type="button" className="text-button" disabled={!action||blocked}
        onClick={()=>action&&write(draftAction(action,target))}>Draft</button>
    </div>}
    {action&&<div className="move-cost">{action.cost} · {action.reason}</div>}
  </div>;
}
function Recap({view,decision}:Props){
  const {clock,scene}=view,change=lastChange(view);
  const facts=discoveries(view);
  const fact=facts.at(-1);
  const open=journalGroups(view.known?.quests||[]).filter(group=>["Open commitments","Offers to decide"].includes(group.title));
  const deadlines=open.flatMap(g=>g.items).flatMap(q=>[q.terms,q.description].filter(x=>typeof x==="string"&&
    /\b(?:deadline|expires?|before (?:dawn|dusk|noon|nightfall|sunset|sunrise|midnight)|by day \d+|within \d+ (?:hours?|days?))\b/i.test(x)));
  const time=Number.isInteger(clock?.minute)?String(Math.floor(clock.minute/60)).padStart(2,"0")+":"+String(clock.minute%60).padStart(2,"0"):"";
  return <section className="catch-up">
    <strong>{scene?.name} · Day {clock?.day} {time}</strong>
    {(decision||view.pendingDecision)&&<p>{decision||view.pendingDecision}</p>}
    {change&&<p><b>Last sheet change</b> · {change}</p>}
    {fact&&<p><b>{fact.speaker?fact.speaker+" reported":fact.certainty||"Journal entry"}</b> · {fact.text}</p>}
    {open.map(group=><p key={group.title}><b>{group.title}</b> · {group.items.map(q=>q.title||q.name).join(" · ")}</p>)}
    {deadlines.length>0&&<details><summary>Recorded timing terms</summary>{[...new Set(deadlines)].map(t=><p key={t}>{t}</p>)}</details>}
  </section>;
}
export function PlayTools(props:Props){
  const {view,blocked,write}=props;
  const [mode,setMode]=useState<Mode>("Exploration");
  const [opened,setOpened]=useState(false);
  const [recap,setRecap]=useState(false);
  const [ideas,setIdeas]=useState(false);
  const [company,showCompany]=useState(false);
  const companions:Row[]=view.party||[];
  const canMeet=!view.combat&&!view.journey&&!view.sourceImport&&view.character?.level>=2;
  const draftCompany=(line:string)=>{write(line);showCompany(false);};
  return <div className="play-tools">
    {view.combat&&<Combat {...props} key={view.revision}/>}
    <div className="tool-links">
      <button type="button" className="text-button" aria-expanded={recap} onClick={()=>{setRecap(!recap);setOpened(false);setIdeas(false);showCompany(false);}}>Catch up · local</button>
      {!view.combat&&<button type="button" className="text-button" aria-expanded={opened} onClick={()=>{setOpened(!opened);setRecap(false);setIdeas(false);showCompany(false);}}>Ask without acting</button>}
      {!view.combat&&!view.journey&&<button type="button" className="text-button" aria-expanded={ideas} onClick={()=>{setIdeas(!ideas);setOpened(false);setRecap(false);showCompany(false);}}>Side stories</button>}
      {canMeet&&<button type="button" className="text-button" aria-expanded={company} onClick={()=>{
        showCompany(!company);setIdeas(false);setOpened(false);setRecap(false);
      }}>Companions · {companions.length}/2</button>}
    </div>
    {company&&canMeet&&<section className="ask-dm">
      <small>Travel with up to two companions. They stay one level behind you. These buttons prepare a message for you to edit.</small>
      {companions.map(a=><section key={a.id} className="companion-row">
        <b>{a.name}</b> · {a.ancestry} · {a.class} {a.level} · {a.hp?.current}/{a.hp?.max} HP
        <div>
          <button type="button" className="text-button" disabled={blocked} onClick={()=>draftCompany(a.name+", how are you holding up?")}>Talk</button>
          <button type="button" className="text-button" disabled={blocked} onClick={()=>draftCompany(a.name+", what would you like to do next?")}>Ask about plans</button>
          <button type="button" className="text-button" disabled={blocked} onClick={()=>draftCompany("I’d like to talk to "+a.name+" about parting ways here. I haven’t made a decision yet.")}>Discuss parting</button>
        </div>
      </section>)}
      {companions.length<2&&<button className="text-button" disabled={blocked} type="button"
        onClick={()=>draftCompany("I look around for someone here who might want to travel with me. I’d like to meet them before deciding.")}>Look for a traveling companion</button>}
    </section>}
    {ideas&&!view.combat&&!view.journey&&<section className="ask-dm">
      <small>These are ideas for your next action. The DM checks what is possible here when you send.</small>
      {sideInvitations.map(s=><button key={s} type="button" className="text-button" disabled={blocked}
        onClick={()=>{write(s);setIdeas(false);}}>{s}</button>)}
    </section>}
    {recap&&<Recap {...props}/>}
    {!view.combat&&opened&&<section className="ask-dm">
      <div>{(Object.keys(playPrompts) as Mode[]).map(m=><button type="button" key={m} aria-pressed={m===mode} onClick={()=>setMode(m)}>{m}</button>)}</div>
      {playPrompts[mode].map(input=><button type="button" className="text-button" disabled={blocked} key={input} onClick={()=>{write("OOC: "+input);setOpened(false);}}>{input}</button>)}
      <small>{blocked?"Finish or clear the current draft first.":"Choose an editable question. Sending it asks ChatGPT without advancing play."}</small>
    </section>}
  </div>;
}
