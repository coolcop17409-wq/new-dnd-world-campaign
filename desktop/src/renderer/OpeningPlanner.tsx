import React,{useState} from 'react';
import {uses,fields,connections,candidates,defaultPreferences,eligible,rankStarts,permitted,propose,type Fact} from '../opening-choice-v3.mjs';
import type {Planner} from './WorldIntroduction';
import {PlayPreferences,initialReader} from './OpeningReader';
type Row=Record<string,any>;
const prompts=[
  'Tell me about the person you’d like to play. One sentence is enough.',
  'Where do you call home, if anywhere?',
  'What did people count on you to do?',
  'What do you want badly enough to go looking for it?',
  'Who or what would you miss most if you left?',
  'Why might you take a dangerous job today?',
  'Where were you headed when the trouble started?',
  'Have any of these wars or disasters affected you?',
  'Have you made a promise you still mean to keep?',
  'Whose opinion of you matters most?',
  'In a world where gods can die, what do you believe in?',
  'What would an old friend say you’re good at?',
  'What do people often get wrong about you?',
  'Is there a mistake, debt or unanswered question you’d like to come back to?',
  'What kind of life do you hope to have someday?',
  'Which place would you like to visit first? What caught your interest?',
  'Who is this person? A name or role is enough.'
];
const follow=['What should stay open?','Did you grow up there, move there or leave it behind?','Who first gave you a chance?',
  'How will you know when you’ve found it?','If it’s a person, what do they want for themselves?','What would make you turn it down?'];
const steps=['Home','Goals','People','Play style'];
export function newDraft(){return {answers:{},token:crypto.randomUUID(),facts:[],preferences:defaultPreferences(),reader:initialReader()};}
const blank=(field:string,id=field+'-1'):Fact=>({id,field,words:'',meaning:'',source:'interview',use:uses[3],knows:'Only me',open:''});
export function proposal(start:Row,plan:Planner,languages?:string[]){
  const {facts=[],preferences=defaultPreferences(),reader,token,hook=''}=plan.draft;
  return {edition:3,facts,preferences,...(reader?{reader}:{}),token,hook,confirmed:true,premise:propose(start,hook,languages)};
}
export function reviewKey(start:Row,plan:Planner,identity:string,languages?:string[]){
  return JSON.stringify([identity,proposal(start,plan,languages)]);
}
export function Review({start,plan,identity,languages}:{start:Row,plan:Planner,identity:string,languages?:string[]}){
  const key=reviewKey(start,plan,identity,languages);
  const draft=proposal(start,plan,languages);
  const approved=plan.draft.approval===key;
  const connection=connections.find(c=>c.id===draft.hook);
  return <div className="world-review edition-three">
    <span className="eyebrow">{start.place} · {start.city} · Level 1</span>
    <strong>{start.title}</strong>
    <p>{connection?.label??'No personal connection required.'}</p>
    {draft.facts.filter(permitted).map(f=><div key={f.id}>{f.meaning} · {f.use} · {f.knows}
      {[f.relation,f.want,f.last,f.open].filter(Boolean).map((s,i)=><p key={i}>{s}</p>)}</div>)}
    <small>{draft.facts.filter(f=>!permitted(f)).length} private or undecided notes. Original drafts stay on this computer. Only approved details travel with the save.</small>
    <details className="world-excerpt"><summary>Preview your first decision</summary><p>{draft.premise}</p><b>{start.decision}</b></details>
    {plan.draft.approval&&!approved&&<p role="status">Your character or opening changed. Review the updated scene and connections.</p>}
    <label className="approval"><input type="checkbox" checked={approved} onChange={e=>plan.change({...plan.draft,approval:e.target.checked?key:undefined})}/>I approve this beginning and the details above. I haven’t accepted any work.</label>
  </div>;
}
function Interview({plan,guide,biography}:{plan:Planner,guide:Row,biography?:string}){
  const d=plan.draft,p=d.preferences??defaultPreferences(),facts=d.facts??[];
  const [all,setAll]=useState(false);
  const i=d.question??0;
  function change(next:Row){plan.change({...d,...next})}
  function save(f:Fact){
    const kept=facts.filter(r=>r.id!==f.id);
    change({facts:[...kept,f]});
  }
  const active=(field:string)=>facts.some(f=>f.field===field&&f.words.trim());
  const optional=[6,...(!p.exclude.includes('War')?[7]:[]),8,9,10,11,12,13,14,15];
  const route=[0,1,2,3,4,5,...optional.filter(j=>({6:active('home'),7:active('history'),8:active('bond'),9:active('person'),10:active('belief'),11:active('work'),12:active('misunderstood'),13:active('debt'),14:active('goal'),15:true} as Row)[j])];
  const first=all?[0,1,2,3,4,5,...optional]:[i];
  function answer(f:Fact,j:number){
    const set=(patch:Partial<Fact>)=>save({...f,...patch});
    return <section key={f.id} className="interview-note">
      <label className="interview-question">{prompts[j]}<textarea rows={j===0?4:2} maxLength={j===0?16000:2000} value={f.words} onChange={e=>set({words:e.target.value,meaning:f.meaning!==f.words.slice(0,2000)?f.meaning:e.target.value.slice(0,2000),use:uses[3]})}/></label>
      {f.words&&<>
        <details className="answer-details"><summary>Edit the summary and who knows</summary>
        <label>Summary for the DM<textarea rows={2} value={f.meaning} maxLength={2000} onChange={e=>set({meaning:e.target.value,use:uses[3]})}/></label>
        {f.words.length>2000&&<small>Original retained locally. Select up to 2,000 characters for this summary.</small>}
        <label>Who knows and how?<input value={f.knows} maxLength={300} onChange={e=>set({knows:e.target.value})}/></label>
        {f.field==='person'&&(['relation','want','last'] as const).map((k,n)=><label key={k}>{['How do you know each other?','What do they want?','Where were they last seen?'][n]}<input value={f[k]??''} maxLength={500} onChange={e=>set({[k]:e.target.value})}/></label>)}
        <label>{/\b(sister|brother|missing)\b/i.test(f.words)?'Is the search part of this adventure or the reason you travel?':follow[j]||'What should stay open?'}<input value={f.open} maxLength={500} onChange={e=>set({open:e.target.value})}/></label>
        </details>
        <div className="answer-options">
        <label>Permission<select aria-label="Permission" value={f.use} onChange={e=>set({use:e.target.value})}>{uses.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Place this answer points to<select aria-label="Place this answer points to" value={f.region??''} onChange={e=>set({region:e.target.value})}>
          <option value="">Leave open</option>{guide.starts.filter((s:Row)=>eligible(s.id,p)).map((s:Row)=><option key={s.id} value={s.id}>{s.city} · {s.continent}</option>)}
        </select></label></div>
        {/\b(Bane|Lathander)\b/i.test(f.words)&&<p>You may honor a dead god, but that god can no longer grant an ordinary priest spells.</p>}
        {/\b(king|queen|emperor|ruler)\b/i.test(f.words)&&<p>The DM must check any link to a ruler against the setting before relying on it.</p>}
      </>}
    </section>;
  }
  const index=route.indexOf(i),next=route[index+1];
  return <>
    <div className="interview-tools world-pages">
      {['Idea',...steps].map((s,j)=><button type="button" key={s} aria-pressed={!all&&i===[0,1,3,4,17][j]} onClick={()=>{setAll(false);change({question:[0,1,3,4,17][j]})}}>{s}</button>)}
      <button type="button" onClick={()=>setAll(!all)}>{all?'One at a time':'All questions'}</button>
    </div>
    {(all||i===0)&&!active('idea')&&<div className="world-pages examples">
      <button type="button" onClick={()=>change({question:1})}>Help me figure it out</button>
      {['I wander from town to town. Surprise me.',...(eligible('namarra',p)?['I’m a baker in Selwick. I want a shop of my own.']:[]),...(biography?[biography]:[])].map((s,n)=>
        <button type="button" key={n} onClick={()=>save({...blank('idea'),words:s,meaning:s.slice(0,2000),source:s===biography?'sheet':'example'})}>{s===biography?'Use my sheet biography':s}</button>)}
    </div>}
    {first.filter(j=>j!==17&&(j!==7||!p.exclude.includes('War'))).map(j=>answer(facts.find(f=>f.id===fields[j]+'-1')??blank(fields[j]),j))}
    {(all||i===4)&&<>
      {facts.filter(f=>f.field==='person').map(f=>answer(f,16))}
      <button type="button" className="world-classic" disabled={facts.length>=32} onClick={()=>save(blank('person','person-'+crypto.randomUUID()))}>Add a person</button></>}
    {(all||i===17)&&<PlayPreferences value={p} change={preferences=>change({preferences})}/>}
    <div className="world-pages">
      {!all&&index>0&&<button type="button" onClick={()=>change({question:route[index-1]})}>Back</button>}
      {!all&&i!==17&&<button type="button" onClick={()=>change({question:next??17})}>{active(fields[i])?'Next question':'Skip for now'}</button>}
      {(all||i===17)&&<button type="button" onClick={()=>change({mode:'sheet'})}>Finish interview</button>}
    </div>
  </>;
}
export function PlannerView({plan,guide,backgroundId,biography,compact,preview}:{plan:Planner,guide:Row,backgroundId?:string,biography?:string,compact?:boolean,preview?:boolean}){
  const d=plan.draft,p=d.preferences??defaultPreferences();
  const {ranked,suggested,start,selected}=rankStarts(guide.starts,d,backgroundId);
  // Keep the map order stable while recommendations change.
  const available=guide.starts.filter((s:Row)=>ranked.some(row=>row.start.id===s.id));
  const change=(patch:Row)=>plan.change({...d,...patch});
  const pick=(id:string)=>change({pick:id,hook:connections.find(c=>c.id===d.hook)?.region===id?d.hook:''});
  const mode=d.mode??'sheet';
  const possible=candidates(d.facts??[],p).filter(c=>d.pick===undefined||c.region===d.pick);
  function switchMode(next:string){
    change({mode:next});
  }
  const interview=mode==='interview';
  return <section className="world-intro edition-three">
    <div className="opening-tools">
      <strong>{interview?'Character interview':'Choose a beginning'}</strong>
      <div className="world-pages first-routes">
        {mode!=='sheet'&&(compact||preview)&&<button type="button" onClick={()=>switchMode('sheet')}>Back to beginnings</button>}
        {!interview&&<button type="button" onClick={()=>switchMode('interview')}>Character interview</button>}
      </div>
    </div>
    {interview?<Interview plan={plan} guide={guide} biography={biography}/>:<>
      {!!possible.length&&!d.hook&&<div className="world-pages">
        <span>Would you like to use this connection?</span>
        {possible.map(c=><button key={c.id} type="button" onClick={()=>change({pick:c.region,hook:c.id})}>
          {guide.starts.find((s:Row)=>s.id===c.region).city} · {c.label}</button>)}
      </div>}
      {suggested.matched&&d.pick===undefined&&<div className="world-fit" aria-live="polite">
        <b>Suggested · {ranked[0].start.city}</b> — {suggested.reason}
      </div>}
      <div className="world-choices" role="group" aria-label="Level 1 adventures">{available.map((s:Row)=>
        <button type="button" key={s.id} data-origin={s.id} aria-pressed={selected===s.id} onClick={()=>pick(s.id)}>
          <span className="origin-name">{s.city} · {s.continent}</span>
          <b>{s.title}</b><small>{s.hook}</small>
        </button>)}</div>
      {selected&&!start&&<p role="alert">Choose an available starting place.</p>}
      {start&&<div className="world-hook">
        <label>Optional personal connection<select aria-label="Optional personal connection" value={d.hook??''} onChange={e=>change({hook:e.target.value,pick:start.id})}>
          <option value="">Start without a connection</option>
          {connections.filter(c=>c.region===start.id).map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
        </select></label>
        <details className="world-excerpt" key={start.id}><summary>Preview {start.title}</summary><p>{propose(start,d.hook)}</p><b>{start.decision}</b></details>
      </div>}
    </>}
  </section>;
}
