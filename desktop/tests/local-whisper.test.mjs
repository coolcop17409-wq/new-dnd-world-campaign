import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  LocalWhisper, RELEASE, installModelBytes, verifyRuntime, verifyBundledEnglish, whisperArguments
} from '../src/local-whisper.mjs';
import { validateWav } from '../src/dictation.mjs';

function folder(t){
  const dir=mkdtempSync(join(tmpdir(),'sdnd whisper '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function audio(pcm=Buffer.alloc(32000,5)){
  const b=Buffer.alloc(44+pcm.length);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);
  pcm.copy(b,44);
  return b;
}

test('Whisper accepts bounded canonical PCM only and rejects silence',()=>{
  const wav=audio();
  assert.deepEqual(validateWav(new Uint8Array(wav)),wav);
  assert.equal(validateWav(audio(Buffer.alloc(120*32000,5))).length,120*32000+44);
  for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
    const bad=Buffer.from(wav);bad[offset]^=1;
    assert.throws(()=>validateWav(bad),/unsupported/);
  }
  for(const bad of [null,[],Buffer.alloc(44),audio(Buffer.alloc(120*32000+2)),audio(Buffer.alloc(199))]){
    assert.throws(()=>validateWav(bad),/Record a phrase/);
  }
  assert.throws(()=>validateWav(audio(Buffer.alloc(32000))),/No clear speech/);
});

test('Whisper uses one stdin input, stdout transcript, bounded hints and CPU recognition',()=>{
  const args=whisperArguments('path with spaces','turbo',{language:'auto',prompt:'Orsaven;\n"A" & '.repeat(500)});
  assert.deepEqual(args.slice(-4),['--output-txt','--output-file','-','-']);
  assert.equal(args[args.indexOf('--language')+1],'auto');
  assert.equal(args[args.indexOf('--model')+1],'path with spaces');
  assert.ok(args.includes('--no-gpu'));
  const hints=args[args.indexOf('--prompt')+1];
  assert.ok(hints.length<=400);
  assert.doesNotMatch(hints,/[;&"\n]/);
  assert.throws(()=>whisperArguments('x','turbo',{language:'--output-file'}),/language/);
  const english=whisperArguments('x','small.en',{language:'auto'});
  assert.equal(english[english.indexOf('--language')+1],'en');
});

const sample=Buffer.from('some bytes for a test model');
const spec={file:'ggml-test.bin',bytes:sample.length,sha256:createHash('sha256').update(sample).digest('hex')};
test('Whisper only installs exact model bytes, reports progress and atomically replaces a damaged file',async t=>{
  const dir=folder(t);
  writeFileSync(join(dir,spec.file),'broken');
  const progress=[];
  await installModelBytes(dir,spec,new Response(sample),{onProgress:(...p)=>progress.push(p)});
  assert.deepEqual(progress.at(-1),[sample.length,sample.length]);
  assert.deepEqual(readdirSync(dir),[spec.file]);
  assert.deepEqual(readFileSync(join(dir,spec.file)),sample);
});
test('Whisper rejects bad length, corrupt content, cancellation and unsafe names without leaving partial files',async t=>{
  const dir=folder(t);
  writeFileSync(join(dir,spec.file),'old');
  await assert.rejects(installModelBytes(dir,spec,new Response('missing',{status:404})),/unavailable/);
  await assert.rejects(installModelBytes(dir,spec,new Response(sample,{headers:{'content-length':'500'}})),/size/);
  await assert.rejects(installModelBytes(dir,spec,new Response(Buffer.alloc(sample.length+1))),/size/);
  await assert.rejects(installModelBytes(dir,spec,new Response(Buffer.alloc(sample.length))),/integrity/);
  await assert.rejects(installModelBytes(dir,spec,new Response(sample.subarray(1))),/integrity/);
  await assert.rejects(installModelBytes(dir,{...spec,file:'../test.bin'},new Response(sample)),/filename/);
  const stop=new AbortController();
  await assert.rejects(installModelBytes(dir,spec,new Response(sample),{signal:stop.signal,onProgress:()=>stop.abort()}),{name:'AbortError'});
  assert.deepEqual(readdirSync(dir),[spec.file]);
  assert.equal(readFileSync(join(dir,spec.file),'utf8'),'old');
});

test('first-chunk cancellation and oversized responses cannot race temporary file creation',async t=>{
  const dir=folder(t);
  const attempts=Array.from({length:32},async(_,index)=>{
    const abort=new AbortController();
    if(index%2===0){
      await assert.rejects(installModelBytes(dir,spec,new Response(sample),{
        signal:abort.signal,onProgress:()=>abort.abort()
      }),{name:'AbortError'});
    }else{
      await assert.rejects(installModelBytes(dir,spec,new Response(Buffer.alloc(sample.length+1))),/size/);
    }
  });
  await Promise.all(attempts);
  assert.deepEqual(readdirSync(dir),[]);
  const body=new ReadableStream({start(control){
    for(const byte of sample)control.enqueue(Uint8Array.of(byte));
    control.close();
  }});
  await installModelBytes(dir,spec,new Response(body));
  assert.deepEqual(readdirSync(dir),[spec.file]);
  assert.deepEqual(readFileSync(join(dir,spec.file)),sample);
});

test('Whisper fails closed without an authenticated runtime and never accepts arbitrary model paths',async t=>{
  const dir=folder(t);
  const local=new LocalWhisper({runtimeDir:dir,userData:dir});
  assert.equal(local.status().available,false);
  assert.deepEqual(local.status().models.map(m=>[m.id,m.installed]),[['small.en',false],['turbo',false]]);
  await assert.rejects(local.install('../x'),/available speech model/);
  await assert.rejects(local.install('turbo'),/Windows x64/);
  await assert.rejects(local.transcribe('small.en',audio()),/missing or damaged/);
  assert.deepEqual(readdirSync(dir),[]);
  for(const name of [...Object.keys(RELEASE.files),'THIRD-PARTY-NOTICES.txt','runtime-manifest.json'])writeFileSync(join(dir,name),'altered');
  assert.equal(verifyRuntime(dir),false);
});

test('bundled integrity verification rejects missing or truncated model files',async t=>{
  const dir=folder(t);
  assert.equal(await verifyBundledEnglish(dir),false);
  writeFileSync(join(dir,'ggml-small.en-q5_1.bin'),'incomplete');
  assert.equal(await verifyBundledEnglish(dir),false);
});

if(process.platform==='win32'&&process.arch==='x64'){
  const runtimeDir=fileURLToPath(new URL('../node_modules/.cache/sdnd-whisper',import.meta.url));
  test('Windows x64 starts the pinned CLI with the bundled CPU libraries',async t=>{
    assert.equal(verifyRuntime(runtimeDir),true);
    assert.deepEqual(JSON.parse(readFileSync(join(runtimeDir,'runtime-manifest.json'),'utf8')),RELEASE);
    const system=process.env.SystemRoot;
    const p=spawnSync(join(runtimeDir,'whisper-cli.exe'),['--help'],{
      cwd:runtimeDir,windowsHide:true,timeout:20000,encoding:'utf8',
      env:{SystemRoot:system,WINDIR:system,PATH:join(system,'System32')}
    });
    assert.equal(p.status,0,p.error?.message);
    assert.match(p.stdout+p.stderr,/--output-txt/);
    const local=new LocalWhisper({runtimeDir,userData:folder(t)});
    assert.equal(local.status().available,true);
    await assert.rejects(local.transcribe('small.en',audio()),/Download or repair/);
  });

  if(process.env.SDND_TEST_WHISPER_MODEL||process.env.GITHUB_ACTIONS==='true'){
    test('Windows Whisper transcribes actual offline speech from a local English system voice',async t=>{
      const dir=folder(t);
      const bundledDir=process.env.SDND_TEST_WHISPER_MODEL?undefined:
        fileURLToPath(new URL('../node_modules/.cache/sdnd-voice/speech-models',import.meta.url));
      const local=new LocalWhisper({runtimeDir,userData:dir,bundledDir});
      if(process.env.SDND_TEST_WHISPER_MODEL){
        mkdirSync(join(dir,'speech-models'));
        copyFileSync(process.env.SDND_TEST_WHISPER_MODEL,join(dir,'speech-models','ggml-small.en-q5_1.bin'));
      }else{
        assert.equal(await verifyBundledEnglish(bundledDir),true);
        const model=local.status().models.find(row=>row.id==='small.en');
        assert.ok(model.installed&&model.bundled);
      }
      const speech=spawnSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
        ['-NoProfile','-NonInteractive','-Command',`
          $ErrorActionPreference = 'Stop'
          Add-Type -AssemblyName System.Speech
          $speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
          $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
          $pcm = [System.IO.MemoryStream]::new()
          $speaker.SetOutputToAudioStream($pcm, $format)
          $speaker.Speak('I will speak to the woman at the market.')
          $speaker.SetOutputToNull()
          [Console]::Write([Convert]::ToBase64String($pcm.ToArray()))
          $speaker.Dispose()
        `],{windowsHide:true,timeout:30000,encoding:'ascii'});
      assert.equal(speech.status,0,speech.stderr);
      const transcript=await local.transcribe('small.en',audio(Buffer.from(speech.stdout,'base64')));
      assert.match(transcript,/speak.*woman.*market/i);
      t.diagnostic('Windows Whisper synthetic speech transcript: '+transcript);
      assert.deepEqual(readdirSync(dir),bundledDir?[]:['speech-models']);
    });
  }
}
