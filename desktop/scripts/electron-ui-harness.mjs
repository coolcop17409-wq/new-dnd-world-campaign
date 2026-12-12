// Test-only entry point. This cloud executor denies AF_UNIX, so Chromium's
// process singleton cannot open its socket. Do not ship this file in builds.
// The production entry point retains Electron's real single-instance lock.
import { app, dialog } from 'electron';
if(!process.env.SDND_TEST_USER_DATA) throw new Error('Dedicated test data directory required');
if(process.env.SDND_CLOUD_TCP_ONLY==='1') {
 app.requestSingleInstanceLock=()=>true;
 // A headless cloud runner cannot dismiss a native startup error dialog.
 // Preserve the error as stderr and allow production's catch handler to exit.
 dialog.showErrorBox=(title,message)=>process.stderr.write(`[SDND test startup error] ${title}: ${message}\n`);
}
if(process.env.SDND_TEST_PROVIDER==='second-wind') {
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
await import('../src/main.mjs');
