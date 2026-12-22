// Scripted narrative-state trials. The harness supplies fictional observations,
// player choices and permissions. Only the app mutates quests, title and party.
import {GameService} from '../../src/game.mjs';
import {CampaignStore} from '../../src/store.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {executeDMAdjudication as execute} from '../../src/dm-adjudication.mjs';
import {readCampaignContextTool} from '../../src/conversation-context.mjs';
import {advance} from '../../src/level-up.mjs';
import {cast} from '../../src/companion-cast.mjs';
import {titleOffer} from '../../tests/fixtures/title-offer.mjs';
import {catalog,fixture,classRow} from './fixtures.mjs';
import {report} from './arena.mjs';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const arcs=[
 ['courier','rogue','Orla','missing courier','wet bootprints|departing cart|ferryman’s lie|stranded courier|decoy satchel|safe passage'],
 ['expedition','druid','Bren','lost expedition','broken rope|divided tracks|boulder trap|shelter|cache of rations|new approach'],
 ['business','cleric','Mira','potters’ contract','purchase price|storage sheds|wages|clay quality|boat hire|accounts'],
 ['loyalties','fighter','Jori','divided patrol','invitation|local feud|rival request|shared watch|parting|return'],
 ['warning','bard','Tarn','bridge warning','pledge|flood forecast|rival crisis|smoke signal|messenger|evacuation'],
 ['upgrade','wizard','Indra','rescue training','river ford|training yard|milestone|guard duty|map room|night crossing']
];
const run=report('stories'),content=loadBundledContent();
const people=cast.filter(x=>x.region==='orath');
const where=s=>s.scene.locationId||s.scene.id;
const actor=(id,name,site)=>({kind:'actor',id,name,locationId:site,visible:true,description:'A resident looking for news of the river.',localFiction:true,knowledge:['Private code '+id]});
const speak=(id,statement)=>({kind:'dialogue',speakerId:id,statement,audienceIds:['hero']});
const fact=(id,text)=>({kind:'discovery',subject:'fact',id,text,certainty:'observed'});
async function journey([key,role,name,purpose,steps],variant){
 const root=mkdtempSync(join(tmpdir(),'sdnd-story-')),folder=join(root,'db');
 let store,game,id,s,offer,good=false;
 const open=()=>{
  store=new CampaignStore(folder);game=new GameService({store,content,model:'fixture',characterCatalog:catalog,conversationMode:'open'});
  game.authorizeDMOperation=async()=>({authorized:true});
 };
 try{
 open();
 const first=fixture([classRow(role,1)]);
 id=game.createCampaign({name:key==='business'?'Isolated title trial':'Trial '+key,characterChoices:first.input,delegateDice:true,firstAdventureId:'orath'}).id;
 if(key==='business')offer=await titleOffer(game,id,{operating:true,priceCp:100});
 s=store.load(id);store.stopCampaignWork(id,s.revision);
 const teller=key==='business'?'mira':'speaker';
 const initialPurse=structuredClone(s.character.currency);
 const subjects=steps.split('|'),trace=[];
 const lessons=['perception','investigation','insight','history','survival','persuasion'];
 for(let i=0;i<30;i++){
  const stage=Math.floor(i/5),phase=i%5,subject=subjects[stage],events=[];
  const lead='trial-'+key,action='evidence-'+key+'-'+i;
  let input,skill;
  if(i===0){
   input='I ask '+name+' about the '+purpose+'.';
   if(!offer)events.push(actor(teller,name,where(s)));
   events.push(actor('double',name,where(s)),speak(teller,'The Larkglass crossing is north.'),{kind:'quest',id:lead,title:purpose,description:'Investigate the '+purpose+'.',terms:'Investigate the '+purpose+'. No payment or deadline.',offererId:teller,status:'offered'});
  }else if(i===1){
   input=variant?'I accept the stated assignment.':'I decline that assignment.';
   events.push({kind:'quest',id:lead,status:variant?'accepted':'declined',expectedStatus:'offered'});
  }else if(i===2&&offer){
   input=variant?offer.input:'Please repeat the price. I am not buying.';
   events.push(variant?offer.deed:speak(teller,'The price stays at one hundred copper.'));
  }else if(key==='loyalties'&&[2,3,4,6,7,19,27].includes(i)){
   const p=people[i<=4?i-2:i===7?1:0],how=i===19?'leave':'join';
   input=i<=4?'I approach '+p.name+'.':how==='leave'?'I ask '+p.name+' to stay here.':'I invite '+p.name+' to travel with me.';
   if(i<=4)events.push({kind:'meet_companion',recruitId:p.id});
   else if(i===7&&!variant){input='I decline the second invitation.';events.push(speak('companion-'+p.id,'I will wait here.'))}
   else events.push({...speak('companion-'+p.id,'Agreed.'),companion:how});
  }else if(i===15){
   input='I check the revised crossing directions with '+name+'.';
   events.push(speak(teller,'Correction. The Larkglass crossing is east, not north.'));
  }else if(key==='warning'&&i===18){
   input=variant?'I warn the messenger explicitly.':'I keep the warning to myself.';
   events.push(variant?{...speak(teller,'The ford will flood.'),audienceIds:['double']}:fact(action,'The ford is still clear.'));
  }else if(phase===0){
   input='I ask '+name+' what changed about the '+subject+'.';
   events.push(speak(teller,'I marked the '+subject+' on the river map.'));
  }else if(phase===1||phase===3){
   skill=lessons[(stage+phase+(variant?1:0))%lessons.length];
   input='I use '+skill+' to assess the '+subject+'.';
  }else if(phase===2){
   input='I check the label for the '+subject+' against the notes.';
   events.push(fact(action,'The register places the '+subject+' in section '+(stage+1)+'.'));
  }else{
   input=variant?'I share my observations about the '+subject+' with '+name+'.':'I keep my notes on the '+subject+' private.';
   events.push(variant?speak(teller,'I received your report on the '+subject+'.'):fact(action,'No public notice about the '+subject+' is posted.'));
  }
  const expectedRevision=s.revision,requestId=randomUUID();
  const request=store.beginRequest(id,{requestId,input,command:{kind:'chat',conversationVersion:1},expectedRevision});
  const path='synthetic/local-terms.md';
  const ctx={id,request,base:structuredClone(s),state:s,content:game.contentFor(s),modern:true,roster:true,openDM:true,evidence:{operations:[],outcomes:[],rolls:[],sources:[{path}]}};
  for(const event of events)await execute(game,ctx,'record_fiction',{operationId:randomUUID(),eventJson:JSON.stringify(event),sourceRefs:event.kind==='deed'?[path]:[],basis:'Synthetic exercise with the stated witness and explicit player direction.'});
  let reply=events.map(x=>x.statement||x.text||x.status||x.kind).join(' ');
  if(skill){
   const cmd={kind:'action',actionId:'check',skillId:skill};
   ctx.request={...request,command:cmd};const result=game.perform(ctx,{...cmd,operationId:action,dc:12,basis:'Fixed test for the '+subject+'.'});
   assert.equal(result.roll.success,result.roll.total>=12);
   reply='Check for the '+subject+' '+(result.roll.success?'succeeded':'failed')+'.';
  }
  if((key==='loyalties'&&i===1)||(key==='upgrade'&&[3,7,11,15,19,23,27].includes(i))){
   const level=s.character.level+1;
   const target=fixture(variant&&level>=3?[classRow(role,level-1),classRow('fighter',1)]:[classRow(role,level)]);
   advance(s,{previous:structuredClone(s.character),compiled:target.character,summary:{level},choices:target.input},requestId,{},catalog);
   assert.equal(s.character.level,level);
  }
  s.pendingDecision='What do you do about the '+subjects[Math.min(Math.floor((i+1)/5),5)]+' next?';s.revision++;
  const commit={requestId,expectedRevision,state:s,evidence:ctx.evidence,assistant:reply+' '+s.pendingDecision};
  store.commit(id,commit);if(i%4===0)store.commit(id,commit);
  if([7,16,26].includes(i)){store.close();open()}
  const restored=store.load(id);
  assert.deepEqual(restored,s);assert.equal(store.history(id,2).length,2);
  assert.ok(!JSON.stringify(restored.known).includes('Private code'));
  if(i>=1)assert.equal(restored.known.quests.find(q=>q.id===lead).status,variant?'accepted':'declined');
  if(key==='business'&&i>=2)assert.equal(restored.world.events.filter(e=>e.kind==='deed').length,variant?1:0);
  if(!offer||!variant)assert.deepEqual(restored.character.currency,initialPurse);
  trace.push({input,revision:s.revision,rolls:ctx.evidence.rolls.length,party:s.party.length});s=restored;
 }
 const history=readCampaignContextTool({store,state:s,name:'campaign_history_search',args:{query:'Larkglass'}});
 assert.ok(JSON.stringify(history.rows[0]).includes('east'));
 if(key==='warning')assert.equal(JSON.stringify(s.world.actors.find(x=>x.id==='double').knowledge).includes('ford will flood'),variant);
 if(key==='loyalties')assert.equal(s.party.length,variant?2:1);
 const save=join(root,'story.sdndsave');store.exportCampaign(id,save);
 const imported=store.importCampaign(save).id;assert.notEqual(imported,id);
 const after=store.load(imported);
 for(const k of ['pendingDecision','revision','character','clock','party','known'])assert.deepEqual(after[k],s[k],k);
 good=true;return {trace,reopens:3,imported:true,level:s.character.level};
 }finally{store?.close();if(good)rmSync(root,{recursive:true,force:true})}
}
for(const arc of arcs)for(const variant of [false,true]){
 await run.test(arc[0]+'.'+(variant?'accept':'decline'),()=>journey(arc,variant));
 const last=run.cases.at(-1);console.log(last.id,last.pass,last.message?.slice(0,100)||'');
}
run.finish();
