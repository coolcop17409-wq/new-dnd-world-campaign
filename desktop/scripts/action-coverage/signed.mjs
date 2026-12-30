import {app,safeStorage} from 'electron';
import {ChatGPTAuth} from '../../src/auth.mjs';
import {readFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const profile=realpathSync(process.env.COVERAGE_PROFILE);
assert.equal(profile,realpathSync(process.env.SDND_TEST_USER_DATA));
assert.match(profile,/[\\/](signed30|signed37)[\\/]profile$/i);
app.setPath('userData',profile);
if(!app.requestSingleInstanceLock())app.exit(3);
else app.whenReady().then(async()=>{
 try{
 const prefs=JSON.parse(readFileSync(join(profile,'preferences.json'),'utf8'));
 assert.equal(resolve(prefs.saveFolder),join(profile,'campaigns'));
 const auth=new ChatGPTAuth({storageDir:join(profile,'connection'),safeStorage,openExternal:async()=>{throw Error('Cannot sign in during QA')}});
 const status=auth.status();console.log('QA profile',JSON.stringify({connected:status.connected,enabled:status.planEnabled,model:prefs.model,effort:prefs.reasoningEffort}));
 assert.ok(status.planEnabled&&status.connected&&prefs.model,'QA sign-in required');
 if(process.argv.includes('--check-model')){
  const entries=await auth.models({refresh:true});
  assert.ok(entries.some(row=>row.slug===prefs.model),'QA model no longer listed');
  console.log('QA model still available');
 }else if(process.argv.includes('--advancement')){
  const {runAdvancement}=await import('./advancement.mjs');
  await runAdvancement(auth,prefs,profile);
 }else if(process.argv.includes('--replay')){
  const {replay}=await import('./replay.mjs');
  await replay(auth,prefs,profile);
 }else if(process.argv.includes('--pilot')||process.argv.includes('--sample')||process.argv.includes('--retest')){
  const {run}=await import('./online-run.mjs');
  await run(auth,prefs,profile,process.argv.includes('--pilot'),process.argv.includes('--retest'));
 }
 app.exit(0);
 }catch(error){console.error('QA halted',error.code||error.name,String(error.message).slice(0,130));app.exit(1)}
});
