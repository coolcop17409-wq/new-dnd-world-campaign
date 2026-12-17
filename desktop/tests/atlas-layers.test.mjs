import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicLayers} from '../src/atlas-layers.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../content/'+name,import.meta.url)));
const {index}=read('visual-repository.seed.json'),atlas=read('atlas.json');
const known=atlas.locations.filter(p=>atlas.knownAtStart.includes(p.id));
const layers=(id,people=known,source=index)=>publicLayers(source,index.catalogue.find(m=>m.id===id),people);
test('districts and pins use the source coordinate plane and restrict all labels to known locations',()=>{
 const map=layers('atlas:city:orsaven');
 assert.equal(map.districts.length,24);
 assert.equal(map.districts.filter(d=>d.points.length).length,23);
 assert.equal(map.markers.length,87);
 const shop=known.find(p=>p.name==='North Quay Glazier');
 const marker=map.markers.find(m=>m.id===shop.id);
 assert.equal(marker.x,164*1086/1056);assert.equal(marker.y,237*1448/1408);
 const empty=layers('atlas:city:orsaven',[]);
 assert.deepEqual(empty.markers,[]);assert(empty.districts.every(d=>!d.id));
 assert.doesNotMatch(JSON.stringify(empty),/Quay|description|history|Harrowfield|Glazier/);
 const foreign=layers('atlas:city:orsaven',[{...shop,mapId:'atlas-other'}]);
 assert.deepEqual(foreign.markers,[]);
});
test('all city planes load without raw markup, and a different map digest cannot reuse geometry',()=>{
 for(const asset of index.catalogue.filter(a=>a.kind==='city-map')){
  const map=publicLayers(index,asset,[]);
  assert(map.districts.length>0);assert.doesNotMatch(JSON.stringify(map),/<|javascript:|https?:/);
  assert.throws(()=>publicLayers(index,{...asset,sha256:'1'.repeat(64)},[]));
 }
});
test('world layer uses the matching GitHub layer hashes and the save’s own place identities only',()=>{
 const map=layers('atlas:world',[{name:'Orsaven',id:'here'}]);
 assert.deepEqual(map.markers,[{id:'here',x:1129,y:241}]);
 assert.equal(map.states.length,31);assert.equal(map.coastlines.length,3);
 assert([...map.states,...map.coastlines].every(p=>/^[MLlZ0-9 ,.-]+$/.test(p)));
 const manifest=JSON.parse(index.manifest.text);manifest.files['overlays/world.svg'].sha256='0'.repeat(64);
 assert.throws(()=>layers('atlas:world',known,{...index,manifest:{text:JSON.stringify(manifest)}}));
});
