import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {checkIPC,safeApplicationFile,allowedExternal} from '../src/ipc-security.mjs';
test('IPC admits only application origin and narrow commands',()=>{
 assert.deepEqual(checkIPC('sdnd://app/index.html','bootstrap',{}),{});
 for(const source of ['https://evil.test/','file:///tmp/index.html','sdnd://app.evil/index.html']) assert.throws(()=>checkIPC(source,'bootstrap',{}));
 assert.throws(()=>checkIPC('sdnd://app/index.html','exec',{cmd:'anything'}));
});
test('gameplay IPC accepts chat and rejects panel commands or separate dice submissions',()=>{
 const chat={campaignId:'local',requestId:'message',expectedRevision:2,input:'Approach the woman and ask about work.'};
 assert.deepEqual(checkIPC('sdnd://app/index.html','submit',chat),chat);
 assert.deepEqual(checkIPC('sdnd://app/index.html','submit',{...chat,input:'I rolled 14.'}),{...chat,input:'I rolled 14.'});
 for(const extra of [{command:{kind:'action',actionId:'cast',spellId:'magic-missile'}},{command:null},{targetId:'someone'},{faces:[20]},{rolls:[{faces:[20]}]}])assert.throws(()=>checkIPC('sdnd://app/index.html','submit',{...chat,...extra}),{code:'CHAT_INPUT_REQUIRED'});
 assert.throws(()=>checkIPC('sdnd://app/index.html','provideRolls',{requestId:'message',faces:[20]}),{code:'INVALID_COMMAND'});
 assert.throws(()=>checkIPC('sdnd://app/index.html','submit',{...chat,input:''}),/chat message/);
});
test('local asset routing rejects escape and encoded traversal',()=>{
 assert.equal(safeApplicationFile('/app/dist','/app.js'),path.resolve('/app/dist/app.js'));
 for(const p of ['/../secret','/%2e%2e/secret','/a\\..\\secret','/%00x']) assert.equal(safeApplicationFile('/app/dist',p),null);
});
test('only official sign-in and usage routes may launch system browser',()=>{
 assert.equal(allowedExternal('https://auth.openai.com/api/accounts/authorize?client_id=x'),true);
 assert.equal(allowedExternal('https://chatgpt.com/settings/usage'),true);
 for(const u of ['file:///etc/passwd','https://auth.openai.com.evil/api/accounts/authorize','https://chatgpt.com/','https://evil@chatgpt.com/settings/usage']) assert.equal(allowedExternal(u),false);
});
