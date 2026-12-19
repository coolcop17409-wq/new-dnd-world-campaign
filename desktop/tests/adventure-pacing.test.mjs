import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {importedFollowups} from '../src/source-continuity.mjs';
import {decisionSections,selectPreview,withDecisionNotes} from '../src/adventure-excerpts.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';
import {adventureCatalogue} from '../src/scene-index.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {DM_DIRECTION} from '../src/dm-contract.mjs';
import {PLAY_PACING,openingPace,questDirection} from '../src/adventure-pacing.mjs';

const empty=()=>({world:{actors:[]},character:{id:'pc',name:'Test'},scene:{id:'here'},
  known:{quests:[]},clock:{day:1,minute:480},combat:null});
const imported=quests=>({...empty(),known:{quests},sourceImport:{mode:'test'},campaignDomains:{continuity:{}}});

test('full imported evidence, distinct terms, up-to-date holds and precise record paging',()=>{
  const q={id:'port',title:'Harbor work',status:'recorded',description:'Prior observations. '.repeat(22)+'No second fee.',terms:'Consent required.'};
  const state=imported([q]);
  const row=()=>importedFollowups(state,q.title).local[0];
  assert.equal(row().record,q.description);
  assert.equal(row().terms,q.terms);
  q.description='Long. '.repeat(400);
  assert.equal(row().record,undefined);
  assert.deepEqual(row().read,{tool:'campaign_record_read',collection:'quest',id:'port',start:0});
  q.description='Old terms';q.lastEvidence={requestId:'changed'};
  assert.equal(row().record,undefined);
  assert.ok(row().readCurrent);
});

test('specific requests outrank incidental mentions, with separate offers and accepted travel',()=>{
  const qs=Array.from({length:5},(_,i)=>({id:'q'+i,title:'Visiting town '+i,status:'recorded'}));
  const q={id:'visit',title:'Family visit',status:'accepted',description:'An earlier invitation. Travel deferred.'};
  const state=imported([...qs,q]);
  const item=importedFollowups(state,'In town I remember the family visit').local[0];
  assert.equal(item.id,q.id);assert.match(item.pacing,/family habit/);assert.equal(item.status,'accepted');
  assert.match(questDirection({title:'Defense of the city',description:'Introductions earned.'}),/benefit/);
  assert.match(questDirection({...q,status:'declined'}),/refusal/);
});

test('every bundled adventure gets a scoped opening, exact evidence, and no automatic enrollment',async t=>{
  const cacheDir=mkdtempSync(join(tmpdir(),'adventure-editions-'));
  t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
  const snap=await new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline')}).open({offline:true});
  const cat=await adventureCatalogue(snap);
  const patterns=new Set(),cities=new Set();
  for(const t of cat.templates){
    assert.ok((await cat.packageFor(t)).verified);
    const state=empty(),before=structuredClone(state);
    const localScene={atCurrentPlace:true,candidates:[{id:t.id,owner:t.source.path,scope:t.scope,rootAndDirectBlobsVerified:true}]};
    const a=await adventureContext({state,snapshot:snap,localScene});
    const lead=a.preparation[0],ref=a.sourceReferences[0];
    assert.ok(lead.excerpt,t.id);
    const doc=await snap.document(cat.entries.get(t.source.path),true);
    assert.equal(doc.text.slice(ref.startChar,ref.endChar),lead.excerpt,t.id);
    assert.doesNotMatch(lead.excerpt,/Shared initial-creation draft|Adoption hold:|Definition ID:/);
    if(t.scope==='city'){
      assert.ok(a.ordinaryLife.optional);
      assert.ok(lead.decisionNotes||lead.designOnly?.whenLeaving);
      cities.add(a.ordinaryLife.optional);
      const quiet=await adventureContext({state:{...state,scene:{quiet:true}},snapshot:snap,localScene});
      assert.equal(quiet.preparation,undefined);
      const other=await adventureContext({state:imported([]),snapshot:snap,localScene});
      assert.equal(other.preparation,undefined);assert.equal(other.currentDecision,undefined);
    }
    if(lead.purpose){assert.equal(lead.excerpt.split('\n').length,1);patterns.add(lead.excerpt);}
    assert.deepEqual(state,before);
  }
  assert.equal(patterns.size,6);assert.equal(cities.size,34);
});

const path='content/adventure-templates/city-v1/test.md';
const text=['# Town — Story','','**If the party gets ahead.** Home safely.','','**If the party walks away.** Keep time.',
  '## Arrival','At the harbor.','## Other adventures','### A ferry','Board the ferry.',
  '## The beacon','','**If the party gets ahead.** Safe light.','','**If the party walks away.** Crews decide.',
  '## Unrelated','No ending here.'];
test('an explicit chapter read attaches only its own decision pair and source, never a sibling',async()=>{
  const snap={index:{entries:[{path}]},document:async()=>({text:text.join('\n')}),
    read:async(p,{startLine,endLine,sharedOnly})=>{
      assert.equal(sharedOnly,true);return {source:{path:p,startLine,endLine},text:text.slice(startLine-1,endLine).join('\n')};
    }};
  const read=i=>withDecisionNotes(snap,{source:{path,startLine:i}});
  assert.equal(decisionSections(path,text).length,2);
  assert.equal((await read(6)).decisionNotes.startLine,3);
  assert.equal((await read(10)).decisionNotes,undefined);
  const r=await read(11);
  assert.match(r.decisionNotes.excerpt,/Safe light/);assert.doesNotMatch(r.decisionNotes.excerpt,/Home safely/);
  assert.equal(r.sourceReferences[0].startLine,13);
  assert.equal((await read(17)).decisionNotes,undefined);
  assert.deepEqual(decisionSections('campaign/private.md',text),[]);
  assert.deepEqual(decisionSections(path,text.slice(0,4)),[]);
});

test('regional retrieval stops at the next sibling even when the requested section has no opening',()=>{
  const t={id:'regional-check',scope:'regional',source:{anchor:'Closed book'}};
  const lines=['# Stories','## Closed book','Metadata','## Next','**Entry** Neighbor'];
  assert.equal(selectPreview(t,lines),undefined);
});

test('each current starting adventure has its own design advice without changing the story definition',()=>{
  const cues=['orath','arden','namarra'].map(openingPace);
  assert.equal(new Set(cues).size,3);
  assert.ok(cues.every(x=>x.includes('independently evidenced')));
  assert.equal(openingPace('unknown'),'');
  assert.ok(DM_DIRECTION.includes(PLAY_PACING));
});

test('a distant city named in a question remains searchable without a local pitch',async t=>{
  const {sourceRoutes}=await import('../src/scene-index.mjs');
  const cacheDir=mkdtempSync(join(tmpdir(),'adventure-distance-'));
  t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
  const snapshot=await new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline')}).open({offline:true});
  const cat=await adventureCatalogue(snapshot);
  const remote=cat.templates.find(t=>t.id==='city-allhaven-v1');
  const state=empty();
  const routes=await sourceRoutes(snapshot,state,{nodes:[],cityKey:null,topic:'city',input:remote.title});
  assert.equal(routes.candidates.find(c=>c.id===remote.id).differentRegion,true);
  const a=await adventureContext({state,snapshot,localScene:{...routes,atCurrentPlace:true}});
  assert.equal(a.ordinaryLife,undefined);
  assert.ok(!a.preparation?.some(p=>p.id===remote.id));
});

test('an active wider conflict retains guidance after the opening and keeps local gains',async()=>{
  const state=empty();
  state.known.quests=[{id:'route',title:'River crossing',status:'accepted'}];
  state.world.living={owners:[{id:'ferries',questId:'route',scope:'continental',status:'waiting'}]};
  const a=await adventureContext({state});
  assert.match(a.questFocus[0].designOnly.whenAhead,/local victory/);
  assert.match(a.questFocus[0].designOnly.whenLeaving,/elapsed time/);
  state.known.quests[0].status='declined';
  const b=await adventureContext({state,input:'River crossing'});
  assert.equal(b.questFocus[0].designOnly,undefined);
});
