import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {checkIPC} from '../src/ipc-security.mjs';
import {DraftDictation, validateWav, MAX_WAV, spellingHints, basicTranscript} from '../src/dictation.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {insertDictation} from '../src/renderer/draft-text.ts';
import {microphoneWav} from '../src/renderer/audio-devices.ts';

const key={campaignId:'test',token:randomUUID()}, origin='sdnd://app/index.html';
const wav=()=>microphoneWav(Float32Array.from({length:16000},(_,i)=>Math.sin(i*.1)*.25));
function fixture(t,engine='turbo'){
  const events=[],calls=[],settings={engine,vocabulary:'Théa, Elyr'},account={planEnabled:true,account:{id:'user'}};
  const provider={status:()=>account,respond:async()=>{throw Error('unexpected');}};
  const local={status:()=>({models:[{id:settings.engine,installed:true}]}),transcribe:async(...args)=>{calls.push(args);return '  ask the clerk  ';}};
  const view=()=>({character:{name:'Arno'},party:[{name:'Théa',goals:'private'}],scene:{name:'Hill Market',dmNotes:'private'},history:['private']});
  const session=new DraftDictation({provider,local,settings:()=>settings,view,notify:event=>events.push(event)});
  t.after(()=>session.cancel());
  return {session,events,settings,local,account,provider,calls};
}
test('microphone bridge accepts only application frame, campaign, session and bounded audio',()=>{
  for(const name of ['startDictation','finishDictation','cancelDictation']){
    const valid=name==='finishDictation'?{...key,wav:wav()}:key;
    assert.deepEqual(checkIPC(origin,name,valid),valid);
    assert.throws(()=>checkIPC('file:///other',name,valid));
    for(const input of [{raw:'text'},{token:42},{token:''},{campaignId:''},{path:'local.wav'},{command:'anything'}])
      assert.throws(()=>checkIPC(origin,name,{...valid,...input}));
  }
  for(const bytes of ['file',{},new Uint8Array(MAX_WAV+1),new Uint8Array(1),wav().subarray(2)])
    assert.throws(()=>checkIPC(origin,'finishDictation',{...key,wav:bytes}));
  assert.throws(()=>checkIPC(origin,'installSpeech',{model:'../../model'}));
  assert.throws(()=>checkIPC(origin,'setSpeech',{engine:'cloud',vocabulary:'a'.repeat(281)}));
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
test('first use requires setup, missing models and accounts fail before listening',t=>{
  const {session,settings,account,local}=fixture(t,'');
  assert.deepEqual(session.start(key),{setup:true});assert.equal(session.active,false);
  settings.engine='cloud';account.planEnabled=false;
  assert.throws(()=>session.start(key),/Connect/);
  settings.engine='turbo';local.status=()=>({models:[]});
  assert.throws(()=>session.start(key),/Download/);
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
test('opt-in audio uses a standalone streamed Responses call with no gameplay tools or history',async t=>{
  const {session,account,calls}=fixture(t,'cloud');
  const requests=[];
  const auth={status:()=>account,accessToken:async()=>'fixture',models:async()=>[{slug:'gpt-6.3-astra'}]};
  session.provider=new ChatGPTProvider({auth,fetchImpl:async(url,opts)=>{
    requests.push({url,opts});
    const output=[{type:'message',role:'assistant',content:[{type:'output_text',text:'Do not spend gold.'}]}];
    const event={type:'response.completed',response:{id:'fake',status:'completed',output}};
    return new Response('data: '+JSON.stringify(event)+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
  }});
  session.start(key);assert.deepEqual(requests,[]);
  const b=wav();
  assert.deepEqual(await session.finish(key,b),{text:'Do not spend gold.'});
  assert.equal(requests.length,1);assert.deepEqual(calls,[]);
  const {url,opts}=requests[0], body=JSON.parse(opts.body);
  assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.redirect,'error');
  assert.equal(body.store,false);assert.equal(body.stream,true);assert.equal(body.tools,undefined);
  assert.equal(body.model,'gpt-6.3-astra');assert.match(body.instructions,/Théa, Elyr, Arno, Hill Market/);
  assert.doesNotMatch(body.instructions,/private/);
  assert.deepEqual(body.input,[{role:'user',content:[{type:'input_audio',audio_url:'data:audio/wav;base64,'+Buffer.from(b).toString('base64')}]}]);
});
test('account changes, refusals and no speech never insert text or silently switch engines',async t=>{
  const {session,account,provider,calls}=fixture(t,'cloud');
  session.start(key);account.account.id='other';
  await assert.rejects(session.finish(key,wav()),/account changed/);
  for(const code of ['usage_limit','model_unavailable','unexpected']){
    provider.respond=async()=>{throw Object.assign(Error('private'),{code});};
    session.start(key);
    await assert.rejects(session.finish(key,wav()),/local dictation/);
  }
  for(const text of ['','[NO_SPEECH]','a'.repeat(20001)]){
    provider.respond=async()=>({text});session.start(key);
    await assert.rejects(session.finish(key,wav()),/speech|limit/);
  }
  assert.deepEqual(calls,[]);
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
    $s.Dispose()`],{timeout:20000,encoding:'utf8'});
  if(speech.status===3){t.diagnostic('Windows speech audio test unavailable');return;}
  assert.equal(speech.status,0,speech.stderr);
  const result=await basicTranscript(Buffer.from(speech.stdout.trim(),'base64'),new AbortController().signal);
  t.diagnostic(result.trim()?'Windows recognized synthetic speech':'Windows accepted test audio without recognizing words');
});
