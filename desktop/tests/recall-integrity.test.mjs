import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CampaignStore} from '../src/store.mjs';
import {WorldRepository,WorldSnapshot} from '../src/world-retrieval.mjs';
import {geography} from '../src/local-research.mjs';
import {assembleIntelligence,selectIntelligence} from '../src/campaign-intelligence.mjs';
import {adventureCatalogue} from '../src/scene-index.mjs';
import {DatabaseSync} from 'node:sqlite';
import {checkContinuity} from '../src/shared-release.mjs';
import {supplementProfile} from '../src/npc-release-supplement.mjs';
import {checkPrivate,reviewDelta} from '../src/reference-delta.mjs';
import {recall} from '../src/campaign-memory.mjs';
import {relationshipContext} from '../src/relationship-context.mjs';

const quay='atlas.north-quay.182513b3';
const input='I ask around for work.';
function fixture(locationId=quay){
  return {schemaVersion:1,id:'private-test',lineageId:'private-test',name:'Test only',revision:0,
    clock:{day:1,minute:480},scene:{id:'here',name:'Quay',locationId},party:[],character:{id:'hero',name:'Cleo',level:4},
    known:{actors:[],quests:[],locations:[],facts:[]},world:{events:[],actors:[],locations:[],schemes:[]}};
}
async function setup(t,shipped=false){
  const root=mkdtempSync(join(tmpdir(),'sdnd-recall-'));
  t.after(()=>rmSync(root,{force:true,recursive:true,maxRetries:3}));
  const repo=new WorldRepository({cacheDir:join(root,'cache'),
    ...(shipped?{seedPath:fileURLToPath(new URL('../release-content/world-repository.seed.json',import.meta.url))}:{}),
    fetchImpl:()=>assert.fail('Offline fixture attempted a network read')});
  const snapshot=await repo.open({offline:true});
  const atlas=await geography(snapshot);
  const cities=[...atlas.ids.values()].filter(n=>['city','city_state'].includes(n.kind));
  return {root,snapshot,cities};
}

async function sweep(t,shipped){
  const {snapshot,cities}=await setup(t,shipped);
  const docs=snapshot.index.entries.filter(e=>e.scope==='mixed-npc-reference'&&e.path.endsWith('.md'));
  let actors=0,groups=0;
  for(const entry of docs){
    const city=cities.find(n=>n.city_map?.path&&basename(entry.path).startsWith(basename(n.city_map.path,'.json')+'-'));
    assert.ok(city,entry.path);
    const state=fixture(city.id),before=structuredClone(state);
    const doc=await snapshot.document(entry,true);
    checkPrivate(doc.text);
    assert.doesNotMatch(doc.text,/CITY-CHAT-REVIEW|\.csv\b|private registry|\baccepted\b|Independent next move|campaigns\//i);
    const group=entry.path.endsWith('-cast.md');
    if(group)groups++;
    const headings=group?[...doc.text.matchAll(/^#{2,3} ([a-z0-9-]+) — (.+)$/gm)].map(m=>m[2].replace(/ \([^)]*\)$/,'')):
      [doc.text.split('\n')[0].slice(2).split(' — ')[0].replace(/ \((?:private )?role\)$/,'')];
    assert.ok(headings.length,entry.path);
    for(const name of headings){
      const info=await assembleIntelligence({state,snapshot,input:'I greet '+name+'.'});
      const attached=selectIntelligence(info,23000);
      const data=attached?.body?.connections;
      const p=data?.lore?.passages?.find(p=>data.sources[p.sourceIndex]?.path===entry.path&&p.links.includes(name));
      assert.ok(p,name+' needs its own scoped source in the actual model packet');
      const ref=info.groups.find(g=>g.key==='connections').sources[p.sourceIndex];
      assert.equal(ref.gitBlob,entry.gitBlob);
      assert.equal(doc.text.slice(ref.startChar,ref.endChar),p.quote);
      assert.ok(p.quote.split('\n').slice(1).join('').trim().length>=35,name+' needs characterization');
      assert.ok(!p.quote.split('\n').slice(1).some(line=>line.startsWith('## ' )||line.startsWith('### ')),name);
      assert.deepEqual(state,before);
      actors++;
    }
  }
  assert.equal(docs.length,132);
  assert.equal(groups,3);
  assert.equal(actors,169);
  t.diagnostic(actors+' character profiles reached selected prompt data from '+docs.length+' reviewed owners.');
}
test('all local profiles and each individual cast section reach the DM with exact source offsets',t=>sweep(t,false));
if(process.env.SDND_TEST_RELEASE==='1')test('shipped reference seed provides the same scoped character profiles offline',t=>sweep(t,true));

test('a local alias resolves uniquely or stays an explicitly private ambiguity',async t=>{
  const {snapshot}=await setup(t);
  const state=fixture('Caereth');
  const short=await assembleIntelligence({state,snapshot,input:'I greet Agnes.'});
  assert.match(short.groups.find(g=>g.key==='connections').data.lore.passages[0].quote,/sets a kettle down/i);
  const aliases=['Kettle'];
  const alias=(id,name)=>({id,name,aliases,locationId:'Caereth'});
  state.world.actors.push(alias('agnes','Agnes Rooke'));
  const input='I greet Kettle.';
  const packet=await assembleIntelligence({state,snapshot,input});
  const profile=packet.groups.find(g=>g.key==='connections').data.lore.passages[0];
  assert.match(profile.quote,/sets a kettle down/i);
  state.world.actors.push(alias('piers','Piers Whalley'));
  const conflict=await assembleIntelligence({state,snapshot,input});
  assert.equal(conflict.localScene.ambiguousPeople[0].options.length,2);
  assert.ok(!conflict.localScene.leads.some(e=>e.scope==='mixed-npc-reference'));
  assert.doesNotMatch(JSON.stringify(conflict),/sets a kettle down|whistles to mounts/i);
});

test('place specificity is independent of query order and cannot transfer to an unknown destination',async t=>{
  const {snapshot}=await setup(t);
  const state=fixture();
  for(const input of ['In Orsaven, what is North Quay like?', 'What is North Quay in Orsaven like?']){
    const data=(await assembleIntelligence({snapshot,state,input})).groups.find(g=>g.key==='connections').data;
    const place=data.lore.passages.find(p=>data.sources[p.sourceIndex].path==='content/city-maps/orsaven.json');
    assert.equal(place.links[0],'north-quay');
  }
  const unknown=await assembleIntelligence({snapshot,state,input:'I leave Orsaven for the unverified ruins.'});
  assert.ok(unknown.groups.find(g=>g.key==='connections').data.lore.unresolvedDestination);
  assert.equal(unknown.localScene.unverifiedSite,true);
  assert.ok(!unknown.groups.some(g=>g.key==='openings'));
  assert.equal(state.scene.locationId,quay);
});

test('regional refusals survive a local journey, reloading SQLite and a differently worded request',async t=>{
  const {root,snapshot}=await setup(t);
  const catalogue=await adventureCatalogue(snapshot);
  const owner=catalogue.templates.find(o=>o.id==='regional-or-os-or-a-v1');
  const state=fixture();
  const quest={id:'q',title:'A local nickname for that job',status:'declined',undertakingId:'u'};
  state.known.quests.push(quest);
  state.world.living={version:1,ledger:[],owners:[{type:'undertaking',id:'u',templateId:owner.id,template:owner.source.path,questId:'q',status:'waiting'}]};
  const directory=join(root,'saves'),store=new CampaignStore(directory);
  store.create(state);
  function journey(requestId,to){
    const fromId=state.scene.locationId,expectedRevision=state.revision;
    store.beginRequest(state.id,{requestId,expectedRevision,input:'I walk there.',command:{kind:'chat',conversationVersion:1}});
    state.revision++;state.scene.locationId=to;state.clock.minute+=5;
    store.commit(state.id,{requestId,expectedRevision,state,changed:true,assistant:'You arrive.',evidence:{operations:[
      {id:'walk',kind:'travel',at:state.clock,locationId:to,result:{kind:'travel',locationId:to,fromId,minutes:5}}]}});
  }
  try{journey('leave','Allhaven');journey('return',quay);}finally{store.close();}
  const reopened=new CampaignStore(directory);
  try{
    const state=reopened.load('private-test');
    for(const input of ['I ask around for work.','I want a job.',owner.title]){
      const info=await assembleIntelligence({state,snapshot,input});
      const packet=info.groups.find(g=>g.key==='openings').data;
      assert.equal(packet.doNotRepeat[0].id,'q');
      assert.ok(!packet.preparation.some(t=>t.id===owner.id));
      assert.ok(info.localScene.candidates.filter(t=>t.id===owner.id).every(t=>t.status==='declined'));
      const second=packet.preparation.find(t=>t.id==='regional-or-os-or-b-v1');
      assert.ok(second?.excerpt);
      assert.doesNotMatch(second.excerpt,/Editorial status|boat-builder asks rescue/);
      assert.match(second.excerpt,/astronomer/i);
    }
  }finally{reopened.close();}
});

test('the level-four city sweep neither starts a quest nor returns outside-level openings',async t=>{
  const {snapshot,cities}=await setup(t);
  const regions=new Set();
  for(const city of cities){
    const state=fixture(city.id);
    const info=await assembleIntelligence({state,input,snapshot});
    const openings=info.groups.find(g=>g.key==='openings')?.data;
    for(const lead of openings?.preparation||[]){
      if(lead.scope==='regional'){
        regions.add(lead.id);
        const owner=await snapshot.read(lead.owner,{sharedOnly:true,endLine:7});
        const opening=owner.text.match(/^\*\*Anchor\/first step:\*\* (.+)$/m)?.[1];
        if(opening)assert.ok(opening.startsWith(city.name+' '),city.name+' cannot use another town’s starting point');
      }
      const candidate=info.localScene.candidates.find(t=>t.id===lead.id);
      assert.ok(candidate.rootAndDirectBlobsVerified);
      if(candidate.levelRange)assert.ok(candidate.levelRange[0]<=4&&candidate.levelRange[1]>=4);
      assert.equal(lead.status,'candidate only');
    }
    assert.deepEqual(state,fixture(city.id));
  }
  assert.ok(regions.size>=9);
  t.diagnostic(cities.length+' cities or city-states returned '+regions.size+' distinct regional candidates.');
});

test('historical operations attach to the immutable event clock and adjacent travel or stay unknown after restart',async t=>{
  const {root}=await setup(t);
  const state=fixture('docks');
  state.world.actors.push({id:'vera',name:'Vera Reed',locationId:'docks'});
  const directory=join(root,'memory');
  const store=new CampaignStore(directory);
  const line=(id,statement)=>({kind:'dialogue',id,result:{speakerId:'vera',audienceIds:['hero'],statement}});
  try{
    store.create(state);
    for(const [requestId,operations] of [
      ['unknown',[line('hello','Quiet evening.')]],
      ['before',[line('same','Tide is turning.'),{id:'walk',kind:'travel',result:{locationId:'gate',fromId:'docks',minutes:60}}]],
      ['after',[{...line('same','Poppies bloom.'),at:{day:1,minute:550},locationId:'meadow'}]]
    ]){
      const expectedRevision=state.revision++;
      store.beginRequest(state.id,{requestId,expectedRevision,input:'I listen.',command:{kind:'chat',conversationVersion:1}});
      if(requestId==='before'){
        state.world.events.push({id:'before:same',at:{day:1,minute:480},kind:'dialogue'});
        state.clock.minute=540;state.scene.locationId='gate';
      }
      store.commit(state.id,{requestId,expectedRevision,state,changed:true,assistant:'You hear her.',evidence:{operations}});
    }
  }finally{store.close();}
  const reopened=new CampaignStore(directory);
  try{
    const facts=recall(reopened,state,'Vera Reed',{actorId:'vera'}).results;
    const hit=id=>facts.find(f=>f.requestId===id);
    assert.equal(hit('unknown').locationId,null);
    assert.equal(hit('before').at.minute,480);
    assert.equal(hit('before').locationId,'docks');
    assert.equal(hit('after').at.minute,550);
    assert.equal(hit('after').locationId,'meadow');
    const dialogue=relationshipContext({state,store:reopened,input:'What did Vera say about the tide?'}).focus[0].priorDialogue;
    assert.equal(dialogue[0].at.minute,480);
    assert.equal(dialogue[0].locationId,'docks');
  }finally{reopened.close();}
});

test('the reviewed second release keeps Dunrath characterization and both immutable evidence identities',async t=>{
  // Exact scoped row from shared-references f4e9ea09a06885c2c9cc300f50fbfb423f6a2346.
  // Isolate this one update. No unscoped NPC source is stored in the test.
  const row=JSON.parse(readFileSync(new URL('./fixtures/dunrath-sequence-2.json',import.meta.url)));
  const {snapshot:base}=await setup(t);
  const {index}=reviewDelta(base.index,{version:1,commit:'b24fd9af12879b17608d9a1f403a9cfca88e2c7e',
    tree:'b552ca67f04759532c6d7fea1e72643e5c1e2a7d',base:base.index.indexSha256,updates:[row],removed:[]});
  base.repository.stageEdition(row);
  const snapshot=new WorldSnapshot(base.repository,index,{offline:true});
  const entry=index.entries.find(e=>e.path===row.path),edition=index.editions[row.path];
  const published=await snapshot.document(entry,false);
  const scoped=await snapshot.document(entry,true);
  assert.equal(published.text,row.text);
  assert.equal(scoped.projection.publishedSha256,row.sha256);
  assert.equal(scoped.projection.originalSha256,row.originalSha256);
  assert.equal(scoped.sha256,'35f364a4ae4683f8338cb1ffbab9d0a287acd08c8d17ebc5eff8372ece27238b');
  const lines=scoped.text.split('\n');
  assert.equal(lines[26].length,205);
  assert.match(lines[26],/Wants guest safety/);
  checkPrivate(lines[26]);
  lines[26]='';
  assert.equal(lines.join('\n'),row.text,'No other character, section or line may change');
  const input='I greet the West Crag household steward.';
  const info=await assembleIntelligence({snapshot,input,state:fixture('Dunrath')});
  const group=info.groups.find(g=>g.key==='connections');
  const excerpt=group.data.lore.passages.find(p=>p.links.includes('dunrath-west-crag-steward'));
  const source=group.sources[excerpt.sourceIndex];
  assert.equal(source.gitBlob,row.gitBlob);
  assert.equal(source.startLine,25);
  assert.equal(scoped.text.slice(source.startChar,source.endChar),excerpt.quote);
  assert.match(excerpt.quote,/Precise hospitality/);
  assert.doesNotMatch(excerpt.quote,/Morag Greeran|Does not know V/);
  assert.equal((await snapshot.document(entry,false)).sha256,row.sha256);

  for(const update of [{sha256:'0'.repeat(64)},{originalSha256:'1'.repeat(64)}])
    assert.equal(supplementProfile(entry,{...edition,...update},published),undefined);
  assert.equal(supplementProfile({...entry,gitBlob:'2'.repeat(40)},edition,published),undefined);
  assert.equal(supplementProfile(entry,edition,{...published,text:published.text+' '}),undefined);

  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE accepted_events(campaign_id TEXT,evidence_json TEXT)');
    db.prepare('INSERT INTO accepted_events VALUES(?,?)').run('local',JSON.stringify({sources:[source,{...source,sha256:row.sha256}]}));
    checkContinuity({db},'local',index);
    const changed=structuredClone(index);
    changed.editions[row.path].originalSha256='c'.repeat(64);
    assert.throws(()=>checkContinuity({db},'local',changed),{code:'RELEASE_CONFLICT'});
    db.prepare('INSERT INTO accepted_events VALUES(?,?)').run('local',JSON.stringify({sources:[{...source,sha256:'a'.repeat(64)}]}));
    assert.throws(()=>checkContinuity({db},'local',index),{code:'RELEASE_CONFLICT'});
  }finally{db.close();}
});
