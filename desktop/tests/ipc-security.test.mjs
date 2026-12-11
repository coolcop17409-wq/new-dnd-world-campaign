import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {checkIPC,safeApplicationFile,allowedExternal} from '../src/ipc-security.mjs';
test('IPC admits only application origin and narrow commands',()=>{
 assert.deepEqual(checkIPC('sdnd://app/index.html','bootstrap',{}),{});
 for(const source of ['https://evil.test/','file:///tmp/index.html','sdnd://app.evil/index.html']) assert.throws(()=>checkIPC(source,'bootstrap',{}));
 assert.throws(()=>checkIPC('sdnd://app/index.html','exec',{cmd:'anything'}));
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
