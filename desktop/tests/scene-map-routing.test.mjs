import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atlasArtwork, calibratedPlaces, cityArtwork, sceneMaps, encounterBoard, recordedBoard } from '../src/renderer/map-routing.ts';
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

test('generated encounter centres zero, far edge, and solid cover without touching saved positions',()=>{
  const grid={id:'local-map-'+'a'.repeat(24),schematic:true,gridSize:40,width:160,height:80,
    areas:[{x:60,y:-20,width:40,height:40,label:'Solid cover blocks sight'}]};
  const markers=[{id:'hero',name:'Ari',x:0,y:0},{id:'ren',name:'Ren',x:40,y:0},
    {name:'Rin',x:120,y:40},{name:'Secret',x:80,y:40,visible:false},{name:'Unknown',x:null,y:null}];
  const original=structuredClone({grid,markers});
  const {map,pieces}=encounterBoard(grid,markers,'hero','ren');
  assert.deepEqual(pieces.map(m=>[m.x,m.y,m.cell,m.markerLabel]),[[20,20,'A1','A'],[60,20,'B1','2'],[140,60,'D2','3']]);
  assert.equal(pieces[0].type,'player');
  assert.deepEqual(pieces.map(m=>m.active),[false,true,false]);
  assert.equal(map.areas[0].x,80);
  assert.equal(map.areas[0].y,0);
  assert.equal(map.showNorth,false);
  assert.deepEqual({grid,markers},original);
});

test('cell labels continue after Z and never shift artwork, prepared plans or invalid dimensions',()=>{
  const grid={id:'local-map-'+'b'.repeat(24),schematic:true,width:4000,height:4000,gridSize:40};
  assert.deepEqual(encounterBoard(grid,[{x:1040,y:0},{x:3960,y:3960}]).pieces.map(p=>p.cell),['AA1','CV100']);
  for(const bad of [null,city,{...grid,assetId:'approved'},{...grid,id:'north-quay-landing'},
    {...grid,height:4001},{...grid,gridSize:0},{...grid,width:1e8}])assert.equal(encounterBoard(bad,[]),null);
});

test('exact imported positions share a centered five-foot grid, including negative offsets and height',()=>{
  const markers=[{id:'hero',name:'Hero',x:0,y:0},{id:'a',name:'Scout',x:-5,y:5},{id:'b',name:'Spider',x:50,y:10,z:10}];
  const before=structuredClone(markers);
  const board=recordedBoard(markers,1,'hero');
  assert.deepEqual(board.pieces.map(m=>m.cell),['C4','B3','M2']);
  assert.equal(board.pieces[0].type,'player');assert.match(board.pieces[2].description,/\+10 ft/);
  assert.ok(board.pieces.every(p=>p.x%40===20&&p.y%40===20));
  assert.equal(recordedBoard([{x:0,y:0},{x:7,y:0}],1),null);
  assert.equal(recordedBoard(markers,0),null);assert.deepEqual(markers,before);
});
