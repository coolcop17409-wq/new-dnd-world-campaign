import {modelConfig} from './online-run.mjs';
import {CampaignStore} from '../../src/store.mjs';
import {GameService} from '../../src/game.mjs';
import {join,basename,dirname} from 'node:path';
import {realpathSync,cpSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

export async function replay(auth,prefs,profile){
 const paths=process.env.SDND_RETRY_PATH.split(';');
 assert.ok(paths.length<=60&&new Set(paths).size===paths.length);
 let interruptions=0;
 for(const path of paths){
  try{await resumeCopy(auth,prefs,profile,path);interruptions=0;}
  catch(error){
   console.log('Replay stopped',basename(path),error.code||error.name);
   if(!['response_incomplete','request_interrupted'].includes(error.code)||++interruptions>=3)throw error;
  }
 }
}
async function resumeCopy(auth,prefs,profile,path){
 const qa=realpathSync(tmpdir()),trial=realpathSync(path);
 assert.equal(dirname(dirname(trial)),qa);
 assert.match(basename(trial),/^trial-[A-Za-z0-9]{6}$/);
 assert.match(basename(dirname(trial)),/^sdnd-online-[A-Za-z0-9]{6}$/);
 const records=readFileSync(join(dirname(trial),'observations.ndjson'),'utf8').trim().split('\n').map(x=>JSON.parse(x));
 const dir=mkdtempSync(join(qa,'sdnd-resume-'));console.log(dir);
 const copy=join(dir,'copy');cpSync(trial,copy,{recursive:true,errorOnExist:true,force:false});
 let db=new CampaignStore(copy);
 try{
  const pending=db.db.prepare("SELECT campaign_id AS id, id AS rid,expected_revision AS rev FROM requests WHERE status='failed'").all();
  assert.equal(pending.length,1);
  const [{id,rid,rev}]=pending;
  const s=db.load(id);assert.ok(!s.sourceImport&&s.name.startsWith('Trial sample.')&&s.character.name==='Reed'&&s.revision===rev);
  const original=records.find(row=>'Trial '+row.id===s.name&&['request_interrupted','response_incomplete','service_unavailable','UNRECORDED_ROLL'].includes(row.error)&&!row.checked);
  assert.ok(original,'Retry only a supported interrupted test request.');
  const inputs=db.request(id,rid),dice=db.receipts(id,rid).filter(x=>x.operationId.startsWith('dice:'));
  const config=modelConfig(auth,prefs,profile),respond=config.provider.respond.bind(config.provider);
  let calls=0;config.provider.respond=async o=>{assert.ok(++calls<=24);return respond(o)};
  const service=new GameService({...config,store:db}),start=Date.now();
  try{await service.retry({campaignId:id,requestId:rid})}
  catch(e){
   writeFileSync(join(dir,'failure.json'),JSON.stringify({id:original.id,original:original.error,error:e.code||e.name,originalDice:dice.length,calls,ms:Date.now()-start,reopened:false}));
   throw e;
  }
  const ms=Date.now()-start;
  db.close();db=new CampaignStore(copy,{readOnly:true});
  const result=db.request(id,rid),after=db.load(id);
  assert.equal(result.status,'committed');assert.equal(inputs.input,result.input);assert.equal(db.pending(id).length,0);
  assert.ok(after.revision===rev||after.revision===rev+1);
  for(const old of dice)assert.deepEqual(db.requestReceipt(id,rid,old.operationId).result,old.result);
  const allDice=db.receipts(id,rid).filter(r=>r.operationId.startsWith('dice:'));
  const reply=db.history(id,4).at(-1);
  assert.equal(reply.role,'assistant');assert.ok(reply.content.trim());
  const ev=result.result.evidence;
  for(const saved of dice)assert.ok(ev.rolls.some(roll=>roll.id===saved.result.id&&roll.total===saved.result.total),'Original die missing from committed evidence');
  const duplicates=dice.filter(r=>allDice.some(t=>t.operationId!==r.operationId&&r.result.semanticOperation===t.result.semanticOperation&&r.result.actorId===t.result.actorId&&r.result.purpose===t.result.purpose));
  assert.equal(duplicates.length,0,'A previously rolled operation drew another die.');
  const out={id:original.id,original:original.error,calls,ms,originalDice:dice.length,totalDice:allDice.length,rolls:result.result.evidence.rolls.map(x=>x.purpose),delta:after.revision-rev,reopened:true};
  writeFileSync(join(dir,'reply.json'),JSON.stringify({text:reply.content,operations:ev.operations.map(x=>x.kind),outcomes:ev.outcomes,rolls:ev.rolls}));
  writeFileSync(join(dir,'result.json'),JSON.stringify(out));console.log(JSON.stringify(out));
 }finally{db.close()}
}
