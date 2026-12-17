import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  choices, saveDevice, selectedDevice, microphoneWav, startCapture, playRecording, testOutput, revealDevices
} from '../src/renderer/audio-devices.ts';

const input = {id:'headset-in',label:'Headset microphone'};
const output = {id:'monitor-out',label:'Monitor speakers'};
function install(t, name, value) {
  const prior=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
  t.after(()=>prior ? Object.defineProperty(globalThis,name,prior) : delete globalThis[name]);
}

function setup(t) {
  const storage=new Map();
  install(t,'localStorage',{
    setItem:(key,data)=>storage.set(key,data),
    getItem:key=>storage.get(key),
    removeItem:key=>storage.delete(key)
  });
  const track=Object.assign(new EventTarget(),{
    readyState:'live',stop(){this.readyState='ended';},getSettings(){return {deviceId:input.id};}
  });
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const media={
    async getUserMedia(request){this.constraints=request;return stream;},
    async enumerateDevices(){return [{deviceId:input.id,kind:'audioinput',label:input.label}];}
  };
  install(t,'navigator',{mediaDevices:media});
  const calls=[];
  class Context extends EventTarget {
    constructor(opts={}){super();this.sampleRate=opts.sampleRate||48000;this.state='running';}
    audioWorklet={addModule:async url=>{calls.push(url);}};
    createMediaStreamSource(){return {connect:()=>{},disconnect:()=>{}};}
    async setSinkId(id){calls.push(id);this.sinkId=id;}
    async resume(){}
    async close(){this.state='closed';calls.push('closed');}
    async decodeAudioData(bytes){calls.push('decoded '+bytes.byteLength);return {duration:1};}
    createBufferSource(){return {connect(){},disconnect(){},start(){calls.push('play');this.onended();},stop(){}};}
    createBuffer(_,length,rate){return {duration:length/rate,getChannelData:()=>new Float32Array(length)};}
  }
  install(t,'AudioContext',Context);
  const port={onmessage:null,close(){calls.push('detached');}};
  install(t,'AudioWorkletNode',class {
    constructor(context,name){assert.equal(name,'draft-microphone');assert.equal(context.sampleRate,16000);}
    port=port;
    connect(){}
    disconnect(){}
  });
  return {media,track,stream,port,calls,storage,Context};
}

test('audio device choices persist separately and an unavailable explicit mic never opens the default',async t=>{
  const f=setup(t);
  const rows=[...(await f.media.enumerateDevices()),{kind:'audiooutput',deviceId:output.id,label:output.label},
    {kind:'videoinput',deviceId:'webcam',label:'Camera'},{kind:'audioinput',deviceId:'default'}];
  assert.deepEqual(choices(rows,'audioinput'),[input]);
  assert.deepEqual(choices(rows,'audiooutput'),[output]);
  saveDevice('audioinput',input); saveDevice('audiooutput',output);
  assert.deepEqual(selectedDevice('audioinput'),input); assert.deepEqual(selectedDevice('audiooutput'),output);
  f.track.getSettings=()=>({deviceId:'other'});
  await assert.rejects(startCapture({}),/selected microphone/);
  assert.deepEqual(f.media.constraints.audio.deviceId,{exact:input.id});
  assert.equal(f.media.constraints.video,false);
  assert.equal(f.track.readyState,'ended');
  saveDevice('audioinput',{id:'',label:'System default'});
  assert.equal(selectedDevice('audioinput').id,'');assert.deepEqual(selectedDevice('audiooutput'),output);
});

test('microphone worklet keeps the original PCM, emits no monitor sound and produces bounded 16 kHz mono WAV',()=>{
  let processor,frames;
  const js=readFileSync(new URL('../src/renderer/audio-capture.js',import.meta.url),'utf-8');
  vm.runInNewContext(js,{
    AudioWorkletProcessor:class{port={postMessage(data){frames=data;}};},
    registerProcessor(name,implementation){assert.equal(name,'draft-microphone');processor=new implementation();}
  });
  const pcm=new Float32Array(3200).fill(0.25),monitor=new Float32Array(3200);
  pcm[0]=1.4;pcm[1]=-1.1;
  assert.ok(processor.process([[pcm]],[[monitor]]));
  assert.deepEqual(frames,pcm);
  assert.ok(monitor.every(v=>v===0));
  const wav=microphoneWav(frames),view=new DataView(wav.buffer);
  assert.equal(wav.length,6444);
  assert.equal(Buffer.from(wav.subarray(0,4)).toString(),'RIFF');
  assert.equal(Buffer.from(wav.subarray(8,16)).toString(),'WAVEfmt ');
  assert.equal(view.getUint16(20,true),1);
  assert.equal(view.getUint16(22,true),1);
  assert.equal(view.getUint32(24,true),16000);
  assert.equal(view.getUint16(34,true),16);
  assert.equal(view.getInt16(44,true),32767);
  assert.equal(view.getInt16(46,true),-32768);
  assert.throws(()=>microphoneWav(new Float32Array(16000)),/No sound/);
  assert.throws(()=>microphoneWav(new Float32Array(120*16000+1)),/two minutes/);
});

test('explicit input, level meter and a hard capture limit release the microphone and the audio graph',async t=>{
  const f=setup(t);saveDevice('audioinput',input);
  let outputBytes,lastLevel;
  const session=await startCapture({limitSeconds:1,onLimit:()=>{outputBytes=session.stop();},
    onLevel:value=>{lastLevel=value;},onError:assert.fail});
  for(let i=0;i<125;i++) f.port.onmessage({data:new Float32Array(128).fill(0.05)});
  assert.equal(outputBytes.length,32044);
  assert.ok(lastLevel>0 && lastLevel<=1);
  assert.equal(f.port.onmessage,null); assert.equal(f.track.readyState,'ended');
  assert.deepEqual(f.calls,['/audio-capture.js','detached','closed']);
  assert.throws(()=>session.stop(),/stopped/);
});

test('late permission, cancellation and hot unplug cannot leave an open recording',async t=>{
  const f=setup(t);let accept;
  f.media.getUserMedia=()=>new Promise(resolve=>{accept=resolve;});
  const c=new AbortController(),pending=revealDevices(c.signal);
  c.abort();
  await assert.rejects(pending,{name:'AbortError'});
  accept(f.stream);await Promise.resolve();assert.equal(f.track.readyState,'ended');
  f.track.readyState='live';f.media.getUserMedia=async()=>f.stream;
  let reason='';
  const recorder=await startCapture({onLimit:assert.fail,onError:v=>{reason=v;}});
  f.track.dispatchEvent(new Event('ended'));
  assert.match(reason,/microphone is unavailable/);
  assert.equal(f.port.onmessage,null);
  assert.throws(()=>recorder.stop(),/stopped/);
  assert.equal(f.track.readyState,'ended');
});

test('the tone and recording use the selected output, with no default playback when it cannot be opened',async t=>{
  const f=setup(t);saveDevice('audiooutput',output);
  await testOutput();
  const wav=microphoneWav(new Float32Array(3200).fill(0.6));
  await playRecording(wav);
  assert.deepEqual(f.calls,[output.id,'play','closed',output.id,'decoded 6444','play','closed']);
  f.Context.prototype.setSinkId=async()=>{throw new Error('missing speaker');};
  await assert.rejects(playRecording(wav),/selected speakers are unavailable/);
  assert.deepEqual(f.calls.slice(7),['closed']);
});

test('incremental WAV capture preserves PCM across partial blocks and the exact recording cap',async t=>{
  const f=setup(t);
  let captured;
  const limitSeconds=2.125, count=16000*limitSeconds;
  const session=await startCapture({limitSeconds,onLimit:()=>{captured=session.stop();},onError:assert.fail});
  const frames=Float32Array.from({length:count+100},(_,i)=>1.3*Math.sin(i*0.019));
  for(let first=0;first<count;first+=127)f.port.onmessage({data:frames.subarray(first,first+127)});
  assert.equal(captured.length,44+count*2);
  assert.equal(captured.buffer.resizable,false);
  const read=new DataView(captured.buffer);
  assert.equal(read.getUint32(4,true),captured.length-8);
  assert.equal(read.getUint32(40,true),count*2);
  for(let i=0;i<count;i++){
    const sample=Math.max(-1,Math.min(1,frames[i]));
    assert.equal(read.getInt16(44+i*2,true),Math.round(sample*(sample<0?32768:32767))||0);
  }
  session.cancel();
  assert.deepEqual(captured,microphoneWav(frames.subarray(0,count)));
});

test('short clips drop unused buffer capacity and stop releases silent recordings',async t=>{
  const f=setup(t);
  const session=await startCapture({onLimit:assert.fail,onError:assert.fail});
  f.port.onmessage({data:new Float32Array(3001).fill(0.2)});
  const clip=session.stop();
  assert.equal(clip.buffer.byteLength,44+3001*2);
  assert.equal(clip.buffer.maxByteLength,clip.buffer.byteLength);
  f.track.readyState='live';
  const silent=await startCapture({onLimit:assert.fail,onError:assert.fail});
  f.port.onmessage({data:new Float32Array(3001)});
  assert.throws(()=>silent.stop(),/No sound/);
  assert.equal(f.track.readyState,'ended');
});
