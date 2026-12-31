import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {executeDMAdjudication as execute,DM_ADJUDICATION_TOOLS} from '../src/dm-adjudication.mjs';

// Isolated fixtures test real state/dice/recovery helpers; the authority callback
// is deliberately synthetic. Live provider authority is tested separately.
function fixture(t,{delegateDice=true}={}) {
  const directory=mkdtempSync(join(tmpdir(),'solo-adjudication-')),store=new CampaignStore(directory),content=loadBundledContent();
  const service=new GameService({store,content,provider:null,model:'synthetic'});
  const id=service.createCampaign({name:'Synthetic adjudication',characterName:'Tarin',starterId:'fighter',delegateDice}).id;
  const request=store.beginRequest(id,{requestId:randomUUID(),expectedRevision:0,input:'I attempt the stated synthetic action.',command:{kind:'chat',conversationVersion:1}}),base=store.load(id);
  const ctx={id,request,base,state:structuredClone(base),content,evidence:{operations:[],outcomes:[],rolls:[],sources:[{path:'rules/synthetic-2014.md'}]},changed:false,performed:false,ooc:false,openDM:true};
  const reviews=[];service.authorizeDMOperation=async(_ctx,operation)=>{reviews.push(structuredClone(operation));return{authorized:true}};
  t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true})});
  const run=(name,operationId,data,refs=[])=>execute(service,ctx,name,{operationId,basis:'Isolated synthetic source and actual local circumstances for this test.',sourceRefs:refs,...data});
  const fiction=(event,operationId=randomUUID(),refs=[])=>run('record_fiction',operationId,{eventJson:JSON.stringify(event)},refs);
  const effects=(resolution,operationId=randomUUID())=>run('apply_effects',operationId,{effectsJson:JSON.stringify(resolution)},['rules/synthetic-2014.md']);
  const roll=(actorId,operationId='actual-check',extra={})=>run('roll_dice',operationId,{actorId,purpose:'Resolve this actual test check',sides:20,count:1,modifier:0,dc:12,mode:'normal',visibility:'public',...extra});
  return{store,service,ctx,id,request,base,reviews,run,fiction,effects,roll};
}
const local=ctx=>ctx.state.scene.locationId||ctx.state.scene.id;
test('a deferred import needs current terms, a reviewed revisit and separate acceptance',async t=>{
  const {ctx,fiction,reviews}=fixture(t);
  const quest={id:'bridge',sourceQuest:true,title:'Clear the bridge',status:'deferred'};
  ctx.state.known.quests.push(quest);
  const e={kind:'quest',id:quest.id,status:'offered',expectedStatus:'deferred',terms:'A meal at the inn.'};
  await assert.rejects(fiction({...e,status:'active'}),/deferred quest/);
  await assert.rejects(fiction(e),/deferred quest/);
  await fiction({...e,revisit:true});
  assert.equal(ctx.state.known.quests.find(q=>q.id===quest.id).status,'offered');
  assert.equal(reviews.length,1);
  await fiction({...e,expectedStatus:'offered',status:'accepted'});
  assert.equal(reviews.length,2);
  assert.equal(ctx.state.known.quests.find(q=>q.id===quest.id).status,'accepted');
});
test('local independent plans stop time at a due meeting and cannot broadcast a private vote to other actors',async t=>{
 const f=fixture(t),{ctx}=f;
 ctx.modern=true;
 const person=await npc(f),now=ctx.state.clock.day*1440+ctx.state.clock.minute;
 ctx.state.world.schemes=[];
 const event={kind:'scheme',actorId:person.id,id:'guild',status:'waiting',description:'Request a guild hearing.',nextDue:now+5};
 await f.fiction(event,'plan');
 await assert.rejects(f.fiction({kind:'time',minutes:6,description:'Wait here.'},'skip'),{code:'SCHEME_REVIEW_REQUIRED'});
 assert.equal(ctx.state.clock.minute,f.base.clock.minute);
 const report={kind:'news',id:'request',speakerId:person.id,channel:'witness',locationId:local(ctx),statement:'I requested a hearing.',sourceEventId:f.request.requestId+':plan'};
 await assert.rejects(f.fiction(report,'future'),/past event/);
 await f.fiction({kind:'time',minutes:5,description:'Wait here for five minutes.'},'wait');
 await f.fiction({...event,status:'resolved',description:'The request is delivered, with no vote.',expectedNextDue:now+5,nextDue:null},'deliver');
 report.sourceEventId=f.request.requestId+':deliver';
 await f.fiction(report,'news');
 assert.equal(ctx.state.world.news[0].certainty,'reported');
 assert.ok(!JSON.stringify(ctx.state.known).includes(report.statement));
 await assert.rejects(f.fiction({...report,id:'copy'},'duplicate'),/already recorded/);
 assert.equal(ctx.state.world.news.length,1);
});
async function npc(f,id='inkkeeper',visible=true){await f.fiction({kind:'actor',id,name:'Nera',description:'An ink-stained archivist arranging books.',locationId:local(f.ctx),visible,localFiction:true,motive:'Privately wants the missing folio recovered.',knowledge:['The folio was taken by a trusted colleague.']},`create-${id}`);return f.ctx.state.world.actors.find(a=>a.id===id)}
const mechanical=(actorId,effects,other={})=>({actorId,budget:'none',effects,...other});

test('outer schemas are strict; arbitrary patches, forged sources and source identities cannot overwrite canon',async t=>{
 const f=fixture(t);assert.ok(DM_ADJUDICATION_TOOLS.every(tool=>tool.strict&&tool.parameters.additionalProperties===false));const original=structuredClone(f.ctx.state);
 await assert.rejects(f.fiction({kind:'patch',path:'character.hp',value:100}),/Unknown fiction/);
 await assert.rejects(f.fiction({kind:'actor',id:f.ctx.state.character.id,name:'Impostor',description:'Overwrite',locationId:local(f.ctx),visible:true,localFiction:true}),/uniquely/);
 await assert.rejects(f.fiction({kind:'discovery',subject:'fact',id:'forged',text:'Invented imported fact',certainty:'observed'},'forged',['campaign/valenthia/secret.md']),e=>e.code==='SOURCE_REQUIRED');
 assert.deepEqual(f.ctx.state,original);assert.deepEqual(f.store.load(f.id),f.base);
});

test('new visible NPC is actionable in the same scene with genuinely unknown stats and private knowledge',async t=>{
 const f=fixture(t),actor=await npc(f);assert.equal(actor.hp,null);assert.equal(actor.ac,null);assert.equal(actor.statsComplete,false);assert.equal(f.ctx.performed,true);
 await f.fiction({kind:'dialogue',speakerId:actor.id,statement:'I need help tracing a missing folio.',audienceIds:[f.ctx.state.character.id]},'first-dialogue');
 assert.equal(f.ctx.state.known.facts.at(-1).certainty,'reported');assert.equal(f.ctx.state.known.actors.at(-1).observedLocationId,local(f.ctx));
 assert.equal(JSON.stringify(f.ctx.state.known).includes('trusted colleague'),false);assert.equal(f.ctx.state.world.actors.find(a=>a.id===actor.id).knowledge[0].includes('trusted colleague'),true);
 await assert.rejects(f.effects(mechanical(actor.id,[{kind:'hp',actorId:actor.id,before:1,mode:'healing',amount:5}])),/known HP/);
});

test('group dialogue preserves a prepared listener’s private text and appends reported speech only to the audience',async t=>{
 const f=fixture(t),speaker=await npc(f),state=f.ctx.state;
 const [listener,bystander]=state.world.actors.filter(a=>a.locationId===local(f.ctx)&&typeof a.knowledge==='string');
 const original=listener.knowledge,unheard=bystander.knowledge;
 const line='The boat left before the second bell.';
 await f.fiction({kind:'dialogue',speakerId:speaker.id,statement:line,audienceIds:[state.character.id,listener.id]},'departure');
 assert.equal(listener.knowledge.length,2);
 assert.equal(listener.knowledge[0],original);
 const heard=listener.knowledge[1];
 assert.equal(heard.text,line);
 assert.equal(heard.certainty,'reported');
 assert.equal(heard.speakerId,speaker.id);
 assert.equal(heard.provenance.requestId,f.request.requestId);
 assert.equal(state.known.facts.at(-1).text,line);
 assert.equal(bystander.knowledge,unheard);
 assert.equal(JSON.stringify(state.known).includes(original),false);
 assert.equal(state.contentSnapshot.adventure.actors.find(a=>a.id===listener.id).knowledge,original);
 const privateLine='A signal for the guard alone.';
 await f.fiction({kind:'dialogue',speakerId:speaker.id,statement:privateLine,audienceIds:[listener.id]},'second-line');
 assert.deepEqual(listener.knowledge.slice(0,2),[original,heard]);
 assert.equal(listener.knowledge[2].text,privateLine);
 assert.equal(JSON.stringify(state.known).includes(privateLine),false);
});

test('knowledge effects keep prepared text, local NPC memories and previously absent companion notes separate',async t=>{
 const f=fixture(t),created=await npc(f),state=f.ctx.state;
 const prepared=state.world.actors.find(a=>a.locationId===local(f.ctx)&&typeof a.knowledge==='string');
 const companion={...structuredClone(state.character),id:'observer',locationId:local(f.ctx)};
 delete companion.knowledge;
 state.party.push(companion);
 const preparedText=prepared.knowledge,localNotes=structuredClone(created.knowledge),before=structuredClone(state.known);
 const effects=[prepared,created,companion].map((actor,i)=>({kind:'knowledge',actorId:actor.id,text:'Private observation '+i,certainty:'inferred'}));
 await f.effects(mechanical(created.id,effects),'observations');
 assert.deepEqual(prepared.knowledge.slice(0,-1),[preparedText]);
 assert.deepEqual(created.knowledge.slice(0,-1),localNotes);
 assert.equal(companion.knowledge.length,1);
 for(const [i,actor] of [prepared,created,companion].entries()){
  assert.equal(actor.knowledge.at(-1).text,effects[i].text);
  assert.equal(actor.knowledge.at(-1).certainty,'inferred');
  assert.equal(actor.knowledge.at(-1).provenance.operationId,'observations');
 }
 assert.deepEqual(state.known,before);
});

test('invalid listener data rolls back all disclosures without erasing the original knowledge',async t=>{
 const f=fixture(t),speaker=await npc(f),state=f.ctx.state;
 const [first,last]=state.world.actors.filter(a=>a.locationId===local(f.ctx)&&typeof a.knowledge==='string');
 last.knowledge={unsupported:'retain the original data'};
 const before=structuredClone(state),evidence=structuredClone(f.ctx.evidence);
 await assert.rejects(f.fiction({kind:'dialogue',speakerId:speaker.id,statement:'An unfinished conversation.',audienceIds:[state.character.id,first.id,last.id]}),{code:'INVALID_ADJUDICATION'});
 assert.deepEqual(f.ctx.state,before);
 assert.deepEqual(f.ctx.evidence,evidence);
 await assert.rejects(f.effects(mechanical(speaker.id,[{kind:'knowledge',actorId:'',text:'Invalid recipient',certainty:'observed'}])),{code:'INVALID_ADJUDICATION'});
 assert.deepEqual(f.ctx.state,before);
});

test('local object introduction tolerates starter NPCs with no inventory field',async t=>{
 const f=fixture(t);assert.ok(f.ctx.state.world.actors.some(actor=>actor.inventory===undefined));
 await f.fiction({kind:'item',id:'wet-crate',name:'Wet crate',description:'A wet empty crate at the quay.',locationId:local(f.ctx),quantity:1,localFiction:true},'crate');
 await f.fiction({kind:'discovery',subject:'item',id:'wet-crate'},'see-crate');
 assert.equal(f.ctx.state.world.objects.find(row=>row.id==='wet-crate').discovered,true);
});

test('generic effects cannot spend disabled Martial Points or bypass revival with ordinary healing',async t=>{
 const f=fixture(t),hero=f.ctx.state.character;
 hero.resources.push({id:'martialPoints',name:'Martial Points',current:20,max:20});hero.homebrew={...hero.homebrew,martialEnrolled:true};
 await assert.rejects(f.effects(mechanical(hero.id,[{kind:'resource',actorId:hero.id,resourceId:'martialPoints',before:20,delta:-1}]),'disabled-points'),/archived resource/);
 assert.equal(f.ctx.state.character.resources.find(row=>row.id==='martialPoints').current,20);
 f.ctx.state.character.hp.current=0;f.ctx.state.character.deathSaves={successes:0,failures:3};
 await assert.rejects(f.effects(mechanical(hero.id,[{kind:'hp',actorId:hero.id,before:0,mode:'healing',amount:1}]),'ordinary-heal-dead'),/cannot revive/);
 assert.equal(f.ctx.state.character.hp.current,0);
});

test('preparation alone remains distinct from played discovery; local travel needs no packaged route',async t=>{
 const f=fixture(t),from=local(f.ctx),before=f.ctx.state.clock.minute;
 await f.fiction({kind:'location',id:'river-archive',name:'River archive',description:'A modest archive across the lane.',parentId:from,localFiction:true},'new-place');
 assert.equal(f.ctx.changed,true);assert.equal(f.ctx.performed,false);assert.equal(f.ctx.evidence.operations.at(-1).preparationOnly,true);assert.equal(f.ctx.state.known.locations.some(r=>r.id==='river-archive'),false);
 await f.fiction({kind:'discovery',subject:'location',id:'river-archive'},'see-place');
 await f.fiction({kind:'travel',fromId:from,toId:'river-archive',minutes:3,actorIds:[f.ctx.state.character.id],description:'Cross the public lane and enter the open archive.'},'walk-lane');
 assert.equal(local(f.ctx),'river-archive');assert.equal(f.ctx.state.clock.minute,before+3);assert.equal(f.ctx.performed,true);assert.equal(f.reviews.at(-1).kind,'travel');assert.deepEqual(f.store.load(f.id),f.base);
});

test('actual offer, negotiation and acceptance are separate and do not fabricate reward or acceptance',async t=>{
 const f=fixture(t),actor=await npc(f),hero=f.ctx.state.character,currency=structuredClone(hero.currency);
 await f.fiction({kind:'quest',id:'lost-folio',title:'The missing folio',description:'Find the missing folio.',offererId:actor.id,status:'offered',terms:'Five gold on return.'},'offer');
 assert.equal(f.reviews.length,0);assert.equal(f.ctx.state.known.quests.at(-1).status,'offered');
 await f.fiction({kind:'quest',id:'lost-folio',status:'offered',expectedStatus:'offered',terms:'Eight gold on return, no advance.'},'negotiation');
 await f.fiction({kind:'quest',id:'lost-folio',status:'accepted',expectedStatus:'offered'},'accept');
 assert.equal(f.reviews.at(-1).kind,'quest-choice');assert.equal(f.ctx.state.known.quests.at(-1).terms,'Eight gold on return, no advance.');assert.deepEqual(hero.currency,currency);
});

test('semantic authority denial atomically rejects an entire resolution and no authority fallback exists',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,before=structuredClone(f.ctx.state);
 f.service.authorizeDMOperation=async()=>{throw Object.assign(new Error('The player only asked what the feature does.'),{code:'ACTION_AUTHORITY_REQUIRED'})};
 await assert.rejects(f.effects(mechanical(hero.id,[{kind:'resource',actorId:hero.id,resourceId:'secondWind',before:1,delta:-1},{kind:'hp',actorId:hero.id,before:hero.hp.current,mode:'healing',amount:5}])),e=>e.code==='ACTION_AUTHORITY_REQUIRED');assert.deepEqual(f.ctx.state,before);
 delete f.service.authorizeDMOperation;f.service.authorizeDMOperation=undefined;
 await assert.rejects(f.fiction({kind:'attempt',actorId:hero.id,description:'Attempt an actual task',outcome:'uncertain'}),e=>e.code==='AUTHORITY_REVIEW_REQUIRED');
});

test('real persistent RNG fixes identity and specification; failed outcomes can be recorded without discoveries',async t=>{
 const f=fixture(t),hero=f.ctx.state.character;
 const roll=await f.roll(hero.id,'hard-check',{dc:200});assert.equal(roll.source,'node_crypto_randomInt');assert.equal(roll.success,false);assert.ok(roll.faces[0]>=1&&roll.faces[0]<=20);assert.equal(roll.total,roll.faces[0]);
 assert.deepEqual(await f.roll(hero.id,'hard-check',{dc:200}),roll);assert.equal(f.ctx.evidence.rolls.length,1);
 await assert.rejects(f.roll(hero.id,'changed-identity',{dc:200}),e=>e.code==='ROLL_IDENTITY_CHANGED');
 await assert.rejects(f.fiction({kind:'attempt',actorId:hero.id,description:'Pretend the check succeeded.',outcome:'succeeded',rollIds:[roll.id]}),/failed actual check/);
 const facts=f.ctx.state.known.facts.length;
 await f.fiction({kind:'attempt',actorId:hero.id,description:'The lock resists the attempted technique.',outcome:'failed',rollIds:[roll.id]},'failed-attempt');
 assert.equal(f.ctx.state.known.facts.length,facts);assert.equal(f.ctx.state.world.attempts.at(-1).outcome,'failed');assert.equal(f.ctx.performed,true);
});

test('player-owned advantage pauses for exactly two actual faces and never invents or adds them',async t=>{
 const f=fixture(t,{delegateDice:false});let required;
 await assert.rejects(f.roll(f.ctx.state.character.id,'advantage',{count:2,mode:'advantage',modifier:3}),error=>{required=error.details;return error.code==='PLAYER_ROLL_REQUIRED'});
 assert.equal(required.count,2);assert.equal(required.mode,'advantage');assert.equal(f.store.receipts(f.id,f.request.requestId).filter(r=>r.operationId.startsWith('dice:')).length,0);
 f.store.receipt(f.id,f.request.requestId,`player-input:${required.operationId}:${required.purpose}`,{provided:true},()=>({faces:[4,15]}));
 const result=await f.roll(f.ctx.state.character.id,'advantage',{count:2,mode:'advantage',modifier:3});assert.deepEqual(result.faces,[4,15]);assert.equal(result.total,18);assert.equal(result.source,'player_reported');
});

test('source-backed spell outside dedicated resolvers spends its real slot and applies actual healing dice',async t=>{
 const f=fixture(t),hero=f.ctx.state.character;hero.hp.current=1;hero.spells.push({id:'healing-word',name:'Healing Word',level:1,known:true,prepared:true,castingTime:'1 bonus action'});hero.resources.push({id:'spellSlots1',current:2,max:2});
 const source=`actor:${hero.id}:spell:healing-word`,roll=await f.roll(hero.id,'healing',{purpose:'Healing Word restores actual HP',sides:4,modifier:3,dc:null});
 const result=await f.run('apply_effects','cast-word',{effectsJson:JSON.stringify(mechanical(hero.id,[{kind:'resource',actorId:hero.id,resourceId:'spellSlots1',before:2,delta:-1},{kind:'hp',actorId:hero.id,before:1,mode:'healing',amount:roll.total,rollIds:[roll.id]}],{sourceId:source,budget:'bonus'}))},[source]);
 assert.equal(result.ok,true);assert.equal(hero.resources.find(r=>r.id==='spellSlots1').current,1);assert.equal(hero.hp.current,1+roll.total);assert.equal(f.reviews.filter(r=>r.kind==='mechanical-resolution').length,1);
 const before=structuredClone(f.ctx.state);await assert.rejects(f.run('apply_effects','free-word',{effectsJson:JSON.stringify(mechanical(hero.id,[{kind:'hp',actorId:hero.id,before:hero.hp.current,mode:'healing',amount:2}],{sourceId:source,budget:'bonus'}))},[source]),/casting resource cost/);assert.deepEqual(f.ctx.state,before);
});

test('multi-target concentration retains all recipients, clears old effects, and real damage breaks all recipients',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero);friend.id='friend';friend.name='Friend';friend.locationId=local(f.ctx);friend.effects=[];friend.concentration=null;f.ctx.state.party.push(friend);
 hero.concentration={id:'old'};hero.effects=[{id:'old',concentrationOwner:hero.id}];hero.saves=[{id:'con',modifier:-50}];
 const effects=[hero,friend].map(a=>({kind:'effect',actorId:a.id,id:`bless-${a.id}`,name:'Bless',description:'Add d4 to attacks and saves.',durationMinutes:1,concentration:true}));
 await f.effects(mechanical(hero.id,effects),'bless');assert.equal(hero.effects.length,1);assert.equal(friend.effects.length,1);assert.equal(hero.concentration.id,`bless-${hero.id}`);
 f.ctx.openDMOperationId='actual-injury';f.service.damage(f.ctx,'actual-injury',hero,1,'force');assert.equal(hero.concentration,null);assert.equal(hero.effects.length,0);assert.equal(friend.effects.length,0);
});

test('removing one concentration recipient preserves another and removing the last ends ownership',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero);friend.id='friend';friend.effects=[];friend.concentration=null;f.ctx.state.party.push(friend);
 await f.effects(mechanical(hero.id,[hero,friend].map(a=>({kind:'effect',actorId:a.id,id:`bless-${a.id}`,name:'Bless',description:'Sourced concentration buff',concentration:true}))),'bless');
 await f.effects(mechanical(hero.id,[{kind:'effect',actorId:hero.id,id:`bless-${hero.id}`,concentration:true,remove:true}]),'remove-one');assert.ok(hero.concentration);assert.equal(friend.effects.length,1);
 await f.effects(mechanical(hero.id,[{kind:'effect',actorId:friend.id,id:`bless-${friend.id}`,concentration:true,remove:true}]),'remove-last');assert.equal(hero.concentration,null);
});

test('concentration-linked conditions end on a real failed save or zero HP while independent causes survive',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero);friend.id='held-friend';friend.effects=[];friend.concentration=null;friend.conditions=['paralyzed'];f.ctx.state.party.push(friend);
 hero.saves=[{id:'con',modifier:-50}];
 const hold=operation=>f.effects(mechanical(hero.id,[{kind:'condition',actorId:friend.id,name:'paralyzed',add:true,concentration:true,durationMinutes:1}]),operation);
 await hold('hold-first');assert.equal(friend.conditions.length,2);assert.equal(friend.conditions[1].concentrationOwner,hero.id);assert.equal(friend.conditions[1].sourceOperation,'hold-first');
 f.ctx.openDMOperationId='hold-injury';const damage=f.service.damage(f.ctx,'hold-injury',hero,1,'force');
 assert.equal(damage.concentration.source,'node_crypto_randomInt');assert.equal(damage.concentration.success,false);assert.equal(hero.concentration,null);assert.deepEqual(friend.conditions,['paralyzed']);
 await hold('hold-second');assert.ok(hero.concentration);f.service.damage(f.ctx,'drop-caster',hero,hero.hp.current,'force');
 assert.equal(hero.hp.current,0);assert.equal(hero.concentration,null);assert.deepEqual(friend.conditions,['paralyzed']);
});

test('linked conditions and effects retain concentration until the final owned target is removed or expires',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero);friend.id='held-friend';friend.effects=[];friend.concentration=null;friend.conditions=[];f.ctx.state.party.push(friend);
 await f.effects(mechanical(hero.id,[{kind:'condition',actorId:friend.id,name:'paralyzed',add:true,concentration:true,durationMinutes:2},{kind:'condition',actorId:hero.id,name:'restrained',add:true,concentration:true,durationMinutes:1},{kind:'effect',actorId:friend.id,id:'hold-marker',name:'Hold',description:'The sourced concentration effect.',concentration:true}]),'hold-many');
 const id=hero.concentration.id;assert.equal(friend.conditions[0].sourceEffectId,id);assert.equal(hero.conditions[0].sourceEffectId,id);
 await f.effects(mechanical(hero.id,[{kind:'effect',actorId:friend.id,id:'hold-marker',concentration:true,remove:true}]),'remove-marker');assert.ok(hero.concentration);
 f.service.elapse(f.ctx.state,1);assert.equal(hero.conditions.length,0);assert.equal(friend.conditions.length,1);assert.ok(hero.concentration);
 await f.effects(mechanical(hero.id,[{kind:'condition',actorId:friend.id,name:'paralyzed',add:false,concentration:true}]),'remove-last-condition');assert.equal(hero.concentration,null);
 await f.effects(mechanical(hero.id,[{kind:'condition',actorId:friend.id,name:'paralyzed',add:true,concentration:true,durationMinutes:1}]),'hold-expiring');f.service.elapse(f.ctx.state,1);assert.equal(friend.conditions.length,0);assert.equal(hero.concentration,null);
});

test('replacing a concentration cast clears only that caster’s conditions and effects',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero),other=structuredClone(hero);friend.id='held-friend';friend.effects=[];friend.concentration=null;friend.conditions=[];other.id='other-caster';other.effects=[];other.conditions=[];other.concentration={id:'shared-hold',operationId:'other-hold'};f.ctx.state.party.push(friend,other);
 hero.concentration={id:'shared-hold',operationId:'hero-old'};hero.effects=[{id:'shared-hold',concentrationOwner:hero.id}];friend.effects=[{id:'shared-hold',concentrationOwner:other.id}];friend.conditions=[{id:'paralyzed',name:'paralyzed',concentrationOwner:other.id,sourceEffectId:'shared-hold',sourceOperation:'other-hold'}];
 await f.effects(mechanical(hero.id,[{kind:'condition',actorId:friend.id,name:'restrained',add:true,concentration:true}]),'hero-new-condition');
 assert.equal(hero.effects.length,0);assert.equal(friend.effects.length,1);assert.equal(friend.conditions.length,2);assert.ok(other.concentration);
 await f.effects(mechanical(hero.id,[{kind:'effect',actorId:hero.id,id:'new-sense',name:'Sense',description:'A different sourced concentration effect.',concentration:true}]),'hero-new-effect');
 assert.equal(friend.conditions.length,1);assert.equal(friend.conditions[0].concentrationOwner,other.id);assert.equal(friend.effects.length,1);assert.equal(hero.effects.length,1);assert.equal(hero.concentration.id,'new-sense');assert.ok(other.concentration);
});

test('renewing an owned effect keeps one new cast and incapacitation ends its linked conditions',async t=>{
 const f=fixture(t),hero=f.ctx.state.character,friend=structuredClone(hero);friend.id='held-friend';friend.effects=[];friend.concentration=null;friend.conditions=[];f.ctx.state.party.push(friend);
 const cast=operation=>f.effects(mechanical(hero.id,[{kind:'effect',actorId:hero.id,id:'hold-marker',name:'Hold',description:'The sourced concentration effect.',concentration:true},{kind:'condition',actorId:friend.id,name:'paralyzed',add:true,concentration:true}]),operation);
 await cast('first-hold');await cast('renewed-hold');assert.equal(hero.effects.length,1);assert.equal(friend.conditions.length,1);assert.equal(friend.conditions[0].sourceOperation,'renewed-hold');
 await f.effects(mechanical(friend.id,[{kind:'condition',actorId:hero.id,name:'stunned',add:true,durationMinutes:1}]),'actual-stun');
 assert.equal(hero.concentration,null);assert.equal(hero.effects.length,0);assert.equal(friend.conditions.length,0);assert.equal(hero.conditions[0].id,'stunned');
});

test('NPC exchange consent is exact, finite and consumed; transfer preserves item mechanics without secrets',async t=>{
 const f=fixture(t),actor=await npc(f),hero=f.ctx.state.character;actor.inventory.push({id:'inkwand',name:'Ink wand',quantity:1,equipped:false,charges:{current:2,max:3,recharge:'longRest'},weapon:{damage:'1d6',type:'bludgeoning'},privateDescription:'It belongs to a concealed patron.',secretCurse:'Never disclose yet'});
 const resolution=mechanical(hero.id,[{kind:'transfer',fromId:actor.id,toId:hero.id,itemId:'inkwand',quantity:1,before:1}]);
 await assert.rejects(f.effects(resolution,'without-consent'),/exact actual exchange/);
 await f.fiction({kind:'relationship',fromId:actor.id,toId:hero.id,disposition:'Willing to lend this wand.',agreement:{kind:'exchange',itemId:'inkwand',quantity:1},public:true},'consent');
 await f.effects(resolution,'receive-wand');const received=f.ctx.state.character.inventory.find(i=>i.definitionId==='inkwand');assert.deepEqual(received.charges,{current:2,max:3,recharge:'longRest'});assert.equal(received.weapon.damage,'1d6');assert.equal(received.secretCurse,undefined);assert.equal(received.privateDescription,undefined);assert.equal(f.ctx.state.world.localAgreements[`${actor.id}:exchange`],undefined);
});

test('tactical movement consumes real distance and rejects budget bypass with full rollback',async t=>{
 const f=fixture(t),hero=f.ctx.state.character;f.ctx.state.scene={...f.ctx.state.scene,approximate:false,coordinateScale:5,gridSize:1,markers:[{id:hero.id,x:0,y:0}],solidAreas:[]};f.ctx.state.combat={order:[{id:hero.id}],index:0,round:1,budgets:{[hero.id]:{action:1,bonus:1,reaction:1,movement:30}}};
 await f.effects(mechanical(hero.id,[{kind:'position',actorId:hero.id,before:{x:0,y:0},after:{x:3,y:0}}]),'walk');assert.equal(f.ctx.state.combat.budgets[hero.id].movement,15);
 const before=structuredClone(f.ctx.state);await assert.rejects(f.effects(mechanical(hero.id,[{kind:'position',actorId:hero.id,before:{x:3,y:0},after:{x:20,y:0}}]),'far-walk'),/budget/);assert.deepEqual(f.ctx.state,before);
});

test('independent plans only resolve when accepted fictional time reaches their cursor',async t=>{
 const f=fixture(t),actor=await npc(f),now=f.ctx.state.clock.day*1440+f.ctx.state.clock.minute;
 await f.fiction({kind:'scheme',id:'archive-closure',actorId:actor.id,description:'Nera intends to close the archive.',status:'waiting',nextDue:now+5},'prepare-plan');
 await assert.rejects(f.fiction({kind:'scheme',id:'archive-closure',status:'resolved',nextDue:null,expectedNextDue:now+5},'early'),/future independent/);
 await f.fiction({kind:'time',minutes:5,description:'Spend five actual minutes talking at the desk.'},'talk-time');
 await f.fiction({kind:'scheme',id:'archive-closure',status:'resolved',nextDue:null,expectedNextDue:now+5},'due');assert.equal(f.ctx.state.world.schemes.find(s=>s.id==='archive-closure').status,'resolved');assert.equal(f.ctx.evidence.operations.at(-1).preparationOnly,false);
});

test('owned reference-only innate, at-will and ritual grants use their actual profile costs and casting time',async t=>{
 const f=fixture(t),hero=f.ctx.state.character;hero.hp.current=1;
 hero.resources.push({id:'species.innate-heal',current:1,max:1});
 hero.spells.push({id:'innate-heal',level:1,known:true,prepared:true,castingTime:'action',supported:false,automation:'reference',castingProfiles:[{classId:'species',prepared:true,referenceOnly:true,resourceId:'species.innate-heal',usesSpellSlot:false}]});
 const innate=`actor:${hero.id}:spell:innate-heal`;
 await f.run('apply_effects','innate-cast',{effectsJson:JSON.stringify(mechanical(hero.id,[{kind:'resource',actorId:hero.id,resourceId:'species.innate-heal',before:1,delta:-1},{kind:'hp',actorId:hero.id,before:1,mode:'healing',amount:2}],{sourceId:innate,castingClassId:'species',budget:'action'}))},[innate]);
 assert.equal(hero.resources.find(r=>r.id==='species.innate-heal').current,0);assert.equal(hero.hp.current,3);
 hero.spells.push({id:'at-will-light',level:1,prepared:true,known:true,atWill:true,castingTime:'action',automation:'reference'});
 const atWill=`actor:${hero.id}:spell:at-will-light`;
 await f.run('apply_effects','at-will',{effectsJson:JSON.stringify(mechanical(hero.id,[{kind:'effect',actorId:hero.id,id:'light',name:'Light',description:'The chosen held object sheds light.',concentration:false}],{sourceId:atWill,budget:'action'}))},[atWill]);
 hero.spells.push({id:'ritual-sense',level:1,prepared:false,known:true,ritual:true,castingTime:'1 minute',castingProfiles:[{classId:'wizard',prepared:false,referenceOnly:true}]});
 const ritual=`actor:${hero.id}:spell:ritual-sense`,before=f.ctx.state.clock.minute;
 await f.run('apply_effects','ritual',{effectsJson:JSON.stringify(mechanical(hero.id,[{kind:'effect',actorId:hero.id,id:'ritual-sense',name:'Ritual sense',description:'An actual source-backed sensory effect begins.',concentration:true,durationMinutes:10}],{sourceId:ritual,castingClassId:'wizard',castMode:'ritual',elapsedMinutes:11}))},[ritual]);
 assert.equal(f.ctx.state.clock.minute,before+11);assert.equal(hero.effects.find(row=>row.id==='ritual-sense').expiresAt,f.ctx.state.clock.day*1440+f.ctx.state.clock.minute+10);
});

test('scene time follows actual activity and rejects per-reply or initiative accounting outside combat',async t=>{
 const f=fixture(t);f.ctx.modern=true;
 const before=structuredClone(f.ctx.state.clock);
 for(const description of ['One minute per message.','Six seconds each player reply.','Ten minutes per exchange.','3 rounds of dialogue.']){
   await assert.rejects(f.fiction({kind:'time',minutes:1,description}),/Outside combat/);
 }
 assert.deepEqual(f.ctx.state.clock,before);
 assert.equal(f.reviews.length,0);
 await f.fiction({kind:'time',minutes:12,description:'Twelve minutes spent interviewing the dockworkers.'});
 assert.equal(f.ctx.state.clock.minute,before.minute+12);
});

test('chat moves an authorized stack once and validates custody, nesting, stale state and load',async t=>{
 const f=fixture(t), hero=f.ctx.state.character;
 hero.inventory.push({id:'stone',name:'Gem',weight:1,quantity:2},{id:'sack',name:'Sack',capacityLb:2,quantity:1,weight:1},{id:'pouch',name:'Pouch',weight:1,quantity:1});
 const pack=(itemId,containerId,before=null)=>f.effects(mechanical(hero.id,[{kind:'storage',actorId:hero.id,itemId,containerId,before}]));
 await pack('stone','sack');
 assert.ok(f.reviews.length);assert.equal(f.ctx.state.character.inventory.find(i=>i.id==='stone').container,'sack');
 await assert.rejects(pack('stone','pouch'),/current storage/);
 await assert.rejects(pack('pouch','sack'),/capacity/);
 await assert.rejects(pack('stone','elsewhere','sack'),/accessible/);
 await pack('sack','pouch');
 await assert.rejects(pack('pouch','sack'),/cycle/);
 await pack('stone',null,'sack');
 assert.equal(f.ctx.state.character.inventory.find(i=>i.id==='stone').container,null);
});

test('repeated dialogue operation names identify different accepted statements and preserve ambiguous legacy facts',async t=>{
 const {readCampaignContextTool}=await import('../src/conversation-context.mjs');
 const f=fixture(t),speaker=await npc(f);
 const say=statement=>f.fiction({kind:'dialogue',speakerId:speaker.id,statement,audienceIds:[f.ctx.state.character.id]},'reply');
 await say('I can spare a minute.');
 const first=structuredClone(f.ctx.state.known.facts.at(-1));
 f.ctx.request={...f.ctx.request,requestId:randomUUID()};
 await say('The ferry has arrived.');
 const last=f.ctx.state.known.facts.at(-1);
 assert.notEqual(first.id,last.id);
 assert.notEqual(first.sourceEventId,last.sourceEventId);
 assert.equal(last.sourceEventId,f.ctx.state.world.events.at(-1).id);
 assert.ok(!JSON.stringify(last).includes('synthetic source'));
 const lookup=id=>JSON.parse(readCampaignContextTool({state:f.ctx.state,store:f.store,name:'campaign_record_read',args:{collection:'fact',id}}).text);
 assert.deepEqual(lookup(first.id),first);assert.deepEqual(lookup(last.id),last);
 const old=[{id:'reply',text:'First.'},{id:'reply',text:'Second.'}];
 f.ctx.state.known.facts.push(...old);
 const original=structuredClone(f.ctx.state);
 assert.equal(lookup('reply').ambiguous,true);
 assert.deepEqual(lookup('reply').matches,old);
 assert.deepEqual(f.ctx.state,original);
});

test('speech cannot disclose to absent, deafened or unconscious listeners, even alongside a valid listener',async t=>{
  const f=fixture(t),speaker=await npc(f),hero=f.ctx.state.character.id;
  const listener=await npc(f,'second-listener');
  const message='The festival gate is closed.';
  const speech={kind:'dialogue',speakerId:speaker.id,statement:message,audienceIds:[hero,listener.id]};
  const initial=structuredClone(f.ctx.state);
  for(const change of [
    {locationId:'elsewhere'},{present:false},{canHear:false},{dead:true},{hp:{current:0}},
    {conditions:['deafened']},{conditions:[{name:'Unconscious'}]},{effects:[{id:'silence'}]}
  ]){
    f.ctx.state=structuredClone(initial);
    const actor=f.ctx.state.world.actors.find(a=>a.id===listener.id);
    Object.assign(actor,change);
    f.ctx.state.scene.markers.push({id:listener.id,visible:true});
    const before=structuredClone(f.ctx.state);
    await assert.rejects(f.fiction(speech),{code:'INVALID_ADJUDICATION'});
    assert.deepEqual(f.ctx.state,before);
    const report={kind:'knowledge',actorId:listener.id,text:message,certainty:'reported'};
    await assert.rejects(f.effects(mechanical(speaker.id,[report])),{code:'INVALID_ADJUDICATION'});
    assert.deepEqual(f.ctx.state,before);
  }
  f.ctx.state=structuredClone(initial);
  const actor=f.ctx.state.world.actors.find(a=>a.id===listener.id);
  actor.canSpeak=false;
  await f.fiction({...speech,audienceIds:[listener.id]},'mute-listener');
  assert.equal(actor.knowledge.at(-1).text,message);
  assert.equal(f.ctx.state.known.facts.some(k=>k.text===message),false);
  actor.conditions=['deafened'];
  const observed={kind:'knowledge',actorId:listener.id,text:'The gate is visibly barred.',certainty:'observed'};
  await f.effects(mechanical(speaker.id,[observed]));
  assert.equal(actor.knowledge.at(-1).certainty,'observed');
});

test('a dialogue receipt keeps its original time and place after the player walks to another site',async t=>{
  const f=fixture(t),speaker=await npc(f),from=local(f.ctx);
  const before=structuredClone(f.ctx.state.clock);
  await f.fiction({kind:'dialogue',speakerId:speaker.id,statement:'I will be here until dark.',audienceIds:[f.ctx.state.character.id]},'by-desk');
  await f.fiction({kind:'location',id:'reading-room',name:'Reading room',description:'An annex.',parentId:from,localFiction:true},'new-place');
  await f.fiction({kind:'discovery',subject:'location',id:'reading-room'},'see-place');
  await f.fiction({kind:'travel',fromId:from,toId:'reading-room',minutes:5,actorIds:[f.ctx.state.character.id],description:'Cross the lane.'},'walking');
  const statement=f.ctx.evidence.operations.find(row=>row.id==='by-desk');
  assert.deepEqual(statement.at,before);
  assert.equal(statement.locationId,from);
  const journey=f.ctx.evidence.operations.at(-1);
  assert.equal(journey.locationId,'reading-room');
  assert.equal(journey.at.minute,before.minute+5);
});

// The terrain decision belongs to the DM. The local resolver owns dice,
// the combat budget and the one attack made before giving away the position.
async function hiddenFixture(t,passive=10){
 const f=fixture(t),foe=await npc(f);
 const {ctx}=f,s=ctx.state,a=s.character;
 ctx.tacticalVersion=9;ctx.trustVersion=1;
 a.speed=30;a.classLevels={rogue:2};a.skills=[{id:'stealth',ability:'dex',modifier:10}];
 a.position={x:0,y:0};foe.position={x:8,y:0};foe.hp={current:12,max:12};foe.ac=13;
 foe.senses={passive_perception:passive,blindsight:'10 ft.'};
 s.scene={...s.scene,markers:[{id:a.id,x:0,y:0},{id:foe.id,x:8,y:0}],approximate:false,coordinateScale:5,gridSize:1,blockedCells:[],solidAreas:[],difficultCells:[]};
 s.combat={round:1,index:0,order:[{id:a.id},{id:foe.id}],hostileIds:[foe.id],budgets:{[a.id]:{movement:30,action:1,bonus:1,reaction:1}}};
 const hide={actorId:a.id,budget:'bonus',effects:[{kind:'hide',actorId:a.id,targetId:foe.id,screen:'Verified downhill lip, outside blindsight.'}]};
 return {...f,foe,hero:a,hide};
}
test('dismount and walk cost movement once, and a successful Cunning Action Hide consumes only the bonus',async t=>{
 const f=await hiddenFixture(t),{ctx,hero,hide}=f;
 const actorId=hero.id;
 const move=mechanical(actorId,[{kind:'dismount',actorId},{kind:'position',actorId,before:{x:0,y:0},after:{x:2,y:0},mode:'walk'}]);
 await f.effects(move);
 assert.equal(ctx.state.combat.budgets[actorId].movement,5);
 await assert.rejects(f.effects(mechanical(actorId,[{kind:'dismount',actorId}])),/dismounted/);
 const out=await f.effects(hide);
 const b=ctx.state.combat.budgets[actorId];
 assert.equal(b.action,1);assert.equal(b.bonus,0);assert.equal(b.movement,5);
 assert.equal(out.effects[0].success,true);assert.equal(out.effects[0].rollId,ctx.evidence.rolls[0].id);
 assert.equal(ctx.state.character.effects.find(x=>x.id==='local-hide').hideFrom,f.foe.id);
 await assert.rejects(f.effects(hide),/bonus/);assert.equal(ctx.evidence.rolls.length,1);
});
test('a failed Hide still costs the bonus and never supplies advantage',async t=>{
 const f=await hiddenFixture(t,31);
 const r=await f.effects(f.hide);
 assert.equal(r.effects[0].success,false);assert.equal(f.ctx.evidence.rolls.length,1);
 assert.equal(f.ctx.state.combat.budgets[f.hero.id].bonus,0);
 assert.ok(!f.ctx.state.character.effects.some(x=>x.id==='local-hide'));
});
test('Hide rejects a fabricated result, unavailable bonus, missing authority or observer within blindsight before rolling',async t=>{
 const f=await hiddenFixture(t),{ctx,hero,hide}=f;
 const fake=structuredClone(hide);fake.effects[0].success=true;
 await assert.rejects(f.effects(fake));
 ctx.state.character.classLevels={rogue:1};
 await assert.rejects(f.effects(hide),/Cunning Action/);
 ctx.state.character.classLevels={rogue:2};ctx.state.scene.markers[1].x=2;
 await assert.rejects(f.effects(hide),/special senses/);
 ctx.state.scene.markers[1].x=8;
 f.service.authorizeDMOperation=async()=>{throw Error('No authorization')};
 await assert.rejects(f.effects(hide),/No authorization/);
 assert.equal(ctx.evidence.rolls.length,0);assert.equal(ctx.state.combat.budgets[hero.id].bonus,1);
});
test('a free-text Hidden effect and separate combat Hide die are refused for new requests',async t=>{
 const f=await hiddenFixture(t),actorId=f.hero.id;
 await assert.rejects(f.effects(mechanical(actorId,[{kind:'effect',actorId,id:'pretend',name:'Hidden from observer',description:'Claim',concentration:false}])),/typed hide/);
 await assert.rejects(f.roll(actorId,'roll-1',{purpose:'Cunning Action: Hide'}),/typed hide/);
 assert.equal(f.ctx.evidence.rolls.length,0);
});
test('a short confirmation cannot roll Stealth again or skip directly to the held attack',async t=>{
 const f=await hiddenFixture(t),actorId=f.hero.id;
 f.ctx.base.pendingDecision='Confirm Cunning Action Hide. Stealth already 23.';
 f.ctx.request.input='Yes.';
 await assert.rejects(f.roll(actorId,'extra-check',{purpose:'Stealth'}),/typed hide/);
 await assert.rejects(f.roll(actorId,'early-shot',{purpose:'Attack roll'}),/before attacking/);
 await assert.rejects(f.effects(f.hide),/held Hide/);
 assert.equal(f.ctx.evidence.rolls.length,0);
 assert.equal(f.ctx.state.combat.budgets[actorId].bonus,1);
});
test('an unaffordable walk after dismount rolls back both movement costs',async t=>{
 const f=await hiddenFixture(t),actorId=f.hero.id;
 const before=structuredClone(f.ctx.state);
 await assert.rejects(f.effects(mechanical(actorId,[{kind:'dismount',actorId},{kind:'position',actorId,before:{x:0,y:0},after:{x:4,y:0},mode:'walk'}])),/insufficient/);
 assert.deepEqual(f.ctx.state,before);
});

const aim=(f,id)=>{
 const attack={attackBonus:4,range:60,longRange:120,ranged:true,damage:{count:1,sides:6,type:'piercing'}};
 return f.service.attackRoll(f.ctx,id,f.ctx.state.character,f.foe,attack,{player:true}).roll;
};
test('a verified screen gives advantage on the first attack only, including on a miss',async t=>{
 const f=await hiddenFixture(t);
 await f.effects(f.hide);
 assert.equal(aim(f,'one').mode,'advantage');
 assert.equal(aim(f,'two').mode,'normal');
});
test('disadvantage still cancels the benefit of hiding',async t=>{
 const f=await hiddenFixture(t);
 f.hero.conditions.push('poisoned');
 await f.effects(f.hide);
 assert.equal(aim(f,'one').mode,'normal');
 assert.equal(aim(f,'two').mode,'disadvantage');
});
test('changing the target does not transfer the benefit or leave it banked after a shot',async t=>{
 const f=await hiddenFixture(t);const other=await npc(f,'observer2');
 other.hp={current:12,max:12};other.ac=14;other.position={x:7,y:1};
 const s=f.ctx.state;s.scene.markers.push({id:other.id,...other.position});s.combat.hostileIds.push(other.id);
 s.combat.order.push({id:other.id});
 await f.effects(f.hide);
 assert.equal(aim({...f,foe:other},'one').mode,'normal');
 assert.equal(aim(f,'two').mode,'normal');
});

test('a held check from the previous accepted request is bound to its actor, observer and cost ledger',async t=>{
 const f=await hiddenFixture(t),{hero,foe,ctx,hide}=f;
 const pendingDecision='5 ft movement left. Stealth resolved, confirm Cunning Action Hide as a bonus action.';
 ctx.base.pendingDecision=pendingDecision;ctx.base.revision=2;
 ctx.state.pendingDecision=pendingDecision;ctx.state.revision=2;
 const b=ctx.state.combat.budgets[hero.id];b.movement=20;
 hero.effects.push({id:'mount-cost',name:'Dismounted — 15 ft spent',expiresRound:1,turnActorId:hero.id,sourceOperation:'walk'});
 const prior=structuredClone(ctx.state);
 const roll={originalPurpose:'Cunning Action: Hide',id:'archived-check',basis:'Stealth against '+foe.id,actorId:hero.id,
   source:'player_reported',faces:[13],sides:20,modifier:10,dc:10,total:23,success:true,mode:'normal',visibility:'public'};
 const evidence={rolls:[roll],operations:[{id:'walk',result:{actorId:hero.id,effects:[
   {kind:'effect',id:'mount-cost'},{kind:'position',actorId:hero.id,position:hero.position}]}}],
   authorityReviews:[{kind:'mechanical-resolution',decision:'authorized',playerQuote:'Dismount',operationId:'walk'},
     {kind:'player-attempt',decision:'authorized',playerQuote:'Hide'}]};
 f.store.history=()=>[{revision:2,role:'assistant',requestId:'held'}];
 f.store.request=()=>({expectedRevision:1,status:'committed',result:{state:prior,evidence}});
 roll.basis='Stealth against another observer';
 await assert.rejects(f.effects(hide),/held Hide/);
 roll.basis='Stealth against '+foe.id;
 const result=await f.effects(hide);
 assert.equal(result.effects[0].rollId,roll.id);assert.equal(result.effects[0].dismountDebit,15);
 assert.equal(ctx.evidence.rolls.length,0);
 const after=ctx.state.combat.budgets[hero.id];
 assert.deepEqual([after.action,after.bonus,after.movement],[1,0,5]);
 await assert.rejects(f.effects(hide),/bonus/);
});
