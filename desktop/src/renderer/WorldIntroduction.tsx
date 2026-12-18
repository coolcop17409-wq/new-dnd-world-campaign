import React,{useState} from "react";
import {motives,openingScene,suggestStart,type Answers} from "../opening-choice.mjs";

type Row=Record<string,any>;
import {type Interview,rankStarts} from "../opening-choice-v3.mjs";
import {PlannerView,newDraft} from "./OpeningPlanner";
import {SavedReader} from "./OpeningReader";
type Draft=Interview & {pick?:string,answers:Answers,approval?:string,question?:number};
export type Planner={draft:Draft,change:(value:Draft)=>void};
export function usePlanner():Planner {
  const [draft,change]=useState<Draft>(newDraft);
  return {draft,change};
}
export function routeFor(guide:Row|undefined,plan:Planner,backgroundId?:string) {
  const starts:Row[]=guide?.starts??[],{pick,answers}=plan.draft;
  if(guide?.edition===3)return rankStarts(starts,plan.draft,backgroundId);
  const suggested=suggestStart(starts,answers,backgroundId);
  const selected=pick??suggested.id??"";
  return {selected,suggested,start:starts.find(p=>p.id===selected)};
}

type Props={
  guide?:Row;
  selected:string;
  onSelect?:(id:string)=>void;
  onQuestion?:(text:string)=>void;
  compact?:boolean;
  plan?:Planner;
  backgroundId?:string;
  saved?:Row;
  shelf?:'history'|'stories'|'peoples';
  prefs?:Row;
  save?:(p:Row)=>void;
};

function CharacterQuestions({starts,plan,backgroundId}:{starts:Row[],plan:Planner,backgroundId?:string}){
  const {answers,pick}=plan.draft;
  const {id,matched,reason}=suggestStart(starts,answers,backgroundId);
  const best=starts.find(p=>p.id===id);
  const set=(field:keyof Answers,value:string)=>{
    const next={...answers};
    if(value)next[field]=value;else delete next[field];
    plan.change({pick,answers:next});
  };
  return <div className="world-routing">
    <div className="world-head"><span className="eyebrow">Your place in the world</span><span>Optional</span></div>
    <div className="world-answers">
      <label>Where do you call home?
        <select value={answers.home??""} onChange={e=>set("home",e.target.value)}>
          <option value="">Leave open</option>
          {starts.map(p=><option key={p.id} value={p.id}>{p.continent}</option>)}
        </select>
      </label>
      <label>What would you risk your life to do?
        <select value={answers.motive??""} onChange={e=>set("motive",e.target.value)}>
          <option value="">Decide in play</option>
          {motives.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
    </div>
    <div className="world-fit" aria-live="polite">
      {matched&&<strong>{pick!==undefined&&pick!==id?"Suggested":"A good fit"} · {best?.city} </strong>}
      {reason}
      {pick!==undefined&&<>
        <div>The opening stays in {starts.find(p=>p.id===pick)?.city??"your chosen region"} until you change it.
          {" "}<button type="button" className="text-button" onClick={()=>plan.change({answers})}>
            {matched&&pick!==id?"Use "+best?.city:"Follow suggestions"}
          </button>
        </div>
      </>}
    </div>
  </div>;
}

// Continent labels reference the approved Edition 77 plate. They are not site pins.
export function WorldIntroduction({guide,selected,onSelect,onQuestion,compact,plan,backgroundId,saved,prefs,save,shelf}:Props){
  const [page,setPage]=useState(0);
  if((saved??guide)?.edition===3)return <SavedReader shelf={shelf} guide={(saved??guide)!} prefs={prefs} save={save}/>;
  const history:Row[]=saved?.history??guide?.history??[];
  const chapter=history[page],starts:Row[]=guide?.starts??[];
  if(!chapter||!starts.length)return null;
  const current=saved||starts.find(p=>p.id===selected);
  const story=<div className="world-story">
    <div className="world-head">
      <span className="eyebrow">{page===0?"The Convergence":"After the Convergence"}</span>
      <span> {page+1} / {history.length}</span>
    </div>
    <div aria-live="polite">
      <h4>{chapter.title}</h4>
      <p>{chapter.text}</p>
      <p>{chapter.detail}</p>
    </div>
    <div className="world-pages" role="group" aria-label="World history">
      {history.map((p:Row,i:number)=>
        <button type="button" key={p.label} aria-pressed={page===i} onClick={()=>setPage(i)}>{p.label}</button>)}
    </div>
  </div>;
  return <section className={"world-intro"+(compact?" compact-guide":"")} aria-label="A world joined by the Convergence">
    {compact?<details><summary>Explore the history of the world</summary>{story}</details>:story}
    {plan&&onSelect&&<CharacterQuestions starts={starts} plan={plan} backgroundId={backgroundId}/>}
    <div className="world-plate">
      <img src="./world.png" width="1774" height="887" alt="Arden in the west, Orath in the northeast and Namarra in the south"/>
      {onSelect&&starts.map(p=><button className={"world-region "+p.id} key={p.id} type="button"
        aria-label={"Begin in "+p.continent} aria-pressed={selected===p.id} onClick={()=>onSelect(p.id)}>{p.continent}</button>)}
    </div>
    {onSelect&&<div className="world-choices" role="group" aria-label="Level 1 adventures">
      {starts.map(p=><button type="button" key={p.id} data-origin={p.id} aria-pressed={selected===p.id}
        onClick={()=>onSelect(p.id)}>
        <span className="eyebrow">{p.continent}</span><b>{p.title}</b><small>{p.flavor}</small>
      </button>)}
    </div>}
    {current&&<div className="world-hook" aria-live="polite">
      <span className="eyebrow">{current.city} · {current.country} · {current.continent}</span>
      <p>{current.local}</p>
      <strong>{current.hook}</strong>
      {onSelect&&<details className="world-excerpt"><summary>Read the opening scene</summary>
        <p>{openingScene(current,plan?.draft.answers.motive)}</p><b>{current.decision}</b>
      </details>}
      {onSelect&&<small>Levels 1–3 · You can choose any region. The DM awards milestones as you play.</small>}
      {onQuestion&&<button type="button" className="text-button" onClick={()=>onQuestion("OOC: "+current.question)}>
        {current.question} <span aria-hidden="true">↗</span>
      </button>}
    </div>}
  </section>;
}

type ChoiceProps={guide?:Row,plan:Planner,backgroundId?:string,compact?:boolean,preview?:boolean,biography?:string};
export function AdventureChoice({guide,plan,backgroundId,compact,preview,biography}:ChoiceProps){
  if(!guide)return null;
  if(guide.edition===3)return <PlannerView {...{guide,plan,backgroundId,compact,preview,biography}}/>;
  const {selected}=routeFor(guide,plan,backgroundId);
  const choose=(pick:string)=>plan.change({...plan.draft,pick});
  return <>
    <WorldIntroduction guide={guide} selected={selected??""} onSelect={choose} compact={compact} plan={plan} backgroundId={backgroundId}/>
  </>;
}

export function OpeningReview({start,plan,reason}:{start:Row,plan:Planner,reason?:string}) {
  const {home,motive}=plan.draft.answers;
  return <div className="world-review">
    <span className="eyebrow">{start.continent} · {start.city}</span>
    <strong>{start.title}</strong>
    {reason&&<p>{reason}</p>}
    {(home||motive)&&<small>{[home&&"Home in "+home[0].toUpperCase()+home.slice(1),motives.find(m=>m.id===motive)?.label].filter(Boolean).join(" · ")}</small>}
    <details className="world-excerpt"><summary>Preview your first decision</summary>
      <p>{openingScene(start,motive)}</p><b>{start.decision}</b>
    </details>
  </div>;
}
