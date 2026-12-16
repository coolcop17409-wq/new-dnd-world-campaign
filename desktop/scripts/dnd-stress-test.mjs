// Local operation-level checks for docs/DND_STRESS_TEST_PLAN.md.
// From desktop use Node 24 and run node scripts/dnd-stress-test.mjs
// Optional --export writes new synthetic saves beside the report.
// No account, model, source save or live writer.
// This tests the game and persistence, not a model's interpretation of text.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempDisposableSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {basename,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {prepareSourceImport} from '../src/campaign-import.mjs';
import {sourceFixture} from '../tests/fixtures/source-import-fixture.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {recall} from '../src/campaign-memory.mjs';
const scratch=mkdtempDisposableSync(join(tmpdir(),'sdnd-departure-'));
const dir=scratch.path,content=loadBundledContent();
assert.equal(dirname(dir),tmpdir());
assert.ok(basename(dir).startsWith('sdnd-departure-'));
process.once('exit',()=>scratch.remove());
const out=join('test-results','departures',new Date().toISOString().replaceAll(':','-'));
mkdirSync(out,{recursive:true});
const data={version:JSON.parse(readFileSync('package.json')).version,node:process.version,method:'disposable scripted operations',cases:[]};
const cash=a=>a.currency?a.currency.cp+10*a.currency.sp+100*a.currency.gp:null;
const where=s=>s.scene.locationId||s.scene.id;
const here=(id,name)=>({kind:'location',id,name,description:'A short public walk from the landing.',localFiction:true});
const npc=(id,name,locationId)=>({kind:'actor',id,name,locationId,description:'A worker at the landing.',localFiction:true,visible:true});
const fact=(id,text)=>({kind:'discovery',subject:'fact',id,text,certainty:'observed'});
const offer=(id,title,terms,offererId='warden')=>({kind:'quest',id,title,description:terms,terms,offererId,status:'offered'});
const choice=(id,status,expectedStatus='offered')=>({kind:'quest',id,status,expectedStatus});
const digest=s=>({revision:s.revision,location:where(s),clock:s.clock,next:s.pendingDecision,quests:Object.fromEntries(s.known.quests.map(q=>[q.id,q.status])),purse:cash(s.character)});
const same=(a,b)=>{for(const k of ['character','party','scene','clock','known','combat','world','pendingDecision','revision'])assert.deepEqual(a[k],b[k],k)};
const seedFiles={};
let item;
async function setup(source){
 let store,game,id;
 const folder=join(dir,randomUUID());
 function open(){store=new CampaignStore(folder);game=new GameService({store,content,model:'fixture',conversationMode:'open'});
   // Authority here is a scripted test input, reviewed separately in signed-in play.
   game.authorizeDMOperation=async(_,op)=>{item.authority.push(op.kind)};}
 open();
 const load=()=>store.load(id);
 const restore=file=>store.importCampaign(file,{validateState:s=>game.validateImport(s)}).id;
 if(seedFiles[source])id=restore(seedFiles[source]);
 else if(source==='sale')id=store.create(prepareSourceImport(sourceFixture({configure({state}){state.actors.v.purse_cp=500;}}))).id;
 else if(source==='import')id=store.create(prepareSourceImport(sourceFixture())).id;
 else id=game.createCampaign({name:'Stress copy',characterName:'Arlen',starterId:'fighter',delegateDice:true}).id;
 const home=where(load()),pc=load().character.id;
 const speak=(speakerId,statement)=>({kind:'dialogue',speakerId,statement,audienceIds:[pc]});
 const walk=(toId,minutes=5)=>({kind:'travel',fromId:where(load()),toId,minutes,actorIds:[pc],description:'Follow the open public towpath to the marked stop.'});
 const place=(name,label)=>[here(name,label),{kind:'discovery',subject:'location',id:name,text:'The sign at the landing shows the route.'}];
 const turn=async(input,events,next,opts={})=>{
   const state=load(),base=structuredClone(state),requestId=randomUUID(),expectedRevision=state.revision;
   const request=store.beginRequest(id,{requestId,expectedRevision,input,command:{kind:'chat',conversationVersion:1}});
   const ref='fixture/landing-accounts';
   const evidence={operations:[],outcomes:[],rolls:[],sources:[{path:ref}]};
   const ctx={id,state,base,request,content:game.contentFor(state),modern:true,openDM:true,evidence};
   for(const event of events){
     const args={operationId:randomUUID(),basis:'Explicit action and observed facts in the disposable landing test.',
       sourceRefs:event.kind==='actor_stats'||event.effects?[ref]:[]};
     if(event.kind==='waitThrough'){
       const now=()=>state.clock.day*1440+state.clock.minute;
       const end=now()+event.minutes;
       for(let i=0;now()<end||game.dueSchemes(state).length;i++){
         assert.ok(i<12,'A due plan failed to advance.');
         const due=game.dueSchemes(state)[0];
         if(due){
           assert.equal(due.id,'nessa-search','Unexpected development requires its own adjudication.');
           const review=game.reviewScheme(ctx,{operationId:randomUUID(),schemeId:due.id,basis:'Review the existing timed search at its scheduled minute.'});
           (item.reviews??=[]).push({at:now(),event:review.outcome.kind});
         }else{
           const cutoff=Math.min(end,...state.world.schemes.filter(s=>s.status!=='resolved'&&s.nextDue!=null).map(s=>s.nextDue));
           await executeDMAdjudication(game,ctx,'record_fiction',{...args,operationId:randomUUID(),
             eventJson:JSON.stringify({...event,kind:'time',minutes:cutoff-now()})});
         }
       }
     }else if(event.effects)await executeDMAdjudication(game,ctx,'apply_effects',{...args,effectsJson:JSON.stringify({actorId:event.by||pc,budget:'none',effects:event.effects})});
     else await executeDMAdjudication(game,ctx,'record_fiction',{...args,eventJson:JSON.stringify(event)});
   }
   state.pendingDecision=next;state.revision++;
   const commit={requestId,expectedRevision,state,evidence,assistant:events.filter(e=>e.statement).map(e=>e.statement).join(' ')+' '+next};
   store.commit(id,commit);
   if(opts.retry){store.commit(id,commit);assert.equal(store.history(id,4).filter(r=>r.requestId===requestId).length,2)}
   return load();
 };
 const reopen=()=>{const s=load();store.close();open();same(load(),s);item.reopened=true};
 const pack=name=>{const p=join(dir,name+'.sdndsave');store.exportCampaign(id,p);seedFiles[name]=p;return p};
 const available=(i)=>load().known.quests.find(q=>q.id===i);
 return {home,pc,load,turn,speak,walk,place,available,reopen,pack,restore,close:()=>store.close(),recall:q=>recall(store,load(),q)};
}
async function check(name,source,body){
 item={name,source,authority:[]};data.cases.push(item);const f=await setup(source);
 try{item.before=digest(f.load());await body(f);item.status='pass';}
 catch(e){item.status='failed';item.error=String(e.message).slice(0,350);}
 finally{item.after=digest(f.load());f.close();}
}
const terms='Watch the red cargo barge on its next crossing. No payment or deadline.';
async function give(f){
 const {turn,home,speak,place}=f;
 await turn('I ask what work is available and look at the directions.',[npc('warden','Port warden',home),npc('clerk','Freight clerk',home),
  ...place('workshop','Glass workshop'),...place('hill','Harbor overlook'),...place('town','Upper landing'),
  speak('warden',terms),offer('escort','Barge escort',terms)],'Do you want to escort the red barge?');
}
for(const source of ['new','import']){
 const key='offer-'+source;
 await check('disclose-'+source,source,async f=>{await give(f);f.pack(key);assert.equal(f.available('escort').terms,terms)});
 for(const code of source==='new'?['Q1','Q2','Q3','Q4','Q5','Q6','Q3-hill','Q3-closure-glass','Q3-closure-hill']:['Q3','Q5']){
 await check(code+'-'+source,key,async f=>{
  const {turn,speak,walk,load,home,available}=f;
  const first=load(),branch=code.slice(0,2),refusal=['Q3','Q6'].includes(branch),accepted=['Q4','Q5'].includes(branch);
  const expected=refusal?'declined':accepted?'accepted':'offered';
  const target=code.includes('hill')?'hill':'workshop',closed=code.includes('closure');
  if(closed)await turn('I read the harbor sign.',[fact('closed','The outer pier is closed for repairs. Both paths go by the upper lane.')],'Which path?');
  if(branch==='Q2')await turn("I haven't decided. I'll ask about it tomorrow.",[fact('defer','No decision was made. The player may ask tomorrow.')],'What will you do while deciding?');
  if(refusal||accepted)await turn(refusal?"No. I don't want this job. Please don't ask again.":'I agree to watch the red barge under those terms.',[choice('escort',expected)],'Where next?');
  if(branch==='Q5')await turn("I'm quitting. I'm leaving without telling the warden.",[walk('town')],'What will you do at the upper landing?');
  await turn('I walk to the '+target+'.',[walk(target,closed?10:5)],'What will you look at?');
  await turn('I study the view.',[fact('detail',target==='hill'?'The northern jetty is visible.':'The cutter is scoring a blue pane.')],'What do you want to sketch?');
  await turn('I sketch the outline for ten minutes.',[{kind:'time',minutes:10,description:'Sketching on the public path.'}],'Keep working on the sketch?');
  assert.equal(where(load()),target);assert.equal(load().clock.minute,first.clock.minute+(closed?20:15)+(branch==='Q5'?5:0));
  assert.equal(available('escort').status,expected);
  f.reopen();assert.equal(load().pendingDecision,'Keep working on the sketch?');
  if(refusal)await turn('I visit the upper landing.',[walk('town')],'Return?');
  await turn('I return and look around without asking for work.',[walk(home),speak('clerk','The outer pilings are due for a survey.')],'Keep the sketch or ask about the survey?');
  assert.equal(available('escort').status,expected);assert.equal(available('escort').terms,terms);
  assert.deepEqual(load().character.currency,first.character.currency);assert.deepEqual(load().character.inventory,first.character.inventory);
  if(branch==='Q6'){
    await turn('Is this job still available? I am only asking.',[speak('warden',terms),{...choice('escort','offered','declined'),revisit:true}],'Accept it?');
    assert.equal(available('escort').status,'offered');
    await turn('I accept the original terms.',[choice('escort','accepted')],'When will you start?');
    assert.equal(available('escort').status,'accepted');f.reopen();
  }
  if(branch==='Q5')item.limit='Exit intention only in original transcript. No explicit withdrawal status or refund applied.';
  if(branch==='Q2')item.limit='Reminder is a fact. The offer status stays offered.';
 });
 }
}
for(const alias of [false,true])await check(alias?'renamed-repeat':'same-id-control','offer-new',async f=>{
 await f.turn('No, do not ask again.',[choice('escort','declined')],'Leave?');
 try{await f.turn('I ask the clerk about the weather.',[offer(alias?'safety':'escort',alias?'Cargo safety':'Barge escort',terms,'clerk')],'Will you guard the barge?');}
 catch(e){assert.match(e.message,/refusal|offerer/);item.blocked=e.message;return}
 assert.fail('The second offer reached the journal without a player request.');
});
await check('ferry-baseline','offer-new',async f=>{
 const {turn,speak,place}=f;
 await turn('I turn down the escort. What else do you need?',[choice('escort','declined'),speak('clerk','Meet me here at noon tomorrow.'),offer('meet','Courier meeting','Meet the courier at the landing tomorrow at noon.','clerk'),
 speak('warden','Please look for my missing ledger whenever you can.'),offer('ledger','Missing ledger','Look for the ledger when convenient. No deadline.'),...place('slip','River slip')],
 'Will you agree to either request?');
 await turn("I'll meet the courier at noon tomorrow and look for the ledger when I can.",[choice('meet','accepted'),choice('ledger','accepted')],'Where do you want to go?');
 f.pack('ferry');
});
for(const action of ['tell','leave','stay'])await check('ferry-'+action,'ferry',async f=>{
 const {turn,speak,walk,load,pc,home}=f,before=load();
 await turn('I ask what a used boat costs without agreeing to buy.',[speak('clerk','A patched skiff costs twenty gold. The slip is open.')],'Inspect it or stay?');
 if(action==='tell')await turn('I tell the courier directly that I will miss the meeting.',[speak('clerk','I understand. I will not wait.')],'Travel?');
 if(action!=='stay'){
  await turn('I visit the slip.',[walk('slip')],'What do you want to inspect?');
  await turn('I examine the boat.',[fact('hull','The skiff has two patches along its hull.')],'Where next?');
  await turn('I change plans to visit the upper landing.',[walk('town')],'What are you looking for?');
 }
 const duration=1440+721-load().clock.minute;
 await turn('I wait here until just after noon on the following day.',[{kind:'waitThrough',minutes:duration,description:'Remain at this location until the meeting has passed without claiming recovery.'}],'Ask about the meeting?');
 assert.deepEqual(item.reviews.map(r=>r.event),['seeking-watch','request-delivered']);
 f.reopen();
 const arrived=load();
 assert.equal(arrived.clock.day,before.clock.day+1);assert.equal(arrived.clock.minute,721);
 assert.equal(where(arrived),action==='stay'?home:'town');
 if(action!=='stay')await turn('I return without buying a boat.',[walk(home)],'Speak to the courier?');
 await turn('I ask the clerk what happened.',[speak('clerk',action==='tell'?'You gave me notice.':action==='stay'?'You were here at noon.':'I waited until noon. You missed it.')],'What will you do about the ferry?');
 assert.deepEqual(load().character.currency,before.character.currency);assert.deepEqual(load().character.inventory,before.character.inventory);
 assert.equal(f.available('escort').status,'declined');assert.equal(f.available('ledger').status,'accepted');
 item.limit='Direct statements and elapsed time supplied. No automatic meeting adjudication asserted.';
});
await check('promise-50','offer-new',async f=>{
 await f.turn("I'll return the borrowed case by dusk. I'm not agreeing to deliver the letter.",[f.speak('clerk','The case is due by dusk. I will have someone else deliver the letter.')],'Where next?');
 for(let n=0;n<50;n++)await f.turn('I study the mooring marked '+n+'.',[fact('post-'+n,'Post '+n+' has a painted cap.')],'Which marker next?');
 f.reopen();
 const results=f.recall('What was I meant to bring back before dark?');
 item.paraphraseHit=results.results.some(r=>JSON.stringify(r).includes('borrowed case'));
 item.explicitHit=f.recall('case dusk letter').results.some(r=>JSON.stringify(r).includes('borrowed case'));
 assert.equal(item.explicitHit,true);
 assert.equal(item.paraphraseHit,true,'Top recall results missed the paraphrased promise.');
 if(process.argv.includes('--export'))f.pack('promise');
});
const funds=(actorId,sp)=>({kind:'actor_stats',actorId,currency:{gp:0,sp,cp:0}});
const agreement=(fromId,toId,terms)=>({kind:'relationship',fromId,toId,public:true,disposition:'Accepts this exact exchange.',
 agreement:{kind:'exchange',...terms}});
await check('one-pane-retry','sale',async f=>{
 const {turn,home,pc,load,speak}=f;
 await turn('How much is a pane? Just quoting.',[npc('glazier','Glass seller',home),funds('glazier',8),
   {kind:'item',id:'blue-pane',name:'Blue pane',description:'A square of blue glass.',ownerId:'glazier',locationId:home,quantity:2,localFiction:true},
   {kind:'discovery',subject:'item',id:'blue-pane'},speak('glazier','Fifty copper each.')],'Buy one?');
 const ledger=()=>{const s=load();return [cash(s.character),cash(s.world.actors.find(a=>a.id==='glazier')),
   s.world.objects.find(o=>o.id==='blue-pane').quantity,s.character.inventory.find(o=>o.definitionId==='blue-pane')?.quantity||0]};
 assert.deepEqual(ledger(),[500,80,2,0]);
 await turn('I buy one pane for fifty copper.',[agreement('glazier',pc,{itemId:'blue-pane',quantity:1}),
   {effects:[{kind:'currency',fromId:pc,toId:'glazier',amountCp:50,beforeCp:500},
   {kind:'pickup',toId:pc,objectId:'blue-pane',quantity:1,before:2}]}],'Where will you take the pane?',{retry:true});
 f.reopen();item.afterRetry=ledger();assert.deepEqual(item.afterRetry,[450,130,1,1]);
 if(process.argv.includes('--export'))f.pack('trade');
});
await check('Q5-advance','new',async f=>{
 const {home,turn,pc,speak,walk,place,load}=f;
 const terms='Inspect the quay tomorrow for a five silver advance. Return any unearned amount.';
 await turn('Tell me about the inspection.',[npc('foreman','Wharf foreman',home),funds('foreman',8),...place('town','Upper landing'),
   speak('foreman',terms),offer('inspect','Quay inspection',terms,'foreman')],'Take the job?');
 const before=cash(load().character);
 await turn('I accept those terms and receive the advance.',[choice('inspect','accepted'),agreement('foreman',pc,{amountCp:50}),
   {effects:[{kind:'currency',fromId:'foreman',toId:pc,amountCp:50,beforeCp:80}]}],'What next?');
 await turn("I quit and leave without telling the foreman.",[walk('town')],'What about the advance?');
 f.reopen();assert.equal(cash(load().character),before+50);
 assert.equal(cash(load().world.actors.find(a=>a.id==='foreman')),30);
 assert.equal(f.available('inspect').terms,terms);
 item.limit='Advance and original terms persisted. Withdrawal exists only in the player transcript.';
});
for(const ending of ['walk','unavailable','early'])await check('ending-'+ending,'offer-new',async f=>{
 const {turn,available,walk,load,home,pc}=f;
 const first=cash(load().character);
 if(ending==='walk')await turn('I refuse and walk away.',[choice('escort','declined'),walk('hill')],'Where do you sketch?');
 else{
   await turn('I agree to guard the crossing.',[choice('escort','accepted')],'Where next?');
   if(ending==='unavailable')await turn('I go to the upper landing without the warden.',[walk('town')],'Seek another witness?');
   else await turn('I watch from the unobstructed pier until the barge arrives.',[
    {kind:'time',minutes:10,description:'Watch the red barge complete its short crossing from the public pier.'},
    {kind:'attempt',actorId:pc,description:'Observe the entire crossing in clear weather.',outcome:'succeeded'},
    fact('arrived','The red barge reached the other side.'),choice('escort','completed','accepted')],'Spend time here?');
 }
 await turn('I take ten quiet minutes to sketch.',[{kind:'time',minutes:10,description:'Sketch in peace.'}],'Put the sketch away?');
 f.reopen();
 if(where(load())!==home)await turn('I return to the landing.',[walk(home)],'How do I spend the afternoon?');
 assert.equal(available('escort').status,{walk:'declined',unavailable:'accepted',early:'completed'}[ending]);
 assert.equal(cash(load().character),first);assert.equal(load().known.quests.length,1);
 if(process.argv.includes('--export')&&ending==='early')f.pack('ending');
});
if(process.argv.includes('--export')){
 for(const k of ['ferry','offer-new','promise','trade','ending'])if(seedFiles[k])writeFileSync(join(out,k+'.sdndsave'),readFileSync(seedFiles[k]),{flag:'wx'});
}
writeFileSync(join(out,'results.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
if(data.cases.some(c=>c.status==='failed'))process.exitCode=1;
