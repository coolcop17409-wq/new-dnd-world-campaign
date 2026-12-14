import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {sharedText} from '../src/shared-projection.mjs';
import {WorldRepository,gitBlobHash} from '../src/world-retrieval.mjs';
import {sceneLeads} from '../src/local-research.mjs';
import {loreAndRelationships} from '../src/lore-intelligence.mjs';

const temp=t=>{
  const d=mkdtempSync(join(tmpdir(),'sdnd-lore-'));
  t.after(()=>rmSync(d,{force:true,recursive:true}));
  return d;
};
function fresh(){
  return {schemaVersion:1,id:'fixture-a',lineageId:'fx',revision:0,name:'Temporary only',
    clock:{day:1,minute:30},scene:{locationId:'atlas.north-quay.182513b3',name:'Quay'},
    world:{actors:[],schemes:[],locations:[]},known:{quests:[],actors:[]},character:{id:'hero',name:'Arlen'},party:[]};
}
async function sources(t){
  const world=new WorldRepository({cacheDir:temp(t),fetchImpl:async()=>{throw Error('Offline');}});
  const snapshot=await world.open({offline:true}),state=fresh();
  const localScene=await sceneLeads(snapshot,state);
  return {snapshot,state,localScene};
}
test('geographic identity, city/state, ambiguous alias and unresolved destination remain distinct',async t=>{
  const context=await sources(t);
  const before=structuredClone(context.state);
  const ask=input=>loreAndRelationships({...context,input});
  const a=await ask('I enter Ilarath. What would the ruling court look like?');
  assert.deepEqual(a.lore.requestedPlaces.map(p=>p.name),['Ilarath','Ilvaran','Orath']);
  assert.equal(a.lore.requestedPlaces[0].kind,'city');
  assert.ok(a.lore.passages.some(p=>p.quote.includes('royal court')));
  const b=await ask('I enter Ilvaran.');
  assert.deepEqual(b.lore.requestedPlaces.map(p=>p.kind),['state','continent']);
  assert.ok(!b.sourceReferences.some(r=>r.path.includes('city-maps/ilarath')));
  const c=await ask('I approach the Western Gate.');
  assert.equal(c.lore.ambiguous[0].options.length,2);
  assert.ok(!c.lore.passages);
  const d=await ask('I enter QZZT');
  assert.equal(d.lore.unresolvedDestination,true);
  assert.ok(!d.lore.passages);
  const e=await ask('I wait.');
  assert.deepEqual(e.sourceReferences,[]);
  assert.deepEqual(before,context.state);
});

test('indirect diplomacy and merchant questions join scoped passages across real owners',async t=>{
  const context=await sources(t),{snapshot}=context;
  for(const [input,answer] of [
    ['What stops the crown from making common cause against Veyr?',/suspension of Crownsunder/],
    ['Who can sponsor a letter of introduction that might carry weight in another port?',/Serean Houses offer/],
    ['Who may authorize a salvage crew here?',/salvage/],
  ]){
    const first=await loreAndRelationships({...context,input});
    assert.ok(first.lore.passages.some(p=>answer.test(p.quote)),input);
    assert.ok(new Set(first.sourceReferences.map(s=>s.path)).size>=2);
    for(const p of first.lore.passages){
      const source=first.sourceReferences[p.sourceIndex];
      const entry=snapshot.index.entries.find(e=>e.path===source.path);
      assert.equal(source.gitBlob,entry.gitBlob);
      const doc=await snapshot.document(entry,true);
      assert.equal(source.sha256,doc.sha256);
      assert.equal(p.quote,doc.text.slice(source.startChar,source.endChar));
    }
    assert.deepEqual(first,await loreAndRelationships({...context,input}));
    assert.doesNotMatch(JSON.stringify(first),/Valenthia|current checkpoint|VAISHNAVI-SEVERIN/i);
    for(const maxChars of [1400,3000,5200]){
      const short=await loreAndRelationships({...context,input,maxChars});
      assert.ok(JSON.stringify(short).length<=maxChars);
      for(const p of short.lore.passages||[])assert.ok(short.sourceReferences[p.sourceIndex]);
    }
  }
});

test('an entire accepted-play appendix stays out of the scoped edition, including unnamed outcomes',async t=>{
  const path='world/politics/human-states.md';
  const raw='General history\n## Reconciled accepted play through Day462\n\nArbitration settled. All paid.\n## Additional example\nAn apology.';
  const clean=sharedText(path,raw);
  assert.equal(clean,'General history\n\n\n\n\n');
  assert.equal(sharedText(path,clean),clean);
  const {snapshot}=await sources(t);
  const doc=await snapshot.document(snapshot.index.entries.find(row=>row.path===path),true);
  assert.ok(doc.projection);
  assert.doesNotMatch(doc.text,/Three heads assented|SEVERIN-RETHWYN|Original accepted evidence/);
});

function localHistory(t){
  const dir=mkdtempSync(join(tmpdir(),'sdnd-lore-store-'));
  const store=new CampaignStore(dir);
  // Windows locks SQLite files while the handle is open.
  t.after(()=>{store.close();rmSync(dir,{force:true,recursive:true,maxRetries:3});});
  const state=fresh();
  state.world.actors=[
    {id:'vera',name:'Vera Moss',aliases:['Sunfish'],locationId:state.scene.locationId,
      personality:'Timing is everything.',motive:'Keep the mill afloat.',means:'One week of flour.',knowledge:'The sluice leaks.'},
    {id:'other',name:'Arturo',locationId:'somewhere-else'}
  ];
  state.known.actors.push({id:'vera',name:'Vera Moss'});
  state.world.directedRelationships={'vera->hero':{fromId:'vera',toId:'hero',disposition:'Annoyed, willing to listen.',public:true}};
  state.world.localAgreements={'vera:trade':{kind:'trade',withId:'hero',amountCp:21}};
  store.create(state);
  function say(key,input,assistant,operations=null){
    const expectedRevision=state.revision;
    store.beginRequest(state.id,{requestId:key,expectedRevision,input,command:{kind:'chat',conversationVersion:1}});
    if(operations)state.revision++;
    store.commit(state.id,{requestId:key,expectedRevision,state,changed:!!operations,assistant,evidence:operations?{operations}:{}});
  }
  return {store,state,say};
}

test('private seven-question review links the speaker, listener and latest agreement to exact historical statements',async t=>{
  const {store,state,say}=localHistory(t);
  say('spoken','I listen.','She repeats her point.',[{id:'spoken',kind:'dialogue',
    result:{speakerId:'vera',audienceIds:['hero'],statement:'You promised to mend the east sluice.'}}]);
  say('overheard','I sit.','The rain continues.',[{id:'hidden',kind:'dialogue',privateToDM:true,
    result:{speakerId:'other',audienceIds:['someone'],statement:'The debt is now settled.'}}]);
  for(let i=0;i<75;i++)say('gap'+i,'Quiet day '+i,'No change.');
  say('claim','OOC I suggest they forgive all debts.','This was only a suggestion.');
  const before=structuredClone(state);
  const input='What was I meant to make good on for Sunfish?';
  const packet=await loreAndRelationships({store,state,input});
  const focus=packet.relationships.focus[0];
  assert.equal(packet.relationships.questions.length,7);
  assert.equal(focus.id,'vera');
  assert.equal(focus.priorDialogue[0].statement,'You promised to mend the east sluice.');
  assert.equal(focus.priorDialogue[0].speakerId,'vera');
  assert.deepEqual(focus.priorDialogue[0].audienceIds,['hero']);
  assert.equal(focus.priorDialogue[0].source.requestId,'spoken');
  assert.ok(focus.priorDialogue[0].source.eventHash);
  assert.equal(focus.agreements.recorded[0].amountCp,21);
  assert.equal(focus.agreements.directed.length,1);
  assert.equal(focus.agreements.directed[0].fromId,'vera');
  assert.equal(focus.privateEvidence.holder,'vera');
  assert.doesNotMatch(JSON.stringify(focus),/now settled|forgive all debts/);
  assert.deepEqual(before,state);
  assert.equal(store.events(state.id).length,2);
  const other={...state,id:'fixture-b',revision:0};store.create(other);
  assert.doesNotMatch(JSON.stringify(await loreAndRelationships({store,state:other,input})),/east sluice/);
  assert.deepEqual((await loreAndRelationships({store,state,input:'Hello'})).relationships,{});
});

test('scoped archive contacts, event evidence and profile are private and cannot migrate between timelines',async()=>{
  const paths=[
    ['data/npcs/registry.csv','npc_id,name,tier,role,profile,evidence_path,lookup\nvera,Vera Moss,A,keeper,data/npcs/profiles/vera.md,x,Vera'],
    ['data/npcs/profiles/vera.md','# Vera Moss\n**Identity and voice.** Whispers at noon.'],
    ['prep/dm-only/npcs/contact.csv','npc_id,v_contact,evidence,source\nvera,indirect_only,Identified by title only,x'],
    ['data/npcs/events.csv','event_id,campaign_day,actor_ids,change,knowledge_limit,source\npast,1,vera,Hired a clerk,Private,x']
  ];
  const files=paths.map(([path,body])=>{
    const b=Buffer.from(body);
    return {path,size:b.length,gitBlob:gitBlobHash(b),sha256:createHash('sha256').update(b).digest('hex'),encoding:'base64',bytes:b.toString('base64')};
  });
  const archive={source:{repository:'fixture',campaignId:'isolated',commit:'1'.repeat(40)},manifestSha256:'a'.repeat(64),files};
  const state={...fresh(),initialization:{sourceCampaignId:'isolated'},sourceImport:{archive,archiveDigest:archive.manifestSha256}};
  const input='Do I know Vera Moss?';
  const r=await loreAndRelationships({state,input});
  assert.equal(r.relationships.focus[0].dossierOnly,true);
  assert.equal(r.relationships.focus[0].contact.v_contact,'indirect_only');
  assert.equal(r.relationships.focus[0].knownToPlayer,false);
  assert.match(JSON.stringify(r),/Whispers at noon/);
  assert.match(JSON.stringify(r),/Hired a clerk/);
  state.initialization.sourceCampaignId='other';
  assert.doesNotMatch(JSON.stringify(await loreAndRelationships({state,input})),/Whispers at noon/);
  assert.doesNotMatch(JSON.stringify(await loreAndRelationships({state:fresh(),input})),/Hired a clerk/);
});

test('city-state identity routes its own atlas and an exact named template without claiming contact',async t=>{
  const {snapshot,state}=await sources(t);
  const input='Ask Aldis Perrin about his contracts.';
  state.scene.locationId='Allhaven';
  const before=structuredClone(state);
  const localScene=await sceneLeads(snapshot,state,null,'city',input);
  assert.equal(localScene.atlasAsset,'atlas:city:allhaven');
  assert.equal(localScene.hierarchy[0].kind,'city_state');
  const result=await loreAndRelationships({state,input,snapshot,localScene});
  const card=result.lore.passages.find(p=>p.links.includes('Aldis Perrin'));
  assert.ok(card);
  assert.match(card.authority,/Candidate identity/);
  assert.match(card.quote,/carrier contractor/i);
  assert.doesNotMatch(card.quote,/Independent next move|Relationships, interests and agency/);
  assert.equal(result.sourceReferences[card.sourceIndex].path,'prep/dm-only/npcs/allhaven-aldis.md');
  const wrong=await loreAndRelationships({state,input:'Aldis Shelley?',snapshot,localScene});
  assert.doesNotMatch(JSON.stringify(wrong),/Perrin/);
  assert.deepEqual(state,before);
});

test('local owner claims override stale terms and a player control statement stays separate from an NPC belief',async t=>{
  const {state,store,say}=localHistory(t);
  say('old','I ask the quoted price.','“Thirty.”',[{kind:'dialogue',id:'old',
    result:{speakerId:'vera',audienceIds:['hero'],statement:'I want 30 copper for that.'}}]);
  say('new','We settle at twenty-one.','She agrees.',[{kind:'dialogue',id:'new',
    result:{speakerId:'vera',audienceIds:['hero'],statement:'I will take 21 copper for that.'}}]);
  const p=await loreAndRelationships({state,store,input:'What did I agree with Vera Moss about the copper?'});
  const card=p.relationships.focus[0];
  assert.equal(card.agreements.recorded[0].amountCp,21);
  assert.deepEqual(card.priorDialogue.map(d=>d.source.requestId),['new','old']);
  assert.equal(card.privateEvidence.knowledge,'The sluice leaks.');
  assert.match(p.relationships.instruction,/Current local state overrides earlier terms/);
});

test('an unaddressed intent to ask for work does not select a bystander, but addressing their trade does',async t=>{
  const {store,state}=localHistory(t);
  state.world.actors[0].publicDescription='Stone mason with a battered hat.';
  const ask=input=>loreAndRelationships({state,store,input});
  for(const input of ['I ask around for work.','I arrive at the next city. I might ask for work later.','I like the square.','What are the laws here?']){
    assert.deepEqual((await ask(input)).relationships,{});
  }
  assert.equal((await ask('I ask the mason about the cost.')).relationships.focus[0].id,'vera');
  assert.equal((await ask('I ask her about that repair.')).relationships.focus[0].id,'vera');
});

test('an unidentified site cannot inherit the current city, politics, institutions or map from a route request',async t=>{
  const scene=await sources(t);
  for(const input of [
    'From the edge of the unknown ruin I look for a route to the lower gallery without crossing the floor.',
    'I check the road to the unfamiliar stone fortress.',
    'I recall a path from Orsaven to an uncharted island.',
    'Is there another route beyond the unverified ruins?'
  ]){
    const packet=await loreAndRelationships({...scene,input});
    assert.equal(packet.lore.unresolvedDestination,true,input);
    assert.deepEqual(packet.sourceReferences,[]);
    assert.doesNotMatch(JSON.stringify(packet),/Orsaven|North Quay|Ossent/);
  }
});
