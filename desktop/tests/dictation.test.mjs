import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {checkIPC} from '../src/ipc-security.mjs';
import {DraftDictation, validateWav, MAX_WAV, speechPreferences, spellingHints, basicTranscript} from '../src/dictation.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {insertDictation} from '../src/renderer/draft-text.ts';
import {microphoneWav} from '../src/renderer/audio-devices.ts';

const key={campaignId:'test',token:randomUUID()}, origin='sdnd://app/index.html';
const wav=()=>microphoneWav(Float32Array.from({length:16000},(_,i)=>Math.sin(i*.1)*.25));
function fixture(t,engine='turbo'){
  const events=[],calls=[],settings={engine,vocabulary:'Théa, Elyr'},account={planEnabled:true,account:{id:'user'}};
  const provider={status:()=>account,respond:async()=>{throw Error('unexpected');}};
  const local={status:()=>({available:true,models:[{id:'small.en',installed:true},{id:'turbo',installed:true}]}),transcribe:async(...args)=>{calls.push(args);return '  ask the clerk  ';}};
  const view=()=>({character:{name:'Arno'},party:[{name:'Théa',goals:'private'}],scene:{name:'Hill Market',dmNotes:'private'},history:['private']});
  const session=new DraftDictation({provider,local,settings:()=>settings,view,notify:event=>events.push(event)});
  t.after(()=>session.cancel());
  return {session,events,settings,local,account,provider,calls};
}
test('microphone bridge accepts only application frame, campaign, session and bounded audio',()=>{
  for(const name of ['startDictation','finishDictation','retryDictation','cancelDictation']){
    const valid=['finishDictation','retryDictation'].includes(name)?{...key,wav:wav()}:key;
    assert.deepEqual(checkIPC(origin,name,valid),valid);
    assert.throws(()=>checkIPC('file:///other',name,valid));
    for(const input of [{raw:'text'},{token:42},{token:''},{campaignId:''},{path:'local.wav'},{command:'anything'}])
      assert.throws(()=>checkIPC(origin,name,{...valid,...input}));
  }
  for(const bytes of ['file',{},new Uint8Array(MAX_WAV+1),new Uint8Array(1),wav().subarray(2)])
    assert.throws(()=>checkIPC(origin,'finishDictation',{...key,wav:bytes}));
  assert.throws(()=>checkIPC(origin,'installSpeech',{model:'../../model'}));
  assert.throws(()=>checkIPC(origin,'setSpeech',{engine:'cloud',vocabulary:''}));
  assert.throws(()=>checkIPC(origin,'setSpeech',{engine:'turbo',vocabulary:'a'.repeat(281)}));
  assert.throws(()=>checkIPC(origin,'setSpeech',{engine:'cloud',vocabulary:'',url:'x'}));
  for(const method of ['permitAudioInput','audioStatus','cancelSpeechInstall'])assert.throws(()=>checkIPC(origin,method,{url:'x'}));
});
test('silence, forged or oversized WAV never reach the transcriber',async t=>{
  const {session,calls}=fixture(t);
  assert.deepEqual(validateWav(wav()),Buffer.from(wav()));
  const silence=wav();silence.fill(0,44);
  assert.throws(()=>validateWav(silence),/speech/);
  for(const offset of [0,4,10,16,20,22,24,28,32,34,36,40]){
    const b=wav();b[offset]^=128;
    assert.throws(()=>validateWav(b),/unsupported/);
  }
  for(const b of [silence,new Uint8Array(MAX_WAV+2),new Uint8Array(44)]){
    session.start(key);await assert.rejects(session.finish(key,b));assert.equal(session.active,false);
  }
  assert.deepEqual(calls,[]);
});
test('fresh and legacy preferences pick a verified local option while explicit choices stay put',()=>{
  const status={available:true,models:[{id:'small.en',installed:true,bundled:true},{id:'turbo',installed:true}]};
  const saved={engine:'cloud',vocabulary:'Orsaven'};
  assert.equal(speechPreferences({},status).engine,'small.en');
  assert.equal(spellingHints({scene:{name:'North Quay, Orsaven'}},'Orsaven'),'Orsaven, North Quay');
  assert.deepEqual(speechPreferences(saved,status),{engine:'turbo',vocabulary:'Orsaven'});
  for(const engine of ['windows','small.en','turbo'])assert.equal(speechPreferences({engine},status).engine,engine);
  status.models[1].installed=false;
  assert.equal(speechPreferences(undefined,status).engine,'small.en');
  assert.equal(speechPreferences(saved,status).engine,'small.en');
  assert.equal(saved.engine,'cloud');
  status.available=false;
  assert.deepEqual(speechPreferences(saved,status),{vocabulary:'Orsaven'});
});
test('missing speech model or missing runtime opens setup before listening',t=>{
  const {session,settings,local}=fixture(t,'');
  local.status=()=>({available:true,models:[]});
  for(const engine of ['','cloud','turbo','small.en']){
    settings.engine=engine;
    assert.deepEqual(session.start(key),{setup:true});assert.equal(session.active,false);
  }
});
test('local dictation uses only selected model, spoken language and public names, with no cloud fallback',async t=>{
  for(const engine of ['small.en','turbo']){
    const {session,calls,local,events}=fixture(t,engine);
    assert.deepEqual(session.start(key),{started:true,engine});assert.equal(calls.length,0);
    assert.throws(()=>session.start(key),/already/);
    await assert.rejects(session.finish({...key,campaignId:'other'},wav()),/no longer/);
    assert.deepEqual(await session.finish(key,wav()),{text:'ask the clerk'});
    assert.equal(calls[0][0],engine);assert.equal(calls[0][2].language,engine==='small.en'?'en':'auto');
    assert.equal(calls[0][2].prompt,'Théa, Elyr, Arno, Hill Market');
    assert.deepEqual(events,[]);
    local.transcribe=async()=>{throw Error('offline failure');};
    session.start(key);await assert.rejects(session.finish(key,wav()),/offline failure/);
  }
  assert.equal(spellingHints({party:[null],dmNotes:'secret'},'A,B,C'),'A, B, C');
});
test('an old online preference transcribes offline without consulting the account',async t=>{
  const {session,account,provider,calls}=fixture(t,'cloud');
  account.planEnabled=false;
  provider.status=provider.respond=()=>assert.fail('Account transport touched by dictation');
  assert.equal('provider' in session,false);
  assert.equal(session.start(key).engine,'turbo');
  assert.deepEqual(await session.finish(key,wav()),{text:'ask the clerk'});
  assert.equal(calls.length,1);
});
test('ChatGPT transport blocks audio before catalog, authentication or network access',async()=>{
  let touched=0;
  const trap=()=>{touched++;throw Error('unexpected access');};
  const p=new ChatGPTProvider({auth:{status:trap,models:trap,accessToken:trap},fetchImpl:trap});
  const part={type:'input_audio',audio_url:'data:audio/wav;base64,AAA'};
  for(const input of [[part],[{role:'user',content:[part]}],[{role:'user',content:part}]]){
    await assert.rejects(p.respond({model:'gpt-6.3-astra',input}),{code:'unsupported_request'});
  }
  assert.equal(touched,0);
});
test('empty and oversized local results do not become draft text',async t=>{
  const {session,local}=fixture(t);
  for(const text of ['','[NO_SPEECH]','a'.repeat(20001)]){
    local.transcribe=async()=>text;session.start(key);
    await assert.rejects(session.finish(key,wav()),/speech|limit/);
  }
});
test('cancellation stops a pending call, late results cannot overwrite a new session',async t=>{
  const {session,local,events}=fixture(t);
  const deferred=Promise.withResolvers();let signal;
  local.transcribe=async(_id,_b,options)=>{signal=options.signal;return deferred.promise;};
  session.start(key);const pending=session.finish(key,wav());
  await assert.rejects(session.finish(key,wav()),/no longer/);
  const next={...key,token:randomUUID()};
  assert.equal(session.cancel(next),false);assert.equal(session.cancel(key),true);assert.ok(signal.aborted);
  session.start(next);deferred.resolve('stale');await assert.rejects(pending,/cancelled/);
  assert.equal(session.active,true);assert.deepEqual(events,[{type:'dictation',...key,stage:'cancelled'}]);
});
test('insertion preserves selection, spacing, existing text and caret position',()=>{
  assert.deepEqual(insertDictation('I wait here','ask the clerk',2,6),{value:'I ask the clerk here',caret:15});
  assert.equal(insertDictation('Hello','world',5,5).value,'Hello world');
  assert.equal(insertDictation('Wait','!',4,4).value,'Wait!');
  assert.equal(insertDictation('Test','  ',0,4).value,'Test');
});
if(process.platform==='win32')test('basic speech accepts in-memory audio from the Windows synthesizer when available',async t=>{
  // A cold Windows runner can take more than 20 seconds to initialize
  // System.Speech. Bound sample generation like the recognition process.
  const speech=spawnSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',String.raw`$ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Speech
    if([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers().Count -eq 0){exit 3}
    $s=New-Object System.Speech.Synthesis.SpeechSynthesizer
    if($s.GetInstalledVoices().Count -eq 0){exit 3}
    $m=New-Object System.IO.MemoryStream
    $s.SetOutputToWaveStream($m)
    $s.Speak('Please open the door and look outside.')
    $s.SetOutputToNull()
    [Console]::Write([Convert]::ToBase64String($m.ToArray()))
    $s.Dispose()`],{timeout:90000,windowsHide:true,encoding:'utf8'});
  assert.ifError(speech.error);
  if(speech.status===3){t.diagnostic('Windows speech audio test unavailable');return;}
  assert.equal(speech.status,0,speech.stderr);
  const result=await basicTranscript(Buffer.from(speech.stdout.trim(),'base64'),new AbortController().signal);
  t.diagnostic(result.trim()?'Windows recognized synthetic speech':'Windows accepted test audio without recognizing words');
});
