import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {adventureCatalogue} from '../src/scene-index.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {cityPlan,readCityPlan} from '../src/city-adventures.mjs';
import {withDecisionNotes} from '../src/adventure-excerpts.mjs';
import {adventureContext} from '../src/adventure-delivery.mjs';

const doc=name=>readFileSync(new URL('../docs/'+name+'.md',import.meta.url),'utf8').replaceAll('\r\n','\n');
const book=doc('ADVENTURE_CITIES'), report=doc('ADVENTURE_REVIEW');
const chapters=new Map(book.split(/^## /m).slice(1).map(section=>[section.split('\n')[0],section]));
const slug=title=>title.toLowerCase().replaceAll(' ','-');
const seed=()=>({world:{actors:[]},character:{id:'pc',name:'Test'},scene:{id:'here'},
  known:{quests:[]},clock:{day:1,minute:480},combat:null});
async function cities(t){
  const cacheDir=mkdtempSync(join(tmpdir(),'city-review-'));
  t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
  const snapshot=await new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline only')}).open({offline:true});
  const catalogue=await adventureCatalogue(snapshot);
  const rows=catalogue.templates.filter(t=>t.scope==='city');
  assert.equal(rows.length,34);
  return {snapshot,rows};
}

test('the city review records 12 explicit marks per book and computes the published weighted totals',()=>{
  const weights=[10,10,10,10,10,8,8,8,8,6,6,6];
  const table=report.split('## City assessments\n')[1].split('### How to check a mark')[0];
  const rows=table.split('\n').filter(s=>s.startsWith('| ['));
  assert.equal(rows.length,34);
  const seen=new Set();
  const summary=doc('CITY_SCORECARD').split('\n').filter(line=>/^\| [^|]+ \| \d/.test(line));
  assert.equal(summary.length,34);
  for(const line of rows){
    const [city,prior,score,...ratings]=line.split('|').slice(1,-1).map(cell=>cell.trim());
    const [,name,anchor]=/^\[([^\]]+)\]\(#review-([a-z-]+)\)$/.exec(city);
    assert.equal(slug(name),anchor);
    assert.ok(summary.some(line=>line.startsWith('| '+name+' | '+prior+' | '+score+' | ')),name);
    assert.ok(chapters.has(name)&&!seen.has(name),name);
    seen.add(name);
    assert.ok(Number.isFinite(Number(prior)));
    assert.equal(ratings.length,weights.length);
    let points=0;
    for(const [i,r] of ratings.entries()){
      assert.match(r,/^[345]$/,name);
      if([2,4,11].includes(i))assert.ok(+r>=4,name);
      points+=weights[i]*Number(r);
    }
    assert.equal(score,'**'+(points/5).toFixed(1)+'**',name);
    assert.ok(points/5>=90,name);
    const reason=report.split('### Review '+name+'\n')[1].split('\n##')[0];
    assert.ok(reason.includes('ADVENTURE_CITIES.md#'+anchor+')'));
    assert.ok(reason.includes(score.slice(0,-2)+'/100**'));
    assert.ok(reason.includes('/reviews/'+anchor+'.md)'));
    assert.ok(chapters.get(name).includes('ADVENTURE_REVIEW.md#review-'+anchor+')'));
  }
  assert.deepEqual(seen,new Set(chapters.keys()));
});

test('each city has its own playable routes, daily life, consequences and limits in both editions',async t=>{
  const {snapshot,rows}=await cities(t);
  const fields=['welcome','detour','clues','danger','bargain','opposition','shortcut','intervention','limits','absence','homecoming'];
  const written=new Set(),titles=new Set();
  for(const row of rows){
    const {path,blob}=row.source;
    const city=Array.from(chapters.keys()).find(name=>'city-'+slug(name)+'-v1'===row.id);
    const chapter=chapters.get(city),plan=cityPlan(row);
    assert.ok(plan&&chapter,row.id);
    assert.deepEqual(readCityPlan(path,blob),plan);
    assert.equal(readCityPlan(path,'unreviewed'),undefined);
    assert.equal(readCityPlan(path.replace('/city-v1/','/city-v1/packets/'),blob),undefined);
    assert.equal(cityPlan({...row,id:rows.find(t=>t!==row).id}),undefined);
    assert.equal(cityPlan({...row,source:{path:path+'x',blob}}),undefined);
    assert.ok(!titles.has(plan.moment));
    titles.add(plan.moment);
    for(const key of fields){
      assert.ok(plan[key].length>70,row.id+' '+key);
      assert.ok(!written.has(plan[key]),row.id+' '+key);
      written.add(plan[key]);
    }
    for(const text of Object.values(plan)){
      assert.ok(chapter.includes(text),row.id+' '+text.slice(0,30));
      assert.doesNotMatch(text,/\b(?:FIXED|WIP|QDF|G[123]|TODO|undefined|NPC)\b/);
    }
    assert.ok(chapter.includes('**A separate adventure in ['));
    const raw=await snapshot.read(path,{sharedOnly:true,startLine:1,endLine:1});
    const publicRead=await withDecisionNotes(snapshot,{...raw,privateToDM:false});
    assert.equal(publicRead.privateDraft?.moment,undefined);
    const before=structuredClone(raw);
    const result=await withDecisionNotes(snapshot,raw);
    assert.deepEqual(raw,before);
    assert.equal(result.text,raw.text);
    assert.deepEqual(result.source,raw.source);
    assert.deepEqual(result.privateDraft,plan);
    assert.equal(result.privateToDM,true);
    assert.match(result.draftRule,/private/i);
    assert.ok(!JSON.stringify(result.sourceReferences||[]).includes(plan.moment));
    result.privateDraft.danger='changed locally';
    assert.equal(cityPlan(row).danger,plan.danger);
    for(const partial of [{startLine:1,endLine:1,startChar:1},{startLine:2,endLine:2}]){
      const read=await snapshot.read(path,{...partial,sharedOnly:true});
      assert.equal((await withDecisionNotes(snapshot,read)).privateDraft?.moment,undefined);
    }
  }
  assert.equal(written.size,34*fields.length);
});

test('DM sees only the local proposal, never replays the pitch or adds an event to the campaign',async t=>{
  const {snapshot,rows}=await cities(t);
  for(const row of rows){
    const plan=cityPlan(row),state=seed();
    const localScene={atCurrentPlace:true,candidates:[{scope:'city',id:row.id,owner:row.source.path,rootAndDirectBlobsVerified:true}]};
    const brief=async(current,place=localScene)=>{
      const before=structuredClone(current);
      const result=await adventureContext({state:current,localScene:place,snapshot});
      assert.deepEqual(current,before);
      return result;
    };
    const initial=await brief(state);
    assert.deepEqual(initial.preparation.map(p=>p.id),[row.id]);
    assert.equal(initial.preparation[0].optionalVisit,plan.welcome);
    assert.equal(initial.preparation[0].status,'candidate only');
    assert.ok(!JSON.stringify(initial).includes(plan.intervention));
    const owner={id:'work',type:'undertaking',scope:'city',templateId:row.id,template:row.source.path,
      questId:'q',status:'active',definition:{rootBlob:row.source.blob}};
    const quest={id:'q',title:row.title,status:'active',undertakingId:'work'};
    state.world.living={owners:[owner]};
    state.known.quests=[quest];
    const active=await brief(state);
    const draft=active.currentDecision.privateDraft;
    assert.equal(draft.intervention,plan.intervention);
    assert.equal(draft.limits,plan.limits);
    assert.equal(draft.shortcut,plan.shortcut);
    assert.ok(!draft.opening&&!draft.welcome&&!active.preparation.length);
    for(const blocked of [await brief({...state,scene:{quiet:true}}),await brief({...state,sourceImport:{mode:'test'},campaignDomains:{continuity:{}}}),
      await brief(state,{...localScene,ambiguous:true}),await brief(state,{...localScene,atCurrentPlace:false})]){
      assert.ok(!JSON.stringify(blocked||{}).includes(plan.intervention));
    }
    owner.definition.rootBlob='unknown';
    assert.equal((await brief(state)).currentDecision,undefined);
    owner.definition.rootBlob=row.source.blob;
    for(const status of ['declined','failed','completed']){
      quest.status=status;
      const ended=await brief(state);
      assert.equal(ended.currentDecision,undefined);
      assert.ok(!ended.preparation.length);
    }
  }
});
