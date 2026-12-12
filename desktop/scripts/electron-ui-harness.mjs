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
await import('../src/main.mjs');
