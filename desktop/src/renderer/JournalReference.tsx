import React, { useState, useEffect } from "react";
type Row = Record<string, any>;
const rows = (value: any): Row[] => (Array.isArray(value) ? value : []);
const words = (value: any) => String(value || "").replaceAll("-", " ");
export function JournalReference({ view, api, children }: { view: Row; api: (method:string,args:Row)=>Promise<any>; children:React.ReactNode }) {
  const [section, setSection] = useState("notes"),
    [query, setQuery] = useState("");
  const matches = (...values: any[]) =>
    values.join(" ").toLowerCase().includes(query.toLowerCase());
  const [page, setPage] = useState<Row>({entries:view.journal,nextBefore:view.journalNext});
  const [cursors,setCursors] = useState<(number|null)[]>([null]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const cursor=cursors.at(-1);
  useEffect(()=>{
    if(section!=="journal")return;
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
  },[section,query,view.id,view.revision,view.journal,view.journalNext,cursor,api]);
  const journal=rows(page.entries);
  const records = [
    ...rows(view.domains?.disclosedRecords),
    ...rows(view.domains?.knownFacts),
  ].filter((record) => matches(record.statement, record.kind));
  const quests = rows(view.known?.quests).filter((quest) =>
    matches(quest.title, quest.name, quest.description, quest.status),
  );
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">WORDS TO RETURN TO</span>
        <h2>Notes & journal</h2>
        <p>Your notes and the record of what has happened.</p>
      </div>
      <div className="segmented">
        {[
          ["notes", "My notes"],
          ["journal", "Campaign journal"],
          ["world", "World records"],
          ["quests", "Known quests"],
        ].map(([id, name]) => (
          <button
            key={id}
            className={section === id ? "active" : ""}
            onClick={() => {setSection(id);setQuery("");setCursors([null]);}}
          >
            {name}
          </button>
        ))}
      </div>
      {section!=="notes" && <label className="reference-search">
        <span className="sr-only">Search notes and journal</span>
        <input
          type="search"
          value={query}
          maxLength={500} onChange={(event) => {setQuery(event.target.value);setCursors([null]);}}
          placeholder={section==="journal"?"Search all journal turns":"Find a record"}
        />
      </label>}
      {section==="notes" && children}
      {section==="journal" && <>
        <p className="fine">Accepted turns, newest first. Search the full journal or open a turn to read both messages.</p>
        <div className="journal-nav">
          <button className="secondary compact" disabled={loading||cursors.length===1} onClick={()=>setCursors(c=>c.slice(0,-1))}>Newer</button>
          <span>Page {cursors.length}</span>
          <button className="secondary compact" disabled={loading||!page.nextBefore||!!error} onClick={()=>setCursors(c=>[...c,page.nextBefore])}>Older</button>
        </div>
        {loading?<p role="status">Searching…</p>:error?<p role="alert">{error}</p>:journal.length?journal.map(entry=>(
          <details className="journal-turn-card" key={entry.requestId}>
            <summary>
              <span className="journal-turn">Turn {entry.revision}</span>
              <strong>{(entry.title||entry.text||"Recorded event").slice(0,105)}{(entry.title||entry.text||"").length>105?"…":""}</strong>
            </summary>
            {entry.title&&<><small>You</small><p>{entry.title}</p></>}
            <small>Dungeon Master</small><p>{entry.text}</p>
          </details>
        )):<p className="muted">{query?"No matching turns.":"Your accepted adventures will appear here."}</p>}
      </>}
      {section === "world" && (
        <>
          {records.map((record, index) => (
            <article
              className="journal-entry"
              key={record.id || record.factId || index}
            >
              <span className="chip">{words(record.kind || "Known fact")}</span>
              <p>{record.statement}</p>
              {record.asOf && (
                <small>
                  As of:{" "}
                  {typeof record.asOf === "string"
                    ? record.asOf
                    : `Day ${record.asOf.day ?? "—"}`}
                </small>
              )}
              {record.sourceEvent && (
                <p className="fine">
                  Source:{" "}
                  {typeof record.sourceEvent === "string"
                    ? record.sourceEvent
                    : record.sourceEvent.id ||
                      record.sourceEvent.path ||
                      "Accepted event"}
                </p>
              )}
            </article>
          ))}
          {!records.length && (
            <p className="muted">No disclosed world records.</p>
          )}
        </>
      )}
      {section === "quests" && (
        <>
          {quests.map((quest) => (
            <article className="quest-card" key={quest.id}>
              <span className="chip">{words(quest.status || "Known")}</span>
              <h3>{quest.title || quest.name}</h3>
              <p>{quest.description || quest.summary}</p>
              {(quest.terms || quest.offeredTerms) && (
                <div className="quest-terms">
                  <strong>
                    {quest.terms ? "Accepted terms" : "Offered terms"}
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
          {!quests.length && <p className="muted">No known quests.</p>}
          <p className="fine">
            Speak with the DM in the conversation to ask about an offer or
            decide what to do.
          </p>
        </>
      )}
    </div>
  );
}
