import React, { useState } from "react";
type Row = Record<string, any>;
const rows = (value: any): Row[] => (Array.isArray(value) ? value : []);
const words = (value: any) => String(value || "").replaceAll("-", " ");
export function JournalReference({ view }: { view: Row }) {
  const [section, setSection] = useState("notes"),
    [query, setQuery] = useState("");
  const matches = (...values: any[]) =>
    values.join(" ").toLowerCase().includes(query.toLowerCase());
  const notes = rows(view.notes).filter((note) =>
    matches(note.title, note.body, ...(note.tags || [])),
  );
  const journal = rows(view.journal || view.history).filter((entry) =>
    matches(entry.title, entry.summary, entry.text, entry.assistant),
  );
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
            onClick={() => setSection(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <label className="reference-search">
        <span className="sr-only">Search notes and journal</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a note or record"
        />
      </label>
      {section === "notes" && (
        <>
          <p className="fine">
            Personal notes are separate from world facts. Manage them in
            Settings → Manage private notes.
          </p>
          {notes.map((note) => (
            <article className="journal-entry note-reference" key={note.id}>
              <h3>{note.title || "Untitled note"}</h3>
              <p>{note.body || "Empty note"}</p>
              {note.tags?.length > 0 && <small>{note.tags.join(" · ")}</small>}
            </article>
          ))}
          {!notes.length && (
            <p className="muted">No matching personal notes.</p>
          )}
        </>
      )}
      {section === "journal" && (
        <>
          <p className="fine">
            Accepted events only. Reading this record does not advance your
            story.
          </p>
          {journal.map((entry, index) => (
            <article
              className="journal-entry"
              key={entry.id || entry.requestId || index}
            >
              <span className="journal-turn">
                Turn {entry.revision ?? entry.turn ?? index + 1}
              </span>
              <h3>{entry.title || entry.summary || "Recorded event"}</h3>
              <p>{entry.text || entry.assistant || entry.description}</p>
              <button
                className="text-button"
                onClick={() =>
                  document
                    .getElementById(
                      `turn-${entry.revision ?? entry.turn ?? index}`,
                    )
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
              >
                View conversation
              </button>
            </article>
          ))}
          {!journal.length && (
            <p className="muted">Your accepted adventures will appear here.</p>
          )}
        </>
      )}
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
