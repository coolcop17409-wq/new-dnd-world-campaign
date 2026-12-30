import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withDecisionNotes} from '../src/adventure-excerpts.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';
import {adventureCatalogue} from '../src/scene-index.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {adventureGuide,chapterGuide} from '../src/adventure-fieldbook.mjs';
import {localSceneNote} from '../src/adventure-local-scenes.mjs';
import {questDirection} from '../src/adventure-pacing.mjs';

const empty=()=>({world:{actors:[]},character:{id:'pc',name:'Test'},scene:{id:'here'},
  known:{quests:[]},clock:{day:1,minute:480},combat:null});
const imported=quests=>({...empty(),known:{quests},sourceImport:{mode:'test'},campaignDomains:{continuity:{}}});

async function openSnapshot(t){
  const cacheDir=mkdtempSync(join(tmpdir(),'adventure-review-'));
  t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
  return new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline')}).open({offline:true});
}

test('all reviewed templates resolve only for the right edition, never as evidence or public state',async t=>{
  const snapshot=await openSnapshot(t), cat=await adventureCatalogue(snapshot);
  let authored=0, patterns=0;
  for(const row of cat.templates){
    const localScene={atCurrentPlace:true,candidates:[{id:row.id,owner:row.source.path,
      scope:row.scope,rootAndDirectBlobsVerified:true}]};
    const state=empty(),before=structuredClone(state);
    const brief=await adventureContext({state,snapshot,localScene});
    const candidate=brief.preparation[0],draft=candidate.privateDraft;
    if(row.source.path==='content/adventure-patterns.md'){
      patterns++;
      assert.equal(draft,undefined);
      continue;
    }
    authored++;
    assert.ok(brief.privateToDM);
    assert.match(brief.draftRule,/private/i);
    assert.deepEqual(draft,adventureGuide(row),row.id);
    assert.equal(candidate.status,'candidate only');
    for(const key of ['opening','choice','consequence']){
      assert.ok(draft[key]?.length>30,row.id+' '+key);
      assert.doesNotMatch(draft[key],/\b(?:FIXED|WIP|QDF|G[123]|DC\d|NPC|undefined)\b|\dgp|\*\*/);
    }
    assert.equal(adventureGuide({...row,source:{...row.source,blob:'new-edition'}}),undefined);
    assert.equal(adventureGuide({...row,source:{...row.source,path:'a-different-file'}}),undefined);
    assert.ok(!JSON.stringify(brief.sourceReferences).includes(draft.choice));
    assert.deepEqual(state,before);
    const quiet=await adventureContext({state:{...state,scene:{quiet:true}},snapshot,localScene});
    const other=await adventureContext({state:imported([]),snapshot,localScene});
    for(const out of [quiet,other])assert.ok(!JSON.stringify(out||{}).includes('privateDraft'));
  }
  // Shared projection deliberately excludes the three personal arcs.
  assert.ok(!cat.templates.some(r=>r.id.startsWith('companion-')));
  assert.deepEqual([authored,patterns],[117,6]);
  for(const [id,file] of [['companion-mara-convergence-v1','mara-convergence'],
    ['companion-fenar-refuge-v1','fenar-refuge'],['companion-cirren-witnesses-v1','cirren-witnesses']]){
    const path='content/adventure-templates/companion-v1/'+file+'.md';
    assert.ok(!cat.entries.has(path));
    const blob=snapshot.index.entries.find(e=>e.path===path).gitBlob;
    assert.ok(adventureGuide({id,source:{path,blob}})?.choice);
  }
  const byId=id=>adventureGuide(cat.templates.find(r=>r.id===id));
  assert.match(byId('regional-or-dw-l-a-v1').funding,/60.*120/);
  const guides=cat.templates.map(byTemplate=>adventureGuide(byTemplate)).filter(Boolean);
  const titles=guides.flatMap(g=>g.workingTitle?[g.workingTitle]:[]);
  assert.equal(new Set(titles).size,24);
  assert.equal(guides.filter(g=>g.ordinaryRoute).length,17);
  assert.equal(guides.filter(g=>g.funding?.startsWith('Withhold')).length,24);
  assert.equal(guides.filter(g=>g.funding?.includes('obsolete')).length,6);
  assert.match(byId('regional-or-dw-c-a-v1').funding,/Withhold/);
});

test('a chapter read is bounded by the heading, the file and its revision',async t=>{
  const snapshot=await openSnapshot(t),cat=await adventureCatalogue(snapshot);
  const notes=new Set(),long=new Set();
  for(const [path,e] of cat.entries){
    if(!path.startsWith('content/adventure-templates/city-v1/')||!path.endsWith('.md'))continue;
    const doc=await snapshot.document(e,true);
    const lines=doc.text.split('\n');
    for(const [i,line] of lines.entries()){
      if(!/^#|^\*\*.*\(SA-I\d+\)/.test(line))continue;
      const heading=line.startsWith('**')?line.split('**')[1]:line;
      const cue=localSceneNote(path,e.gitBlob,heading),chapter=chapterGuide(path,e.gitBlob,heading);
      if(!cue&&!chapter)continue;
      assert.ok(!(cue&&chapter));
      const read={source:{path,startLine:i+1},text:line};
      const result=await withDecisionNotes(snapshot,read);
      assert.equal(result.text,line);
      assert.equal(read.privateDraft,undefined);
      if(cue){
        assert.equal(result.privateDraft.cue,cue,heading);
        assert.equal(localSceneNote(path,'unreviewed',heading),undefined);
        notes.add(cue);
      }else{
        assert.deepEqual(result.privateDraft,chapter,heading);
        assert.equal(chapterGuide(path,'unreviewed',heading),undefined);
        long.add(chapter.opening);
      }
    }
  }
  // Older offline books omit certain later chapters. They must never be filled
  // with events, text or decisions from the current edition.
  t.diagnostic('Offline short notes '+notes.size+', chapter guides '+long.size);
  assert.equal(notes.size,362);
  assert.equal(long.size,46);
  const path='content/adventure-templates/city-v1/packets/allhaven/city-packets.md';
  const entry=cat.entries.get(path);
  const first=(await snapshot.document(entry,true)).text.split('\n').find(l=>l.startsWith('### S01'));
  const fake={index:{entries:[entry]},document:async()=>({text:first+'\nA detail\n### Another adventure\nDifferent detail'})};
  const read=i=>withDecisionNotes(fake,{source:{path,startLine:i}});
  assert.ok((await read(2)).privateDraft);
  assert.equal((await read(4)).privateDraft,undefined);
});

test('full reads retain scoped alternatives, reserve exclusions and stronghold boundaries',async t=>{
  const snapshot=await openSnapshot(t),cat=await adventureCatalogue(snapshot);
  const visited=new Set();
  let operations=0, branches=0, reserves=0, tracks=0;
  for(const row of cat.templates){
    const path=row.source.path;
    if(visited.has(path)||(!row.track_id&&row.scope!=='regional'))continue;
    visited.add(path);
    const doc=await snapshot.document(cat.entries.get(path),true);
    const lines=doc.text.split('\n');
    const read=i=>withDecisionNotes(snapshot,{source:{path,startLine:i+1}});
    if(row.track_id){
      const p=await read(0);
      assert.equal(p.privateDraft.opening,adventureGuide(row).opening);
      assert.ok(p.privateDraft.laterSituation.length>250);
      tracks++;
    }else if(/\/(kestrel|wychstone)\.md$/.test(path)){
      assert.deepEqual((await read(0)).privateDraft,adventureGuide(row));
      operations++;
    }else{
      assert.equal((await read(0)).privateDraft,undefined);
      for(let [i,line] of lines.entries()){
        const key=/^## (OR-[A-Z-]+) — /.exec(line)?.[1];
        if(!key)continue;
        const match=cat.templates.find(t=>t.id==='regional-'+key.toLowerCase()+'-v1'&&t.source.path===path);
        const {privateDraft}=await read(i);
        if(match){
          assert.deepEqual(privateDraft,adventureGuide(match),key);
          assert.ok(privateDraft?.opening);
          operations++;
        }else if(['OR-IL-I-B','OR-AH-L-A'].includes(key)){
          assert.deepEqual(Object.keys(privateDraft),['optionalOnly']);
          branches++;
        }else{
          assert.equal(privateDraft,undefined,key);
          if(lines.slice(i,i+5).join(' ').includes('reserve_only'))reserves++;
        }
      }
    }
  }
  assert.deepEqual({operations,branches,reserves,tracks},{operations:71,branches:2,reserves:8,tracks:12});
});

test('resolutions and refusals take priority over new story suggestions',()=>{
  assert.match(questDirection({title:'Family visit',status:'declined'}),/refusal/);
  assert.match(questDirection({title:'Family visit',status:'completed'}),/ending/);
  assert.match(questDirection({title:'Family visit',status:'failed'}),/losses/);
  assert.match(questDirection({title:'Family visit',status:'accepted',lastEvidence:{}}),/latest/);
});
