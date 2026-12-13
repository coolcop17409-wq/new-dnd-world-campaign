import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {checkIPC} from '../src/ipc-security.mjs';
import {DraftDictation,speechProgram} from '../src/dictation.mjs';
import {insertDictation} from '../src/renderer/draft-text.ts';

function fixture(t){
  const events=[],children=[],key={campaignId:'test',token:randomUUID()};
  const session=new DraftDictation(event=>events.push(event));
  session.openMicrophone=()=>{
    const proc=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null});
    proc.kill=()=>{proc.killed=true;};
    children.push(proc);return proc;
  };
  t.after(()=>{session.cancel();for(const child of children)child.stdout.end();});
  return {events,session,key,children};
}
const words=text=>'words '+Buffer.from(text).toString('base64')+'\r\n';
test('microphone bridge only accepts an application origin and a campaign plus unique token',()=>{
  const key={campaignId:'campaign',token:randomUUID()};
  for(const name of ['startDictation','finishDictation','cancelDictation']){
    assert.deepEqual(checkIPC('sdnd://app/index.html',name,key),key);
    assert.throws(()=>checkIPC('file:///other',name,key));
    for(const input of [{...key,raw:'text'},{...key,token:42},{...key,token:''},{...key,campaignId:''},{...key,path:'local.wav'},{...key,command:'anything'}])
      assert.throws(()=>checkIPC('sdnd://app/index.html',name,input));
  }
});
test('only the active voice draft can finish, including final speech arriving during drain',t=>{
  const {events,session,key,children}=fixture(t);
  session.start(key);assert.throws(()=>session.start(key));
  const c=children.at(-1);
  assert.equal(session.finish(key),false);
  c.stdout.write('listening\r\n'+words('I ask'));
  assert.equal(session.finish({...key,campaignId:'different'}),false);
  assert.equal(session.cancel({...key,token:randomUUID()}),false);
  assert.equal(session.finish(key),true);
  assert.equal(c.stdin.read().toString(),'done\n');
  c.stdout.write(words('Éloïse about her brother.')+'finished\r\n');
  assert.deepEqual(events.at(-1),{type:'dictation',...key,stage:'complete',text:'I ask Éloïse about her brother.'});
  assert.ok(c.killed&&!session.active);
  c.emit('close',0);assert.equal(events.at(-1).stage,'complete');
});
test('cancelling discards late recognition and child failure never writes raw detail to the draft',t=>{
  const {events,session,key,children}=fixture(t);
  session.start(key);
  const c=children[0];
  c.stdout.write('listening\n'+words('Draft only'));
  assert.equal(session.cancel(),true);assert.ok(c.killed);
  session.start({...key,token:randomUUID()});
  c.stdout.write(words('late')+'finished\n');c.emit('close');
  assert.equal(events.at(-1).stage,'cancelled');assert.equal(session.active,true);
  children[1].emit('error',Error('private path or command'));
  assert.equal(events.at(-1).stage,'error');assert.doesNotMatch(events.at(-1).message,/private path/);
  assert.ok(!events.some(e=>e.stage==='complete'));
});
test('silent recording leaves the draft unchanged and the microphone closed',t=>{
  const {events,session,key,children}=fixture(t);
  session.start(key);
  children[0].stdout.write('listening\n');
  session.finish(key);children[0].stdout.write('finished\n');
  assert.match(events.at(-1).message,/No speech/);assert.ok(!session.active);
});
test('speech inserts at the caret with spacing or replaces selected words',()=>{
  assert.deepEqual(insertDictation('I wait here','ask the clerk',2,6),{value:'I ask the clerk here',caret:15});
  assert.equal(insertDictation('I look.','around',6,6).value,'I look around.');
  assert.equal(insertDictation('','the name is Åse',0,0).value,'the name is Åse');
  assert.equal(insertDictation('I wait','  ',2,6).value,'I wait');
  assert.equal(insertDictation('I look','around',6,6).value,'I look around');
});
test('Windows helper has a fixed local device and bounded lifetime; exercise in-memory speech when Windows supports it',t=>{
  assert.ok(speechProgram.includes('engine.SetInputToDefaultAudioDevice();'));
  assert.ok(speechProgram.includes('finished.WaitOne(140000)'));
  assert.doesNotMatch(speechProgram,/https?:|Start-Process|Invoke-Expression|WriteAll|SetOutputToWaveFile/);
  if(process.platform!=='win32')return t.diagnostic('Static boundaries only. Native speech requires Windows.');
  // No microphone on runners. Keep the production recognition code, replace
  // only its input and let the end of the synthetic wave finish the session.
  const source=speechProgram
    .replace("Add-Type -AssemblyName System.Speech","try { Add-Type -AssemblyName System.Speech } catch { Write-Output 'speech assembly missing'; exit 0 }")
    .replace('using (var engine = new SpeechRecognitionEngine())', 'if (SpeechRecognitionEngine.InstalledRecognizers().Count==0) { Report("no recognizers");return; }\n        using (var engine = new SpeechRecognitionEngine(SpeechRecognitionEngine.InstalledRecognizers()[0]))')
    .replace('engine.SetInputToDefaultAudioDevice();',[
      'var stream = new System.IO.MemoryStream();',
      'using (var synth = new System.Speech.Synthesis.SpeechSynthesizer()) {',
      '   if (synth.GetInstalledVoices().Count==0) { Report("no synthetic voice");return; }',
      '   synth.SetOutputToWaveStream(stream);',
      '   synth.Speak("I will speak to the woman at the market.");',
      '   synth.SetOutputToNull();',
      '}',
      'stream.Position=0;',
      'engine.SetInputToWaveStream(stream);'
    ].join('\n'))
    .replace('reader.Start();','// no stdin for this test')
    .replace('140000','18000');
  assert.ok(!source.includes('SetInputToDefaultAudioDevice'));
  const run=spawnSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoLogo','-NoProfile','-NonInteractive','-Command',source],{windowsHide:true,timeout:30000,encoding:'utf8'});
  assert.equal(run.status,0,run.stderr||String(run.error));
  if(/no recognizers|speech assembly missing|no synthetic voice/.test(run.stdout))
    return t.diagnostic('Windows speech audio test unavailable on runner: '+run.stdout.trim());
  assert.match(run.stdout,/listening/);assert.match(run.stdout,/finished/);
  const text=run.stdout.match(/words ([A-Za-z0-9+/=]+)/);
  t.diagnostic(text?'Windows recognized synthetic speech: '+Buffer.from(text[1],'base64').toString('utf8'):'Windows accepted test audio, no words confirmed.');
});
