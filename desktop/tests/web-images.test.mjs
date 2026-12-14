import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicIPv4,publicImageURL,collectWebImages,webAssetValid} from '../src/web-images.mjs';
import {inspectReferenceRaster} from '../src/reference-images.mjs';

const row={type:'image_result',image_url:'https://cdn.example.org/a.png',source_website_url:'https://art.example.org/page'};
const bytes=readFileSync(new URL('../src/scene-art/PitkinRuinsManchesterCT.png',import.meta.url));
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
