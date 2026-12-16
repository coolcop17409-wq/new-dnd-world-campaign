import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicIPv4,publicImageURL,collectWebImages,webAssetValid} from '../src/web-images.mjs';
import {inspectReferenceRaster} from '../src/reference-images.mjs';
import {galleryLeads,loadGallery} from '../src/gallery-references.mjs';

const row={type:'image_result',image_url:'https://cdn.example.org/a.png',source_website_url:'https://art.example.org/page'};
const bytes=readFileSync(new URL('../src/scene-art/PitkinRuinsManchesterCT.png',import.meta.url));
test('only the public DeviantArt preview can use an ephemeral display query and it never enters saved metadata',async()=>{
 const page='https://www.deviantart.com/test-artist/art/Autumn-123';
 const preview='https://images-wixmp-abc123.wixmp.com/f/a/b.png/v1/fill/w_500,h_400/autumn-pre.jpg';
 const query='?token=one.two.three';
 assert.equal(publicImageURL(preview+query),null);
 const check=async(source,link)=>{
   let calls=0;
   const items=await collectWebImages([{type:'web_source',source_website_url:source}],'river','scene',new AbortController().signal,inspectReferenceRaster,async(url,signal,head,part)=>{
     calls++;
     if(head)return {data:Buffer.from('<meta property="og:image" content="'+link+'">'),mediaType:'text/html'};
     assert.equal(url,preview);assert.equal(part,query);
     return {data:bytes,mediaType:'image/png'};
   });
   return {calls,items};
 };
 const {items}=await check(page,preview+query);
 assert.ok(webAssetValid(items[0].asset));assert.equal(items[0].asset.sourcePath,page);
 assert.ok(!JSON.stringify(items[0].asset).includes(query));
 for(const [source,target] of [[page+'.evil',preview],[row.source_website_url,preview],[page,preview.replace('.com/','.com.example.org/')],[page,preview.replace('-pre.jpg','.jpg')]]){
   assert.equal((await check(source,target+query)).calls,1);
 }
});
test('gallery suggestions honor site, scene and checksum, never portrait substitutions',async()=>{
 for(const [phrase,source] of [['longship in a fjord','pinterest'],['mountain fortress','artstation'],['country river bend','deviantart']]){
   const leads=galleryLeads(phrase,'scene');
   assert.equal(leads.length,1);
   assert.equal(leads[0].source,source);
   assert.deepEqual(galleryLeads(phrase,'person'),[]);
   assert.deepEqual(galleryLeads(phrase+' '+(source==='pinterest'?'artstation':'pinterest'),'reference'),[]);
   const changed={webCandidates:async()=>[{asset:{sourceUrl:leads[0].url,sha256:'0'.repeat(64)}}]};
   assert.deepEqual(await loadGallery(changed,leads,phrase,'scene',new AbortController().signal),[]);
 }
});
test('web references accept only public HTTPS and reject reserved addresses, tokens and lookalikes',()=>{
 for(const ip of ['127.0.0.1','10.1.1.1','::1','::ffff:127.0.0.1','169.254.169.254','100.64.0.1','192.168.3.1','0.0.0.0','198.51.100.2','255.255.255.255'])assert.equal(publicIPv4(ip),false);
 assert.ok(publicIPv4('8.8.8.8'));
 for(const url of ['https://[::1]/','https://0x7f000001/','file:///a','https://private.local/','https://art.example.org:8888/','https://a@art.example.org/','https://cdn.example.org/?X-Amz-Signature=a','http://cdn.example.org/a'])assert.equal(publicImageURL(url),null);
 assert.equal(publicImageURL(row.image_url),row.image_url);
});

test('web image adapter ignores prose, non-raster replies, flagged captions and duplicate bytes',async()=>{
 let calls=0;
 const images=await collectWebImages([{...row,type:'message'},{...row,caption:'AI generated'},{...row,image_url:'https://localhost/a'},row,{...row,image_url:row.image_url+'2'},{...row,image_url:row.image_url+'3'}],'glass ruins','scene',new AbortController().signal,inspectReferenceRaster,async url=>{
  calls++;return {data:url.endsWith('2')?Buffer.from('<script>bad</script>'):bytes,mediaType:'image/png'};
 });
 assert.equal(calls,3);assert.equal(images.length,1);
 const asset=images[0].asset;
 assert.ok(webAssetValid(asset));assert.equal(webAssetValid({...asset,sourceUrl:'https://different.example.org/'}),false);
 assert.equal(webAssetValid({...asset,license:'Public domain'}),false);
});

test('a structured web source accepts a direct raster or bounded portfolio head and keeps source and raster distinct',async()=>{
 const source={type:'web_source',source_website_url:'https://art.example.org/gallery/work'};
 const page='<head><base href="https://other.example.org/"><meta content="../study.png?x=1&amp;y=2" property="og:image"></head>';
 const requests=[];
 const [result]=await collectWebImages([source],'handwritten ledger','object',new AbortController().signal,inspectReferenceRaster,async(url,signal,head)=>{
  requests.push([url,head]);return head?{data:Buffer.from(page),mediaType:'text/html'}:{data:bytes,mediaType:'image/png'};
 });
 assert.deepEqual(requests,[[source.source_website_url,true],['https://art.example.org/study.png?x=1&y=2',false]]);
 assert.equal(result.asset.sourceUrl,source.source_website_url);assert.equal(result.asset.sourcePath,requests[1][0]);
 assert.ok(webAssetValid(result.asset));
 const [direct]=await collectWebImages([source],'handwritten ledger','object',new AbortController().signal,inspectReferenceRaster,async()=>({data:bytes,mediaType:'image/png'}));
 assert.equal(direct.asset.sourcePath,source.source_website_url);
});

test('no arbitrary body links, unsafe metadata, nested HTML, or pages above the header limit are followed',async()=>{
 const source={type:'web_source',source_website_url:'https://art.example.org/illustration'};
 for(const head of [
  '<head><link href="https://wrong.example.org/img.png"></head><body><meta content="https://wrong.example.org/b.png" property="og:image">',
  '<script><meta property="og:image" content="https://cdn.example.org/script.png"></script>',
  '<!-- <meta property="og:image" content="https://cdn.example.org/hidden.png"> -->',
  '<meta property="og:image" content="https://127.0.0.1/a.png">',
  '<meta name="twitter:image" content="https://cdn.example.org/a.png?access_token=abc">',
  '<meta property="og:image" content="http://cdn.example.org/unsafe.png">',
  ' '.repeat(128*1024)+'<meta name="twitter:image" content="https://cdn.example.org/too-late.png">'
 ]){
  let calls=0;
  const result=await collectWebImages([source],'quay','scene',new AbortController().signal,inspectReferenceRaster,async()=>{calls++;return {data:Buffer.from(head),mediaType:'text/html'};});
  assert.equal(calls,1);assert.equal(result.length,0);
 }
 let calls=0;
 const result=await collectWebImages([source],'quay','scene',new AbortController().signal,inspectReferenceRaster,async()=>{
  calls++;return {data:Buffer.from('<meta name="twitter:image" content="https://cdn.example.org/nested">'),mediaType:'text/html'};
 });
 assert.equal(calls,2);assert.equal(result.length,0);
});

test('remaining structured images replace unreachable first choices and a safe thumbnail can stand in for a signed URL',async()=>{
 const candidates=Array.from({length:5},(_,n)=>({...row,image_url:row.image_url+n}));
 candidates[3]={...row,image_url:row.image_url+'?signature=sensitive',thumbnail_url:row.image_url+'-thumb'};
 const requests=[];
 const images=await collectWebImages(candidates,'quay','scene',new AbortController().signal,inspectReferenceRaster,async url=>{
   requests.push(url);if(!url.endsWith('-thumb'))throw Error('Unavailable');
   return {data:bytes,mediaType:'image/png'};
 });
 assert.equal(requests.length,5);assert.doesNotMatch(JSON.stringify(requests),/signature/);
 assert.equal(images.length,1);assert.equal(images[0].asset.sourcePath,candidates[3].thumbnail_url);
});

test('interrupted host lookup cannot retain the turn while another verified candidate is ready',async()=>{
 const controller=new AbortController();
 const result=await collectWebImages([row,{...row,image_url:row.image_url+'2'}],'quay','scene',controller.signal,inspectReferenceRaster,async url=>{
  if(url.endsWith('2'))return new Promise(()=>{setImmediate(()=>controller.abort());});
  return {data:bytes,mediaType:'image/png'};
 });
 assert.equal(result.length,1);
});

// A controlled public asset tests the real TLS/DNS path on clean runners.
// Local and offline tests never require a public connection or credentials.
if(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='coolcop17409-wq/new-dnd-world-campaign'){
 test('live pinned HTTPS image transport verifies exact public bytes on the build runner',async t=>{
  const repo='coolcop17409-wq/new-dnd-world-campaign',rev='d759cc7fb8f0058f2c8f7cc3797862e01d48ad96';
  const path='desktop/src/scene-art/PitkinRuinsManchesterCT.png';
  const request={type:'image_result',image_url:'https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+path,source_website_url:'https://github.com/'+repo+'/blob/'+rev+'/'+path};
  const rows=await collectWebImages([request],'glassworks','scene',AbortSignal.timeout(10000),inspectReferenceRaster);
  if(!rows.length){t.skip('Public image host unavailable. Transport is unverified.');return;}
  assert.equal(rows.length,1);
  assert.ok(webAssetValid(rows[0].asset));
  assert.equal(rows[0].asset.sha256,'a94e2f21cf520ce30eae216e08d660201a208f498deac83a5fe0e92515a056d0');
 });
}
