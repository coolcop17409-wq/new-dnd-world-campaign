import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {publicIntroduction} from '../src/first-adventures.mjs';
import {motives,openingScene,suggestStart} from '../src/opening-choice.mjs';

// Share one React dispatcher with the server renderer even when the compiled
// TSX lives in a data URL. Nothing is written to the player's application.
const compiled=await build({
  entryPoints:[fileURLToPath(new URL('../src/renderer/WorldIntroduction.tsx',import.meta.url))],
  bundle:true,platform:'node',format:'esm',jsx:'automatic',write:false,
  plugins:[{name:'resolve-react',setup(b){
    b.onResolve({filter:/^react(\/|$)/},({path})=>({path:import.meta.resolve(path),external:true}));
  }}]
});
const {WorldIntroduction,AdventureChoice,routeFor,OpeningReview}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const guide=publicIntroduction(2);
function render(props){
  return renderToStaticMarkup(React.createElement(WorldIntroduction,{guide,...props}));
}
test('the opening shows the chosen scene, real map, all histories and exactly one active region',()=>{
  for(const p of guide.starts){
    const html=render({selected:p.id,onSelect(){}});
    assert.ok(html.includes('src="./world.png"'));
    assert.equal(html.match(/data-origin=/g)?.length,3);
    assert.ok(html.includes('data-origin="'+p.id+'" aria-pressed="true"'));
    assert.ok(html.includes('Read the opening scene'));
    for(const h of guide.history)assert.ok(html.includes(h.label));
    for(const other of guide.starts)assert.equal(html.includes(other.decision),other===p);
    assert.ok(!/Sil Orrel|Daman|Harven|Corven Pike|Fadil|Oris wants|intro-coach|The Stone Harvest/.test(html));
    const readOnly=render({selected:p.id,onQuestion(){}});
    assert.ok(readOnly.includes(p.question));
    assert.ok(!/data-origin|Read the opening scene/.test(readOnly));
  }
});

test('the map wins over a motive, home and relevant background, including a voluntary North Quay choice',()=>{
  const starts=guide.starts;
  assert.equal(suggestStart(starts).matched,false);
  for(const [id,bg] of [['arden','soldier-phb'],['orath','courtier-scag'],['namarra','sage-phb']]){
    assert.equal(suggestStart(starts,{},bg).id,id);
    for(const home of starts){
      assert.equal(suggestStart(starts,{home:home.id},bg).id,home.id);
      for(const m of motives){
        const plan={draft:{answers:{home:home.id,motive:m.id}},change(){}};
        assert.equal(routeFor(guide,plan,bg).selected,m.region);
        plan.draft.pick=id;
        assert.equal(routeFor(guide,plan,bg).selected,id);
        plan.draft.pick='';
        assert.equal(routeFor(guide,plan,bg).start,undefined);
      }
    }
  }
});

test('each of nine previews shows only the selected entry detail in creation and final review',()=>{
  for(const start of guide.starts)for(const m of motives){
    const plan={draft:{pick:start.id,answers:{home:'arden',motive:m.id}},change(){}};
    const html=renderToStaticMarkup(React.createElement(AdventureChoice,{guide,plan}));
    const review=renderToStaticMarkup(React.createElement(OpeningReview,{start,plan}));
    assert.match(html,/Where do you call home/);
    for(const copy of [html,review]){
      assert.ok(copy.includes(start.decision));
      for(const option of motives)assert.equal(copy.includes(start.leads[option.id]),option.id===m.id);
    }
    assert.equal(openingScene(start),start.scene);
  }
});

import {defaultPreferences,propose,candidates} from '../src/opening-choice-v3.mjs';
const current=publicIntroduction();
function page(page,story=0,exclude=defaultPreferences().exclude){
  const reader={page,story,read:[],asked:[],map:false,focus:'world'};
  return render({guide:current,shelf:story?'stories':'history',prefs:{reader,play:{...defaultPreferences(),exclude}}});
}
test('reader can visit all seven pages, fourteen distinct stories and separate notes without a map',()=>{
  assert.deepEqual(current.tales.map(t=>t.id),Array.from({length:14},(_,i)=>i+1));
  assert.equal(current.history.length,7);
  assert.equal(current.questions.length,8);
  const history=page(0);
  assert.equal(history.match(/id="chapter-/g)?.length,7);
  assert.match(history,/The Convergence[\s\S]*Roads and harbors[\s\S]*Lastlight[\s\S]*Selwick/);
  for(const term of ['Year 0','Meeting Seas','Talveren','Commonwealth','Year 1040','Selwick','Dunwall'])
    assert.ok(history.includes(term),term);
  assert.doesNotMatch(history,/pick apples|life of adventure|A single job/i);
  assert.doesNotMatch(history,/For Codex|\.\/world.png|off the page|Never include|Choose a beginning|\?|offline answers/);
  const plan={draft:{answers:{},preferences:defaultPreferences()},change(){}};
  const creation=renderToStaticMarkup(React.createElement(AdventureChoice,{guide:current,plan}));
  assert.equal(creation.match(/data-origin=/g)?.length,3);
  assert.doesNotMatch(creation,/World history|Stories people tell|Classic opening|North Quay|Glass Below the Water/);
  for(const t of current.tales){
    const html=page(2,t.id);
    assert.ok(html.includes(t.title)&&html.includes(t.setting));
    const article=html.slice(html.indexOf('id="story-title"'));
    assert.match(article,/<p>[^<]+<\/p><aside class="story-history" aria-labelledby="story-history-title"><h4 id="story-history-title">A little history<\/h4><p>[^<]{120,}<\/p>/);
    assert.doesNotMatch(article,/<details|<summary/);
    assert.ok(!article.includes('<p>'+t.note+'</p>'),t.title+' should use its reading edition');
    assert.ok(html.includes('Mark as read'));
    assert.doesNotMatch(html,/Find a question|offline answers|Choose a beginning/);
    assert.doesNotMatch(t.text,/For Codex|\*\*|^>/m);
  }
  assert.deepEqual(defaultPreferences().exclude,[]);
  assert.match(page(5,14),/Her own name/);
  // Old preferences are still respected when a saved reader is reopened.
  assert.doesNotMatch(page(5,14,['Slavery']),/Her own name|grandmother’s name|escape slavery|Vhalzareth/);
  const filtered=page(5,4,['War','Slavery']);
  assert.doesNotMatch(filtered,/Wanted Alive|Winter Herd|Two families, one kitchen|wooden horse|Veyran army/i);
  for(const t of current.tales.filter(t=>[2,3,4,9,10,14].includes(t.id)))assert.ok(!filtered.includes(t.title),t.title);
  assert.doesNotMatch(page(5,13,['Caves']),/The Road Below|tailor’s lamp|Undercommon|Vhalzareth/);
});
test('chronicle keeps dated chapters and maps old city bookmarks to Namarra',()=>{
  const reader={page:4,story:6,read:[6],asked:[],map:true,focus:'selwick'};
  const html=render({guide:current,shelf:'history',prefs:{reader,play:defaultPreferences()}});
  const map=html.slice(html.indexOf('<figure'));
  assert.ok(map.includes('Mainland Namarra'));
  assert.doesNotMatch(map,/selwick/i);
  assert.equal(reader.focus,'selwick');
  assert.equal(html.match(/class="chronicle"/g)?.length,7);
  assert.equal(html.match(/class="event-date"/g)?.length,35);
  assert.match(html,/1,200 years ago[\s\S]*Arden lies to the northwest[\s\S]*Year 0[\s\S]*Year 1200[\s\S]*Before Year 0/);
  assert.match(html,/How Ossent split in two[\s\S]*daughter[\s\S]*will[\s\S]*Crownsunder/);
  assert.equal(html.match(/id="chapter-\d">[^<]+<\/h3><p>/g)?.length,7);
  assert.match(html,/Before Year 0[\s\S]*Harbor Compacts[\s\S]*Year 250[\s\S]*Lastlight[\s\S]*Weeks ago/);
  assert.doesNotMatch(page(1,0,['War']),/Boundary Wars|bridge at Dunwall|The War of the Three Landings/);
  const peoples=render({guide:current,shelf:'peoples',prefs:{reader,play:defaultPreferences()}});
  for(const word of ['Open Table Accord','The elven courts','Vathrune Compact','The Underdark','After Maglubiyet','The mountain kingdoms'])assert.ok(peoples.includes(word),word);
  assert.match(peoples,/Humans lived in this world[\s\S]*Ossent · a hereditary monarchy[\s\S]*elect a First Speaker for seven years/);
  assert.doesNotMatch(peoples,/dragonmark|spelljammer|custom lineage|Severing|shifters?|character options/i);
});
test('read once proxies check the ending clues in both editions without consulting history notes',()=>{
  const checks=[
    ['six houses','pine cone','Where did your street come from'],
    ['Bane was a god','his own father','Together they killed Bane'],
    ['light around his hands went out','I’ll need your hands','asking for breakfast'],
    ['wooden horse','given him the farm','soldiers are still there','under the kitchen window'],
    ['no bridge','two thick logs','borrow our oven'],
    ['three copper coins','one coin','granddaughter'],
    ['seven mountain towns','chose one of us','third crown'],
    ['chair by the door','missing miner through','made it to the next one'],
    ['Who does this country belong to','Primordial','still includes me'],
    ['crown','faded to gray','perfect blue crown','pocket'],
    ['silk','pulled the man','Free breakfast','bakery'],
    ['young daughter','thirty years','talk with her','like to make'],
    ['I can see in the dark','So can I','bright pink','borrow the lamp'],
    ['called me when I was a slave','I’d like to try that','say my name again']
  ];
  for(const [i,terms] of checks.entries()){
    const t=current.tales[i];
    const html=page(0,t.id);
    for(const text of [t.text,html.slice(html.indexOf('id="story-title"'),html.indexOf('<aside'))]){
      let cursor=-1;
      for(const term of terms){
        const at=text.indexOf(term,cursor+1);
        assert.ok(at>cursor,t.title+' is missing '+term);
        cursor=at;
      }
    }
  }
});
test('first decisions explain position, danger and an available move, without explaining the secret',()=>{
  const terms={arden:['upper gate','the shepherd','two riders','waits','wooden walkway','smaller gate'],
    orath:['Market Stone','officer','alive','sergeant','gets me alone'],namarra:['Teamsters’ Yard','road fall in','Four','eleven times','I don’t know','Undercommon']};
  for(const s of current.starts){
    const text=propose(s);
    for(const term of terms[s.id])assert.ok(text.includes(term),term);
    assert.ok(!/Kest|the guide opened|Tallowdeep|Vadi|worg|eleven workers/i.test(text));
    assert.ok(!propose(s,'',['Elvish']).includes('“'));
    assert.equal(s.decision,'What do you do?');
  }
  const facts=[{field:'work',use:'Ask me first',meaning:'I am a baker.'}];
  assert.equal(candidates(facts,defaultPreferences())[0].id,'baker');
  assert.equal(candidates(facts,{...defaultPreferences(),exclude:['Caves']}).length,0);
});
