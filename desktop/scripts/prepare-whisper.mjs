// Build-only acquisition. The installed application never downloads an executable.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELEASE, verifyRuntime, LocalWhisper, verifyBundledEnglish } from '../src/local-whisper.mjs';

const dest=resolve(dirname(fileURLToPath(import.meta.url)), '../node_modules/.cache/sdnd-whisper');
const notice=`OpenAI Whisper and whisper.cpp
https://github.com/openai/whisper
https://github.com/ggml-org/whisper.cpp/releases/tag/b5907
Bundled Whisper Small English (ggml-small.en-q5_1.bin)\nhttps://huggingface.co/ggerganov/whisper.cpp/tree/5359861c739e955e79d9a303bcbc70fb988958b1
Includes ggml CPU plugins. Miniaudio used under its public domain option.

MIT license text for whisper.cpp and OpenAI Whisper

Copyright (c) 2023-2026 The ggml authors
Copyright (c) 2022 OpenAI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

async function getArchive(){
  const res=await fetch(RELEASE.url,{signal:AbortSignal.timeout(90000)});
  if(!res.ok || !res.url.startsWith('https://'))throw Error('Whisper build archive unavailable.');
  const chunks=[];
  let size=0;
  for await(const part of res.body){
    size+=part.length;
    if(size>RELEASE.bytes)throw Error('Unexpected Whisper archive size.');
    chunks.push(part);
  }
  const data=Buffer.concat(chunks);
  if(size!==RELEASE.bytes||createHash('sha256').update(data).digest('hex')!==RELEASE.sha256)
    throw Error('Whisper archive integrity check failed.');
  return data;
}

async function prepare(){
  if(verifyRuntime(dest) &&
    readFileSync(join(dest,'THIRD-PARTY-NOTICES.txt'),'utf8')===notice)return;
  mkdirSync(dirname(dest),{recursive:true});
  const temp=mkdtempSync(join(dirname(dest),'sdnd-whisper-build-'));
  try{
    const archive=join(temp,'cpu.zip');
    let body;
    for(let n=1;n<=3;n++){
      try{body=await getArchive();break;}
      catch(error){if(n===3)throw error;await new Promise(done=>setTimeout(done,2000*n));}
    }
    writeFileSync(archive,body,{flag:'wx'});
    const names=Object.keys(RELEASE.files);
    execFileSync(join(process.env.SystemRoot,'System32','tar.exe'),['-xf',archive,'-C',temp,...names.map(name=>'Release/'+name)],
      {windowsHide:true,shell:false,timeout:45000});
    const ready=join(temp,'runtime');
    mkdirSync(ready);
    for(const name of names)copyFileSync(join(temp,'Release',name),join(ready,name));
    writeFileSync(join(ready,'runtime-manifest.json'),JSON.stringify(RELEASE,null,2)+'\n');
    writeFileSync(join(ready,'THIRD-PARTY-NOTICES.txt'),notice);
    if(!verifyRuntime(ready))throw Error('Unexpected Whisper executable or CPU library.');
    rmSync(dest,{recursive:true,force:true});
    renameSync(ready,dest);
    console.log('Whisper CPU runtime verified and prepared.');
  }finally{rmSync(temp,{recursive:true,force:true});}
}

if(process.platform==='win32'&&process.arch==='x64'){
  await prepare();
  const userData=join(dirname(dest),'sdnd-voice');
  const local=new LocalWhisper({userData,runtimeDir:dest});
  for(let i=0;i<3;i++){
    try{await local.install('small.en',{signal:AbortSignal.timeout(180000)});break;}
    catch(e){if(i===2)throw e;await new Promise(done=>setTimeout(done,2000*(i+1)));}
  }
  if(!await verifyBundledEnglish(join(userData,'speech-models')))throw Error('Missing the verified English speech model.');
  console.log('Windows offline English model verified for packaging.');
}
