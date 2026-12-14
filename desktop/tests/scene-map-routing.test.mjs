import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atlasArtwork, calibratedPlaces, cityArtwork, sceneMaps } from '../src/renderer/map-routing.ts';
import { publicLayers } from '../src/atlas-layers.mjs';

const read = name => JSON.parse(readFileSync(new URL('../content/'+name,import.meta.url)));
const {index} = read('visual-repository.seed.json');
const atlas = read('atlas.json');
const known = atlas.locations.filter(p=>atlas.knownAtStart.includes(p.id));
const byId = new Map(known.map(p=>[p.id,p]));
const asset = index.catalogue.find(m=>m.id==='atlas:city:orsaven');
const city = {id:'github-atlas-city-orsaven',assetId:asset.id,locationName:'Orsaven',width:asset.width,height:asset.height,referenceOnly:true};
const world = {id:'github-atlas-world',assetId:'atlas:world',referenceOnly:true};
const maps = [world,city,...atlas.maps];
const waterworks = known.find(p=>p.name==='Lower Waterworks');

test('only art enters the atlas selector, retaining an imported world image',()=>{
  const imported={id:'source',assetId:'source',asset:'data:image/png;base64,AAAA'};
  const entries=atlasArtwork([...maps,city,imported]);
  assert.deepEqual(entries.map(m=>m.id),[world.id,city.id,imported.id]);
  assert.equal(entries[2].referenceOnly,true);
  assert.equal(entries[2].imported,true);
  assert.equal(imported.referenceOnly,undefined);
});

test('Lower Waterworks uses the Orsaven base and the verified site pin, never city draft coordinates',()=>{
  const scene={id:'scene-2',locationId:waterworks.id,mapId:waterworks.mapId,map:atlas.maps.find(m=>m.id===waterworks.mapId)};
  const route=sceneMaps(scene,maps,known);
  assert.equal(route.current.id,waterworks.id);
  assert.equal(route.tactical,null);
  assert.equal(route.city,city);
  const g=publicLayers(index,asset,known);
  const sites=calibratedPlaces(g,city,byId).markers;
  const here=sites.find(p=>p.id===waterworks.id);
  assert.equal(here.name,'Lower Waterworks');
  assert.equal(here.x,225*1086/1056);
  assert.equal(here.y,1190*1448/1408);
  assert.equal(calibratedPlaces(g,{...city,width:1056},byId),null);
  assert.equal(calibratedPlaces(g,world,byId),null);
  const hidden=new Map(byId);
  hidden.delete(waterworks.id);
  assert.equal(calibratedPlaces(g,city,hidden).markers.some(p=>p.id===waterworks.id),false);
});

test('a tactical plan stays on its own plane, an unavailable city never falls back to an unrelated plan',()=>{
  const landing=atlas.maps.find(m=>m.id==='north-quay-landing');
  const quay=known.find(p=>p.name==='North Quay');
  assert.equal(sceneMaps({id:quay.id,mapId:landing.id,map:landing},maps,known).tactical,landing);
  assert.equal(sceneMaps(waterworks,atlas.maps,known).tactical,null);
  assert.equal(sceneMaps(waterworks,atlas.maps,known).city,undefined);
  assert.equal(cityArtwork({id:'here',parentId:quay.id},[world,city],byId),city);
  assert.equal(cityArtwork({id:'other',mapId:'atlas-unavailable',name:'Orsaven'},maps,byId),undefined);
  const loop={id:'a',parentId:'a'};
  assert.equal(cityArtwork(loop,maps,new Map([[loop.id,loop]])),undefined);
});
