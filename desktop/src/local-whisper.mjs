// Main process only. No network code is involved in recognition. The only
// downloadable object is a user-selected, immutable model with a pinned digest.
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { createReadStream, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { validateWav } from './dictation.mjs';

export const RELEASE=Object.freeze({
  url:'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip',
  bytes:9168428,sha256:'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
  files:Object.freeze({
    'ggml-base.dll':'8d39c07aa87336605b9f635a620dca54717a05ee469a0a8360a98548c13f79f0',
    'ggml-cpu-alderlake.dll':'ad8f82b0844638d32ae3430164253c2959c6ced3df91dfe537bf4a4659a78192',
    'ggml-cpu-cannonlake.dll':'ee77279108cabd969f343d59e1b276cd4865e253fd9a95ff2964a3ffc8deb1e1',
    'ggml-cpu-cascadelake.dll':'5fc36128c3fd4bdd9695a15a6fb107f0ddae8dfdfff5ebeb2c164cb86fab6c44',
    'ggml-cpu-haswell.dll':'4f73242546d21ac9d969d7f0b65b59425b6735f200a282217e4bcdb1241b7412',
    'ggml-cpu-icelake.dll':'0c81fb0c1eb667d16704db6769746452204765948e0acccf5a4ac0c24d48de87',
    'ggml-cpu-sandybridge.dll':'7359322839c10611644a5f4905ae2bf94727f0d75199f7952c0156bbc07428a4',
    'ggml-cpu-skylakex.dll':'1677c24c9dfc47e78af1a23151c39d7275198bc6195c6d3c6b303ab845527d48',
    'ggml-cpu-sse42.dll':'12750ca1f363f89aac65897eec07e263f529fd4935d0ee12922663c7904b95e2',
    'ggml-cpu-x64.dll':'c693e520294a5c4c664676d32a5adbd4dd4afc737abd7f722299833d46807ad1',
    'ggml.dll':'854b3c776bf7b5dfe12dc64206a81fece241582d49adff87346b934e1f006361',
    'whisper-cli.exe':'5d6dfed3346283b7deda6059540903c9fcffb438bdb9691dbbef8703215e74ab',
    'whisper.dll':'9b97c86cc0980bf630c673916b2ab7a3f8f591bc8ed59361210d21d111b61e79',
  })
});

const origin='https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/';
const models=[
  {id:'small.en',label:'Whisper Small · English',file:'ggml-small.en-q5_1.bin',bytes:190098681,sha256:'bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30'},
  {id:'turbo',label:'Whisper Large v3 Turbo · Multilingual',file:'ggml-large-v3-turbo-q5_0.bin',bytes:574041195,sha256:'394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2'}
];
export async function verifyBundledEnglish(directory,signal){
  return valid(directory,select('small.en'),signal);
}
const select=id=>{
  const model=models.find(row=>row.id===id);
  if(!model)throw Error('Choose an available speech model.');
  return model;
};

export function verifyRuntime(directory){
  try{
    if(!lstatSync(directory).isDirectory())return false;
    const names=readdirSync(directory);
    const metadata=['THIRD-PARTY-NOTICES.txt','runtime-manifest.json'];
    // The CPU plugins load by name. Never allow an extra plugin alongside them.
    if(names.length!==Object.keys(RELEASE.files).length+metadata.length ||
       !metadata.every(name=>lstatSync(join(directory,name)).isFile()))return false;
    const manifest=join(directory,'runtime-manifest.json');
    if(lstatSync(manifest).size>8192 || readFileSync(manifest,'utf8')!==JSON.stringify(RELEASE,null,2)+'\n')return false;
    return Object.entries(RELEASE.files).every(([name,digest])=>{
      const path=join(directory,name);
      const stat=lstatSync(path);
      return stat.isFile() && stat.size<=2*1024*1024 &&
        createHash('sha256').update(readFileSync(path)).digest('hex')===digest;
    });
  }catch{return false;}
}

function exists(directory,model){
  try{
    const info=lstatSync(join(directory,model.file));
    return lstatSync(directory).isDirectory() && info.isFile() && info.size===model.bytes;
  }catch{return false;}
}
async function valid(directory,model,signal){
  if(!exists(directory,model))return false;
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(join(directory,model.file),{signal,highWaterMark:1024*1024}))hash.update(chunk);
  return hash.digest('hex')===model.sha256;
}

// Stream to a new private file. Activation happens only after length and
// digest validation. A cancelled or failed attempt leaves the old file alone.
export async function installModelBytes(directory,model,response,{signal,onProgress}={}){
  if(!/^ggml-[a-z0-9_.-]+\.bin$/.test(model.file))throw Error('Invalid speech model filename.');
  if(!response.ok||!response.body)throw Error('Model download unavailable.');
  const size=response.headers.get('content-length');
  if(size!==null&&Number(size)!==model.bytes)throw Error('Incorrect speech model size.');
  await mkdir(directory,{recursive:true,mode:0o700});
  if(!lstatSync(directory).isDirectory())throw Error('Invalid speech model folder.');
  const part=join(directory,randomUUID()+'.part');
  const hash=createHash('sha256');
  let bytes=0,last=0;
  // Opening a write stream inside pipeline can race rejection on the first
  // chunk. Own the file before reading and await closure before cleanup or rename.
  signal?.throwIfAborted();
  const file=await open(part,'wx',0o600);
  try{
    try{
      await pipeline(response.body,async stream=>{
        for await(const block of stream){
          signal?.throwIfAborted();
          bytes+=block.byteLength;
          if(bytes>model.bytes)throw Error('Speech model exceeds size limit.');
          hash.update(block);
          await file.writeFile(block);
          if(Date.now()-last>=150){onProgress?.(bytes,model.bytes);last=Date.now();}
        }
      },{signal});
    }finally{await file.close();}
    if(bytes!==model.bytes||hash.digest('hex')!==model.sha256)throw Error('Speech model failed integrity verification.');
    signal?.throwIfAborted();
    await rename(part,join(directory,model.file));
    onProgress?.(bytes,model.bytes);
  }finally{await rm(part,{force:true});}
}

export function whisperArguments(file,id,{language='en',prompt}={}){
  const lang=id==='small.en'?'en':language||'en';
  if(typeof lang!=='string'||!/^(auto|[a-z]{2,3})$/.test(lang))throw Error('Choose a supported dictation language.');
  const args=['--no-gpu','--no-prints','--no-timestamps','--suppress-nst','--model',file,
    '--threads',String(Math.min(6,Math.max(1,availableParallelism()-1))),'--language',lang];
  const hints=typeof prompt==='string'?prompt.slice(0,400).replace(/[^\p{L}\p{N} .,\u2019'-]/gu,' ').trim().replace(/^-+/,''):'';
  if(hints)args.push('--prompt',hints);
  // A single dash reads WAV data from stdin. No audio or text file is created.
  return [...args,'--output-txt','--output-file','-','-'];
}

function recognize(directory,args,wav,signal){
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const system=process.env.SystemRoot||'C:\\Windows';
    const child=spawn(join(directory,'whisper-cli.exe'),args,{
      shell:false,windowsHide:true,cwd:directory,stdio:['pipe','pipe','ignore'],
      env:{SystemRoot:system,WINDIR:system,PATH:join(system,'System32')}
    });
    const pieces=[];
    let length=0,settled=false;
    function end(error,result){
      if(settled)return;
      settled=true;
      signal.removeEventListener('abort',stop);
      if(child.exitCode===null&&!child.killed)child.kill();
      if(error)reject(error);else resolve(result);
    }
    const stop=()=>end(signal.reason);
    const failed=()=>end(Error('Unable to start local transcription. Check available RAM and install the Microsoft Visual C++ 2015–2022 x64 Redistributable.'));
    signal.addEventListener('abort',stop,{once:true});
    child.once('error',failed);
    child.stdin.once('error',failed);
    child.stdout.once('error',failed);
    child.stdout.on('data',chunk=>{
      length+=chunk.length;
      if(length>80000)return end(Error('Recording too long. Try a shorter phrase.'));
      pieces.push(chunk);
    });
    child.once('close',code=>{
      if(code!==0)return failed();
      const text=Buffer.concat(pieces).toString('utf8').replace(/\s+/g,' ').trim();
      if(!text||/^(?:(?:\[[^\]]+\]|\([^)]*\))\s*)+$/u.test(text))return end(Error('No speech detected. Try again closer to the microphone.'));
      if(text.length>20000)return end(Error('Transcript exceeds the chat limit. Try a shorter phrase.'));
      end(null,text);
    });
    child.stdin.end(wav);
  });
}

export class LocalWhisper {
  #folder;
  #bundled;
  #invalidBundle=false;
  #runtime;
  #available;
  #installing=false;
  #bad=new Set();
  constructor({userData,runtimeDir,bundledDir}){
    this.#folder=join(userData,'speech-models');
    this.#runtime=runtimeDir;
    this.#bundled=bundledDir;
    this.#available=process.platform==='win32' && process.arch==='x64' && verifyRuntime(runtimeDir);
  }
  #included(model){
    return model.id==='small.en' && !this.#invalidBundle && !!this.#bundled && exists(this.#bundled,model);
  }
  status(){
    return {available:this.#available,models:models.map(m=>({
      id:m.id,label:m.label,bytes:m.bytes,bundled:this.#included(m),
      installed:this.#available&&(this.#included(m)||(!this.#bad.has(m.id)&&exists(this.#folder,m)))
    }))};
  }
  async install(id,{signal,onProgress}={}){
    const model=select(id);
    if(!this.#available)throw Error('Whisper requires the verified Windows x64 build.');
    if(this.#installing)throw Error('Another speech model download is in progress.');
    const bounded=AbortSignal.any([AbortSignal.timeout(15*60*1000),...(signal?[signal]:[])]);
    this.#installing=true;
    try{
      if(!await valid(this.#folder,model,bounded)){
        this.#bad.add(id);
        const response=await fetch(origin+model.file,{credentials:'omit',referrerPolicy:'no-referrer',signal:bounded});
        if(!response.url.startsWith('https://'))throw Error('Insecure model source.');
        await installModelBytes(this.#folder,model,response,{signal:bounded,onProgress});
      }
      this.#bad.delete(id);
      return this.status();
    }catch{
      signal?.throwIfAborted();
      throw Error('Unable to download and verify the speech model. Check your connection to Hugging Face and free disk space, then retry.');
    }finally{this.#installing=false;}
  }
  async transcribe(id,wavBytes,{signal,prompt,language}={}){
    const model=select(id);
    const wav=validateWav(wavBytes);
    if(!this.#available||!verifyRuntime(this.#runtime))throw Error('Local speech files are missing or damaged. Reinstall the Windows x64 app.');
    const bounded=AbortSignal.any([AbortSignal.timeout(5*60*1000),...(signal?[signal]:[])]);
    try{
      let directory=this.#folder;
      if(this.#included(model)){
        if(await valid(this.#bundled,model,bounded))directory=this.#bundled;
        else this.#invalidBundle=true;
      }
      if(directory===this.#folder&&!await valid(directory,model,bounded)){
        this.#bad.add(id);
        throw Error('Download or repair the speech model in Audio settings.');
      }
      const args=whisperArguments(join(directory,model.file),id,{prompt,language});
      return await recognize(this.#runtime,args,wav,bounded);
    }catch(error){
      signal?.throwIfAborted();
      if(bounded.aborted)throw Error('Transcription timed out. Try a shorter recording.');
      if(error.code)throw Error('The local speech model could not be read. Check Audio settings.');
      throw error;
    }
  }
}
