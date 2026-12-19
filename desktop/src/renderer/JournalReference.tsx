import {journalGroups} from "./play-options";
import { discoveries, related } from "./discoveries";
import React, { useState, useEffect } from "react";
type Row = Record<string, any>;
const rows = (value: any): Row[] => (Array.isArray(value) ? value : []);
const words = (value: any) => String(value || "").replaceAll("-", " ");
export function PlayedHistory({view,api,initial}:{view:Row;api:(method:string,args:Row)=>Promise<any>;initial:string}){
  const [query,setQuery]=useState(initial.slice(0,500));
  const [page, setPage] = useState<Row>({entries:view.journal,nextBefore:view.journalNext});
  const [cursors,setCursors] = useState<(number|null)[]>([null]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const cursor=cursors.at(-1);
  useEffect(()=>{

    let live=true;
    setError("");
    if(!query.trim()&&!cursor){
      setPage({entries:view.journal,nextBefore:view.journalNext}); setLoading(false); return;
    }
    setLoading(true);
    const timer=setTimeout(()=>api("journalPage",{campaignId:view.id,before:cursor,query:query.trim()})
      .then(result=>{if(live)setPage(result);})
      .catch(e=>{if(live)setError(e.message);})
      .finally(()=>{if(live)setLoading(false);}),query?180:0);
    return ()=>{live=false;clearTimeout(timer);};
  },[query,view.id,view.revision,view.journal,view.journalNext,cursor,api]);
  const journal=rows(page.entries);
  return <>
        <input type="search" className="sheet-search" aria-label="Find a played exchange" placeholder="Search past play" maxLength={500} value={query} onChange={e=>{setQuery(e.target.value);setCursors([null]);}}/>
        <p className="fine">Search both sides of played exchanges, newest first. Out-of-character chat stays in the conversation.</p>
        <div className="journal-nav">
          <button className="secondary compact" disabled={loading||cursors.length===1} onClick={()=>setCursors(c=>c.slice(0,-1))}>Newer</button>
          <span>Page {cursors.length}</span>
          <button className="secondary compact" disabled={loading||!page.nextBefore||!!error} onClick={()=>setCursors(c=>[...c,page.nextBefore])}>Older</button>
        </div>
        {loading?<p role="status">Searching…</p>:error?<p role="alert">{error}</p>:journal.length?journal.map(entry=>(
          <details className="journal-turn-card" key={entry.requestId}>
            <summary>
              <span className="journal-turn">#{entry.revision}</span>
              <strong>{(entry.title||entry.text||"Recorded event").slice(0,105)}{(entry.title||entry.text||"").length>105?"…":""}</strong>
            </summary>
            {entry.title&&<><small>You</small><p>{entry.title}</p></>}
            <small>Dungeon Master</small><p>{entry.text}</p>
          </details>
        )):<p className="muted">{query?"No matching turns.":"No played exchanges yet."}</p>}
  </>;
}

function Fact({fact}:{fact:Row}){
  const asOf=typeof fact.asOf==="string"?fact.asOf:fact.asOf?.day!=null?"Day "+fact.asOf.day:null;
  const source=typeof fact.sourceEvent==="string"?fact.sourceEvent:fact.sourceEvent?.path||fact.sourceEvent?.id;
  return <div className="discovery">
    <small>{[fact.speaker,words(fact.certainty||fact.kind),asOf].filter(Boolean).join(" · ")}</small>
    <p>{fact.text}</p>
    {source&&<details><summary>Source</summary><small>{source}</small></details>}
  </div>;
}
export function RelatedFacts({view,entity}:{view:Row;entity:Row}){
  const facts=discoveries(view).filter(f=>related(f,entity));
  return facts.length?<details className="discoveries"><summary>What you learned ({facts.length})</summary>
    {facts.map((fact,i)=><Fact fact={fact} key={i}/>)}</details>:null;
}
export function JournalReference({ view, children }: { view: Row; children:React.ReactNode }) {
  const [section,setSection]=useState("notes"),[query,setQuery]=useState("");
  const matches=(...values:any[])=>values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const quests=rows(view.known?.quests).filter(q=>matches(q.title,q.name,q.description,q.status)||discoveries(view).some(f=>related(f,q)&&matches(f.text)));
  const facts=discoveries(view);
  const all=rows(view.known?.actors);
  const people:Row[]=all.map<Row>(person=>({...person,facts:facts.filter(f=>related(f,person))}))
    .filter(p=>matches(p.name,p.description,...p.facts.map((f:Row)=>f.text)))
    .sort((a,b)=>String(a.name).localeCompare(b.name));
  const other=facts.filter(f=>!all.some(p=>related(f,p))&&matches(f.text,f.speaker,f.kind));
  return <div className="panel">
      <div className="panel-heading"><h2>Notes & quests</h2></div>
      <div className="segmented">
        {[["notes","My notes"],["quests","Known quests"],["people","People"]].map(([id,name])=>
          <button key={id} className={section===id?"active":""} onClick={()=>{setSection(id);setQuery("");}}>{name}</button>)}
      </div>
      {section!=="notes"&&<input className="sheet-search" type="search" aria-label="Search known information" value={query}
        onChange={e=>setQuery(e.target.value)} placeholder={section==="people"?"Find a person or discovery":"Find a quest"}/>}
      {section==="notes"&&children}
      {section==="people"&&<>
        {people.map(p=><details key={p.id} className="discoveries">
          <summary>{p.name}</summary>
          {p.description&&<p>{p.description}</p>}
          {p.facts.map((f:Row,i:number)=><Fact fact={f} key={i}/>)}
          {!p.description&&!p.facts.length&&<p className="muted">Only their name is recorded.</p>}
        </details>)}
        {other.length>0&&<details className="discoveries" open={!!query}><summary>Other discoveries ({other.length})</summary>
          {other.map((f,i)=><Fact fact={f} key={i}/>)}</details>}
        {!people.length&&!other.length&&<p className="muted">No matching people or discoveries.</p>}
      </>}
      {section === "quests" && (
        <>
          {journalGroups(quests).map(({title,items})=><section className="quest-group" key={title}>
            <h3>{title} · {items.length}</h3>
            {items.map((quest) => (
            <article className="quest-card" key={quest.id}>
              <span className="chip">{words(quest.status || "Known")}</span>
              <h3>{quest.title || quest.name}</h3>
              <p>{quest.description || quest.summary}</p>
              <RelatedFacts view={view} entity={quest}/>
              {(quest.terms || quest.offeredTerms) && (
                <div className="quest-terms">
                  <strong>
                    {quest.status === "declined" ? "Declined terms"
                      : ["accepted", "active", "completed", "failed"].includes(quest.status)
                        ? "Accepted terms" : "Offered terms"}
                  </strong>
                  <p>{quest.terms || quest.offeredTerms}</p>
                </div>
              )}
              {rows(quest.rewards).map((reward) => (
                <p className="fine" key={reward.id}>
                  {reward.name || "Reward"}
                  {reward.amountCp != null
                    ? ` · ${reward.amountCp / 100} gp`
                    : ""}{" "}
                  · {words(reward.status || "Not yet claimed")}
                </p>
              ))}
            </article>
          ))}
          </section>)}
          {!quests.length && <p className="muted">No known quests.</p>}
          <p className="fine">
            Speak with the DM in the conversation to ask about an offer or
            decide what to do.
          </p>
        </>
      )}
    </div>
  ;
}

import {PlayPreferences} from './OpeningReader';
import {defaultPreferences,type Preferences} from '../opening-choice-v3.mjs';
export function JournalLimits({view,save}:{view:Row,save:(update:Row)=>Promise<void>}){
  const [p,change]=useState<Preferences>(view.preferences?.play??defaultPreferences());
  const intro=view.introduction;
  return <details className="edition-three world-reread">
    <summary>Your goals and limits</summary>
    <p>These settings apply to future play. Past events and your opening stay as played.</p>
    <PlayPreferences value={p} change={change}/>
    {intro.threads.map((t:Row)=><label className="approval" key={t.id}>
      <input type="checkbox" checked={!p.retired.includes(t.id)}
        onChange={e=>change({...p,retired:e.target.checked?p.retired.filter(k=>k!==t.id):[...p.retired,t.id]})}/>
      Keep in play · {t.meaning}</label>)}
    <button type="button" className="world-classic" onClick={()=>save({play:p})}>Save future preferences</button>
    <details><summary>{intro.title} · Your first decision</summary><p className="premise">{intro.scene}</p>{intro.decision}</details>
    {intro.journal.map((e:Row,i:number)=><p key={i}>Day {e.at.day} · {e.description}{e.paid&&' · Received '+e.paid.gp+' gp'}</p>)}
  </details>;
}
