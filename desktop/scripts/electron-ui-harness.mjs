// Test-only entry point. This cloud executor denies AF_UNIX, so Chromium's
// process singleton cannot open its socket. Do not ship this file in builds.
// The production entry point retains Electron's real single-instance lock.
import { app } from 'electron';
if(!process.env.SDND_TEST_USER_DATA) throw new Error('Dedicated test data directory required');
if(process.env.SDND_CLOUD_TCP_ONLY==='1') app.requestSingleInstanceLock=()=>true;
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
await import('../src/main.mjs');
