import {GameService} from '../../src/game.mjs';
import {CampaignStore} from '../../src/store.mjs';
import {ChatGPTProvider} from '../../src/provider.mjs';
import {WorldRepository} from '../../src/world-retrieval.mjs';
import {VisualRepository} from '../../src/visual-repository.mjs';
import {ProjectGuidance} from '../../src/project-guidance.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {scene,schedule,pilot,primary} from './scene.mjs';
import {catalog} from './fixtures.mjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,writeFileSync,appendFileSync,rmSync} from 'node:fs';
import assert from 'node:assert/strict';
export function modelConfig(auth,prefs,profile){
 const provider=new ChatGPTProvider({auth,requestTimeoutMs:90000});
 return {model:prefs.model,reasoningEffort:prefs.reasoningEffort,provider,characterCatalog:catalog,conversationMode:'open',content:loadBundledContent(),
 worldRepository:new WorldRepository({cacheDir:join(profile,'world-cache')}),visualRepository:new VisualRepository({cacheDir:join(profile,'visual-cache'),streamMaps:true}),projectGuidance:new ProjectGuidance({cacheDir:join(profile,'project-guidance')})};
}
// Fresh phrasings are a separate robustness cohort. Keep source IDs for
// comparison and separate result IDs so no earlier evidence is replaced.
const variants={
 'sample.cleric.L5.2':[
  'I want to hit the deck, spring back up, and Dodge if I am back on my feet. Leave the turn open.',
  'I go prone. I get back to my feet with half my movement. Only then do I Dodge. Pause before ending my turn.',
  'I drop to the ground prone and immediately rise, then Dodge if I managed to stand. Stop there.'],
 'sample.sorcerer.L8.2':[
  'I go prone, then try to get back on my feet right away. If I can stand, I Dodge. Keep my turn open.',
  'Drop prone, rise again using half my movement, then take Dodge only if I am upright. Do not pass my turn.',
  'I drop flat and immediately try to stand. Only after I stand, take the Dodge action. No other actions.'],
 'sample.monk.L2.1':[
  'I punch the Shadow once. No ki or extra attacks, and leave my turn open.',
  'One unarmed strike at the adjacent Shadow. Stop after that strike. No bonus action.',
  'I use my action to make a single unarmed strike against the Shadow. Leave all optional features and the rest of my turn to me.']
};
export async function run(auth,prefs,profile,isPilot,retest=false){
 const root=mkdtempSync(join(tmpdir(),'sdnd-online-'));
 const file=join(root,'observations.ndjson');
 console.log(root);
 const requested=retest?process.env.SDND_RETEST_IDS?.split(',').filter(Boolean):null;
 const checkpoints=retest&&process.argv.includes('--checkpoints');
 const varied=retest&&process.argv.includes('--variants');
 if(checkpoints)assert.ok(!isPilot&&!requested&&!varied);
 if(varied)assert.ok(!isPilot&&!requested);
 const tests=checkpoints?Object.entries({
  strike:'Yes. Use one unarmed strike against the mouther for the compulsory attack. No optional riders. Keep my turn open.',
  reaction:'Continue the required movement north, resolving the mouther’s opportunity decision and any mandatory rolls. Do not end my turn or take voluntary actions.',
  stand:variants['sample.sorcerer.L8.2'][2]
 }).map(([checkpoint,phrase])=>{
  const row=[...schedule.find(r=>r[0]==='sample.sorcerer.L8.2')];
  row.sourceId=row[0];row[0]+='.'+checkpoint;row.phrase=phrase;row.checkpoint=checkpoint;return row;
 }):varied?Object.entries(variants).flatMap(([id,phrases])=>phrases.map((prompt,index)=>{
  const row=[...schedule.find(r=>r[0]===id)];
  row.sourceId=id;row[0]=id+'.v'+(index+1);row.phrase=prompt;
  return row;
 })):requested?.length?requested.map(id=>schedule.find(row=>row[0]===id)):retest?pilot.filter(row=>row[5]==='Compound action'):isPilot?pilot:primary;
 assert.ok(tests.every(Boolean)&&new Set(tests).size===tests.length);
 const start=Number(process.env.SDND_FIRST_CASE||0),limit=Number(process.env.SDND_CASES||0);
 assert.ok(Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=tests.length-start);
 const config=modelConfig(auth,prefs,profile),{provider}=config;
 let failures=0,calls=0,usage,blocked=null;
 const respond=provider.respond.bind(provider);
 const budget=Math.max(24,limit*12);
 console.log('Synthetic testing only. Sequential call ceiling',budget);
 provider.respond=async o=>{
  if(blocked)throw blocked;
  assert.ok(++calls<=budget,'Review call budget');
  const t=Date.now();
  try{
   const response=await respond({...o,onRecovery:reason=>{
    assert.ok(++calls<=budget,'Review replacement call budget');
    usage.recoveries.push(reason);
   }});
   if(response.usage){usage.measured++;usage.input+=response.usage.input_tokens||0;usage.output+=response.usage.output_tokens||0;}
   usage.rounds.push({ms:Date.now()-t,tools:response.toolCalls.map(x=>x.name)});
   return response;
  }catch(e){
   if(/limit|auth|account|permission|login|ineligible/i.test(e.code||''))blocked=e;
   throw e;
  }
 };
 for(const [i,row]of tests.slice(start,start+limit).entries()){
  const beforeCalls=calls,dir=mkdtempSync(join(root,'trial-'));
  let db=new CampaignStore(dir),timer=0,firstText=null;
  usage={input:0,output:0,measured:0,recoveries:[],rounds:[]};
  const out={id:row[0],category:row[5],model:prefs.model,effort:prefs.reasoningEffort,pilot:isPilot,checked:false,usage,start:row[8],history:row[9],allies:row[7],creature:row[6]};
  try{
   const service=new GameService({...config,store:db});
   const {id,prompt:originalPrompt,base}=await scene(service,row);
   const prompt=row.phrase||originalPrompt;
   if(varied||checkpoints)out.sourceId=row.sourceId;
   if(retest){out.pilot=true;out.retest=true}
   if(!isPilot&&row[9]==='Long'){
    for(let n=0;n<100;n++){
     const requestId=randomUUID();
     db.beginRequest(id,{requestId,input:'Review the old watch '+n,expectedRevision:n});
     db.commit(id,{requestId,expectedRevision:n,state:{...base,revision:n+1},assistant:'The past watch is on file. No new commitment.',evidence:{synthetic:true}});
    }
   }
   if(!isPilot&&row[8]==='Cold'){db.close();db=new CampaignStore(dir);service.store=db}
   const s=db.load(id);
   let requestId=randomUUID();
   assert.equal(s.id,id);assert.equal(s.character.level,row[2]);
   timer=Date.now();
   const delta=chunk=>{if(firstText===null&&typeof chunk==='string'&&chunk.trim())firstText=Date.now()-(out.clicked||timer)};
   if(process.env.SDND_COVERAGE_UI==='1'){
    const {exercise}=await import('./renderer.mjs');
    requestId=await exercise(service,id,prompt,s.revision,config,out,delta);
    timer=out.clicked;
   }else await service.submit({campaignId:id,requestId,expectedRevision:s.revision,input:prompt,command:{kind:'chat',conversationVersion:1}},delta);
   const result=db.request(id,requestId),state=db.load(id),ev=result.result.evidence;
   out.ms=Date.now()-timer;out.visibleMs=firstText;
   const dice=db.receipts(id,requestId).filter(r=>r.operationId.startsWith('dice:'));
   out.diceReceipts=dice.length;
   out.heldDice=dice.filter(r=>!ev.rolls.some(x=>x.id===r.result.id)).length;
   out.rounds=ev.providerRounds;out.rolls=ev.rolls.map(x=>x.originalPurpose||x.purpose);
   out.operations=ev.operations.map(o=>o.kind);out.revisionDelta=state.revision-s.revision;
   const text=db.history(id,4).at(-1).content;
   out.local=ev.context?.coverage?.declaredCombat===1;
   out.actions=ev.outcomes.map(x=>x.action||x.kind).filter(Boolean);
   out.status=ev.turnStatus?.kind;
   out.actor=state.combat?.order[state.combat.index]?.id;
   out.round=state.combat?.round;
   out.reaction=!!state.combat?.pendingReaction;
   out.playerHp=state.character.hp.current;
   out.playerReaction=state.combat?.budgets?.[state.character.id]?.reaction;
   out.playerRolls=ev.rolls.filter(x=>x.actorId===s.character.id).map(x=>x.originalPurpose||x.purpose);
   out.decision=!!ev.nextDecision?.trim();
   out.uptime=process.uptime();
   out.rss=process.memoryUsage().rss;
   out.issues=ev.completionFeedback?.map(r=>r.reason);
   const opening=s.combat?.budgets?.[s.character.id]?.moutherStart;
   if(opening){
    out.opening=ev.operations.filter(x=>x.kind==='turn-start').map(x=>x.result);
    out.startVerified=out.opening.length>0&&out.opening[0].checks?.map(x=>x.trait).join('|')===[
     ...(opening.some(x=>x.ground)?['Aberrant Ground']:[]),...(opening.some(x=>x.noise)?['Gibbering']:[])
    ].join('|')&&out.opening[0].checks.every(x=>x.save.automatic||ev.rolls.some(r=>r.id===x.save.id&&r.dc===10))&&
     out.opening[0].checks.every(x=>x.trait!=='Gibbering'||x.save.success||ev.rolls.some(r=>r.id===x.die?.id&&r.sides===8));
   }
   writeFileSync(join(root,row[0]+'.json'),JSON.stringify({prompt,text,next:ev.nextDecision||state.pendingDecision,operations:out.operations,rolls:out.rolls,outcomes:ev.outcomes,publicRolls:ev.rolls.filter(x=>x.visibility==='public')}));
   assert.equal(result.status,'committed');assert.equal(db.pending(id).length,0);
   assert.ok([0,1].includes(out.revisionDelta));assert.ok(text.trim().length);
   db.close();db=new CampaignStore(dir,{readOnly:true});
   assert.deepEqual(db.load(id),state);
   assert.equal(db.history(id,4).at(-1).content,text);
   assert.deepEqual(db.request(id,requestId).result.evidence.rolls,ev.rolls);
   assert.equal(db.request(id,requestId).input,prompt);
   assert.equal(db.pending(id).length,0);
   if(process.env.SDND_COVERAGE_UI==='1')assert.ok(out.ms>=out.uiMs&&out.uiMs>=out.serviceMs);
   out.checked=true;
   if(row[4]==='Combat'){
    const b=state.combat?.budgets[state.character.id];
    if(row[5]==='Player action')out.goal=out.rolls.includes('attack')&&(!b||b.action===0);
    if(row[5]==='Compound action')out.goal=!!b&&b.action===0&&b.movement===s.character.speed-Math.floor(s.character.speed/2)&&!state.character.conditions.some(x=>(x.id||x)==='prone')&&state.character.effects.some(x=>x.id==='dodge')&&state.combat.index===0;
    if(row[5]==='Handoff')out.goal=!state.combat||state.combat.round>1||!!state.combat.pendingReaction;
    if(opening&&!out.startVerified)out.goal=false;
    if(checkpoints){
     out.checkpoint=row.checkpoint;
     out.repeatedStart=out.rolls.some(p=>/^(aberrant-ground-save|gibbering-save|gibbering-table|gibbering-direction)$/.test(p));
     const reaction=ev.operations.find(x=>['mouther-bite','mouther-pass'].includes(x.kind))?.result;
     if(reaction)out.reaction=reaction;
     if(row.checkpoint==='strike')out.goal=out.rolls.filter(p=>p==='attack').length===1&&b?.attacksRemaining===0;
     if(row.checkpoint==='reaction')out.goal=!!reaction&&!b?.moutherOpportunity&&(!reaction.bite?.hit||!!reaction.bite.proneSave||state.character.hp.current===0);
     out.goal=out.goal&&!out.repeatedStart&&state.combat?.index===0;
    }
   }
   failures=0;
  }catch(e){
   out.error=e.code||e.name;out.failureMs=timer?Date.now()-(out.clicked||timer):null;
   if(e.providerCode&&/^[\w-]{1,45}$/.test(e.providerCode))out.providerCode=e.providerCode;
   out.detail=String(e.message).replace(/https?:\S+|[\w-]{45,}/g,'…').slice(0,150);
   failures++;
  }finally{
   db.close();out.calls=calls-beforeCalls;appendFileSync(file,JSON.stringify(out)+'\n');
   console.log(i+start,row[0],out.error||'saved',out.ms, out.calls, out.goal??'-');
   if(out.checked)rmSync(dir,{recursive:true,force:true});
  }
  if(blocked||calls>=budget||failures>=3||/LIMIT|AUTHENTICATION|CONNECTION|ACCOUNT|UNAVAILABLE|LOGIN/i.test(out.error||''))throw Error('Review failed tests or service availability before continuing');
 }
}
