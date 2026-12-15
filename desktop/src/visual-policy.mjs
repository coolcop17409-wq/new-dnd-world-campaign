// A verified raster is not a discovery. Use the same public facts for the
// atlas, DM candidates, chat (including old replies) and media requests.
import {sceneReferenceFits} from './scene-references.mjs';
export const normalize = value => String(value||'').normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const mapAsset = a => ['world-map','city-map'].includes(a?.kind)||String(a?.id||'').startsWith('atlas:');
const list = rows => Array.isArray(rows)?rows:[];
const places = view => [...list(view?.known?.locations),view?.scene].filter(Boolean);

export function discoveredMap(view,asset) {
  if (asset?.id==='atlas:world') return asset.kind==='world-map';
  if (asset?.kind!=='city-map'||!/^atlas:city:[a-z0-9-]+$/.test(asset.id))return false;
  const key=normalize(asset.id.slice('atlas:city:'.length));
  if (!key||normalize(asset.locationName||asset.subject)!==key) return false;
  return places(view).some(place=>{
    // An undisclosed parent, map ID or district's source path isn't proof
    // that the player has learned the identity of the city.
    const cityLike=!place.kind || ['city','city-state','settlement','capital','metropolis','town','location'].includes(place.kind);
    return cityLike && normalize(place.name)===key;
  });
}

// Legacy city plans and imported atlas entries must pass the identical
// test, even when a neighbouring district points at their map ID.
export function knownDiagram(view,map){
  const id=typeof map==='string'?map:map?.assetId||map?.id;
  const slug=/^(?:atlas:city:|github-atlas-city-|atlas-)([a-z0-9-]+)$/.exec(id)?.[1];
  return !slug||slug==='world'||discoveredMap(view,{id:'atlas:city:'+slug,kind:'city-map',locationName:slug});
}

export function knownAtlasAssets(view,snapshot){
  if (!snapshot) return [];
  const known=places(view),currentNames=new Set(),seen=new Set();
  let current=known.find(row=>row.id===(view.scene?.locationId||view.scene?.id))||view.scene;
  while(current&&!seen.has(current.id)){
    seen.add(current.id);
    currentNames.add(normalize(current.name));
    current=known.find(row=>row.id===current.parentId);
  }
  const priority=asset=>asset.kind==='city-map'&&currentNames.has(normalize(asset.locationName||asset.subject))?0:asset.kind==='world-map'?1:2;
  return snapshot.catalogue().filter(asset=>discoveredMap(view,asset)).sort((a,b)=>priority(a)-priority(b));
}

export function assetVisible(view,asset) {
  if (mapAsset(asset))return discoveredMap(view,asset);
  if (asset?.provider==='approved-local')return [
    view?.character,...list(view?.party),...list(view?.known?.actors)
  ].some(row=>(typeof row==='string'?row:row?.id)===asset.canonicalSubjectId);
  return !!asset;
}

export function sameSubject(a,b){
  return a.kind===b.kind && a.id===b.id && (a.kind!=='scene'||normalize(a.label)===normalize(b.label));
}

// Never erase the distinction between an illustration and a navigation aid.
// Only explicit reference subjects can stand alone in a reference request.
export function subjectFits(asset,subject) {
  if (!asset||!subject||!sceneReferenceFits(asset,subject)) return false;
  if (asset.provider==='approved-local')return !asset.referenceOnly &&
    ['person','creature'].includes(subject.kind)&&subject.id===asset.canonicalSubjectId;
  if (subject.kind==='reference')return subject.id===asset.id;
  if (mapAsset(asset)||asset.kind!==subject.kind)return false;
  if (asset.canonicalSubjectId && asset.canonicalSubjectId!==subject.id)return false;
  return !asset.depicts || list(asset.depicts).some(s=>sameSubject(s,subject));
}

export function allowedNotice(view,subject){
  if (subject.kind!=='reference'||!subject.id.startsWith('atlas:'))return true;
  if (subject.id==='atlas:world') return true;
  return discoveredMap(view,{id:subject.id,kind:'city-map',locationName:subject.id.split(':').at(-1)});
}
