import React,{useLayoutEffect,useState,useRef} from 'react';
import {defaultPreferences,eligible,interests,uses,type Preferences,type ReaderState} from '../opening-choice-v3.mjs';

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
  selwick:['Selwick · mainland Charter Coast','47% 62%','3']
};
// Honor earlier campaigns' saved preferences without applying exclusions to new readers.
const hidden:Record<string,number[]>={'War':[2,3,4,9,10],'Harm to loved ones':[2,3,4,8],'Slavery':[14],'Caves':[8,13,14]};
export function readable(guide:Row,p:Preferences){
  const omitted=new Set(p.exclude.flatMap(s=>hidden[s]||[]));
  const war=p.exclude.includes('War'),caves=p.exclude.includes('Caves');
  // The original reader is part of each edition's recovery fingerprint. Adapt
  // its public text here without changing any saved opening or story.
  const [arrival,winter,gods,priests,daily,lands]=guide.history as Row[];
  const paragraphs=(page:Row):string[]=>page.text.split('\n\n');
  const regions=paragraphs(lands).filter((_,i)=>i===3?!caves:eligible(['arden','orath','namarra'][i],p));
  const history=[
    {title:'The Convergence',text:[
      'About 1,200 years ago, a farmer could pick apples on a hill one day and find a castle there the next. The family in the castle could show the farmer the graves of ten generations of their ancestors on that same hill.',
      'People came to call that day the Convergence. Pieces of several worlds had joined together, bringing whole towns, forests and mountain ranges with them. The people who lived there arrived with their gods.',
      war?paragraphs(arrival)[2].replace(' Some brought wars they had been fighting for years.',''):paragraphs(arrival)[2]
    ]},
    {title:'The first winter',text:[
      ...paragraphs(winter).slice(0,3).map(s=>war?s.replace('As winter came, people fought over food and land. In other places, strangers','As winter came, strangers'):s),
      'Traders carried a shared language called Common along the new roads. Today, people speak it in ports and markets across all three continents.'
    ]},
    {title:'The age of the gods',text:war?[
      'The first inhabitants of this world had never seen a god walk into town. After the Convergence, a god might rule a kingdom or visit a family at home. In time, people learned that even a god could die.'
    ]:[
      'Before the Convergence, the people of this world had never seen a god in the flesh. Now they saw gods sit on thrones and lead armies.',
      ...paragraphs(gods).slice(1)
    ]},
    {title:'The founding of Lastlight',text:war?[
      'When a god dies, the priests who depended on that god lose their magic. On the island of Lastlight, people still look after strangers who need a place to stay.'
    ]:[
      'A god’s death could change the lives of people far from the battlefield. Priests who drew their power from that god lost their ability to heal the sick.',
      ...paragraphs(priests).slice(1)
    ]},
    {title:'Life after the Convergence',text:[
      'In the centuries since the worlds joined, people have learned to live alongside neighbors whose lives span very different lengths of time. An elf might remember three generations of the human family next door. A dwarf raised in a port might know more about sailing than mining.',
      ...paragraphs(daily).slice(0,2)
    ]},
    {title:'The three continents today',text:regions.map(s=>{
      if(p.exclude.includes('Slavery'))s=s.split(' In the southeast,')[0];
      if(war)s=s.replace(' They had fought for the right to trade freely.','');
      return s.replace('The city of Selwick stands on its northern shore. It belongs to the Charter Coast, a country',
        'Selwick is a port on the northern coast of mainland Namarra. It belongs to the Charter Coast, a human country');
    })},
    {title:'Life on the road',text:[
      'The same roads that brought small settlements together still take people far from home. A town depends on its healers, guards and farmers. Few can leave their posts for days at a time.',
      ...(eligible('arden',p)?['When soldiers drive off a village’s flock, the guards have families to protect. A hunter who knows the hills can follow the tracks while the guards stay behind. A farmer whose sheep are missing has good reason to go along.']:[]),
      'For many travelers, a single job like this was the start of a life of adventure.'
    ]}
  ].map((chapter,i)=>({...chapter,focus:guide.history[i].focus,index:i})).filter(chapter=>chapter.text.length);
  return {history,tales:guide.tales.filter((t:Row)=>!omitted.has(t.id)) as Row[]};
}

export type Shelf='history'|'stories';
type Props={guide:Row,shelf:Shelf,reader:ReaderState,prefs:Preferences,change:(next:ReaderState)=>void};
export function Reader({guide,shelf,reader:r,prefs,change}:Props){
  const {history,tales}=readable(guide,prefs);
  const stories=shelf==='stories';
  const tale=stories?(tales.find(t=>t.id===r.story)??tales[0]):undefined;
  const next=tale&&tales[tales.indexOf(tale)+1];
  const book=useRef<HTMLElement>(null);
  const index=useRef<HTMLElement>(null);
  const [chapter,setChapter]=useState(r.page);
  // Scroll within the book. Reading must never move the sheet behind it.
  useLayoutEffect(()=>{
    const pane=book.current;
    if(!pane)return;
    if(stories)pane.scrollTop=0;
    else pane.querySelector('#chapter-'+r.page)?.scrollIntoView({block:'start',container:'nearest'} as ScrollIntoViewOptions);
    index.current?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',container:'nearest'} as ScrollIntoViewOptions);
  },[shelf,tale?.id]);
  function trackChapter(){
    const pane=book.current;
    if(stories||!pane)return;
    const top=pane.getBoundingClientRect().top+50;
    const active=history.filter(h=>(pane.querySelector('#chapter-'+h.index)?.getBoundingClientRect().top??Infinity)<=top).at(-1);
    setChapter(active?.index??0);
  }
  const [title,origin,scale]=lenses[r.focus]??lenses.world;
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
      <span className="eyebrow">{stories?'Stories people tell':'Contents'}</span>
      {stories?tales.map(t=><button key={t.id} type="button" aria-current={t===tale?'true':undefined} onClick={()=>show(t)}>
        <span>{String(t.id).padStart(2,'0')}</span>{t.title}{r.read.includes(t.id)&&<span aria-label="Read">✓</span>}
      </button>):history.map(h=><button key={h.index} type="button" aria-current={chapter===h.index?"location":undefined} onClick={()=>{
        change({...r,page:h.index,focus:h.focus});
        jump('chapter-'+h.index);
      }}><span>{String(h.index+1).padStart(2,'0')}</span>{h.title}</button>)}
      <button type="button" className="map-link" onClick={()=>{
        change({...r,map:true});
        requestAnimationFrame(()=>jump('book-map'));
      }}>View world map</button>
    </nav>
    <article className="reader-book" onScroll={trackChapter} ref={book} tabIndex={0}>
      {stories?tale&&<>
        <h3 tabIndex={-1} id="story-title">{tale.title}</h3>
        <em>{tale.setting}</em>
        {tale.text.split('\n\n').map((paragraph:string,i:number)=><p key={i}>{paragraph}</p>)}
        <details key={tale.id}><summary>A little history</summary><p>{tale.note}</p></details>
        <div className="world-pages">
          <button type="button" aria-pressed={r.read.includes(tale.id)} onClick={()=>change({...r,read:r.read.includes(tale.id)?r.read.filter(id=>id!==tale.id):add(r.read,tale.id)})}>
            {r.read.includes(tale.id)?'Read ✓':'Mark as read'}</button>
          {next&&<button type="button" onClick={()=>show(next,add(r.read,tale.id))}>Next story →</button>}
        </div>
      </>:history.map(h=><section key={h.index}>
        <h3 tabIndex={-1} id={'chapter-'+h.index}>{h.title}</h3>
        {h.text.map((paragraph,i)=><p key={i}>{paragraph}</p>)}
      </section>)}
      {r.map&&<figure>
        <h3 id="book-map" tabIndex={-1}>World map</h3>
        <div className="world-pages">
          {Object.entries(lenses).map(([id,[name]])=><button type="button" key={id} aria-pressed={r.focus===id} onClick={()=>change({...r,focus:id})}>{name.split(' · ')[0]}</button>)}
          <button type="button" onClick={()=>change({...r,map:false})}>Hide map</button>
        </div>
        <div className="world-plate"><img style={{transform:'scale('+scale+')',transformOrigin:origin}} src="./world.png" alt={title}/></div>
        <figcaption>{title}</figcaption>
      </figure>}
    </article>
  </section>;
}
export function SavedReader({guide,shelf='history',prefs,save}:{guide:Row,shelf?:Shelf,prefs?:Row,save?:(p:Row)=>void}){
  const [r,set]=useState<ReaderState>(prefs?.reader??initialReader());
  return <Reader guide={guide} shelf={shelf} reader={r} prefs={prefs?.play??defaultPreferences()} change={reader=>{set(reader);save?.({reader})}}/>;
}
