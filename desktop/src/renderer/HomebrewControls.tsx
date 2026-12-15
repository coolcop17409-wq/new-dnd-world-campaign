import React from "react";
import { homebrewKeys, selectionFrom, changeSelection, type HomebrewSelection } from "./homebrew-ui-state";
type Row = Record<string, any>;
export function HomebrewRulesSelector({ definitions, value, onChange, disabled = false, enrollment, onEnrollment }: {
  definitions: Row[]; value: Row; onChange: (value: HomebrewSelection) => void; disabled?: boolean;
  enrollment?: boolean; onEnrollment?: (value: boolean) => void;
}) {
  const selection = selectionFrom(value);
  const available = homebrewKeys.every((key) => definitions.some((definition) => definition.id === key));
  return <fieldset className="homebrew-selector" disabled={disabled || !available}>
    <legend>Campaign homebrew</legend>
    {!available && <p className="fine">Homebrew definitions are not available in this content package. The standard 2014 rules remain selected.</p>}
    <label className="checkbox-label homebrew-master">
      <input type="checkbox" checked={selection.preset === "campaign-homebrew"} onChange={(event) => onChange(selectionFrom({ preset: event.target.checked ? "campaign-homebrew" : "standard-2014" }))} />
      <span><strong>Solo DnD World homebrew</strong><small>Enable all three homebrew options, or choose each below. The rest option includes its recharge rules.</small></span>
    </label>
    <div className="homebrew-options">
      {homebrewKeys.map((key) => {
        const definition = definitions.find((row) => row.id === key);
        if (!definition) return null;
        return <label className="checkbox-label" key={key}>
          <input type="checkbox" checked={selection[key]} onChange={(event) => onChange(changeSelection(selection, key, event.target.checked))} />
          <span><strong>{definition.label}</strong><small>{definition.description}</small></span>
        </label>;
      })}
    </div>
    {selection.martialPoints && onEnrollment && <label className="checkbox-label homebrew-enrollment">
      <input type="checkbox" checked={!!enrollment} onChange={(event) => onEnrollment(event.target.checked)} />
      <span><strong>Enroll this character in Martial Points</strong><small>The rules must confirm eligible class levels. This choice authorizes enrollment; spending points still requires your action.</small></span>
    </label>}
    <p className="fine" role="status">Selected: {selection.preset === "standard-2014" ? "Standard 2014 rules" : selection.preset === "campaign-homebrew" ? "All three homebrew options" : "Custom house rules"}.</p>
  </fieldset>;
}
export function SourceImportReview({ preview, busy, onConfirm, onCancel }: {
  preview: Row; busy: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const list = (value: any): Row[] => Array.isArray(value) ? value : [];
  return <div className="source-import-review review-box">
    <h3>Review source campaign import</h3>
    <p><strong>{preview.campaignName || "Source campaign"}</strong></p>
    <dl className="import-metadata">
      <dt>Repository</dt><dd>{preview.repository || "Not provided"}</dd>
      <dt>Pinned commit</dt><dd><code>{preview.sourceCommit || "Not provided"}</code></dd>
      <dt>Playable revision</dt><dd>{preview.sourceRevision ?? "Not provided"}</dd>
      <dt>Checkpoint</dt><dd>{typeof preview.checkpoint === "string" ? preview.checkpoint : preview.checkpoint?.id || "Not provided"}</dd>
      <dt>Selected rules</dt><dd>{preview.rules?.edition || "2014"} · {preview.rules?.id || "Source ruleset"}{Array.isArray(preview.rules?.modules) ? ` · ${preview.rules.modules.join(", ")}` : ""}</dd>
      <dt>Pause</dt><dd>{preview.pauseText || "The source pause is preserved. Your next decision remains pending."}</dd>
    </dl>
    {list(preview.party).length > 0 && <div className="import-party">{list(preview.party).map((actor) => <div key={actor.id} className="import-actor"><strong>{actor.name}</strong><span>Level {actor.level ?? "—"} · HP {actor.hp?.current ?? "—"}/{actor.hp?.max ?? "—"} · AC {actor.ac ?? "—"}</span><small>{list(actor.resources).map((resource) => `${resource.name}: ${resource.current ?? "—"}/${resource.max ?? "—"}`).join(" · ")}</small>{actor.rest && <small>Rest progress: {actor.rest.progress ?? "—"}/{actor.rest.limit ?? "—"}</small>}</div>)}</div>}
    <table className="coverage-table"><caption>Source coverage</caption><thead><tr><th>Campaign record</th><th>Status</th><th>What is preserved</th></tr></thead><tbody>{list(preview.coverage).map((coverage, index) => <tr key={coverage.domain || index}><th scope="row">{coverage.domain}</th><td>{coverage.status}</td><td>{coverage.detail}</td></tr>)}</tbody></table>
    {list(preview.continuity).length > 0 && <details>
      <summary>Check playable continuity</summary>
      {list(preview.party).filter(actor => Array.isArray(actor.missing) && actor.missing.length).map(actor =>
        <p className="fine" key={actor.id}><strong>{actor.name}</strong> · Unconfirmed {actor.missing.join(", ")}</p>
      )}
      <table className="coverage-table"><caption>Local records at the imported pause</caption>
        <thead><tr><th>Record</th><th>Status</th><th>How to read it</th></tr></thead>
        <tbody>{list(preview.continuity).map(row => <tr key={row.domain}><th scope="row">{row.domain}</th><td>{row.status}</td><td>{row.detail}</td></tr>)}</tbody>
      </table>
    </details>}
    <p className="fine">{preview.counts?.sources ?? 0} owning sources · {preview.counts?.originals ?? 0} originals · {preview.counts?.knownLocations ?? 0} known locations · {preview.counts?.approvedAssets ?? 0} approved assets.</p>
    <p className="fine">This creates an independent local copy. GitHub’s campaign and active writer remain unchanged. Player panels show disclosed knowledge and approved assets; hidden preparation remains private.</p>
    {list(preview.blockers).map((item, index) => <p role="alert" className="inline-error" key={item.code || index}>{item.message}</p>)}
    {list(preview.warnings).map((item, index) => <p className="fine" key={item.code || index}>{item.message}</p>)}
    {!preview.canPlay && <p className="fine">The imported copy is preserved for review. Play remains held until the reported source gaps are resolved.</p>}
    <div className="button-row"><button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel import review</button><button type="button" className="primary" disabled={busy || !preview.canImport} onClick={onConfirm}>{busy ? "Importing…" : "Import reviewed local copy"}</button></div>
  </div>;
}

export function HomebrewRestChoices({ actors, actorIds, allocations, context, motionless, overnight, onActorIds, onAllocations, onContext, onMotionless }: {
  actors: Row[]; actorIds: string[]; allocations: Row; context: string; motionless: boolean; overnight: boolean;
  onActorIds: (ids: string[]) => void; onAllocations: (value: Row) => void; onContext: (value: string) => void; onMotionless: (value: boolean) => void;
}) {
  const update = (id: string, value: Row) => onAllocations({ ...allocations, [id]: { ...allocations[id], ...value } });
  return <fieldset className="homebrew-rest"><legend>{overnight ? "One qualifying overnight" : "Party rest choices"}</legend>
    <p className="fine">Each selected person resolves their own recovery and rest limits. Companions must be present and independently willing. Required dice are requested after validation.</p>
    <label>Rest context<select aria-label="Rest context" value={context} onChange={(event) => onContext(event.target.value)}><option value="">Choose the established setting</option><option value="wilderness">Wilderness</option><option value="secure">Secure town or established safe location</option></select><small>The saved scene must support this classification; choosing it here cannot create safety.</small></label>
    {overnight && <p className="fine">Submit one qualifying 8-hour overnight interval. Recovery occurs only if the verified interval qualifies.</p>}<label className="checkbox-label"><input type="checkbox" checked={motionless} onChange={(event) => onMotionless(event.target.checked)} /><span><strong>Rest motionless where required</strong><small>Apply only to an actual quiet, motionless rest. Character-specific requirements remain enforced.</small></span></label>
    {actors.map((actor) => {
      const pools: Row[] = Array.isArray(actor.hitDice?.pools) ? actor.hitDice.pools : [];
      const hd = Array.isArray(actor.resources) ? actor.resources.find((resource: Row) => resource.id === "hitDice") : null;
      const count = Math.max(0, Math.min(20, Number(hd?.current ?? actor.hitDice?.current ?? 0)));
      const selected = actorIds.includes(actor.id);
      const completesLong = overnight && Number(actor.homebrew?.rest?.units || 0) + (context === "secure" ? 2 : 1) >= 6;
      const missing = pools.reduce((sum, pool) => sum + Math.max(0, pool.max - pool.current), 0);
      const recoverCount = Math.min(missing, Math.max(1, Math.floor((actor.level || 1) / 2)));
      return <div className="rest-actor" key={actor.id}>
        <label className="checkbox-label"><input type="checkbox" checked={selected} onChange={(event) => onActorIds(event.target.checked ? [...actorIds, actor.id] : actorIds.filter((id) => id !== actor.id))} /><span><strong>{actor.name}</strong><small>HP {actor.hp?.current ?? "—"}/{actor.hp?.max ?? "—"}</small></span></label>
        {selected && completesLong && pools.filter((pool) => pool.current < pool.max).length > 1 && <div><p className="fine">If this overnight completes the long rest, choose {recoverCount} spent Hit Dice to recover.</p>{pools.filter((pool) => pool.current < pool.max).map((pool) => <label key={pool.classId}>{actor.name}: Recover {pool.classId} d{pool.sides}<select value={allocations[actor.id]?.recoverHitDiceByClass?.[pool.classId] || 0} onChange={(event) => update(actor.id, { recoverHitDiceByClass: { ...allocations[actor.id]?.recoverHitDiceByClass, [pool.classId]: Number(event.target.value) } })}>{Array.from({ length: Math.min(pool.max - pool.current, recoverCount) + 1 }, (_, count) => <option key={count} value={count}>{count}</option>)}</select></label>)}</div>}
        {selected && !completesLong && (pools.length > 1 ? pools.map((pool) => <label key={pool.classId}>{actor.name}: {pool.classId} Hit Dice · d{pool.sides}<select value={allocations[actor.id]?.hitDiceByClass?.[pool.classId] || 0} onChange={(event) => update(actor.id, { hitDiceByClass: { ...allocations[actor.id]?.hitDiceByClass, [pool.classId]: Number(event.target.value) } })}>{Array.from({ length: Math.max(0, Math.min(20, pool.current || 0)) + 1 }, (_, count) => <option key={count} value={count}>{count === 0 ? "None" : `${count}d${pool.sides}`}</option>)}</select></label>) : <label>{actor.name}: Hit Dice to spend<select value={allocations[actor.id]?.hitDice || 0} onChange={(event) => update(actor.id, { hitDice: Number(event.target.value) })}>{Array.from({ length: count + 1 }, (_, count) => <option key={count} value={count}>{count === 0 ? "None — spend no Hit Dice" : `${count} Hit ${count === 1 ? "Die" : "Dice"}`}</option>)}</select></label>)}
      </div>;
    })}
  </fieldset>;
}
