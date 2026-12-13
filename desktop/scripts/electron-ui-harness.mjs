// Test-only entry point. This cloud executor denies AF_UNIX, so Chromium's
// process singleton cannot open its socket. Do not ship this file in builds.
// The production entry point retains Electron's real single-instance lock.
import { app, dialog } from 'electron';
if(!process.env.SDND_TEST_USER_DATA) throw new Error('Dedicated test data directory required');
if(process.env.SDND_CLOUD_TCP_ONLY==='1') {
 process.env.SDND_TEST_STREAM_HOLD_MS='2500';
 app.requestSingleInstanceLock=()=>true;
 // A headless cloud runner cannot dismiss a native startup error dialog.
 // Preserve the error as stderr and allow production's catch handler to exit.
 dialog.showErrorBox=(title,message)=>process.stderr.write(`[SDND test startup error] ${title}: ${message}\n`);
}
if(process.env.SDND_TEST_PROVIDER==='second-wind') {
 // Replace the audio device only in this unshipped test harness. Exercise the
 // production session controller, preload gesture check, IPC and chat editor.
 const {DraftDictation}=await import('../src/dictation.mjs');
 const {EventEmitter}=await import('node:events');
 const {PassThrough}=await import('node:stream');
 DraftDictation.prototype.openMicrophone=function(){
   const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null});
   child.kill=()=>{child.killed=true;child.stdout.end();};
   child.stdin.on('data',line=>{
     if(String(line).trim()==='done')child.stdout.write('finished\r\n');
   });
   setImmediate(()=>{
     if(!child.killed)child.stdout.write('listening\r\nwords '+Buffer.from('ask the clerk').toString('base64')+'\r\n');
   });
   return child;
 };

 const {ChatGPTProvider}=await import('../src/provider.mjs');
 const {installUIProviderFixture}=await import('./ui-provider-fixture.mjs');
 installUIProviderFixture(ChatGPTProvider);
}
if(process.env.SDND_TEST_PROVIDER==='homebrew') {
 const {ChatGPTProvider}=await import('../src/provider.mjs');
 const {installHomebrewUIFixture}=await import('./homebrew-ui-provider-fixture.mjs');
 installHomebrewUIFixture(ChatGPTProvider);
}
if(process.env.SDND_TEST_PROVIDER==='dialogue') {
 const {ChatGPTProvider}=await import('../src/provider.mjs');
 const {installDialogueUIFixture}=await import('./dialogue-ui-provider-fixture.mjs');
 installDialogueUIFixture(ChatGPTProvider);
}
if(process.env.SDND_TEST_PROVIDER==='model-settings') {
 const {ChatGPTAuth}=await import('../src/auth.mjs');
 let catalogues=0;
 ChatGPTAuth.prototype.status=function(){return {connected:true,planEnabled:true,connecting:false,error:null,account:{id:'synthetic-settings-account',label:'Synthetic settings fixture',active:true},accounts:[]};};
 ChatGPTAuth.prototype.models=async function(){catalogues++;return catalogues===1?[{slug:'fixture-thinking',display_name:'Fixture thinking model',reasoningEfforts:['low','medium','high'],defaultReasoningEffort:'medium'}]:[{slug:'different-fixture-model',display_name:'Different fixture model'}];};
}
if(process.env.SDND_TEST_PROVIDER==='visuals') {
 const {ChatGPTProvider}=await import('../src/provider.mjs');
 const {installVisualUIFixture}=await import('./visual-ui-provider-fixture.mjs');
 installVisualUIFixture(ChatGPTProvider);
}
if(['second-wind','homebrew','dialogue'].includes(process.env.SDND_TEST_PROVIDER)) {
 const {ChatGPTProvider}=await import('../src/provider.mjs');
 const {installVisualCoverageFixture}=await import('./visual-ui-coverage-fixture.mjs');
 installVisualCoverageFixture(ChatGPTProvider);
}
if(['second-wind','homebrew','dialogue','visuals'].includes(process.env.SDND_TEST_PROVIDER)) {
 // These prerecorded provider fixtures verify UI and persistence, not live web
 // search. GitHub atlas bytes remain real; unrelated reference searches have
 // an explicit synthetic empty response instead of a nondeterministic network.
 const {ReferenceImages}=await import('../src/reference-images.mjs');
 ReferenceImages.prototype.search=async function(){return {results:[],notice:'Synthetic UI fixture: no Internet image result is supplied.'};};
}
await import('../src/main.mjs');
