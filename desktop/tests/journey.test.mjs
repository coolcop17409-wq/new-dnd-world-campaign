import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {prepareSourceImport} from '../src/campaign-import.mjs';
import {travelRules} from '../src/travel-days.mjs';
import {journeyContext,journeyView} from '../src/journey.mjs';
import {actorIsPresent,sceneLocationId} from '../src/local-interaction.mjs';
import {sourceFixture} from './fixtures/source-import-fixture.mjs';
import {applyDomainTransaction} from '../src/campaign-domains.mjs';
import {simulationStatus} from '../src/simulation-status.mjs';

const path='rulesets/homebrew/travel-encounters/module.json';
const moduleText=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const at=s=>s.clock.day*1440+s.clock.minute;
const empty=()=>({operations:[],outcomes:[],rolls:[],sources:[]});
const copy=structuredClone;
const plan={mode:'foot',pace:'normal',terrain:'hills',region:'East road',risk:'frontier',
  days:1,exposure:'ordinary',supplyBasis:'Carried party stores at the trailhead.'};
function setup(t,{imported=false,selected=true,faces=[],travel={},requestId=randomUUID(),purseCp}={}){
  const root=mkdtempSync(join(tmpdir(),'trip-'));
  const store=new CampaignStore(root),content=loadBundledContent();
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const service=new GameService({store,content,model:'synthetic',conversationMode:'open'});
  const id=imported?store.create(prepareSourceImport(sourceFixture({configure({state,profile,files}){
    state.supplies={ration_days:12,feed_days:16};
    if(purseCp!==undefined)state.actors.v.purse_cp=purseCp;
    state.travel=travel;
    if(selected){
      files[path]=moduleText;
      files[profile.ruleset_path]=JSON.stringify({...JSON.parse(files[profile.ruleset_path]),modules:[path]});
    }
  }}))).id:service.createCampaign({name:'Disposable',characterName:'Test',starterId:'fighter'}).id;
  const state=store.load(id);
  const request=store.beginRequest(id,{requestId,expectedRevision:0,input:'Take the east road.',command:{kind:'chat',conversationVersion:1}});
  state.clock.minute=660;
  state.world.schemes=[];
  state.known.locations.push({id:'ridge',name:'Ridge'});
  const from=sceneLocationId(state),actorId=state.character.id;
  if(!imported)state.character.inventory.find(i=>i.id==='rations').quantity=12;
  const ctx={id,request,state,base:copy(state),content:service.contentFor(state),modern:true,openDM:true,evidence:empty()};
  service.authorizeDMOperation=async()=>{};
  const draws=[],receipt=store.receipt.bind(store);
  store.receipt=(id,req,key,spec,make)=>receipt(id,req,key,spec,()=>{
    const r=make();
    if(!key.startsWith('dice:travel:'))return r;
    const face=faces.shift();
    assert.ok(face,'Unexpected draw '+key);
    draws.push(face);
    return {...r,faces:[face],total:face};
  });
  const run=(event,operationId=randomUUID(),sourceRefs=[])=>executeDMAdjudication(service,ctx,'record_fiction',{operationId,
    sourceRefs,basis:'Agreed trip and observed situation in the disposable fixture.',eventJson:JSON.stringify(event)});
  const depart=(minutes=480,options={},actorIds=[actorId])=>run({kind:'travel',fromId:from,toId:'ridge',minutes,
    actorIds,description:'Follow the east road.',journey:{...plan,...options}});
  const step=(action,extra={})=>run({kind:'journey',id:ctx.state.world.journey?.id,version:ctx.state.world.journey?.version,action,...extra});
  const wait=minutes=>run({kind:'time',minutes,description:'Make camp and take watches without recovery.'});
  const observed=async(outcome='succeeded',kind=outcome==='failed'?'engage':'detour')=>{
    const stop=journeyContext(ctx.state).stop;
    const linked=stop&&outcome!=='uncertain'&&!ctx.state.world.journey.incident?.hazard;
    const description=kind==='engage'?'Confront the group as they charge us.':kind==='cleared'?'Clear the fallen branches on the road to the ridge.':'Lead everyone around the interruption by the open detour.';
    await run({kind:'attempt',actorId,outcome,description,...(linked?{subjectId:stop.id,
      journeyOutcome:link(ctx,kind,kind==='cleared'?{change:{weather:clear}}:{})}:{})});
    return ctx.state.world.events.at(-1).id;
  };
  const resolve=async()=>{
    ctx.evidence=empty();
    return step('resolve',{eventId:await observed()});
  };
  const food=()=>imported?ctx.state.supplies?.ration_days??12:ctx.state.character.inventory.find(i=>i.id==='rations').quantity;
  return {ctx,service,store,from,actorId,run,depart,step,wait,observed,resolve,food,draws};
}

for(const imported of [false,true])test('same-day retracing keeps the earlier check and ration / '+(imported?'imported':'new'),async t=>{
  const {ctx,depart,run,actorId,from,food,draws}=setup(t,{imported,faces:[83]});
  const start=at(ctx.state),initial=food();
  await depart(90);
  const history=copy(ctx.state.world.travelHistory);
  const back={kind:'travel',fromId:'ridge',toId:from,minutes:90,actorIds:[actorId],
    description:'Retrace the same road to the landing.',journey:{...plan}};
  await assert.rejects(run({...back,journey:{...plan,risk:'remote'}}),/already accounted/);
  await assert.rejects(run({...back,minutes:60}),/already accounted/);
  await assert.rejects(run({...back,journey:{...plan,dayMinutes:150}}),/already accounted/);
  await run(back);
  assert.equal(sceneLocationId(ctx.state),from);
  assert.equal(at(ctx.state),start+180);
  assert.equal(food(),initial-1);
  assert.deepEqual(draws,[83]);
  assert.deepEqual(ctx.state.world.travelHistory,history);
  const [out,returned]=ctx.state.world.journeys;
  assert.equal(returned.days[0].sharedWith,out.id);
  assert.deepEqual(returned.days[0].supplies.debits,[]);
});

test('new tables match the selected campaign module',()=>{
  assert.deepEqual(travelRules({}),JSON.parse(moduleText).settings.travel);
});

for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' road witnesses and tactical positions stay at the actual stop',async t=>{
    const {ctx,depart,run,step,draws}=setup(t,{imported,faces:[91]});
    const start=at(ctx.state);
    ctx.state.world.schemes=[{id:'rival',resolver:'open-dm',status:'pending',nextDue:start+45}];
    await depart();
    const first=sceneLocationId(ctx.state);
    await run({kind:'actor',id:'gatekeeper',name:'Gatekeeper',description:'At the first gate.',
      localFiction:true,visible:true,locationId:first});
    const witness=ctx.state.world.actors.find(a=>a.id==='gatekeeper');
    ctx.state.scene.markers.push({id:witness.id,x:0,y:0});
    assert.ok(actorIsPresent(ctx.state,witness));
    ctx.state.world.schemes[0].nextDue=start+280;
    await step('advance');
    const second=sceneLocationId(ctx.state);
    assert.notEqual(second,first);
    assert.equal(witness.locationId,first);
    assert.equal(actorIsPresent(ctx.state,witness),false);
    assert.equal(actorIsPresent(ctx.state,ctx.state.character),true);
    assert.deepEqual(ctx.state.scene.markers,[]);
    assert.deepEqual(ctx.state.world.journey.segments.map(s=>s.locationId),[first,second]);
    assert.deepEqual(draws,[91]);
  });
  test(label+' journeys stop at real deadlines and recheck access, party, food and remaining minutes',async t=>{
    const {ctx,depart,step,from,food,draws}=setup(t,{imported,faces:[91]});
    const start=at(ctx.state);
    ctx.state.world.schemes=[{id:'independent',status:'pending',resolver:'living-world',nextDue:start+30}];
    const first=await depart();
    assert.equal(first.minutes,30);
    assert.equal(first.remainingMinutes,450);
    assert.equal(first.status,'review');
    assert.equal(food(),11);
    assert.deepEqual(draws,[]);
    assert.notEqual(sceneLocationId(ctx.state),'ridge');
    assert.notEqual(sceneLocationId(ctx.state),from);
    if(imported)assert.equal(actorIsPresent(ctx.state,ctx.state.party[0]),false);
    assert.equal(journeyContext(ctx.state).dayRecord.left,450);
    assert.equal(journeyView(ctx.state).remainingMinutes,450);
    await assert.rejects(step('advance'),{code:'SCHEME_REVIEW_REQUIRED'});
    ctx.state.world.schemes[0].status='resolved';
    ctx.state.world.routeAccess={[from+'->ridge']:{blocked:true}};
    await assert.rejects(step('advance'),/blocked/);
    delete ctx.state.world.routeAccess;
    ctx.state.character.absent=true;
    await assert.rejects(step('advance'),/present/);
    delete ctx.state.character.absent;
    assert.equal(at(ctx.state),start+30);
    ctx.state=JSON.parse(JSON.stringify(ctx.state));
    const end=await step('advance');
    assert.equal(end.minutes,450);
    assert.equal(end.completed,true);
    assert.equal(at(ctx.state),start+480);
    assert.equal(sceneLocationId(ctx.state),'ridge');
    assert.equal(food(),11);
    assert.deepEqual(draws,[91]);
    assert.equal(journeyView(ctx.state),null);
    assert.equal(ctx.state.world.journeys[0].segments.length,2);
  });

  test(label+' encounter saves the mid-leg decision and retains the same real receipt across a retry',async t=>{
    const {ctx,depart,step,observed,draws,food,service}=setup(t,{imported,faces:[30,45,84]});
    const base=copy(ctx.state);
    const first=await depart();
    assert.equal(first.minutes,240);
    assert.equal(first.stopForDecision,true);
    assert.equal(first.incident.category,'dangerous group');
    assert.equal(first.dayCheck.face,30);
    assert.equal(food(),11);
    assert.equal(JSON.stringify(journeyView(ctx.state)).includes('dangerous'),false);
    await assert.rejects(step('advance'),/player decision/);
    ctx.state=copy(base);ctx.evidence=empty();
    await assert.rejects(depart(480,{risk:'trade'}),{code:'RECEIPT_COLLISION'});
    assert.equal(food(),12);
    assert.deepEqual((await depart()).dayCheck,first.dayCheck);
    assert.deepEqual(draws,[30,45]);
    ctx.evidence=empty();
    assert.throws(()=>service.rest(ctx,'sleep',{actionId:'long-rest'}),/encounter/);
    await assert.rejects(step('advance'),/interruption/);
    await assert.rejects(step('resolve',{eventId:'invented'}),/observed event/);
    await assert.rejects(step('resolve',{eventId:await observed('uncertain')}),/observed event/);
    const eventId=await observed('succeeded','engage');
    const hostile=await step('hostile',{eventId});
    assert.equal(hostile.incident.severity,'deadly');
    await assert.rejects(step('resolve',{eventId}),/observed event/);
    await step('resolve',{eventId:await observed()});
    await assert.rejects(step('advance',{version:first.version}),{code:'STALE_STATE'});
    const finish=await step('advance');
    assert.equal(finish.minutes,240);
    assert.equal(finish.completed,true);
    assert.deepEqual(draws,[30,45,84]);
    assert.equal(food(),11);
  });

  test(label+' exposed night can interrupt, once, and a two-day cap protects the next day',async t=>{
    const {ctx,depart,step,wait,resolve,draws,food}=setup(t,{imported,faces:[31,20,78]});
    const first=await depart(960,{days:2});
    assert.equal(first.status,'camp');
    await assert.rejects(step('advance'),/camp/);
    await assert.rejects(step('camp',{shelter:'secure'}),/evidence/);
    const night=await step('camp',{shelter:'exposed'});
    assert.equal(night.incident.category,'social');
    assert.equal(night.remainingMinutes,480);
    assert.equal(night.nightCheck.face,20);
    await resolve();
    await assert.rejects(step('camp',{shelter:'exposed'}),/camp/);
    await assert.rejects(step('advance'),/night/);
    await wait(960);
    const finish=await step('advance');
    assert.equal(finish.completed,true);
    assert.equal(finish.dayCheck.reason,'leg_cap');
    assert.deepEqual(draws,[31,20,78]);
    assert.equal(food(),10);
    assert.equal(ctx.state.world.travelHistory.streak,0);
  });
}

test('insufficient food or feed, unsupported weather and invented horses change no clock, supply or dice',async t=>{
  const {ctx,depart,food,draws}=setup(t);
  const before=copy(ctx.state);
  await assert.rejects(depart(480,{mode:'mounted',mounts:1}),{code:'TRAVEL_SUPPLIES_REQUIRED'});
  await assert.rejects(depart(480,{conditions:'blizzard'}),/evidence/);
  await assert.rejects(depart(480,{days:2}),/consistent/);
  assert.deepEqual(ctx.state,before);
  ctx.state.character.inventory.find(i=>i.id==='backpack').custody='stored';
  await assert.rejects(depart(),{code:'TRAVEL_SUPPLIES_REQUIRED'});
  assert.equal(food(),12);
  assert.equal(at(ctx.state),at(before));
  assert.deepEqual(draws,[]);
});

test('V carries the inherited occurrence, pending debit, exemption and shared feed through the first day exactly once',async t=>{
  const travel={mounted:true,healthy_horses:4,occurrence_day_count:8,occurrence_window:14,
    occurrence_streak:1,daily_debit_pending:true,rest_pending:true,skip_night_occurrence:true};
  const {ctx,depart,step,wait,draws}=setup(t,{imported:true,travel,faces:[99]});
  const s=ctx.state;
  s.character.speciesId='reborn-vrgr';
  s.character.inventory.push({id:'source-item-v-rations-1-day',name:'Rations (1 day)',quantity:12},
    {id:'source-item-v-feed-1-day',name:'Feed (1 day)',quantity:16});
  for(const id of ['cirren','fenar'])s.party.push({...copy(s.party[0]),id,locationId:sceneLocationId(s)});
  const party=['v','mara','cirren','fenar'];
  await assert.rejects(depart(960,{mode:'mounted',mounts:5,days:2},party),/horses/);
  const first=await depart(960,{mode:'mounted',mounts:4,days:2},party);
  assert.equal(first.dayCheck.reason,'already_played');
  assert.deepEqual(ctx.state.supplies,{ration_days:9,feed_days:12});
  assert.equal(ctx.state.travel.daily_debit_pending,false);
  assert.equal((await step('camp',{shelter:'exposed'})).nightCheck.reason,'already_played');
  assert.deepEqual(draws,[]);
  await wait(960);
  const finish=await step('advance');
  assert.equal(finish.dayCheck.cap,9);
  assert.deepEqual(ctx.state.supplies,{ration_days:6,feed_days:8});
  assert.equal(ctx.state.character.inventory.find(i=>i.id==='source-item-v-feed-1-day').quantity,8);
  assert.deepEqual(ctx.state.liveState.supplies,{ration_days:12,feed_days:16});
  assert.deepEqual(ctx.state.liveState.travel,travel);
  assert.deepEqual(draws,[99]);
});

test('no selected module or authored encounter means no extra RNG, and secured arrival has no night draw',async t=>{
  for(const opts of [{imported:true,selected:false},{authored:true},{faces:[95]}]){
    const {ctx,depart,step,draws}=setup(t,opts);
    const start=await depart(480,{exposure:opts.authored?'authored':'ordinary',arrivalCamp:true});
    assert.equal(start.status,'camp');
    assert.equal(sceneLocationId(ctx.state),'ridge');
    ctx.state.scene.restContext='secure';
    const end=await step('camp',{shelter:'secure'});
    assert.equal(end.completed,true);
    assert.equal(end.nightCheck.reason,opts.authored?'authored':opts.imported?'not_selected':'night_ineligible');
    assert.deepEqual(draws,opts.faces?[95]:[]);
  }
});

test('protected and rolling-cap days still pause at the independent rival deadline',async t=>{
  for(const streak of [2,0]){
    const {ctx,depart,step,draws}=setup(t);
    ctx.state.world.travelHistory={streak,count:9,days:[true,true,false,true,true,false,true,true,true]};
    ctx.state.world.schemes=[{id:'rival',status:'pending',resolver:'open-dm',nextDue:at(ctx.state)+320}];
    const stop=await depart(480,{days:null});
    assert.equal(stop.status,'review');
    assert.equal(stop.dayCheck.reason,streak?'quiet_after_two':'leg_cap');
    assert.equal(stop.remainingMinutes,160);
    ctx.state.world.schemes[0].status='resolved';
    await step('advance');
    assert.deepEqual(draws,[]);
  }
});

for(const imported of [false,true]){
  test((imported?'imported':'new')+' SQLite save reopens on the road and finishes from the previous decision',async t=>{
    const {ctx,service,store,depart,step,resolve,food,draws}=setup(t,{imported,faces:[1,63]});
    await depart();
    const commit=()=>{
      const expectedRevision=ctx.state.revision++;
      service.validateOpenState(ctx.state);
      store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision,state:ctx.state,evidence:ctx.evidence,assistant:'On the east road.'});
      return service.openCampaign(ctx.id);
    };
    const view=commit();
    assert.equal(view.journey.remainingMinutes,240);
    assert.equal(view.journey.status,'encounter');
    assert.deepEqual(view.transcript.at(-1).publicRolls.map(row=>row.total),[1,63]);
    assert.equal(JSON.stringify(view.journey).includes('basis'),false);
    ctx.state=store.load(ctx.id);
    ctx.request=store.beginRequest(ctx.id,{requestId:randomUUID(),expectedRevision:1,input:'Take the detour and continue.',command:{kind:'chat',conversationVersion:1}});
    await resolve();
    await step('advance');
    const done=commit();
    assert.equal(done.journey,undefined);
    assert.equal(done.scene.id,'ridge');
    assert.equal(food(),11);
    assert.deepEqual(draws,[1,63]);
    assert.equal(store.load(ctx.id).world.journeys[0].days[0].incident.category,'hazard');
  });
}

test('the scripted route and chat continuation share a single clock, breakpoint and arrival',async t=>{
  const {ctx,service,step,food,draws}=setup(t);
  const edge=ctx.content.adventure.routes.find(r=>r.from===sceneLocationId(ctx.state)&&r.unobstructed);
  if(!ctx.state.known.locations.some(x=>x.id===edge.to))ctx.state.known.locations.push({id:edge.to,name:'Glazier'});
  const start=at(ctx.state);
  ctx.state.world.schemes=[{id:'rival',status:'pending',resolver:'open-dm',nextDue:start+2}];
  const command={locationId:edge.to};
  const result=service.travel(ctx,command,'walk');
  assert.equal(result.status,'review');
  assert.equal(result.remainingMinutes,edge.minutes-2);
  assert.throws(()=>service.travel(ctx,command,'duplicate'),/existing journey/);
  ctx.state.world.schemes[0].status='resolved';
  await step('advance');
  assert.equal(sceneLocationId(ctx.state),edge.to);
  assert.equal(at(ctx.state),start+edge.minutes);
  assert.deepEqual(draws,[]);
  assert.equal(food(),12);
});

test('a missed day check stays fixed across a later stop and a genuine rest cannot reroll it',async t=>{
  const {ctx,service,step,depart,draws,food}=setup(t,{faces:[95,87]});
  const start=at(ctx.state);
  ctx.state.world.schemes=[{id:'rival',status:'pending',resolver:'open-dm',nextDue:start+240}];
  await depart(960,{days:2});
  assert.deepEqual(draws,[]);
  ctx.state.world.schemes[0].nextDue=start+260;
  await step('advance');
  assert.deepEqual(draws,[95]);
  ctx.state.world.schemes[0].status='resolved';
  await step('advance');
  ctx.state.scene.restContext='secure';
  await step('camp',{shelter:'secure'});
  const rest=service.rest(ctx,'overnight',{actionId:'long-rest',options:{}});
  assert.equal(rest.completed,true);
  assert.equal(rest.minutes,480);
  await step('advance');
  assert.deepEqual(draws,[95,87]);
  assert.equal(at(ctx.state),start+1440);
  assert.equal(food(),10);
});

test('a mid-trip shortage leaves the previous day settled and can use actual new provisions',async t=>{
  const {ctx,depart,step,wait,draws}=setup(t,{imported:true,faces:[98,92]});
  ctx.state.supplies={ration_days:1,feed_days:0};
  await depart(960,{days:2});
  ctx.state.scene.restContext='secure';
  await step('camp',{shelter:'secure'});
  await wait(960);
  const before=copy(ctx.state);
  await assert.rejects(step('advance'),{code:'TRAVEL_SUPPLIES_REQUIRED'});
  assert.deepEqual(ctx.state,before);
  ctx.state.character.inventory.push({id:'new',name:'Rations (1 day)',quantity:2,custody:'carried'});
  await step('advance');
  assert.equal(ctx.state.character.inventory.at(-1).quantity,1);
  assert.equal(ctx.state.supplies.ration_days,0);
  assert.deepEqual(draws,[98,92]);
});

test('an imported market review interrupts a protected day without overwriting the market or the supply receipt',async t=>{
  const {ctx,depart,step,food,draws}=setup(t,{imported:true,travel:{occurrence_streak:2}});
  const d=ctx.state.campaignDomains;
  d.marketReviews.shop={id:'shop',nextDay:ctx.state.clock.day+1,previous:'prior',raw:{}};
  ctx.state.clock.minute=1140;
  const first=await depart();
  assert.equal(first.minutes,300);
  assert.equal(first.dayCheck.reason,'quiet_after_two');
  assert.equal(first.remainingMinutes,180);
  assert.equal(ctx.state.clock.minute,0);
  assert.equal(d.marketReviews.shop.previous,'prior');
  await assert.rejects(step('advance'),{code:'SCHEME_REVIEW_REQUIRED'});
  ctx.state.campaignDomains.marketReviews.shop.nextDay++;
  assert.equal((await step('advance')).minutes,180);
  assert.equal(food(),11);
  assert.deepEqual(draws,[]);
});

test('the next region can change the next eligible threshold without changing an old check',async t=>{
  const {ctx,depart,step,wait,draws,resolve}=setup(t,{faces:[60,12,25]});
  await depart(960,{days:2,risk:'patrolled'});
  ctx.state.scene.restContext='secure';
  await step('camp',{shelter:'secure'});
  await wait(960);
  await assert.rejects(step('advance',{change:{conditions:'rain'}}),/weather/);
  const hit=await step('advance',{change:{risk:'remote',region:'Old hills',terrain:'upper trail',
    conditions:'rain',weatherBasis:'The party observed rain at the summit.'}});
  assert.equal(hit.dayCheck.threshold,40);
  assert.equal(ctx.state.world.journey.days[0].day.threshold,7);
  assert.equal(ctx.state.world.journey.days[0].conditions,undefined);
  assert.equal(ctx.state.world.journey.days[1].conditions,'rain');
  await resolve();
  await assert.rejects(step('advance',{change:{risk:'patrolled'}}),/new travel day/);
  await step('advance');
  assert.deepEqual(draws,[60,12,25]);
});

test('a recorded encounter fills the night slot and the next day becomes quiet after a second hit',async t=>{
  const {ctx,depart,step,resolve,wait,draws}=setup(t,{faces:[8,99,11,40]});
  await depart(1440,{days:3});
  for(let i=0;i<2;i++){
    await resolve();
    assert.equal((await step('advance')).status,'camp');
    const night=await step('camp',{shelter:'exposed'});
    assert.equal(night.nightCheck.eligible,false);
    await wait(960);
    await step('advance');
  }
  const days=ctx.state.world.journeys[0].days;
  assert.equal(days[2].day.reason,'quiet_after_two');
  assert.equal(ctx.state.world.travelHistory.streak,0);
  assert.deepEqual(draws,[8,99,11,40]);
});

const ecology={country:'Ossent',continent:'Orath',habitats:['forest'],climate:'temperate',
  water:'none',facts:['settled','trade'],worldRefs:['ridge']};
const seasonal={season:'early autumn',basis:'Weather table established by the fixture survey.',
  table:[{kind:'clear',ground:'normal',weight:70},{kind:'heavy rain',ground:'difficult',weight:30}]};
const clear={kind:'clear',ground:'normal',basis:'The road has drained since last night.'};

for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' actual miles, a weather roll, and two stops preserve exact partial progress',async t=>{
    const {ctx,depart,step,draws,food,wait}=setup(t,{imported,faces:[71,93,94]});
    const start=at(ctx.state);
    ctx.state.world.schemes=[{id:'ferry',resolver:'open-dm',nextDue:start+81,status:'pending'}];
    const first=await depart(480,{distanceMiles:24,grade:'difficult',weather:seasonal});
    assert.equal(first.weatherFace,71);
    assert.equal(first.conditions.heavyObscurement,true);
    assert.equal(first.conditions.hearingDisadvantage,true);
    assert.equal(first.remainingMinutes,879);
    assert.equal(first.conditions.milesLeft,22);
    assert.equal(ctx.state.world.journey.unitsLeft,24*960-81*24);
    assert.equal(ctx.state.world.journey.capDays,2);
    assert.equal(food(),11);
    ctx.state.world.schemes[0].nextDue=start+293;
    assert.equal((await step('advance')).remainingMinutes,667);
    ctx.state.world.schemes[0].status='resolved';
    const camp=await step('advance');
    assert.equal(camp.status,'camp');
    assert.equal(camp.conditions.milesLeft,12);
    assert.equal(food(),11);
    ctx.state.scene.restContext='secure';
    await step('camp',{shelter:'secure'});
    await wait(960);
    const end=await step('advance',{change:{weather:clear,grade:'normal'}});
    assert.equal(end.completed,true);
    assert.equal(end.minutes,240);
    assert.equal(food(),10);
    assert.deepEqual(draws,[71,93,94]);
    const saved=ctx.state.world.journeys[0];
    assert.equal(saved.totalMinutes,720);
    assert.equal(saved.unitsLeft,0);
    assert.equal(saved.days[0].road.weather.face,71);
    assert.equal(saved.days[1].road.weather.kind,'clear');
  });

  test(label+' blocked weather stops before departure, needs new evidence and cannot be rerolled',async t=>{
    const {ctx,depart,from,step,draws,food,observed}=setup(t,{imported,faces:[94,98]});
    const before=copy(ctx.state.clock);
    const blocked=await depart(480,{weather:{...seasonal,table:[seasonal.table[0],{kind:'storm',ground:'blocked',weight:30}]}});
    assert.equal(blocked.status,'blocked');
    assert.equal(blocked.stopForDecision,true);
    assert.equal(sceneLocationId(ctx.state),from);
    assert.equal(food(),12);
    assert.deepEqual(ctx.state.clock,before);
    ctx.evidence=empty();
    await assert.rejects(step('advance'),/interruption/);
    await assert.rejects(step('reopen',{eventId:'invented',change:{weather:clear}}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
    const eventId=await observed('succeeded','cleared');
    await assert.rejects(step('reopen',{eventId,change:{weather:seasonal}}),/draw/);
    const resumed=await step('reopen',{eventId,change:{weather:clear}});
    assert.equal(resumed.completed,true);
    assert.equal(ctx.state.world.journeys[0].closures[0].road.weather.face,94);
    assert.equal(food(),11);
    assert.deepEqual(draws,[94,98]);
  });

  test(label+' regional draw, exact private roster, export and independent restore preserve the decision',async t=>{
    const {ctx,store,service,depart,step,draws}=setup(t,{imported,faces:[1,15,1,1,1,1,1,1,1]});
    const start=copy(ctx.state);
    const first=await depart(480,{ecology});
    const region=first.incident.regional;
    assert.equal(region.profilesReviewed,3809);
    assert.equal(region.requiresRoster,true);
    assert.ok(region.family&&region.theme&&region.situation);
    const fixed=draws.slice();
    ctx.state=start;ctx.evidence=empty();
    const again=await depart(480,{ecology});
    assert.deepEqual(again.incident.regional,region);
    assert.deepEqual(draws,fixed);
    ctx.evidence=empty();
    const grouping={basis:'A small solitary animal using the trail.',maxIndividuals:1,sameFamilyMix:false};
    const chosen=await step('roster',{grouping});
    const roster=chosen.incident.regional.roster;
    assert.equal(roster.roster.length,1);
    assert.equal(roster.roster[0].count,1);
    assert.equal(roster.mechanicsPending,true);
    assert.equal(ctx.state.combat,null);
    await assert.rejects(step('roster',{grouping}),/group size/);
    ctx.state.revision++;
    store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Something is moving among the trees.'});
    const view=service.openCampaign(ctx.id);
    assert.ok(!JSON.stringify(view).includes(roster.anchor));
    const path=join(store.directory,'road.sdndsave');
    store.exportCampaign(ctx.id,path);
    const restored=new CampaignStore(join(store.directory,'other-profile'));
    t.after(()=>restored.close());
    const other=restored.importCampaign(path,{validateState:s=>service.validateImport(s)});
    const saved=restored.load(other.id);
    assert.deepEqual(saved.world.journey.incident.regional.roster,roster);
    assert.equal(saved.world.journey.remaining,240);
    assert.notEqual(other.id,ctx.id);
    restored.close();
  });

  test(label+' regional weather opens a matching hazard and safe ground cannot invent that hazard',async t=>{
    for(const wet of [true,false]){
      const {ctx,depart,draws}=setup(t,{imported,faces:[13,65,2]});
      const result=await depart(480,{ecology,weather:wet?{kind:'rain',ground:'normal',basis:'Rain observed on the road.'}:clear});
      const selected=result.incident.regional;
      if(wet){
        assert.equal(selected.family,'environment:flood_or_drainage');
        assert.equal(selected.draws.family.reason,'only eligible choice');
        assert.equal(draws.length,3);
      }else{
        assert.match(selected.blocked,/No eligible/);
        assert.deepEqual(draws,[13,65]);
      }
      assert.equal(ctx.state.world.journey.status,'encounter');
      assert.equal(ctx.state.world.journey.remaining,240);
    }
  });
}

test('preflight rejects contradictory geography, unsupported weather and mileage before a debit or a draw',async t=>{
  const {ctx,depart,food,draws}=setup(t);
  const base=copy(ctx.state);
  await assert.rejects(depart(480,{ecology:{...ecology,worldRefs:['unread-survey']}}),{code:'SOURCE_REQUIRED'});
  await assert.rejects(depart(480,{ecology:{...ecology,continent:'Arden'}}),/contradiction/);
  await assert.rejects(depart(480,{ecology:{...ecology,habitats:['fake']}}),/habitat/);
  await assert.rejects(depart(480,{weather:{...seasonal,table:[seasonal.table[0],seasonal.table[0]]}}),/100/);
  await assert.rejects(depart(480,{weather:{kind:'clear',ground:'normal'}}),/grounded/);
  await assert.rejects(depart(480,{pace:'fast',distanceMiles:24}),/mileage/);
  assert.deepEqual(ctx.state,base);
  assert.deepEqual(draws,[]);
  assert.equal(food(),12);
});

test('pace affects time and passive Perception, including on ordinary mounts with feed',async t=>{
  for(const pace of ['slow','normal','fast']){
    const {depart,ctx}=setup(t,{imported:true,faces:[88]});
    const minutes={slow:400,normal:300,fast:240}[pace];
    const result=await depart(minutes,{pace,mode:'mounted',mounts:1,distanceMiles:15});
    assert.equal(result.minutes,minutes);
    assert.equal(result.conditions.passivePerceptionModifier,pace==='fast'?-5:0);
    assert.equal(result.conditions.stealthPace,pace==='slow');
    assert.equal(ctx.state.supplies.feed_days,15);
  }
});

test('nighttime regional hostility uses fixed actual party size and no substitute for an impossible roster',async t=>{
  const {ctx,depart,step,observed}=setup(t,{faces:[96,12,14,1,1,100,1,1,1,1,1]});
  await depart(960,{ecology,days:2});
  const stop=await step('camp',{shelter:'exposed'});
  assert.equal(stop.incident.phase,'night');
  ctx.evidence=empty();
  const eventId=await observed('succeeded','engage');
  await assert.rejects(step('hostile',{eventId}),/group size/);
  const fixed=await step('hostile',{eventId,grouping:{basis:'Only one animal occupies this ledge.',maxIndividuals:1,sameFamilyMix:false}});
  const r=fixed.incident.regional;
  assert.equal(r.party.participants,1);
  assert.equal(r.party.vLevel,ctx.state.character.level);
  assert.equal(fixed.incident.severity,'overwhelming');
  assert.ok(r.blocked||r.roster.screenBand==='overwhelming');
  assert.equal(ctx.state.combat,null);
});

test('heavy rain blocks ordinary sight and affects an actual hearing check without double counting fast pace',async t=>{
  const {ctx,depart,service}=setup(t);
  ctx.state.world.schemes=[{id:'rival',status:'pending',resolver:'open-dm',nextDue:at(ctx.state)+40}];
  await depart(480,{pace:'fast',weather:{kind:'heavy rain',ground:'normal',basis:'Water pours off the eaves.'}});
  const mod=ctx.state.character.skills.find(s=>s.id==='perception').modifier;
  const row=journeyContext(ctx.state).passivePerception[0];
  assert.equal(row.ordinarySight,null);
  assert.equal(row.passive,10+mod-5);
  assert.equal(row.hearing,10+mod-10);
  ctx.performed=false;ctx.state.authority.delegateDice=true;
  const check=sense=>{
    ctx.request.command={kind:'action',actionId:'check',skillId:'perception',options:{sense}};
    return service.perform(ctx,{operationId:'listen',actionId:'check',skillId:'perception',basis:'Listen for the ferry.',dc:12});
  };
  assert.throws(()=>check('ordinary-sight'),/obscuration/);
  const result=check('hearing');
  assert.equal(result.roll.mode,'disadvantage');
  assert.equal(result.roll.total,Math.min(...result.roll.faces)+mod);
});

for(const imported of [false,true])test((imported?'imported':'new')+' three weeks of travel match across extra stops and a midpoint save',async t=>{
  async function trial(split){
    const {ctx,depart,service,step,store,wait,draws,food}=setup(t,{imported,faces:Array(42).fill(97)});
    if(imported)ctx.state.supplies={ration_days:24,feed_days:16};
    else ctx.state.character.inventory.find(i=>i.id==='rations').quantity=24;
    const initial=at(ctx.state);
    for(let i=0;i<21;i++){
      if(split)ctx.state.world.schemes=[{id:'ferry',status:'pending',resolver:'open-dm',nextDue:at(ctx.state)+211}];
      const stage=i?await step('advance'):await depart(21*480,{days:21,distanceMiles:504,weather:clear});
      if(split){
        assert.equal(stage.status,'review');
        ctx.state.world.schemes[0].status='resolved';
        await step('advance');
      }
      if(i<20){
        if(i%2===0)ctx.state.scene.restContext='secure';
        await step('camp',{shelter:i%2===0?'secure':'exposed'});
      }
      await wait(960);
      if(split&&i===9){
        ctx.state.revision++;
        service.validateOpenState(ctx.state);
        store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Day ten on the road.'});
        ctx.state=store.load(ctx.id);
        ctx.request=store.beginRequest(ctx.id,{requestId:randomUUID(),expectedRevision:1,input:'Continue.',command:{kind:'chat',conversationVersion:1}});
        ctx.evidence=empty();
      }
    }
    assert.equal(at(ctx.state)-initial,21*1440);
    assert.equal(food(),3);
    assert.equal(draws.length,31);
    if(imported)assert.equal(actorIsPresent(ctx.state,ctx.state.party[0]),false);
    const trip=ctx.state.world.journeys[0];
    return {days:trip.days,arrival:trip.arrived,minutes:trip.totalMinutes,history:ctx.state.world.travelHistory,draws};
  }
  assert.deepEqual(await trial(false),await trial(true));
});

test('the regional engine accounts for every profile and keeps each eligible exact variant reachable',async()=>{
  const {regionalEngine}=await import('../src/ecology-tables.mjs');
  const {profiles,engine}=regionalEngine();
  assert.equal(new Set(profiles.map(r=>r.group)).size,3480);
  for(const category of ['monster','humanoid']){
    const frozen=engine.plan(profiles,{...ecology,region:'Test road',light:'day'},category);
    const audit=engine.auditReachability(frozen);
    assert.equal(audit.profilesAccounted,3809);
    assert.equal(audit.reachability,1);
    assert.ok(audit.eligibleExactProfiles>0);
    const first=engine.pick(frozen,1);
    const example=engine.pick(first.situations,1);
    const revised=engine.plan(profiles,{...ecology,region:'Test road',light:'day',
      recentFamilies:[first.id],recentThemes:[example.theme],recentSituations:[example.label||example.id]},category);
    const refreshed=revised.rows.find(r=>r.id===first.id);
    if(first.situations.rows.some(s=>s.theme!==example.theme))
      assert.ok(!refreshed.situations.rows.some(s=>s.theme===example.theme));
  }
});

const climate=kind=>({kind,ground:'normal',basis:'Surveyed conditions along the exposed ridge.'});
function link(ctx,kind,extra={}){
  const {id,version,toId}=journeyContext(ctx.state).stop;
  return {id,version,toId,kind,...extra};
}
function controlledRolls(f,faces){
  const receipt=f.store.receipt.bind(f.store);
  f.ctx.state.authority.delegateDice=true;
  f.store.receipt=(id,req,key,spec,make)=>receipt(id,req,key,spec,()=>{
    const r=make();
    if(!key.startsWith('dice:open-'))return r;
    const values=faces.splice(0,spec.count);
    assert.equal(values.length,spec.count,'Missing dice for '+spec.originalPurpose);
    assert.ok(values.every(n=>n>0&&n<=spec.sides));
    const raw=spec.mode==='advantage'?Math.max(...values):spec.mode==='disadvantage'?Math.min(...values):values.reduce((a,b)=>a+b,0);
    const total=raw+spec.modifier;
    return {...r,faces:values,total,...(spec.dc===null?{}:{success:total>=spec.dc})};
  });
}
function establishTraveler(actor){
  actor.speed??=30;
  actor.ac??=14;
  actor.hp??={current:21,max:21,temp:0};
  for(const id of ['str','dex','con','int','wis','cha']){
    actor.abilities[id]??=12;
    if(!actor.saves.some(r=>r.id===id))actor.saves.push({id,modifier:1});
  }
}
const wolfGroup={basis:'Forest pack on an open game trail.',sameFamilyMix:false,maxIndividuals:20};
const checkActor=(actorId,protection='none',extra={})=>({travelers:[{actorId,protection,...extra}]});
for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' extreme cold stops on the exact hour through independent reviews, halves only distance left and retains the day check',async t=>{
    const f=setup(t,{imported,faces:[94]});
    const {ctx,actorId,depart,step,food,wait,draws}=f;
    establishTraveler(ctx.state.character);
    const normal=ctx.state.character.speed,start=at(ctx.state);
    controlledRolls(f,[1,1]);
    ctx.state.world.schemes=[{id:'interruption',resolver:'open-dm',status:'pending',nextDue:start+23}];
    const first=await depart(180,{distanceMiles:9,weather:climate('extreme cold')});
    assert.equal(first.status,'review');
    ctx.state.world.schemes=[];
    const one=await step('advance');
    assert.equal(one.minutes,37);
    assert.equal(one.status,'exposure');
    assert.equal(at(ctx.state),start+60);
    const left=food();
    ctx.evidence=empty();
    await assert.rejects(wait(1),/exposure/);
    await assert.rejects(step('exposure',checkActor(actorId,'cold-gear')),/evidence/);
    const saved=await step('exposure',checkActor(actorId));
    assert.equal(saved.exposureResult.results[0].level,1);
    assert.equal(saved.exposureResult.dc,10);
    await assert.rejects(step('exposure',checkActor(actorId)),/each traveler/);
    await step('advance');
    ctx.evidence=empty();
    await step('exposure',checkActor(actorId));
    assert.equal(ctx.state.character.speed,Math.floor(normal/2));
    assert.equal(ctx.state.world.journey.remaining,120);
    assert.equal(journeyView(ctx.state).milesLeft,3);
    ctx.state.character.resistances=['cold'];
    for(let i=3;i<=4;i++){
      assert.equal((await step('advance')).pendingExposure.hour,i);
      ctx.evidence=empty();
      const result=await step('exposure',checkActor(actorId));
      assert.equal(result.exposureResult.results[0].automatic,'cold defense');
      assert.equal(result.completed,i===4);
    }
    assert.equal(at(ctx.state),start+240);
    assert.equal(ctx.state.world.journeys[0].days[0].exposures.length,4);
    assert.equal(food(),left);
    assert.deepEqual(draws,[94]);
  });

  test(label+' extreme heat respects water, player dice ownership, armor and final-hour arrival',async t=>{
    const f=setup(t,{imported,faces:[97]});
    const {ctx,actorId,depart,step,run}=f;
    establishTraveler(ctx.state.character);
    ctx.state.character.inventory.push({id:'hauberk',name:'Chain Mail',quantity:1,equipped:true,armorCategory:'heavy'});
    ctx.state.authority.delegateDice=false;
    await depart(120,{weather:climate('extreme heat')});
    ctx.evidence=empty();
    await run({kind:'discovery',subject:'fact',id:'spring',certainty:'observed',text:'We had drinking water at the first spring.'});
    const first=await step('exposure',checkActor(actorId,'water',{factId:'spring'}));
    assert.equal(first.exposureResult.results[0].save,null);
    await step('advance');
    ctx.evidence=empty();
    assert.equal(ctx.state.world.journey.remaining,0);
    await assert.rejects(step('exposure',checkActor(actorId)),e=>e.code==='PLAYER_ROLL_REQUIRED'&&e.details.count===2&&e.details.dc===6);
    assert.equal(ctx.state.world.journey.days[0].exposures.length,1);
    controlledRolls(f,[19,2]);
    const result=await step('exposure',checkActor(actorId));
    assert.equal(result.completed,true);
    const roll=result.exposureResult.results[0].save;
    assert.equal(roll.mode,'disadvantage');
    assert.equal(roll.total,2+roll.modifier);
  });

  test(label+' a regional hazard binds actual attempts, fall damage, temporary HP, prone and avoidance',async t=>{
    for(const avoid of [true,false]){
      const f=setup(t,{imported,faces:[13,65,2]});
      const {ctx,depart,step,actorId,observed,run}=f;
      establishTraveler(ctx.state.character);
      const hp=ctx.state.character.hp.current;
      ctx.state.character.hp.temp=1;
      controlledRolls(f,avoid?[]:[2,2]);
      await depart(480,{ecology,weather:climate('rain')});
      ctx.evidence=empty();
      const plan={type:'fall',feet:25,actorIds:[actorId]};
      const opened=await step('hazard',{plan});
      const subjectId=opened.incident.hazard.id;
      ctx.evidence=empty();
      await assert.rejects(step('hazard',{plan}),/one actual/);
      const unrelated=await observed();
      await assert.rejects(step('resolve',{eventId:unrelated}),/hazard/);
      await assert.rejects(step('face',{eventIds:[unrelated]}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
      await run({kind:'attempt',actorId,subjectId,journeyOutcome:link(ctx,'hazard-response'),outcome:avoid?'succeeded':'failed',description:'Take the detour around the washout.'});
      const result=await step('face',{eventIds:[ctx.state.world.events.at(-1).id]});
      assert.equal(result.status,'paused');
      assert.equal(ctx.state.character.hp.current,hp-(avoid?0:3));
      assert.equal(ctx.state.character.conditions.includes('prone'),!avoid);
      assert.equal(ctx.state.world.journey.days[0].incident.hazard.results[0].avoided,avoid);
      assert.equal((await step('advance')).completed,true);
    }
  });

  test(label+' level-based hostile wolf roster creates private sourced actors, then real initiative and bite',async t=>{
    const {regionalEngine}=await import('../src/ecology-tables.mjs');
    const {startLocalEncounter}=await import('../src/local-combat.mjs');
    const {engine,profiles}=regionalEngine();
    const family=engine.plan(profiles,{...ecology,light:'day',region:'East road'},'monster').rows.find(r=>r.id==='wolf|mm');
    for(const [level,size] of [[1,1],[3,2],[5,4]]){
      const f=setup(t,{imported,faces:[1,15,family.from,4,40,1,1,1,1,1]});
      const {ctx,actorId,depart,step,observed,service,store,run}=f;
      establishTraveler(ctx.state.character);
      const hero=ctx.state.character;
      hero.level=level;
      hero.hp={current:40,max:40,temp:0};
      hero.ac=12;
      await depart(480,{ecology});
      ctx.evidence=empty();
      const result=await step('hostile',{eventId:await observed('failed'),grouping:wolfGroup});
      const regional=result.incident.regional;
      assert.equal(regional.roster.screenBand,'serious');
      assert.equal(regional.party.members[0].level,level);
      assert.equal(regional.roster.budget.count,size);
      assert.equal(regional.binding.status,'ready');
      assert.equal(regional.roster.mechanicsPending,false);
      const ids=regional.binding.actorIds;
      assert.equal(ids.length,size);
      const wolves=ids.map(id=>ctx.state.world.actors.find(a=>a.id===id));
      for(const w of wolves){
        assert.equal(w.ac,13);
        assert.equal(w.hp.current,11);
        assert.equal(w.speed,40);
        assert.equal(w.attacks[0].attackBonus,4);
        assert.equal(w.sourceReferences[0].key,'monsters/wolf');
        assert.ok(actorIsPresent(ctx.state,w));
        assert.ok(!ctx.state.known.actors.some(a=>a.id===w.id));
      }
      if(level===1){
        ctx.state.revision++;
        store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Movement in the forest.'});
        const view=service.openCampaign(ctx.id);
        assert.ok(!JSON.stringify(view).includes('monsters/wolf'));
        assert.ok(!JSON.stringify(view).includes(ids[0]));
        const loaded=store.load(ctx.id);
        assert.equal(loaded.world.actors.find(a=>a.id===ids[0]).hp.max,11);
        continue;
      }
      if(level!==3)continue;
      await assert.rejects(step('creatures'),/pending regional/);
      const args={operationId:'wolves-arrive',encounterId:'wolves',name:'A confrontation',triggerActorId:ids[0],triggerKind:'npc',
        participants:[{actorId,side:'ally',x:2,y:2},...ids.map((id,n)=>({actorId:id,side:'hostile',x:1+n,y:1}))],
        gridWidth:8,gridHeight:8,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis:'The observed wolves close in.',sourceRefs:[]};
      await assert.rejects(startLocalEncounter(service,ctx,args),/Disclose/);
      for(const id of ids)await run({kind:'discovery',subject:'actor',id,certainty:'observed'});
      await assert.rejects(startLocalEncounter(service,ctx,{...args,participants:args.participants.slice(0,2)}),/resizing/);
      controlledRolls(f,[1,20,2,3,16,2,3,1]);
      await startLocalEncounter(service,ctx,args);
      const turn=service.npcTurn(ctx,{actorId:ids[0],targetId:actorId,operationId:'bite',action:'attack',basis:'Attacking prey'});
      assert.equal(turn.attack.mode,'advantage');
      assert.equal(turn.damage,7);
      assert.equal(turn.proneSave.dc,11);
      assert.ok(ctx.state.character.conditions.includes('prone'));
      for(const id of ids)service.damage(ctx,'defeat',ctx.state.world.actors.find(a=>a.id===id),11,'force');
      service.maybeEndCombat(ctx.state,ctx);
      const end=ctx.state.world.events.at(-1);
      assert.equal(end.kind,'combat-end');
      assert.equal((await step('resolve',{eventId:end.id})).status,'paused');
    }
  });
}

test('mixed-level travelers retain separate actual saves, protections and recovery after a long rest',async t=>{
  const {changeExhaustion,exhaustion,gainHitPoints,gainSpeed}=await import('../src/travel-exposure.mjs');
  const f=setup(t,{faces:[95]});
  const {service,ctx,actorId,step,depart,run}=f;
  const a=ctx.state.character;
  const companion={...copy(a),level:3,name:'Ann',id:'ann',locationId:sceneLocationId(ctx.state),resistances:['cold']};
  ctx.state.party.push(companion);
  ctx.state.known.actors.push({id:'ann',name:'Ann'});
  const normal=a.speed,max=a.hp.max;
  controlledRolls(f,[1,7,3,5,6]);
  await depart(60,{weather:climate('extreme cold')},[actorId,'ann']);
  ctx.evidence=empty();
  const hour=await step('exposure',{travelers:[{actorId:'ann',protection:'none'},{actorId,protection:'none'}]});
  assert.deepEqual(hour.exposureResult.results.map(r=>r.level),[1,0]);
  assert.equal(service.draw(ctx,'sight','check-perception',{actorId,sides:20,ability:'wis'}).mode,'disadvantage');
  for(let i=2;i<=4;i++)changeExhaustion(service,ctx.state,a,1);
  assert.equal(service.draw(ctx,'save','weather-save',{actorId,sides:20,ability:'con'}).mode,'disadvantage');
  assert.equal(a.hp.max,Math.floor(max/2));
  gainHitPoints(a,4);gainSpeed(a,10);
  assert.equal(a.hp.max,Math.floor((max+4)/2));
  assert.equal(a.speed,Math.floor((normal+10)/2));
  ctx.state.scene.safeLongRest=true;
  ctx.state.rules.homebrew={};
  await run({kind:'discovery',subject:'fact',id:'meal',text:'Had supper and drank fresh water at the inn.',certainty:'observed'});
  service.rest(ctx,'long',{actionId:'long-rest',options:{nourishment:{[actorId]:'meal'}}});
  assert.equal(exhaustion(a),3);
  assert.equal(a.hp.max,max+4);
  assert.equal(a.hp.current,max+4);
  changeExhaustion(service,ctx.state,a,-1);
  changeExhaustion(service,ctx.state,a,-1);
  assert.equal(a.speed,normal+10);
  changeExhaustion(service,ctx.state,a,-1);
  assert.equal(exhaustion(a),0);
});

test('exhaustion prevents travel at level five and kills at six',async t=>{
  const {changeExhaustion}=await import('../src/travel-exposure.mjs');
  const {ctx,service,depart}=setup(t);
  for(let i=0;i<5;i++)changeExhaustion(service,ctx.state,ctx.state.character,1);
  assert.equal(ctx.state.character.speed,0);
  await assert.rejects(depart(),/able to continue/);
  changeExhaustion(service,ctx.state,ctx.state.character,1);
  assert.equal(ctx.state.character.dead,true);
  assert.equal(ctx.state.character.hp.current,0);
});

for(const imported of [false,true])test((imported?'imported':'new')+' sourced hazard freezes a real DC, applies half then resistance, never recharges the day',async t=>{
  const f=setup(t,{imported,faces:[1,60]});
  const {ctx,service,depart,step,run,actorId,food}=f;
  establishTraveler(ctx.state.character);
  ctx.state.character.resistances=['bludgeoning'];
  const before=ctx.state.character.hp.current;
  controlledRolls(f,[20,4,5]);
  await depart();
  const left=food();
  ctx.evidence=empty();
  const plan={type:'save',actorIds:[actorId],ability:'dex',dc:10,damage:{type:'bludgeoning',count:2,sides:6},onSave:'half'};
  await assert.rejects(step('hazard',{plan}),/verified hazard/);
  const {id,version}=ctx.state.world.journey;
  ctx.evidence.sources=[{id:'trail-guide'}];
  const prepared=await executeDMAdjudication(service,ctx,'record_fiction',{operationId:'rock-fall',
    basis:'A rockslide near the marked bend. The survey lists the check and damage.',sourceRefs:['trail-guide'],
    eventJson:JSON.stringify({kind:'journey',id,version,action:'hazard',plan})});
  ctx.evidence=empty();
  await run({kind:'attempt',actorId,subjectId:prepared.incident.hazard.id,journeyOutcome:link(ctx,'hazard-response'),description:'Miss the protected side of the trail.',outcome:'failed'});
  await step('face',{eventIds:[ctx.state.world.events.at(-1).id]});
  const h=ctx.state.world.journey.days[0].incident.hazard;
  assert.equal(h.results[0].save.success,true);
  assert.equal(h.results[0].impact.damage,2);
  assert.equal(ctx.state.character.hp.current,before-2);
  assert.equal(food(),left);
  await assert.rejects(step('face',{eventIds:[]}),/pending hazard/);
});

test('licensed regional coverage requires exact source, CR and single AC, with no partial spawn',async()=>{
  const {regionalEngine}=await import('../src/ecology-tables.mjs');
  const {materializeRegional}=await import('../src/regional-creatures.mjs');
  const check=rows=>{
    const state={character:{},party:[],world:{actors:[]},scene:{id:'woods'}};
    const regional={roster:{mechanicsPending:true,roster:rows.map(r=>({...r,count:1}))}};
    materializeRegional(state,{id:'trip',days:[{}],incident:{regional}});
    assert.equal(regional.roster.mechanicsPending,state.world.actors.length===0);
    return state.world.actors;
  };
  for(const r of [{ref:'Wolf|MM',cr:'1'},{ref:'Wolf|Other',cr:'1/4'},{ref:'Mage|MM',cr:'6'}])
    assert.equal(check([{ref:'Wolf|MM',cr:'1/4'},r]).length,0);
  const all=regionalEngine().profiles.flatMap(r=>check([r]));
  assert.equal(all.length,307);
  assert.equal(all.filter(a=>a.attacks.length&&!a.specialTurn).length,119);
  assert.equal(all.filter(a=>a.multiattack).length,42);
  assert.equal(all.find(a=>a.regionalRef==='Grick|MM').multiattack,undefined);
  for(const a of all){
    assert.ok(a.hp.max>0&&a.ac>=1&&Number.isInteger(a.speed));
    assert.equal(a.saves.length,6);
    for(const save of a.saves)assert.ok(Number.isSafeInteger(save.modifier));
    assert.deepEqual(JSON.parse(JSON.stringify(a)),a);
  }
});

for(const imported of [false,true])test((imported?'imported':'new')+' shelter and exposure waits preserve the interrupted encounter, distance and elapsed minutes',async t=>{
  const f=setup(t,{imported,faces:[1,95]});
  const {ctx,actorId,step,wait,depart,run,resolve,food}=f;
  const start=at(ctx.state);
  ctx.state.character.resistances=['cold'];
  const result=await depart(90,{weather:climate('extreme cold')});
  assert.equal(result.minutes,45);
  const left=food();
  ctx.evidence=empty();
  await assert.rejects(wait(16),/15 minutes/);
  assert.equal((await wait(15)).pendingExposure.hour,1);
  ctx.evidence=empty();
  await assert.rejects(resolve(),/pending weather/);
  assert.equal((await step('exposure',checkActor(actorId))).status,'encounter');
  ctx.evidence=empty();
  await run({kind:'discovery',subject:'fact',id:'roof',text:'Sheltered for the wait in a warm hut.',certainty:'observed'});
  const pause=await run({kind:'time',description:'Stay warm indoors until the visitor speaks.',shelterFactId:'roof',minutes:90});
  assert.equal(pause.pendingExposure,undefined);
  assert.equal(ctx.state.world.journey.remaining,45);
  await resolve();
  assert.equal((await step('advance')).completed,true);
  assert.equal(at(ctx.state),start+195);
  assert.equal(food(),left);
  assert.equal(ctx.state.world.journeys[0].days[0].outsideMinutes,15);
});

test('V uses the actual imported Constitution modifier and mixed-level planning counts only participants',async t=>{
  const {importedV}=await import('./fixtures/source-level.mjs');
  const {freezeGrouping}=await import('../src/regional-travel.mjs');
  const f=setup(t,{imported:true,faces:[100]});
  const {ctx,step,depart,actorId}=f;
  const v=importedV().character;
  assert.equal(v.id,actorId);
  ctx.state.character=v;
  const mirror=v.inventory.find(item=>item.id==='source-item-v-rations-1-day');
  if(mirror)mirror.quantity=12;
  const trip={actorIds:[v.id,'local-ally'],incident:{regional:{requiresRoster:true}}};
  ctx.state.party.push({id:'local-ally',level:2,locationId:'ridge'});
  freezeGrouping(ctx.state,trip,wolfGroup);
  assert.deepEqual(trip.incident.regional.party,{participants:2,vLevel:v.level,members:[{id:v.id,level:v.level},{id:'local-ally',level:2}]});
  controlledRolls(f,[16]);
  await depart(60,{weather:climate('extreme cold')});
  ctx.evidence=empty();
  const exposure=await step('exposure',checkActor(actorId));
  const save=exposure.exposureResult.results[0].save;
  assert.equal(save.modifier,v.saves.find(s=>s.id==='con').modifier);
  assert.equal(save.total,16+save.modifier);
  assert.equal(exposure.completed,true);
});

for(const imported of [false,true])test((imported?'imported':'new')+' an exposure pause survives separate-profile export and import with no early arrival',async t=>{
  const {ctx,store,service,depart}=setup(t,{imported,faces:[81]});
  await depart(60,{weather:climate('extreme heat')});
  ctx.state.revision++;
  store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'You reach the hour mark.'});
  const path=join(store.directory,'heat.sdndsave');
  store.exportCampaign(ctx.id,path);
  const restored=new CampaignStore(join(store.directory,'heat-profile'));
  t.after(()=>restored.close());
  const other=restored.importCampaign(path,{validateState:s=>service.validateImport(s)});
  const saved=restored.load(other.id);
  assert.equal(saved.world.journey.status,'exposure');
  assert.equal(saved.world.journey.remaining,0);
  assert.equal(saved.world.journey.arrived,undefined);
  assert.equal(journeyContext(saved).pendingExposure.hour,1);
  assert.equal(saved.world.journey.version,ctx.state.world.journey.version);
  assert.deepEqual(saved.world.journey.days[0].supplies,ctx.state.world.journey.days[0].supplies);
  restored.close();
});

async function reviewInterruption(t,imported,kind){
  const {regionalEngine}=await import('../src/ecology-tables.mjs');
  const {engine,profiles}=regionalEngine();
  const family=engine.plan(profiles,{...ecology,light:'day',region:'East road'},'monster').rows.find(r=>r.id==='wolf|mm');
  const f=setup(t,{imported,faces:kind==='wolves'?[1,15,family.from,4,40,1,1,1,1,1]:kind==='hazard'?[13,65,2]:[98]});
  if(kind==='wolves'){
    f.ctx.state.character.level=3;
    await f.depart(480,{ecology});
    f.ctx.evidence=empty();
    const result=await f.step('hostile',{eventId:await f.observed('failed'),grouping:wolfGroup});
    assert.equal(result.incident.regional.binding.actorIds.length,2);
  }else if(kind==='hazard'){
    await f.depart(480,{ecology,weather:climate('rain')});
    assert.equal(f.ctx.state.world.journey.incident.category,'hazard');
  }else{
    await f.depart(480,{weather:{...climate('storm'),ground:'blocked'}});
    assert.equal(f.ctx.state.world.journey.status,'blocked');
  }
  f.ctx.evidence=empty();
  return f;
}

for(const imported of [false,true])for(const kind of ['wolves','hazard','closure']){
  test('Alpha 8 bootlaces regression / '+(imported?'imported':'new')+' / '+kind,async t=>{
    const {ctx,run,step,actorId,draws}=await reviewInterruption(t,imported,kind);
    await run({kind:'attempt',actorId,description:'I check my bootlaces.',outcome:'succeeded'});
    const eventId=ctx.state.world.events.at(-1).id;
    const baseline=copy([ctx.state,ctx.evidence,draws]);
    await assert.rejects(kind==='closure'?step('reopen',{eventId,change:{weather:clear}}):step('resolve',{eventId}),
      {code:'JOURNEY_EVIDENCE_REQUIRED'});
    assert.deepEqual([ctx.state,ctx.evidence,draws],baseline);
    await assert.rejects(step('advance'),/interruption/);
  });
}

for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' only a current, public and unspent successful detour can bypass the actual pack',async t=>{
    const {ctx,step,run,actorId,observed,draws}=await reviewInterruption(t,imported,'wolves');
    const subjectId=journeyContext(ctx.state).stop.id;
    const journeyOutcome=link(ctx,'detour');
    const attempt={kind:'attempt',actorId,subjectId,journeyOutcome,outcome:'succeeded',description:'Get the group safely around the stalking wolves.'};
    const denied={code:'JOURNEY_EVIDENCE_REQUIRED'};
    for(const edit of [{outcome:'failed'},{subjectId:actorId},{journeyOutcome:{...journeyOutcome,id:'somewhere'}},
      {journeyOutcome:{...journeyOutcome,version:1}},{journeyOutcome:{...journeyOutcome,toId:'other'}}]){
      await assert.rejects(run({...attempt,...edit}),denied);
    }
    await run({kind:'attempt',actorId,subjectId:actorId,outcome:'succeeded',description:'I check my bootlaces.'});
    await assert.rejects(step('resolve',{eventId:ctx.state.world.events.at(-1).id}),denied);
    const eventId=await observed();
    const saved=copy(ctx.state);
    for(const change of [{usedByJourney:{id:subjectId}},{privateToDM:true},{preparationOnly:true},{locationId:'home'},{outcome:'failed'},{journeyOutcome:{...journeyOutcome,version:1}}]){
      Object.assign(ctx.state.world.events.at(-1),change);
      const before=copy([ctx.state,ctx.evidence,draws]);
      await assert.rejects(step('resolve',{eventId}),denied);
      assert.deepEqual([ctx.state,ctx.evidence,draws],before);
      ctx.state=copy(saved);
    }
    assert.equal((await step('resolve',{eventId})).status,'paused');
    assert.equal(ctx.state.world.events.find(e=>e.id===eventId).usedByJourney.action,'resolve');
    await assert.rejects(step('resolve',{eventId}));
    assert.equal((await step('advance')).completed,true);
  });

  test(label+' observed clearance is tied to the closed route, actual change and single resumed departure',async t=>{
    const {ctx,run,step,draws}=await reviewInterruption(t,imported,'closure');
    const change={weather:clear};
    const event={kind:'discovery',id:'road-open',subject:'fact',text:'The storm is over. The road to the ridge is firm and open.',
      certainty:'observed',journeyOutcome:link(ctx,'observed-clear',{change})};
    await assert.rejects(run({...event,certainty:'reported'}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
    await run(event);
    const eventId=ctx.state.world.events.at(-1).id;
    await assert.rejects(step('reopen',{eventId,change:{weather:climate('fog')}}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
    assert.deepEqual(draws,[]);
    assert.equal((await step('reopen',{eventId,change})).completed,true);
    assert.deepEqual(draws,[98]);
    await assert.rejects(step('reopen',{eventId,change}));
  });

  test(label+' passage requires the approached speaker and an actual grant, unrelated dialogue cannot settle a stop',async t=>{
    const {ctx,step,depart,run,actorId}=setup(t,{imported,faces:[8,82]});
    await depart();
    ctx.evidence=empty();
    for(const id of ['guide','porter'])await run({kind:'actor',id,name:id,localFiction:true,description:'A traveler at the crossing.',visible:true,locationId:sceneLocationId(ctx.state)});
    await run({kind:'attempt',actorId,subjectId:'guide',description:'Ask the guide for safe passage.',outcome:'succeeded',journeyOutcome:link(ctx,'parley')});
    const requestEventId=ctx.state.world.events.at(-1).id;
    const grant={kind:'dialogue',speakerId:'guide',audienceIds:[actorId],statement:'I will let you and your companions pass.'};
    await run({...grant,statement:'The sun is high.'});
    await assert.rejects(step('resolve',{eventId:ctx.state.world.events.at(-1).id}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
    grant.journeyOutcome=link(ctx,'passage',{requestEventId});
    await assert.rejects(run({...grant,speakerId:'porter'}),{code:'JOURNEY_EVIDENCE_REQUIRED'});
    await run(grant);
    assert.equal((await step('resolve',{eventId:ctx.state.world.events.at(-1).id})).status,'paused');
    assert.equal(ctx.state.world.events.find(r=>r.id===requestEventId).usedByJourney.action,'resolve');
  });

  test(label+' pending mixed roster survives restart, requires verified matching pages and binds exactly once',async t=>{
    const {lookup2014}=await import('../src/srd-2014.mjs');
    const {materializeRegional}=await import('../src/regional-creatures.mjs');
    const {ctx,step,depart,store,draws}=setup(t,{imported,faces:[1,15]});
    await depart();
    ctx.evidence=empty();
    const trip=ctx.state.world.journey;
    const rows=[{ref:'Wolf|MM',cr:'1/4',count:2},{ref:'Mage|MM',cr:'6',count:1},{ref:'Druid|MM',cr:'2',count:1}];
    const r=trip.incident.regional={requiresRoster:true,roster:{roster:copy(rows),mechanicsPending:true}};
    materializeRegional(ctx.state,trip);
    assert.equal(r.binding.status,'source-required');
    assert.equal(r.binding.required[0].key,'monsters/mage');
    assert.deepEqual(r.binding.actorIds,[]);
    ctx.state.revision++;
    store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Travelers wait by the ford.'});
    ctx.state=store.load(ctx.id);
    ctx.request=store.beginRequest(ctx.id,{requestId:randomUUID(),expectedRevision:1,input:'Identify the group.',command:{kind:'chat',conversationVersion:1}});
    ctx.evidence=empty();
    const sources=[{ref:'Mage|MM',key:'monsters/mage',armor:'base'},{ref:'Druid|MM',key:'monsters/druid',armor:'base'}];
    const before=copy(ctx.state);
    await assert.rejects(step('creatures',{sources}),{code:'SOURCE_REQUIRED'});
    ctx.evidence.sources.push(...lookup2014({query:'mage',key:sources[0].key}).sourceReferences);
    await assert.rejects(step('creatures',{sources:sources.slice(0,1)}),{code:'SOURCE_REQUIRED'});
    await assert.rejects(step('creatures',{sources}),{code:'SOURCE_REQUIRED'});
    ctx.evidence.sources.push(...lookup2014({query:'druid',key:sources[1].key}).sourceReferences);
    await assert.rejects(step('creatures',{sources:[sources[0],{...sources[1],key:'monsters/mage'}]}),{code:'SOURCE_REQUIRED'});
    assert.deepEqual(ctx.state,before);
    const ready=await step('creatures',{sources});
    assert.equal(ready.incident.regional.binding.status,'ready');
    assert.deepEqual(ready.incident.regional.roster.roster,rows);
    const actors=ctx.state.world.actors.filter(a=>a.regionalRef);
    assert.deepEqual(actors.map(a=>a.ac),[13,13,12,11]);
    assert.ok(actors.every(a=>!a.visible));
    const after=copy(ctx.state);
    await assert.rejects(step('creatures',{sources}),/pending regional/);
    assert.deepEqual(ctx.state,after);
    assert.deepEqual(draws,[1,15]);
  });
}

for(const imported of [false,true])for(const kind of ['hazard','wolves','closure']){
  test('restored ordinary chat / '+(imported?'imported':'new')+' / '+kind,async t=>{
    const {WorldRepository}=await import('../src/world-retrieval.mjs');
    const {ctx,store,actorId,service}=await reviewInterruption(t,imported,kind);
    // Alpha 8 events are kept as written. A previously accepted incidental
    // attempt has no typed settlement and cannot be promoted by a later turn.
    const oldId='old:boots';
    ctx.state.world.events.push({id:oldId,kind:'attempt',summary:'Check my bootlaces.',locationId:sceneLocationId(ctx.state),actorId,outcome:'succeeded',at:copy(ctx.state.clock)});
    ctx.state.revision++;
    const question='The road ahead is interrupted. What do you do?';
    ctx.state.pendingDecision=question;
    store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:question});
    const path=join(store.directory,'before.sdndsave');
    store.exportCampaign(ctx.id,path);
    const {id}=store.importCampaign(path,{validateState:s=>service.validateImport(s)});
    const before=store.load(id);
    const {stop}=journeyContext(before);
    const closed=kind==='closure',change={weather:clear};
    const journey={kind:'journey',id:before.world.journey.id,version:stop.version,action:closed?'reopen':'resolve',...(closed?{change}:{})};
    const msg=closed?'I check the storm has passed, then follow the reopened road to the ridge.':'I lead the group safely around the interruption on the side path.';
    const journeyOutcome={id:stop.id,version:stop.version,toId:stop.toId,kind:closed?'observed-clear':'detour',...(closed?{change}:{})};
    const responseEvent=closed?{kind:'discovery',id:'road-clear',subject:'fact',text:'The storm has passed and the road is open.',certainty:'observed',journeyOutcome}:
      {kind:'attempt',actorId,subjectId:stop.id,outcome:'succeeded',description:msg,journeyOutcome};
    const call=(name,args)=>({id:randomUUID(),name,namespace:'game',arguments:args});
    const fiction=(operationId,event)=>call('record_fiction',{operationId,basis:'Observed travel situation and actual response.',sourceRefs:[],eventJson:JSON.stringify(event)});
    const replies=[],reviews=[];
    const provider={async respond(request){
      let next;
      if(request.tools?.length===1&&request.tools[0].name==='review_player_authority'){
        const input=JSON.parse(request.input[0].content);
        reviews.push(input.proposedOperation);
        next=[call('review_player_authority',{decision:'authorized',playerQuote:input.currentPlayerMessage,previousQuestionQuote:null,
          finding:'The chosen detour or road check is explicit.',clarification:null})];
      }else next=replies.shift();
      assert.ok(next,'Unexpected extra provider request');
      const calls=Array.isArray(next)?next:[],text=calls.length?'':next;
      return {id:randomUUID(),toolCalls:calls,text,output:calls.length?calls.map(c=>({type:'function_call',call_id:c.id,namespace:c.namespace,name:c.name,arguments:JSON.stringify(c.arguments)})):
        [{type:'message',role:'assistant',content:[{type:'output_text',text}]}]};
    }};
    const game=new GameService({store,content:loadBundledContent(),provider,model:'offline-authority',conversationMode:'open',
      worldRepository:new WorldRepository({cacheDir:join(store.directory,'cache'),fetchImpl:async()=>{throw Error('Offline');}})});
    const submit=(requestId,input)=>game.submit({campaignId:id,requestId,input,expectedRevision:before.revision});
    replies.push([fiction('irrelevant',{...journey,eventId:oldId})],'The interruption remains. What do you do?');
    await submit('bad-proof','Are my bootlaces tied?');
    assert.deepEqual(store.load(id),before);
    assert.equal(reviews.length,0);
    replies.push([fiction('respond',responseEvent),fiction('settle',{...journey,eventId:'good-proof:respond'}),
      call('finish_turn',{changed:true,pendingDecision:'What do you do next?'})],closed?'You reach the ridge.':'The party takes the side path.');
    await submit('good-proof',msg);
    const after=store.load(id);
    assert.equal(after.revision,before.revision+1);
    assert.equal(after.world.journey?.status,closed?undefined:'paused');
    assert.ok(reviews.some(r=>r.kind==='travel'&&r.changes.observed.id==='good-proof:respond'));
    assert.equal(after.world.events.filter(e=>e.id==='good-proof:respond'&&e.usedByJourney).length,1);
    assert.equal(replies.length,0);
  });
}

for(const imported of [false,true])for(const report of [false,true]){
  test('combined return / '+(imported?'imported':'new')+' / '+(report?'requested decision':'quiet'),async t=>{
    const requestId=randomUUID(),secondId=randomUUID();
    async function trip(split){
      const {ctx,service,store,from,actorId,run,step,depart,wait,draws,food}=setup(t,{imported,requestId,purseCp:100,faces:Array(45).fill(97)});
      const start=at(ctx.state),day=1440,first=ctx.state.clock.day;
      const ref='fixture/quay-ledger';
      const source=()=>ctx.evidence.sources.push({path:ref});
      source();
      const act=(id,e)=>run(e,id,[ref]);
      const deliver=(operationId,effects)=>executeDMAdjudication(service,ctx,'apply_effects',{operationId,
        effectsJson:JSON.stringify({actorId,budget:'none',effects}),sourceRefs:[ref],basis:'Deliver the signed glass order to the named receiver for two silver.'});
      const runner=()=>ctx.state.world.actors.find(a=>a.id==='runner');
      const copper=({currency:p})=>100*p.gp+10*p.sp+p.cp;
      const openingCash=copper(ctx.state.character);
      const last=()=>ctx.state.world.events.at(-1).id;
      const known=ctx.state.known.locations;
      if(!known.some(l=>l.id===from))known.push({id:from,name:'Home port'});
      if(imported){
        ctx.state.supplies={ration_days:24,feed_days:16};
        const d=ctx.state.campaignDomains;
        d.estates.A={id:'A',cashCp:700,obligations:{rent:{balanceCp:90}},liabilitiesCp:90,
          review:{previous:'prior',closedThroughDay:first-1,nextCheck:'D'+(first+1)+'T00:00'}};
        d.marketReviews.shop={id:'shop',nextDay:first+1,previous:'prior',raw:{}};
      }else ctx.state.character.inventory.find(i=>i.id==='rations').quantity=24;
      const companion=imported?'mara':'volunteer';
      for(const id of ['bidder','runner',...imported?[]:[companion,'grower']])
        await act('create-'+id,{kind:'actor',id,locationId:id==='runner'?'ridge':from,name:'Quay '+id,
          visible:id!=='runner',localFiction:true,description:'A local worker.'});
      const speech=(speakerId,to,statement,options={})=>({kind:'dialogue',speakerId,statement,audienceIds:[to],...options});
      await act('runner-funds',{kind:'actor_stats',actorId:'runner',currency:{gp:0,sp:2,cp:0}});
      await act('signed',{kind:'item',id:'sealed-order',name:'Signed glass order',description:'Payment of two silver on delivery to the ridge.',
        locationId:from,quantity:1,localFiction:true});
      await act('inspect',{kind:'discovery',subject:'item',id:'sealed-order'});
      await deliver('carry',[{kind:'pickup',objectId:'sealed-order',quantity:1,before:1,toId:actorId}]);
      await act('stock-price',{kind:'relationship',fromId:'bidder',toId:actorId,public:true,
        disposition:'One pane at this price while you are here.',agreement:{kind:'trade',quantity:1,amountCp:25,itemId:'pane'}});
      assert.equal(ctx.state.world.localAgreements['bidder:trade'].amountCp,25);
      if(!imported){
        await act('sheet',{kind:'actor_stats',actorId:companion,hp:{current:8,max:8},ac:11,speed:30,
          abilities:{str:10,dex:12,con:10,int:13,wis:12,cha:10}});
        await act('join',speech(companion,actorId,'I can help you here.',{companion:'join'}));
        await act('farm',{kind:'undertaking',id:'orchard',actorId:'grower',scope:'local',sector:'estate',
          name:'Fruit stall',goal:'Fill the shelves',constraint:'Limited space',steps:2,effort:2,nextDue:start+7*day+60,
          business:{product:'Apples',unitCp:20,outputPerDay:1,capacity:8,wagesCp:2,upkeepCp:1,taxBps:500}});
      }
      const job={kind:'quest',id:'bales',title:'Unload bales',description:'Work on the quay.',terms:'One silver.',
        offererId:'bidder',status:'offered'};
      await act('offer',job);
      await act('refuse',{kind:'quest',id:job.id,status:'declined',expectedStatus:'offered'});
      await act('quote',{...job,id:'order',title:'Carry a signed order',description:'Take this order to the ridge.',terms:'Two silver if accepted before the next bid.'});
      const task={kind:'undertaking',id:'rival',actorId:'bidder',name:'Place another bid',scope:'local',sector:'economic',
        storyId:'order',onCompletion:'withdraw',steps:1,effort:1,goal:'Move goods',constraint:'One route',triggerId:last(),
        nextDue:start+3*day+40,plan:{means:'One clerk',knowledge:'Knows local buyers',participants:[],intervalMinutes:60,wakeOn:['dialogue']}};
      await act('bid',task);
      await act('tip',speech('bidder',companion,'Your tide book is in the stacks.'));
      await act('search',{kind:'undertaking',id:'book',actorId:companion,scope:'companion',sector:'personal',
        goal:'Recover the book',constraint:'Only one reader',steps:1,effort:1,name:'Tide book',plan:task.plan,
        triggerId:last(),nextDue:start+12*day+90});
      const reviews=[],rests=[];
      let development;
      const handle=async()=>{
        const due=service.dueSchemes(ctx.state)[0];
        assert.equal(due.nextDue,at(ctx.state));
        assert.equal(simulationStatus(ctx.state).nextReview,due.nextDue);
        const again=due.id==='orchard'&&due.nextDue===start+7*day+60;
        const r=await act('review-'+due.id+'-'+due.nextDue,{kind:'review',id:due.id,action:'attempt',
          expectedNextDue:due.nextDue,nextDue:again?start+18*day+60:null});
        reviews.push([due.id,due.nextDue,r.eventId]);
        if(due.id==='book')development=r.eventId;
        if(due.id==='rival'){
          assert.equal(r.withdrawnOffer,'order');
          await act('note',{kind:'news',id:'orders',sourceEventId:r.eventId,speakerId:'bidder',locationId:from,
            channel:'dispatch',arcQuestId:'order',statement:'The second crew took the order.'});
          await act('post',{kind:'dispatch',id:'mail',newsId:'orders',recipientId:'runner',mode:'road',minutes:2*day});
        }
      };
      const pause=async minutes=>{
        if(split){await wait(31);minutes-=31;}
        await wait(minutes);
      };
      for(let i=0;i<21;i++){
        assert.equal(at(ctx.state),start+i*day);
        if(i===0)await depart(10*480,{days:10,distanceMiles:240,weather:clear});
        else if(i===10)await act('back',{kind:'travel',fromId:'ridge',toId:from,minutes:11*480,actorIds:[actorId],
          description:'Return home along the east road.',journey:{...plan,days:11,distanceMiles:264,weather:clear}});
        else await step('advance');
        while(ctx.state.world.journey?.status==='review'){await handle();await step('advance');}
        assert.equal(at(ctx.state),start+i*day+480);
        assert.equal(ctx.state.world.localAgreements['bidder:trade'],undefined);
        if(ctx.state.world.journey){
          const secure=i%2===0;
          if(secure)ctx.state.scene.restContext='secure';
          await step('camp',{shelter:secure?'secure':'exposed'});
        }
        if(i===9){
          assert.equal(ctx.state.known.quests.find(q=>q.id==='order').status,'offered');
          await act('arrive',{kind:'discovery',subject:'actor',id:'runner'});
          const pay={kind:'currency',fromId:'runner',toId:actorId,amountCp:20,beforeCp:20};
          const handoff={kind:'transfer',itemId:'sealed-order-carried',fromId:actorId,toId:'runner',quantity:1,before:1};
          await act('fee',{kind:'relationship',fromId:'runner',toId:actorId,public:true,
            disposition:'Two silver for the delivered glass order.',agreement:{kind:'exchange',amountCp:20}});
          await deliver('handoff',[handoff,pay]);
          await assert.rejects(deliver('duplicate',[handoff,pay]),{code:'STALE_RESOURCE'});
          await act('brief',{kind:'briefing',id:'orders',speakerId:'runner'});
          assert.equal(ctx.state.known.quests.find(q=>q.id==='order').status,'withdrawn');
        }
        await pause(300);
        if(imported){
          const d=ctx.state.campaignDomains,end=first+i+1,stamp='D'+end+'T00:00',id='close-'+end;
          const ops=[{type:'estate_review',accountId:'A',previous:d.estates.A.review.previous,outcome:'closed',action:'Checked the open rent.',
            closedThroughDay:end-1,prerequisiteRefs:[ref],nextCheck:'D'+(end+1)+'T00:00'}];
          if(i===0)ops.push({type:'market_review',dealerId:'shop',previous:'prior',outcome:'blocked',nextDay:null,wakeCondition:'reopened'});
          ctx.state.campaignDomains=applyDomainTransaction(d,{id,at:stamp,signals:[],expectedRevision:d.revision,
            acceptedEvent:{id,at:stamp,accepted:true,evidence:'Synthetic ledger.'},
            operations:ops.map(op=>({basis:'Witnessed review.',sourceRefs:[ref],authority:{kind:'rules_consequence',evidence:'Fixture'},...op}))});
        }
        if(ctx.state.world.journey){
          if(i===6)ctx.state.scene.restWindow={minutesAvailable:90,basis:'The watch raised an alarm.',sourceRefs:[ref]};
          const r=service.rest(ctx,'night-'+i,{actionId:imported?'overnight-rest':'long-rest',options:{}});
          assert.equal(r.completed,i!==6);
          rests.push([i,r.minutes,r.completed]);
          await pause(660-r.minutes);
        }else await pause(660);
        if(i===9){
          ctx.state.revision++;
          service.validateOpenState(ctx.state);
          store.commit(ctx.id,{requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'At the ridge.'});
          if(split)ctx.state=store.load(ctx.id);
          ctx.request=store.beginRequest(ctx.id,{requestId:secondId,expectedRevision:1,input:'Return.',command:{kind:'chat',conversationVersion:1}});
          ctx.evidence=empty();source();
        }
      }
      assert.equal(sceneLocationId(ctx.state),from);
      assert.equal(at(ctx.state),start+21*day);
      assert.equal(food(),3);
      assert.equal(ctx.state.known.quests.find(q=>q.id==='bales').status,'declined');
      const interruption=ctx.state.world.travelHistory.lastInterruptedRest;
      assert.equal(interruption.travelDay,7);
      assert.equal(interruption.minutes,90);
      assert.equal(interruption.requiredMinutes,480);
      assert.equal(interruption.reason,'The watch raised an alarm.');
      assert.ok(interruption.endedAt.day<ctx.state.clock.day);
      assert.equal(copper(ctx.state.character),openingCash+20);
      assert.equal(copper(runner()),0);
      assert.equal(runner().inventory.find(i=>i.definitionId==='sealed-order').quantity,1);
      assert.ok(development);
      let decision=null;
      if(report){
        const answer=await act('question',speech(companion,actorId,'I found the tide book. Will you help me return it?',{developmentId:development,askPlayer:true}));
        assert.equal(answer.stopForDecision,true);
        await assert.rejects(wait(1),/player decision/);
        decision=answer.statement;
      }
      const {world,campaignDomains:d}=ctx.state;
      const business=world.living.owners.find(o=>o.id==='orchard')?.business;
      if(imported){
        assert.equal(d.estates.A.review.closedThroughDay,first+20);
        assert.equal(d.estates.A.cashCp,700);
        assert.equal(d.estates.A.obligations.rent.balanceCp,90);
      }else{
        assert.equal(business.stock,8);
        assert.equal(business.cashCp,0);
        assert.equal(business.payrollDueCp,36);
      }
      if(split){
        ctx.state.revision++;
        if(decision)ctx.state.pendingDecision=decision;
        service.validateOpenState(ctx.state);
        store.commit(ctx.id,{requestId:secondId,expectedRevision:1,state:ctx.state,evidence:ctx.evidence,
          assistant:decision||'You have returned to the quay.'});
        const backup=join(store.directory,'return.sdndsave');
        store.exportCampaign(ctx.id,backup);
        const restored=store.importCampaign(backup,{validateState:s=>service.validateImport(s)});
        const copyState=store.load(restored.id);
        for(const key of ['known','character','world','campaignDomains','clock','pendingDecision'])
          assert.deepEqual(copyState[key],ctx.state[key],key);
        if(!imported&&report&&process.env.SDND_EXPORT_RETURN_FIXTURE==='1'){
          const trial=mkdtempSync(join(tmpdir(),'sdnd-return-'));
          store.exportCampaign(ctx.id,join(trial,'synthetic.sdndsave'));
          console.log('Synthetic return trial',trial);
        }
      }
      return {reviews,rests,decision,draws,food:food(),clock:ctx.state.clock,knowledge:ctx.state.known.quests.map(q=>[q.id,q.status]),
        delivered:runner().inventory,funds:[copper(ctx.state.character),copper(runner())],
        reports:ctx.state.known.facts.map(x=>[x.text,x.certainty]),estate:d?.estates.A,shop:d?.marketReviews.shop,business,
        plans:world.living.owners.map(o=>[o.id,o.status,o.nextDue,o.effort]),history:world.travelHistory};
    }
    assert.deepEqual(await trip(false),await trip(true));
  });
}

for(const imported of [false,true])test((imported?'imported':'new')+' one carried water debit, exposed riding horse, feed and no stale spring',async t=>{
  const {materializeRegional}=await import('../src/regional-creatures.mjs');
  const f=setup(t,{imported,faces:[95]});
  const {ctx,from,actorId,depart,step,food,run}=f;
  const state=ctx.state;
  const regional={roster:{mechanicsPending:true,roster:[{ref:'Riding Horse|MM',cr:'1/4',count:1}]}};
  materializeRegional(state,{id:'past',days:[{}],incident:{regional}});
  const mount=state.world.actors.at(-1);
  state.world.localAgreements??={};
  state.world.localAgreements[mount.id+':travel']={withId:actorId,sourceLocationId:from,destinationId:'ridge'};
  await run({kind:'discovery',subject:'actor',id:mount.id});
  if(!imported)state.character.inventory.push({id:'oats',name:'Feed (1 day)',quantity:1});
  const item={id:'pints',name:'Water (pint)',quantity:2};
  state.character.inventory.push(item);
  const opts={mode:'mounted',mounts:1,weather:climate('extreme heat')};
  await depart(120,opts,[actorId,mount.id]);
  ctx.evidence=empty();
  assert.deepEqual(state.world.journey.plan.mountIds,[mount.id]);
  assert.equal(food(),11);
  assert.equal(state.world.journey.days[0].supplies.consumed.feed_days,1);
  await run({kind:'discovery',subject:'fact',id:'well',certainty:'observed',text:'Drank from a nearby well and measured two carried pints.'});
  const drink={actorId,protection:'water',factId:'well',water:{itemId:'pints',before:2,quantity:2}};
  const pints=()=>ctx.state.character.inventory.find(i=>i.id==='pints').quantity;
  await assert.rejects(step('exposure',{travelers:[drink,{...drink,actorId:mount.id}]}),/Insufficient drinking water/);
  assert.equal(pints(),2);
  controlledRolls(f,[1,20]);
  const first=await step('exposure',{travelers:[drink,{actorId:mount.id,protection:'none'}]});
  assert.deepEqual(first.exposureResult.results.map(r=>r.level),[0,1]);
  assert.equal(pints(),0);
  await step('advance');
  ctx.evidence=empty();
  const exposed={actorId:mount.id,protection:'none'};
  await assert.rejects(step('exposure',{travelers:[drink,exposed]}),/verified stack/);
  await assert.rejects(step('exposure',{travelers:[{actorId,protection:'water',factId:'well'},exposed]}),/fresh water/);
  await run({kind:'discovery',subject:'fact',id:'second',certainty:'observed',text:'There is another spring here.'});
  const finish=await step('exposure',{travelers:[{actorId,protection:'water',factId:'second'},exposed]});
  assert.equal(finish.completed,true);
  assert.equal(ctx.state.world.actors.find(a=>a.id===mount.id).locationId,'ridge');
  assert.equal(food(),11);
});

async function creatureTurn(t,imported,ref,cr,rolls,{shield=false,cover=0}={}){
  const {materializeRegional}=await import('../src/regional-creatures.mjs');
  const {startLocalEncounter}=await import('../src/local-combat.mjs');
  const f=setup(t,{imported});
  const {service,ctx,actorId,run}=f,hero=ctx.state.character;
  establishTraveler(hero);
  Object.assign(hero,{hp:{current:48,max:48,temp:0},ac:12,initiative:0});
  if(shield){
    for(const i of hero.inventory)i.equipped=false;
    hero.spells=[{id:'shield',name:'Shield',level:1,prepared:true}];
    hero.resources=[{id:'spellSlots1',name:'1st level spell slots',current:2,max:2}];
  }
  const regional={roster:{mechanicsPending:true,roster:[{ref,cr,count:1}]}};
  materializeRegional(ctx.state,{id:'fixture',days:[{}],incident:{regional}});
  const enemy=ctx.state.world.actors.at(-1);
  await run({kind:'discovery',subject:'actor',id:enemy.id,certainty:'observed'});
  controlledRolls(f,[1,20,...rolls]);
  await startLocalEncounter(service,ctx,{operationId:'sighting',encounterId:'forest',name:'Road encounter',triggerKind:'npc',
    triggerActorId:enemy.id,participants:[{actorId,side:'ally',x:2,y:2},{actorId:enemy.id,side:'hostile',x:2,y:1}],
    gridWidth:6,gridHeight:6,feetPerCell:5,blockedCells:[],difficultCells:[],cover:cover?[{actorId,bonus:cover}]:[],
    basis:'The disclosed creature moves in.',sourceRefs:[]});
  ctx.openDMOperationId='encounter-operation';
  return {...f,enemy,hero,act:action=>service.npcTurn(ctx,{operationId:'first-turn',actorId:enemy.id,targetId:actorId,action,basis:'The creature confronts the traveler.'})};
}

for(const imported of [false,true]){
  const label=imported?'imported':'new';
  test(label+' brown bear uses one action and independent dice for both attacks and concentration checks',async t=>{
    const {ctx,hero,enemy,act}=await creatureTurn(t,imported,'Brown Bear|MM','1',[13,4,20,14,3,4,1]);
    hero.concentration={id:'fixture-light'};
    const result=act('multiattack');
    assert.deepEqual(result.strikes.map(r=>[r.attackId,r.damage,r.concentration.success]),[['bite',8,true],['claws',11,false]]);
    assert.equal(hero.concentration,null);
    assert.equal(hero.hp.current,29);
    assert.equal(ctx.state.combat.budgets[enemy.id].action,0);
    assert.equal(result.nextActorId,hero.id);
    assert.equal(new Set(ctx.evidence.rolls.map(r=>r.id)).size,8);
    assert.throws(()=>act('multiattack'),/available NPC turn/);
  });
  test(label+' restore at Shield inside Multiattack preserves cover, uses one slot and rolls only the remaining strike',async t=>{
    const f=await creatureTurn(t,imported,'Brown Bear|MM','1',[10,12],{shield:true,cover:2});
    const {ctx,service,store,act}=f;
    const first=act('multiattack');
    assert.ok(first.pendingReaction);
    assert.deepEqual(first.strikes,[]);
    const saved=copy(ctx.state.combat.pendingReaction);
    assert.equal(saved.attack.ac,14);
    ctx.state.revision++;
    store.commit(ctx.id,{requestId:ctx.request.requestId,expectedRevision:0,state:ctx.state,evidence:ctx.evidence,assistant:'Cast Shield?'});
    ctx.state=store.load(ctx.id);
    ctx.request=store.beginRequest(ctx.id,{requestId:randomUUID(),expectedRevision:1,input:'Cast Shield.',command:{kind:'chat',conversationVersion:1}});
    ctx.evidence=empty();
    assert.deepEqual(ctx.state.combat.pendingReaction,saved);
    ctx.state.combat.pendingReaction.multiattack.targetId='different-target';
    assert.throws(()=>service.resolveReaction(ctx,'changed',{actionId:'cast',spellId:'shield'}),/pending strike/);
    assert.equal(ctx.state.character.resources[0].current,2);
    ctx.state.combat.pendingReaction=copy(saved);
    const r=service.resolveReaction(ctx,'shield',{actionId:'cast',spellId:'shield'});
    assert.deepEqual(r.strikes.map(s=>[s.hit,s.ac,s.attack.faces]),[[false,19,[10]],[false,19,[12]]]);
    assert.equal(ctx.evidence.rolls.length,1);
    assert.equal(ctx.state.character.resources[0].current,1);
    assert.equal(ctx.state.character.hp.current,48);
    assert.equal(ctx.state.combat.pendingReaction,null);
    assert.throws(()=>service.resolveReaction(ctx,'repeat',{actionId:'cast',spellId:'shield'}),/no pending/);
  });
  test(label+' dire wolf uses DC 13 and a snake resolves poison separately after a critical hit',async t=>{
    const a=await creatureTurn(t,imported,'Dire Wolf|MM','1',[15,2,3,1]);
    const result=a.act('attack');
    assert.equal(result.proneSave.dc,13);
    assert.ok(a.hero.conditions.includes('prone'));
    const b=await creatureTurn(t,imported,'Giant Poisonous Snake|MM','1/4',[20,3,4,20,4,5,6]);
    b.hero.resistances=['poison'];
    const bite=b.act('attack');
    assert.equal(bite.poison.save.dc,11);
    assert.deepEqual(bite.poison.dice.faces,[4,5,6]);
    assert.equal(bite.poison.damage,3);
    assert.equal(bite.damage,14);
    assert.equal(b.hero.hp.current,34);
  });
}
test('declining the first reaction keeps the second choice and stops the sequence if the traveler goes down',async t=>{
  const a=await creatureTurn(t,false,'Brown Bear|MM','1',[15,2,11],{shield:true});
  assert.ok(a.act('multiattack').pendingReaction);
  const next=a.service.resolveReaction(a.ctx,'decline',{actionId:'decline-reaction'});
  assert.equal(next.pendingReaction,true);
  assert.equal(next.strikes.length,1);
  assert.equal(a.hero.hp.current,42);
  const end=a.service.resolveReaction(a.ctx,'cast',{actionId:'cast',spellId:'shield'});
  assert.deepEqual(end.strikes.map(r=>r.hit),[true,false]);
  assert.equal(a.hero.hp.current,42);
  const b=await creatureTurn(t,true,'Brown Bear|MM','1',[15,3]);
  b.hero.hp.current=2;
  assert.equal(b.act('multiattack').strikes.length,1);
  assert.equal(b.hero.hp.current,0);
});
