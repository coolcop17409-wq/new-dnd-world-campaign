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
