import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {adventureCatalogue,templateStatuses,sourceRoutes} from '../src/scene-index.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';
import {adventureGuide,chapterGuide,adventureNames,recentActivities} from '../src/adventure-fieldbook.mjs';
import {localSceneNote} from '../src/adventure-local-scenes.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n');
const ledger=read('docs/ADVENTURE_PORTFOLIO.md');
const city=read('docs/ADVENTURE_CITIES.md'),routes=read('docs/ADVENTURE_ROUTES.md');
const rows=ledger.split('\n').filter(l=>/^\| [AL]\d{3} \|/.test(l)).map(l=>l.slice(2,-2).split(' | '));
const weight={
  Q:[20,15,15,15,10,10,10,5],S:[20,15,15,15,10,10,10,5],
  C:[10,10,10,10,10,8,8,8,8,6,6,6],M:[10,12,8,10,10,8,10,8,8,6,5,5],
};
function verifyMarks(tag,marks,score,label){
  const parts=marks.split(' ').map(Number);
  assert.equal(parts.length,weight[tag].length,label);
  assert.ok(parts.every(v=>Number.isInteger(v)&&v>0&&v<=5),label);
  const value=parts.reduce((n,v,i)=>n+v*weight[tag][i],0)/5;
  assert.equal(value.toFixed(1),Number(score).toFixed(1),label);
  assert.ok(value>=90,label);
}
test('all editorial marks reconcile by scope, including optional cases and the earlier starter',()=>{
  assert.equal(rows.length,532);
  assert.equal(new Set(rows.map(r=>r[0])).size,532);
  const totals={};
  for(const [id,link,name,action,tag,marks,score] of rows){
    assert.ok(name&&action,id);
    assert.ok(![name,action].includes('undefined'),id);
    verifyMarks(tag,marks,score,id);
    totals[tag]=(totals[tag]||0)+1;
    const [,book,anchor]=link.match(/\((ADVENTURE_[A-Z]+)\.md#([a-z-]+)\)/);
    const doc=book==='ADVENTURE_CITIES'?city:routes;
    assert.ok(doc.split('\n').some(l=>/^#{2,3} /.test(l)&&l.replace(/^#+ /,'').toLowerCase().replaceAll(' ','-')===anchor),link);
  }
  assert.deepEqual(totals,{C:34,Q:124,M:12,S:362});
  const extra=ledger.split('### Additional cases')[1].split('## How to verify')[0].split('\n').filter(l=>l.startsWith('| ['));
  assert.equal(extra.length,3);
  for(const l of extra){const [name,m,total]=l.slice(2,-2).split(' | ');verifyMarks('Q',m,total,name)}
});
test('170 decisions are distinct, both owner revisions resolve, and the books include the actual playable alternatives',()=>{
  const content=read('src/adventure-fieldbook.mjs');
  const list=key=>JSON.parse('['+content.split('const '+key+' = [')[1].split('];')[0].trim().replace(/,$/,'')+']');
  const all=[...list('adventures'),...list('chapters')];
  const seen=new Set(),openings=new Set(),decisions=new Set();
  let rebuilt=0;
  assert.equal(all.length,170);
  for(const [i,[key,path,pins]] of all.entries()){
    const [id,link,kind,action,,,,former]=rows[i];
    const doc=link.includes('ADVENTURE_CITIES.md')?city:routes;
    assert.ok(!decisions.has(action),action);
    decisions.add(action);
    for(const blob of pins){
      const draft=i<120?adventureGuide({id:key,source:{path,blob}}):chapterGuide(key,blob,path);
      assert.equal(draft.activity,kind,id);
      for(const text of [draft.opening,draft.choice,draft.consequence,draft.ordinaryRoute,draft.replacement?.turn].filter(Boolean)){
        assert.ok(doc.includes(text),id+' '+text);
      }
      if(blob===pins[0]){
        assert.ok(!seen.has(draft.choice)&&!openings.has(draft.opening),id);
        seen.add(draft.choice);openings.add(draft.opening);
        assert.equal(!!draft.replacement,former!=='—',id);
        if(draft.replacement){
          rebuilt++;
          assert.ok(link.includes(draft.replacement.title),id);
          assert.ok(draft.replacement.turn.length>100,id);
        }
      }
    }
  }
  assert.equal(rebuilt,23);
});
test('repeated headings share one scene across both releases and no new cue leaks an old pitch into the local table',()=>{
  const src=read('src/adventure-local-scenes.mjs');
  const books=JSON.parse('['+src.split('const books = [')[1].split('];')[0].replace(/,\s*\]/g,']').trim().replace(/,$/,'')+']');
  const unique=new Map();let refs=0,rebuilt=0;
  for(const [path,pins,headings] of books)for(const [heading,i] of headings){
    refs++;
    for(const blob of pins){
      const cue=localSceneNote(path,blob,heading);
      assert.ok(cue,heading);
      if(unique.has(i)){assert.equal(unique.get(i),cue);continue}
      const [id,,name,,,,,former]=rows[i+170];
      assert.equal(id,'L'+String(i+1).padStart(3,'0'));
      const prefix='New premise for an unplayed visit. '+name+' — ';
      const fresh=cue.startsWith(prefix);
      assert.equal(fresh,former!=='—',name);
      if(fresh)rebuilt++;
      assert.ok(city.includes(fresh?cue.slice(prefix.length):cue),name);
      unique.set(i,cue);
    }
  }
  assert.equal(refs,452);assert.equal(unique.size,362);
  assert.equal(new Set(unique.values()).size,362);
  assert.equal(rebuilt,39);
});
const state=quests=>({world:{actors:[]},character:{id:'hero'},scene:{id:'camp'},
  known:{quests},clock:{day:1,minute:480},combat:null});
test('a new title and its archived heading resolve to one decision, including a recorded refusal',async t=>{
  const cacheDir=mkdtempSync(join(tmpdir(),'adventure-contrast-'));
  t.after(()=>rmSync(cacheDir,{force:true,recursive:true}));
  const snapshot=await new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline')}).open({offline:true});
  const {templates}=await adventureCatalogue(snapshot);
  const replaced=templates.filter(t=>adventureGuide(t)?.replacement);
  assert.equal(replaced.length,14);
  const local=list=>({atCurrentPlace:true,candidates:list.map(t=>({id:t.id,owner:t.source.path,scope:t.scope,rootAndDirectBlobsVerified:true}))});
  for(const row of replaced){
    const draft=adventureGuide(row);
    const names=adventureNames(row);
    assert.ok(names.includes(row.title)&&names.includes(draft.replacement.title));
    if(row.id==='regional-or-il-i-v1')assert.ok(names.includes('Two Terraces, One Floodgate'));
    for(const title of names){
      const s=state([{id:'past',title,status:'declined'}]);
      assert.equal(templateStatuses(s,templates).get(row.id),'declined');
      const brief=await adventureContext({state:s,snapshot,localScene:local([row])});
      assert.equal(brief.preparation.length,0);
    }
    const brief=await adventureContext({state:state([]),snapshot,localScene:local([row])});
    const pitch=brief.preparation[0];
    assert.ok(pitch.headingOnly);
    assert.match(pitch.excerpt,/^#+ [^\n]+$/);
    assert.equal(pitch.privateDraft.replacement.title,names[0]);
    assert.equal(adventureGuide({...row,source:{...row.source,blob:'unknown'}}),undefined);
  }
  const three=replaced.slice(0,3);
  const brief=await adventureContext({state:state([]),snapshot,localScene:local(three)});
  assert.equal(brief.preparation.length,3);
  for(const p of brief.preparation){
    assert.ok(p.headingOnly&&!p.entry);
    assert.equal(p.privateDraft.replacement.title,adventureNames(three.find(t=>t.id===p.id))[0]);
  }
  const renamed=three[0],title=adventureNames(renamed)[0];
  const saved=state([{id:'renamed',templateId:renamed.id,title,status:'active'}]);
  const routes=await sourceRoutes(snapshot,saved,{nodes:[],cityKey:null,topic:'city',input:title});
  assert.equal(routes.candidates.find(c=>c.id===renamed.id)?.title,title);
  const find=title=>templates.find(t=>t.title.toLowerCase()===title.toLowerCase());
  const last=find('The missing return'),same=find('The medicine crossing'),different=find('The abandoned forge');
  const played=state([{id:'earlier',status:'completed',templateId:last.id,title:last.title}]);
  const before=structuredClone(played);
  assert.ok(recentActivities(played.known.quests,templates).has(adventureGuide(same).activity));
  const request=input=>adventureContext({state:played,snapshot,localScene:local([same,different]),input});
  assert.equal((await request('')).preparation[0].id,different.id);
  assert.equal((await request(same.title)).preparation[0].id,same.id);
  assert.deepEqual(played,before);
});
