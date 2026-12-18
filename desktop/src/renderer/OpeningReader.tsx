import React,{useLayoutEffect,useState,useRef} from 'react';
import {eras} from './chronicle';
import {stories as storyProse} from './story-prose';
import {societies} from './peoples';
import {defaultPreferences,interests,uses,type Preferences,type ReaderState} from '../opening-choice-v3.mjs';

type Row=Record<string,any>;
export const initialReader=():ReaderState=>({page:0,read:[],story:1,asked:[],map:true,focus:'world'});
const add=(arr:number[],n:number)=>[...new Set([...arr,n])];
const toggle=(arr:string[],s:string)=>arr.includes(s)?arr.filter(x=>x!==s):[...arr,s];
export function PlayPreferences({value:p,change}:{value:Preferences,change:(next:Preferences)=>void}){
  return <div className="opening-limits">
      <fieldset><legend>What sounds fun?</legend>
        {interests.map(s=><label key={s}><input type="checkbox" checked={p.interests.includes(s)} onChange={()=>change({...p,interests:toggle(p.interests,s)})}/>{s}</label>)}
      </fieldset>
      <label>Companions who stay with you<select value={p.companions} onChange={e=>change({...p,companions:e.target.value})}>
        {['Ask first','Welcome','Solo'].map(s=><option key={s}>{s}</option>)}</select></label>
      <label>What may the DM add about people you know?<select value={p.additions} onChange={e=>change({...p,additions:e.target.value})}>
        {uses.map(s=><option key={s}>{s}</option>)}</select></label>
  </div>;
}

const lenses:Record<string,[string,string,string]>={
  world:['Whole world','50% 50%','1'],arden:['Arden · Kheldorn and its mountain roads','27% 16%','2.3'],
  orath:['Orath · Veyran lands and Dunwall','83% 36%','2.2'],namarra:['Mainland Namarra','58% 87%','1.8'],
  lastlight:['Lastlight · island of the last temple','27% 65%','3.5'],vathrune:['Vathrune · the dragon goddess’s grave','53% 60%','3.5'],
};
// Honor earlier campaigns' saved preferences without applying exclusions to new readers.
const hidden:Record<string,number[]>={'War':[2,3,4,9,10],'Harm to loved ones':[2,3,4,8],'Slavery':[14],'Caves':[8,13,14]};
export function readable(guide:Row,p:Preferences){
  const omitted=new Set(p.exclude.flatMap(s=>hidden[s]||[]));
  const history=eras.map((era,index)=>({...era,index,
    events:era.events.filter(([,,,tag])=>!tag||!p.exclude.includes(tag))}));
  const tales=guide.tales.filter((t:Row)=>!omitted.has(t.id)).map((t:Row)=>({...t,...storyProse[t.id]})) as Row[];
  return {history,tales};
}
export type Shelf='history'|'stories'|'peoples';
function Paragraphs({body}:{body:string}){
  return <>{body.split('\n\n').map((paragraph,i)=><p key={i}>{paragraph}</p>)}</>;
}
type Props={guide:Row,shelf:Shelf,reader:ReaderState,prefs:Preferences,change:(next:ReaderState)=>void,
  switchShelf?:(next:Shelf)=>void,selectSociety?:(title:string)=>void};
export function Reader({guide,shelf,reader:r,prefs,change,switchShelf,selectSociety}:Props){
  const {history,tales}=readable(guide,prefs);
  const stories=shelf==='stories';
  const tale=stories?(tales.find(t=>t.id===r.story)??tales[0]):undefined;
  const next=tale&&tales[tales.indexOf(tale)+1];
  const era=tale&&history.find(h=>h.events.some(([,name])=>name===tale.related));
  const society=tale&&societies.find(g=>g.title===tale.related&&!g.exclude?.some(tag=>prefs.exclude.includes(tag)));
  const book=useRef<HTMLElement>(null);
  const index=useRef<HTMLElement>(null);
  const [chapter,setChapter]=useState(r.page);
  // Scroll within the book. Reading must never move the sheet behind it.
  useLayoutEffect(()=>{
    const pane=book.current;
    if(!pane)return;
    if(stories)pane.scrollTop=0;
    else {
      setChapter(r.page);
      pane.querySelector('#chapter-'+r.page)?.scrollIntoView({block:'start',container:'nearest'} as ScrollIntoViewOptions);
    }
  },[shelf,tale?.id]);
  useLayoutEffect(()=>{
    index.current?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',container:'nearest'} as ScrollIntoViewOptions);
  },[shelf,tale?.id,chapter]);
  function trackChapter(){
    const pane=book.current;
    if(stories||!pane)return;
    const top=pane.getBoundingClientRect().top+50;
    const active=history.filter(h=>(pane.querySelector('#chapter-'+h.index)?.getBoundingClientRect().top??Infinity)<=top).at(-1);
    setChapter(active?.index??0);
  }
  // Edition 3 bookmarks and two stories still use the former city lens.
  const focus=r.focus==='selwick'?'namarra':r.focus;
  const [title,origin,scale]=lenses[focus]??lenses.world;
  function jump(id:string){
    const heading=book.current?.querySelector<HTMLElement>('#'+id);
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start',container:'nearest'} as ScrollIntoViewOptions);
  }
  function show(t:Row,read=r.read){
    change({...r,story:t.id,focus:t.focus,read});
    requestAnimationFrame(()=>jump('story-title'));
  }
  return <section className="world-intro edition-three library" aria-label={stories?'Stories':'World history'}>
    <nav ref={index} className="book-index" aria-label={stories?'Story list':'Chapters'}>
      <span className="eyebrow">{stories?'Stories people tell':'Timeline'}</span>
      {stories?tales.map(t=><button key={t.id} type="button" aria-current={t===tale?'true':undefined} onClick={()=>show(t)}>
        <span>{String(t.id).padStart(2,'0')}</span>{t.title}{r.read.includes(t.id)&&<span aria-label="Read">✓</span>}
      </button>):history.map(h=><button key={h.index} type="button" aria-current={chapter===h.index?"location":undefined} onClick={()=>{
        change({...r,page:h.index,focus:h.focus});
        jump('chapter-'+h.index);
      }}><span>{String(h.index+1).padStart(2,'0')}</span><div>{h.title}<small>{h.span}</small></div></button>)}
      <button type="button" className="map-link" onClick={()=>{
        change({...r,map:true});
        requestAnimationFrame(()=>jump('book-map'));
      }}>View world map</button>
    </nav>
    <article className="reader-book" onScroll={trackChapter} ref={book} tabIndex={0}>
      {stories?tale&&<>
        <h3 tabIndex={-1} id="story-title">{tale.title}</h3>
        <em>{tale.setting}</em>
        <Paragraphs body={tale.text}/>
        <aside className="story-history" aria-labelledby="story-history-title">
          <h4 id="story-history-title">A little history</h4>
          <Paragraphs body={tale.note}/>
          {switchShelf&&era&&<button type="button" onClick={()=>{
            const event=era.events.findIndex(([,name])=>name===tale.related);
            change({...r,page:era.index,focus:era.focus});
            switchShelf('history');
            requestAnimationFrame(()=>jump('event-'+era.index+'-'+event));
          }}>Timeline · {tale.related} →</button>}
          {selectSociety&&society&&<button type="button" onClick={()=>selectSociety(society.title)}>Races &amp; politics · {society.title} →</button>}
        </aside>
        <div className="world-pages">
          <button type="button" aria-pressed={r.read.includes(tale.id)} onClick={()=>change({...r,read:r.read.includes(tale.id)?r.read.filter(id=>id!==tale.id):add(r.read,tale.id)})}>
            {r.read.includes(tale.id)?'Read ✓':'Mark as read'}</button>
          {next&&<button type="button" onClick={()=>show(next,add(r.read,tale.id))}>Next story →</button>}
        </div>
      </>:history.map(h=><section key={h.index} className="era">
        <div className="era-span">{h.span}</div>
        <h3 tabIndex={-1} id={'chapter-'+h.index}>{h.title}</h3>
        <Paragraphs body={h.introduction}/>
        {h.index===0&&<p className="reader-preface">Historians call the day the worlds joined Year 0. The present is roughly Year 1200. Dates are approximate because countries kept different calendars. The chapters overlap where events unfolded at the same time in different regions.</p>}
        <ol className="chronicle">
          {h.events.map(([date,label,body],i)=><li key={label} id={'event-'+h.index+'-'+i} tabIndex={-1}>
            <div className="event-date">{date}</div><h4>{label}</h4><Paragraphs body={body}/>
          </li>)}
        </ol>
      </section>)}
      {r.map&&<figure>
        <h3 id="book-map" tabIndex={-1}>World map</h3>
        <div className="world-pages">
          {Object.entries(lenses).map(([id,[name]])=><button type="button" key={id} aria-pressed={focus===id} onClick={()=>change({...r,focus:id})}>{name.split(' · ')[0]}</button>)}
          <button type="button" onClick={()=>change({...r,map:false})}>Hide map</button>
        </div>
        <div className="world-plate"><img style={{transform:'scale('+scale+')',transformOrigin:origin}} src="./world.png" alt={title}/></div>
        <figcaption>{title}</figcaption>
      </figure>}
    </article>
  </section>;
}
function Peoples({prefs,visit,chosen,choose}:{prefs:Preferences,visit?:(chapter:number)=>void,chosen:string,choose:(s:string)=>void}){
  const allowed=(tags?:string[])=>!tags?.some(tag=>prefs.exclude.includes(tag));
  const groups=societies.filter(group=>allowed(group.exclude));
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{
    heading.current?.closest('.library')?.querySelector('.book-index [aria-current]')?.scrollIntoView({block:'nearest',container:'nearest'} as ScrollIntoViewOptions);
  },[]);
  const [query,search]=useState('');
  const normalize=(s:string)=>s.toLowerCase().replace(/\bdwarves\b/g,'dwarf').replace(/\belves\b/g,'elf')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const terms=normalize(query).split(' ');
  const matches=groups.filter(group=>{
    const words=normalize([group.title,group.peoples,group.introduction,...group.text.filter(([,,tags])=>allowed(tags))
      .flatMap(([title,body])=>[title,body])].join(' ')).split(' ');
    return terms.every(term=>words.some(word=>word.startsWith(term)));
  });
  const selected=matches.find(g=>g.title===chosen)??matches[0];
  return <section className="world-intro edition-three library" aria-label="Races and politics">
    <nav className="book-index" aria-label="Peoples and states">
      <label className="people-search">Find a people or place
        <input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Name or region"/>
      </label>
      {matches.map(g=><button key={g.title} type="button" aria-current={g===selected?'true':undefined}
        onClick={()=>{choose(g.title);requestAnimationFrame(()=>heading.current?.focus())}}>
        <div>{g.title}<small>{g.peoples}</small></div>
      </button>)}
    </nav>
    {selected?<article className="reader-book society" key={selected.title} tabIndex={0}>
      <div className="era-span">{selected.peoples}</div>
      <h3 tabIndex={-1} ref={heading}>{selected.title}</h3>
      <Paragraphs body={selected.introduction}/>
      {selected.text.filter(([,,tags])=>allowed(tags)).map(([title,body])=>
        <section key={title}><h4>{title}</h4><Paragraphs body={body}/></section>)}
      {visit&&<div className="world-pages"><button type="button" onClick={()=>visit(selected.chapter)}>
        Timeline · {eras[selected.chapter].title} →</button></div>}
    </article>:<article className="reader-book"><p role="status">No matching people or places.</p>
      <button type="button" onClick={()=>search('')}>Clear search</button></article>}
  </section>;
}
export function SavedReader({guide,shelf='history',prefs,save,switchShelf}:{guide:Row,shelf?:Shelf,prefs?:Row,save?:(p:Row)=>void,switchShelf?:(next:Shelf)=>void}){
  const [r,set]=useState<ReaderState>(prefs?.reader??initialReader());
  const [chosen,choose]=useState(societies[0].title);
  const play=prefs?.play??defaultPreferences();
  const change=(reader:ReaderState)=>{set(reader);save?.({reader})};
  if(shelf==='peoples')return <Peoples prefs={play} chosen={chosen} choose={choose} visit={switchShelf?page=>{
    change({...r,page,focus:eras[page].focus});
    switchShelf('history');
  }:undefined}/>;
  return <Reader guide={guide} shelf={shelf} reader={r} prefs={play} change={change} switchShelf={switchShelf}
    selectSociety={switchShelf?title=>{choose(title);switchShelf('peoples')}:undefined}/>;
}
