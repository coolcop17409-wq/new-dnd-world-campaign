type Row = Record<string, any>;

// Only the privileged projection contributes image identities. Encounter maps
// remain available to ScenePanel, even for saves that last browsed a diagram.
export function atlasArtwork(maps: Row[]): Row[] {
  const seen = new Set<string>();
  const result: Row[] = [];
  for (const m of maps) {
    const shared = m.referenceOnly && (m.assetId === "atlas:world" || m.assetId?.startsWith("atlas:city:"));
    const imported = m.asset?.startsWith("data:image/png;base64,") && !m.schematic;
    if (!shared && !imported) continue;
    const key = m.assetId || m.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(shared ? m : { ...m, referenceOnly: true, imported: true });
  }
  return result;
}

export function cityArtwork(place: Row | undefined, maps: Row[], byId: Map<string, Row>): Row | undefined {
  const seen = new Set<string>();
  for (let row = place; row && !seen.has(row.id); row = byId.get(row.parentId)) {
    seen.add(row.id);
    const id = row.mapId;
    if (id?.startsWith("atlas-")) return maps.find(m => m.assetId === "atlas:city:" + id.slice(6));
    const name = row.name;
    const named = maps.filter(m => m.assetId?.startsWith("atlas:city:") && m.locationName === name);
    if (named.length === 1) return named[0];
  }
  return undefined;
}

export function sceneMaps(scene: Row, maps: Row[], locations: Row[]) {
  const id = scene.locationId || scene.id;
  const byId = new Map(locations.map(p => [p.id, p]));
  const local = scene.map || maps.find(m => m.id === scene.mapId);
  const mapId = scene.mapId || local?.id;
  const atlas = atlasArtwork(maps);
  const overview = mapId?.startsWith("atlas-") || local?.referenceOnly || local?.imported;
  const tactical = !overview && local && (local.asset || local.scaleFeet || local.gridSize || local.areas?.length) ? local : null;
  const current = byId.get(id) || {id, name:scene.name, mapId};
  const city = cityArtwork(current, atlas, byId) || cityArtwork({id,mapId}, atlas, byId);
  return { current, tactical, city };
}

// Keep atlas coordinates tied to the actual approved artwork. A local save may
// have coordinates in a district draft, encounter diagram or old city plane.
export function calibratedPlaces(geometry: Row | null, map: Row | undefined, byId: Map<string, Row>): Row | null {
  if (!geometry || !map || geometry.assetId !== map.assetId ||
    geometry.width !== map.width || geometry.height !== map.height) return null;
  const bind = (p: Row) => {
    const known = byId.get(p.id);
    return { ...known, ...p, x:p.x ?? null, y:p.y ?? null };
  };
  return { ...geometry, markers:geometry.markers.filter((p:Row) => byId.has(p.id)).map(bind),
    districts:geometry.districts.map((p:Row) => byId.has(p.id) ? bind(p) : {points:p.points,color:p.color}) };
}

// Generated encounters store the centre of square (0,0) at pixel (0,0).
// Prepared maps already have an artwork coordinate system. Never shift them.
// Translate only the public projection, including the matching cover cells.
export function encounterBoard(map: Row | null, markers: Row[], playerId?: string, currentId?: string) {
  if (!map?.schematic || map.asset || map.assetId || !/^local-map-[a-f0-9]{24}$/.test(map.id)) return null;
  return gridBoard(map,markers,playerId,currentId);
}

function gridBoard(map: Row, markers: Row[], playerId?:string, currentId?:string) {
  const step = map.gridSize;
  if (!Number.isFinite(step) || step <= 0) return null;
  const cols = map.width / step, rows = map.height / step;
  if (![cols,rows].every(n=>Number.isInteger(n) && n >= 2 && n <= 100)) return null;
  const half = step/2;
  const columns = Array.from({length:cols}, (_,i) => {
    let name = "";
    for (let v=i+1;v>0;v=Math.floor((v-1)/26)) name = String.fromCharCode(65+(v-1)%26) + name;
    return name;
  });
  const numbers = Array.from({length:rows}, (_,i) => i+1);
  const visible = markers.filter(m=>m.visible!==false && Number.isFinite(m.x) && Number.isFinite(m.y));
  const initials = visible.map(m=>Array.from(String(m.name||"").trim())[0]?.toUpperCase());
  const pieces = visible.map((m,i)=>{
    const x=m.x/step,y=m.y/step;
    const cell = columns[x] && numbers[y] ? columns[x]+numbers[y] : "";
    const letter = initials[i];
    const markerLabel = letter && initials.filter(v=>v===letter).length===1 ? letter : String(i+1);
    const elevation=Number.isFinite(m.z)&&m.z!==0 ? (m.z>0?" +":" ")+m.z+" ft" : "";
    return {...m, elevation, id:m.id, name:m.name, x:m.x+half,y:m.y+half, cell, markerLabel,
      type:playerId && m.id===playerId ? "player" : "actor",
      active:Boolean(currentId && currentId===m.id),
      description:[cell && "Square "+cell+elevation,m.description||m.label].filter(Boolean).join(" · ")};
  });
  const areas = (Array.isArray(map.areas) ? map.areas : []).map((a:Row)=>({...a, x:a.x+half, y:a.y+half,
    fill:"#60584e", label:""}));
  return {map:{...map,areas,showMarkerNames:false,showNorth:false,axes:{columns,numbers}},pieces};
}

// Imported position records are relative to the scene origin, with positive
// Y uphill/north. Snap only exact distances. Never round off-grid actors.
export function recordedBoard(markers: Row[], scale: number, playerId?: string) {
  if(!Number.isFinite(scale)||scale<=0||!markers.length||markers.length>100) return null;
  const cells=markers.map(m=>({...m,x:m.x*scale/5,y:-m.y*scale/5}));
  if(cells.some(m=>!Number.isSafeInteger(m.x)||!Number.isSafeInteger(m.y)))return null;
  const xs=cells.map(m=>m.x),ys=cells.map(m=>m.y);
  const left=Math.min(...xs)-1,top=Math.min(...ys)-1,step=40;
  const width=(Math.max(...xs)-left+2)*step,height=(Math.max(...ys)-top+2)*step;
  return gridBoard({id:"recorded-positions",name:"Recorded tactical positions",width,height,gridSize:step,scaleFeet:5},
    cells.map(m=>({...m,x:(m.x-left)*step,y:(m.y-top)*step})),playerId);
}
