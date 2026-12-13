import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// Geometry only. Never evaluate source HTML or SVG, or return campaign notes
// from the atlas metadata. Resolve labels and prose against this save's view.
const key = s => String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const point = (xy,w,h) => Array.isArray(xy) && xy.length===2 && xy.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=(i?h:w));
let world;
function worldShape(manifest){
  if(!world){
    const data=readFileSync(new URL('../content/atlas-geometry.json.gz',import.meta.url));
    if(createHash('sha256').update(data).digest('hex')!=='9cfccaeffc2fd5528025daff3b0f1b3c6c7c9789b11a82a1ef224746bb244a58')throw Error('Map layer checksum mismatch.');
    world=JSON.parse(gunzipSync(data,{maxOutputLength:1000000}));
  }
  if(world.base!==manifest.files['world.png'].sha256||!Object.entries(world.sources).every(([id,hash])=>manifest.files['overlays/'+id+'.svg']?.sha256===hash))return null;
  return world;
}
export function publicLayers(index,asset,places){
  const manifest=JSON.parse(index.manifest.text);
  const ids=new Map(places.map(p=>[p.id,p]));
  const names=new Map();
  for(const place of places){
    const n=key(place.name);
    if(!n)continue;
    if(!names.has(n))names.set(n,[]);
    names.get(n).push(place);
  }
  const unique=(name,test)=>{const matches=(names.get(key(name))||[]).filter(test);return matches.length===1?matches[0]:null;};
  const result={assetId:asset.id,width:asset.width,height:asset.height,markers:[],districts:[]};
  if(asset.id==='atlas:world'){
    const shape=worldShape(manifest);
    if(!shape)throw Error('The world layers do not match this artwork revision.');
    for(const pin of shape.markers){
      const p=unique(pin.name,row=>!['site','district','building'].includes(row.kind));
      if(p&&point(pin.xy,asset.width,asset.height))result.markers.push({id:p.id,x:pin.xy[0],y:pin.xy[1]});
    }
    return {...result,coastlines:shape.coastlines,states:shape.states};
  }
  const slug=asset.id.split(':').at(-1);
  const spec=manifest.cities[slug];
  const city=JSON.parse(index.citySources.find(row=>row.path==='atlas/'+spec.data).text);
  if(city.base_image.sha256!==asset.sha256||city.city_id!==slug)throw Error('Map and district records disagree.');
  const {width:w,height:h}=city.coordinate_plane||{};
  if(![w,h].every(n=>Number.isFinite(n)&&n>0&&n<=16000))throw Error('Missing city coordinate plane.');
  const belongs=p=>{
    const seen=new Set();
    while(p&&!seen.has(p.id)){
      seen.add(p.id);
      if(p.mapId==='atlas-'+slug||[p.name,p.city,p.cityName].some(n=>key(n)===key(city.city_name)))return true;
      if(p.mapId&&p.mapId.startsWith('atlas-'))return false;
      p=ids.get(p.parentId);
    }
    return false;
  };
  const scale=([x,y])=>[x*asset.width/w,y*asset.height/h];
  for(const zone of city.districts||[]){
    const polygon=zone.polygon??[];
    if(!Array.isArray(polygon)||polygon.length>1000||!polygon.every(xy=>point(xy,w,h)))continue;
    const p=unique(zone.name,belongs);
    const [x,y]=point(zone.anchor,w,h)?scale(zone.anchor):[null,null];
    result.districts.push({points:polygon.map(scale),color:/^#[0-9a-f]{6}$/i.test(zone.color)?zone.color:'#43796c',...(p?{id:p.id,x,y}:{})});
  }
  for(const site of city.locations||[]){
    if(!point(site.xy,w,h))continue;
    const p=unique(site.name,belongs);
    if(!p)continue;
    const [x,y]=scale(site.xy);
    result.markers.push({id:p.id,x,y});
  }
  return result;
}
