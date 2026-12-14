// Reproducible I/O fixture. The 15 ms pause is synthetic and explicitly
// excludes internet conditions and account-mediated image assessment.
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';

const folder=mkdtempSync(join(tmpdir(),'sdnd-review-bench-'));
const jpg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAcFBQYFBAcGBgYIBwcICxILCwoKCxYPEA0SGhYbGhkWGRgcICgiHB4mHhgZIzAkJiorLS4tGyIyNTEsNSgsLSz/wAALCABAAGABAREA/8QAFgABAQEAAAAAAAAAAAAAAAAAAAYI/8QAFhAAAwAAAAAAAAAAAAAAAAAAABRh/9oACAEBAAA/ANAv0P0P0P0P0P0P0P0P0P0P0P0mn6H6H6H6H6H6H6H6H6H6H6H6TT9D9D9D9D9D9D9D9D9D9D9D9Jp+h+h+h+h+h+h+h+h+h+h+h+k0/Q/Q/Q/Q/Q/Q/Q/Q/Q/Q/Q/SafofofofofofofofofofofofpNP0P0P0P0P0P0P0P0P0P0P0P0mn6H6H6H6H6H6H6H6H6H6H6H6f/9k=','base64');
const page={pageid:111,index:1,ns:6,title:'File:Example.jpg',imageinfo:[{url:'https://upload.wikimedia.org/wikipedia/commons/d/d2/Example.jpg',
 descriptionurl:'https://commons.wikimedia.org/wiki/File:Example.jpg',sha1:createHash('sha1').update(jpg).digest('hex'),
 mime:'image/jpeg',size:jpg.length,width:96,height:64,timestamp:'2026-01-01T00:00:00Z',user:'Synthetic',extmetadata:{LicenseShortName:{value:'CC0'}}}]};
const median=samples=>Number(samples.sort((a,b)=>a-b)[Math.floor(samples.length/2)].toFixed(3));

async function benchmark(module,label){
 const {ReferenceImages,REFERENCE_SOURCES}=await import(module);
 const samples={coldSearch:[],coldLoad:[],cachedSearch:[],cachedLoad:[]};
 const requests={search:0,download:0};
 async function capture(key,operation){
  const start=performance.now(),result=await operation();
  samples[key].push(performance.now()-start);return result;
 }
 for(let index=0;index<13;index++){
  const service=new ReferenceImages({cacheDir:join(folder,label+index),fetchImpl:async url=>{
    await pause(15);
    if(url.includes('upload.wikimedia.org/')){
      requests.download++;return new Response(jpg,{headers:{'content-type':'image/jpeg'}});
    }
    requests.search++;
    return Response.json(url.includes('commons.wikimedia.org/')?{query:{pages:[structuredClone(page)]}}:{data:[]});
  }});
  for(const phase of ['cold','cached']){
   const {results}=await capture(phase+'Search',()=>service.search('castle',{kind:'scene',providers:REFERENCE_SOURCES}));
   assert.equal(results.length,1);
   const loaded=await capture(phase+'Load',()=>service.load(results[0].id));
   assert.deepEqual(loaded.data,jpg);
  }
 }
 return {label,requests,medianMs:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,median(v)]))};
}
try{
 if(process.argv[2])console.log(await benchmark(pathToFileURL(resolve(process.argv[2],'src/reference-images.mjs')).href,'baseline'));
 console.log(await benchmark(new URL('../src/reference-images.mjs',import.meta.url).href,'current'));
}finally{rmSync(folder,{recursive:true,force:true});}
