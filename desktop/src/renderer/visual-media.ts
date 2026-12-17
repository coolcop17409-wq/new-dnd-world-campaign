export type VisualRow = Record<string, any>;

// The privileged process owns lookup, source validation and the bytes. A DM
// response cannot turn a URL, local file or arbitrary data URI into an image.
export function isLocalVisualURL(value: unknown): value is string {
  return typeof value === "string" && /^sdnd:\/\/app\/media\/[a-f0-9]{64}$/.test(value);
}

export function isMapImageURL(value: unknown): value is string {
  return isLocalVisualURL(value) ||
    (typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value));
}

export function visualSubjectLabel(visual: VisualRow): string {
  const subjects = Array.isArray(visual.subjects) ? visual.subjects : [];
  return subjects.map(subject => typeof subject?.label === "string" ? subject.label : "").filter(Boolean).join(", ") ||
    (typeof visual.alt === "string" && visual.alt) ||
    (typeof visual.name === "string" && visual.name) || "Scene reference";
}

export function referenceMapMarkers(map: VisualRow, locations: VisualRow[]): VisualRow[] {
  // A shared raster has its own coordinate plane. Legacy scene-diagram pins
  // must not be pasted onto it simply because the city name matches.
  if (map.referenceOnly === true) return [];
  return locations.filter(location => location.mapId === map.id || (!location.mapId && map.overview));
}
