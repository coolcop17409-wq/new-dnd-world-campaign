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
 // Synthetic microphone, real capture, permission checks, IPC and editor.
 app.commandLine.appendSwitch('use-fake-device-for-media-stream');
 const {LocalWhisper}=await import('../src/local-whisper.mjs');
 LocalWhisper.prototype.status=()=>({available:true,models:[{id:'small.en',bytes:190098681,installed:true}]});
 let firstClip;
 LocalWhisper.prototype.transcribe=async function(model,wav){
   if(model!=='small.en'||wav.readUInt32LE(24)!==16000||wav.length<3200)throw Error('Unexpected recording');
   if(!firstClip){firstClip=Buffer.from(wav);throw Error('Synthetic local engine failure');}
   if(!firstClip.equals(wav))throw Error('The retry lost the recording');
   return 'ask the clerk';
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
 const {ChatGPTAuth}=await import('../src/auth.mjs');
 ChatGPTAuth.prototype.status=()=>({connected:true,planEnabled:true,accounts:[]});
 // These prerecorded provider fixtures verify UI and persistence, not live web
 // search. GitHub atlas bytes remain real; unrelated reference searches have
 // an explicit synthetic empty response instead of a nondeterministic network.
 const {ReferenceImages}=await import('../src/reference-images.mjs');
 ReferenceImages.prototype.search=async function(){return {results:[],notice:'Synthetic UI fixture: no Internet image result is supplied.'};};
}
await import('../src/main.mjs');
