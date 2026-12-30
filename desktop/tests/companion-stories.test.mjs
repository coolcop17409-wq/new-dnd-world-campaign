import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cast} from '../src/companion-cast.mjs';
import {companionGuide,companionDirection} from '../src/companions.mjs';
import {personalStory,pairScene} from '../src/companion-stories.mjs';
import {importedPortrayal} from '../src/companion-voices.mjs';
import {tacticsFor} from '../src/combat-brief.mjs';
import {relationshipContext} from '../src/relationship-context.mjs';
import {encodeSourceFile} from '../src/campaign-import.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {adventureCatalogue} from '../src/scene-index.mjs';
import {geography,sceneLeads} from '../src/local-research.mjs';
import {checkTemplate} from '../src/adventure-delivery.mjs';

function member(p,locationId='world.continent.'+p.region){
  return {id:'companion-'+p.id,recruitId:p.id,name:p.name,hp:{current:12},level:6,locationId,
    joinedLocally:'fixture',known:true};
}
function local(p,joined=true){
  const actor=member(p);
  return {character:{id:'hero',level:7,class:'fighter'},party:joined?[actor]:[],
    world:{actors:[],locations:[],living:{owners:[]}},scene:{id:actor.locationId},
    clock:{day:1,minute:600},known:{actors:joined?[actor]:[],locations:[],facts:[],quests:[]}};
}
function guide(state,input){
  const before=structuredClone(state);
  const brief=companionGuide({state},input);
  assert.deepEqual(state,before);
  return brief;
}
test('all first meetings give the traveler a concrete offer without giving away the private decision',()=>{
  for(const key of ['offer','trust','voice','battle','quiet','past','wants','turn'])
    assert.equal(new Set(cast.map(p=>p[key])).size,9,key);
  for(const p of cast){
    const s=local(p,false),story=personalStory(p.id);
    const first=guide(s,'I ask for '+p.name);
    assert.ok(first.includes(p.offer)&&first.includes(p.trust)&&first.includes(p.line),p.name);
    for(const secret of [p.past,p.turn,story.ask,story.pressure,story.local,story.wider])
      assert.ok(!first.includes(secret));
    for(const scene of [{quiet:true},{protected:true},{phase:'rest'}])
      assert.ok(!guide({...s,scene:{...s.scene,...scene}},p.name).includes(p.offer));
    assert.equal(companionGuide({state:s,ooc:true},p.name),'');
    s.known.actors=[member(p)];s.world.actors=[member(p)];
    const invite=guide(s,'Would you join us, '+p.name+'?');
    assert.ok(invite.includes(p.offer)&&!invite.includes(story.ask));
    assert.ok(!guide(s,'What is on your mind, '+p.name+'?').includes(p.offer));
    assert.equal(guide({...s,sourceImport:{}},p.name),'');
  }
  const s=local(cast[0],false);
  s.clock.day=2;
  assert.ok(!guide(s,'I look for the kitchen.').includes('Kit Varro'));
});

for(const p of cast)test(p.name+' can ask, disagree, leave room for refusal and keep an earned ending',()=>{
  const s=local(p),a=s.party[0],story=personalStory(p.id);
  const question=p.name+', what do you want to do?';
  const ask=guide(s,question);
  assert.ok(ask.includes(story.ask)&&ask.includes(story.spark)&&ask.includes(p.voice));
  assert.ok(!ask.includes(story.pressure));
  const dispute=guide(s,p.name+', are you angry with me?');
  assert.ok(dispute.includes(story.rift)&&dispute.includes(story.repair)&&!dispute.includes(story.ask));
  assert.ok(guide(s,p.name+', will you stay?').includes(story.stay));
  const combat=guide({...s,combat:{round:1}},question);
  assert.ok(combat.includes(p.battle)&&!combat.includes(p.past)&&!combat.includes(story.ask));
  assert.equal(tacticsFor(s,a).voice,p.battle);
  const meal=guide({...s,scene:{...s.scene,quiet:true}},'We share a meal.');
  assert.ok(meal.includes(p.quiet)&&!meal.includes(story.ask));
  s.world.living.owners=[{id:'existing',status:'waiting',scope:'companion',actorId:a.id}];
  assert.ok(!guide(s,question).includes(story.ask));
  s.world.living.owners=[];
  const q={id:'personal-'+p.id,title:story.title,offererId:a.id,status:'offered'};
  s.known.quests=[q];
  for(const status of ['offered','deferred','declined','completed','failed','accepted','active']){
    q.status=status;
    const brief=guide(s,question);
    assert.ok(!brief.includes(story.ask)&&!brief.includes(story.spark));
    for(const step of ['scene','pressure','bypass','choice','heart'])
      assert.equal(brief.includes(story[step]),['active','accepted'].includes(status));
    if(status==='completed')assert.ok(brief.includes(story.aftermath));
    if(['declined','failed'].includes(status))assert.ok(!brief.includes(story.aftermath)&&!brief.includes(p.turn));
  }
  q.id='earlier-save';q.status='declined';
  assert.ok(!guide(s,question).includes(story.ask));
  q.status='active';
  assert.ok(guide(s,question).includes(story.bypass));
  for(const change of [{absent:true},{hp:{current:0}},{locationId:'elsewhere'},{defeated:true},{deafened:true}])
    assert.ok(!guide({...s,party:[{...a,...change}]},question).includes(story.bypass));
});

test('36 pairings can share a moment without overriding a direct question, silence or a private scene',()=>{
  const exchanges=new Set();
  for(const [i,a] of cast.entries())for(const b of cast.slice(i+1)){
    const scene=pairScene(a.id,b.id);
    assert.ok(scene?.length>48);
    assert.equal(pairScene(b.id,a.id),scene);
    const s=local(a),friend=member(b,s.scene.id);
    s.party.push(friend);
    s.known.actors.push(friend);
    exchanges.add(scene);
    assert.ok(guide(s,'I listen to them talk.').includes(scene));
    assert.ok(!guide(s,a.name+', tell me about your work.').includes(scene));
    assert.ok(!guide({...s,scene:{...s.scene,quiet:true}},'We eat supper.').includes(scene));
    friend.canHear=false;
    assert.ok(!guide(s,'We eat supper.').includes(scene));
    assert.equal(pairScene(a.id,a.id),undefined);
  }
  assert.equal(exchanges.size,36);
});

test('all 18 connections need an accepted quest, the actual companion and a verified matching edition',async t=>{
  const cacheDir=mkdtempSync(join(tmpdir(),'companion-routes-'));
  t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
  const snapshot=await new WorldRepository({cacheDir,fetchImpl:async()=>assert.fail('offline')}).open({offline:true});
  const reg=await adventureCatalogue(snapshot);
  const atlas=await geography(snapshot);
  let count=0;
  for(const p of cast)for(const [which,detail] of [['city','local'],['track','wider']]){
    const story=personalStory(p.id),template=reg.templates.find(t=>t.id===story[which]);
    assert.ok(template,story[which]);
    const link=reg.cityLink(story.city);
    assert.ok(link.track_ids.includes(reg.templates.find(t=>t.id===story.track).track_id));
    const scope=which==='city'?'city':'continental';
    const definition=await checkTemplate(snapshot,template.id,template.source.path,scope,assert.ok);
    const owner={id:'job',type:'undertaking',status:'waiting',scope,template:template.source.path,
      definition,questId:'q',templateId:template.id};
    const s=local(p),q={id:'q',title:template.title,status:'accepted',offererId:'guide'};
    const cityName=story.city.slice('city-'.length,-3).replaceAll('-',' ');
    const site=[...atlas.ids.values()].find(node=>node.name.toLowerCase()===cityName);
    assert.ok(site,cityName);
    s.scene={locationId:site.id};
    s.party[0].locationId=site.id;
    s.world.schemes=[];
    s.world.living.owners.push(owner);
    const place=await sceneLeads(snapshot,s);
    assert.equal(place.atCurrentPlace,true);
    const candidate=place.candidates.find(c=>c.id===template.id);
    assert.ok(candidate?.rootAndDirectBlobsVerified);
    const run=async(stage,here=place)=>{
      const before=structuredClone(s);
      const result=await companionDirection({state:s,worldSnapshot:snapshot},'What do you think, '+p.name+'?',here);
      assert.deepEqual(s,before);
      assert.equal(result.includes(story[detail]),stage,p.name+' '+template.id+' '+q.status);
      assert.ok(!result.includes(story[which==='city'?'wider':'local']));
    };
    await run(false);
    s.known.quests.push(q);
    await run(true);
    for(const status of ['offered','declined','deferred','failed','completed']){
      q.status=status;await run(false);
    }
    q.status='active';
    await run(true);
    const actual=await sceneLeads(snapshot,s,null,'city',q.title);
    await run(true,actual);
    if(which==='track'){
      await run(false,{...actual,hierarchy:[{kind:'continent',id:'world.continent.elsewhere'}]});
      await run(false,{...actual,trackIds:[]});
    }
    await run(false,{...place,ambiguous:true});await run(false,{...place,atCurrentPlace:false});
    for(const prop of ['rootBlob','packageBlob','packagePath','id']){
      owner.definition={...definition,[prop]:'another-edition'};await run(false);
    }
    owner.definition=definition;
    candidate.differentRegion=true;await run(false);candidate.differentRegion=false;
    s.scene.quiet=true;await run(false);s.scene.quiet=false;
    s.party[0].absent=true;await run(false);s.party[0].absent=false;
    s.sourceImport={};await run(false);
    count++;
  }
  assert.equal(count,18);
});

test('established people get voice only through their own imported identity and actual contact',()=>{
  for(const [id,name] of [['mara','Mara Venn'],['fenar','Fenar Raukhar'],['cirren','Cirren Seventh'],
    ['rusk','Rusk'],['torren','Torren'],['tessa-morwyn','Tessa Morwyn']]){
    const hero={id:'v'},s={character:hero,sourceImport:{},scene:{}},actor={id,name};
    const selection={actor,present:true,companion:true,known:true};
    const index={archive:{source:{campaignId:'valenthia'}},indexed:new Map([[id,{row:{name}}]])};
    const portray=(sel=selection,archive=index)=>importedPortrayal(s,sel,archive,'what do you want');
    const voice=portray();
    assert.ok(voice.voice&&voice.possibleBeat);
    const topic={mara:'shrines',cirren:'veyrhold',fenar:'west crag',rusk:'orsaven',torren:'caereth','tessa-morwyn':'ilarath'}[id];
    const response=importedPortrayal(s,selection,index,'tell me about '+topic);
    assert.ok(response.possibleBeat);
    assert.notEqual(response.possibleBeat,voice.possibleBeat);
    assert.notEqual(response.possibleBeat,importedPortrayal(s,selection,index,'sit with me').possibleBeat);
    if(id==='fenar')assert.doesNotMatch(importedPortrayal(s,selection,index,'fenar raukhar').possibleBeat,/last walker/);
    assert.ok(!JSON.stringify(voice).includes('Torren Vask'));
    assert.equal(portray({...selection,present:false}),undefined);
    assert.equal(portray({...selection,actor:{...actor,name:'Torren Vask'}}),undefined);
    assert.equal(portray(selection,{...index,archive:{source:{campaignId:'other'}}}),undefined);
    assert.equal(portray(selection,null),undefined);
    s.scene.quiet=true;
    assert.equal(portray().possibleBeat,undefined);
    s.combat={};
    assert.equal(portray(),undefined);
  }
});

test('the archive lookup needs a matching campaign, original actor and location before offering a voice',()=>{
  const csv='npc_id,name,tier,role,profile,evidence_path,lookup\nfenar,Fenar Raukhar,A,Hunter,,,Fenar Raukhar\n';
  const file=encodeSourceFile('data/npcs/registry.csv',Buffer.from(csv));
  const archive={source:{campaignId:'valenthia'},manifestSha256:'fixture',files:[file]};
  const state={sourceImport:{archive,archiveDigest:'fixture'},initialization:{sourceCampaignId:'valenthia'},
    scene:{id:'here'},character:{id:'v'},party:[{id:'fenar',name:'Fenar Raukhar',locationId:'here'}],
    known:{actors:[],quests:[]},world:{actors:[]}};
  const direction=()=>relationshipContext({state,input:'Fenar, what about the Long Hearth?'})?.focus[0].summary.privatePortrayal;
  assert.match(direction().possibleBeat,/last walker/);
  state.sourceImport.archiveDigest='wrong';
  assert.equal(direction(),undefined);
  state.sourceImport.archiveDigest='fixture';
  state.party[0].locationId='elsewhere';
  assert.equal(direction(),undefined);
});

test('companions can ask about the right starting story and express their own ambition',()=>{
  const subjects={orath:'Dunwall',arden:'Brackenfold',namarra:'Selwick'};
  for(const p of cast){
    const s=local(p),r=personalStory(p.id);
    const input=p.name+', what do you think about '+subjects[p.region]+'?';
    assert.ok(!guide(s,input).includes(r.opening));
    s.initialization={firstAdventure:{edition:3,id:p.region}};
    const next=guide(s,input);
    assert.ok(next.includes(r.opening)&&!next.includes(r.ask));
    assert.ok(guide(s,p.name+', what’s your dream?').includes(r.dream));
    s.initialization.firstAdventure.edition=2;
    assert.ok(!guide(s,input).includes(r.opening));
  }
});

test('a social invitation can bring two verified old friends into a scene without inventing a meeting',()=>{
  const names={cirren:'Cirren Seventh',mara:'Mara Venn',fenar:'Fenar Raukhar',rusk:'Rusk',torren:'Torren'};
  const csv='npc_id,name,tier,role,profile,evidence_path,lookup\n'+
    Object.entries(names).map(([id,name])=>[id,name,'A','friend','','',name].join(',')).join('\n');
  const file=encodeSourceFile('data/npcs/registry.csv',Buffer.from(csv));
  const archive={source:{campaignId:'valenthia'},manifestSha256:'fixture',files:[file]};
  const results=new Set();
  for(const [first,second] of [['cirren','mara'],['mara','fenar'],['fenar','cirren'],['rusk','torren']]){
    const parties=[first,second].map(id=>({id,name:names[id],locationId:'here'}));
    const state={sourceImport:{archive,archiveDigest:'fixture'},initialization:{sourceCampaignId:'valenthia'},
      scene:{id:'here'},character:{id:'v'},party:[],known:{actors:parties,quests:[]},world:{actors:parties}};
    const together=names[first]+' and '+names[second];
    const phrase='I invite '+together+' to supper.';
    const idea=(input=phrase)=>relationshipContext({state,input})?.possibleExchange;
    assert.ok(idea());
    results.add(idea());
    assert.equal(idea('I ask '+together+' about the tower.'),undefined);
    assert.equal(idea('I invite '+names[first]+' to supper.'),undefined);
    state.scene.quiet=true;assert.equal(idea(),undefined);state.scene.quiet=false;
    parties[0].locationId='away';assert.equal(idea(),undefined);
  }
  assert.equal(results.size,4);
});

test('the twelve editorial scores reconcile with the weights, private scenes and spoiler-free guide',()=>{
  const read=name=>readFileSync(new URL('../docs/'+name+'.md',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const dm=read('COMPANION_REVIEW'),guide=read('COMPANION_SCORECARD');
  const cells=line=>line.slice(2,-2).split(' | ');
  const lines=dm.split('\n');
  const weights=lines.filter(line=>/^\| \d+ \| /.test(line)).map(line=>Number(cells(line)[2]));
  assert.deepEqual(weights,[10,8,10,8,8,8,10,8,10,8,6,6]);
  assert.equal(weights.reduce((x,y)=>x+y,0),100);
  const names=[...cast.map(p=>p.name),'Mara Venn','Cirren Seventh','Fenar Raukhar'];
  let total=0;
  for(const name of names){
    const row=lines.filter(line=>line.startsWith('| ['+name+'](#'));
    assert.equal(row.length,1,name);
    const [,score,...values]=cells(row[0]);
    assert.equal(values.length,weights.length);
    assert.ok(values.every(x=>/^[0-5]$/.test(x)));
    const points=weights.reduce((n,w,i)=>n+w*Number(values[i]),0)/5;
    total+=points;
    assert.equal(score,'**'+points.toFixed(1)+'**');
    assert.ok(dm.includes('\n## '+name+'\n'));
    assert.ok(guide.split('\n').some(line=>line.startsWith('| '+name+' | ')&&line.endsWith('| '+points.toFixed(1)+' |')));
  }
  for(const page of [dm,guide])assert.ok(page.includes((total/names.length).toFixed(1)+' average'));
  for(const [i,p] of cast.entries()){
    const s=personalStory(p.id);
    for(const detail of [p.past,p.offer,p.trust,p.voice,p.turn,s.spark,s.ask,s.heart,s.choice,s.scene,s.pressure,
      s.bypass,s.without,s.rift,s.repair,s.local,s.wider,s.opening,s.aftermath]){
      assert.ok(dm.includes(detail),p.id+' '+detail);
      assert.ok(!guide.includes(detail),p.id);
    }
    for(const other of cast.slice(i+1))assert.ok(dm.includes(pairScene(p.id,other.id)));
  }
});
